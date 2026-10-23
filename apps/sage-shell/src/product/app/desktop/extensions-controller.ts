/** P04 wave (2026-10-21): the renderer-side controller for `/.sage/extensions`.
 *
 * Read-only by construction: no install chain exists, so there is no save verb. The wire's
 * per-category state survives classification — "read: 0 installed" and "home absent" must
 * stay distinguishable all the way to the pane.
 */
import { SAGE_EXTENSIONS_PATH, SAGE_REQUEST_TIMEOUT_MS } from '../../contracts.js'

export type ExtensionsKind = 'plugins' | 'skills' | 'connectors' | 'agents'

export interface ExtensionsCategoryRead {
  readonly state: 'read' | 'unavailable'
  readonly count: number | null
  readonly code: string | null
  /** The entries the wire actually sent. Dropping them here is why the plugins pane could only
   *  ever render "暂无已安装扩展": the count survived but there was nothing to list. */
  readonly items: readonly ExtensionEntryView[]
}

export interface ExtensionEntryView {
  readonly id: string
  readonly displayName: string
  readonly version: string
  readonly origin: 'user' | 'local-upload'
}

export type ExtensionsRead =
  | {
      readonly kind: 'read'
      readonly capturedAt: string
      readonly categories: Readonly<Record<ExtensionsKind, ExtensionsCategoryRead>>
    }
  | { readonly kind: 'unavailable'; readonly code: 'extensions-store-unavailable' | null }

export interface ExtensionsControllerSnapshot {
  readonly read: ExtensionsRead
}

export interface ExtensionsController {
  readonly snapshot: () => ExtensionsControllerSnapshot
  readonly subscribe: (listener: (snapshot: ExtensionsControllerSnapshot) => void) => () => void
  readonly refresh: () => Promise<ExtensionsRead>
}

type ExtensionsFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

const EXTENSION_KINDS: readonly ExtensionsKind[] = ['plugins', 'skills', 'connectors', 'agents']

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasExactKeys(value: Record<string, unknown>, expected: readonly string[]): boolean {
  const actual = Object.keys(value).sort()
  const wanted = [...expected].sort()
  return actual.length === wanted.length && actual.every((key, index) => key === wanted[index])
}

function timeoutSignal(): AbortSignal {
  return AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS)
}

function classifyCategory(input: unknown): ExtensionsCategoryRead | null {
  if (!isRecord(input)) return null
  if (input.state === 'read') {
    if (!hasExactKeys(input, ['items', 'state']) || !Array.isArray(input.items)) return null
    const items: ExtensionEntryView[] = []
    for (const raw of input.items) {
      if (!isRecord(raw) || !hasExactKeys(raw, ['displayName', 'id', 'origin', 'version'])) return null
      if (typeof raw.id !== 'string' || raw.id === ''
        || typeof raw.displayName !== 'string' || raw.displayName === ''
        || typeof raw.version !== 'string' || raw.version === ''
        || (raw.origin !== 'user' && raw.origin !== 'local-upload')) return null
      items.push({ id: raw.id, displayName: raw.displayName, version: raw.version, origin: raw.origin })
    }
    return { state: 'read', count: items.length, code: null, items }
  }
  if (input.state === 'unavailable') {
    if (!hasExactKeys(input, ['code', 'state']) || typeof input.code !== 'string' || input.code === '') return null
    return { state: 'unavailable', count: null, code: input.code, items: [] }
  }
  return null
}

/** Parse the closed GET DTO: the four per-category states survive exactly as classified. */
export function classifyExtensionsRead(input: unknown): ExtensionsRead {
  if (!isRecord(input)) return { kind: 'unavailable', code: null }
  if (hasExactKeys(input, ['code', 'correlation', 'retryable', 'stage'])
    && input.code === 'extensions-store-unavailable'
    && input.stage === 'local-system'
    && input.retryable === true
    && typeof input.correlation === 'string'
    && input.correlation.length > 0) {
    return { kind: 'unavailable', code: 'extensions-store-unavailable' }
  }
  if (!hasExactKeys(input, ['capturedAt', 'entries', 'state']) || input.state !== 'read') {
    return { kind: 'unavailable', code: null }
  }
  if (typeof input.capturedAt !== 'string') return { kind: 'unavailable', code: null }
  const entries = input.entries
  if (!isRecord(entries) || !hasExactKeys(entries, ['agents', 'connectors', 'plugins', 'skills'])) {
    return { kind: 'unavailable', code: null }
  }
  const categories = {} as Record<ExtensionsKind, ExtensionsCategoryRead>
  for (const kind of EXTENSION_KINDS) {
    const category = classifyCategory(entries[kind])
    if (category === null) return { kind: 'unavailable', code: null }
    categories[kind] = category
  }
  return { kind: 'read', capturedAt: input.capturedAt, categories }
}

export async function readExtensions(
  fetcher: ExtensionsFetch = fetch,
  createSignal: () => AbortSignal = timeoutSignal,
): Promise<ExtensionsRead> {
  try {
    const response = await fetcher(SAGE_EXTENSIONS_PATH, {
      method: 'GET',
      cache: 'no-store',
      signal: createSignal(),
    })
    if (!response.ok) return { kind: 'unavailable', code: null }
    return classifyExtensionsRead(await response.json())
  } catch {
    return { kind: 'unavailable', code: null }
  }
}

export function createExtensionsController(options: {
  readonly fetcher?: ExtensionsFetch
  readonly createSignal?: () => AbortSignal
} = {}): ExtensionsController {
  const fetcher = options.fetcher ?? fetch
  const createSignal = options.createSignal ?? timeoutSignal
  const listeners = new Set<(snapshot: ExtensionsControllerSnapshot) => void>()
  let current: ExtensionsControllerSnapshot = { read: { kind: 'unavailable', code: null } }
  let tail: Promise<void> = Promise.resolve()

  const publish = (snapshot: ExtensionsControllerSnapshot): void => {
    current = snapshot
    for (const listener of listeners) listener(snapshot)
  }
  const enqueue = <Result>(operation: () => Promise<Result>): Promise<Result> => {
    const result = tail.then(operation, operation)
    tail = result.then(() => undefined, () => undefined)
    return result
  }

  return {
    snapshot: () => current,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    refresh: () => enqueue(async (): Promise<ExtensionsRead> => {
      const read = await readExtensions(fetcher, createSignal)
      publish({ read })
      return read
    }),
  }
}
