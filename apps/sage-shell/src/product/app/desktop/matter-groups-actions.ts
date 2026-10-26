import { SAGE_REQUEST_TIMEOUT_MS } from '../../contracts.js'

/** L1-B (ADR-0321): the matter-groups action posts — thin wrappers over the admitted
 *  `/.sage/matter-groups` route.
 *
 *  QDR.O04: membership is NOT a follow-up any more. The route has accepted `assign`
 *  (add/remove, up to 32 targets) since Ticket 049; only the client half was missing, so the
 *  UI note that said "成员变更尚未接通" was describing a gap that did not exist on the wire. */
const MATTER_GROUPS_PATH = '/.sage/matter-groups'

export interface MatterGroupsActionResult {
  readonly ok: boolean
  readonly code: string | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

const TRANSPORT_REFUSALS: Readonly<Record<number, string>> = {
  400: 'invalid-matter-groups-request', 403: 'caller-denied', 405: 'method-not-allowed',
  413: 'request-too-large', 415: 'content-type-rejected',
}

async function post(body: Record<string, unknown>): Promise<MatterGroupsActionResult> {
  try {
    const response = await fetch(MATTER_GROUPS_PATH, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store', signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS),
    })
    const transportRefusal = TRANSPORT_REFUSALS[response.status]
    if (transportRefusal !== undefined) return { ok: false, code: transportRefusal }
    if (!response.ok) return { ok: false, code: 'matter-groups-failed' }
    const result: unknown = await response.json()
    if (!isRecord(result)) return { ok: false, code: 'matter-groups-failed' }
    const code = typeof result.code === 'string' && result.code !== '' ? result.code : null
    // `batch` is the membership answer. Leaving it out made a successful assign read as a refusal.
    return {
      ok: result.state === 'created' || result.state === 'renamed' || result.state === 'removed' || result.state === 'batch',
      code,
    }
  } catch {
    return { ok: false, code: 'matter-groups-failed' }
  }
}

export const createDesktopMatterGroup = (name: string): Promise<MatterGroupsActionResult> =>
  post({ action: 'create', name })

export const renameDesktopMatterGroup = (groupId: string, name: string): Promise<MatterGroupsActionResult> =>
  post({ action: 'rename', groupId, name })

export const removeDesktopMatterGroup = (groupId: string): Promise<MatterGroupsActionResult> =>
  post({ action: 'remove', groupId })

/** QDR.O04: assign or unassign matters. `targets` is the batch — the route accepts up to 32.
 *
 *  A single-element array is a normal case, not a special one: the same call covers "this one"
 *  and "these many", which is what makes the UI's bulk path and its single path share one
 *  contract instead of two. */
export const assignDesktopMatterGroup = (
  groupId: string,
  operation: 'add' | 'remove',
  targets: readonly string[],
): Promise<MatterGroupsActionResult> =>
  post({ action: 'assign', groupId, operation, targets: [...targets] })
