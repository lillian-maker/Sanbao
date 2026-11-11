export * from './client-readout-parsers.js'
export * from './lifecycle-actions.js'
import { parseAcceptance, parseAutomation, parseNotifications, type DesktopAcceptance, type DesktopAutomation, type DesktopNotifications } from './lifecycle-actions.js'
import { parseArtifacts, parseDrafts, parseMatterAdmin, parseMatterGroups, parseMatterList, parseMonitor, parseOnboarding, parsePlaybooks, parseReviews, parseUsage, parseUsageTokens, parseReadoutCollaboration, parseReadoutDiagnostics, parseReadoutDomainStores, parseReadoutKnowledge, parseSettingsLeaves, type DesktopDrafts, type DesktopReadoutCollaboration, type DesktopReadoutDiagnostics, type DesktopReadoutDomainStores, type DesktopReadoutKnowledge } from './client-readout-parsers.js'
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
      /** Figma review domain (S023): the active matter's review reports + findings. */
      readonly reviews?: DesktopReviews
      /** S002: the first-run guide gate fact; absent means the composition did not provide it. */
      readonly onboarding?: DesktopOnboarding
      /** ADR-0438 / B2: the plan quota read; main answers `unavailable` with a reason when unwired. */
      readonly usage?: DesktopUsage
      /** ADR-0439: tokens this device's turns consumed, from `contextPressure`. */
      readonly usageTokens?: DesktopUsageTokens
      /** R5: the acceptance decisions + locked versions, or the named store unavailable. */
      readonly acceptance?: DesktopAcceptance
      /** R10: notification records and the unread count derived from them. */
      readonly notifications?: DesktopNotifications
      /** R11: saved automations, their run ledger and main's live scheduler state. */
      readonly automation?: DesktopAutomation
      /** ADR-0441 / B6: the saved Playbooks. */
      readonly playbooks?: DesktopPlaybooks
      readonly playbookRuns?: readonly { readonly runRef: string, readonly playbookRef: string, readonly playbookName: string, readonly stepCount: number, readonly startedAt: string }[]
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

/** T03: one workspace row as folded from the base's `workspace/follow` stream. R3 adds the three
 *  saved display facts; they are carried only when the main-owned meta store holds them. */
export interface DesktopWorkspaceEntry {
  readonly workspaceId: string
  readonly path: string
  readonly title: string
  readonly sessionCount: number
  readonly createdAt: string
  readonly updatedAt: string
  readonly icon?: string
  readonly color?: string
  readonly description?: string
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
  readonly code?: string | null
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
  /** R4: the linked workspace and its display title; null when the projection has none. */
  readonly workspaceRef: string | null
  readonly workspaceTitle: string | null
  readonly partition: 'action' | 'in-progress' | 'acceptance'
  readonly triggers: readonly DesktopMatterTrigger[]
  readonly acceptanceCandidateCount: number
  readonly lifecycle: 'active' | 'archived'
  readonly updatedAt: string
  /** S047–S053 (DB-7): channel-origin facts for the 收件 filters; absent on payloads
   *  written before the field existed and on matters that never came through a channel. */
  readonly inbox?: {
    readonly source: { readonly channelType: 'feishu' | 'wecom', readonly channelId: string, readonly senderName: string }
    readonly assignee: string | null
    readonly delegate: string | null
    readonly handoverNote: string | null
  }
}
/** ADR-0438 / B2: mirror of `UsageStatus`. `unavailable` carries why; there is no zero default. */
export type DesktopPlaybooks =
  | { readonly state: 'read', readonly playbooks: readonly DesktopPlaybook[] }
  | { readonly state: 'unavailable', readonly reason: string }

/** ADR-0441 / B6: one saved Playbook as the renderer reads it.
 *
 *  Named differently from the service contract's `PlaybookRecord` on purpose: the boundary gate
 *  forbids two exported types sharing a name across files, because that is how one fact grows two
 *  definitions and drifts silently.
 */
export interface DesktopPlaybook {
  readonly playbookRef: string
  readonly name: string
  readonly steps: readonly { readonly ordinal: number, readonly instruction: string, readonly expertRef: string | null }[]
  readonly savedFrom: 'delivery' | 'orchestration'
  readonly createdAt: string
}

/** ADR-0439: the tokens local turns consumed. Kept apart from `DesktopUsage.plan` — a token count
 *  is not a quota. */
export type DesktopUsageTokens =
  | { readonly state: 'read', readonly pressureTokens: number | null, readonly contextWindow: number | null, readonly readAt: string }
  | { readonly state: 'unavailable', readonly reason: string }

export type DesktopUsage =
  | { readonly state: 'read', readonly plan: { readonly remaining: number, readonly total: number }, readonly resources: { readonly remaining: number, readonly total: number }, readonly readAt: string }
  | { readonly state: 'unavailable', readonly reason: string }

export interface DesktopMatterList {
  readonly state: 'read' | 'unavailable'
  readonly code: string | null
  readonly items: readonly DesktopMatterListItem[]
  readonly counts: { readonly action: number, readonly inProgress: number, readonly acceptance: number }
}
/** Figma review domain (S023): reports + findings riding the state poll. */
export interface DesktopReviewReport {
  readonly reportId: string
  readonly matterId: string
  readonly artifactId: string | null
  readonly verdict: string
  readonly expertIds: readonly string[]
  readonly createdAt: string
  readonly updatedAt: string
}
export interface DesktopReviewFinding {
  readonly findingId: string
  readonly reportId: string
  readonly category: string
  readonly severity: 'high' | 'medium' | 'low'
  readonly quote: string
  readonly suggestion: string
  readonly basis: string | null
  readonly status: 'pending' | 'applied' | 'dismissed'
  readonly appliedAt: string | null
  readonly dismissedAt: string | null
  readonly createdAt: string
  readonly updatedAt: string
}
export type DesktopReviews =
  | { readonly state: 'read'; readonly capturedAt: string; readonly reports: readonly DesktopReviewReport[]; readonly findings: readonly DesktopReviewFinding[] }
  | { readonly state: 'unavailable'; readonly code: string | null }
/** S002: the gate fact only — completed flag or named unavailable. */
export type DesktopOnboarding =
  | { readonly state: 'read'; readonly completed: boolean }
  | { readonly state: 'unavailable'; readonly code: string | null }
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
  const optional = (candidate: unknown): string | undefined =>
    typeof candidate === 'string' && candidate !== '' ? candidate : undefined
  const icon = optional(value.icon)
  const color = optional(value.color)
  const description = optional(value.description)
  return typeof workspaceId === 'string' && workspaceId.length > 0 && typeof path === 'string'
    && typeof title === 'string' && typeof createdAt === 'string' && typeof updatedAt === 'string'
    && safeCount(sessionCount)
    ? {
      workspaceId, path, title, sessionCount, createdAt, updatedAt,
      ...(icon === undefined ? {} : { icon }),
      ...(color === undefined ? {} : { color }),
      ...(description === undefined ? {} : { description }),
    }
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
  const code = typeof value.code === 'string' && value.code !== '' ? value.code : null
  return { state, ...(code === null ? {} : { code }), links: parsed }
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
  request: import('../../../appservice/contracts.js').KnowledgeBaseCreateRequest,
): Promise<{ readonly ok: boolean, readonly baseId: string | null, readonly code: string | null }> {
  try {
    const response = await fetch('/.sage/knowledge/bases', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      cache: 'no-store', signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS),
    })
    const result: unknown = await response.json()
    if (response.ok && isRecord(result) && result.state === 'saved' && typeof result.baseId === 'string') {
      return { ok: true, baseId: result.baseId === 'ext-declaration' ? null : result.baseId, code: null }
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
  const reviews = parseReviews(input.reviews)
  const onboarding = parseOnboarding(input.onboarding)
  const usage = parseUsage(input.usage)
  const usageTokens = parseUsageTokens(input.usageTokens)
  const acceptance = parseAcceptance(input.acceptance)
  const notifications = parseNotifications(input.notifications)
  const automation = parseAutomation(input.automation)
  const playbooks = parsePlaybooks(input.playbooks)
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
    ...(reviews === null ? {} : { reviews }),
    ...(onboarding === null ? {} : { onboarding }),
    ...(usage === null ? {} : { usage }),
    ...(usageTokens === null ? {} : { usageTokens }),
    ...(acceptance === null ? {} : { acceptance }),
    ...(notifications === null ? {} : { notifications }),
    ...(automation === null ? {} : { automation }),
    ...(playbooks === null ? {} : { playbooks, playbookRuns: Array.isArray(input.playbookRuns) ? input.playbookRuns as readonly { readonly runRef: string, readonly playbookRef: string, readonly playbookName: string, readonly stepCount: number, readonly startedAt: string }[] : [] }),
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
