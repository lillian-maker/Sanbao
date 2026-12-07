/**
 * MEM100-02 (ADR-0634): On-demand lazy registrar for the 53 built-in expert presets.
 *
 * Instead of eagerly mounting 53 `@deepseek-ai/dsh-agent-preset` Cordis fiber subtrees at Host
 * boot (+83.5 MB resident memory, 6,527 lines of duplicated YAML), `sage-expert-presets.patch.yml`
 * ships `[]` at top-level plus one shared `standard` plugin template and 53 compact seat persona
 * descriptors.
 *
 * This installer wraps the underlying `AgentPresetRegistry` service implementation so:
 * 1. `list()` / `remoteExportList()` / `compositionInventory()` advertise all 53 authorized seats
 *    immediately at boot (`observeRuntimeEffective`) with 0 eager fiber allocations.
 * 2. Explicit user overrides in `cordis.local.patch.yml` (`definitions.has(id)` at boot) take
 *    precedence untouched.
 * 3. The first `resolve`, `mount`, `recompose`, `select`, `acquireScope`, or `readDocument` call
 *    targeting an unmounted expert seat single-flights `agentPresets.register(definition)` using
 *    the `standard` preset's resolution context (`baseUrl`).
 */
import { existsSync, readFileSync } from 'node:fs'
import { isRecord } from '../base/record.js'

const TEMPLATE_PREFIX = '# @sage-expert-template-json: '
const SEAT_PREFIX = '# @sage-expert-seat-json: '

export interface LazyExpertSeatDescriptor {
  readonly id: string
  readonly order: number
  readonly name: string
  readonly prefix: string
  readonly suffix?: string
}

export interface ParsedLazyExpertCatalog {
  readonly templatePlugins: readonly Record<string, unknown>[]
  readonly seats: readonly LazyExpertSeatDescriptor[]
}

export function parseLazyExpertPresetsCatalog(rawText: string): ParsedLazyExpertCatalog | null {
  let templatePlugins: readonly Record<string, unknown>[] | null = null
  const seats: LazyExpertSeatDescriptor[] = []
  const seen = new Set<string>()

  for (const rawLine of rawText.split('\n')) {
    const line = rawLine.trim()
    if (line.startsWith(TEMPLATE_PREFIX)) {
      try {
        const parsed: unknown = JSON.parse(line.slice(TEMPLATE_PREFIX.length))
        if (!Array.isArray(parsed) || parsed.length === 0 || !parsed.every((item) => isRecord(item))) {
          return null
        }
        templatePlugins = parsed
      } catch {
        return null
      }
      continue
    }
    if (line.startsWith(SEAT_PREFIX)) {
      try {
        const parsed: unknown = JSON.parse(line.slice(SEAT_PREFIX.length))
        if (
          !isRecord(parsed)
          || typeof parsed.id !== 'string'
          || parsed.id.trim() === ''
          || typeof parsed.order !== 'number'
          || !Number.isFinite(parsed.order)
          || typeof parsed.name !== 'string'
          || typeof parsed.prefix !== 'string'
          || (parsed.suffix !== undefined && typeof parsed.suffix !== 'string')
        ) {
          return null
        }
        if (seen.has(parsed.id)) return null
        seen.add(parsed.id)
        seats.push({
          id: parsed.id,
          order: parsed.order,
          name: parsed.name,
          prefix: parsed.prefix,
          ...(parsed.suffix === undefined ? {} : { suffix: parsed.suffix }),
        })
      } catch {
        return null
      }
    }
  }

  if (templatePlugins === null || seats.length === 0) return null
  return { templatePlugins, seats }
}

export function buildSeatPluginsFromTemplate(
  templatePlugins: readonly Record<string, unknown>[],
  seat: LazyExpertSeatDescriptor,
): Record<string, unknown>[] {
  const cloned = structuredClone(templatePlugins) as Record<string, unknown>[]
  const personaIdx = cloned.findIndex((row) => row.id === 'persona')
  const personaConfig: Record<string, unknown> = {
    prefix: seat.prefix,
    ...(seat.suffix === undefined ? {} : { suffix: seat.suffix }),
  }
  if (personaIdx >= 0) {
    cloned[personaIdx] = {
      ...cloned[personaIdx],
      config: personaConfig,
    }
  } else {
    cloned.unshift({
      id: 'persona',
      name: '@deepseek-ai/dsh-persona',
      config: personaConfig,
    })
  }
  return cloned
}

interface PresetRowLike {
  readonly id: string
  readonly name?: string
  readonly description?: string
  readonly order?: number
  readonly broken?: string
  readonly isDefault?: boolean
}

interface RegistryImplLike {
  defaultId: string
  definitions?: Map<string, { readonly context?: unknown; readonly config?: unknown }>
  register: (definition: Record<string, unknown>) => Promise<() => Promise<void>>
  list: () => Promise<PresetRowLike[]>
  remoteExportList: () => Promise<{ presets: PresetRowLike[] }>
  resolve: (id?: string) => Promise<unknown>
  mount: (agentCtx: unknown, id?: string) => Promise<unknown>
  recompose?: (agentCtx: unknown, id: string) => Promise<unknown>
  select?: (agent: unknown, agentPreset: string) => Promise<unknown>
  acquireScope?: (id?: string) => Promise<unknown>
  readDocument?: (agentPreset: string) => Promise<unknown>
  compositionInventory?: () => Promise<Array<Record<string, unknown>>>
}

function unwrapServiceTarget(service: Record<string, unknown>): RegistryImplLike | null {
  let cursor: unknown = service
  for (let depth = 0; depth < 6 && isRecord(cursor); depth += 1) {
    if (Object.hasOwn(cursor, 'definitions') && (cursor as { definitions?: unknown }).definitions instanceof Map) {
      return cursor as unknown as RegistryImplLike
    }
    const proto: unknown = Object.getPrototypeOf(cursor)
    if (!isRecord(proto) || proto === Object.prototype) break
    cursor = proto
  }
  if (typeof service.register === 'function' && typeof service.list === 'function') {
    return service as unknown as RegistryImplLike
  }
  return null
}

function sortPresetRows<T extends { readonly id: string; readonly order?: number }>(rows: T[]): T[] {
  return rows.sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.id.localeCompare(b.id))
}

export function installLazyExpertPresets(
  ctx: { readonly get?: (name: string) => unknown },
  expertPresetsPatchPath: string | undefined,
): () => Promise<void> {
  if (expertPresetsPatchPath === undefined || !existsSync(expertPresetsPatchPath)) {
    return async () => {}
  }
  let catalog: ParsedLazyExpertCatalog | null = null
  try {
    catalog = parseLazyExpertPresetsCatalog(readFileSync(expertPresetsPatchPath, 'utf8'))
  } catch {
    catalog = null
  }
  if (catalog === null || typeof ctx.get !== 'function') {
    return async () => {}
  }
  let accessed: unknown
  try {
    accessed = ctx.get('agentPresets')
  } catch {
    accessed = undefined
  }
  if (!isRecord(accessed)) {
    return async () => {}
  }
  const target = unwrapServiceTarget(accessed)
  if (target === null) {
    return async () => {}
  }

  const { templatePlugins, seats } = catalog
  const seatsById = new Map(seats.map((seat) => [seat.id, seat]))
  const mountedByLazy = new Set<string>()
  const inFlight = new Map<string, Promise<void>>()
  const disposers: Array<() => Promise<void>> = []

  const origRegister = target.register
  const origList = target.list
  const origRemoteExportList = target.remoteExportList
  const origResolve = target.resolve
  const origMount = target.mount
  const origRecompose = target.recompose
  const origSelect = target.select
  const origAcquireScope = target.acquireScope
  const origReadDocument = target.readDocument
  const origCompositionInventory = target.compositionInventory

  const isAlreadyRegistered = (id: string): boolean => {
    if (target.definitions instanceof Map) return target.definitions.has(id)
    return mountedByLazy.has(id)
  }

  const resolveRegistrationReceiver = (): unknown => {
    const standardCtx = target.definitions instanceof Map
      ? target.definitions.get('standard')?.context
      : undefined
    if (isRecord(standardCtx) && typeof (standardCtx as { get?: unknown }).get === 'function') {
      try {
        const bound = (standardCtx as { get: (name: string) => unknown }).get('agentPresets')
        if (isRecord(bound)) return bound
      } catch {
        // Fall back to accessed service wrapper
      }
    }
    return accessed
  }

  const ensureMounted = async (requestedId: string | undefined, receiver: RegistryImplLike): Promise<void> => {
    const wanted = requestedId ?? receiver.defaultId
    if (typeof wanted !== 'string' || wanted === '') return
    const seat = seatsById.get(wanted)
    if (seat === undefined || isAlreadyRegistered(wanted)) return

    let pending = inFlight.get(wanted)
    if (pending === undefined) {
      pending = (async () => {
        if (isAlreadyRegistered(wanted)) return
        const plugins = buildSeatPluginsFromTemplate(templatePlugins, seat)
        const registerReceiver = resolveRegistrationReceiver()
        const unregister = await origRegister.call(registerReceiver, {
          id: seat.id,
          order: seat.order,
          name: seat.name,
          plugins,
        })
        mountedByLazy.add(seat.id)
        if (typeof unregister === 'function') {
          disposers.push(unregister)
        }
      })().finally(() => {
        inFlight.delete(wanted)
      })
      inFlight.set(wanted, pending)
    }
    await pending
  }

  target.list = async function wrappedList(this: RegistryImplLike): Promise<PresetRowLike[]> {
    const mountedRows = await origList.call(this)
    const presentIds = new Set(mountedRows.map((row) => row.id))
    const standardBroken = mountedRows.find((row) => row.id === 'standard')?.broken
    const merged: PresetRowLike[] = [...mountedRows]
    for (const seat of seats) {
      if (presentIds.has(seat.id)) continue
      merged.push({
        id: seat.id,
        name: seat.name,
        order: seat.order,
        ...(standardBroken === undefined ? {} : { broken: standardBroken }),
      })
    }
    return sortPresetRows(merged)
  }

  target.remoteExportList = async function wrappedRemoteExportList(this: RegistryImplLike): Promise<{ presets: PresetRowLike[] }> {
    const defaultId = this.defaultId
    const rows = await target.list.call(this)
    return {
      presets: rows.map((row) => ({ ...row, isDefault: row.id === defaultId })),
    }
  }

  target.resolve = async function wrappedResolve(this: RegistryImplLike, id?: string): Promise<unknown> {
    await ensureMounted(id, this)
    return origResolve.call(this, id)
  }

  target.mount = async function wrappedMount(this: RegistryImplLike, agentCtx: unknown, id?: string): Promise<unknown> {
    await ensureMounted(id, this)
    return origMount.call(this, agentCtx, id)
  }

  if (typeof origRecompose === 'function') {
    target.recompose = async function wrappedRecompose(this: RegistryImplLike, agentCtx: unknown, id: string): Promise<unknown> {
      await ensureMounted(id, this)
      return origRecompose.call(this, agentCtx, id)
    }
  }

  if (typeof origSelect === 'function') {
    target.select = async function wrappedSelect(this: RegistryImplLike, agent: unknown, agentPreset: string): Promise<unknown> {
      await ensureMounted(agentPreset, this)
      return origSelect.call(this, agent, agentPreset)
    }
  }

  if (typeof origAcquireScope === 'function') {
    target.acquireScope = async function wrappedAcquireScope(this: RegistryImplLike, id?: string): Promise<unknown> {
      await ensureMounted(id, this)
      return origAcquireScope.call(this, id)
    }
  }

  if (typeof origReadDocument === 'function') {
    target.readDocument = async function wrappedReadDocument(this: RegistryImplLike, agentPreset: string): Promise<unknown> {
      await ensureMounted(agentPreset, this)
      return origReadDocument.call(this, agentPreset)
    }
  }

  if (typeof origCompositionInventory === 'function') {
    const templateRowSummaries = templatePlugins.map((plugin) => ({
      id: typeof plugin.id === 'string' ? plugin.id : '',
      name: typeof plugin.name === 'string' ? plugin.name : '',
      state: plugin.disabled === true ? 'disabled' : 'lazy',
    }))
    target.compositionInventory = async function wrappedCompositionInventory(this: RegistryImplLike): Promise<Array<Record<string, unknown>>> {
      const mounted = await origCompositionInventory.call(this)
      const presentIds = new Set(mounted.map((item) => String(item.id ?? '')))
      const standardBroken = mounted.find((item) => item.id === 'standard')?.broken
      const defaultId = this.defaultId
      const merged = [...mounted]
      for (const seat of seats) {
        if (presentIds.has(seat.id)) continue
        merged.push({
          id: seat.id,
          name: seat.name,
          isDefault: seat.id === defaultId,
          ...(typeof standardBroken === 'string' ? { broken: standardBroken } : {}),
          rows: templateRowSummaries,
        })
      }
      return merged
    }
  }

  void origRemoteExportList
  return async () => {
    const toDispose = disposers.splice(0).reverse()
    await Promise.allSettled(toDispose.map((fn) => fn()))
  }
}
