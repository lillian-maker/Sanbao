/** Ticket T6 (dsh-mcp-client 挂载): MCP server persistence + live mount observation.
 *
 * One saved server is exactly one `mcp-client` plugin row in the instance-local patch layer
 * (`cordis.local.patch.yml`, ADR-0162 D3) — the SAME file the host merges after the overlay at
 * boot, so a saved server is a mounted server on the next launch with no second home for the
 * fact. The writer preserves every row it does not own (plugin declarations from other
 * surfaces stay untouched), and removal deletes only the matching `mcp-client-<name>` row.
 *
 * Status is reported, never invented:
 * - `saved`          — the row is durable; it mounts at the next host launch (HMR is disabled
 *                      in this composition, so nothing connects mid-session);
 * - `mounted`        — the live host registers tools under `mcp__<serverName>__*` (proved by
 *                      the `mcp/tools` bridge read of `ctx.tools.schemas()` — the same list the
 *                      model sees, so "registered" and "model-visible" cannot disagree);
 * - `saved-no-tools` — the row is mounted but the live registry shows no tools for the
 *                      namespace (server down or listing failed — the service unregisters
 *                      tools when a connection dies);
 * - `unavailable`    — the patch file or the bridge could not be read, with the code.
 *
 * Execution authorization is NOT this store's fact: every `mcp__*` tool is an ordinary
 * registered tool, so a call runs the composition's standard `tools/execute` approval
 * waterfall (policy `ask`) — the catalog says so verbatim rather than implying a separate
 * MCP grant exists.
 */
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, sep } from 'node:path'

import type { BridgeCaller } from './workspace-adoption.js'
import { LOCAL_PATCH_FILE, type SagePaths } from '../profile/paths.js'
import { applyLocalPatchRemint, type LocalPatchWriteOutcome } from './generation-remint.js'
import { buildSageSeatbeltProfile, canonicalSandboxPath, seatbeltConfinedArgv } from '../profile/sage-seatbelt.js'

export const MCP_CLIENT_PACKAGE = '@deepseek-ai/dsh-mcp-client'
const SERVER_NAME_PATTERN = /^[A-Za-z0-9_-]{1,32}$/
const MAX_SERVERS = 16
const MAX_FIELD = 512

export type McpServerState = 'saved' | 'mounted' | 'saved-no-tools'

export interface McpServerView {
  /** The patch row id (`mcp-client-<serverName>`), also the delete handle. */
  readonly id: string
  readonly serverName: string
  readonly transport: 'stdio' | 'streamable-http'
  readonly state: McpServerState
  /** Live model-visible tool names under this server's namespace; empty until mounted. */
  readonly tools: readonly string[]
}

export type McpServersStatus =
  | { readonly state: 'read', readonly servers: readonly McpServerView[], readonly mountNote: string }
  | { readonly state: 'unavailable', readonly code: string }

export type McpWriteOutcome =
  | { readonly state: 'saved', readonly server: McpServerView }
  | { readonly state: 'deleted', readonly id: string }
  | { readonly state: 'refused' | 'unavailable', readonly code: string }

export interface McpStoreDeps {
  readonly sageRoot: string
  readonly paths: SagePaths
  readonly callBridge: BridgeCaller
  /** ADR-0518: the patch file is a sealed-generation input, so every mutation must leave the
   *  active generation able to pair the post-write runtime descriptor. Production wires
   *  `applyLocalPatchRemint`; specs may inject a passthrough. */
  readonly remintLocalPatch?: (input: {
    readonly patchBytes: Buffer | undefined
    readonly writePatch: () => boolean
  }) => Promise<LocalPatchWriteOutcome>
}

export interface McpSaveRequest {
  readonly serverName: string
  readonly transport: 'stdio' | 'streamable-http'
  readonly command?: string
  readonly args?: readonly string[]
  readonly env?: Record<string, string>
  readonly cwd?: string
  readonly url?: string
  readonly headers?: Record<string, string>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

const NUL = String.fromCharCode(0)

function bounded(value: unknown, max: number): string | null {
  return typeof value === 'string' && value !== '' && value === value.trim()
    && value.length <= max && !value.includes(NUL)
    ? value : null
}

/** One patch row → (id, config) when it declares an mcp-client mount; undefined otherwise. */
function mcpRow(element: unknown): { readonly id: string, readonly config: Record<string, unknown> } | undefined {
  const candidates = isRecord(element) && Object.hasOwn(element, 'insert') && Array.isArray(element.insert)
    ? element.insert : [element]
  const found: { readonly id: string, readonly config: Record<string, unknown> }[] = []
  for (const candidate of candidates) {
    if (!isRecord(candidate) || typeof candidate.id !== 'string' || candidate.name !== MCP_CLIENT_PACKAGE) continue
    found.push({ id: candidate.id, config: isRecord(candidate.config) ? candidate.config : {} })
  }
  return found.length === 0 ? undefined : found[0]
}

interface LayerRead {
  readonly state: 'absent' | 'read' | 'unreadable'
  readonly rows: readonly unknown[]
}

function readLayer(file: string): LayerRead {
  if (!existsSync(file)) return { state: 'absent', rows: [] }
  try {
    const bytes = readFileSync(file)
    const content = bytes.toString('utf8')
    if (!Buffer.from(content, 'utf8').equals(bytes)) return { state: 'unreadable', rows: [] }
    const stripped = content.split('\n').map((line) => line.trim()).filter((line) => line !== '' && !line.startsWith('#')).join('')
    if (stripped === '' || stripped === '[]') return { state: 'read', rows: [] }
    const parsed: unknown = JSON.parse(stripped)
    return Array.isArray(parsed) ? { state: 'read', rows: parsed } : { state: 'unreadable', rows: [] }
  } catch {
    return { state: 'unreadable', rows: [] }
  }
}

function writeLayer(file: string, rows: readonly unknown[]): boolean {
  const tmp = `${file}.${randomUUID()}.tmp`
  try {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    writeFileSync(tmp, JSON.stringify(rows, null, 2), { encoding: 'utf8', mode: 0o600, flag: 'wx' })
    renameSync(tmp, file)
    return true
  } catch {
    try { rmSync(tmp, { force: true }) } catch {}
    return false
  }
}

/** The exact config the plugin's Schemastery schema consumes — nothing else crosses. */
function buildConfig(request: McpSaveRequest): Record<string, unknown> | undefined {
  const serverName = bounded(request.serverName, 32)
  if (serverName === null || !SERVER_NAME_PATTERN.test(serverName)) return undefined
  if (request.transport === 'stdio') {
    const command = bounded(request.command, MAX_FIELD)
    if (command === null) return undefined
    const args = request.args === undefined ? [] : request.args
    if (!Array.isArray(args) || args.length > 64 || !args.every((arg) => typeof arg === 'string' && arg.length <= MAX_FIELD)) return undefined
    const env = request.env ?? {}
    if (Object.keys(env).length > 32 || !Object.entries(env).every(([key, value]) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && typeof value === 'string' && value.length <= MAX_FIELD)) return undefined
    const cwd = request.cwd === undefined || request.cwd === '' ? '' : request.cwd
    if (cwd !== '' && (typeof cwd !== 'string' || !cwd.startsWith('/') || cwd.length > MAX_FIELD || cwd.includes(NUL))) return undefined
    return { transport: 'stdio', serverName, command, args, env, cwd }
  }
  if (request.transport === 'streamable-http') {
    const url = bounded(request.url, MAX_FIELD)
    if (url === null || !/^https?:\/\//u.test(url)) return undefined
    const headers = request.headers ?? {}
    if (Object.keys(headers).length > 32 || !Object.entries(headers).every(([key, value]) => /^[A-Za-z0-9-]{1,64}$/.test(key) && typeof value === 'string' && value.length <= MAX_FIELD)) return undefined
    return { transport: 'streamable-http', serverName, url, headers }
  }
  return undefined
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

/**
 * BR-64: wrap a validated stdio config's `command`/`args` in the single Seatbelt
 * layer (`sandbox-exec -p <profile> -- …`). The MCP stdio transport spawns the
 * command directly — it never passes through `ctx.sandbox.confine` — so the same
 * BR-63 profile is applied here at save time instead. The profile reuses the
 * shared generator and the same protected-root set (the canonical Sage data
 * root). Writable grants mirror `workspace-write` semantics with the server's
 * configured `cwd` as the workspace root; an absent or non-directory cwd, and any
 * grant landing inside a protected root, degrades to the temp dirs only.
 * Non-stdio transports are out of scope and pass through untouched.
 */
function wrapStdioConfig(config: Record<string, unknown>, sageRoot: string): Record<string, unknown> {
  const command = config.command as string
  const args = config.args as readonly string[]
  const cwd = typeof config.cwd === 'string' ? config.cwd : ''
  const readDenyRoots = [canonicalSandboxPath(sageRoot)]
  const insideProtected = (path: string): boolean =>
    readDenyRoots.some((root) => path === root || path.startsWith(root + sep))
  const writableRoots = [...new Set([
    ...(cwd !== '' && isDirectory(cwd) ? [canonicalSandboxPath(cwd)] : []),
    canonicalSandboxPath('/tmp'),
    canonicalSandboxPath(tmpdir()),
  ])].filter((root) => !insideProtected(root))
  const profile = buildSageSeatbeltProfile({ writableRoots, readDenyRoots })
  const wrapped = seatbeltConfinedArgv([command, ...args], profile)
  return { ...config, command: wrapped[0], args: wrapped.slice(1) }
}

export function createMcpStore(deps: McpStoreDeps) {
  const file = join(deps.sageRoot, LOCAL_PATCH_FILE)
  const remint = deps.remintLocalPatch
    ?? ((input: { readonly patchBytes: Buffer | undefined, readonly writePatch: () => boolean }) =>
      applyLocalPatchRemint({ paths: deps.paths, ...input }))

  const readRows = (): { readonly ok: true, readonly rows: readonly unknown[] } | { readonly ok: false, readonly code: string } => {
    const layer = readLayer(file)
    if (layer.state === 'unreadable') return { ok: false, code: 'mcp-layer-unreadable' }
    return { ok: true, rows: layer.rows }
  }

  const liveTools = async (): Promise<{ readonly ok: true, readonly byServer: ReadonlyMap<string, readonly string[]> } | { readonly ok: false }> => {
    try {
      const answer = await deps.callBridge('mcp/tools', [{}])
      if (!isRecord(answer) || answer.ok !== true || !isRecord(answer.result) || !Array.isArray(answer.result.servers)) return { ok: false }
      const byServer = new Map<string, readonly string[]>()
      for (const entry of answer.result.servers) {
        if (!isRecord(entry) || typeof entry.serverName !== 'string' || !Array.isArray(entry.tools)) return { ok: false }
        byServer.set(entry.serverName, entry.tools.filter((tool): tool is string => typeof tool === 'string'))
      }
      return { ok: true, byServer }
    } catch {
      return { ok: false }
    }
  }

  const viewOf = (id: string, config: Record<string, unknown>, live: ReadonlyMap<string, readonly string[]> | null): McpServerView | null => {
    const serverName = bounded(config.serverName, 32)
    if (serverName === null) return null
    const transport = config.transport === 'stdio' || config.transport === 'streamable-http' ? config.transport : null
    if (transport === null) return null
    if (live === null || !live.has(serverName)) return { id, serverName, transport, state: 'saved', tools: [] }
    const tools = live.get(serverName) ?? []
    return { id, serverName, transport, state: tools.length === 0 ? 'saved-no-tools' : 'mounted', tools }
  }

  // Mutations serialize: read-rows → remint → write → commit must not interleave, or a
  // slower save could commit a generation pairing rows the file no longer carries.
  let mutationQueue: Promise<void> = Promise.resolve()
  const serialize = <T>(run: () => Promise<T>): Promise<T> => {
    const result = mutationQueue.then(run, run)
    mutationQueue = result.then(() => undefined, () => undefined)
    return result
  }

  const saveImpl = async (request: McpSaveRequest): Promise<McpWriteOutcome> => {
    const built = buildConfig(request)
    if (built === undefined) return { state: 'refused', code: 'mcp-input-invalid' }
    const config = built.transport === 'stdio' ? wrapStdioConfig(built, deps.sageRoot) : built
    const rows = readRows()
    if (!rows.ok) return { state: 'unavailable', code: rows.code }
    const id = `mcp-client-${config.serverName as string}`
    const existing = rows.rows.filter((row) => mcpRow(row) !== undefined)
    const duplicate = existing.some((row) => {
      const found = mcpRow(row)
      return found !== undefined && found.id !== id && bounded(found.config.serverName, 32) === config.serverName
    })
    if (duplicate) return { state: 'refused', code: 'mcp-name-taken' }
    if (existing.length >= MAX_SERVERS) return { state: 'refused', code: 'mcp-limit-reached' }
    // Replace-or-append: a row with the same id is rewritten, every other row survives.
    const next = rows.rows.filter((row) => mcpRow(row)?.id !== id)
    next.push({ insert: [{ id, name: MCP_CLIENT_PACKAGE, config }] })
    const fallback = { id, serverName: config.serverName as string, transport: config.transport as 'stdio', state: 'saved' as const, tools: [] }
    const serialized = JSON.stringify(next, null, 2)
    // Identical bytes already durable: no write, no generation churn.
    if (existsSync(file) && readFileSync(file, 'utf8') === serialized) {
      const live = await liveTools()
      return { state: 'saved', server: viewOf(id, config, live.ok ? live.byServer : null) ?? fallback }
    }
    const outcome = await remint({
      patchBytes: Buffer.from(serialized, 'utf8'),
      writePatch: () => writeLayer(file, next),
    })
    if (outcome.kind === 'refused') return { state: 'refused', code: outcome.code }
    const live = await liveTools()
    return { state: 'saved', server: viewOf(id, config, live.ok ? live.byServer : null) ?? fallback }
  }

  const removeImpl = async (id: string): Promise<McpWriteOutcome> => {
    const wanted = bounded(id, 128)
    if (wanted === null || !wanted.startsWith('mcp-client-')) return { state: 'refused', code: 'mcp-input-invalid' }
    const rows = readRows()
    if (!rows.ok) return { state: 'unavailable', code: rows.code }
    if (!rows.rows.some((row) => mcpRow(row)?.id === wanted)) return { state: 'refused', code: 'mcp-not-listed' }
    const next = rows.rows.filter((row) => mcpRow(row)?.id !== wanted)
    if (next.length === 0) {
      // Last row gone → the file must be ABSENT, not '[]': any bytes still hash into the
      // runtime descriptor, while absence returns it to the clean face the shipped matrix covers.
      try {
        rmSync(file, { force: true })
      } catch {
        return { state: 'unavailable', code: 'mcp-layer-write-failed' }
      }
      return { state: 'deleted', id: wanted }
    }
    const serialized = JSON.stringify(next, null, 2)
    const outcome = await remint({
      patchBytes: Buffer.from(serialized, 'utf8'),
      writePatch: () => writeLayer(file, next),
    })
    if (outcome.kind === 'refused') return { state: 'refused', code: outcome.code }
    return { state: 'deleted', id: wanted }
  }

  return {
    catalog: async (): Promise<McpServersStatus> => {
      const rows = readRows()
      if (!rows.ok) return { state: 'unavailable', code: rows.code }
      const live = await liveTools()
      const servers = rows.rows
        .map((row) => {
          const found = mcpRow(row)
          return found === undefined ? null : viewOf(found.id, found.config, live.ok ? live.byServer : null)
        })
        .filter((server): server is McpServerView => server !== null)
      return {
        state: 'read',
        servers,
        mountNote: live.ok
          ? '已保存的服务器在下次启动时挂载；mounted 表示工具已注册并对模型可见；调用走标准逐次批准。'
          : '已保存的服务器在下次启动时挂载；当前无法读取活动工具表，挂载状态未知。',
      }
    },
    save: (request: McpSaveRequest) => serialize(() => saveImpl(request)),
    remove: (id: string) => serialize(() => removeImpl(id)),
  }
}
