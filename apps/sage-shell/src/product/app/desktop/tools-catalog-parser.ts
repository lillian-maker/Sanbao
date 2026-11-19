/** A11: the renderer side of the tool catalog slot. Strict per-field validation: a malformed
 *  slot is the named unavailable, never a partially rendered list. An absent slot stays
 *  `undefined` so the pane can tell "producer predates this read" from "read failed". */

export interface DesktopToolCatalogEntry {
  readonly name: string
  readonly description: string
  readonly parameterNames: readonly string[]
  readonly requiredParameters: readonly string[]
  readonly source: 'mcp' | 'shared'
  readonly connectorId: string | null
  readonly connectorGrants: number | null
}

export type DesktopToolsCatalog =
  | {
      readonly state: 'read'
      readonly grantsState: 'read' | 'unavailable'
      readonly entries: readonly DesktopToolCatalogEntry[]
    }
  | { readonly state: 'unavailable', readonly code: string }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

const strings = (value: unknown): readonly string[] | null =>
  Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : null

function parseEntry(value: unknown): DesktopToolCatalogEntry | null {
  if (!isRecord(value)) return null
  const { name, description, parameterNames, requiredParameters, source, connectorId, connectorGrants } = value
  const params = strings(parameterNames)
  const required = strings(requiredParameters)
  if (typeof name !== 'string' || name === '' || typeof description !== 'string'
    || params === null || required === null
    || (source !== 'mcp' && source !== 'shared')
    || (connectorId !== null && (typeof connectorId !== 'string' || connectorId === ''))
    || (connectorGrants !== null && !isCount(connectorGrants))) return null
  return { name, description, parameterNames: params, requiredParameters: required, source, connectorId, connectorGrants }
}

export function parseToolsCatalog(value: unknown): DesktopToolsCatalog | undefined {
  if (value === undefined || value === null) return undefined
  if (!isRecord(value)) return { state: 'unavailable', code: 'tools-catalog-unreadable' }
  if (value.state === 'unavailable') {
    return {
      state: 'unavailable',
      code: typeof value.code === 'string' && value.code !== '' ? value.code : 'tools-catalog-unavailable',
    }
  }
  if (value.state !== 'read' || !Array.isArray(value.entries)) return { state: 'unavailable', code: 'tools-catalog-unreadable' }
  const entries: DesktopToolCatalogEntry[] = []
  for (const row of value.entries) {
    const entry = parseEntry(row)
    if (entry === null) return { state: 'unavailable', code: 'tools-catalog-unreadable' }
    entries.push(entry)
  }
  return { state: 'read', grantsState: value.grantsState === 'read' ? 'read' : 'unavailable', entries }
}
