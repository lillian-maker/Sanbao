/** ADR-0515: the platform inbox provider — the first real HTTP adapter.
 *
 * `feishu` polls a self-built app's chat history:
 *   1. resolve `FEISHU_APP_CREDENTIAL` through the scoped bridge seam — the value lives
 *      only inside this call chain and is never logged, persisted, or returned;
 *   2. `POST /open-apis/auth/v3/tenant_access_token/internal` for a tenant token, cached
 *      in this provider instance until shortly before `expire` (the credential value
 *      itself is never cached — only the derived token);
 *   3. `GET /open-apis/im/v1/messages?container_id_type=chat&container_id=<chatId>` and
 *      map items onto `InboxInboundMessage` (`externalId` = `message_id`, so the ledger's
 *      (channelId, externalId) dedupe makes refetches free).
 *
 * `wecom` stays the named `inbox-provider-not-wired`: self-built apps receive messages
 * only by callback (the reserved webhook mode) or the paid archive product — there is no
 * honest poll API to implement.
 *
 * The credential value is a JSON object `{ "appId": "...", "appSecret": "..." }`. A
 * malformed value, a missing `chatId`, an HTTP failure and an invalid response each name
 * their own code; nothing degrades to a silent empty fetch.
 */
import type { InboxChannelRecord } from './inbox-channel-store.js'
import type { CredentialResolveOutcome } from '../authority/instance-credential.js'
import type { InboxInboundMessage, InboxPollFetch, InboxPollProvider } from './inbox-poller.js'
import { isRecord } from '../../base/record.js'

const FEISHU_BASE = 'https://open.feishu.cn/open-apis'
const TOKEN_SKEW_MS = 60_000
const REQUEST_TIMEOUT_MS = 15_000
const MAX_TEXT = 2000
const MAX_NAME = 120
const MAX_ITEMS = 50

/** The narrow fetch shape this provider needs — the global fetch satisfies it, and tests
 *  inject a stub without casts. */
export interface InboxPlatformFetchResponse {
  readonly ok: boolean
  json(): Promise<unknown>
}
export type InboxPlatformFetch = (
  url: string,
  init: {
    readonly method?: string
    readonly headers?: Record<string, string>
    readonly body?: string
    readonly signal?: AbortSignal
  },
) => Promise<InboxPlatformFetchResponse>

interface FeishuAppCredential {
  readonly appId: string
  readonly appSecret: string
}

function parseAppCredential(raw: string): FeishuAppCredential | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(parsed)) return null
  const { appId, appSecret } = parsed
  if (typeof appId !== 'string' || appId === '' || appId.length > 128) return null
  if (typeof appSecret !== 'string' || appSecret === '' || appSecret.length > 512) return null
  return { appId, appSecret }
}

/** Bounded, honest text: over-long bodies keep a marked prefix — the ledger bound is a
 *  store contract, and a silent drop would lose the message entirely. */
function boundText(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`
}

function parseFeishuItem(item: unknown): InboxInboundMessage | null {
  if (!isRecord(item)) return null
  const { message_id: messageId, msg_type: msgType, create_time: createTime, sender, body } = item
  if (typeof messageId !== 'string' || messageId === '') return null
  if (typeof msgType !== 'string' || msgType === '') return null
  if (typeof createTime !== 'string' || Number.isNaN(Number(createTime))) return null
  const senderId = isRecord(sender) && typeof sender.id === 'string' && sender.id !== '' ? sender.id : null
  if (senderId === null) return null
  let text: string
  if (msgType === 'text' && isRecord(body)) {
    try {
      const content: unknown = JSON.parse(typeof body.content === 'string' ? body.content : '')
      text = isRecord(content) && typeof content.text === 'string' ? content.text : ''
    } catch {
      return null
    }
  } else {
    // Non-text items keep their type tag — real, bounded, and never a fabricated summary.
    text = `[${msgType}]`
  }
  const receivedAt = new Date(Number(createTime)).toISOString()
  return {
    externalId: messageId,
    senderName: boundText(senderId, MAX_NAME),
    text: boundText(text, MAX_TEXT),
    receivedAt,
  }
}

export function createInboxPlatformProvider(deps: {
  readonly resolveCredential: (name: string) => Promise<CredentialResolveOutcome>
  readonly fetchImpl?: InboxPlatformFetch
  readonly now?: () => number
}): InboxPollProvider {
  const fetchImpl: InboxPlatformFetch = deps.fetchImpl ?? ((url, init) => fetch(url, init))
  const now = deps.now ?? (() => Date.now())
  // Derived-token cache keyed by appId — the secret is resolved per poll, the token is
  // the only cached artifact and it expires on the platform's own clock.
  const tokenCache = new Map<string, { readonly token: string, readonly expiresAt: number }>()

  const postJson = async (url: string, payload: Record<string, unknown>): Promise<unknown> => {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!response.ok) throw new Error('http-status')
    return response.json()
  }

  const tenantToken = async (app: FeishuAppCredential): Promise<string | null> => {
    const cached = tokenCache.get(app.appId)
    if (cached !== undefined && cached.expiresAt > now()) return cached.token
    let body: unknown
    try {
      body = await postJson(`${FEISHU_BASE}/auth/v3/tenant_access_token/internal`, {
        app_id: app.appId,
        app_secret: app.appSecret,
      })
    } catch {
      return null
    }
    if (!isRecord(body) || body.code !== 0 || typeof body.tenant_access_token !== 'string'
      || typeof body.expire !== 'number') {
      tokenCache.delete(app.appId)
      return null
    }
    const token = body.tenant_access_token
    tokenCache.set(app.appId, { token, expiresAt: now() + body.expire * 1000 - TOKEN_SKEW_MS })
    return token
  }

  const listMessages = async (token: string, chatId: string): Promise<
    | { readonly state: 'ok', readonly items: readonly unknown[] }
    | { readonly state: 'api-failed' | 'http-failed' | 'response-invalid' }
  > => {
    let body: unknown
    try {
      const response = await fetchImpl(
        `${FEISHU_BASE}/im/v1/messages?container_id_type=chat&container_id=${encodeURIComponent(chatId)}&page_size=${MAX_ITEMS}`,
        { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
      )
      if (!response.ok) return { state: 'http-failed' }
      body = await response.json()
    } catch {
      return { state: 'http-failed' }
    }
    if (!isRecord(body) || typeof body.code !== 'number') return { state: 'response-invalid' }
    if (body.code !== 0) return { state: 'api-failed' }
    const data = body.data
    if (!isRecord(data) || !Array.isArray(data.items)) return { state: 'response-invalid' }
    return { state: 'ok', items: data.items.slice(0, MAX_ITEMS) }
  }

  const fetchFeishu = async (channel: InboxChannelRecord): Promise<InboxPollFetch> => {
    if (channel.chatId === null) return { state: 'unavailable', code: 'inbox-channel-config-incomplete' }
    if (channel.credentialsRef === null) return { state: 'unavailable', code: 'credentials-missing' }
    const resolved = await deps.resolveCredential(channel.credentialsRef)
    if (resolved.state !== 'resolved') return { state: 'unavailable', code: resolved.code }
    const app = parseAppCredential(resolved.value)
    if (app === null) return { state: 'unavailable', code: 'inbox-credential-malformed' }

    let token = await tenantToken(app)
    if (token === null) return { state: 'unavailable', code: 'inbox-provider-auth-failed' }
    let listed = await listMessages(token, channel.chatId)
    if (listed.state === 'api-failed') {
      // One bounded retry with a fresh token: an expired-early token is the common cause
      // and the platform's own expiry clock is the honest arbiter.
      tokenCache.delete(app.appId)
      token = await tenantToken(app)
      if (token === null) return { state: 'unavailable', code: 'inbox-provider-auth-failed' }
      listed = await listMessages(token, channel.chatId)
    }
    if (listed.state !== 'ok') {
      return { state: 'unavailable', code: listed.state === 'api-failed' ? 'inbox-provider-api-failed' : `inbox-provider-${listed.state}` }
    }
    const messages: InboxInboundMessage[] = []
    for (const item of listed.items) {
      const message = parseFeishuItem(item)
      if (message === null) return { state: 'unavailable', code: 'inbox-provider-response-invalid' }
      messages.push(message)
    }
    return { state: 'fetched', messages }
  }

  return async ({ channel }: { readonly channel: InboxChannelRecord }): Promise<InboxPollFetch> => {
    if (channel.source !== 'platform') return { state: 'unavailable', code: 'inbox-provider-not-wired' }
    if (channel.type === 'wecom') return { state: 'unavailable', code: 'inbox-provider-not-wired' }
    if (channel.type === 'feishu') return fetchFeishu(channel)
    return { state: 'unavailable', code: 'inbox-provider-not-wired' }
  }
}

export async function sendFeishuMessageReply(
  deps: {
    readonly resolveCredential: (name: string) => Promise<CredentialResolveOutcome>
    readonly fetchImpl?: InboxPlatformFetch
  },
  input: {
    readonly channel: InboxChannelRecord
    readonly externalId: string
    readonly text: string
  },
): Promise<{ readonly ok: true; readonly replyId: string } | { readonly ok: false; readonly code: string; readonly message: string }> {
  if (input.channel.type !== 'feishu' || input.channel.source !== 'platform') {
    return { ok: false, code: 'reply-unsupported-channel', message: '仅支持已接入飞书平台渠道回复消息。' }
  }
  if (input.channel.credentialsRef === null) {
    return { ok: false, code: 'credentials-missing', message: '未配置飞书应用授权凭据。' }
  }
  const resolved = await deps.resolveCredential(input.channel.credentialsRef)
  if (resolved.state !== 'resolved') {
    return { ok: false, code: resolved.code, message: '无法读取飞书应用授权凭据。' }
  }
  const app = parseAppCredential(resolved.value)
  if (app === null) {
    return { ok: false, code: 'inbox-credential-malformed', message: '飞书应用授权格式无效。' }
  }
  const fetchImpl: InboxPlatformFetch = deps.fetchImpl ?? ((url, init) => fetch(url, init))
  let tokenBody: unknown
  try {
    const tokenRes = await fetchImpl(`${FEISHU_BASE}/auth/v3/tenant_access_token/internal`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ app_id: app.appId, app_secret: app.appSecret }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!tokenRes.ok) return { ok: false, code: 'inbox-provider-auth-failed', message: '获取飞书访问令牌失败。' }
    tokenBody = await tokenRes.json()
  } catch {
    return { ok: false, code: 'feishu-reply-network-error', message: '连接飞书鉴权接口失败。' }
  }
  if (!isRecord(tokenBody) || tokenBody.code !== 0 || typeof tokenBody.tenant_access_token !== 'string') {
    return { ok: false, code: 'inbox-provider-auth-failed', message: '飞书应用鉴权被拒绝。' }
  }
  let replyBody: unknown
  try {
    const replyRes = await fetchImpl(
      `${FEISHU_BASE}/im/v1/messages/${encodeURIComponent(input.externalId)}/reply`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${tokenBody.tenant_access_token}`,
        },
        body: JSON.stringify({ msg_type: 'text', content: JSON.stringify({ text: input.text }) }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    )
    if (!replyRes.ok) return { ok: false, code: 'feishu-reply-http-error', message: '飞书消息回复接口返回 HTTP 异常。' }
    replyBody = await replyRes.json()
  } catch {
    return { ok: false, code: 'feishu-reply-network-error', message: '发送飞书回复时网络请求失败。' }
  }
  if (!isRecord(replyBody) || replyBody.code !== 0) {
    return { ok: false, code: 'feishu-reply-rejected', message: '飞书拒绝了该条回复（请检查机器人权限与消息编号）。' }
  }
  const replyData = isRecord(replyBody.data) ? replyBody.data : null
  const replyId = typeof replyData?.message_id === 'string' && replyData.message_id !== '' ? replyData.message_id : 'replied'
  return { ok: true, replyId }
}
