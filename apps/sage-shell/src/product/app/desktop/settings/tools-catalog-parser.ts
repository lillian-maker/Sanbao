/** A11: the renderer side of the tool catalog slot. Strict per-field validation: a malformed
 *  slot is the named unavailable, never a partially rendered list. An absent slot stays
 *  `undefined` so the pane can tell "producer predates this read" from "read failed". */
import { isNonEmptyString, isRecord, isSafeCount, parseArrayStrict } from '../../../../base/record.js'

export interface DesktopToolCatalogConnectorGrantsByClass {
  readonly readonly: number
  readonly feedback: number
  readonly write: number
  readonly all: number
}

export interface DesktopToolCatalogEntry {
  readonly name: string
  readonly description: string
  readonly parameterNames: readonly string[]
  readonly requiredParameters: readonly string[]
  readonly source: 'mcp' | 'shared'
  readonly connectorId: string | null
  readonly connectorGrants: number | null
  readonly toolClass?: 'readonly' | 'feedback' | 'write'
  readonly connectorGrantsByClass?: DesktopToolCatalogConnectorGrantsByClass
}

export type DesktopToolsCatalog =
  | {
      readonly state: 'read'
      readonly grantsState: 'read' | 'unavailable'
      readonly entries: readonly DesktopToolCatalogEntry[]
    }
  | { readonly state: 'unavailable', readonly code: string }

const strings = (value: unknown): readonly string[] | null =>
  Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : null

const TOOL_CLASSES = new Set(['readonly', 'feedback', 'write'])

function parseGrantsByClass(value: unknown): DesktopToolCatalogConnectorGrantsByClass | null | undefined {
  if (value === undefined) return undefined
  if (!isRecord(value)) return null
  const { readonly: ro, feedback, write, all } = value
  if (!isSafeCount(ro) || !isSafeCount(feedback) || !isSafeCount(write) || !isSafeCount(all)) return null
  return { readonly: ro, feedback, write, all }
}

function parseEntry(value: unknown): DesktopToolCatalogEntry | null {
  if (!isRecord(value)) return null
  const { name, description, parameterNames, requiredParameters, source, connectorId, connectorGrants } = value
  const params = strings(parameterNames)
  const required = strings(requiredParameters)
  if (!isNonEmptyString(name) || typeof description !== 'string'
    || params === null || required === null
    || (source !== 'mcp' && source !== 'shared')
    || (connectorId !== null && !isNonEmptyString(connectorId))
    || (connectorGrants !== null && !isSafeCount(connectorGrants))) return null
  const toolClass = value.toolClass === undefined
    ? undefined
    : (typeof value.toolClass === 'string' && TOOL_CLASSES.has(value.toolClass) ? value.toolClass as 'readonly' | 'feedback' | 'write' : null)
  if (toolClass === null) return null
  const grantsByClass = parseGrantsByClass(value.connectorGrantsByClass)
  if (grantsByClass === null) return null
  return {
    name,
    description,
    parameterNames: params,
    requiredParameters: required,
    source,
    connectorId,
    connectorGrants,
    ...(toolClass === undefined ? {} : { toolClass }),
    ...(grantsByClass === undefined ? {} : { connectorGrantsByClass: grantsByClass }),
  }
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
  if (value.state !== 'read') return { state: 'unavailable', code: 'tools-catalog-unreadable' }
  const entries = parseArrayStrict(value.entries, parseEntry)
  if (entries === null) return { state: 'unavailable', code: 'tools-catalog-unreadable' }
  return { state: 'read', grantsState: value.grantsState === 'read' ? 'read' : 'unavailable', entries }
}
