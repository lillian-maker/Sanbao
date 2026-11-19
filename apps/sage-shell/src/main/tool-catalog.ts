/** A11: the read-only tool catalog.
 *
 * The rows come from the host's `tools/catalog` bridge read — the same `ctx.tools.schemas()`
 * list the model is offered, global layer only. Main adds the two facts the registry cannot
 * carry:
 *
 * - `source`: `mcp` is the `mcp__<connector>__<tool>` name convention; every other global
 *   registration is `shared`. Builtin and preset tools land in ONE bucket because the runtime
 *   registers both without an origin field — a three-way split would be an invented fact.
 * - `connectorGrants`: live connector-scope approval grants for that connector. `list()` is
 *   the read-only revocation surface; `covers()` is deliberately not used here because a
 *   covering `allowedOnce` grant is consumed by the match itself.
 *
 * Fail closed: an unreadable answer or a malformed row is the named `unavailable`, never a
 * partial catalog.
 */
import type { ApprovalGrantView, ToolCatalogEntry, ToolsCatalogStatus } from '../appservice/contracts.js'

import { approvalConnectorId } from './approval-grants.js'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const stringList = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []

export function createToolsCatalogReader(deps: {
  readonly callBridge: (endpoint: string, payload: readonly unknown[]) => Promise<unknown>
  readonly grants?: { readonly list: () => readonly ApprovalGrantView[] | null }
}): () => Promise<ToolsCatalogStatus> {
  return async () => {
    const unavailable = (code: string): ToolsCatalogStatus => ({ state: 'unavailable', source: 'tools-catalog', code })
    let answer: unknown
    try {
      answer = await deps.callBridge('tools/catalog', [{}])
    } catch {
      return unavailable('tools-catalog-unavailable')
    }
    if (!isRecord(answer)) return unavailable('tools-catalog-unavailable')
    if (answer.ok !== true) {
      return unavailable(typeof answer.code === 'string' && answer.code !== '' ? answer.code : 'tools-catalog-unavailable')
    }
    if (!isRecord(answer.result) || !Array.isArray(answer.result.tools)) return unavailable('tools-catalog-unreadable')

    const entries: ToolCatalogEntry[] = []
    for (const row of answer.result.tools) {
      if (!isRecord(row) || typeof row.name !== 'string' || row.name === '') return unavailable('tools-catalog-unreadable')
      const connectorId = approvalConnectorId(row.name)
      entries.push({
        name: row.name,
        description: typeof row.description === 'string' ? row.description : '',
        parameterNames: stringList(row.parameterNames),
        requiredParameters: stringList(row.requiredParameters),
        source: connectorId === null ? 'shared' : 'mcp',
        connectorId,
        connectorGrants: null,
      })
    }

    const grants = deps.grants?.list() ?? null
    if (grants === null) {
      return { state: 'read', source: 'tools-catalog', scope: 'global', entries, grantsState: 'unavailable' }
    }
    const connectorCounts = new Map<string, number>()
    for (const grant of grants) {
      if (grant.scope === 'connector') connectorCounts.set(grant.ref, (connectorCounts.get(grant.ref) ?? 0) + 1)
    }
    return {
      state: 'read',
      source: 'tools-catalog',
      scope: 'global',
      grantsState: 'read',
      entries: entries.map((entry) => entry.connectorId === null
        ? entry
        : { ...entry, connectorGrants: connectorCounts.get(entry.connectorId) ?? 0 }),
    }
  }
}
