import { SAGE_REQUEST_TIMEOUT_MS } from '../../contracts.js'
import type { DesktopArtifactCard, DesktopArtifactPreview, DesktopArtifacts, DesktopMatterAdmin, DesktopMatterGroups, DesktopMatterList, DesktopMatterListItem, DesktopMatterTrigger, DesktopOnboarding, DesktopReviewFinding, DesktopReviewReport, DesktopReviews, DesktopRunMonitor, DesktopPlaybooks, DesktopSettingsLeaf, DesktopUsage, DesktopUsageTokens } from './client.js'

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
function safeCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER
}

/** T09: the knowledge readout as the desktop renders it. `read` carries the local bases and the
 *  Repo Wiki project rows; `unavailable` keeps the named reason. An absent/empty index is a
 *  real empty list, never a not-wired note. */
export interface DesktopKnowledgeBase {
  readonly baseId: string
  readonly name: string
  readonly scope: 'user' | 'workspace'
  readonly workspaceRefs: readonly string[]
  readonly documentCount: number
  readonly updatedAt: string
  readonly path: string
}

export interface DesktopRepoWikiProject {
  readonly workspaceId: string
  readonly title: string
  readonly status: 'ungenerated' | 'generated' | 'failed'
  readonly pageCount: number
  readonly cardCount: number
}

export interface DesktopReadoutDiagnostics {
  readonly harnessVersion: string | null
  readonly protocolVersion: string | null
  readonly profileGeneration: string | null
  readonly manifestSha256Short: string | null
  readonly manifestVerified: boolean
}

export function parseReadoutDiagnostics(value: unknown): DesktopReadoutDiagnostics | null {
  if (!isRecord(value)) return null
  const harnessVersion = typeof value.harnessVersion === 'string' && value.harnessVersion !== '' ? value.harnessVersion : null
  const protocolVersion = typeof value.protocolVersion === 'string' && value.protocolVersion !== '' ? value.protocolVersion : null
  const profileGeneration = typeof value.profileGeneration === 'string' && value.profileGeneration !== '' ? value.profileGeneration : null
  const manifestSha256Short = typeof value.manifestSha256Short === 'string' && value.manifestSha256Short !== '' ? value.manifestSha256Short : null
  const manifestVerified = value.manifestVerified === true
  if (harnessVersion === null && protocolVersion === null && profileGeneration === null && manifestSha256Short === null && !manifestVerified) {
    return null
  }
  return { harnessVersion, protocolVersion, profileGeneration, manifestSha256Short, manifestVerified }
}

export interface DesktopReadoutDomainStores {
  readonly briefs: number
  readonly specs: number
  readonly outcomes: number
  readonly goals: number
  readonly schedules: number
  readonly flowRuns: number
  readonly reviews: number
  readonly dreams: number
  readonly auditEvents: number
  readonly metricsIndicators: number
}

export function parseReadoutDomainStores(value: unknown): DesktopReadoutDomainStores | null {
  if (!isRecord(value)) return null
  const keys = ['briefs', 'specs', 'outcomes', 'goals', 'schedules', 'flowRuns', 'reviews', 'dreams', 'auditEvents', 'metricsIndicators'] as const
  const out: Record<string, number> = {}
  for (const k of keys) {
    const v = value[k]
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) return null
    out[k] = v
  }
  return out as unknown as DesktopReadoutDomainStores
}

export type DesktopReadoutKnowledge =
  | {
    readonly state: 'read'
    readonly bases: readonly DesktopKnowledgeBase[]
    readonly repoWiki: { readonly projects: readonly DesktopRepoWikiProject[] }
  }
  | { readonly state: 'unavailable'; readonly reason: string }

/** QDR.P07: one collaboration record as the desktop displays it. Mirrors the domain shape exactly;
 *  the renderer never invents a field the store did not commit. */
export interface DesktopCollaborationProject {
  readonly projectId: string
  readonly title: string
  readonly summary: string
  readonly status: 'backlog' | 'active' | 'review' | 'done'
  readonly createdAt: string
  readonly updatedAt: string
}

export interface DesktopCollaborationIssue {
  readonly issueId: string
  readonly projectId: string
  readonly title: string
  readonly summary: string
  readonly status: 'backlog' | 'active' | 'review' | 'done'
  readonly createdAt: string
  readonly updatedAt: string
}

/** The read half. `unavailable` carries no arrays: "no store" must never render as "no projects". */
export interface DesktopCollaborationDiscussion {
  readonly discussionId: string
  readonly title: string
  readonly summary: string
  readonly status: 'open' | 'waiting' | 'resolved'
  readonly participantCount: number
  readonly messageCount: number
  readonly createdAt: string
  readonly updatedAt: string
}

/** QDR.P09 我的工作：种类即筛选键。没有 status 字段——源工作台的处置动作只产生日志式
 *  反馈，不改状态；给它一个 status 就等于发明一个源产品没有的迁移。 */
export interface DesktopCollaborationWorkItem {
  readonly workItemId: string
  readonly title: string
  readonly summary: string
  readonly kind: 'needs' | 'clarification' | 'updates'
  readonly meta: string
  readonly createdAt: string
  readonly updatedAt: string
}

export type DesktopReadoutCollaboration =
  | {
    readonly state: 'read'
    readonly projects: readonly DesktopCollaborationProject[]
    readonly issues: readonly DesktopCollaborationIssue[]
    readonly discussions: readonly DesktopCollaborationDiscussion[]
    readonly workItems: readonly DesktopCollaborationWorkItem[]
  }
  | { readonly state: 'unavailable'; readonly reason: string }

const COLLAB_STATUSES = ['backlog', 'active', 'review', 'done'] as const
type CollaborationStatus = (typeof COLLAB_STATUSES)[number]

const isCollaborationStatus = (value: unknown): value is CollaborationStatus =>
  typeof value === 'string' && (COLLAB_STATUSES as readonly string[]).includes(value)

const parseCollaborationProject = (input: unknown): DesktopCollaborationProject | null => {
  if (!isRecord(input)) return null
  const { projectId, title, summary, status, createdAt, updatedAt } = input
  if (typeof projectId !== 'string' || projectId === '') return null
  if (typeof title !== 'string' || title === '') return null
  if (typeof summary !== 'string') return null
  if (!isCollaborationStatus(status)) return null
  if (typeof createdAt !== 'string' || Number.isNaN(Date.parse(createdAt))) return null
  if (typeof updatedAt !== 'string' || Number.isNaN(Date.parse(updatedAt))) return null
  return { projectId, title, summary, status, createdAt, updatedAt }
}

const DISCUSSION_STATUSES = ['open', 'waiting', 'resolved'] as const
type DiscussionStatus = (typeof DISCUSSION_STATUSES)[number]
const isDiscussionStatus = (value: unknown): value is DiscussionStatus =>
  typeof value === 'string' && (DISCUSSION_STATUSES as readonly string[]).includes(value)

const parseCollaborationDiscussion = (input: unknown): DesktopCollaborationDiscussion | null => {
  if (!isRecord(input)) return null
  const { discussionId, title, summary, status, participantCount, messageCount, createdAt, updatedAt } = input
  if (typeof discussionId !== 'string' || discussionId === '') return null
  if (typeof title !== 'string' || title === '') return null
  if (typeof summary !== 'string') return null
  if (!isDiscussionStatus(status)) return null
  if (typeof participantCount !== 'number' || !Number.isSafeInteger(participantCount) || participantCount < 0) return null
  if (typeof messageCount !== 'number' || !Number.isSafeInteger(messageCount) || messageCount < 0) return null
  if (typeof createdAt !== 'string' || Number.isNaN(Date.parse(createdAt))) return null
  if (typeof updatedAt !== 'string' || Number.isNaN(Date.parse(updatedAt))) return null
  return { discussionId, title, summary, status, participantCount, messageCount, createdAt, updatedAt }
}

const WORK_ITEM_KINDS = ['needs', 'clarification', 'updates'] as const
type WorkItemKind = (typeof WORK_ITEM_KINDS)[number]
const isWorkItemKind = (value: unknown): value is WorkItemKind =>
  typeof value === 'string' && (WORK_ITEM_KINDS as readonly string[]).includes(value)

const parseCollaborationWorkItem = (input: unknown): DesktopCollaborationWorkItem | null => {
  if (!isRecord(input)) return null
  const { workItemId, title, summary, kind, meta, createdAt, updatedAt } = input
  if (typeof workItemId !== 'string' || workItemId === '') return null
  if (typeof title !== 'string' || title === '') return null
  if (typeof summary !== 'string') return null
  if (!isWorkItemKind(kind)) return null
  if (typeof meta !== 'string') return null
  if (typeof createdAt !== 'string' || Number.isNaN(Date.parse(createdAt))) return null
  if (typeof updatedAt !== 'string' || Number.isNaN(Date.parse(updatedAt))) return null
  return { workItemId, title, summary, kind, meta, createdAt, updatedAt }
}

const parseCollaborationIssue = (input: unknown): DesktopCollaborationIssue | null => {
  if (!isRecord(input)) return null
  const { issueId, projectId, title, summary, status, createdAt, updatedAt } = input
  if (typeof issueId !== 'string' || issueId === '') return null
  if (typeof projectId !== 'string' || projectId === '') return null
  if (typeof title !== 'string' || title === '') return null
  if (typeof summary !== 'string') return null
  if (!isCollaborationStatus(status)) return null
  if (typeof createdAt !== 'string' || Number.isNaN(Date.parse(createdAt))) return null
  if (typeof updatedAt !== 'string' || Number.isNaN(Date.parse(updatedAt))) return null
  return { issueId, projectId, title, summary, status, createdAt, updatedAt }
}

export function parseReadoutCollaboration(input: unknown): DesktopReadoutCollaboration | null {
  if (!isRecord(input)) return null
  if (input.state === 'unavailable') {
    return typeof input.reason === 'string' && input.reason !== ''
      ? { state: 'unavailable', reason: input.reason }
      : null
  }
  if (input.state !== 'read') return null
  if (!Array.isArray(input.projects) || !Array.isArray(input.issues)) return null
  const projects: DesktopCollaborationProject[] = []
  for (const entry of input.projects) {
    const project = parseCollaborationProject(entry)
    if (project === null) return null
    projects.push(project)
  }
  const issues: DesktopCollaborationIssue[] = []
  for (const entry of input.issues) {
    const issue = parseCollaborationIssue(entry)
    if (issue === null) return null
    issues.push(issue)
  }
  // A pre-P08 payload has no discussions key; that is an older document, not damage.
  const discussions: DesktopCollaborationDiscussion[] = []
  if (input.discussions !== undefined) {
    if (!Array.isArray(input.discussions)) return null
    for (const entry of input.discussions) {
      const discussion = parseCollaborationDiscussion(entry)
      if (discussion === null) return null
      discussions.push(discussion)
    }
  }
  // Same tolerance as discussions: a pre-P09 payload has no workItems key.
  const workItems: DesktopCollaborationWorkItem[] = []
  if (input.workItems !== undefined) {
    if (!Array.isArray(input.workItems)) return null
    for (const entry of input.workItems) {
      const workItem = parseCollaborationWorkItem(entry)
      if (workItem === null) return null
      workItems.push(workItem)
    }
  }
  return { state: 'read', projects, issues, discussions, workItems }
}

/** The write half. A receipt is not a projection: the caller re-reads `/.sage/state` for the list. */
export type DesktopCollaborationWrite =
  | { readonly kind: 'discussion-create', readonly discussionId: string, readonly title: string, readonly summary?: string }
  | { readonly kind: 'discussion-move', readonly discussionId: string, readonly status: 'open' | 'waiting' | 'resolved' }
  | { readonly kind: 'project-create', readonly projectId: string, readonly title: string, readonly summary?: string }
  | { readonly kind: 'project-move', readonly projectId: string, readonly status: CollaborationStatus }
  | { readonly kind: 'issue-create', readonly issueId: string, readonly projectId: string, readonly title: string, readonly summary?: string }
  | { readonly kind: 'issue-move', readonly issueId: string, readonly status: CollaborationStatus }
  | { readonly kind: 'work-item-create', readonly workItemId: string, readonly title: string, readonly summary?: string, readonly workItemKind: WorkItemKind, readonly meta?: string }

export async function postDesktopCollaboration(
  request: DesktopCollaborationWrite,
): Promise<{ readonly ok: boolean, readonly code: string | null }> {
  try {
    const response = await fetch('/.sage/collaboration', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      cache: 'no-store', signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS),
    })
    const result: unknown = await response.json()
    if (response.ok && isRecord(result) && result.state === 'saved') return { ok: true, code: null }
    return {
      ok: false,
      code: isRecord(result) && typeof result.code === 'string' && result.code !== ''
        ? result.code : 'collaboration-store-unavailable',
    }
  } catch {
    return { ok: false, code: 'collaboration-store-unavailable' }
  }
}

export const parseKnowledgeBase = (input: unknown): DesktopKnowledgeBase | null => {
  if (!isRecord(input)) return null
  const { baseId, name, scope, workspaceRefs, documentCount, updatedAt, path } = input
  if (typeof baseId !== 'string' || baseId === '') return null
  if (typeof name !== 'string' || name === '') return null
  if (scope !== 'user' && scope !== 'workspace') return null
  if (!Array.isArray(workspaceRefs) || workspaceRefs.some((ref) => typeof ref !== 'string')) return null
  if (typeof documentCount !== 'number' || !Number.isSafeInteger(documentCount) || documentCount < 0) return null
  if (typeof updatedAt !== 'string' || Number.isNaN(Date.parse(updatedAt))) return null
  if (typeof path !== 'string' || path === '') return null
  return {
    baseId,
    name,
    scope,
    workspaceRefs: workspaceRefs as string[],
    documentCount,
    updatedAt,
    path,
  }
}

const parseRepoWikiProject = (input: unknown): DesktopRepoWikiProject | null => {
  if (!isRecord(input)) return null
  const { workspaceId, title, status, pageCount, cardCount } = input
  if (typeof workspaceId !== 'string' || workspaceId === '') return null
  if (typeof title !== 'string') return null
  if (status !== 'ungenerated' && status !== 'generated' && status !== 'failed') return null
  if (typeof pageCount !== 'number' || !Number.isSafeInteger(pageCount) || pageCount < 0) return null
  if (typeof cardCount !== 'number' || !Number.isSafeInteger(cardCount) || cardCount < 0) return null
  return { workspaceId, title, status, pageCount, cardCount }
}

export function parseReadoutKnowledge(input: unknown): DesktopReadoutKnowledge | null {
  if (!isRecord(input)) return null
  if (input.state === 'unavailable') {
    return typeof input.reason === 'string' && input.reason !== ''
      ? { state: 'unavailable', reason: input.reason }
      : null
  }
  if (input.state !== 'read') return null
  if (!Array.isArray(input.bases)) return null
  const bases: DesktopKnowledgeBase[] = []
  for (const entry of input.bases) {
    const base = parseKnowledgeBase(entry)
    if (base === null) return null
    bases.push(base)
  }
  const repoWiki = isRecord(input.repoWiki) ? input.repoWiki : null
  if (repoWiki === null || !Array.isArray(repoWiki.projects)) return null
  const projects: DesktopRepoWikiProject[] = []
  for (const entry of repoWiki.projects) {
    const project = parseRepoWikiProject(entry)
    if (project === null) return null
    projects.push(project)
  }
  return { state: 'read', bases, repoWiki: { projects } }
}


/** ADR-0312: closed-world parse; a malformed list or row omits the whole slot (the page then
 *  shows no leaf region instead of half-read rows). */
export function parseSettingsLeaves(input: unknown): readonly DesktopSettingsLeaf[] | null {
  if (!Array.isArray(input)) return null
  const leaves: DesktopSettingsLeaf[] = []
  for (const leaf of input) {
    if (!isRecord(leaf)
      || typeof leaf.leafId !== 'string' || leaf.leafId === ''
      || typeof leaf.title !== 'string' || leaf.title === ''
      || (leaf.state !== 'read' && leaf.state !== 'unavailable')
      || typeof leaf.source !== 'string' || leaf.source === ''
      || typeof leaf.note !== 'string') return null
    leaves.push({ leafId: leaf.leafId, title: leaf.title, state: leaf.state, source: leaf.source, note: leaf.note })
  }
  return leaves
}

/** ADR-0304: tolerant parse — the steps axis is validated; each remaining axis degrades to an
 *  honest unknown row with its named fallback reason. A fully malformed monitor is omitted. */
export function parseMonitor(input: unknown): DesktopRunMonitor | null {
  if (!isRecord(input) || (input.state !== 'read' && input.state !== 'unavailable')) return null
  const stepsInput = isRecord(input.steps) ? input.steps : {}
  const stepState: 'running' | 'idle' | 'unavailable' = stepsInput.state === 'running' || stepsInput.state === 'idle' || stepsInput.state === 'unavailable'
    ? stepsInput.state : 'unavailable'
  const steps = {
    state: stepState,
    lastTurnEnd: stepsInput.lastTurnEnd === null || stepsInput.lastTurnEnd === undefined
      ? null : typeof stepsInput.lastTurnEnd === 'string' ? stepsInput.lastTurnEnd : null,
    observedRecords: typeof stepsInput.observedRecords === 'number' && Number.isSafeInteger(stepsInput.observedRecords) && stepsInput.observedRecords >= 0
      ? stepsInput.observedRecords : 0,
    reason: typeof stepsInput.reason === 'string' ? stepsInput.reason : null,
  }
  const axisOf = (value: unknown, fallbackReason: string): { state: string, reason: string } =>
    isRecord(value) && typeof value.state === 'string' && value.state !== '' && typeof value.reason === 'string'
      ? { state: value.state, reason: value.reason }
      : { state: 'unknown', reason: fallbackReason }
  return {
    state: input.state,
    steps,
    axes: [
      { name: '预算／用量', ...axisOf(input.budget, 'usage-provider-unavailable') },
      { name: '设备', ...axisOf(input.device, 'device-binding-unavailable') },
      { name: '后台', ...axisOf(input.background, 'background-host-unavailable') },
      { name: '上下文', ...axisOf(input.context, 'context-usage-unavailable') },
    ],
  }
}

/** ADR-0300: closed-world parse; a malformed slot is omitted (never displayed half-read). */
export function parseArtifacts(input: unknown): DesktopArtifacts | null {
  if (!isRecord(input) || (input.state !== 'read' && input.state !== 'unavailable')) return null
  if (!Array.isArray(input.cards)) return null
  const cards: DesktopArtifactCard[] = []
  for (const card of input.cards) {
    if (!isRecord(card)
      || typeof card.artifactId !== 'string' || card.artifactId === ''
      || typeof card.name !== 'string' || card.name === ''
      || typeof card.kind !== 'string' || card.kind === ''
      || (card.bytes !== null && (typeof card.bytes !== 'number' || !Number.isSafeInteger(card.bytes) || card.bytes < 0))
      || (card.state !== 'ready' && card.state !== 'absent' && card.state !== 'unconfirmed')) return null
    cards.push({ artifactId: card.artifactId, name: card.name, kind: card.kind, bytes: card.bytes, state: card.state })
  }
  const preview = input.preview
  if (!isRecord(preview) || typeof preview.state !== 'string') return null
  let parsedPreview: DesktopArtifactPreview
  if (preview.state === 'closed') {
    parsedPreview = { state: 'closed' }
  } else if (preview.state === 'opening'
    && typeof preview.artifactId === 'string' && preview.artifactId !== ''
    && typeof preview.name === 'string' && preview.name !== '') {
    parsedPreview = { state: 'opening', artifactId: preview.artifactId, name: preview.name }
  } else if (preview.state === 'ready'
    && typeof preview.artifactId === 'string' && preview.artifactId !== ''
    && typeof preview.name === 'string' && preview.name !== ''
    && typeof preview.expanded === 'boolean' && typeof preview.window === 'boolean') {
    parsedPreview = { state: 'ready', artifactId: preview.artifactId, name: preview.name, expanded: preview.expanded, window: preview.window }
  } else if (preview.state === 'failed'
    && typeof preview.artifactId === 'string' && preview.artifactId !== ''
    && typeof preview.name === 'string' && preview.name !== ''
    && typeof preview.code === 'string' && preview.code !== ''
    && typeof preview.retryable === 'boolean') {
    parsedPreview = { state: 'failed', artifactId: preview.artifactId, name: preview.name, code: preview.code, retryable: preview.retryable }
  } else {
    return null
  }
  return { state: input.state, cards, preview: parsedPreview }
}

/** ADR-0316 (R16): closed-world parsers — each validates the contract shape field by field and
 *  a malformed slot is omitted, never displayed half-read (the parseSettingsLeaves discipline). */
/**
 * The device draft slot (`/.sage/state.draft`).
 *
 * A draft is a device-local record: its fields are the user's own working copy, `attempt` is the
 * one open creation request, and `matterRef` is stamped only from a custody receipt. The surface
 * needs two facts from it — which drafts exist, and whether one of them has an open attempt that
 * can still be cancelled. Everything else the renderer already sees through its own edit form.
 */
export interface DesktopDraftView {
  readonly draftId: string
  readonly goal: string
  readonly deliverable?: string
  readonly responsibility?: string
  readonly projectRef?: string
  readonly status: 'editing' | 'converted'
  readonly matterRef: string | null
  /** R7: the message this draft was forked from, when it was forked. */
  readonly forkSource: { readonly sessionId: string; readonly turn: number } | null
  /** The open creation attempt; `pending` is the only state an explicit cancel may clear. */
  readonly attempt: { readonly correlation: string; readonly at: string; readonly state: 'pending' | 'dispatching' | 'unknown' | 'failed' } | null
  readonly complete: boolean
  readonly updatedAt: string
}

export interface DesktopDrafts {
  readonly state: 'unlocked' | 'locked' | 'unavailable'
  readonly drafts: readonly DesktopDraftView[]
  readonly code: string | null
}

function parseDraftView(input: unknown): DesktopDraftView | null {
  if (!isRecord(input)) return null
  if (typeof input.draftId !== 'string' || input.draftId === '') return null
  if (input.status !== 'editing' && input.status !== 'converted') return null
  if (input.complete !== true && input.complete !== false) return null
  if (typeof input.updatedAt !== 'string') return null
  if (input.matterRef !== null && typeof input.matterRef !== 'string') return null
  const fields = input.fields
  if (!isRecord(fields) || typeof fields.goal !== 'string') return null
  let attempt: DesktopDraftView['attempt'] = null
  if (input.attempt !== null && input.attempt !== undefined) {
    if (!isRecord(input.attempt) || typeof input.attempt.correlation !== 'string' || typeof input.attempt.at !== 'string') return null
    const state = input.attempt.state
    if (state !== 'pending' && state !== 'dispatching' && state !== 'unknown' && state !== 'failed') return null
    attempt = { correlation: input.attempt.correlation, at: input.attempt.at, state }
  }
  let forkSource: DesktopDraftView['forkSource'] = null
  if (input.forkSource !== null && input.forkSource !== undefined) {
    if (!isRecord(input.forkSource)
      || typeof input.forkSource.sessionId !== 'string' || input.forkSource.sessionId === ''
      || typeof input.forkSource.turn !== 'number' || !Number.isSafeInteger(input.forkSource.turn) || input.forkSource.turn < 0) return null
    forkSource = { sessionId: input.forkSource.sessionId, turn: input.forkSource.turn }
  }
  return {
    draftId: input.draftId,
    goal: fields.goal,
    ...(typeof fields.deliverable === 'string' && fields.deliverable !== '' ? { deliverable: fields.deliverable } : {}),
    ...(typeof fields.responsibility === 'string' && fields.responsibility !== '' ? { responsibility: fields.responsibility } : {}),
    ...(typeof fields.projectRef === 'string' && fields.projectRef !== '' ? { projectRef: fields.projectRef } : {}),
    status: input.status,
    matterRef: input.matterRef,
    forkSource,
    attempt,
    complete: input.complete,
    updatedAt: input.updatedAt,
  }
}

export function parseDrafts(input: unknown): DesktopDrafts | null {
  if (!isRecord(input)) return null
  if (input.state !== 'unlocked' && input.state !== 'locked' && input.state !== 'unavailable') return null
  if (!Array.isArray(input.drafts)) return null
  const drafts: DesktopDraftView[] = []
  for (const candidate of input.drafts) {
    const parsed = parseDraftView(candidate)
    if (parsed === null) return null
    drafts.push(parsed)
  }
  const code = input.code === undefined || input.code === null
    ? null
    : (typeof input.code === 'string' ? input.code : undefined)
  if (code === undefined) return null
  return { state: input.state, drafts, code }
}

function quotaOf(input: unknown): { readonly remaining: number, readonly total: number } | null {
  if (!isRecord(input)) return null
  const { remaining, total } = input
  if (typeof remaining !== 'number' || typeof total !== 'number') return null
  if (!Number.isFinite(remaining) || !Number.isFinite(total)) return null
  if (remaining < 0 || total < 0 || remaining > total) return null
  return { remaining, total }
}

/** ADR-0441 / B6: the saved Playbooks. A malformed list is null (unknown), never an empty list —
 *  "the store could not be read" and "you have none" draw different screens. */
export function parsePlaybooks(input: unknown): DesktopPlaybooks | null {
  if (!isRecord(input) || (input.state !== 'read' && input.state !== 'unavailable')) return null
  if (input.state === 'unavailable') {
    return typeof input.reason === 'string' && input.reason !== ''
      ? { state: 'unavailable', reason: input.reason }
      : null
  }
  const raw = input.playbooks
  if (!Array.isArray(raw)) return null
  const playbooks: { playbookRef: string, name: string, savedFrom: 'delivery' | 'orchestration', createdAt: string, steps: { ordinal: number, instruction: string, expertRef: string | null }[] }[] = []
  for (const entry of raw) {
    if (!isRecord(entry)) return null
    const { playbookRef, name, savedFrom, createdAt, steps } = entry
    if (typeof playbookRef !== 'string' || playbookRef === '') return null
    if (typeof name !== 'string' || name === '') return null
    if (savedFrom !== 'delivery' && savedFrom !== 'orchestration') return null
    if (typeof createdAt !== 'string') return null
    if (!Array.isArray(steps)) return null
    const parsedSteps: { ordinal: number, instruction: string, expertRef: string | null }[] = []
    for (const step of steps) {
      if (!isRecord(step)) return null
      if (typeof step.ordinal !== 'number' || !Number.isSafeInteger(step.ordinal)) return null
      if (typeof step.instruction !== 'string' || step.instruction === '') return null
      if (step.expertRef !== null && typeof step.expertRef !== 'string') return null
      parsedSteps.push({ ordinal: step.ordinal, instruction: step.instruction, expertRef: step.expertRef })
    }
    playbooks.push({ playbookRef, name, savedFrom, createdAt, steps: parsedSteps })
  }
  return { state: 'read', playbooks }
}

/** ADR-0439: the tokens local turns consumed. Same discipline as the quota: a malformed payload is
 *  null (unknown), and a null field means "the host did not send that one", never zero. */
export function parseUsageTokens(input: unknown): DesktopUsageTokens | null {
  if (!isRecord(input) || (input.state !== 'read' && input.state !== 'unavailable')) return null
  if (input.state === 'unavailable') {
    return typeof input.reason === 'string' && input.reason !== ''
      ? { state: 'unavailable', reason: input.reason }
      : null
  }
  const tokenCount = (value: unknown): number | null | undefined => {
    if (value === null) return null
    if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isSafeInteger(value) || value < 0) return undefined
    return value
  }
  const pressureTokens = tokenCount(input.pressureTokens)
  const contextWindow = tokenCount(input.contextWindow)
  if (pressureTokens === undefined || contextWindow === undefined) return null
  if (pressureTokens === null && contextWindow === null) return null
  if (typeof input.readAt !== 'string') return null
  return { state: 'read', pressureTokens, contextWindow, readAt: input.readAt }
}

/** ADR-0438 / B2: the plan quota. A malformed payload returns null (unknown), never a zero
 *  budget — the same discipline the matter list follows: absence of a reading is not an empty
 *  reading. */
export function parseUsage(input: unknown): DesktopUsage | null {
  if (!isRecord(input) || (input.state !== 'read' && input.state !== 'unavailable')) return null
  if (input.state === 'unavailable') {
    return typeof input.reason === 'string' && input.reason !== ''
      ? { state: 'unavailable', reason: input.reason }
      : null
  }
  const plan = quotaOf(input.plan)
  const resources = quotaOf(input.resources)
  if (plan === null || resources === null || typeof input.readAt !== 'string') return null
  return { state: 'read', plan, resources, readAt: input.readAt }
}

export function parseMatterList(input: unknown): DesktopMatterList | null {
  if (!isRecord(input) || (input.state !== 'read' && input.state !== 'unavailable')) return null
  if (input.code !== null && typeof input.code !== 'string') return null
  if (!Array.isArray(input.items)) return null
  const counts = input.counts
  if (!isRecord(counts) || !safeCount(counts.action) || !safeCount(counts.inProgress) || !safeCount(counts.acceptance)) return null
  const items: DesktopMatterListItem[] = []
  for (const item of input.items) {
    if (!isRecord(item) || typeof item.itemId !== 'string' || item.itemId === ''
      || (item.matterRef !== null && typeof item.matterRef !== 'string')
      || typeof item.title !== 'string'
      || (item.partition !== 'action' && item.partition !== 'in-progress' && item.partition !== 'acceptance')
      || !Array.isArray(item.triggers) || !safeCount(item.acceptanceCandidateCount)
      || (item.lifecycle !== 'active' && item.lifecycle !== 'archived')
      || typeof item.updatedAt !== 'string') return null
    const triggers: DesktopMatterTrigger[] = []
    for (const trigger of item.triggers) {
      if (!isRecord(trigger)
        || (trigger.kind !== 'attempt-unknown' && trigger.kind !== 'attempt-failed' && trigger.kind !== 'pending-inputs')
        || typeof trigger.ref !== 'string' || trigger.ref === ''
        || (trigger.count !== undefined && trigger.count !== null && (typeof trigger.count !== 'number' || !Number.isSafeInteger(trigger.count)))) return null
      triggers.push({ kind: trigger.kind, ref: trigger.ref, count: typeof trigger.count === 'number' ? trigger.count : null })
    }
    // R4: absent on a payload written before the field existed; present values must be strings.
    const workspaceRef = item.workspaceRef === undefined ? null : item.workspaceRef
    const workspaceTitle = item.workspaceTitle === undefined ? null : item.workspaceTitle
    if (workspaceRef !== null && (typeof workspaceRef !== 'string' || workspaceRef === '')) return null
    if (workspaceTitle !== null && typeof workspaceTitle !== 'string') return null
    // S047–S053 (DB-7): absent on older payloads; a present inbox link must parse whole —
    // a half-read link would let the filters claim a channel origin that was never verified.
    let inbox: DesktopMatterListItem['inbox']
    if (item.inbox !== undefined) {
      if (!isRecord(item.inbox)) return null
      const source = item.inbox.source
      if (!isRecord(source)
        || (source.channelType !== 'feishu' && source.channelType !== 'wecom')
        || typeof source.channelId !== 'string' || source.channelId === ''
        || typeof source.senderName !== 'string' || source.senderName === '') return null
      const nullable = (value: unknown): value is string | null => value === null || typeof value === 'string'
      if (!nullable(item.inbox.assignee) || !nullable(item.inbox.delegate) || !nullable(item.inbox.handoverNote)) return null
      inbox = {
        source: { channelType: source.channelType, channelId: source.channelId, senderName: source.senderName },
        assignee: item.inbox.assignee, delegate: item.inbox.delegate, handoverNote: item.inbox.handoverNote,
      }
    }
    items.push({
      itemId: item.itemId, matterRef: item.matterRef, title: item.title,
      workspaceRef, workspaceTitle,
      partition: item.partition,
      triggers, acceptanceCandidateCount: item.acceptanceCandidateCount, lifecycle: item.lifecycle, updatedAt: item.updatedAt,
      ...(inbox === undefined ? {} : { inbox }),
    })
  }
  return {
    state: input.state, code: typeof input.code === 'string' ? input.code : null, items,
    counts: { action: counts.action, inProgress: counts.inProgress, acceptance: counts.acceptance },
  }
}

export function parseMatterAdmin(input: unknown): DesktopMatterAdmin | null {
  if (!isRecord(input) || (input.state !== 'read' && input.state !== 'unavailable')) return null
  if (!Array.isArray(input.entries) || !Array.isArray(input.trail)) return null
  const entries: DesktopMatterAdmin['entries'][number][] = []
  for (const entry of input.entries) {
    if (!isRecord(entry) || typeof entry.matterRef !== 'string' || entry.matterRef === ''
      || typeof entry.archivedAt !== 'string'
      || (entry.ground !== 'completed' && entry.ground !== 'stopped')) return null
    entries.push({ matterRef: entry.matterRef, archivedAt: entry.archivedAt, ground: entry.ground })
  }
  const trail: DesktopMatterAdmin['trail'][number][] = []
  for (const record of input.trail) {
    if (!isRecord(record) || typeof record.at !== 'string'
      || (record.action !== 'archive' && record.action !== 'restore')
      || typeof record.matterRef !== 'string'
      || (record.ground !== null && record.ground !== 'completed' && record.ground !== 'stopped')) return null
    trail.push({ at: record.at, action: record.action, matterRef: record.matterRef, ground: record.ground })
  }
  let rename: DesktopMatterAdmin['rename'] = null
  if (input.rename !== null && input.rename !== undefined) {
    const candidate = input.rename
    if (!isRecord(candidate) || typeof candidate.matterRef !== 'string' || typeof candidate.requested !== 'string'
      || typeof candidate.effective !== 'string' || typeof candidate.at !== 'string') return null
    rename = { matterRef: candidate.matterRef, requested: candidate.requested, effective: candidate.effective, at: candidate.at }
  }
  let batch: DesktopMatterAdmin['batch'] = null
  if (input.batch !== null && input.batch !== undefined) {
    const candidate = input.batch
    if (!isRecord(candidate) || (candidate.operation !== 'archive' && candidate.operation !== 'restore')
      || !Array.isArray(candidate.rows) || !safeCount(candidate.okCount) || !safeCount(candidate.refusedCount)) return null
    const rows: { matterRef: string, outcome: 'ok' | 'refused', code: string | null }[] = []
    for (const row of candidate.rows) {
      if (!isRecord(row) || typeof row.matterRef !== 'string'
        || (row.outcome !== 'ok' && row.outcome !== 'refused')
        || (row.code !== null && typeof row.code !== 'string')) return null
      rows.push({ matterRef: row.matterRef, outcome: row.outcome, code: row.code })
    }
    batch = { operation: candidate.operation, rows, okCount: candidate.okCount, refusedCount: candidate.refusedCount }
  }
  return { state: input.state, entries, trail, rename, batch }
}

const GROUP_TRAIL_ACTIONS = new Set(['create', 'rename', 'remove', 'add-members', 'remove-members'])
const GROUP_MEMBER_CODES = new Set(['already-member', 'not-member', 'item-unknown'])

export function parseMatterGroups(input: unknown): DesktopMatterGroups | null {
  if (!isRecord(input) || (input.state !== 'read' && input.state !== 'unavailable')) return null
  if (input.code !== null && typeof input.code !== 'string') return null
  if (!Array.isArray(input.groups) || !Array.isArray(input.trail)) return null
  const groups: DesktopMatterGroups['groups'][number][] = []
  for (const group of input.groups) {
    if (!isRecord(group) || typeof group.groupId !== 'string' || group.groupId === ''
      || typeof group.name !== 'string' || !Array.isArray(group.memberIds)
      || !group.memberIds.every((id) => typeof id === 'string')
      || typeof group.createdAt !== 'string' || typeof group.updatedAt !== 'string') return null
    groups.push({ groupId: group.groupId, name: group.name, memberCount: group.memberIds.length, ...(group.memberIds.length > 0 ? { memberIds: group.memberIds as readonly string[] } : {}), createdAt: group.createdAt, updatedAt: group.updatedAt })
  }
  const trail: DesktopMatterGroups['trail'][number][] = []
  for (const record of input.trail) {
    if (!isRecord(record) || typeof record.at !== 'string'
      || typeof record.action !== 'string' || !GROUP_TRAIL_ACTIONS.has(record.action)
      || typeof record.groupId !== 'string' || typeof record.name !== 'string'
      || !safeCount(record.count)) return null
    trail.push({ at: record.at, action: record.action, groupId: record.groupId, name: record.name, count: record.count })
  }
  let rename: DesktopMatterGroups['rename'] = null
  if (input.rename !== null && input.rename !== undefined) {
    const candidate = input.rename
    if (!isRecord(candidate) || typeof candidate.groupId !== 'string' || typeof candidate.requested !== 'string'
      || typeof candidate.effective !== 'string' || typeof candidate.at !== 'string') return null
    rename = { groupId: candidate.groupId, requested: candidate.requested, effective: candidate.effective, at: candidate.at }
  }
  let batch: DesktopMatterGroups['batch'] = null
  if (input.batch !== null && input.batch !== undefined) {
    const candidate = input.batch
    if (!isRecord(candidate) || (candidate.operation !== 'add' && candidate.operation !== 'remove')
      || typeof candidate.groupId !== 'string' || !Array.isArray(candidate.rows)
      || !safeCount(candidate.okCount) || !safeCount(candidate.unchangedCount) || !safeCount(candidate.refusedCount)) return null
    const rows: { itemId: string, outcome: 'ok' | 'unchanged' | 'refused', code: string | null }[] = []
    for (const row of candidate.rows) {
      if (!isRecord(row) || typeof row.itemId !== 'string'
        || (row.outcome !== 'ok' && row.outcome !== 'unchanged' && row.outcome !== 'refused')
        || (row.code !== null && (typeof row.code !== 'string' || !GROUP_MEMBER_CODES.has(row.code)))) return null
      rows.push({ itemId: row.itemId, outcome: row.outcome, code: row.code })
    }
    batch = {
      operation: candidate.operation, groupId: candidate.groupId, rows,
      okCount: candidate.okCount, unchangedCount: candidate.unchangedCount, refusedCount: candidate.refusedCount,
    }
  }
  return { state: input.state, code: typeof input.code === 'string' ? input.code : null, groups, trail, rename, batch }
}


const REVIEW_SEVERITIES = new Set(['high', 'medium', 'low'])
const REVIEW_STATUSES = new Set(['pending', 'applied', 'dismissed'])

function parseReviewReport(input: unknown): DesktopReviewReport | null {
  if (!isRecord(input) || typeof input.reportId !== 'string' || input.reportId === ''
    || typeof input.matterId !== 'string' || input.matterId === ''
    || (input.artifactId !== null && typeof input.artifactId !== 'string')
    || typeof input.verdict !== 'string'
    || !Array.isArray(input.expertIds) || !input.expertIds.every((id) => typeof id === 'string')
    || typeof input.createdAt !== 'string' || typeof input.updatedAt !== 'string') return null
  return {
    reportId: input.reportId, matterId: input.matterId,
    artifactId: input.artifactId as string | null, verdict: input.verdict,
    expertIds: input.expertIds as readonly string[],
    createdAt: input.createdAt, updatedAt: input.updatedAt,
  }
}

function parseReviewFinding(input: unknown): DesktopReviewFinding | null {
  if (!isRecord(input) || typeof input.findingId !== 'string' || input.findingId === ''
    || typeof input.reportId !== 'string' || input.reportId === ''
    || typeof input.category !== 'string' || typeof input.quote !== 'string'
    || typeof input.suggestion !== 'string'
    || (input.basis !== null && typeof input.basis !== 'string')
    || typeof input.severity !== 'string' || !REVIEW_SEVERITIES.has(input.severity)
    || typeof input.status !== 'string' || !REVIEW_STATUSES.has(input.status)
    || (input.appliedAt !== null && typeof input.appliedAt !== 'string')
    || (input.dismissedAt !== null && typeof input.dismissedAt !== 'string')
    || typeof input.createdAt !== 'string' || typeof input.updatedAt !== 'string') return null
  return {
    findingId: input.findingId, reportId: input.reportId, category: input.category,
    severity: input.severity as DesktopReviewFinding['severity'],
    quote: input.quote, suggestion: input.suggestion,
    basis: input.basis as string | null,
    status: input.status as DesktopReviewFinding['status'],
    appliedAt: input.appliedAt as string | null, dismissedAt: input.dismissedAt as string | null,
    createdAt: input.createdAt, updatedAt: input.updatedAt,
  }
}

export function parseOnboarding(input: unknown): DesktopOnboarding | null {
  if (!isRecord(input)) return null
  if (input.state === 'unavailable') {
    return { state: 'unavailable', code: typeof input.code === 'string' ? input.code : null }
  }
  if (input.state !== 'read' || typeof input.completed !== 'boolean') return null
  return { state: 'read', completed: input.completed }
}

export function parseReviews(input: unknown): DesktopReviews | null {
  if (!isRecord(input)) return null
  if (input.state === 'unavailable') {
    return { state: 'unavailable', code: typeof input.code === 'string' ? input.code : null }
  }
  if (input.state !== 'read' || typeof input.capturedAt !== 'string'
    || !Array.isArray(input.reports) || !Array.isArray(input.findings)) return null
  const reports: DesktopReviewReport[] = []
  for (const report of input.reports) {
    const parsed = parseReviewReport(report)
    if (parsed === null) return null
    reports.push(parsed)
  }
  const findings: DesktopReviewFinding[] = []
  for (const finding of input.findings) {
    const parsed = parseReviewFinding(finding)
    if (parsed === null) return null
    findings.push(parsed)
  }
  return { state: 'read', capturedAt: input.capturedAt, reports, findings }
}
