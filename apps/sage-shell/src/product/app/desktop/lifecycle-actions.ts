/** R5 / R7 / R8 client halves, kept out of `client.ts` and `client-readout-parsers.ts` so both
 *  stay under the desktop 800-line contract.
 *
 *  Three families, one reason to live together: each is a single call the surface makes outside
 *  the state read — take an acceptance decision, open one knowledge base, fork a draft from a
 *  message. Types and parsers stay next to their calls so a wire change cannot update one half. */
import { SAGE_REQUEST_TIMEOUT_MS } from '../../contracts.js'
import { parseKnowledgeBase, type DesktopKnowledgeBase } from './client-readout-parsers.js'

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** R5: one stored acceptance decision. `reason` is the user's own words (empty only on an
 *  acceptance), and `artifactVersion` is null when the decision named no version. */
export interface DesktopAcceptanceDecision {
  readonly decisionId: string
  readonly matterRef: string
  readonly outcome: 'accepted' | 'returned'
  readonly reason: string
  readonly artifactVersion: string | null
  readonly decidedAt: string
}

export interface DesktopAcceptanceLock {
  readonly matterRef: string
  readonly artifactVersion: string
  readonly lockedAt: string
}

/** R5: the acceptance slot. `unavailable` names the store; it never renders as "no decisions". */
export type DesktopAcceptance =
  | {
    readonly state: 'read'
    readonly decisions: readonly DesktopAcceptanceDecision[]
    readonly locks: readonly DesktopAcceptanceLock[]
  }
  | { readonly state: 'unavailable'; readonly reason: string }

export function parseAcceptance(input: unknown): DesktopAcceptance | null {
  if (!isRecord(input) || (input.state !== 'read' && input.state !== 'unavailable')) return null
  if (input.state === 'unavailable') {
    return typeof input.reason === 'string' && input.reason !== ''
      ? { state: 'unavailable', reason: input.reason }
      : null
  }
  if (!Array.isArray(input.decisions) || !Array.isArray(input.locks)) return null
  const decisions: DesktopAcceptanceDecision[] = []
  for (const entry of input.decisions) {
    if (!isRecord(entry)
      || typeof entry.decisionId !== 'string' || entry.decisionId === ''
      || typeof entry.matterRef !== 'string' || entry.matterRef === ''
      || (entry.outcome !== 'accepted' && entry.outcome !== 'returned')
      || typeof entry.reason !== 'string'
      || (entry.artifactVersion !== null && typeof entry.artifactVersion !== 'string')
      || typeof entry.decidedAt !== 'string' || entry.decidedAt === '') return null
    decisions.push({
      decisionId: entry.decisionId,
      matterRef: entry.matterRef,
      outcome: entry.outcome,
      reason: entry.reason,
      artifactVersion: entry.artifactVersion,
      decidedAt: entry.decidedAt,
    })
  }
  const locks: DesktopAcceptanceLock[] = []
  for (const entry of input.locks) {
    if (!isRecord(entry)
      || typeof entry.matterRef !== 'string' || entry.matterRef === ''
      || typeof entry.artifactVersion !== 'string' || entry.artifactVersion === ''
      || typeof entry.lockedAt !== 'string' || entry.lockedAt === '') return null
    locks.push({ matterRef: entry.matterRef, artifactVersion: entry.artifactVersion, lockedAt: entry.lockedAt })
  }
  return { state: 'read', decisions, locks }
}

/** R8: one knowledge entry on the detail read. */
export interface DesktopKnowledgeEntry {
  readonly entryId: string
  readonly baseId: string
  readonly title: string
  readonly content: string
  readonly createdAt: string
  readonly sourceRef: string | null
}

/** R8: the detail of one named base, or the reason it could not be read. */
export type DesktopKnowledgeBaseDetail =
  | {
    readonly state: 'read'
    readonly base: DesktopKnowledgeBase
    readonly entries: readonly DesktopKnowledgeEntry[]
  }
  | { readonly state: 'unavailable'; readonly reason: string }

export function parseKnowledgeBaseDetail(input: unknown): DesktopKnowledgeBaseDetail | null {
  if (!isRecord(input)) return null
  if (input.state === 'unavailable') {
    return typeof input.reason === 'string' && input.reason !== ''
      ? { state: 'unavailable', reason: input.reason }
      : null
  }
  if (input.state !== 'read' || !Array.isArray(input.entries)) return null
  const base = parseKnowledgeBase(input.base)
  if (base === null) return null
  const entries: DesktopKnowledgeEntry[] = []
  for (const entry of input.entries) {
    if (!isRecord(entry)
      || typeof entry.entryId !== 'string' || entry.entryId === ''
      || typeof entry.baseId !== 'string' || entry.baseId === ''
      || typeof entry.title !== 'string'
      || typeof entry.content !== 'string'
      || typeof entry.createdAt !== 'string'
      || (entry.sourceRef !== null && typeof entry.sourceRef !== 'string')) return null
    entries.push({
      entryId: entry.entryId,
      baseId: entry.baseId,
      title: entry.title,
      content: entry.content,
      createdAt: entry.createdAt,
      sourceRef: entry.sourceRef,
    })
  }
  return { state: 'read', base, entries }
}

/** R8: open one knowledge base. A detail read is not a list read: `unavailable` with
 *  `knowledge-base-not-found` means the named base is gone, not that the store is unreadable. */
export async function readDesktopKnowledgeBase(baseId: string): Promise<DesktopKnowledgeBaseDetail> {
  try {
    const response = await fetch(`/.sage/knowledge/detail?baseId=${encodeURIComponent(baseId)}`, {
      method: 'GET', cache: 'no-store', signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS),
    })
    const result: unknown = await response.json().catch(() => undefined)
    return parseKnowledgeBaseDetail(result)
      ?? { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  } catch {
    return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  }
}

/** R5: take one acceptance decision. A receipt is not a projection — the caller re-reads state
 *  for the new decision list and lock, exactly like the knowledge create. */
export type DesktopAcceptanceDecideOutcome =
  | { readonly kind: 'saved'; readonly outcome: 'accepted' | 'returned'; readonly locked: boolean }
  | { readonly kind: 'refused'; readonly code: string }
  | { readonly kind: 'unavailable' }

export async function decideDesktopAcceptance(request: {
  readonly matterRef: string
  readonly outcome: 'accepted' | 'returned'
  readonly reason: string
  readonly artifactVersion: string | null
  readonly lock?: boolean
}): Promise<DesktopAcceptanceDecideOutcome> {
  try {
    const response = await fetch('/.sage/acceptance/decide', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      cache: 'no-store', signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS),
    })
    const result: unknown = await response.json().catch(() => undefined)
    if (!isRecord(result)) return { kind: 'unavailable' }
    if (result.state === 'saved' && isRecord(result.decision)
      && (result.decision.outcome === 'accepted' || result.decision.outcome === 'returned')) {
      return { kind: 'saved', outcome: result.decision.outcome, locked: result.lock !== null }
    }
    if (result.state === 'refused' && typeof result.code === 'string' && result.code !== '') {
      return { kind: 'refused', code: result.code }
    }
    return { kind: 'unavailable' }
  } catch {
    return { kind: 'unavailable' }
  }
}

/** R7: start a draft from one message. The source rides the create itself, so the reply menu
 *  needs no second route; the created matter names the origin through the conversion payload. */
export async function forkDesktopDraft(rawInput: string, source: { readonly sessionId: string, readonly turn: number }): Promise<{ readonly ok: boolean, readonly draftId: string | null, readonly code: string | null }> {
  try {
    const response = await fetch('/.sage/draft/create', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rawInput, forkSource: source }),
      cache: 'no-store', signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS),
    })
    const result: unknown = await response.json().catch(() => undefined)
    if (response.ok && isRecord(result) && result.state === 'unlocked' && Array.isArray(result.drafts)) {
      const latest = result.drafts.at(-1)
      if (isRecord(latest) && typeof latest.draftId === 'string' && latest.draftId !== '') {
        return { ok: true, draftId: latest.draftId, code: null }
      }
    }
    return { ok: false, draftId: null, code: isRecord(result) && typeof result.code === 'string' ? result.code : 'draft-unavailable' }
  } catch {
    return { ok: false, draftId: null, code: 'draft-unavailable' }
  }
}

