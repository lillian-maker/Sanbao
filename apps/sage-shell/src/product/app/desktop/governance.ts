import { SAGE_REQUEST_TIMEOUT_MS } from '../../contracts.js'

/**
 * Ticket 028 / 033: the governance family's desktop client — action items, projects, and the
 * one controlled external-link entry.
 *
 * All three providers are injected in main (`main/index.ts` 825 / 1155), so the routes answer.
 * Wiring changes none of the recorded authority fact: `route-authority-matrix.json` keeps all
 * three as `currentAuthority: { status: 'violation', mode: 'direct-provider-bypass' }`
 * (action-items 1813, projects 1873, external-link 1641); `composition.ts` calls the providers
 * directly (1410–1416, 1488–1553) — no protected-effect admission runs.
 *
 * The two governance routes have no read operation: `parseActionItemRequest`
 * (route-skeleton.ts:1695) accepts create/update/start/complete only and `parseProjectRequest`
 * (1756) create/assign/unassign only; `{action:'read'}` is a 400. Reads ride the `/.sage/state`
 * projection — slots `actionItems` / `projects` (contracts.ts:2051 / 2053, composition.ts
 * 709 / 710). Both read functions GET that envelope and take one slot.
 *
 * Shape discipline follows desktop/search.ts and desktop/session-family.ts:
 *   - invalid input never leaves the process; determinate refusals keep the service's code
 *   - the identity gate's `{code, stage:'identity'}` body proves the handler did not run
 *   - projection-read denials `{state:'unavailable'|'denied'|'stale'}` are refusals
 *   - on protected-effect routes an unrecognised 200 body or any 5xx is `unknown`: main may
 *     already have executed the effect; transport failures are `unknown` too
 *   - external-link scheme safety is main's (`main/external-links.ts` `readExternalUrl`); this
 *     client mirrors only the `{url}` length grammar and shows refusal codes verbatim
 */

const PATHS = {
  state: '/.sage/state',
  actionItems: '/.sage/action-items',
  corrections: '/.sage/corrections',
  projects: '/.sage/projects',
  externalLink: '/.sage/external-link',
  feedback: '/.sage/feedback',
} as const

/** 400 is route-scoped: each parser names its own request grammar in the code it returns. */
const ACTION_ITEM_TRANSPORT_REFUSALS: Readonly<Record<number, string>> = {
  400: 'invalid-action-item-request', 403: 'caller-denied', 405: 'method-not-allowed',
  413: 'request-too-large', 415: 'content-type-rejected',
}

const CORRECTION_TRANSPORT_REFUSALS: Readonly<Record<number, string>> = {
  400: 'invalid-correction-request', 403: 'caller-denied', 405: 'method-not-allowed',
  413: 'request-too-large', 415: 'content-type-rejected',
}

const FEEDBACK_TRANSPORT_REFUSALS: Readonly<Record<number, string>> = {
  400: 'invalid-feedback-request', 403: 'caller-denied', 405: 'method-not-allowed',
  413: 'request-too-large', 415: 'content-type-rejected',
}

const PROJECT_TRANSPORT_REFUSALS: Readonly<Record<number, string>> = {
  400: 'invalid-project-request', 403: 'caller-denied', 405: 'method-not-allowed',
  413: 'request-too-large', 415: 'content-type-rejected',
}

const EXTERNAL_LINK_TRANSPORT_REFUSALS: Readonly<Record<number, string>> = {
  400: 'invalid-external-link-request', 403: 'caller-denied', 405: 'method-not-allowed',
  413: 'request-too-large', 415: 'content-type-rejected',
}

/** The state route only produces the caller/method denials; there is no request body to reject. */
const STATE_TRANSPORT_REFUSALS: Readonly<Record<number, string>> = {
  403: 'caller-denied', 405: 'method-not-allowed',
}

const UNRECOGNISED = 'governance-result-unrecognised'
const STATE_UNAVAILABLE = 'governance-state-unavailable'

/** Local bounds mirrored from route-skeleton.ts (1695 / 1756) and its external-link parser (1480). */
const MAX_REF_LENGTH = 256
const MAX_ACTION_TITLE_LENGTH = 200
const MAX_ACTION_NOTE_LENGTH = 2000
const MAX_PROJECT_NAME_LENGTH = 100
const MAX_URL_LENGTH = 2048

export interface DesktopActionExecutionRecord {
  readonly recordNo: number
  readonly at: string
  readonly basis: { readonly revision: number; readonly title: string; readonly note: string }
}

/** contracts.ts `ActionItemView` (330): work under a matter; `done` is a state change, not
 *  delivery acceptance. */
export interface DesktopActionItem {
  readonly actionId: string
  readonly matterRef: string
  readonly title: string
  readonly note: string
  readonly state: 'open' | 'in-progress' | 'done'
  readonly revision: number
  readonly createdAt: string
  readonly updatedAt: string
  readonly records: readonly DesktopActionExecutionRecord[]
}

/** contracts.ts `CorrectionReceipt` (347): received ≠ effective; queued stays 待应用. */
export type DesktopCorrectionReceipt = { readonly state: 'received'; readonly requestId: string }
  | { readonly state: 'pending-application'; readonly reason: 'deferred' | 'queued' | 'unobserved' }
  | { readonly state: 'effective' }
  | { readonly state: 'refused'; readonly code: string }

export interface DesktopCorrection {
  readonly correctionId: string
  readonly matterRef: string
  readonly original: { readonly text: string; readonly at: string | null }
  readonly text: string
  readonly submittedAt: string
  readonly receipt: DesktopCorrectionReceipt
}

/** contracts.ts `MatterProjectView` (382): pure grouping refs, never matter-fact copies. */
export interface DesktopProject {
  readonly projectRef: string
  readonly name: string
  readonly createdAt: string
  readonly matterRefs: readonly string[]
}

export interface DesktopProjectTrailRecord {
  readonly at: string
  readonly action: 'assign' | 'unassign' | 'move'
  readonly matterRef: string
  readonly fromProjectRef: string | null
  readonly toProjectRef: string | null
}

export interface DesktopProjects {
  readonly projects: readonly DesktopProject[]
  readonly trail: readonly DesktopProjectTrailRecord[]
}

export type DesktopActionItemsOutcome =
  | { readonly kind: 'read'; readonly items: readonly DesktopActionItem[]; readonly corrections: readonly DesktopCorrection[] }
  | { readonly kind: 'refused'; readonly code: string }
  | { readonly kind: 'unknown' }

export type DesktopActionItemOutcome =
  | { readonly kind: 'acted'; readonly item: DesktopActionItem }
  | { readonly kind: 'refused'; readonly code: string }
  | { readonly kind: 'unknown' }

export type DesktopCorrectionOutcome =
  | { readonly kind: 'created'; readonly correction: DesktopCorrection }
  | { readonly kind: 'refused'; readonly code: string }
  | { readonly kind: 'unknown' }

export type DesktopFeedbackOutcome =
  | { readonly kind: 'accepted'; readonly requestId: string; readonly at: string | null }
  | { readonly kind: 'unavailable'; readonly code: string }
  | { readonly kind: 'refused'; readonly code: string }
  | { readonly kind: 'unknown'; readonly requestId: string | null; readonly code: string | null }

export type DesktopProjectsOutcome =
  | { readonly kind: 'read'; readonly projects: readonly DesktopProject[]; readonly trail: readonly DesktopProjectTrailRecord[] }
  | { readonly kind: 'refused'; readonly code: string }
  | { readonly kind: 'unknown' }

export type DesktopProjectOutcome =
  | { readonly kind: 'acted'; readonly projects: DesktopProjects }
  | { readonly kind: 'refused'; readonly code: string }
  | { readonly kind: 'unknown' }

export type DesktopExternalLinkOutcome =
  | { readonly kind: 'opened'; readonly target: { readonly scheme: 'http' | 'https'; readonly host: string } }
  | { readonly kind: 'refused'; readonly code: string }
  | { readonly kind: 'unknown' }

/** The four write operations `parseActionItemRequest` (route-skeleton.ts:1695) actually
 *  accepts. There is no read action; reads take the `actionItems` state slot. */
export type DesktopActionItemAction = { readonly action: 'create'; readonly matterRef: string; readonly title: string; readonly note?: string }
  | { readonly action: 'update'; readonly actionId: string; readonly title?: string; readonly note?: string }
  | { readonly action: 'start'; readonly actionId: string }
  | { readonly action: 'complete'; readonly actionId: string }

/** The three write operations `parseProjectRequest` (route-skeleton.ts:1756) accepts. */
export type DesktopProjectAction = { readonly action: 'create'; readonly name: string }
  | { readonly action: 'assign'; readonly matterRef: string; readonly projectRef: string }
  | { readonly action: 'unassign'; readonly matterRef: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null
}

function strOrNull(value: unknown): string | null | undefined {
  if (value === null) return null
  return typeof value === 'string' ? value : undefined
}

/**
 * The identity freshness gate answers before the route handler runs, with a body that has no
 * `state` field (`main/index.ts` 1616–1624). The handler provably did not run, so this is a
 * determinate refusal — mapping it to `unknown` would claim a write may have happened.
 */
function identityRefusal(value: Record<string, unknown>): string | null {
  if (value.stage !== 'identity') return null
  return nonEmpty(value.code) ? value.code : 'identity-refresh-unavailable'
}

/**
 * The projection-read admission's typed failure (route-skeleton.ts 143–167). A read that was
 * denied or stale is determinate: nothing was written, and the code says why.
 */
function projectionRefusal(value: Record<string, unknown>): string | null {
  if (value.state !== 'unavailable' && value.state !== 'denied' && value.state !== 'stale') return null
  return nonEmpty(value.code) ? value.code : 'projection-read-unavailable'
}

function parseExecutionRecord(value: unknown): DesktopActionExecutionRecord | null {
  if (!isRecord(value)) return null
  const recordNo = count(value.recordNo)
  const basis = value.basis
  if (recordNo === null || typeof value.at !== 'string' || !isRecord(basis)) return null
  const revision = count(basis.revision)
  if (revision === null || typeof basis.title !== 'string' || typeof basis.note !== 'string') return null
  return { recordNo, at: value.at, basis: { revision, title: basis.title, note: basis.note } }
}

function parseActionItem(value: unknown): DesktopActionItem | null {
  if (!isRecord(value)) return null
  if (!nonEmpty(value.actionId) || !nonEmpty(value.matterRef)) return null
  if (typeof value.title !== 'string' || typeof value.note !== 'string') return null
  const state = value.state
  if (state !== 'open' && state !== 'in-progress' && state !== 'done') return null
  const revision = count(value.revision)
  if (revision === null || typeof value.createdAt !== 'string' || typeof value.updatedAt !== 'string') return null
  if (!Array.isArray(value.records)) return null
  const records: DesktopActionExecutionRecord[] = []
  for (const candidate of value.records) {
    const record = parseExecutionRecord(candidate)
    if (record === null) return null
    records.push(record)
  }
  return {
    actionId: value.actionId, matterRef: value.matterRef, title: value.title, note: value.note,
    state, revision, createdAt: value.createdAt, updatedAt: value.updatedAt, records,
  }
}

function parseReceipt(value: unknown): DesktopCorrectionReceipt | null {
  if (!isRecord(value)) return null
  if (value.state === 'received') return nonEmpty(value.requestId) ? { state: 'received', requestId: value.requestId } : null
  if (value.state === 'effective') return { state: 'effective' }
  if (value.state === 'pending-application') {
    if (value.reason !== 'deferred' && value.reason !== 'queued' && value.reason !== 'unobserved') return null
    return { state: 'pending-application', reason: value.reason }
  }
  if (value.state === 'refused') return nonEmpty(value.code) ? { state: 'refused', code: value.code } : null
  return null
}

function parseCorrection(value: unknown): DesktopCorrection | null {
  if (!isRecord(value)) return null
  if (!nonEmpty(value.correctionId) || !nonEmpty(value.matterRef)) return null
  const original = value.original
  if (!isRecord(original) || typeof original.text !== 'string') return null
  const originalAt = strOrNull(original.at)
  if (originalAt === undefined) return null
  if (typeof value.text !== 'string' || typeof value.submittedAt !== 'string') return null
  const receipt = parseReceipt(value.receipt)
  if (receipt === null) return null
  return {
    correctionId: value.correctionId, matterRef: value.matterRef, original: { text: original.text, at: originalAt },
    text: value.text, submittedAt: value.submittedAt, receipt,
  }
}

function parseProject(value: unknown): DesktopProject | null {
  if (!isRecord(value)) return null
  if (!nonEmpty(value.projectRef) || typeof value.name !== 'string' || typeof value.createdAt !== 'string') return null
  if (!Array.isArray(value.matterRefs)) return null
  const matterRefs: string[] = []
  for (const ref of value.matterRefs) {
    if (!nonEmpty(ref)) return null
    matterRefs.push(ref)
  }
  return { projectRef: value.projectRef, name: value.name, createdAt: value.createdAt, matterRefs }
}

function parseTrailRecord(value: unknown): DesktopProjectTrailRecord | null {
  if (!isRecord(value)) return null
  if (typeof value.at !== 'string' || !nonEmpty(value.matterRef)) return null
  const action = value.action
  if (action !== 'assign' && action !== 'unassign' && action !== 'move') return null
  const fromProjectRef = strOrNull(value.fromProjectRef)
  const toProjectRef = strOrNull(value.toProjectRef)
  if (fromProjectRef === undefined || toProjectRef === undefined) return null
  return { at: value.at, action, matterRef: value.matterRef, fromProjectRef, toProjectRef }
}

function parseProjects(value: unknown): DesktopProjects | null {
  if (!isRecord(value) || value.state !== 'read') return null
  if (!Array.isArray(value.projects) || !Array.isArray(value.trail)) return null
  const projects: DesktopProject[] = []
  for (const candidate of value.projects) {
    const project = parseProject(candidate)
    if (project === null) return null
    projects.push(project)
  }
  const trail: DesktopProjectTrailRecord[] = []
  for (const candidate of value.trail) {
    const record = parseTrailRecord(candidate)
    if (record === null) return null
    trail.push(record)
  }
  return { projects, trail }
}

/** Validate the `/.sage/state` slot field by field; an `unavailable` slot keeps a code when it
 *  carries one and otherwise names the missing provider itself (contracts.ts:366). */
export function classifyActionItemsSlot(input: unknown): DesktopActionItemsOutcome {
  if (!isRecord(input)) return { kind: 'refused', code: UNRECOGNISED }
  if (input.state === 'unavailable') return { kind: 'refused', code: nonEmpty(input.code) ? input.code : 'action-items-unavailable' }
  if (input.state !== 'read' || !Array.isArray(input.items) || !Array.isArray(input.corrections)) {
    return { kind: 'refused', code: UNRECOGNISED }
  }
  const items: DesktopActionItem[] = []
  for (const candidate of input.items) {
    const item = parseActionItem(candidate)
    if (item === null) return { kind: 'refused', code: UNRECOGNISED }
    items.push(item)
  }
  const corrections: DesktopCorrection[] = []
  for (const candidate of input.corrections) {
    const correction = parseCorrection(candidate)
    if (correction === null) return { kind: 'refused', code: UNRECOGNISED }
    corrections.push(correction)
  }
  return { kind: 'read', items, corrections }
}

/** Validate one `/.sage/action-items` 200 body. A shape this client cannot name is `unknown`,
 *  not a refusal: the route is protected-effect, so the item may exist despite the bad answer. */
export function classifyActionItemOutcome(input: unknown): DesktopActionItemOutcome {
  if (!isRecord(input)) return { kind: 'unknown' }
  const identity = identityRefusal(input)
  if (identity !== null) return { kind: 'refused', code: identity }
  if (input.state === 'refused') return nonEmpty(input.code) ? { kind: 'refused', code: input.code } : { kind: 'unknown' }
  if (input.state !== 'ok') return { kind: 'unknown' }
  const item = parseActionItem(input.item)
  if (item === null) return { kind: 'unknown' }
  return { kind: 'acted', item }
}

/** Validate the `/.sage/state` projects slot (contracts.ts:399). */
export function classifyProjectsSlot(input: unknown): DesktopProjectsOutcome {
  if (!isRecord(input)) return { kind: 'refused', code: UNRECOGNISED }
  if (input.state === 'unavailable') return { kind: 'refused', code: nonEmpty(input.code) ? input.code : 'projects-unavailable' }
  const projects = parseProjects(input)
  if (projects === null) return { kind: 'refused', code: UNRECOGNISED }
  return { kind: 'read', projects: projects.projects, trail: projects.trail }
}

/** Validate one `/.sage/projects` 200 body; success carries the whole grouping status. */
export function classifyProjectOutcome(input: unknown): DesktopProjectOutcome {
  if (!isRecord(input)) return { kind: 'unknown' }
  const identity = identityRefusal(input)
  if (identity !== null) return { kind: 'refused', code: identity }
  if (input.state === 'refused') return nonEmpty(input.code) ? { kind: 'refused', code: input.code } : { kind: 'unknown' }
  if (input.state !== 'ok') return { kind: 'unknown' }
  const projects = parseProjects(input.projects)
  if (projects === null) return { kind: 'unknown' }
  return { kind: 'acted', projects }
}

/** Validate one `/.sage/external-link` 200 body (contracts.ts:1767). The projection echoes
 *  scheme + host only; the full URL never comes back. */
export function classifyExternalLinkOutcome(input: unknown): DesktopExternalLinkOutcome {
  if (!isRecord(input)) return { kind: 'unknown' }
  const identity = identityRefusal(input)
  if (identity !== null) return { kind: 'refused', code: identity }
  if (input.state === 'refused') return nonEmpty(input.code) ? { kind: 'refused', code: input.code } : { kind: 'unknown' }
  if (input.state !== 'opened' || !isRecord(input.target)) return { kind: 'unknown' }
  const scheme = input.target.scheme
  if (scheme !== 'http' && scheme !== 'https') return { kind: 'unknown' }
  const host = input.target.host
  if (!nonEmpty(host)) return { kind: 'unknown' }
  return { kind: 'opened', target: { scheme, host } }
}

type GovernanceResponse = { readonly kind: 'body'; readonly body: unknown }
  | { readonly kind: 'refused'; readonly code: string }
  | { readonly kind: 'unknown' }

/**
 * POST one governance write. The transport table names only bodies rejected before dispatch
 * (400/403/405/413/415). Everything else non-2xx is `unknown` — on a protected-effect route we
 * cannot prove the provider did not run.
 */
async function postGovernance(path: string, body: unknown, transportRefusals: Readonly<Record<number, string>>): Promise<GovernanceResponse> {
  try {
    const response = await fetch(path, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS),
    })
    const transportRefusal = transportRefusals[response.status]
    if (transportRefusal !== undefined) return { kind: 'refused', code: transportRefusal }
    if (!response.ok) return { kind: 'unknown' }
    return { kind: 'body', body: await response.json() }
  } catch {
    return { kind: 'unknown' }
  }
}

type StateEnvelope = { readonly kind: 'body'; readonly body: Record<string, unknown> }
  | { readonly kind: 'refused'; readonly code: string }
  | { readonly kind: 'unknown' }

/**
 * GET the one state envelope both reads use. A read has no side effect, so a determinate
 * transport refusal may stay `refused`; only a thrown fetch/timeout is `unknown`.
 */
async function readStateEnvelope(): Promise<StateEnvelope> {
  try {
    const response = await fetch(PATHS.state, {
      method: 'GET', cache: 'no-store', signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS),
    })
    const transportRefusal = STATE_TRANSPORT_REFUSALS[response.status]
    if (transportRefusal !== undefined) return { kind: 'refused', code: transportRefusal }
    if (!response.ok) return { kind: 'refused', code: STATE_UNAVAILABLE }
    const body: unknown = await response.json()
    if (!isRecord(body)) return { kind: 'refused', code: UNRECOGNISED }
    const identity = identityRefusal(body)
    if (identity !== null) return { kind: 'refused', code: identity }
    const projection = projectionRefusal(body)
    if (projection !== null) return { kind: 'refused', code: projection }
    return { kind: 'body', body }
  } catch {
    return { kind: 'unknown' }
  }
}

/** Read the matter's action items and their linked corrections from the state projection. */
export async function readDesktopActionItems(): Promise<DesktopActionItemsOutcome> {
  const envelope = await readStateEnvelope()
  if (envelope.kind !== 'body') return envelope
  return classifyActionItemsSlot(envelope.body.actionItems)
}

/** Read the project grouping and its assignment trail from the state projection. */
export async function readDesktopProjects(): Promise<DesktopProjectsOutcome> {
  const envelope = await readStateEnvelope()
  if (envelope.kind !== 'body') return envelope
  return classifyProjectsSlot(envelope.body.projects)
}

function actionItemBody(action: DesktopActionItemAction): Record<string, unknown> | null {
  if (action.action === 'create') {
    if (action.matterRef === '' || action.matterRef.length > MAX_REF_LENGTH) return null
    if (action.title.trim() === '' || action.title.length > MAX_ACTION_TITLE_LENGTH) return null
    if (action.note !== undefined && action.note.length > MAX_ACTION_NOTE_LENGTH) return null
    return { action: 'create', matterRef: action.matterRef, title: action.title, ...(action.note === undefined ? {} : { note: action.note }) }
  }
  if (action.action === 'update') {
    if (action.actionId === '' || action.actionId.length > MAX_REF_LENGTH) return null
    if (action.title === undefined && action.note === undefined) return null
    if (action.title !== undefined && (action.title.trim() === '' || action.title.length > MAX_ACTION_TITLE_LENGTH)) return null
    if (action.note !== undefined && action.note.length > MAX_ACTION_NOTE_LENGTH) return null
    return {
      action: 'update', actionId: action.actionId,
      ...(action.title === undefined ? {} : { title: action.title }),
      ...(action.note === undefined ? {} : { note: action.note }),
    }
  }
  if (action.actionId === '' || action.actionId.length > MAX_REF_LENGTH) return null
  return { action: action.action, actionId: action.actionId }
}

/** Run one named action-item write. Malformed input is refused locally; the route's own
 *  grammar (route-skeleton.ts:1695) is the reference for every bound. */
export async function actDesktopActionItem(action: DesktopActionItemAction): Promise<DesktopActionItemOutcome> {
  const body = actionItemBody(action)
  if (body === null) return { kind: 'refused', code: 'invalid-action-item-request' }
  const response = await postGovernance(PATHS.actionItems, body, ACTION_ITEM_TRANSPORT_REFUSALS)
  if (response.kind !== 'body') return response
  return classifyActionItemOutcome(response.body)
}

function projectBody(action: DesktopProjectAction): Record<string, unknown> | null {
  if (action.action === 'create') {
    if (action.name.trim() === '' || action.name.length > MAX_PROJECT_NAME_LENGTH) return null
    return { action: 'create', name: action.name }
  }
  if (action.matterRef === '' || action.matterRef.length > MAX_REF_LENGTH) return null
  if (action.action === 'assign') {
    if (action.projectRef === '' || action.projectRef.length > MAX_REF_LENGTH) return null
    return { action: 'assign', matterRef: action.matterRef, projectRef: action.projectRef }
  }
  return { action: 'unassign', matterRef: action.matterRef }
}

/** Run one named project write (route-skeleton.ts:1756). Success returns the new grouping. */
export async function actDesktopProject(action: DesktopProjectAction): Promise<DesktopProjectOutcome> {
  const body = projectBody(action)
  if (body === null) return { kind: 'refused', code: 'invalid-project-request' }
  const response = await postGovernance(PATHS.projects, body, PROJECT_TRANSPORT_REFUSALS)
  if (response.kind !== 'body') return response
  return classifyProjectOutcome(response.body)
}

/**
 * Ask main to hand one explicit URL to the system browser. Scheme safety is main's decision
 * (`main/external-links.ts`); this client only enforces the route's `{url}` length grammar and
 * passes any refusal code through unchanged.
 */
export async function openDesktopExternalLink(url: string): Promise<DesktopExternalLinkOutcome> {
  if (url === '' || url.length > MAX_URL_LENGTH) return { kind: 'refused', code: 'invalid-external-link-request' }
  const response = await postGovernance(PATHS.externalLink, { url }, EXTERNAL_LINK_TRANSPORT_REFUSALS)
  if (response.kind !== 'body') return response
  return classifyExternalLinkOutcome(response.body)
}

export async function submitDesktopCorrection(request: {
  readonly matterRef: string
  readonly workspaceRoot?: string
  readonly originalText: string
  readonly originalAt?: string
  readonly text: string
}): Promise<DesktopCorrectionOutcome> {
  if (request.matterRef === '' || request.matterRef.length > MAX_REF_LENGTH) {
    return { kind: 'refused', code: 'invalid-correction-request' }
  }
  if (request.originalText.trim() === '' || request.originalText.length > 16_384) {
    return { kind: 'refused', code: 'invalid-correction-request' }
  }
  if (request.text.trim() === '' || request.text.length > 16_384) {
    return { kind: 'refused', code: 'invalid-correction-request' }
  }
  const response = await postGovernance(PATHS.corrections, {
    matterRef: request.matterRef,
    workspaceRoot: request.workspaceRoot !== undefined && request.workspaceRoot !== '' ? request.workspaceRoot : '/default',
    originalText: request.originalText,
    ...(request.originalAt === undefined ? {} : { originalAt: request.originalAt }),
    text: request.text,
  }, CORRECTION_TRANSPORT_REFUSALS)
  if (response.kind !== 'body') return response
  const input = response.body
  if (!isRecord(input)) return { kind: 'unknown' }
  const identity = identityRefusal(input)
  if (identity !== null) return { kind: 'refused', code: identity }
  if (input.state === 'refused') return nonEmpty(input.code) ? { kind: 'refused', code: input.code } : { kind: 'unknown' }
  if (input.state !== 'created') return { kind: 'unknown' }
  const correction = parseCorrection(input.correction)
  if (correction === null) return { kind: 'unknown' }
  return { kind: 'created', correction }
}

function classifyFeedbackReceipt(input: unknown): DesktopFeedbackOutcome {
  if (!isRecord(input)) return { kind: "unknown", requestId: null, code: null }
  const identity = identityRefusal(input)
  if (identity !== null) return { kind: "refused", code: identity }
  const reqId = typeof input.requestId === "string" && input.requestId !== "" ? input.requestId : null
  const at = typeof input.at === "string" && input.at !== "" ? input.at : null
  const code = typeof input.code === "string" && input.code !== "" ? input.code : null
  if (input.state === "accepted" && reqId !== null) {
    return { kind: "accepted", requestId: reqId, at }
  }
  if (input.state === "unavailable") {
    return { kind: "unavailable", code: code ?? "feedback-sink-unavailable" }
  }
  if (input.state === "refused" || input.state === "not-found") {
    return { kind: "refused", code: code ?? "feedback-refused" }
  }
  return { kind: "unknown", requestId: reqId, code }
}

export async function submitDesktopFeedback(request: {
  readonly text: string
  readonly code?: string
  readonly stage?: string
  readonly correlation?: string
}): Promise<DesktopFeedbackOutcome> {
  const text = request.text.trim()
  if (text === "" || text.length > 4000) return { kind: "refused", code: "invalid-feedback-request" }
  const response = await postGovernance(PATHS.feedback, {
    action: "submit",
    text,
    ...(request.code === undefined ? {} : { code: request.code }),
    ...(request.stage === undefined ? {} : { stage: request.stage }),
    ...(request.correlation === undefined ? {} : { correlation: request.correlation }),
  }, FEEDBACK_TRANSPORT_REFUSALS)
  if (response.kind === "refused") return response
  if (response.kind === "unknown") return { kind: "unknown", requestId: null, code: null }
  return classifyFeedbackReceipt(response.body)
}

export async function verifyDesktopFeedback(requestId: string): Promise<DesktopFeedbackOutcome> {
  if (requestId.trim() === "" || requestId.length > 128) return { kind: "refused", code: "invalid-feedback-request" }
  const response = await postGovernance(PATHS.feedback, {
    action: "verify",
    requestId: requestId.trim(),
  }, FEEDBACK_TRANSPORT_REFUSALS)
  if (response.kind === "refused") return response
  if (response.kind === "unknown") return { kind: "unknown", requestId, code: null }
  return classifyFeedbackReceipt(response.body)
}
