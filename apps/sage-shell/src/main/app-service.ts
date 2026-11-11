/** The single assembly point for main's /.sage/* providers (WT-02D.1): main wiring and the
 * real-window fixture probe both consume this module, so the injection logic under test is
 * the production logic. WT-02D.2A adds the authorization-path assembly: a real step-2 port
 * (intent assembly + Authority Runtime) and retry's availability probe merged over the
 * fail-closed defaults — steps 3-10 stay fail closed. */
import { randomUUID } from 'node:crypto'
import type { SageViewState } from '../product/contracts.js'
import type { SageMatterViewState } from '../product/view-state.js'
import { createSageFixtureViewState, parseSageFixtureStage } from '../product/view-state.js'
import { createUnavailableFirstService } from '../appservice/composition.js'
import { serviceJson } from '../appservice/errors.js'
import type { ModelConfigStatus, ServiceProviders, WorkspaceAdoptOutcome, WorkspaceListStatus, WorkspaceMutationOutcome, WorkspaceMutationRequest, FileCandidateStatus, FileReferenceOutcome, FileReferenceRecord, FileReferenceUse, ReadoutProvider, DraftCallerScope, DraftConversionRequest, DraftStatus, MatterLinkState, PreferencesStatus, SessionChannelStatus, SessionControlOutcome, SessionSendOutcome, SessionAttemptStatus, QueueItemOutcome, SessionHistoryStatus, ClarificationStatus, ClarificationAnswerOutcome, SessionAnchorsStatus, SessionAnchorListOutcome, SessionAnchorLocateOutcome, SessionEditsStatus, SessionEditSaveOutcome, SessionEditResendOutcome, SessionEditVerifyOutcome, InputSelectionsStatus, InputSelectionOutcome, SessionPlanModeStatus, PlanModeSwitchReceipt, SiteTemplatesStatus, ApprovalStatus, ApprovalAnswerOutcome, ApprovalWithdrawOutcome, ModelQueueStatus, TerminalStatus, TerminalReadOutcome, FeedbackStatus, FeedbackReceiptView, SessionRunDetailOutcome, SessionRunListOutcome, SettingsFamilies, SettingsLeaf, SettingsStatus, EditDraftStatus, EditDraftUpdateOutcome, EditDraftDiffOutcome, EditDraftPrepareWritebackOutcome, EditDraftWritebackOutcome, ActionItemsStatus, ExtensionsEntries, ExtensionsStoreStatus, ActionItemOutcome, CorrectionOutcome, ProjectsStatus, ProjectOutcome, MatterAdminStatus, MatterAdminOutcome, MatterBatchResult, MatterRenameResult, MatterGroupsStatus, MatterGroupsOutcome, RunMonitorView, RunLogOutcome, PlansStatus, PlanOutcome, PlanStepOutcome, PlanStepExecuteOutcome, AttachmentStatus, AttachmentPickOutcome, AttachmentUploadOutcome, AttachmentControlOutcome, ArtifactStatus, ArtifactObserveOutcome, ArtifactOpenOutcome, ArtifactCloseOutcome, ArtifactFullscreenOutcome, ArtifactWindowOutcome, ExternalLinkOutcome, SearchOutcome, MatterListState, SideChatsStatus, SideChatCreateOutcome, SideChatSendOutcome, SideChatReadOutcome, SideChatReturnOutcome, ToolResultsStatus, SettingsWriteRequest, ProjectionReadCandidate, ProjectionReadRouteRunner, LocalSystemBootstrapState } from '../appservice/contracts.js'
import type { ArtifactDiff, ArtifactVersionList, CredentialOutcome, DevicePreferencesState, DiagnosticBundle, EditDraftCreatePreparation, ModelConfigOutcome, PlaybookListStatus, PlaybookOutcome, PlaybookRunRecord, ProjectionReadValue } from '../appservice/contracts.js'
import { admitDeviceAggregateRead, admitProjectionRead } from '../appservice/projection-read-admission.js'
import type { ProjectionReadOperation, ProjectionReadScope } from '../appservice/projection-read-admission.js'
import { admitLocalSystemRead, admitLocalSystemWrite } from '../appservice/local-system-admission.js'
import { isMatterStoreFailureCode, type CommandPipelinePorts, type SageDispatchIntent } from '../appservice/command-contracts.js'
import type { ActionConfirmationsWiring } from '../appservice/action-confirmations.js'
import type { RuntimeEffectiveObservation } from '../protocol.js'
import type { OidcAdapter } from './oidc-adapter.js'
import type { TokenVault } from './token-vault.js'
import type { RegistrySnapshotPort, RuntimeInventoryProvider } from './runtime-inventory-provider.js'
import type { RuntimeInventoryReadinessPort } from './runtime-inventory-readiness.js'
import type { SessionPromptAttemptStorePort } from './session-prompt-attempt-store.js'
import { createSageAuthorityRuntime } from './authority-runtime.js'
import { createMatterLinkAdmission, type MatterLinkAdmissionPorts } from './matter-link-admission.js'
import { sessionCoreIdentityFacts } from './session-core-identity.js'
import { assembleSessionCoreAuthorizationRequest } from './authorization-assembly.js'
import { ACTION_AUTHORITY_TABLE } from './action-authority-table.js'
import type { SessionSendState } from './session-prompt-dispatch.js'
import type { SessionSendReconcile } from './session-send-reconcile.js'
import {
  type RuntimeInventoryObservation,
} from './session-prompt-compatibility.js'
import type { CompatibilityMatrixPublicationLoad, RequirementBundleLoad } from './publication-bundle.js'
import { loadOrganizationPolicy } from './organization-policy.js'
import type { StrictRehydratePort } from './matter-rehydrate-port.js'
import type { CallerBinding } from '../appservice/contracts.js'
import type {
  AcceptanceDecideOutcome,
  AcceptanceDecisionRequest,
  AcceptanceStatus,
  ActiveMatterContextStatus,
  ActiveMatterSelectionOutcome,
  ActiveMatterSelectionRequest,
  AutomationStatus,
  AutomationWriteOutcome,
  AutomationWriteRequest,
  CollaborationWriteRequest,
  ExpertDirectoryWriteRequest,
  KnowledgeBaseCreateRequest,
  KnowledgeBaseDetail,
  MemoryWriteRequest,
  NotificationStatus,
  BillingWriteRequest, GraphWriteRequest, InboxChannelWriteRequest, InboxMessageWriteRequest, OnboardingGateStatus, ReviewStatus, ReviewWriteRequest,
  NotificationWriteOutcome,
  NotificationWriteRequest,
} from '../appservice/contracts.js'
import type { ActiveMatterContext } from './active-matter-context.js'
import type { FramePolicyState } from './frame-policy.js'
import { projectionReadScope } from './projection-read-scope.js'
import type { KnowledgeBaseCreate } from './knowledge-store.js'
import type { CustomExpertRecord, ExpertDirectoryWriteOutcome, ExpertTeamRecord } from './expert-directory-store.js'
import type { MemoryItemRecord, MemorySettingsRecord, MemoryWriteOutcome } from './memory-store.js'
import type { ReviewFindingRecord, ReviewReportRecord, ReviewWriteOutcome } from './review-store.js'
import type { GraphWriteOutcome, KnowledgeGraphProjection } from './graph-store.js'
import type { InboxChannelRecord, InboxChannelWriteOutcome } from './inbox-channel-store.js'
import type { InboxMessageRead, InboxMessageWriteOutcome } from './inbox-message-store.js'
import type { BillingRead, BillingWriteOutcome } from './billing-store.js'
import { createAcceptanceDecideRunner, createArtifactDiffRunner, createArtifactVersionsRunner, createAutomationWriteRunner, createDiagnosticsExportRunner, createKnowledgeReadRunner, createNotificationWriteRunner } from './local-system-runners.js'
import { hasExactKeys, isCanonicalIsoTimestamp } from './dto-validation.js'
import { collaborationRejectionBody, isBillingWriteOutcome, isCollaborationRejection, isCollaborationWriteOutcome, isExpertDirectorySliceRead, isExpertDirectoryWriteOutcome, isInboxChannelWriteOutcome, isInboxMessageWriteOutcome, isExtensionsStoredRead, isKnowledgeBaseSavedReceipt, isKnowledgeGraphReadValue, isGraphWriteOutcome, isLocalSystemBootstrapState, isMemoryReadValue, isMemoryWriteOutcome, isReviewReadValue, isReviewWriteOutcome, isSettingsSavedReceipt } from './app-service-verdicts.js'
import type { CollaborationWriteOutcome } from './app-service-verdicts.js'
export type { CollaborationWriteOutcome } from './app-service-verdicts.js'
import { createAuthorizationCommandPorts, createSessionCoreProtectedEffectPorts, fixtureProjectionReadScope, isPreparedEditDraftResponse, matchesProjectionReadScope, normalizeIdentityFailureCode } from './app-service-effects.js'

/** WT-02D.1 fixture switch: read once from env. The fixture projection only fills the read-only
 * matter slot for local verification and can never satisfy production authority. */
export function resolveFixtureProjection(env: NodeJS.ProcessEnv): (() => SageMatterViewState) | undefined {
  if (env.SAGE_FIXTURE_PROJECTION !== '1') return undefined
  const stage = env.SAGE_FIXTURE_STAGE === undefined
    ? 'clarification'
    : parseSageFixtureStage(env.SAGE_FIXTURE_STAGE)
  return stage === undefined ? undefined : () => createSageFixtureViewState(stage)
}

/** QDR.P07: what the collaboration store port hands back.
 *
 *  `receipt` is the store's own read-back (id + resulting status + stamp) — the admitted value
 *  the kernel validates. `rejected` is a determinate domain refusal (e.g. `invalid-transition`);
 *  it travels as a written value too, so the kernel's freshness re-check still runs and the route
 *  can answer with the domain code instead of collapsing every failure into store-unavailable. */
export interface SageAppServiceOptions {
  readonly viewState: SageViewState
  readonly vault: TokenVault
  readonly adapter: OidcAdapter
  /** AUTH-02A: request-local caller and main-owned active context. Neither may be reconstructed
   * from renderer fields, draft recency, Host state, or an earlier request. */
  readonly callerBinding?: CallerBinding | null
  readonly activeMatterContext?: ActiveMatterContext
  readonly framePolicySnapshot?: () => FramePolicyState
  /** CTX-01B: the only path that may replace the active matter tuple. */
  readonly selectActiveMatter?: (request: ActiveMatterSelectionRequest) => Promise<ActiveMatterSelectionOutcome>
  /** READ-01A: authentication is not read authority. This independent provider must bind one
   * current session + matter + operation to an actor scope before any store or Host read. */
  readonly authorizeProjectionRead?: (request: {
    readonly sessionRef: string
    readonly matterId: string
    readonly operation: ProjectionReadOperation
  }) =>
    | { readonly state: 'allowed'; readonly actorScopeRef: string; readonly decisionRef: string }
    | { readonly state: 'denied' }
    | undefined
    | Promise<
      | { readonly state: 'allowed'; readonly actorScopeRef: string; readonly decisionRef: string }
      | { readonly state: 'denied' }
      | undefined
    >
  readonly fixtureProjection?: () => SageMatterViewState
  /** A3: the main-owned identity freshness gate. Absent keeps the pre-A3 behavior exactly. */
  readonly identityFreshness?: () => Promise<{ readonly state: 'fresh' } | { readonly state: 'signed-out', readonly code: string | null }>
  /** A3: the sticky non-secret failure notice exposed by the local bootstrap projection. */
  readonly identityFailure?: () => 'identity-refresh-unavailable' | 'identity-refresh-rejected' | null
  /** WT-02C.2E.2: main-owned runtime inventory provider; the seam exists ahead of its
   * C2E.2 resolver consumer and carries no behavior change for current routes. */
  readonly runtimeInventory?: Pick<RuntimeInventoryProvider, 'read'>
  /** WT-02D.2A authorization wiring; absent keeps every command port fail closed. */
  readonly authority?: {
    readonly policyPath: string
    readonly readFileBytes: (absolutePath: string) => Buffer
    readonly now: () => string
  }
  /** T05-mid (ADR-0282): the startup-loaded, kernel-sealed C2.2T requirement bundle. Absent
   *  keeps the target step absent exactly as before; a failed load keeps it present but
   *  unavailable-first. Wired on its own switch so the two steps stay independently observable. */
  readonly requirementBundle?: RequirementBundleLoad
  /** T05-mid step 6 (ADR-0284): the shipped matrix/revocation publication plus the main-owned
   *  observation and store-validated revision surfaces. All must exist for the real
   *  compatibility step; otherwise it stays absent (fail closed, same as before). */
  readonly compatibilityPublication?: CompatibilityMatrixPublicationLoad
  readonly runtimeInventoryObservation?: () => RuntimeInventoryObservation | undefined
  /** WT-02D: the main-owned readiness of the single inventory read. Consumers read a
   *  synchronous snapshot, so a scan still running is answerable by name instead of looking
   *  like "no observation". Absent keeps the compatibility step absent (fail closed). */
  readonly runtimeInventoryReadiness?: RuntimeInventoryReadinessPort
  readonly revisionDigest?: (matterId: string, revisionId: string) => string | undefined
  /** T05-mid step 7 (ADR-0286): the main-owned registry provider — the same published snapshot
   *  instance the runtime inventory observed. Absent keeps the registry step absent (fail closed). */
  readonly capabilityRegistry?: RegistrySnapshotPort
  /** T05-mid step 9 (ADR-0288): the persist step's store handle over the matter event store.
   *  Absent keeps the persistence step absent (fail closed). */
  readonly sessionPromptAttempts?: SessionPromptAttemptStorePort
  /** ADR-0296: the persist step's closure baseline read (the session fold's turn-end edge,
   *  observed before the attempt is recorded). Absent keeps the persistence step absent. */
  readonly readObservedTurnEndEdge?: (matterRef: string) => Promise<string | null | undefined>
  /** The channel's current idle/queue facts, read again before an attempt and before dispatch. */
  readonly readSendState?: (matterRef: string) => Promise<SessionSendState | undefined>
  /** ADR-0293 (alternative C): the send-path reconcile fallback for a stuck active attempt.
   *  Absent keeps the send path without the self-heal (the observer runner still owns closure). */
  readonly sessionSendReconcile?: SessionSendReconcile
  /** ADR-0297: the read-only attempt-status entry (main-owned matter + fold reads); absent keeps
   *  the route's honest unavailable. */
  readonly sessionAttemptStatus?: () => Promise<SessionAttemptStatus>
  /** ADR-0298: the live session stream (SSE) builder; absent keeps the route honest. */
  readonly sessionStream?: () => Promise<Response>
  /** Ticket 030: main-owned read of the live runtime roster (the same observation the inventory
   *  provider uses); absent keeps the capability surface at 未核验 rather than inventing rows. */
  readonly runtimeEffective?: () => RuntimeEffectiveObservation | undefined
  /** Step-3 wiring over the Sage-owned matter store; absent keeps step 3 fail closed (steps 4-10
   *  stay fail closed either way — this port only replaces "no provider" with a real read). */
  readonly matterRehydrate?: StrictRehydratePort
  /** Ticket 017: main-owned classified read of the base settings document (via the read-only
   *  bridge). Absent keeps the model view unread instead of showing an empty configuration. */
  readonly modelConfig?: () => ModelConfigStatus | Promise<ModelConfigStatus>
  /** Ticket 010: main-owned adoption (pick + create over the bridge); absent reports it unwired. */
  readonly adoptWorkspace?: () => Promise<WorkspaceAdoptOutcome>
  /** Ticket 012: main-owned folded workspace list; absent reports it unread. */
  readonly workspaceList?: () => Promise<WorkspaceListStatus>
  /** Ticket 012 (write half): main-owned workspace mutations; absent refuses with its own code. */
  readonly mutateWorkspace?: (request: WorkspaceMutationRequest) => Promise<WorkspaceMutationOutcome>
  /** Ticket 013: main-owned file candidates / references / use; absent refuses with its own code. */
  readonly listFileCandidates?: (request: { readonly workspaceRoot: string, readonly path: string }) => Promise<FileCandidateStatus>
  readonly createFileReference?: (request: { readonly workspaceRoot: string, readonly path: string }) => Promise<FileReferenceOutcome>
  readonly useFileReference?: (request: { readonly referenceId: string }) => Promise<FileReferenceUse>
  readonly fileReferences?: () => readonly FileReferenceRecord[]
  /** ADR-0403: main-owned artifact scope for the opaque resolver. The artifact id is only a clue;
   *  the record's own matter and workspace must match the fresh scope, exactly like
   *  file-reference and edit-draft. Before this, `artifacts.open` could never pass candidate-match
   *  (S13/A05 could not even reach their failure state) and preview was dead for every card. */
  readonly artifactScope?: (artifactId: string) => { readonly matterRef: string, readonly workspaceRoot: string } | undefined
  /** ADR-0422: main-owned scope of the currently failed artifact preview (`lastFailed`).
   *  `/.sage/artifacts/retry` takes `{}` and re-opens `lastFailed` at its exact failed version;
   *  this resolver binds that private selection to `scope.matterRef` and `scope.trustedWorkspaceRoot`
   *  without delegating to `artifactScope(artifactId)` (whose card version may have advanced). */
  readonly currentArtifactScope?: () => { readonly artifactId: string, readonly matterRef: string, readonly workspaceRoot: string } | undefined
  /** Ticket 026: main-owned read of the four rear read-only families; absent shows the
   *  unavailable-first fallback rather than empty rows. */
  readonly readout?: ReadoutProvider
  /** Ticket 002: the device's drafts (locked/unlocked included) and the confirm path's two halves. */
  readonly draftList?: () => DraftStatus
  readonly draftCreate?: (request: { readonly rawInput: string }) => DraftStatus | undefined
  readonly draftUpdate?: SageAppServiceOptionsDraftUpdate
  readonly draftPrepareConversion?: (request: { readonly draftId: string }) =>
    { readonly state: 'locked' | 'missing' | 'incomplete' | 'already-converted' | 'attempt-pending' | 'attempt-dispatching' | 'attempt-unknown' }
    | { readonly state: 'unreadable', readonly code: string }
    | { readonly state: 'ready', readonly request: DraftConversionRequest }
  readonly draftCommitConversion?: (request: { readonly draftId: string, readonly matterRef: string }) => void
  readonly draftSettleAttempt?: (request: { readonly draftId: string, readonly correlation: string, readonly matterRef: string }) => boolean
  /** Ticket 005: the session channel read + send halves. */
  readonly sessionChannel?: () => Promise<SessionChannelStatus>
  readonly sessionSend?: (request: { readonly matterRef: string, readonly workspaceRoot: string, readonly text: string, readonly mode?: 'queue' | 'steer' }) => Promise<SessionSendOutcome>
  /** Ticket 046: the eleven leaf rows. */
  readonly settingsLeaves?: () => readonly SettingsLeaf[]
  /** Ticket 020: the device preferences read + save halves. */
  readonly preferences?: () => PreferencesStatus
  readonly preferencesSave?: (request: Partial<PreferencesStatus['requested']>) => PreferencesStatus | undefined
  /** ADR-0441 / B6: Playbook read halves and the two write ports (save / run). */
  readonly playbooks?: () => PlaybookListStatus
  readonly playbookRuns?: () => readonly PlaybookRunRecord[]
  readonly playbookSave?: (request: unknown) => PlaybookOutcome
  readonly playbookRun?: (request: unknown) => PlaybookOutcome
  /** Wave voice: the local settings store halves behind `/.sage/settings`. */
  readonly settings?: () => SettingsStatus
  readonly settingsSave?: (request: SettingsWriteRequest) => SettingsStatus | undefined
  /** T12: the local knowledge-base create port; absent keeps the named store denial. */
  readonly knowledgeCreate?: (request: KnowledgeBaseCreateRequest) => KnowledgeBaseCreate | undefined
  /** R8: the knowledge detail port (one named base + its entries); absent keeps the same denial. */
  readonly knowledgeRead?: (request: { readonly baseId: string }) => KnowledgeBaseDetail | undefined
  /** R5: the acceptance read half (the state slot) and the one decision write. */
  readonly acceptance?: () => AcceptanceStatus
  readonly acceptanceDecide?: (request: AcceptanceDecisionRequest) => AcceptanceDecideOutcome
  /** R10: the notification read half (the state slot) and the one write port. */
  readonly notifications?: () => NotificationStatus
  readonly notificationWrite?: (request: NotificationWriteRequest) => NotificationWriteOutcome
  /** R11: the automation read half (the state slot) and the one write port. */
  readonly automation?: () => AutomationStatus
  readonly automationWrite?: (request: AutomationWriteRequest) => AutomationWriteOutcome
  /** R12: the exportable diagnostics bundle (versions, platform, check tri-states only). */
  readonly diagnosticsExport?: () => DiagnosticBundle | undefined
  /** R13: artifact version history and the two-version diff over the one observed version. */
  readonly artifactVersions?: (request: { readonly artifactId: string }) => ArtifactVersionList | undefined
  readonly artifactDiff?: (request: { readonly artifactId: string, readonly fromVersion: string, readonly toVersion: string }) => ArtifactDiff | undefined
  /** QDR.P07: the collaboration write port (project / issue create + status move). Absent keeps the
   *  named store denial. A domain refusal is returned as `{state:'rejected'}` so the route can
   *  answer with its own code — never collapsed into the store-unavailable path. */
  readonly collaborationWrite?: (request: CollaborationWriteRequest) => CollaborationWriteOutcome | undefined
  /** P04: the local extensions store read behind `/.sage/extensions`. */
  readonly extensions?: () => ExtensionsStoreStatus
  /** Figma expert directory: custom experts + user teams under the data root. Absent keeps the
   *  named store denial. Same local-system family as the collaboration write — device-local
   *  catalogue data that binds no matter, session or external system. */
  readonly expertDirectoryRead?: () => {
    readonly experts: readonly CustomExpertRecord[]
    readonly teams: readonly ExpertTeamRecord[]
    readonly capturedAt: string
  } | undefined
  readonly expertDirectoryWrite?: (request: ExpertDirectoryWriteRequest) => ExpertDirectoryWriteOutcome | undefined
  /** Figma memory domain (S070): personal memory items + auto-memory settings under the data
   *  root. Same local-system family — device-local personal data that binds no matter,
   *  session or external system. */
  readonly memoryStoreRead?: () => {
    readonly items: readonly MemoryItemRecord[]
    readonly settings: MemorySettingsRecord
    readonly capturedAt: string
  } | undefined
  readonly memoryStoreWrite?: (request: MemoryWriteRequest) => MemoryWriteOutcome | undefined
  /** Figma review domain (S023): review reports + findings under matters/. Same
   *  local-system family — device-local review ledger bound to a matter reference,
   *  never a runtime grant. */
  readonly reviewStoreRead?: () => {
    readonly reports: readonly ReviewReportRecord[]
    readonly findings: readonly ReviewFindingRecord[]
    readonly capturedAt: string
  } | undefined
  readonly reviewStoreWrite?: (request: ReviewWriteRequest) => ReviewWriteOutcome | undefined
  /** Figma knowledge-graph domain (S042, DB-9): business entity/edge stores plus the
   *  merged read projection (expert nodes + computed collaboration edges). Same
   *  local-system family — device-local graph, never a runtime grant. */
  readonly knowledgeGraphRead?: () => KnowledgeGraphProjection | { readonly state: 'unavailable' }
  readonly knowledgeGraphWrite?: (request: GraphWriteRequest) => GraphWriteOutcome | undefined
  /** Figma inbox-channel domain (S051/S052): device-local channel configuration. Same
   *  local-system family — the store needs the data root, which only main holds. */
  readonly inboxChannelsStoreRead?: () => { readonly channels: readonly InboxChannelRecord[], readonly capturedAt: string } | undefined
  readonly inboxChannelsStoreWrite?: (request: InboxChannelWriteRequest) => InboxChannelWriteOutcome | undefined
  /** Figma inbox-message domain (S047–S053): the inbound message ledger. Same
   *  local-system family — deps (knownChannel/knownMatter) are bound by main where the
   *  sibling stores live. */
  readonly inboxMessagesStoreRead?: () => InboxMessageRead | undefined
  readonly inboxMessagesStoreWrite?: (request: InboxMessageWriteRequest) => InboxMessageWriteOutcome | undefined
  /** Figma billing domain (S064/S066): device-local estimate records + price book.
   *  Same local-system family — aggregation reads the domain ledgers under the
   *  data root, which only main holds. */
  readonly billingStoreRead?: () => BillingRead | undefined
  readonly billingStoreWrite?: (request: BillingWriteRequest) => BillingWriteOutcome | undefined
  /** Figma review domain (S023): the state-poll read riding `/.sage/state` — reports +
   *  findings in one snapshot; writes stay on the `/.sage/reviews` route. */
  readonly reviews?: () => ReviewStatus
  /** S002: the first-run guide gate fact riding `/.sage/state` (completed flag only). */
  readonly onboarding?: () => OnboardingGateStatus
  /** ADR-0334: the instance credential port (`describe` / `set` / `unset`); values are write-only. */
  readonly credentials?: (request: { readonly action: 'describe' | 'set' | 'unset', readonly name: string, readonly value?: string }) => Promise<CredentialOutcome>
  /** ADR-0339: the saved-model-routes port (list / save-route / remove-route / test-connection). */
  readonly modelRoutes?: (request: {
    readonly action: 'list' | 'save-route' | 'remove-route' | 'test-connection' | 'catalog' | 'set-default' | 'providers' | 'save-provider-models'
    readonly route?: string
    readonly profile?: unknown
    readonly expectedRevision?: number
    readonly provider?: string
    readonly model?: string
    readonly reasoningEffort?: string
    readonly modelIds?: readonly string[]
  }) => Promise<ModelConfigOutcome>
  /** Ticket 006: stop/resume and the pending-item edits. */
  readonly sessionStop?: (request: { readonly matterRef: string }) => Promise<SessionControlOutcome>
  readonly sessionResume?: (request: { readonly matterRef: string, readonly workspaceRoot: string }) => Promise<SessionControlOutcome>
  readonly pendingUpdate?: (request: { readonly action: 'edit', readonly itemId: string, readonly text: string } | { readonly action: 'remove', readonly itemId: string }, matterRef: string) => { readonly ok: boolean, readonly code?: string }
  readonly queueItemUpdate?: (request: { readonly action: 'edit', readonly itemId: string, readonly text: string } | { readonly action: 'remove', readonly itemId: string }, matterRef: string) => QueueItemOutcome | Promise<QueueItemOutcome>
  readonly sessionHistory?: () => SessionHistoryStatus
  readonly sessionHistoryList?: (request: { readonly beforeSeq?: number }) => Promise<SessionRunListOutcome>
  readonly sessionHistoryDetail?: (request: { readonly runSeq: number }) => Promise<SessionRunDetailOutcome>
  /** Ticket 034: the clarification loop — the live pending cards plus the one answer write. */
  readonly sessionClarifications?: () => Promise<ClarificationStatus>
  readonly sessionClarificationAnswer?: (request: { readonly matterRef: string, readonly requestId: string, readonly answers: readonly unknown[] }) => Promise<ClarificationAnswerOutcome>
  /** Ticket 038: the input-area selectors — read-only lists plus select/clear of carried refs. */
  readonly inputSelections?: () => Promise<InputSelectionsStatus>
  readonly inputSelectionsSelect?: (request: { readonly action: 'select', readonly kind: 'skill' | 'plugin', readonly ref: string }, admittedMatterRef?: string) => InputSelectionOutcome
  readonly inputSelectionsClear?: (request: { readonly action: 'clear', readonly kind: 'skill' | 'plugin', readonly ref?: string }, admittedMatterRef?: string) => InputSelectionOutcome
  /** Ticket 039: the plan/goal mode projection plus the one named switch (no default write). */
  readonly sessionPlanMode?: () => Promise<SessionPlanModeStatus>
  readonly sessionPlanModeSwitch?: (request: { readonly active: boolean }, admittedMatterRef?: string) => Promise<PlanModeSwitchReceipt>
  /** Ticket 040: the read-only site starting-template catalog (no write face exists at all). */
  readonly siteTemplates?: () => Promise<SiteTemplatesStatus>
  /** Ticket 041: the approval waits — the live read plus the answer/withdraw writes. */
  readonly sessionApprovals?: () => Promise<ApprovalStatus>
  /** Ticket 042: the model-queue verdict (a pure read; retries never re-submitted here). */
  readonly modelQueue?: () => Promise<ModelQueueStatus>
  /** Ticket 043: the read-only terminal (sessions + bounded scrollback; no write face exists). */
  readonly terminal?: () => Promise<TerminalStatus>
  readonly terminalRead?: (request: { readonly terminalId: string, readonly offset?: number, readonly lines?: number }) => Promise<TerminalReadOutcome>
  /** Ticket 048: the feedback receipts + the two named actions (submit / verify — never resubmit). */
  readonly feedback?: () => FeedbackStatus
  readonly feedbackSubmit?: (request: { readonly action: 'submit', readonly text: string, readonly code?: string, readonly stage?: string, readonly correlation?: string }) => Promise<FeedbackReceiptView>
  readonly feedbackVerify?: (request: { readonly action: 'verify', readonly requestId: string }) => Promise<FeedbackReceiptView>
  readonly sessionApprovalAnswer?: (request: { readonly matterRef: string, readonly requestId: string, readonly outcome: 'allowed-once' | 'rejected' }) => Promise<ApprovalAnswerOutcome>
  readonly sessionApprovalWithdraw?: (request: { readonly matterRef: string, readonly requestId: string }) => Promise<ApprovalWithdrawOutcome>
  /** Ticket 036: sent-message edit versions — save / resend through the session entry / verify. */
  readonly sessionEdits?: () => SessionEditsStatus
  readonly sessionEditsSave?: (request: { readonly action: 'save', readonly messageRef: string, readonly text: string }, admittedMatterRef?: string) => SessionEditSaveOutcome
  readonly sessionEditsResend?: (request: { readonly action: 'resend', readonly editId: string, readonly workspaceRoot?: string }, admittedMatterRef?: string) => Promise<SessionEditResendOutcome>
  readonly sessionEditsVerify?: (request: { readonly action: 'verify', readonly editId: string }, admittedMatterRef?: string) => Promise<SessionEditVerifyOutcome>
  /** Ticket 035: message anchors — the rail read plus one run's locate (pure page reads). */
  readonly sessionAnchors?: () => SessionAnchorsStatus
  readonly sessionAnchorsRead?: (request: { readonly action: 'read' }) => Promise<SessionAnchorListOutcome>
  readonly sessionAnchorLocate?: (request: { readonly action: 'locate', readonly runSeq: number }) => Promise<SessionAnchorLocateOutcome>
  /** Ticket 003: attempt bookkeeping and the reconcile half. */
  readonly draftBeginAttempt?: (request: { readonly draftId: string, readonly correlation: string, readonly prepared?: DraftConversionRequest }) => boolean
  readonly draftMarkDispatched?: (request: { readonly draftId: string, readonly correlation: string }) => boolean
  readonly draftNoteAttempt?: (request: { readonly draftId: string, readonly correlation: string, readonly state: 'unknown' | 'failed' }) => void
  readonly draftNoteMatchingAttempt?: (request: { readonly draftId: string, readonly correlation: string, readonly state: 'failed' }) => boolean
  readonly draftCancelAttempt?: (request: { readonly draftId: string }) => DraftStatus | undefined
  readonly reconcileDraftCreation?: (request: { readonly draftId: string, readonly correlation: string }) =>
    | { readonly state: 'settled', readonly matterRef: string }
    | { readonly state: 'unknown', readonly code: string }
    | { readonly state: 'failed', readonly code: string }
  /** T04: the creation branch's custodian (the Sage-owned authoritative store). Absent keeps the
   *  pipeline's honest "custodian not wired" denial. */
  readonly createMatter?: NonNullable<CommandPipelinePorts['createMatter']>
  /** Ticket 011: the Sage-owned link state and its three named operations; the gate runs per dispatch. */
  readonly matterLinks?: () => MatterLinkState
  /** A link may be established before active selection; the main-owned ports bind that matter explicitly. */
  readonly matterLinkAdmission?: Omit<MatterLinkAdmissionPorts, 'readCaller' | 'readIdentitySession' | 'readFrame' | 'authorizeAction'>
  readonly verifyEnvironment?: (request: { readonly intent: SageDispatchIntent }) => { readonly ok: true } | { readonly ok: false, readonly code: 'environment-unavailable' } | Promise<{ readonly ok: true } | { readonly ok: false, readonly code: 'environment-unavailable' }>
  /** Ticket 025: the confirmation store + its facts home (the matter's chosen environment). */
  readonly actionConfirmations?: ActionConfirmationsWiring
  /** Ticket 027: matter edit drafts — the view and the five acts; absent keeps the family at
   *  its honest 'edit-draft-unavailable' refusal instead of pretending an empty shelf. */
  readonly editDrafts?: (caller?: DraftCallerScope) => EditDraftStatus
  readonly editDraftPrepareCreate?: (request: { readonly referenceId: string, readonly matterRef: string }) => Promise<EditDraftCreatePreparation>
  readonly editDraftUpdate?: (request: { readonly draftId: string, readonly proposedText: string }) => EditDraftUpdateOutcome
  readonly editDraftDiff?: (request: { readonly draftId: string }) => Promise<EditDraftDiffOutcome>
  readonly editDraftPrepareWriteback?: (request: { readonly draftId: string, readonly matterRef?: string }) => Promise<EditDraftPrepareWritebackOutcome>
  readonly editDraftWriteback?: (request: { readonly draftId: string, readonly confirmationId?: string, readonly matterRef?: string }) => Promise<EditDraftWritebackOutcome>
  readonly editDraftScope?: (draftId: string) => { readonly matterRef: string, readonly workspaceRoot: string } | undefined
  readonly sideChatScope?: (sideChatId: string) => { readonly matterRef: string } | undefined
  readonly actionItems?: () => ActionItemsStatus
  readonly actionItemCreate?: (request: { readonly matterRef: string, readonly title: string, readonly note?: string }) => ActionItemOutcome
  readonly actionItemUpdate?: (request: { readonly actionId: string, readonly title?: string, readonly note?: string }) => ActionItemOutcome
  readonly actionItemStart?: (request: { readonly actionId: string }) => ActionItemOutcome
  readonly actionItemComplete?: (request: { readonly actionId: string }) => ActionItemOutcome
  readonly correctionCreate?: (request: { readonly matterRef: string, readonly originalText: string, readonly originalAt?: string, readonly text: string }) => Promise<CorrectionOutcome>
  readonly projects?: () => ProjectsStatus
  readonly projectCreate?: (request: { readonly name: string }) => ProjectOutcome
  readonly projectAssign?: (request: { readonly matterRef: string, readonly projectRef: string }) => ProjectOutcome
  readonly projectUnassign?: (request: { readonly matterRef: string }) => ProjectOutcome
  readonly matterAdmin?: () => MatterAdminStatus
  readonly matterAdminArchive?: (request: { readonly matterRef: string, readonly ground: 'completed' | 'stopped' }) => MatterAdminOutcome
  readonly matterAdminRestore?: (request: { readonly matterRef: string }) => MatterAdminOutcome
  readonly matterAdminBatch?: (request: { readonly operation: 'archive' | 'restore', readonly targets: readonly string[], readonly ground?: 'completed' | 'stopped' }) => MatterBatchResult
  readonly matterAdminRename?: (request: { readonly matterRef: string, readonly title: string }) => MatterRenameResult
  readonly matterGroups?: () => MatterGroupsStatus
  readonly matterGroupsCreate?: (request: { readonly name: string, readonly targets?: readonly string[] }) => MatterGroupsOutcome
  readonly matterGroupsRename?: (request: { readonly groupId: string, readonly name: string }) => MatterGroupsOutcome
  readonly matterGroupsRemove?: (request: { readonly groupId: string }) => MatterGroupsOutcome
  readonly matterGroupsAssign?: (request: { readonly groupId: string, readonly operation: 'add' | 'remove', readonly targets: readonly string[] }) => MatterGroupsOutcome
  readonly runMonitor?: () => Promise<RunMonitorView>
  readonly runLogRead?: (request: { readonly workspaceRoot: string, readonly path: string, readonly fromLine?: number, readonly expectVersion?: string, readonly expectBytes?: number }) => Promise<RunLogOutcome>
  readonly artifactWindowOpen?: () => Promise<ArtifactWindowOutcome>
  readonly artifactWindowClose?: () => ArtifactWindowOutcome
  readonly plans?: () => PlansStatus
  readonly planCreate?: (request: { readonly matterRef: string, readonly title: string, readonly steps: readonly string[] }) => PlanOutcome
  readonly planAccept?: (request: { readonly planId: string }) => PlanOutcome
  readonly planPrepareStep?: (request: { readonly planId: string, readonly stepNo: number }) => PlanStepOutcome
  readonly planExecuteStep?: (request: { readonly planId: string, readonly stepNo: number, readonly confirmationId?: string }) => Promise<PlanStepExecuteOutcome>
  readonly attachments?: () => AttachmentStatus
  readonly attachmentsPick?: () => Promise<AttachmentPickOutcome>
  readonly attachmentsUpload?: (request: { readonly itemId: string, readonly matterRef: string }) => Promise<AttachmentUploadOutcome>
  readonly attachmentsCancel?: (request: { readonly itemId: string }) => Promise<AttachmentControlOutcome>
  readonly artifacts?: () => ArtifactStatus
  readonly artifactsObserve?: (request: { readonly matterRef: string, readonly workspaceRoot: string }) => Promise<ArtifactObserveOutcome>
  readonly artifactOpen?: (request: { readonly artifactId: string }) => Promise<ArtifactOpenOutcome>
  readonly artifactClose?: () => Promise<ArtifactCloseOutcome>
  readonly artifactRetry?: () => Promise<ArtifactOpenOutcome>
  readonly artifactFullscreen?: (request: { readonly on: boolean }) => ArtifactFullscreenOutcome
  readonly externalLinkOpen?: (raw: string) => Promise<ExternalLinkOutcome>
  readonly search?: (request: { readonly query: string }) => Promise<SearchOutcome>
  readonly matterList?: () => MatterListState
  readonly sideChats?: () => SideChatsStatus
  readonly sideChatCreate?: (request: { readonly matterRef: string }) => Promise<SideChatCreateOutcome>
  readonly sideChatSend?: (request: { readonly sideChatId: string, readonly text: string }) => Promise<SideChatSendOutcome>
  readonly sideChatRead?: (request: { readonly sideChatId: string }) => Promise<SideChatReadOutcome>
  readonly sideChatReturn?: (request: { readonly sideChatId: string, readonly text: string }) => Promise<SideChatReturnOutcome>
  /** Ticket 033: typed tool results; no production source exists yet, so index leaves it unwired. */
  readonly toolResults?: () => ToolResultsStatus
}

type SageAppServiceOptionsDraftUpdate = (request: {
  readonly draftId: string
  readonly fields?: { readonly goal?: string, readonly deliverable?: string, readonly responsibility?: string, readonly projectRef?: string }
  readonly clarification?: string
  readonly selectedEntryIds?: readonly string[]
}) => DraftStatus | undefined


/** READ-01A: one production runner owns the entire projection-read admission sequence. The only
 * bypass is the explicit state fixture used by the local window probe; it is visibly fixture-only
 * and cannot authorize any other route. */
function createProjectionReadRunner(options: SageAppServiceOptions): ProjectionReadRouteRunner {
  return async (intent, read) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    if (options.fixtureProjection !== undefined && intent.operation === 'state.read') {
      const scope = fixtureProjectionReadScope(options)
      try {
        const value = await projectionReadScope.run(scope, () => read(scope))
        return value instanceof Response
          ? { state: 'read', correlation, value }
          : { state: 'unavailable', code: 'projection-read-unavailable', stage: 'read', retryable: true, correlation }
      } catch {
        return { state: 'unavailable', code: 'projection-read-unavailable', stage: 'read', retryable: true, correlation }
      }
    }

    if (options.identityFreshness !== undefined) {
      let fresh: { readonly state: 'fresh' } | { readonly state: 'signed-out', readonly code: string | null }
      try {
        fresh = await options.identityFreshness()
      } catch {
        fresh = { state: 'signed-out', code: 'identity-refresh-unavailable' }
      }
      if (fresh.state !== 'fresh') {
        return {
          state: 'unavailable' as const,
          code: normalizeIdentityFailureCode(fresh.code),
          stage: 'identity' as const,
          retryable: false as const,
          correlation,
        }
      }
    }

    // F-021 (2026-11-11 desktop audit, user decision A, ADR-0456): search.query joins state.read
    // on the session-scoped device read while no matter is active. The query spans every local
    // matter draft and the base session corpus — neither fact is matter-bound, so the matter
    // chain could only ever refuse it. With a matter active the full chain still applies.
    if ((intent.operation === 'state.read' || intent.operation === 'search.query')
      && options.activeMatterContext?.snapshot() === null) {
      const binding = options.callerBinding
      return admitDeviceAggregateRead<Response>({
        operation: intent.operation,
        correlation,
        ports: {
          verifyCaller: async () => binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } },
          verifyIdentitySession: async () => {
            const session = options.vault.identitySession()
            return session === null
              ? { state: 'unavailable' as const }
              : { state: 'allowed' as const, value: { sessionRef: session.sessionRef } }
          },
          verifyFrame: async () => {
            const frame = options.framePolicySnapshot?.()
            return frame === undefined || !frame.ready || frame.contaminated
              ? { state: 'unavailable' as const }
              : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
          },
          read: async () => {
            const value = await read(null)
            return value instanceof Response
              ? { state: 'allowed' as const, value }
              : { state: 'unavailable' as const }
          },
          validatesReadValue: (value: unknown): value is Response => value instanceof Response,
        },
      })
    }

    let readScope: ProjectionReadScope | undefined
    const result = await admitProjectionRead<ProjectionReadCandidate, ProjectionReadValue>({
      intent,
      correlation,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        resolveInitialContext: async ({ caller }) => {
          const binding = options.callerBinding
          if (binding === undefined || binding === null || caller.bindingRef !== binding.correlation) {
            return { state: 'denied' as const }
          }
          const snapshot = options.activeMatterContext?.snapshot()
          const identitySession = options.vault.identitySession()
          if (snapshot === undefined || snapshot === null || snapshot.sessionRef === null || identitySession === null) {
            return { state: 'unavailable' as const }
          }
          if (identitySession.sessionRef !== snapshot.sessionRef) return { state: 'stale' as const }
          return {
            state: 'allowed' as const,
            value: {
              scope: 'request' as const,
              callerBindingRef: binding.correlation,
              sessionRef: snapshot.sessionRef,
              matterRef: snapshot.matterId,
              contextGeneration: snapshot.contextGeneration,
              frameGeneration: snapshot.frameGeneration,
            },
          }
        },
        authorizeRead: async ({ operation, initialContext }) => {
          const decision = await options.authorizeProjectionRead?.({
            sessionRef: initialContext.sessionRef,
            matterId: initialContext.matterRef,
            operation,
          })
          if (decision === undefined) return { state: 'unavailable' as const }
          if (decision.state === 'denied') return { state: 'denied' as const }
          return {
            state: 'allowed' as const,
            value: { decisionRef: decision.decisionRef, actorScopeRef: decision.actorScopeRef },
          }
        },
        resolveFreshScope: async ({ initialContext, readPolicy }) => {
          const snapshot = options.activeMatterContext?.snapshot()
          const frame = options.framePolicySnapshot?.()
          if (
            snapshot === undefined
            || snapshot === null
            || snapshot.sessionRef === null
            || frame === undefined
            || !frame.ready
            || frame.contaminated
          ) return { state: 'unavailable' as const }
          if (
            snapshot.sessionRef !== initialContext.sessionRef
            || snapshot.matterId !== initialContext.matterRef
            || snapshot.contextGeneration !== initialContext.contextGeneration
            || snapshot.frameGeneration !== initialContext.frameGeneration
            || snapshot.frameGeneration !== frame.generation
            || snapshot.actorScopeRef !== readPolicy.actorScopeRef
          ) return { state: 'stale' as const }

          const currentRevision = options.matterRehydrate?.({
            matterId: snapshot.matterId,
            revisionId: snapshot.revisionId,
          })
          if (currentRevision === undefined || ('denied' in currentRevision && isMatterStoreFailureCode(currentRevision.denied))) return { state: 'unavailable' as const }
          if ('denied' in currentRevision || !currentRevision.current) return { state: 'stale' as const }

          const links = options.matterLinks?.()
          if (links === undefined || links.state !== 'read') return { state: 'unavailable' as const }
          const defaults = links.links.filter((link) => link.matterRef === snapshot.matterId && link.isDefault)
          if (
            defaults.length !== 1
            || defaults[0]?.workspaceRef !== snapshot.workspaceRef
            || defaults[0]?.workspacePath !== snapshot.trustedWorkspaceRoot
          ) return { state: 'stale' as const }

          const readWorkspaceList = options.workspaceList
          if (readWorkspaceList === undefined) return { state: 'unavailable' as const }
          let workspaces: WorkspaceListStatus
          try {
            workspaces = await readWorkspaceList()
          } catch {
            return { state: 'unavailable' as const }
          }
          if (workspaces.state !== 'read') return { state: 'unavailable' as const }
          const matches = workspaces.entries.filter((entry) => entry.workspaceId === snapshot.workspaceRef)
          if (matches.length !== 1 || matches[0]?.path !== snapshot.trustedWorkspaceRoot) {
            return { state: 'stale' as const }
          }

          return {
            state: 'allowed' as const,
            value: {
              matterRef: snapshot.matterId,
              revisionRef: snapshot.revisionId,
              workspaceRef: snapshot.workspaceRef,
              trustedWorkspaceRoot: snapshot.trustedWorkspaceRoot,
              sessionRef: snapshot.sessionRef,
              actorScopeRef: readPolicy.actorScopeRef,
              contextGeneration: snapshot.contextGeneration,
              frameGeneration: snapshot.frameGeneration,
            },
          }
        },
        matchCandidate: async ({ candidate, scope }) => {
          if (candidate.kind === 'collection') {
            if (candidate.collection === 'search' && options.search !== undefined) {
              return { state: 'allowed' as const, value: { candidateRef: 'collection:search' } }
            }
            return candidate.collection === 'state'
              ? { state: 'allowed' as const, value: { candidateRef: 'collection:state' } }
              : { state: 'unavailable' as const }
          }
          if (candidate.kind === 'active-matter') {
            return { state: 'allowed' as const, value: { candidateRef: `matter:${scope.matterRef}` } }
          }
          if (candidate.kind === 'workspace') {
            return candidate.workspaceRoot === scope.trustedWorkspaceRoot
              ? { state: 'allowed' as const, value: { candidateRef: `workspace:${scope.workspaceRef}` } }
              : { state: 'denied' as const }
          }
          if (candidate.kind === 'matter-workspace') {
            return candidate.matterRef === scope.matterRef && candidate.workspaceRoot === scope.trustedWorkspaceRoot
              ? { state: 'allowed' as const, value: { candidateRef: `matter-workspace:${scope.matterRef}:${scope.workspaceRef}` } }
              : { state: 'denied' as const }
          }
          if (candidate.resource === 'file-reference' && candidate.id !== undefined) {
            const reference = options.fileReferences?.().find((entry) => entry.referenceId === candidate.id)
            return reference !== undefined
              && reference.matterRef === scope.matterRef
              && reference.workspaceRoot === scope.trustedWorkspaceRoot
              ? { state: 'allowed' as const, value: { candidateRef: `file-reference:${reference.referenceId}` } }
              : { state: 'unavailable' as const }
          }
          if (candidate.resource === 'edit-draft' && candidate.id !== undefined) {
            const owned = options.editDraftScope?.(candidate.id)
            return owned !== undefined
              && owned.matterRef === scope.matterRef
              && owned.workspaceRoot === scope.trustedWorkspaceRoot
              ? { state: 'allowed' as const, value: { candidateRef: `edit-draft:${candidate.id}` } }
              : { state: 'unavailable' as const }
          }
          if (candidate.resource === 'artifact' && candidate.id !== undefined) {
            const owned = options.artifactScope?.(candidate.id)
            return owned !== undefined
              && owned.matterRef === scope.matterRef
              && owned.workspaceRoot === scope.trustedWorkspaceRoot
              ? { state: 'allowed' as const, value: { candidateRef: `artifact:${candidate.id}` } }
              : { state: 'unavailable' as const }
          }
          if (candidate.resource === 'current-artifact') {
            const current = options.currentArtifactScope?.()
            return current !== undefined
              && current.matterRef === scope.matterRef
              && current.workspaceRoot === scope.trustedWorkspaceRoot
              ? { state: 'allowed' as const, value: { candidateRef: `current-artifact:${current.artifactId}` } }
              : { state: 'unavailable' as const }
          }
          return { state: 'unavailable' as const }
        },
        checkPreReadFreshness: async ({ scope }) => {
          const state = matchesProjectionReadScope(options, scope)
          return state === 'allowed'
            ? { state: 'allowed' as const, value: { freshnessRef: `${scope.contextGeneration}:${scope.frameGeneration}:${scope.revisionRef}` } }
            : { state }
        },
        read: async ({ scope }) => {
          readScope = scope
          return projectionReadScope.run(scope, async () => ({
            state: 'allowed' as const,
            value: await read(scope),
          }))
        },
        validatesReadValue: (value: unknown): value is ProjectionReadValue => value instanceof Response
          || (intent.operation === 'edit-drafts.create' && isPreparedEditDraftResponse(value)),
        checkPostReadFreshness: async ({ scope }) => {
          const state = matchesProjectionReadScope(options, scope)
          return state === 'allowed'
            ? { state: 'allowed' as const, value: { freshnessRef: `${scope.contextGeneration}:${scope.frameGeneration}:${scope.revisionRef}` } }
            : { state }
        },
      },
    })
    if (result.state !== 'read') return result
    if (result.value instanceof Response) return { ...result, value: result.value }
    const state = readScope === undefined ? 'unavailable' : matchesProjectionReadScope(options, readScope)
    if (state === 'unavailable') {
      return { state, code: 'projection-read-unavailable', stage: 'post-read-freshness', retryable: true, correlation }
    }
    if (state === 'stale') {
      return { state, code: 'projection-read-stale', stage: 'post-read-freshness', retryable: false, correlation }
    }
    return { ...result, value: result.value.commit() }
  }
}

/** T02: the device-local bootstrap read (runtime enum, auth status, requested theme/density).
 *  No matter or session authority exists here: the request-scoped caller plus a ready,
 *  uncontaminated frame with an unmoved generation are the whole admission, and a read that
 *  races an identity or frame change is discarded instead of presented. */
function createLocalSystemBootstrapRunner(options: SageAppServiceOptions): () => Promise<Response> {
  return async () => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemRead<LocalSystemBootstrapState>({
      correlation,
      validatesReadValue: isLocalSystemBootstrapState,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        read: async () => {
          const beforeStatus = options.vault.status()
          const preferences = options.preferences?.()
          if (preferences === undefined) return { state: 'unavailable' as const }
          if (options.vault.status() !== beforeStatus) return { state: 'unavailable' as const }
          return {
            state: 'allowed' as const,
            value: {
              runtime: { status: options.viewState?.status ?? 'unavailable' },
              auth: { status: beforeStatus },
              display: { theme: preferences.requested.theme, density: preferences.requested.density },
              identityFailure: options.identityFailure?.() ?? null,
            },
          }
        },
        checkPostReadFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'read'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}

/** Device-local preference read. It deliberately shares no matter/session admission: a verified
 * caller plus one ready, uncontaminated, unmoved frame may read the sealed device record while
 * signed out. Identity-status or frame-generation movement during the read discards the value. */
function createDevicePreferencesRunner(options: SageAppServiceOptions): () => Promise<Response> {
  return async () => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemRead<DevicePreferencesState>({
      correlation,
      unavailableCode: 'device-preferences-unavailable',
      validatesReadValue: isDevicePreferencesState,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        read: async () => {
          const beforeStatus = options.vault.status()
          const preferences = options.preferences?.()
          if (preferences === undefined || options.vault.status() !== beforeStatus) {
            return { state: 'unavailable' as const }
          }
          return {
            state: 'allowed' as const,
            value: {
              requested: preferences.requested,
              savedAt: preferences.savedAt,
              effectiveTheme: preferences.effectiveTheme,
            },
          }
        },
        checkPostReadFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'read'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}

/** Wave voice: the local settings read. Same admission family as the device preferences — a
 *  verified caller plus one ready, uncontaminated, unmoved frame — with its own exact DTO
 *  ({state:'read', savedAt, families}) and its own route-specific unavailable code. */
function createSettingsReadRunner(options: SageAppServiceOptions): () => Promise<Response> {
  return async () => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemRead<{ readonly state: 'read', readonly savedAt: string | null, readonly families: SettingsFamilies }>({
      correlation,
      unavailableCode: 'settings-unavailable',
      validatesReadValue: isSettingsStoredRead,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        read: async () => {
          const beforeStatus = options.vault.status()
          const settings = options.settings?.()
          if (settings === undefined || options.vault.status() !== beforeStatus) {
            return { state: 'unavailable' as const }
          }
          return { state: 'allowed' as const, value: { state: 'read' as const, savedAt: settings.savedAt, families: settings.families } }
        },
        checkPostReadFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'read'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}

/** The write half of the same family: caller + frame admission, then the main-owned save port,
 *  with the post-write freshness re-check deciding whether the receipt may stand. R2 widens it
 *  from the voice family to the two families that now have a closed patch parser. */
function createSettingsWriteRunner(options: SageAppServiceOptions): (request: SettingsWriteRequest) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemWrite<{ readonly state: 'saved', readonly family: 'voice' | 'general' | 'shortcuts' | 'usage' | 'onboarding' | 'notifications', readonly savedAt: string | null }>({
      correlation,
      unavailableCode: 'settings-unavailable',
      validatesWriteValue: isSettingsSavedReceipt,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        write: async () => {
          const beforeStatus = options.vault.status()
          const saved = options.settingsSave?.(request)
          if (saved === undefined || options.vault.status() !== beforeStatus) {
            return { state: 'unavailable' as const }
          }
          return { state: 'allowed' as const, value: { state: 'saved' as const, family: request.family, savedAt: saved.savedAt } }
        },
        checkPostWriteFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'saved'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}

/** QDR.P07: the collaboration write half — same local-system family as the knowledge write.
 *
 *  A project/issue is device-local data that binds no matter or session, so it enters the same
 *  kernel: caller, ready frame, the write itself, then post-write freshness. The receipt is the
 *  store's own read-back (entity id + resulting status + stamp), never a re-derived projection.
 *
 *  Every domain refusal arrives as `rejected` with its own code and a 200 body, mirroring the
 *  knowledge path: a 200 transport is not a success claim, the body carries the verdict. */
function createCollaborationWriteRunner(options: SageAppServiceOptions): (request: CollaborationWriteRequest) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemWrite<CollaborationWriteOutcome>({
      correlation,
      unavailableCode: 'collaboration-store-unavailable',
      validatesWriteValue: isCollaborationWriteOutcome,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        write: async () => {
          const written = options.collaborationWrite?.(request)
          if (written === undefined) return { state: 'unavailable' as const }
          return { state: 'allowed' as const, value: written }
        },
        checkPostWriteFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'saved'
      ? serviceJson(isCollaborationRejection(result.value) ? collaborationRejectionBody(result.value, correlation) : result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}


/** T12: the knowledge-base create half. Same local-system family as the settings write — a base is
 *  device-local data that binds no matter or session — so it enters the same kernel, which decides
 *  caller, ready frame, the write itself and the post-write freshness before any receipt stands. */
function createKnowledgeWriteRunner(options: SageAppServiceOptions): (request: KnowledgeBaseCreateRequest) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemWrite<{ readonly state: 'saved', readonly baseId: string, readonly savedAt: string }>({
      correlation,
      unavailableCode: 'knowledge-store-unavailable',
      validatesWriteValue: isKnowledgeBaseSavedReceipt,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        write: async () => {
          const saved = options.knowledgeCreate?.(request)
          if (saved === undefined || saved.state !== 'saved') return { state: 'unavailable' as const }
          return { state: 'allowed' as const, value: { state: 'saved' as const, baseId: saved.baseId, savedAt: saved.savedAt } }
        },
        checkPostWriteFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'saved'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}


function isDevicePreferencesState(value: unknown): value is DevicePreferencesState {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (!hasExactKeys(record, ['effectiveTheme', 'requested', 'savedAt'])) return false
  const requested = record.requested
  if (requested === null || typeof requested !== 'object' || Array.isArray(requested)) return false
  const fields = requested as Record<string, unknown>
  // ADR-0440: `style` is the ninth item. Omitting it here did not merely hide the new control —
  // the exact-key test rejected the whole record, so every preference read answered
  // `device-preferences-unavailable`. A closed key list has to grow with the contract on purpose.
  return hasExactKeys(fields, ['contentWidth', 'density', 'fileIcons', 'fontStyle', 'iconAppearance', 'language', 'style', 'terminalTheme', 'theme'])
    && (fields.theme === 'light' || fields.theme === 'dark' || fields.theme === 'system')
    && (fields.language === 'zh' || fields.language === 'en')
    && (fields.density === 'comfortable' || fields.density === 'compact')
    && (fields.fontStyle === 'sans' || fields.fontStyle === 'serif')
    && (fields.contentWidth === 'standard' || fields.contentWidth === 'wide')
    && (fields.terminalTheme === 'follow' || fields.terminalTheme === 'manual')
    && (fields.fileIcons === 'product' || fields.fileIcons === 'material')
    && (fields.iconAppearance === 'system' || fields.iconAppearance === 'light' || fields.iconAppearance === 'dark')
    && (fields.style === 'sage' || fields.style === 'sharp-electric' || fields.style === 'fashion-editorial'
      || fields.style === 'comfortable-legible' || fields.style === 'minimal-focus' || fields.style === 'dark')
    && (record.savedAt === null || isCanonicalIsoTimestamp(record.savedAt))
    && (record.effectiveTheme === null || record.effectiveTheme === 'light' || record.effectiveTheme === 'dark')
}

/** Wave voice: the closed settings read value — the families record, the confirmed savedAt and
 *  the wire's own read marker; nothing else may ride this DTO. */
function isSettingsStoredRead(value: unknown): value is { readonly state: 'read', readonly savedAt: string | null, readonly families: SettingsFamilies } {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (!hasExactKeys(record, ['families', 'savedAt', 'state'])) return false
  if (record.state !== 'read') return false
  if (record.savedAt !== null && !isCanonicalIsoTimestamp(record.savedAt)) return false
  const families = record.families
  return families !== null && typeof families === 'object' && !Array.isArray(families)
    && Object.hasOwn(families, 'voice')
}


function createExtensionsReadRunner(options: SageAppServiceOptions): () => Promise<Response> {
  return async () => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemRead<{ readonly state: 'read', readonly capturedAt: string, readonly entries: ExtensionsEntries }>({
      correlation,
      unavailableCode: 'extensions-store-unavailable',
      validatesReadValue: isExtensionsStoredRead,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        read: async () => {
          const beforeStatus = options.vault.status()
          const extensions = options.extensions?.()
          if (extensions === undefined || options.vault.status() !== beforeStatus) {
            return { state: 'unavailable' as const }
          }
          return { state: 'allowed' as const, value: { state: 'read' as const, capturedAt: extensions.capturedAt, entries: extensions.entries } }
        },
        checkPostReadFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'read'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}

/** Figma expert directory read half — the same local-system family as the extensions read:
 *  caller, ready frame, the store read, then post-read freshness. Each route slices its own
 *  collection out of the one directory snapshot. */
function createExpertDirectorySliceRunner(
  options: SageAppServiceOptions,
  slice: 'experts' | 'teams',
): () => Promise<Response> {
  return async () => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemRead<
      | { readonly state: 'read', readonly capturedAt: string, readonly experts: readonly CustomExpertRecord[] }
      | { readonly state: 'read', readonly capturedAt: string, readonly teams: readonly ExpertTeamRecord[] }
    >({
      correlation,
      unavailableCode: 'expert-directory-store-unavailable',
      validatesReadValue: isExpertDirectorySliceRead,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        read: async () => {
          const beforeStatus = options.vault.status()
          const directory = options.expertDirectoryRead?.()
          if (directory === undefined || options.vault.status() !== beforeStatus) {
            return { state: 'unavailable' as const }
          }
          const value = slice === 'experts'
            ? { state: 'read' as const, capturedAt: directory.capturedAt, experts: directory.experts }
            : { state: 'read' as const, capturedAt: directory.capturedAt, teams: directory.teams }
          return { state: 'allowed' as const, value }
        },
        checkPostReadFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'read'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}

/** Figma expert directory write half — same local-system kernel as the collaboration write.
 *  The store's own verdict (saved / rejected / unavailable) is the admitted value, so a domain
 *  refusal keeps its code and message instead of collapsing into store-unavailable. */
function createExpertDirectoryWriteRunner(options: SageAppServiceOptions): (request: ExpertDirectoryWriteRequest) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemWrite<ExpertDirectoryWriteOutcome>({
      correlation,
      unavailableCode: 'expert-directory-store-unavailable',
      validatesWriteValue: isExpertDirectoryWriteOutcome,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        write: async () => {
          const written = options.expertDirectoryWrite?.(request)
          if (written === undefined) return { state: 'unavailable' as const }
          return { state: 'allowed' as const, value: written }
        },
        checkPostWriteFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'saved'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}


/** Figma memory domain (S070): the read answers items + effective settings in one snapshot;
 *  the write keeps the store's own verdict so a domain refusal keeps its code. */
function createMemoryReadRunner(options: SageAppServiceOptions): () => Promise<Response> {
  return async () => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemRead<
      | { readonly state: 'read', readonly capturedAt: string, readonly items: readonly MemoryItemRecord[], readonly settings: MemorySettingsRecord }
    >({
      correlation,
      unavailableCode: 'memory-store-unavailable',
      validatesReadValue: isMemoryReadValue,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        read: async () => {
          const beforeStatus = options.vault.status()
          const store = options.memoryStoreRead?.()
          if (store === undefined || options.vault.status() !== beforeStatus) {
            return { state: 'unavailable' as const }
          }
          return { state: 'allowed' as const, value: { state: 'read' as const, capturedAt: store.capturedAt, items: store.items, settings: store.settings } }
        },
        checkPostReadFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'read'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}

function createMemoryWriteRunner(options: SageAppServiceOptions): (request: MemoryWriteRequest) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemWrite<MemoryWriteOutcome>({
      correlation,
      unavailableCode: 'memory-store-unavailable',
      validatesWriteValue: isMemoryWriteOutcome,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        write: async () => {
          const written = options.memoryStoreWrite?.(request)
          if (written === undefined) return { state: 'unavailable' as const }
          return { state: 'allowed' as const, value: written }
        },
        checkPostWriteFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'saved'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}


/** Figma review domain (S023): the read answers reports + findings in one snapshot;
 *  the write keeps the store's own verdict so a domain refusal keeps its code. */
function createReviewReadRunner(options: SageAppServiceOptions): () => Promise<Response> {
  return async () => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemRead<
      | { readonly state: 'read', readonly capturedAt: string, readonly reports: readonly ReviewReportRecord[], readonly findings: readonly ReviewFindingRecord[] }
    >({
      correlation,
      unavailableCode: 'review-store-unavailable',
      validatesReadValue: isReviewReadValue,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        read: async () => {
          const beforeStatus = options.vault.status()
          const store = options.reviewStoreRead?.()
          if (store === undefined || options.vault.status() !== beforeStatus) {
            return { state: 'unavailable' as const }
          }
          return { state: 'allowed' as const, value: { state: 'read' as const, capturedAt: store.capturedAt, reports: store.reports, findings: store.findings } }
        },
        checkPostReadFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'read'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}

function createReviewWriteRunner(options: SageAppServiceOptions): (request: ReviewWriteRequest) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemWrite<ReviewWriteOutcome>({
      correlation,
      unavailableCode: 'review-store-unavailable',
      validatesWriteValue: isReviewWriteOutcome,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        write: async () => {
          const written = options.reviewStoreWrite?.(request)
          if (written === undefined) return { state: 'unavailable' as const }
          return { state: 'allowed' as const, value: written }
        },
        checkPostWriteFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'saved'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}

function createKnowledgeGraphReadRunner(options: SageAppServiceOptions): () => Promise<Response> {
  return async () => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemRead<KnowledgeGraphProjection | { readonly state: 'unavailable' }>({
      correlation,
      unavailableCode: 'knowledge-graph-unavailable',
      validatesReadValue: isKnowledgeGraphReadValue,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        read: async () => {
          const beforeStatus = options.vault.status()
          const graph = options.knowledgeGraphRead?.()
          if (graph === undefined || options.vault.status() !== beforeStatus) {
            return { state: 'unavailable' as const }
          }
          return { state: 'allowed' as const, value: graph }
        },
        checkPostReadFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'read'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}

function createKnowledgeGraphWriteRunner(options: SageAppServiceOptions): (request: GraphWriteRequest) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemWrite<GraphWriteOutcome>({
      correlation,
      unavailableCode: 'knowledge-graph-unavailable',
      validatesWriteValue: isGraphWriteOutcome,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        write: async () => {
          const written = options.knowledgeGraphWrite?.(request)
          if (written === undefined) return { state: 'unavailable' as const }
          return { state: 'allowed' as const, value: written }
        },
        checkPostWriteFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'saved'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}


function createInboxChannelsReadRunner(options: SageAppServiceOptions): () => Promise<Response> {
  return async () => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemRead<{ readonly state: 'read', readonly channels: readonly InboxChannelRecord[], readonly capturedAt: string }>({
      correlation,
      unavailableCode: 'inbox-channels-unavailable',
      validatesReadValue: (value): value is { readonly state: 'read', readonly channels: readonly InboxChannelRecord[], readonly capturedAt: string } =>
        value !== null && typeof value === 'object' && !Array.isArray(value)
        && (value as Record<string, unknown>).state === 'read'
        && Array.isArray((value as Record<string, unknown>).channels)
        && typeof (value as Record<string, unknown>).capturedAt === 'string',
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        read: async () => {
          const beforeStatus = options.vault.status()
          const store = options.inboxChannelsStoreRead?.()
          if (store === undefined || options.vault.status() !== beforeStatus) {
            return { state: 'unavailable' as const }
          }
          // The wire contract carries state:'read' explicitly — the renderer parser refuses a
          // bare {channels, capturedAt} body, same convention as every sibling local-system read.
          return { state: 'allowed' as const, value: { state: 'read' as const, ...store } }
        },
        checkPostReadFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'read'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}

function createInboxChannelsWriteRunner(options: SageAppServiceOptions): (request: InboxChannelWriteRequest) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemWrite<InboxChannelWriteOutcome>({
      correlation,
      unavailableCode: 'inbox-channels-unavailable',
      validatesWriteValue: isInboxChannelWriteOutcome,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        write: async () => {
          const written = options.inboxChannelsStoreWrite?.(request)
          if (written === undefined) return { state: 'unavailable' as const }
          return { state: 'allowed' as const, value: written }
        },
        checkPostWriteFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'saved'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}


function createInboxMessagesReadRunner(options: SageAppServiceOptions): () => Promise<Response> {
  return async () => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemRead<InboxMessageRead>({
      correlation,
      unavailableCode: 'inbox-messages-unavailable',
      validatesReadValue: (value): value is InboxMessageRead =>
        value !== null && typeof value === 'object' && !Array.isArray(value)
        && ((value as Record<string, unknown>).state === 'read'
          || (value as Record<string, unknown>).state === 'unavailable'),
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        read: async () => {
          const beforeStatus = options.vault.status()
          const store = options.inboxMessagesStoreRead?.()
          if (store === undefined || store.state !== 'read' || options.vault.status() !== beforeStatus) {
            return { state: 'unavailable' as const }
          }
          return { state: 'allowed' as const, value: store }
        },
        checkPostReadFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'read'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}

function createInboxMessagesWriteRunner(options: SageAppServiceOptions): (request: InboxMessageWriteRequest) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemWrite<InboxMessageWriteOutcome>({
      correlation,
      unavailableCode: 'inbox-messages-unavailable',
      validatesWriteValue: isInboxMessageWriteOutcome,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        write: async () => {
          const written = options.inboxMessagesStoreWrite?.(request)
          if (written === undefined) return { state: 'unavailable' as const }
          return { state: 'allowed' as const, value: written }
        },
        checkPostWriteFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'saved'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}


function createBillingReadRunner(options: SageAppServiceOptions): () => Promise<Response> {
  return async () => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemRead<BillingRead>(
      {
        correlation,
        unavailableCode: 'billing-unavailable',
        validatesReadValue: (value): value is BillingRead =>
          value !== null && typeof value === 'object' && !Array.isArray(value)
          && ((value as Record<string, unknown>).state === 'read'
            || (value as Record<string, unknown>).state === 'unavailable'),
        ports: {
          verifyCaller: async () => {
            const binding = options.callerBinding
            return binding === undefined || binding === null
              ? { state: 'unavailable' as const }
              : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
          },
          verifyFrame: async () => {
            const frame = options.framePolicySnapshot?.()
            return frame === undefined || !frame.ready || frame.contaminated
              ? { state: 'unavailable' as const }
              : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
          },
          read: async () => {
            const beforeStatus = options.vault.status()
            const store = options.billingStoreRead?.()
            if (store === undefined || store.state !== 'read' || options.vault.status() !== beforeStatus) {
              return { state: 'unavailable' as const }
            }
            return { state: 'allowed' as const, value: store }
          },
          checkPostReadFreshness: async (frameGeneration) => {
            const frame = options.framePolicySnapshot?.()
            if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
            return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
          },
        },
      },
    )
    return result.state === 'read'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}

function createBillingWriteRunner(options: SageAppServiceOptions): (request: BillingWriteRequest) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemWrite<BillingWriteOutcome>({
      correlation,
      unavailableCode: 'billing-unavailable',
      validatesWriteValue: isBillingWriteOutcome,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        write: async () => {
          const written = options.billingStoreWrite?.(request)
          if (written === undefined) return { state: 'unavailable' as const }
          return { state: 'allowed' as const, value: written }
        },
        checkPostWriteFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'saved'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}



/** Assemble providers for one request; callers pass a fresh `viewState` per evaluation. */
export function createSageAppServiceProviders(options: SageAppServiceOptions): ServiceProviders {
  const { viewState, vault, adapter } = options
  const sessionCoreAssembly = createSessionCoreProtectedEffectPorts(options)
  return createUnavailableFirstService(viewState, {
    authSnapshot: () => vault.status() === 'pending'
      ? { status: 'pending' as const, displayName: null }
      : vault.snapshot(),
    activeMatterContext: (): ActiveMatterContextStatus => {
      const context = options.activeMatterContext
      if (context === undefined) return { state: 'unavailable', contextGeneration: null }
      const projection = context.projection()
      return projection === null
        ? { state: 'inactive', contextGeneration: context.contextGeneration() }
        : { state: 'active', ...projection }
    },
    ...(options.selectActiveMatter === undefined ? {} : { selectActiveMatter: options.selectActiveMatter }),
    runProjectionRead: createProjectionReadRunner(options),
    bootstrapRead: createLocalSystemBootstrapRunner(options),
    devicePreferencesRead: createDevicePreferencesRunner(options),
    settingsRead: createSettingsReadRunner(options),
    settingsWrite: createSettingsWriteRunner(options),
    knowledgeWrite: createKnowledgeWriteRunner(options),
    knowledgeRead: createKnowledgeReadRunner(options),
    acceptanceDecide: createAcceptanceDecideRunner(options),
    notificationWrite: createNotificationWriteRunner(options),
    automationWrite: createAutomationWriteRunner(options),
    diagnosticsExport: createDiagnosticsExportRunner(options),
    artifactVersions: createArtifactVersionsRunner(options),
    artifactDiff: createArtifactDiffRunner(options),
    collaborationWrite: createCollaborationWriteRunner(options),
    extensionsRead: createExtensionsReadRunner(options),
    expertsRead: createExpertDirectorySliceRunner(options, 'experts'),
    expertsWrite: createExpertDirectoryWriteRunner(options),
    teamsRead: createExpertDirectorySliceRunner(options, 'teams'),
    teamsWrite: createExpertDirectoryWriteRunner(options),
    memoryRead: createMemoryReadRunner(options),
    memoryWrite: createMemoryWriteRunner(options),
    reviewRead: createReviewReadRunner(options),
    reviewWrite: createReviewWriteRunner(options),
    knowledgeGraphRead: createKnowledgeGraphReadRunner(options),
    knowledgeGraphWrite: createKnowledgeGraphWriteRunner(options),
    inboxChannelsRead: createInboxChannelsReadRunner(options),
    inboxChannelsWrite: createInboxChannelsWriteRunner(options),
    inboxMessagesRead: createInboxMessagesReadRunner(options),
    inboxMessagesWrite: createInboxMessagesWriteRunner(options),
    billingRead: createBillingReadRunner(options),
    billingWrite: createBillingWriteRunner(options),
    protectedEffectPorts: sessionCoreAssembly.ports,
    matterGovernancePorts: sessionCoreAssembly.matterPorts,
    draftCustodyPorts: sessionCoreAssembly.draftPorts,
    ...(sessionCoreAssembly.prepareSessionPrompt === undefined
      ? {}
      : { prepareSessionPrompt: sessionCoreAssembly.prepareSessionPrompt }),
    ...(options.sessionSendReconcile === undefined ? {} : { reconcileSessionAttempt: options.sessionSendReconcile }),
    ...(options.readSendState === undefined || options.sessionSend === undefined
      ? {}
      : {
          readMidTurnSendState: async (request: { readonly matterRef: string }) => {
            const status = await options.readSendState!(request.matterRef)
            if (status === undefined) return { state: 'unavailable' as const, code: 'session-read-unavailable' }
            if (status.state !== 'read' && status.state !== 'no-session') {
              return { state: 'unavailable' as const, code: status.code ?? 'session-read-unavailable' }
            }
            if (status.execution !== 'executing') return { state: 'not-executing' as const }
            return { state: 'executing' as const, queueAccepting: status.queue.state !== 'unavailable' }
          },
          midTurnFollowup: async (request: {
            readonly matterRef: string
            readonly text: string
            readonly mode: 'queue' | 'steer'
          }) => {
            const links = options.matterLinks?.()
            const defaults = links === undefined || links.state !== 'read'
              ? []
              : links.links.filter((link) => link.matterRef === request.matterRef && link.isDefault)
            const workspaceRoot = defaults.length === 1 ? defaults[0]?.workspacePath : undefined
            if (workspaceRoot === undefined) return { state: 'refused' as const, code: 'session-workspace-unavailable' }
            const outcome = await options.sessionSend!({
              matterRef: request.matterRef,
              workspaceRoot,
              text: request.text,
              mode: request.mode,
            })
            if (outcome.state === 'accepted') {
              return {
                state: 'accepted' as const,
                sessionId: outcome.sessionId,
                requestId: outcome.requestId,
                mode: outcome.mode,
              }
            }
            if (outcome.state === 'refused') return { state: 'refused' as const, code: outcome.code }
            return { state: 'refused' as const, code: 'session-followup-outcome-unknown' }
          },
        }),
    ...(options.sessionAttemptStatus === undefined ? {} : { sessionAttemptStatus: options.sessionAttemptStatus }),
    ...(options.sessionStream === undefined ? {} : { sessionStream: options.sessionStream }),
    protectedEffectCorrelation: () => options.callerBinding?.correlation ?? randomUUID(),
    ...(options.fixtureProjection === undefined ? {} : { fixtureProjection: options.fixtureProjection }),
    ...(options.runtimeEffective === undefined ? {} : { runtimeEffective: options.runtimeEffective }),
    ...(options.modelConfig === undefined ? {} : { modelConfig: options.modelConfig }),
    ...(options.adoptWorkspace === undefined ? {} : { adoptWorkspace: options.adoptWorkspace }),
    ...(options.workspaceList === undefined ? {} : { workspaceList: options.workspaceList }),
    ...(options.mutateWorkspace === undefined ? {} : { mutateWorkspace: options.mutateWorkspace }),
    ...(options.listFileCandidates === undefined ? {} : { listFileCandidates: options.listFileCandidates }),
    ...(options.createFileReference === undefined ? {} : { createFileReference: options.createFileReference }),
    ...(options.useFileReference === undefined ? {} : { useFileReference: options.useFileReference }),
    ...(options.fileReferences === undefined ? {} : { fileReferences: options.fileReferences }),
    ...(options.artifactScope === undefined ? {} : { artifactScope: options.artifactScope }),
    ...(options.readout === undefined ? {} : { readout: options.readout }),
    ...(options.draftList === undefined ? {} : { draftList: options.draftList }),
    ...(options.draftCreate === undefined ? {} : { draftCreate: options.draftCreate }),
    ...(options.draftUpdate === undefined ? {} : { draftUpdate: options.draftUpdate }),
    ...(options.draftPrepareConversion === undefined ? {} : { draftPrepareConversion: options.draftPrepareConversion }),
    ...(options.draftCommitConversion === undefined ? {} : { draftCommitConversion: options.draftCommitConversion }),
    ...(options.draftSettleAttempt === undefined ? {} : { draftSettleAttempt: options.draftSettleAttempt }),
    ...(options.sessionChannel === undefined ? {} : { sessionChannel: options.sessionChannel }),
    ...(options.sessionSend === undefined ? {} : { sessionSend: options.sessionSend }),
    ...(options.settingsLeaves === undefined ? {} : { settingsLeaves: options.settingsLeaves }),
    ...(options.preferences === undefined ? {} : { preferences: options.preferences }),
    ...(options.preferencesSave === undefined ? {} : { preferencesSave: options.preferencesSave }),
    ...(options.playbooks === undefined ? {} : { playbooks: options.playbooks }),
    ...(options.playbookRuns === undefined ? {} : { playbookRuns: options.playbookRuns }),
    ...(options.playbookSave === undefined ? {} : { playbookSave: options.playbookSave }),
    ...(options.playbookRun === undefined ? {} : { playbookRun: options.playbookRun }),
    ...(options.credentials === undefined ? {} : { credentials: options.credentials }),
    ...(options.modelRoutes === undefined ? {} : { modelRoutes: options.modelRoutes }),
    ...(options.sessionStop === undefined ? {} : { sessionStop: options.sessionStop }),
    ...(options.sessionResume === undefined ? {} : { sessionResume: options.sessionResume }),
    ...(options.pendingUpdate === undefined ? {} : { pendingUpdate: options.pendingUpdate }),
    ...(options.queueItemUpdate === undefined ? {} : { queueItemUpdate: options.queueItemUpdate }),
    ...(options.sessionHistory === undefined ? {} : { sessionHistory: options.sessionHistory }),
    ...(options.sessionHistoryList === undefined ? {} : { sessionHistoryList: options.sessionHistoryList }),
    ...(options.sessionHistoryDetail === undefined ? {} : { sessionHistoryDetail: options.sessionHistoryDetail }),
    ...(options.sessionClarifications === undefined ? {} : { sessionClarifications: options.sessionClarifications }),
    ...(options.sessionClarificationAnswer === undefined ? {} : { sessionClarificationAnswer: options.sessionClarificationAnswer }),
    ...(options.sessionAnchors === undefined ? {} : { sessionAnchors: options.sessionAnchors }),
    ...(options.sessionAnchorsRead === undefined ? {} : { sessionAnchorsRead: options.sessionAnchorsRead }),
    ...(options.sessionAnchorLocate === undefined ? {} : { sessionAnchorLocate: options.sessionAnchorLocate }),
    ...(options.sessionEdits === undefined ? {} : { sessionEdits: options.sessionEdits }),
    ...(options.sessionEditsSave === undefined ? {} : { sessionEditsSave: options.sessionEditsSave }),
    ...(options.sessionEditsResend === undefined ? {} : { sessionEditsResend: options.sessionEditsResend }),
    ...(options.sessionEditsVerify === undefined ? {} : { sessionEditsVerify: options.sessionEditsVerify }),
    ...(options.inputSelections === undefined ? {} : { inputSelections: options.inputSelections }),
    ...(options.inputSelectionsSelect === undefined ? {} : { inputSelectionsSelect: options.inputSelectionsSelect }),
    ...(options.inputSelectionsClear === undefined ? {} : { inputSelectionsClear: options.inputSelectionsClear }),
    ...(options.sessionPlanMode === undefined ? {} : { sessionPlanMode: options.sessionPlanMode }),
    ...(options.sessionPlanModeSwitch === undefined ? {} : { sessionPlanModeSwitch: options.sessionPlanModeSwitch }),
    ...(options.siteTemplates === undefined ? {} : { siteTemplates: options.siteTemplates }),
    ...(options.sessionApprovals === undefined ? {} : { sessionApprovals: options.sessionApprovals }),
    ...(options.modelQueue === undefined ? {} : { modelQueue: options.modelQueue }),
    ...(options.terminal === undefined ? {} : { terminal: options.terminal }),
    ...(options.terminalRead === undefined ? {} : { terminalRead: options.terminalRead }),
    ...(options.feedback === undefined ? {} : { feedback: options.feedback }),
    ...(options.feedbackSubmit === undefined ? {} : { feedbackSubmit: options.feedbackSubmit }),
    ...(options.feedbackVerify === undefined ? {} : { feedbackVerify: options.feedbackVerify }),
    ...(options.sessionApprovalAnswer === undefined ? {} : { sessionApprovalAnswer: options.sessionApprovalAnswer }),
    ...(options.sessionApprovalWithdraw === undefined ? {} : { sessionApprovalWithdraw: options.sessionApprovalWithdraw }),
    ...(options.draftBeginAttempt === undefined ? {} : { draftBeginAttempt: options.draftBeginAttempt }),
    ...(options.draftMarkDispatched === undefined ? {} : { draftMarkDispatched: options.draftMarkDispatched }),
    ...(options.draftNoteAttempt === undefined ? {} : { draftNoteAttempt: options.draftNoteAttempt }),
    ...(options.draftNoteMatchingAttempt === undefined ? {} : { draftNoteMatchingAttempt: options.draftNoteMatchingAttempt }),
    ...(options.draftCancelAttempt === undefined ? {} : { draftCancelAttempt: options.draftCancelAttempt }),
    ...(options.reconcileDraftCreation === undefined ? {} : { reconcileDraftCreation: options.reconcileDraftCreation }),
    ...(options.matterLinks === undefined ? {} : { matterLinks: options.matterLinks }),
    ...(options.matterLinkAdmission === undefined || options.authority === undefined
      || options.callerBinding === undefined || options.callerBinding === null || options.framePolicySnapshot === undefined
      ? {}
      : {
          admitMatterLink: createMatterLinkAdmission({
            ...options.matterLinkAdmission,
            readCaller: () => options.callerBinding?.correlation,
            readIdentitySession: () => options.vault.identitySession(),
            readFrame: options.framePolicySnapshot,
            authorizeAction: (operation) => {
              if (ACTION_AUTHORITY_TABLE[operation] === undefined) return undefined
              const session = options.vault.identitySession()
              const load = loadOrganizationPolicy({
                policyPath: options.authority!.policyPath,
                readFileBytes: options.authority!.readFileBytes,
              })
              const assembled = assembleSessionCoreAuthorizationRequest({
                operation,
                sessionRef: session?.sessionRef ?? null,
                organizationRef: load.kind === 'loaded' ? load.policy.organizationId : null,
              })
              if (assembled.kind !== 'request') return undefined
              const resolution = createSageAuthorityRuntime({ vault: options.vault, ...options.authority! }).resolve(assembled.request)
              return resolution.kind === 'authorized'
                ? { state: 'allowed' as const, actorRef: sessionCoreIdentityFacts(resolution).actorScopeRef }
                : { state: 'denied' as const }
            },
          }),
        }),
    ...(options.verifyEnvironment === undefined ? {} : { verifyEnvironment: options.verifyEnvironment }),
    ...(options.actionConfirmations === undefined ? {} : { actionConfirmations: options.actionConfirmations }),
    ...(options.editDrafts === undefined ? {} : { editDrafts: options.editDrafts }),
    ...(options.editDraftPrepareCreate === undefined ? {} : { editDraftPrepareCreate: options.editDraftPrepareCreate }),
    ...(options.editDraftUpdate === undefined ? {} : { editDraftUpdate: options.editDraftUpdate }),
    ...(options.editDraftDiff === undefined ? {} : { editDraftDiff: options.editDraftDiff }),
    ...(options.editDraftPrepareWriteback === undefined ? {} : { editDraftPrepareWriteback: options.editDraftPrepareWriteback }),
    ...(options.editDraftWriteback === undefined ? {} : { editDraftWriteback: options.editDraftWriteback }),
    ...(options.editDraftScope === undefined ? {} : { editDraftScope: options.editDraftScope }),
    ...(options.actionItems === undefined ? {} : { actionItems: options.actionItems }),
    ...(options.actionItemCreate === undefined ? {} : { actionItemCreate: options.actionItemCreate }),
    ...(options.actionItemUpdate === undefined ? {} : { actionItemUpdate: options.actionItemUpdate }),
    ...(options.actionItemStart === undefined ? {} : { actionItemStart: options.actionItemStart }),
    ...(options.actionItemComplete === undefined ? {} : { actionItemComplete: options.actionItemComplete }),
    ...(options.correctionCreate === undefined ? {} : { correctionCreate: options.correctionCreate }),
    ...(options.projects === undefined ? {} : { projects: options.projects }),
    ...(options.projectCreate === undefined ? {} : { projectCreate: options.projectCreate }),
    ...(options.projectAssign === undefined ? {} : { projectAssign: options.projectAssign }),
    ...(options.projectUnassign === undefined ? {} : { projectUnassign: options.projectUnassign }),
    ...(options.matterAdmin === undefined ? {} : { matterAdmin: options.matterAdmin }),
    ...(options.matterAdminArchive === undefined ? {} : { matterAdminArchive: options.matterAdminArchive }),
    ...(options.matterAdminRestore === undefined ? {} : { matterAdminRestore: options.matterAdminRestore }),
    ...(options.matterAdminBatch === undefined ? {} : { matterAdminBatch: options.matterAdminBatch }),
    ...(options.matterAdminRename === undefined ? {} : { matterAdminRename: options.matterAdminRename }),
    ...(options.matterGroups === undefined ? {} : { matterGroups: options.matterGroups }),
    ...(options.matterGroupsCreate === undefined ? {} : { matterGroupsCreate: options.matterGroupsCreate }),
    ...(options.matterGroupsRename === undefined ? {} : { matterGroupsRename: options.matterGroupsRename }),
    ...(options.matterGroupsRemove === undefined ? {} : { matterGroupsRemove: options.matterGroupsRemove }),
    ...(options.matterGroupsAssign === undefined ? {} : { matterGroupsAssign: options.matterGroupsAssign }),
    ...(options.runMonitor === undefined ? {} : { runMonitor: options.runMonitor }),
    ...(options.runLogRead === undefined ? {} : { runLogRead: options.runLogRead }),
    ...(options.plans === undefined ? {} : { plans: options.plans }),
    ...(options.planCreate === undefined ? {} : { planCreate: options.planCreate }),
    ...(options.planAccept === undefined ? {} : { planAccept: options.planAccept }),
    ...(options.planPrepareStep === undefined ? {} : { planPrepareStep: options.planPrepareStep }),
    ...(options.planExecuteStep === undefined ? {} : { planExecuteStep: options.planExecuteStep }),
    ...(options.attachments === undefined ? {} : { attachments: options.attachments }),
    ...(options.attachmentsPick === undefined ? {} : { attachmentsPick: options.attachmentsPick }),
    ...(options.attachmentsUpload === undefined ? {} : { attachmentsUpload: options.attachmentsUpload }),
    ...(options.attachmentsCancel === undefined ? {} : { attachmentsCancel: options.attachmentsCancel }),
    ...(options.artifacts === undefined ? {} : { artifacts: options.artifacts }),
    ...(options.artifactsObserve === undefined ? {} : { artifactsObserve: options.artifactsObserve }),
    ...(options.artifactOpen === undefined ? {} : { artifactOpen: options.artifactOpen }),
    ...(options.artifactClose === undefined ? {} : { artifactClose: options.artifactClose }),
    ...(options.artifactRetry === undefined ? {} : { artifactRetry: options.artifactRetry }),
    ...(options.artifactFullscreen === undefined ? {} : { artifactFullscreen: options.artifactFullscreen }),
    ...(options.artifactWindowOpen === undefined ? {} : { artifactWindowOpen: options.artifactWindowOpen }),
    ...(options.artifactWindowClose === undefined ? {} : { artifactWindowClose: options.artifactWindowClose }),
    ...(options.externalLinkOpen === undefined ? {} : { externalLinkOpen: options.externalLinkOpen }),
    ...(options.search === undefined ? {} : { search: options.search }),
    ...(options.matterList === undefined ? {} : { matterList: options.matterList }),
    ...(options.sideChats === undefined ? {} : { sideChats: options.sideChats }),
    ...(options.sideChatCreate === undefined ? {} : { sideChatCreate: options.sideChatCreate }),
    ...(options.sideChatSend === undefined ? {} : { sideChatSend: options.sideChatSend }),
    ...(options.sideChatRead === undefined ? {} : { sideChatRead: options.sideChatRead }),
    ...(options.sideChatReturn === undefined ? {} : { sideChatReturn: options.sideChatReturn }),
    ...(options.toolResults === undefined ? {} : { toolResults: options.toolResults }),
    ...(options.reviews === undefined ? {} : { reviews: options.reviews }),
    ...(options.onboarding === undefined ? {} : { onboarding: options.onboarding }),
    ...(options.authority === undefined
      ? {}
      : { commandPorts: createAuthorizationCommandPorts({ ...options, authority: options.authority }) }),
    login: async () => {
      const outcome = await adapter.startLogin(vault)
      return serviceJson(
        outcome.ok
          ? { auth: 'signed-in', displayName: outcome.displayName }
          : {
              code: outcome.code,
              stage: 'login',
              retryable: outcome.code !== 'login-in-progress',
              correlation: randomUUID(),
            },
        outcome.ok ? 202 : 200,
      )
    },
    logout: async () => {
      const active = options.activeMatterContext
      const snapshot = active?.snapshot()
      if (active !== undefined && snapshot !== undefined && snapshot !== null) {
        active.invalidate({
          expected: {
            contextGeneration: snapshot.contextGeneration,
            actorScopeRef: snapshot.actorScopeRef,
            matterId: snapshot.matterId,
            revisionId: snapshot.revisionId,
            workspaceRef: snapshot.workspaceRef,
            sessionRef: snapshot.sessionRef,
            frameGeneration: snapshot.frameGeneration,
          },
        })
      }
      vault.signOut()
      return serviceJson({ auth: 'signed-out' }, 200)
    },
  })
}
