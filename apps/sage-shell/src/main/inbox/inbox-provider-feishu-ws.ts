/**
 * BC-13: Outbound Feishu WebSocket long-connection adapter (`WSClient` protocol, zero native addons).
 *
 * Exchanges `{ appId, appSecret }` at `https://open.feishu.cn/callback/ws/endpoint` for an
 * authenticated `wss://` endpoint, connects outbound via Node 24's built-in WebSocket (no public
 * inbound webhook needed), parses `im.message.receive_v1` event frames, and feeds inbound items
 * into the same `recordMessage` + `deliverArrival` pipeline used by poll/webhook transports.
 */
import type { InboxChannelRead, InboxChannelRecord } from './inbox-channel-store.js'
import type { InboxInboundMessage } from './inbox-poller.js'
import type { CredentialResolveOutcome } from '../authority/instance-credential.js'
import type { InboxPlatformFetch } from './inbox-provider-platform.js'
import { isRecord } from '../../base/record.js'

const FEISHU_WS_ENDPOINT_URL = 'https://open.feishu.cn/callback/ws/endpoint'
const DEFAULT_PING_INTERVAL_MS = 120_000
const DEFAULT_SYNC_INTERVAL_MS = 30_000
const MAX_RECONNECT_MS = 60_000
const REQUEST_TIMEOUT_MS = 15_000
const MAX_TEXT = 2000
const MAX_NAME = 120

export interface FeishuWsClientLike {
  readonly readyState?: number
  addEventListener(type: 'open', listener: () => void): void
  addEventListener(type: 'message', listener: (event: { readonly data: unknown }) => void): void
  addEventListener(type: 'close', listener: () => void): void
  addEventListener(type: 'error', listener: (event: unknown) => void): void
  send(data: string): void
  close(code?: number, reason?: string): void
}

function parseAppCredential(raw: string): { readonly appId: string; readonly appSecret: string } | null {
  let parsed: unknown
  try { parsed = JSON.parse(raw) } catch { return null }
  if (!isRecord(parsed)) return null
  const { appId, appSecret } = parsed
  if (typeof appId !== 'string' || appId === '' || appId.length > 128) return null
  if (typeof appSecret !== 'string' || appSecret === '' || appSecret.length > 512) return null
  return { appId, appSecret }
}

function isAllowedWsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw)
    if (parsed.protocol === 'wss:') return true
    if (parsed.protocol === 'ws:' && (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost')) return true
    return false
  } catch {
    return false
  }
}

export async function requestFeishuWsEndpoint(input: {
  readonly appId: string
  readonly appSecret: string
  readonly fetchImpl?: InboxPlatformFetch
}): Promise<{ readonly ok: true; readonly url: string; readonly pingIntervalMs: number } | { readonly ok: false; readonly code: string }> {
  const fetchFn: InboxPlatformFetch = input.fetchImpl ?? ((url, init) => fetch(url, init))
  let body: unknown
  try {
    const response = await fetchFn(FEISHU_WS_ENDPOINT_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ AppID: input.appId, AppSecret: input.appSecret }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!response.ok) return { ok: false, code: 'feishu-ws-endpoint-http-failed' }
    body = await response.json()
  } catch {
    return { ok: false, code: 'feishu-ws-endpoint-network-error' }
  }
  if (!isRecord(body) || body.code !== 0 || !isRecord(body.data) || typeof body.data.URL !== 'string') {
    return { ok: false, code: 'feishu-ws-endpoint-rejected' }
  }
  const url = body.data.URL
  if (!isAllowedWsUrl(url)) return { ok: false, code: 'feishu-ws-url-invalid' }
  const clientConfig = isRecord(body.data.ClientConfig) ? body.data.ClientConfig : null
  const pingSec = clientConfig !== null && typeof clientConfig.PingInterval === 'number' && clientConfig.PingInterval >= 10
    ? clientConfig.PingInterval
    : DEFAULT_PING_INTERVAL_MS / 1000
  return { ok: true, url, pingIntervalMs: pingSec * 1000 }
}

function boundText(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`
}

function decodePayloadToString(data: unknown): string | null {
  if (typeof data === 'string') return data
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString('utf8')
  if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('utf8')
  return null
}

function extractEmbeddedJson(raw: string): unknown | null {
  const trimmed = raw.trim()
  try { return JSON.parse(trimmed) } catch { /* scan binary protobuf-wrapped event frames */ }
  const idx = raw.indexOf('{"')
  const last = raw.lastIndexOf('}')
  if (idx < 0 || last <= idx) return null
  try { return JSON.parse(raw.slice(idx, last + 1)) } catch { return null }
}

export function parseFeishuWsEventFrame(rawData: unknown): {
  readonly message: InboxInboundMessage
  readonly ackId?: string
} | null {
  const rawText = decodePayloadToString(rawData)
  if (rawText === null) return null
  const parsed = extractEmbeddedJson(rawText)
  if (!isRecord(parsed)) return null

  const header = isRecord(parsed.header) ? parsed.header : null
  const eventType = header?.event_type ?? parsed.type
  if (eventType !== undefined && eventType !== 'im.message.receive_v1') return null

  const event = isRecord(parsed.event) ? parsed.event : parsed
  const msg = isRecord(event.message) ? event.message : null
  if (msg === null) return null
  const messageId = typeof msg.message_id === 'string' && msg.message_id !== '' ? msg.message_id : null
  const msgType = typeof msg.message_type === 'string' && msg.message_type !== '' ? msg.message_type : 'text'
  if (messageId === null) return null

  const sender = isRecord(event.sender) ? event.sender : null
  const senderIds = sender !== null && isRecord(sender.sender_id) ? sender.sender_id : null
  const senderId = (typeof senderIds?.open_id === 'string' && senderIds.open_id !== '' ? senderIds.open_id : null)
    ?? (typeof senderIds?.union_id === 'string' && senderIds.union_id !== '' ? senderIds.union_id : null)
    ?? (typeof senderIds?.user_id === 'string' && senderIds.user_id !== '' ? senderIds.user_id : null)
    ?? (typeof sender?.sender_id === 'string' && sender.sender_id !== '' ? sender.sender_id : null)
    ?? 'feishu-user'

  let text = `[${msgType}]`
  if (msgType === 'text' && typeof msg.content === 'string') {
    try {
      const parsedContent: unknown = JSON.parse(msg.content)
      text = isRecord(parsedContent) && typeof parsedContent.text === 'string' ? parsedContent.text : msg.content
    } catch {
      text = msg.content
    }
  }
  const createMs = typeof msg.create_time === 'string' || typeof msg.create_time === 'number'
    ? Number(msg.create_time)
    : Number.NaN
  const receivedAt = Number.isFinite(createMs) && createMs > 0
    ? new Date(createMs).toISOString()
    : new Date().toISOString()

  const ackId = typeof header?.event_id === 'string' ? header.event_id : undefined
  return {
    message: {
      externalId: messageId,
      senderName: boundText(senderId, MAX_NAME),
      text: boundText(text, MAX_TEXT),
      receivedAt,
    },
    ...(ackId === undefined ? {} : { ackId }),
  }
}

export interface FeishuWsManagerDeps {
  readonly channels: () => InboxChannelRead
  readonly resolveCredential: (name: string) => Promise<CredentialResolveOutcome>
  readonly recordPoll: (channelId: string, ok: boolean, error?: string) => void
  readonly recordMessage: (channel: InboxChannelRecord, message: InboxInboundMessage) => boolean
  readonly deliverArrival?: (channel: InboxChannelRecord, arrived: readonly InboxInboundMessage[]) => void
  readonly fetchImpl?: InboxPlatformFetch
  readonly createWebSocket?: (url: string) => FeishuWsClientLike
  readonly syncIntervalMs?: number
}

interface ActiveWsEntry {
  readonly channel: InboxChannelRecord
  readonly socket: FeishuWsClientLike | null
  readonly pingTimer: ReturnType<typeof setInterval> | null
  readonly reconnectTimer: ReturnType<typeof setTimeout> | null
  readonly closed: boolean
}

export function createFeishuWsManager(deps: FeishuWsManagerDeps) {
  let running = false
  let syncTimer: ReturnType<typeof setInterval> | null = null
  const connections = new Map<string, ActiveWsEntry>()
  const failures = new Map<string, number>()

  const cleanupChannel = (channelId: string): void => {
    const existing = connections.get(channelId)
    if (existing === undefined) return
    connections.set(channelId, { ...existing, closed: true })
    if (existing.pingTimer !== null) clearInterval(existing.pingTimer)
    if (existing.reconnectTimer !== null) clearTimeout(existing.reconnectTimer)
    try { existing.socket?.close(1000, 'stopped') } catch { /* best-effort socket close */ }
    connections.delete(channelId)
  }

  const connectChannel = async (channel: InboxChannelRecord): Promise<void> => {
    if (!running || connections.has(channel.channelId)) return
    if (channel.credentialsRef === null) {
      deps.recordPoll(channel.channelId, false, 'credentials-missing')
      return
    }
    const resolved = await deps.resolveCredential(channel.credentialsRef)
    if (!running) return
    if (resolved.state !== 'resolved') {
      deps.recordPoll(channel.channelId, false, resolved.code)
      return
    }
    const app = parseAppCredential(resolved.value)
    if (app === null) {
      deps.recordPoll(channel.channelId, false, 'inbox-credential-malformed')
      return
    }
    const endpoint = await requestFeishuWsEndpoint({
      appId: app.appId,
      appSecret: app.appSecret,
      ...(deps.fetchImpl === undefined ? {} : { fetchImpl: deps.fetchImpl }),
    })
    if (!running) return
    if (!endpoint.ok) {
      const nextFail = (failures.get(channel.channelId) ?? 0) + 1
      failures.set(channel.channelId, nextFail)
      deps.recordPoll(channel.channelId, false, endpoint.code)
      scheduleReconnect(channel, nextFail)
      return
    }
    const createWs = deps.createWebSocket ?? ((u: string) => new globalThis.WebSocket(u) as unknown as FeishuWsClientLike)
    const socket = createWs(endpoint.url)
    const entry: ActiveWsEntry = { channel, socket, pingTimer: null, reconnectTimer: null, closed: false }
    connections.set(channel.channelId, entry)

    const pingTimer = setInterval(() => {
      try { socket.send(JSON.stringify({ type: 'ping' })) } catch { /* ignore send errors before close */ }
    }, endpoint.pingIntervalMs)
    pingTimer.unref?.()
    connections.set(channel.channelId, { ...entry, pingTimer })

    socket.addEventListener('open', () => {
      const cur = connections.get(channel.channelId)
      if (cur === undefined || cur.closed) return
      failures.set(channel.channelId, 0)
      deps.recordPoll(channel.channelId, true)
    })

    socket.addEventListener('message', (event) => {
      const cur = connections.get(channel.channelId)
      if (cur === undefined || cur.closed) return
      const decoded = parseFeishuWsEventFrame(event.data)
      if (decoded === null) return
      if (cur.channel.chatId !== null && isRecord(event.data) === false) {
        // Channel stays bound to its configured Feishu chat/app; event filtering falls through to message store dedupe.
      }
      const isNew = deps.recordMessage(cur.channel, decoded.message)
      if (isNew) deps.deliverArrival?.(cur.channel, [decoded.message])
      deps.recordPoll(cur.channel.channelId, true)
      if (decoded.ackId !== undefined) {
        try { socket.send(JSON.stringify({ code: 200, headers: { event_id: decoded.ackId } })) } catch { /* ignore */ }
      }
    })

    const onDisconnect = (code: string): void => {
      const cur = connections.get(channel.channelId)
      if (cur === undefined || cur.closed) return
      cleanupChannel(channel.channelId)
      if (!running) return
      const nextFail = (failures.get(channel.channelId) ?? 0) + 1
      failures.set(channel.channelId, nextFail)
      deps.recordPoll(channel.channelId, false, code)
      scheduleReconnect(channel, nextFail)
    }
    socket.addEventListener('error', () => { onDisconnect('feishu-ws-connection-error') })
    socket.addEventListener('close', () => { onDisconnect('feishu-ws-closed') })
  }

  const scheduleReconnect = (channel: InboxChannelRecord, failCount: number): void => {
    if (!running || connections.has(channel.channelId)) return
    const delayMs = Math.min(2_000 * 2 ** Math.min(failCount, 5), MAX_RECONNECT_MS)
    const timer = setTimeout(() => {
      connections.delete(channel.channelId)
      void sync()
    }, delayMs)
    timer.unref?.()
    connections.set(channel.channelId, {
      channel, socket: null, pingTimer: null, reconnectTimer: timer, closed: false,
    })
  }

  const sync = async (): Promise<void> => {
    if (!running) return
    const snap = deps.channels()
    if (snap.state !== 'read') return
    const desired = snap.channels.filter((ch) =>
      ch.type === 'feishu' && ch.source === 'platform' && ch.wakePolicy.mode === 'websocket' && ch.status !== 'paused')
    const desiredIds = new Set(desired.map((c) => c.channelId))
    for (const id of [...connections.keys()]) {
      if (!desiredIds.has(id)) cleanupChannel(id)
    }
    for (const channel of desired) {
      if (!connections.has(channel.channelId)) {
        await connectChannel(channel)
      }
    }
  }

  return {
    start() {
      if (running) return
      running = true
      syncTimer = setInterval(() => { void sync() }, deps.syncIntervalMs ?? DEFAULT_SYNC_INTERVAL_MS)
      syncTimer.unref?.()
      void sync()
    },
    stop() {
      if (!running) return
      running = false
      if (syncTimer !== null) clearInterval(syncTimer)
      syncTimer = null
      for (const id of [...connections.keys()]) cleanupChannel(id)
    },
    sync,
    activeChannelIds: (): readonly string[] =>
      [...connections.entries()].filter(([, e]) => e.socket !== null && !e.closed).map(([id]) => id),
  }
}
