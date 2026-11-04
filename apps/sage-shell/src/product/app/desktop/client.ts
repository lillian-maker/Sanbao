import { SAGE_BOOTSTRAP_PATH, SAGE_REQUEST_TIMEOUT_MS, SAGE_STATE_PATH, type SageViewState } from '../../contracts.js'
import { parseDesktopSession, type DesktopSession } from './session.js'
import { parseEditDraftSlot, type DesktopEditDraftSlot } from './edit-drafts.js'
import { parseDesktopAttachmentStatus, type DesktopAttachmentStatus } from './attachments.js'
import { classifyActionItemsSlot, classifyProjectsSlot } from './governance.js'
import type { DesktopActionItemsSlot, DesktopProjectsSlot } from './matter-governance.js'

export type DesktopRead =
  | { readonly kind: 'blocked'; readonly code: string }
  | { readonly kind: 'unavailable' }
  | {
      readonly kind: 'read'
      readonly runtime: SageViewState
      readonly session?: DesktopSession
      /** T03: the three optional workspace-projection slots. Each is carried only when the slot
       *  survived its own strict per-field validation; a malformed slot is omitted, never fatal. */
      readonly workspaces?: DesktopWorkspaceList
      readonly matterLinks?: DesktopMatterLinks
      readonly activeContext?: DesktopActiveContext
      /** ADR-0300: the artifact slot (cards + the one side-preview state). */
      readonly artifacts?: DesktopArtifacts
      /** ADR-0304: the run-monitor slot (steps + the honest unknown axes). */
      readonly monitor?: DesktopRunMonitor
      /** Loop-Q R9: the knowledge readout slot ({state, reason} only). */
      readonly readoutKnowledge?: DesktopReadoutKnowledge
      /** QDR.P07: the collaboration readout slot — real projects/issues, or the named unavailable. */
      readonly readoutCollaboration?: DesktopReadoutCollaboration
      /** Wave 109 (ADR-0429 D61): Qoder 10 domain stores readout. */
      readonly readoutDomainStores?: DesktopReadoutDomainStores
      /** Wave 113 (ADR-0429 D62): Runtime diagnostics readout. */
      readonly readoutDiagnostics?: DesktopReadoutDiagnostics
      /** ADR-0312: the eleven settings leaves (Ticket 046 machine, read-only rows). */
      readonly settingsLeaves?: readonly DesktopSettingsLeaf[]
      /** ADR-0316 (R16 shell batch): the matter roster and the O04 administration reads. */
      readonly matterList?: DesktopMatterList
      readonly matterAdmin?: DesktopMatterAdmin
      readonly matterGroups?: DesktopMatterGroups
      /** Ticket 003: the device draft slot. Carried so the workspace page can list drafts and
       *  offer the one legal cancel (an open, still-pending creation attempt). */
      readonly drafts?: DesktopDrafts
      /** Ticket 027: the matter edit-draft shelf. Main already scopes it to the active matter. */
      readonly editDrafts?: DesktopEditDraftSlot
      /** Ticket 038 (W5 O02): the input-area skill/plugin projection behind the 技能/插件 submenus. */
      readonly inputSelections?: DesktopInputSelections
      /** Ticket 039 (W5 O02): the plan/goal collaboration mode's cropped projection. */
      readonly sessionPlanMode?: DesktopSessionPlanMode
      /** Ticket 040 (W5 O02): the site starting-template catalog behind the 站点起步模板 panel. */
      readonly siteTemplates?: DesktopSiteTemplates
      readonly attachments?: DesktopAttachmentStatus
      readonly actionItems?: DesktopActionItemsSlot
      readonly projects?: DesktopProjectsSlot
    }

/** Ticket 038: one mounted skill as the desktop renders it — display facts only; selection is a
 *  per-request reference, never an enablement write. */
export interface DesktopInputSkill {
  readonly name: string
  readonly description: string | null
  readonly source: string | null
  readonly provider: string | null
  readonly userInvocable: boolean
  readonly modelInvocable: boolean
}

/** Ticket 038: one mounted plugin row (identity + optional version/digest). */
export interface DesktopInputPlugin {
  readonly identity: string
  readonly version: string | null
  readonly digestShort: string | null
}

export interface DesktopInputSelected {
  readonly kind: 'skill' | 'plugin'
  readonly ref: string
}

/** Ticket 038: the read-only skill/plugin projection. `unavailable` keeps the named code — an
 *  absent provider is never shown as an empty catalog. */
export interface DesktopInputSelections {
  readonly state: 'read' | 'unavailable'
  readonly skills: readonly DesktopInputSkill[]
  /** Set when skill discovery was incomplete — explicitly NOT a claim that any skill is gone. */
  readonly skillsNote: string | null
  readonly plugins: readonly DesktopInputPlugin[]
  readonly pluginsNote: string | null
  readonly selected: readonly DesktopInputSelected[]
  readonly code: string | null
  readonly at: string | null
}

/** Ticket 039: the plan/goal mode as the service projects it. `active === null` when not read —
 *  never a manufactured default. */
export type DesktopSessionPlanMode =
  | { readonly state: 'read'; readonly reason: null; readonly active: boolean; readonly pending: boolean }
  | { readonly state: 'no-session'; readonly reason: null; readonly active: null; readonly pending: false }
  | { readonly state: 'unavailable'; readonly reason: string; readonly active: null; readonly pending: false }

/** Ticket 040: one catalog entry — read-only; the prompt text stays main-side unless carried. */
export interface DesktopSiteTemplate {
  readonly templateId: string
  readonly name: string
  readonly source: string
  readonly version: string
  readonly prompt: string | null
}

/** Ticket 040: the site-template catalog read. `unavailable` names its reason; an empty list is
 *  only ever a real empty catalog, never a not-wired note. */
export type DesktopSiteTemplates =
  | { readonly state: 'read'; readonly reason: null; readonly entries: readonly DesktopSiteTemplate[] }
  | { readonly state: 'unavailable'; readonly reason: string; readonly entries: readonly [] }

/** ADR-0312: one settings leaf as the desktop renders it — title + honest state + where the fact
 *  comes from. No write entry exists (the machine offers none). */
export interface DesktopSettingsLeaf {
  readonly leafId: string
  readonly title: string
  readonly state: 'read' | 'unavailable'
  readonly source: string
  readonly note: string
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

function parseReadoutDiagnostics(value: unknown): DesktopReadoutDiagnostics | null {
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

function parseReadoutDomainStores(value: unknown): DesktopReadoutDomainStores | null {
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

const parseKnowledgeBase = (input: unknown): DesktopKnowledgeBase | null => {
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

function parseReadoutKnowledge(input: unknown): DesktopReadoutKnowledge | null {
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

/** ADR-0304: the run monitor as the desktop displays it — the steps axis plus honest
 *  state/reason rows (an unknown axis keeps its named reason; it is never a zero). */
export interface DesktopRunMonitor {
  readonly state: 'read' | 'unavailable'
  readonly steps: {
    readonly state: 'running' | 'idle' | 'unavailable'
    readonly lastTurnEnd: string | null
    readonly observedRecords: number
    readonly reason: string | null
  }
  readonly axes: readonly {
    readonly name: string
    readonly state: string
    readonly reason: string
  }[]
}

/** ADR-0300: one artifact card as the observed feed reports it (display facts only). */
export interface DesktopArtifactCard {
  readonly artifactId: string
  readonly name: string
  readonly kind: string
  readonly bytes: number | null
  readonly state: 'ready' | 'absent' | 'unconfirmed'
}

/** ADR-0300: the side-preview state; the panel itself is the main-owned WebContentsView. */
export type DesktopArtifactPreview =
  | { readonly state: 'closed' }
  | { readonly state: 'opening'; readonly artifactId: string; readonly name: string }
  | { readonly state: 'ready'; readonly artifactId: string; readonly name: string; readonly expanded: boolean; readonly window: boolean }
  | { readonly state: 'failed'; readonly artifactId: string; readonly name: string; readonly code: string; readonly retryable: boolean }

export interface DesktopArtifacts {
  readonly state: 'read' | 'unavailable'
  readonly cards: readonly DesktopArtifactCard[]
  readonly preview: DesktopArtifactPreview
}

/** T03: one workspace row as folded from the base's `workspace/follow` stream. */
export interface DesktopWorkspaceEntry {
  readonly workspaceId: string
  readonly path: string
  readonly title: string
  readonly sessionCount: number
  readonly createdAt: string
  readonly updatedAt: string
}

export interface DesktopWorkspaceList {
  readonly state: 'read' | 'unavailable'
  readonly reason: string | null
  readonly entries: readonly DesktopWorkspaceEntry[]
  readonly order: readonly string[]
  readonly archivedSessions: number
  readonly frames: number
  readonly unapplied: number
}

/** T03: one matter ↔ workspace association (controlled view; no root, no absolute machine path). */
export interface DesktopMatterLink {
  readonly matterRef: string
  readonly workspaceRef: string
  readonly workspacePath: string
  readonly linkedAt: string
  readonly isDefault: boolean
}

export interface DesktopMatterLinks {
  readonly state: 'read' | 'unavailable'
  readonly links: readonly DesktopMatterLink[]
}

/** T03: the active-context facts; reading them never activates or replaces a context. */
export type DesktopActiveContext =
  | { readonly state: 'unavailable'; readonly contextGeneration: null }
  | { readonly state: 'inactive'; readonly contextGeneration: number }
  | {
      readonly state: 'active'
      readonly contextGeneration: number
      readonly matterId: string
      readonly revisionId: string
      readonly workspaceRef: string
      readonly frameGeneration: number
    }

/** ADR-0316 (R16): the matter roster (Ticket 032's list projection) — display facts only. */
export interface DesktopMatterTrigger {
  readonly kind: 'attempt-unknown' | 'attempt-failed' | 'pending-inputs'
  readonly ref: string
  readonly count: number | null
}
export interface DesktopMatterListItem {
  readonly itemId: string
  readonly matterRef: string | null
  readonly title: string
  readonly partition: 'action' | 'in-progress' | 'acceptance'
  readonly triggers: readonly DesktopMatterTrigger[]
  readonly acceptanceCandidateCount: number
  readonly lifecycle: 'active' | 'archived'
  readonly updatedAt: string
}
export interface DesktopMatterList {
  readonly state: 'read' | 'unavailable'
  readonly code: string | null
  readonly items: readonly DesktopMatterListItem[]
  readonly counts: { readonly action: number, readonly inProgress: number, readonly acceptance: number }
}
/** ADR-0316 (R16): the O04 administration reads (archive entries, trail, rename/batch read-backs). */
export interface DesktopMatterAdmin {
  readonly state: 'read' | 'unavailable'
  readonly entries: readonly { readonly matterRef: string, readonly archivedAt: string, readonly ground: 'completed' | 'stopped' }[]
  readonly trail: readonly { readonly at: string, readonly action: 'archive' | 'restore', readonly matterRef: string, readonly ground: 'completed' | 'stopped' | null }[]
  readonly rename: { readonly matterRef: string, readonly requested: string, readonly effective: string, readonly at: string } | null
  readonly batch: {
    readonly operation: 'archive' | 'restore'
    readonly rows: readonly { readonly matterRef: string, readonly outcome: 'ok' | 'refused', readonly code: string | null }[]
    readonly okCount: number
    readonly refusedCount: number
  } | null
}
export interface DesktopMatterGroups {
  readonly state: 'read' | 'unavailable'
  readonly code: string | null
  readonly groups: readonly { readonly groupId: string, readonly name: string, readonly memberCount: number, readonly memberIds?: readonly string[], readonly createdAt: string, readonly updatedAt: string }[]
  readonly trail: readonly { readonly at: string, readonly action: string, readonly groupId: string, readonly name: string, readonly count: number }[]
  readonly rename: { readonly groupId: string, readonly requested: string, readonly effective: string, readonly at: string } | null
  readonly batch: {
    readonly operation: 'add' | 'remove'
    readonly groupId: string
    readonly rows: readonly { readonly itemId: string, readonly outcome: 'ok' | 'unchanged' | 'refused', readonly code: string | null }[]
    readonly okCount: number
    readonly unchangedCount: number
    readonly refusedCount: number
  } | null
}

const READ_DENIALS = new Set([
  'projection-read-unavailable',
  'projection-read-denied',
  'projection-read-stale',
  // A3: an expired session that could not be renewed is a named, non-retryable refusal.
  'identity-refresh-unavailable',
  'identity-refresh-rejected',
  'identity-refresh-superseded',
])

const RUNTIME_MESSAGES = {
  ready: '运行时已连接；不代表任务执行已获授权。',
  recovering: '运行时正在恢复。',
  unavailable: '运行时不可用。',
} as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function safeCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function generation(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

// T03 slot parsers: each validates the full contracts shape field by field and returns null for
// any deviation — the slot is then omitted from the read instead of failing the whole projection.
const WORKSPACE_REASONS = new Set([
  'not-read', 'bridge-host-not-ready', 'bridge-provider-unavailable', 'bridge-provider-failed',
  'bridge-result-not-plain-data', 'bridge-stream-overflow', 'bridge-stream-closed', 'bridge-answer-unrecognised',
])

function parseWorkspaceEntry(value: unknown): DesktopWorkspaceEntry | null {
  if (!isRecord(value)) return null
  const { workspaceId, path, title, sessionCount, createdAt, updatedAt } = value
  return typeof workspaceId === 'string' && workspaceId.length > 0 && typeof path === 'string'
    && typeof title === 'string' && typeof createdAt === 'string' && typeof updatedAt === 'string'
    && safeCount(sessionCount)
    ? { workspaceId, path, title, sessionCount, createdAt, updatedAt }
    : null
}

function parseWorkspaces(value: unknown): DesktopWorkspaceList | null {
  if (!isRecord(value) || value.source !== 'workspace-follow') return null
  const { state, reason, entries, order, archivedSessions, frames, unapplied } = value
  if (state !== 'read' && state !== 'unavailable') return null
  if (reason !== null && (typeof reason !== 'string' || !WORKSPACE_REASONS.has(reason))) return null
  if (!Array.isArray(entries) || !Array.isArray(order) || !order.every(id => typeof id === 'string')) return null
  if (!safeCount(archivedSessions) || !safeCount(frames) || !safeCount(unapplied)) return null
  const parsed: DesktopWorkspaceEntry[] = []
  for (const candidate of entries) {
    const parsedEntry = parseWorkspaceEntry(candidate)
    if (parsedEntry === null) return null
    parsed.push(parsedEntry)
  }
  return { state, reason, entries: parsed, order: order as readonly string[], archivedSessions, frames, unapplied }
}

const LINK_ACTIONS = new Set(['linked', 'unlinked', 'default-set', 'default-cleared'])

function parseMatterLink(value: unknown): DesktopMatterLink | null {
  if (!isRecord(value)) return null
  const { matterRef, workspaceRef, workspacePath, linkedAt, isDefault } = value
  return typeof matterRef === 'string' && typeof workspaceRef === 'string' && typeof workspacePath === 'string'
    && typeof linkedAt === 'string' && typeof isDefault === 'boolean'
    ? { matterRef, workspaceRef, workspacePath, linkedAt, isDefault }
    : null
}

function isTrailRecord(value: unknown): boolean {
  if (!isRecord(value)) return false
  const { linkId, at, action, matterRef, actorRef, workspaceRef } = value
  if (typeof linkId !== 'string' || typeof at !== 'string' || typeof matterRef !== 'string'
    || typeof actorRef !== 'string' || typeof action !== 'string' || !LINK_ACTIONS.has(action)) return false
  return workspaceRef === undefined || typeof workspaceRef === 'string'
}

function parseMatterLinks(value: unknown): DesktopMatterLinks | null {
  if (!isRecord(value)) return null
  const { state, links, trail } = value
  if ((state !== 'read' && state !== 'unavailable') || !Array.isArray(links) || !Array.isArray(trail)) return null
  const parsed: DesktopMatterLink[] = []
  for (const candidate of links) {
    const parsedLink = parseMatterLink(candidate)
    if (parsedLink === null) return null
    parsed.push(parsedLink)
  }
  if (!trail.every(isTrailRecord)) return null
  return { state, links: parsed }
}

/**
 * T12: create one knowledge base.
 *
 * A receipt is not a projection. The route answers what the store committed; the list the user
 * sees still comes from the next `/.sage/state` read, so this returns the outcome and lets the
 * caller trigger that read. Publishing the receipt as the new list would show a row the store had
 * not yet let anyone read back.
 */
export async function createDesktopKnowledgeBase(
  request: { readonly name: string, readonly scope: 'user' | 'workspace', readonly workspaceRefs: readonly string[] },
): Promise<{ readonly ok: boolean, readonly baseId: string | null, readonly code: string | null }> {
  try {
    const response = await fetch('/.sage/knowledge/bases', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      cache: 'no-store', signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS),
    })
    const result: unknown = await response.json()
    if (response.ok && isRecord(result) && result.state === 'saved' && typeof result.baseId === 'string') {
      return { ok: true, baseId: result.baseId, code: null }
    }
    return {
      ok: false,
      baseId: null,
      code: isRecord(result) && typeof result.code === 'string' && result.code !== ''
        ? result.code : 'knowledge-store-unavailable',
    }
  } catch {
    return { ok: false, baseId: null, code: 'knowledge-store-unavailable' }
  }
}

export async function postDesktopMatterLink(action: 'link' | 'unlink' | 'set-default', matterRef: string, workspaceRef: string | null): Promise<{ readonly ok: boolean; readonly code: string | null }> {
  try {
    const response = await fetch('/.sage/matter/link', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(workspaceRef === null ? { action, matterRef } : { action, matterRef, workspaceRef }),
      cache: 'no-store', signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS),
    })
    const result: unknown = await response.json()
    const links = parseMatterLinks(result)
    const linked = workspaceRef !== null && links?.links.some((entry) => entry.matterRef === matterRef && entry.workspaceRef === workspaceRef)
    const defaults = links?.links.filter((entry) => entry.matterRef === matterRef && entry.isDefault)
    if (response.ok && links?.state === 'read' && (
      (action === 'link' && linked)
      || (action === 'unlink' && !linked)
      || (action === 'set-default' && (workspaceRef === null ? (defaults?.length ?? 0) === 0 : (defaults?.length === 1 && defaults[0]?.workspaceRef === workspaceRef)))
    )) {
      return { ok: true, code: null }
    }
    return { ok: false, code: isRecord(result) && typeof result.code === 'string' && result.code !== ''
      ? result.code : 'matter-link-unavailable' }
  } catch {
    return { ok: false, code: 'matter-link-unavailable' }
  }
}

function parseActiveContext(value: unknown): DesktopActiveContext | null {
  if (!isRecord(value)) return null
  const { state, contextGeneration, matterId, revisionId, workspaceRef, frameGeneration } = value
  if (state === 'unavailable') return contextGeneration === null ? { state, contextGeneration: null } : null
  if (!generation(contextGeneration)) return null
  if (state === 'inactive') return { state, contextGeneration }
  if (state !== 'active' || typeof matterId !== 'string' || matterId.length === 0
    || typeof revisionId !== 'string' || revisionId.length === 0
    || typeof workspaceRef !== 'string' || workspaceRef.length === 0 || !generation(frameGeneration)) return null
  return { state, contextGeneration, matterId, revisionId, workspaceRef, frameGeneration }
}

// W5 O02 slot parsers (Tickets 038/039/040): closed-world like the other slots — a malformed
// slot is omitted from the read instead of failing the whole projection.
function parseInputSkill(value: unknown): DesktopInputSkill | null {
  if (!isRecord(value)) return null
  const { name, description, source, provider, userInvocable, modelInvocable } = value
  return typeof name === 'string' && name !== ''
    && (description === null || typeof description === 'string')
    && (source === null || typeof source === 'string')
    && (provider === null || typeof provider === 'string')
    && typeof userInvocable === 'boolean' && typeof modelInvocable === 'boolean'
    ? { name, description, source, provider, userInvocable, modelInvocable }
    : null
}

function parseInputPlugin(value: unknown): DesktopInputPlugin | null {
  if (!isRecord(value)) return null
  const { identity, version, digestShort } = value
  return typeof identity === 'string' && identity !== ''
    && (version === null || typeof version === 'string')
    && (digestShort === null || typeof digestShort === 'string')
    ? { identity, version, digestShort }
    : null
}

function parseInputSelections(value: unknown): DesktopInputSelections | null {
  if (!isRecord(value) || (value.state !== 'read' && value.state !== 'unavailable')) return null
  if (!Array.isArray(value.skills) || !Array.isArray(value.plugins) || !Array.isArray(value.selected)) return null
  if ((value.skillsNote !== null && typeof value.skillsNote !== 'string')
    || (value.pluginsNote !== null && typeof value.pluginsNote !== 'string')
    || (value.code !== null && typeof value.code !== 'string')
    || (value.at !== null && typeof value.at !== 'string')) return null
  const skills: DesktopInputSkill[] = []
  for (const candidate of value.skills) {
    const skill = parseInputSkill(candidate)
    if (skill === null) return null
    skills.push(skill)
  }
  const plugins: DesktopInputPlugin[] = []
  for (const candidate of value.plugins) {
    const plugin = parseInputPlugin(candidate)
    if (plugin === null) return null
    plugins.push(plugin)
  }
  const selected: DesktopInputSelected[] = []
  for (const candidate of value.selected) {
    if (!isRecord(candidate)
      || (candidate.kind !== 'skill' && candidate.kind !== 'plugin')
      || typeof candidate.ref !== 'string' || candidate.ref === '') return null
    selected.push({ kind: candidate.kind, ref: candidate.ref })
  }
  return {
    state: value.state, skills, skillsNote: value.skillsNote, plugins,
    pluginsNote: value.pluginsNote, selected, code: value.code, at: value.at,
  }
}

function parseSessionPlanMode(value: unknown): DesktopSessionPlanMode | null {
  if (!isRecord(value)) return null
  if (value.state === 'unavailable') {
    return typeof value.reason === 'string' && value.reason !== ''
      && value.active === null && value.pending === false
      ? { state: 'unavailable', reason: value.reason, active: null, pending: false }
      : null
  }
  if (value.state === 'no-session') {
    return value.reason === null && value.active === null && value.pending === false
      ? { state: 'no-session', reason: null, active: null, pending: false }
      : null
  }
  if (value.state !== 'read' || value.reason !== null
    || typeof value.active !== 'boolean' || typeof value.pending !== 'boolean') return null
  return { state: 'read', reason: null, active: value.active, pending: value.pending }
}

function parseSiteTemplate(value: unknown): DesktopSiteTemplate | null {
  if (!isRecord(value)) return null
  const { templateId, name, source, version, prompt } = value
  return typeof templateId === 'string' && templateId !== ''
    && typeof name === 'string' && name !== ''
    && typeof source === 'string' && source !== ''
    && typeof version === 'string' && version !== ''
    && (prompt === null || typeof prompt === 'string')
    ? { templateId, name, source, version, prompt }
    : null
}

function parseSiteTemplates(value: unknown): DesktopSiteTemplates | null {
  if (!isRecord(value) || (value.state !== 'read' && value.state !== 'unavailable')) return null
  if (value.state === 'unavailable') {
    return typeof value.reason === 'string' && value.reason !== '' && Array.isArray(value.entries) && value.entries.length === 0
      ? { state: 'unavailable', reason: value.reason, entries: [] }
      : null
  }
  if (value.reason !== null || !Array.isArray(value.entries)) return null
  const entries: DesktopSiteTemplate[] = []
  for (const candidate of value.entries) {
    const entry = parseSiteTemplate(candidate)
    if (entry === null) return null
    entries.push(entry)
  }
  return { state: 'read', reason: null, entries }
}

export function classifyDesktopState(input: unknown): DesktopRead {
  if (!isRecord(input)) return { kind: 'unavailable' }
  if (typeof input.code === 'string' && READ_DENIALS.has(input.code)
    && typeof input.stage === 'string' && input.stage.length > 0
    && typeof input.retryable === 'boolean'
    && typeof input.correlation === 'string' && input.correlation.length > 0) {
    return { kind: 'blocked', code: input.code }
  }
  const { service, runtime, matter } = input
  if (!isRecord(service) || service.status !== 'unavailable'
    || (service.reason !== 'identity-unavailable' && service.reason !== 'authenticated')
    || typeof service.correlation !== 'string' || service.correlation.length === 0
    || (matter !== null && (!isRecord(matter) || matter.projectionSource !== 'live'))
    || !isRecord(runtime) || typeof runtime.message !== 'string' || typeof runtime.retryable !== 'boolean'
    || (runtime.status !== 'ready' && runtime.status !== 'unavailable' && runtime.status !== 'recovering')) {
    return { kind: 'unavailable' }
  }
  const matterList = parseMatterList(input.matterList)
  const session = parseDesktopSession(input, matterList)
  const workspaces = parseWorkspaces(input.workspaces)
  const matterLinks = parseMatterLinks(input.matterLinks)
  const activeContext = parseActiveContext(input.activeContext)
  const artifacts = parseArtifacts(input.artifacts)
  const monitor = parseMonitor(input.runMonitor)
  const settingsLeaves = parseSettingsLeaves(input.settingsLeaves)
  const matterAdmin = parseMatterAdmin(input.matterAdmin)
  const matterGroups = parseMatterGroups(input.matterGroups)
  const drafts = parseDrafts(input.draft)
  const editDrafts = parseEditDraftSlot(input.editDrafts)
  const inputSelections = parseInputSelections(input.inputSelections)
  const sessionPlanMode = parseSessionPlanMode(input.sessionPlanMode)
  const siteTemplates = parseSiteTemplates(input.siteTemplates)
  const attachments = parseDesktopAttachmentStatus(input.attachments)
  const parsedActionItems = classifyActionItemsSlot(input.actionItems)
  const actionItems: DesktopActionItemsSlot | null = parsedActionItems.kind === 'read' ? { state: 'read', items: parsedActionItems.items, ...(parsedActionItems.corrections.length > 0 ? { corrections: parsedActionItems.corrections } : {}) } : null
  const parsedProjects = classifyProjectsSlot(input.projects)
  const projects: DesktopProjectsSlot | null = parsedProjects.kind === 'read' ? { state: 'read', projects: parsedProjects.projects, trail: parsedProjects.trail } : null
  const readout = isRecord(input.readout) ? input.readout : null
  const readoutKnowledge = parseReadoutKnowledge(readout === null ? null : readout.knowledge)
  const readoutCollaboration = parseReadoutCollaboration(readout === null ? null : readout.collaboration)
  const readoutDomainStores = parseReadoutDomainStores(readout === null ? null : readout.domainStores)
  const readoutDiagnostics = parseReadoutDiagnostics(readout === null ? null : readout.diagnostics)
  return {
    kind: 'read',
    runtime: { status: runtime.status, message: RUNTIME_MESSAGES[runtime.status], retryable: runtime.retryable },
    ...(session === null ? {} : { session }),
    ...(workspaces === null ? {} : { workspaces }),
    ...(matterLinks === null ? {} : { matterLinks }),
    ...(activeContext === null ? {} : { activeContext }),
    ...(artifacts === null ? {} : { artifacts }),
    ...(monitor === null ? {} : { monitor }),
    ...(readoutKnowledge === null ? {} : { readoutKnowledge }),
    ...(readoutCollaboration === null ? {} : { readoutCollaboration }),
    ...(readoutDomainStores === null ? {} : { readoutDomainStores }),
    ...(readoutDiagnostics === null ? {} : { readoutDiagnostics }),
    ...(settingsLeaves === null ? {} : { settingsLeaves }),
    ...(matterList === null ? {} : { matterList }),
    ...(matterAdmin === null ? {} : { matterAdmin }),
    ...(matterGroups === null ? {} : { matterGroups }),
    ...(drafts === null ? {} : { drafts }),
    ...(editDrafts === null ? {} : { editDrafts }),
    ...(inputSelections === null ? {} : { inputSelections }),
    ...(sessionPlanMode === null ? {} : { sessionPlanMode }),
    ...(siteTemplates === null ? {} : { siteTemplates }),
    ...(attachments === null ? {} : { attachments }),
    ...(actionItems === null ? {} : { actionItems }),
    ...(projects === null ? {} : { projects }),
  }
}

/** ADR-0312: closed-world parse; a malformed list or row omits the whole slot (the page then
 *  shows no leaf region instead of half-read rows). */
function parseSettingsLeaves(input: unknown): readonly DesktopSettingsLeaf[] | null {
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
function parseMonitor(input: unknown): DesktopRunMonitor | null {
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
function parseArtifacts(input: unknown): DesktopArtifacts | null {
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
  return {
    draftId: input.draftId,
    goal: fields.goal,
    ...(typeof fields.deliverable === 'string' && fields.deliverable !== '' ? { deliverable: fields.deliverable } : {}),
    ...(typeof fields.responsibility === 'string' && fields.responsibility !== '' ? { responsibility: fields.responsibility } : {}),
    ...(typeof fields.projectRef === 'string' && fields.projectRef !== '' ? { projectRef: fields.projectRef } : {}),
    status: input.status,
    matterRef: input.matterRef,
    attempt,
    complete: input.complete,
    updatedAt: input.updatedAt,
  }
}

function parseDrafts(input: unknown): DesktopDrafts | null {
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

function parseMatterList(input: unknown): DesktopMatterList | null {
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
    items.push({
      itemId: item.itemId, matterRef: item.matterRef, title: item.title, partition: item.partition,
      triggers, acceptanceCandidateCount: item.acceptanceCandidateCount, lifecycle: item.lifecycle, updatedAt: item.updatedAt,
    })
  }
  return {
    state: input.state, code: typeof input.code === 'string' ? input.code : null, items,
    counts: { action: counts.action, inProgress: counts.inProgress, acceptance: counts.acceptance },
  }
}

function parseMatterAdmin(input: unknown): DesktopMatterAdmin | null {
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

function parseMatterGroups(input: unknown): DesktopMatterGroups | null {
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

/**
 * Cancel one draft's open creation attempt.
 *
 * What this route does NOT do (all three are easy to assume and all three are wrong):
 *   - it does not delete the draft — the content is untouched
 *   - it does not stop a dispatched creation — the store clears only a `pending` attempt, and
 *     `unknown` explicitly may have already landed (ADR-0211 D5)
 *   - it is not a no-op that failed — an attempt already gone answers with the unchanged status,
 *     which is a legitimate `cancelled` outcome, not a refusal
 *
 * The answer is the refreshed `DraftStatus`, so the caller reads the new list from the response
 * rather than assuming the row vanished.
 */
export type DesktopDraftCancelOutcome =
  | { readonly kind: 'answered'; readonly drafts: DesktopDrafts }
  | { readonly kind: 'refused'; readonly code: string }
  | { readonly kind: 'unknown' }

const DRAFT_CANCEL_PATH = '/.sage/draft/cancel'

export async function cancelDesktopDraft(draftId: string): Promise<DesktopDraftCancelOutcome> {
  if (draftId === '' || draftId.length > 256) return { kind: 'refused', code: 'invalid-draft-request' }
  try {
    const response = await fetch(DRAFT_CANCEL_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // Exactly one key: the route rejects any extra member with 400.
      body: JSON.stringify({ draftId }),
      cache: 'no-store',
      signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS),
    })
    if (response.status === 400) return { kind: 'refused', code: 'invalid-draft-request' }
    if (response.status === 403) return { kind: 'refused', code: 'caller-denied' }
    // A protected-effect write: any other non-2xx may follow a dispatch.
    if (!response.ok) return { kind: 'unknown' }
    const body: unknown = await response.json()
    const parsed = parseDrafts(body)
    if (parsed === null) return { kind: 'refused', code: 'draft-result-unrecognised' }
    // `unavailable` is the admission's own refusal face — it carries no code of its own, so the
    // caller must say "not cancelled", never "cancelled".
    if (parsed.state === 'unavailable') {
      return { kind: 'refused', code: parsed.code ?? 'draft-cancel-unavailable' }
    }
    return { kind: 'answered', drafts: parsed }
  } catch {
    return { kind: 'unknown' }
  }
}

export async function readDesktopState(): Promise<DesktopRead> {
  try {
    const response = await fetch(SAGE_STATE_PATH, {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS),
    })
    if (!response.ok) return { kind: 'unavailable' }
    return classifyDesktopState(await response.json())
  } catch {
    return { kind: 'unavailable' }
  }
}

/** T02 local-system bootstrap: the device facts the account entry may show. The parser is
 *  closed at every level — an unrecognized key or value fails to unavailable instead of being
 *  displayed unclassified. */
export type DesktopBootstrapRead =
  | {
      readonly kind: 'read'
      readonly state: {
        readonly runtime: 'ready' | 'unavailable' | 'recovering'
        readonly auth: 'signed-in' | 'signed-out' | 'pending'
        readonly theme: 'light' | 'dark' | 'system'
        readonly density: 'comfortable' | 'compact'
        /** A3: a failed auto-refresh the account surface must explain before re-login. */
        readonly identityFailure: 'identity-refresh-unavailable' | 'identity-refresh-rejected' | null
      }
    }
  | { readonly kind: 'unavailable'; readonly code: string | null }

function exactKeys(value: Record<string, unknown>, expected: readonly string[]): boolean {
  const keys = Object.keys(value).sort()
  return keys.length === expected.length && keys.every((key, index) => key === expected[index])
}

export function classifyBootstrapState(input: unknown): DesktopBootstrapRead {
  if (!isRecord(input)) return { kind: 'unavailable', code: null }
  if (typeof input.code === 'string') return { kind: 'unavailable', code: input.code }
  if (!exactKeys(input, ['auth', 'display', 'identityFailure', 'runtime'])) return { kind: 'unavailable', code: null }
  const { runtime, auth, display } = input
  if (!isRecord(runtime) || !exactKeys(runtime, ['status'])) return { kind: 'unavailable', code: null }
  if (!isRecord(auth) || !exactKeys(auth, ['status'])) return { kind: 'unavailable', code: null }
  if (!isRecord(display) || !exactKeys(display, ['density', 'theme'])) return { kind: 'unavailable', code: null }
  if (runtime.status !== 'ready' && runtime.status !== 'unavailable' && runtime.status !== 'recovering') return { kind: 'unavailable', code: null }
  if (auth.status !== 'signed-in' && auth.status !== 'signed-out' && auth.status !== 'pending') return { kind: 'unavailable', code: null }
  if (display.theme !== 'light' && display.theme !== 'dark' && display.theme !== 'system') return { kind: 'unavailable', code: null }
  if (display.density !== 'comfortable' && display.density !== 'compact') return { kind: 'unavailable', code: null }
  if (input.identityFailure !== null
    && input.identityFailure !== 'identity-refresh-unavailable'
    && input.identityFailure !== 'identity-refresh-rejected') return { kind: 'unavailable', code: null }
  return {
    kind: 'read',
    state: {
      runtime: runtime.status, auth: auth.status, theme: display.theme, density: display.density,
      identityFailure: input.identityFailure,
    },
  }
}

export async function readDesktopBootstrapState(): Promise<DesktopBootstrapRead> {
  try {
    const response = await fetch(SAGE_BOOTSTRAP_PATH, {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS),
    })
    if (!response.ok) return { kind: 'unavailable', code: null }
    return classifyBootstrapState(await response.json())
  } catch {
    return { kind: 'unavailable', code: null }
  }
}
