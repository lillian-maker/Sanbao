/**
 * PM04 (ADR-0532): SSRF-hardened bounded HTTPS client for external market catalog sources
 * and npm registry manifest inspection.
 *
 * Security invariants (aligned with dsh-community-market/SECURITY.zh.md):
 * - HTTPS only (rejects http:, file:, javascript:, data:, ftp:, etc.)
 * - Rejects embedded URL credentials (`user:pass@host`)
 * - Rejects loopback, RFC1918 private networks, link-local, cloud metadata (`169.254.169.254`),
 *   unspecified addresses, and IPv4-mapped IPv6 private literals
 * - Manual redirect validation (max 3 hops; every redirect target re-checked)
 * - Bounded response body (default <= 4 MB) and timeout (default <= 8s)
 */
import { isIP } from 'node:net'

export const MARKET_FETCH_TIMEOUT_MS = 8_000
export const MARKET_MAX_BODY_BYTES = 4 * 1024 * 1024
export const MARKET_MAX_REDIRECTS = 3

export type SafeUrlVerdict =
  | { readonly ok: true; readonly url: string }
  | { readonly ok: false; readonly code: string; readonly reason: string }

function isPrivateIpv4(host: string): boolean {
  const parts = host.split('.').map((p) => Number.parseInt(p, 10))
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false
  const [a, b] = parts as [number, number, number, number]
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a >= 224) return true
  return false
}

function isPrivateIpv6(rawHost: string): boolean {
  const host = rawHost.replace(/^\[|\]$/gu, '').toLowerCase()
  if (host === '::1' || host === '::' || host === '0:0:0:0:0:0:0:1' || host === '0:0:0:0:0:0:0:0') return true
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe8') || host.startsWith('fe9')
    || host.startsWith('fea') || host.startsWith('feb')) return true
  const mappedV4 = host.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/u)
  if (mappedV4 !== null && mappedV4[1] !== undefined) return isPrivateIpv4(mappedV4[1])
  return false
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  'instance-data',
])

export function validateMarketHttpsUrl(raw: string): SafeUrlVerdict {
  const trimmed = raw.trim()
  if (trimmed === '' || trimmed.length > 2048) {
    return { ok: false, code: 'market-url-invalid', reason: '目录地址为空或超出长度限制。' }
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return { ok: false, code: 'market-url-invalid', reason: '目录地址格式非法。' }
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, code: 'market-url-https-required', reason: `仅允许 https:// 协议，已拒绝 ${parsed.protocol}` }
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return { ok: false, code: 'market-url-credentials-forbidden', reason: '目录地址不允许包含内嵌凭据。' }
  }
  const host = parsed.hostname.toLowerCase()
  const bareHost = host.replace(/^\[|\]$/gu, '')
  if (BLOCKED_HOSTNAMES.has(bareHost) || bareHost.endsWith('.localhost') || bareHost.endsWith('.local') || bareHost.endsWith('.internal')) {
    return { ok: false, code: 'market-url-private-host-blocked', reason: '禁止访问本机或内网域名。' }
  }
  const ipKind = isIP(bareHost)
  if ((ipKind === 4 && isPrivateIpv4(bareHost)) || (ipKind === 6 && isPrivateIpv6(bareHost))) {
    return { ok: false, code: 'market-url-private-ip-blocked', reason: '禁止访问回环、私网或云元信息 IP 地址。' }
  }
  return { ok: true, url: parsed.href }
}

export type SafeFetchResult<T> =
  | { readonly ok: true; readonly data: T; readonly finalUrl: string }
  | { readonly ok: false; readonly code: string; readonly message: string }

export type MarketFetchImpl = (input: string, init: RequestInit) => Promise<Response>

async function readBoundedText(response: Response, maxBytes: number): Promise<{ readonly ok: true; readonly text: string } | { readonly ok: false; readonly code: string; readonly message: string }> {
  const declaredLen = Number(response.headers.get('content-length') ?? '')
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    return { ok: false, code: 'market-response-too-large', message: `响应体超过上限（${String(maxBytes)} 字节）。` }
  }
  const reader = response.body?.getReader()
  if (reader === undefined) {
    const text = await response.text()
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      return { ok: false, code: 'market-response-too-large', message: `响应体超过上限（${String(maxBytes)} 字节）。` }
    }
    return { ok: true, text }
  }
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (value !== undefined) {
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined)
        return { ok: false, code: 'market-response-too-large', message: `响应体超过上限（${String(maxBytes)} 字节）。` }
      }
      chunks.push(value)
    }
  }
  return { ok: true, text: Buffer.concat(chunks).toString('utf8') }
}

export async function safeFetchText(
  rawUrl: string,
  options: {
    readonly fetchImpl?: MarketFetchImpl
    readonly timeoutMs?: number
    readonly maxBytes?: number
    readonly accept?: string
  } = {},
): Promise<SafeFetchResult<string>> {
  const fetchImpl = options.fetchImpl ?? ((url, init) => fetch(url, init))
  const timeoutMs = options.timeoutMs ?? MARKET_FETCH_TIMEOUT_MS
  const maxBytes = options.maxBytes ?? MARKET_MAX_BODY_BYTES

  let currentUrl = rawUrl
  for (let hop = 0; hop <= MARKET_MAX_REDIRECTS; hop += 1) {
    const verdict = validateMarketHttpsUrl(currentUrl)
    if (!verdict.ok) return { ok: false, code: verdict.code, message: verdict.reason }
    let response: Response
    try {
      response = await fetchImpl(verdict.url, {
        method: 'GET',
        redirect: 'manual',
        credentials: 'omit',
        headers: { accept: options.accept ?? 'application/json, text/plain;q=0.9' },
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error) {
      return {
        ok: false,
        code: 'market-fetch-network-error',
        message: error instanceof Error ? error.message : '网络请求失败。',
      }
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (location === null || location.trim() === '') {
        return { ok: false, code: 'market-redirect-invalid', message: '远端重定向缺少目标地址。' }
      }
      try {
        currentUrl = new URL(location, verdict.url).href
      } catch {
        return { ok: false, code: 'market-redirect-invalid', message: '远端重定向目标地址非法。' }
      }
      continue
    }
    if (!response.ok) {
      return { ok: false, code: `market-http-${String(response.status)}`, message: `远端服务返回 HTTP ${String(response.status)}。` }
    }
    const body = await readBoundedText(response, maxBytes)
    if (!body.ok) return body
    return { ok: true, data: body.text, finalUrl: verdict.url }
  }
  return { ok: false, code: 'market-redirect-limit', message: '远端重定向次数超过安全上限。' }
}

export async function safeFetchJson(
  rawUrl: string,
  options: {
    readonly fetchImpl?: MarketFetchImpl
    readonly timeoutMs?: number
    readonly maxBytes?: number
  } = {},
): Promise<SafeFetchResult<unknown>> {
  const res = await safeFetchText(rawUrl, { ...options, accept: 'application/json' })
  if (!res.ok) return res
  try {
    return { ok: true, data: JSON.parse(res.data), finalUrl: res.finalUrl }
  } catch {
    return { ok: false, code: 'market-json-invalid', message: '远端目录返回了非法 JSON。' }
  }
}
