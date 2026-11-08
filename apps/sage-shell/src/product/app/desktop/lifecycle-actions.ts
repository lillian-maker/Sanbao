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


/** R10: one notification as the desktop renders it. `readAt` is null until the user marks it. */
export interface DesktopNotification {
  readonly notificationId: string
  readonly kind: 'task' | 'service' | 'system'
  readonly title: string
  readonly body: string
  readonly readAt: string | null
  readonly createdAt: string
}

/** R10: the state slot. `unread` is recomputed here from `items` for the same reason main refuses
 *  a stored counter: one list, one count, no drift. `unavailable` names the store. */
export type DesktopNotifications =
  | { readonly state: 'read'; readonly items: readonly DesktopNotification[]; readonly unread: number }
  | { readonly state: 'unavailable'; readonly reason: string }

function parseNotificationRecord(input: unknown): DesktopNotification | null {
  if (!isRecord(input)
    || typeof input.notificationId !== 'string' || input.notificationId === ''
    || (input.kind !== 'task' && input.kind !== 'service' && input.kind !== 'system')
    || typeof input.title !== 'string'
    || typeof input.body !== 'string'
    || (input.readAt !== null && (typeof input.readAt !== 'string' || input.readAt === ''))
    || typeof input.createdAt !== 'string' || input.createdAt === '') return null
  return {
    notificationId: input.notificationId,
    kind: input.kind,
    title: input.title,
    body: input.body,
    readAt: input.readAt,
    createdAt: input.createdAt,
  }
}

export function parseNotifications(input: unknown): DesktopNotifications | null {
  if (!isRecord(input) || (input.state !== 'read' && input.state !== 'unavailable')) return null
  if (input.state === 'unavailable') {
    return typeof input.reason === 'string' && input.reason !== ''
      ? { state: 'unavailable', reason: input.reason }
      : null
  }
  if (!Array.isArray(input.items)) return null
  const items: DesktopNotification[] = []
  for (const entry of input.items) {
    const record = parseNotificationRecord(entry)
    if (record === null) return null
    items.push(record)
  }
  return { state: 'read', items, unread: items.reduce((count, item) => count + (item.readAt === null ? 1 : 0), 0) }
}

/** R11: one saved automation, mirrored from the wire. */
export interface DesktopAutomationDefinition {
  readonly definitionId: string
  readonly name: string
  readonly schedule: { readonly kind: 'manual' } | { readonly kind: 'minutes'; readonly everyMinutes: number }
  readonly playbookRef: string | null
  readonly enabled: boolean
  readonly nextRunAt: string | null
}

/** R11: one run row. `skipped` with `executor-not-wired` is the honest boundary of this batch. */
export interface DesktopAutomationRun {
  readonly runId: string
  readonly definitionId: string
  readonly startedAt: string
  readonly endedAt: string | null
  readonly outcome: 'running' | 'succeeded' | 'failed' | 'skipped'
  readonly reason: string | null
}

/** R11: the state slot. `schedulerState` is main's live timer fact. */
export type DesktopAutomation =
  | {
    readonly state: 'read'
    readonly definitions: readonly DesktopAutomationDefinition[]
    readonly runs: readonly DesktopAutomationRun[]
    readonly schedulerState: 'running' | 'stopped'
  }
  | { readonly state: 'unavailable'; readonly reason: string }

function parseAutomationSchedule(input: unknown): DesktopAutomationDefinition['schedule'] | null {
  if (!isRecord(input)) return null
  if (input.kind === 'manual') return Object.keys(input).length === 1 ? { kind: 'manual' } : null
  if (input.kind !== 'minutes') return null
  const everyMinutes = input.everyMinutes
  if (typeof everyMinutes !== 'number' || !Number.isSafeInteger(everyMinutes) || everyMinutes < 1 || everyMinutes > 10080) return null
  return { kind: 'minutes', everyMinutes }
}

function parseAutomationDefinition(input: unknown): DesktopAutomationDefinition | null {
  if (!isRecord(input)
    || typeof input.definitionId !== 'string' || input.definitionId === ''
    || typeof input.name !== 'string' || input.name === ''
    || (input.playbookRef !== null && (typeof input.playbookRef !== 'string' || input.playbookRef === ''))
    || typeof input.enabled !== 'boolean'
    || (input.nextRunAt !== null && (typeof input.nextRunAt !== 'string' || input.nextRunAt === ''))) return null
  const schedule = parseAutomationSchedule(input.schedule)
  if (schedule === null) return null
  return {
    definitionId: input.definitionId,
    name: input.name,
    schedule,
    playbookRef: input.playbookRef,
    enabled: input.enabled,
    nextRunAt: input.nextRunAt,
  }
}

function parseAutomationRun(input: unknown): DesktopAutomationRun | null {
  if (!isRecord(input)
    || typeof input.runId !== 'string' || input.runId === ''
    || typeof input.definitionId !== 'string' || input.definitionId === ''
    || typeof input.startedAt !== 'string' || input.startedAt === ''
    || (input.endedAt !== null && (typeof input.endedAt !== 'string' || input.endedAt === ''))
    || (input.outcome !== 'running' && input.outcome !== 'succeeded' && input.outcome !== 'failed' && input.outcome !== 'skipped')
    || (input.reason !== null && typeof input.reason !== 'string')) return null
  return {
    runId: input.runId,
    definitionId: input.definitionId,
    startedAt: input.startedAt,
    endedAt: input.endedAt,
    outcome: input.outcome,
    reason: input.reason,
  }
}

export function parseAutomation(input: unknown): DesktopAutomation | null {
  if (!isRecord(input) || (input.state !== 'read' && input.state !== 'unavailable')) return null
  if (input.state === 'unavailable') {
    return typeof input.reason === 'string' && input.reason !== ''
      ? { state: 'unavailable', reason: input.reason }
      : null
  }
  if (!Array.isArray(input.definitions) || !Array.isArray(input.runs)) return null
  if (input.schedulerState !== 'running' && input.schedulerState !== 'stopped') return null
  const definitions: DesktopAutomationDefinition[] = []
  for (const entry of input.definitions) {
    const definition = parseAutomationDefinition(entry)
    if (definition === null) return null
    definitions.push(definition)
  }
  const runs: DesktopAutomationRun[] = []
  for (const entry of input.runs) {
    const run = parseAutomationRun(entry)
    if (run === null) return null
    runs.push(run)
  }
  return { state: 'read', definitions, runs, schedulerState: input.schedulerState }
}

/** R10: the three notification writes share one route. A receipt is not a projection — the
 *  caller re-reads state for the new list and count. */
export type DesktopNotificationWriteRequest =
  | { readonly operation: 'mark-read'; readonly notificationId: string }
  | { readonly operation: 'mark-all-read' }
  | { readonly operation: 'record'; readonly kind: 'task' | 'service' | 'system'; readonly title: string; readonly body: string }

export type DesktopNotificationWriteOutcome =
  | { readonly kind: 'saved'; readonly record: DesktopNotification | null; readonly changed: number }
  | { readonly kind: 'refused'; readonly code: string }
  | { readonly kind: 'unavailable' }

export async function writeDesktopNotification(request: DesktopNotificationWriteRequest): Promise<DesktopNotificationWriteOutcome> {
  try {
    const response = await fetch('/.sage/notifications', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      cache: 'no-store', signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS),
    })
    const result: unknown = await response.json().catch(() => undefined)
    if (!isRecord(result)) return { kind: 'unavailable' }
    if (result.state === 'saved' && Number.isSafeInteger(result.changed) && (result.changed as number) >= 0) {
      const record = result.record === null ? null : parseNotificationRecord(result.record)
      if (result.record !== null && record === null) return { kind: 'unavailable' }
      return { kind: 'saved', record, changed: result.changed as number }
    }
    if (result.state === 'refused' && typeof result.code === 'string' && result.code !== '') {
      return { kind: 'refused', code: result.code }
    }
    return { kind: 'unavailable' }
  } catch {
    return { kind: 'unavailable' }
  }
}

/** R11: the four automation writes share one route. */
export type DesktopAutomationWriteRequest =
  | {
    readonly operation: 'save'
    readonly definition: {
      readonly definitionId?: string
      readonly name: string
      readonly schedule: DesktopAutomationDefinition['schedule']
      readonly playbookRef: string | null
      readonly enabled: boolean
    }
  }
  | { readonly operation: 'enable'; readonly definitionId: string }
  | { readonly operation: 'disable'; readonly definitionId: string }
  | { readonly operation: 'run-now'; readonly definitionId: string }

export type DesktopAutomationWriteOutcome =
  | { readonly kind: 'saved'; readonly definition: DesktopAutomationDefinition }
  | { readonly kind: 'ran'; readonly run: DesktopAutomationRun }
  | { readonly kind: 'refused'; readonly code: string }
  | { readonly kind: 'unavailable' }

export async function writeDesktopAutomation(request: DesktopAutomationWriteRequest): Promise<DesktopAutomationWriteOutcome> {
  try {
    const response = await fetch('/.sage/automation', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      cache: 'no-store', signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS),
    })
    const result: unknown = await response.json().catch(() => undefined)
    if (!isRecord(result)) return { kind: 'unavailable' }
    if (result.state === 'saved') {
      const definition = parseAutomationDefinition(result.definition)
      return definition === null ? { kind: 'unavailable' } : { kind: 'saved', definition }
    }
    if (result.state === 'ran') {
      const run = parseAutomationRun(result.run)
      return run === null ? { kind: 'unavailable' } : { kind: 'ran', run }
    }
    if (result.state === 'refused' && typeof result.code === 'string' && result.code !== '') {
      return { kind: 'refused', code: result.code }
    }
    return { kind: 'unavailable' }
  } catch {
    return { kind: 'unavailable' }
  }
}
