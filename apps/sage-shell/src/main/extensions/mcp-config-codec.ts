/**
 * MKB-01: Lossless MCP JSON import/export codec, `${credential:MCP_*}` secret redaction,
 * and fail-closed `additionalWritableRoots` Seatbelt directory validator.
 */
import { realpathSync, statSync } from 'node:fs'
import { relative, sep } from 'node:path'

import { isRecord } from '../../base/record.js'
import { canonicalSandboxPath } from '../../profile/sage-seatbelt.js'

export const MCP_CREDENTIAL_NAME = /^MCP_[A-Z0-9_]{2,60}$/u
export const MCP_MAX_WRITABLE_ROOTS = 4

const SERVER_NAME_RE = /^[A-Za-z0-9_-]{1,32}$/u
const SENSITIVE_HEADER_RE = /authorization|api[-_]?key|token|secret|cookie/iu
const CREDENTIAL_REF_TOKEN_RE = /\$\{credential:(MCP_[A-Z0-9_]{2,60})\}/gu
const CREDENTIAL_REF_EXACT_RE = /^(?:Bearer\s+)?\$\{credential:(MCP_[A-Z0-9_]{2,60})\}$/u
const ENV_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/u
const HEADER_NAME_RE = /^[A-Za-z0-9-]{1,64}$/u
const MAX_FIELD_LEN = 512

export interface McpHeaderDraft {
  readonly headerName: string
  readonly suggestedCredentialRef: string | null
  readonly hasPlaintextValue: boolean
  readonly isSensitive: boolean
}

export interface McpParsedServerDraft {
  readonly serverName: string
  readonly transport: 'stdio' | 'streamable-http'
  readonly command?: string
  readonly args?: readonly string[]
  readonly cwd?: string
  readonly env?: Readonly<Record<string, string>>
  readonly url?: string
  readonly headers?: Readonly<Record<string, string>>
  readonly headerDrafts: readonly McpHeaderDraft[]
  readonly credentialRefs: readonly string[]
}

export type McpJsonParseResult =
  | { readonly ok: true; readonly servers: readonly McpParsedServerDraft[] }
  | { readonly ok: false; readonly code: string; readonly serverName?: string }

export interface NormalizedHttpHeaders {
  readonly sanitizedHeaders: Readonly<Record<string, string>>
  readonly credentialWrites: Readonly<Record<string, string>>
  readonly credentialRefs: readonly string[]
}

export type WritableRootsValidationResult =
  | { readonly ok: true; readonly roots: readonly string[] }
  | {
    readonly ok: false
    readonly code:
      | 'mcp-writable-roots-limit-exceeded'
      | 'mcp-writable-root-forbidden'
      | 'mcp-writable-root-invalid'
      | 'mcp-writable-root-symlink'
    readonly path?: string
  }

function normalizeServerToken(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/gu, '_')
    .replace(/^_+|_+$/gu, '') || 'SERVER'
}

function suggestCredentialRef(serverName: string, headerName: string): string {
  const srv = normalizeServerToken(serverName)
  const cleanHeader = headerName.trim().toLowerCase()
  const suffix = cleanHeader === 'authorization'
    ? 'AUTH'
    : cleanHeader === 'x-api-key' || cleanHeader === 'api-key'
      ? 'API_KEY'
      : normalizeServerToken(headerName)
  const combined = `MCP_${srv}_${suffix}`.slice(0, 64)
  return MCP_CREDENTIAL_NAME.test(combined) ? combined : `MCP_${srv.slice(0, 48)}_KEY`
}

export function isSensitiveHeaderName(headerName: string): boolean {
  return SENSITIVE_HEADER_RE.test(headerName.trim())
}

export function isCredentialRefHeaderValue(value: string): boolean {
  return CREDENTIAL_REF_EXACT_RE.test(value.trim())
}

export function extractCredentialRefs(config: {
  readonly headers?: Readonly<Record<string, string>>
  readonly env?: Readonly<Record<string, string>>
}): readonly string[] {
  const found = new Set<string>()
  const scanMap = (record: Readonly<Record<string, string>> | undefined): void => {
    if (record === undefined) return
    for (const val of Object.values(record)) {
      if (typeof val !== 'string') continue
      for (const match of val.matchAll(CREDENTIAL_REF_TOKEN_RE)) {
        if (typeof match[1] === 'string' && MCP_CREDENTIAL_NAME.test(match[1])) {
          found.add(match[1])
        }
      }
    }
  }
  scanMap(config.headers)
  scanMap(config.env)
  return [...found].sort((a, b) => a.localeCompare(b, 'en'))
}

export function normalizeHttpHeadersToRefs(
  serverName: string,
  headers: Readonly<Record<string, string>>,
): NormalizedHttpHeaders {
  const sanitizedHeaders: Record<string, string> = {}
  const credentialWrites: Record<string, string> = {}
  const refs = new Set<string>()

  for (const [rawKey, rawVal] of Object.entries(headers)) {
    const key = rawKey.trim()
    const val = rawVal.trim()
    if (key === '' || val === '') continue

    const exactMatch = CREDENTIAL_REF_EXACT_RE.exec(val)
    if (exactMatch !== null && exactMatch[1] !== undefined) {
      sanitizedHeaders[key] = `\${credential:${exactMatch[1]}}`
      refs.add(exactMatch[1])
      continue
    }

    if (isSensitiveHeaderName(key)) {
      const refName = suggestCredentialRef(serverName, key)
      sanitizedHeaders[key] = `\${credential:${refName}}`
      credentialWrites[refName] = val
      refs.add(refName)
      continue
    }

    sanitizedHeaders[key] = val
  }

  return {
    sanitizedHeaders,
    credentialWrites,
    credentialRefs: [...refs].sort((a, b) => a.localeCompare(b, 'en')),
  }
}

export function parseMcpServersJson(raw: string): McpJsonParseResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, code: 'mcp-json-invalid' }
  }
  if (!isRecord(parsed)) return { ok: false, code: 'mcp-json-invalid' }

  const serverMap = isRecord(parsed.mcpServers) ? parsed.mcpServers : parsed
  const entries = Object.entries(serverMap)
  if (entries.length === 0) return { ok: false, code: 'mcp-json-empty' }

  const servers: McpParsedServerDraft[] = []
  for (const [rawName, spec] of entries) {
    const serverName = rawName.trim()
    if (!SERVER_NAME_RE.test(serverName) || !isRecord(spec)) {
      return { ok: false, code: 'mcp-json-invalid-server', serverName }
    }
    const rawTransport = typeof spec.type === 'string'
      ? spec.type.trim().toLowerCase()
      : typeof spec.transport === 'string'
        ? spec.transport.trim().toLowerCase()
        : (typeof spec.command === 'string' ? 'stdio' : typeof spec.url === 'string' ? 'streamable-http' : '')

    if (rawTransport === 'sse') {
      return { ok: false, code: 'mcp-transport-sse-retired', serverName }
    }

    if (rawTransport === 'stdio') {
      const command = typeof spec.command === 'string' ? spec.command.trim() : ''
      if (command === '' || command.length > MAX_FIELD_LEN || command.includes('\u0000')) {
        return { ok: false, code: 'mcp-json-invalid-stdio', serverName }
      }
      const rawArgs = spec.args === undefined ? [] : spec.args
      if (!Array.isArray(rawArgs) || rawArgs.some((a) => typeof a !== 'string' || a.length > MAX_FIELD_LEN)) {
        return { ok: false, code: 'mcp-json-invalid-stdio', serverName }
      }
      const cwd = spec.cwd === undefined ? '' : typeof spec.cwd === 'string' ? spec.cwd.trim() : null
      if (cwd === null || (cwd !== '' && (!cwd.startsWith('/') || cwd.length > MAX_FIELD_LEN || cwd.includes('\u0000')))) {
        return { ok: false, code: 'mcp-json-invalid-cwd', serverName }
      }
      const rawEnv = spec.env === undefined ? {} : spec.env
      if (!isRecord(rawEnv)) return { ok: false, code: 'mcp-json-invalid-env', serverName }
      const envMap: Record<string, string> = {}
      for (const [k, v] of Object.entries(rawEnv)) {
        if (!ENV_KEY_RE.test(k) || typeof v !== 'string' || v.length > MAX_FIELD_LEN || v.includes('\u0000')) {
          return { ok: false, code: 'mcp-json-invalid-env', serverName }
        }
        envMap[k] = v
      }
      servers.push({
        serverName,
        transport: 'stdio',
        command,
        args: [...(rawArgs as string[])],
        cwd,
        env: envMap,
        headerDrafts: [],
        credentialRefs: extractCredentialRefs({ env: envMap }),
      })
      continue
    }

    if (rawTransport === 'streamable-http' || rawTransport === 'http') {
      const url = typeof spec.url === 'string' ? spec.url.trim() : ''
      if (!/^https?:\/\//u.test(url) || url.length > MAX_FIELD_LEN || url.includes('\u0000')) {
        return { ok: false, code: 'mcp-json-invalid-url', serverName }
      }
      const rawHeaders = spec.headers === undefined ? {} : spec.headers
      if (!isRecord(rawHeaders)) return { ok: false, code: 'mcp-json-invalid-headers', serverName }
      const headerMap: Record<string, string> = {}
      const headerDrafts: McpHeaderDraft[] = []
      for (const [k, v] of Object.entries(rawHeaders)) {
        const cleanKey = k.trim()
        if (!HEADER_NAME_RE.test(cleanKey) || typeof v !== 'string' || v.length > MAX_FIELD_LEN || v.includes('\u0000')) {
          return { ok: false, code: 'mcp-json-invalid-headers', serverName }
        }
        const trimmedVal = v.trim()
        headerMap[cleanKey] = trimmedVal
        const sensitive = isSensitiveHeaderName(cleanKey)
        const refAlready = isCredentialRefHeaderValue(trimmedVal)
        headerDrafts.push({
          headerName: cleanKey,
          suggestedCredentialRef: sensitive ? suggestCredentialRef(serverName, cleanKey) : null,
          hasPlaintextValue: sensitive && !refAlready && trimmedVal !== '',
          isSensitive: sensitive,
        })
      }
      servers.push({
        serverName,
        transport: 'streamable-http',
        url,
        headers: headerMap,
        headerDrafts,
        credentialRefs: extractCredentialRefs({ headers: headerMap }),
      })
      continue
    }

    return { ok: false, code: 'mcp-json-unsupported-transport', serverName }
  }

  return { ok: true, servers }
}

const SYSTEM_EXACT_ROOTS = [
  '/',
  '/System',
  '/usr',
  '/bin',
  '/sbin',
  '/etc',
  '/private/etc',
  '/Library',
  '/Applications',
] as const

function trimTrailingSlash(p: string): string {
  return p === '/' ? '/' : p.replace(/\/+$/u, '')
}

function matchesProtectedPath(candidate: string, sageRoot: string, homeDir: string): boolean {
  const normCandidate = trimTrailingSlash(candidate)
  if (sageRoot !== '') {
    const normSage = trimTrailingSlash(sageRoot)
    const canonSage = trimTrailingSlash(canonicalSandboxPath(normSage))
    for (const sr of new Set([normSage, canonSage])) {
      if (normCandidate === sr || normCandidate.startsWith(`${sr}${sep}`)) {
        return true
      }
    }
  }
  const exactForbidden = new Set<string>(SYSTEM_EXACT_ROOTS)
  for (const sysRoot of SYSTEM_EXACT_ROOTS) {
    exactForbidden.add(trimTrailingSlash(canonicalSandboxPath(sysRoot)))
  }
  if (homeDir !== '') {
    const normHome = trimTrailingSlash(homeDir)
    exactForbidden.add(normHome)
    exactForbidden.add(trimTrailingSlash(canonicalSandboxPath(normHome)))
  }
  return exactForbidden.has(normCandidate)
}

export function validateAdditionalWritableRoots(
  paths: readonly string[],
  sageRoot: string,
  homeDir: string,
): WritableRootsValidationResult {
  if (paths.length > MCP_MAX_WRITABLE_ROOTS) {
    return { ok: false, code: 'mcp-writable-roots-limit-exceeded' }
  }
  const deduped: string[] = []
  const seen = new Set<string>()
  for (const rawPath of paths) {
    const trimmed = trimTrailingSlash(rawPath.trim())
    if (trimmed === '' || !trimmed.startsWith('/') || trimmed.includes('\u0000') || trimmed.length > MAX_FIELD_LEN) {
      return { ok: false, code: 'mcp-writable-root-forbidden', path: rawPath }
    }
    if (matchesProtectedPath(trimmed, sageRoot, homeDir)) {
      return { ok: false, code: 'mcp-writable-root-forbidden', path: rawPath }
    }
    let physical: string
    let isDir: boolean
    try {
      physical = realpathSync.native(trimmed)
      isDir = statSync(physical).isDirectory()
    } catch {
      return { ok: false, code: 'mcp-writable-root-invalid', path: rawPath }
    }
    if (!isDir) {
      return { ok: false, code: 'mcp-writable-root-invalid', path: rawPath }
    }
    if (matchesProtectedPath(physical, sageRoot, homeDir)) {
      return { ok: false, code: 'mcp-writable-root-forbidden', path: rawPath }
    }
    if (relative(trimmed, physical) !== '') {
      return { ok: false, code: 'mcp-writable-root-symlink', path: rawPath }
    }
    if (!seen.has(physical)) {
      seen.add(physical)
      deduped.push(physical)
    }
  }
  return { ok: true, roots: deduped }
}
