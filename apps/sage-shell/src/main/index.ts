/** Sage Electron shell: custom protocol, one window, host child lifecycle. */

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { BUILTIN_SITE_TEMPLATES, EXPERT_PRESET_BUNDLES, SKILL_SOP_BRIEFS } from '../product/app/desktop/expert-skill-bundles.js'
import { BUILTIN_MCP_TOOL_SCHEMAS, evaluateCommercePromptTools } from '../product/app/desktop/overseas-commerce-engine.js'
import { redactOutboundSecrets } from '../product/app/desktop/relay-hub-engine.js'
import type { DraftGate } from './draft-store.js'
import { readSessionBindings } from './session-bindings.js'
import { createProjectionReadPolicy, type ProjectionReadPolicy } from './projection-read-policy.js'
import { readdir, realpath, readFile, stat, access } from 'node:fs/promises'
import { constants as fsConstants } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { app, BrowserWindow, dialog, nativeTheme, protocol, shell } from 'electron'
import { INITIAL_QUIT_GUARD, activityFromAttemptStatus, classifyQuitMatter, decideQuit, quitPromptCopy, type QuitActivity, type QuitGuardState } from './quit-guard.js'
import { ensureSageDirectoriesSync, readActiveProfile, resolveSagePaths, type SagePaths } from '../profile/paths.js'
import { assertBundledProfileAdmissibleSync, installBundledProfileTemplate } from '../profile/bundled-profile.js'
import { reconcileProfileState } from '../profile/profile-reconcile.js'
import { surfaceStartupFailure } from './startup-failure.js'
import type { SageViewState } from '../product/contracts.js'
import type { DraftRecord } from './draft-store.js'
import type { CollaborationWriteRequest, DraftConversionRequest, DraftStatus, VoiceSettingsValues, WorkspaceListStatus } from '../appservice/contracts.js'
import type { SageActionIntentV2, SageDispatchIntent } from '../appservice/command-contracts.js'
import { handleSageServiceRequest, isSageServicePath } from '../appservice/route-skeleton.js'
import { ShellHostProcess, type ShellHostRuntimeSnapshot } from './host-process.js'
import { isRuntimeEffectiveObservation } from '../protocol.js'
import { MATTER_STORE_BUSY_TIMEOUT_MS, MATTER_STORE_MAX_PAYLOAD_BYTES, MATTER_STORE_MAX_STREAM_EVENTS, createMatterRehydratePort } from './matter-rehydrate-port.js'
import { createSessionPromptAttemptStore } from './session-prompt-attempt-store.js'
import { projectBusinessMatter } from '../domain/business-matter.js'
import { createSessionTurnClose } from './session-turn-close.js'
import { createSessionSendReconcile } from './session-send-reconcile.js'
import { sessionRequestIdForAttempt, type SessionSendState } from './session-prompt-dispatch.js'
import type { SessionAttemptStatus } from '../appservice/contracts.js'
import { isInventoryObservationCurrent } from './runtime-inventory-currency.js'
import { createSessionPromptPrepareEnsure } from './session-prompt-prepare.js'
import { createRevisionDigestReader } from './revision-digest-reader.js'
import { openBusinessMatterEventStore } from '../persistence/business-matter-event-store.js'
import { createMatterCustody } from './matter-custody.js'
import { createSessionCoreIdentityPort } from './session-core-identity.js'
import { loadSessionPromptCapabilityRegistry, loadSessionPromptCompatibilityPublication, loadSessionPromptRequirementBundle } from './publication-bundle.js'
import { createBundledCapabilityRegistryProvider } from '../security/capability-registry-provider.js'
import { classifySettingsDescribeAnswer, classifySettingsDescribeFailure } from './settings-readout.js'
import { createWorkspaceAdoption } from './workspace-adoption.js'
import { createSageAuthorityRuntime } from './authority-runtime.js'
import { assembleSessionCoreAuthorizationRequest } from './authorization-assembly.js'
import { loadOrganizationPolicy } from './organization-policy.js'
import { ACTION_AUTHORITY_TABLE } from './action-authority-table.js'
import { createWorkspaceMutations } from './workspace-mutations.js'
import { createFileCandidates, createFileReferences } from './workspace-files.js'
import { createDraftStore } from './draft-store.js'
import { createSessionChannel, type SessionAttachmentInput } from './session-channel.js'
import { createAttachments } from './attachments.js'
import { createArtifacts } from './artifacts.js'
import { createSearch } from './search.js'
import { createMatterList } from './matter-list.js'
import { createSideChats } from './side-chats.js'
import { createActionConfirmationStore } from '../appservice/action-confirmations.js'
import { createEditDrafts } from './edit-drafts.js'
import { createActionItems } from './action-items.js'
import { createMatterProjects } from './matter-projects.js'
import { createMatterAdmin } from './matter-admin.js'
import { createMatterGroups } from './matter-groups.js'
import { shapeRunMonitor } from './run-monitor.js'
import { createRunLogs } from './run-logs.js'
import { createPlans } from './plans.js'
import { createArtifactPreview } from './artifact-preview.js'
import { createPreviewContainer, createPreviewWindowContainer } from './preview-window.js'
import { createExternalLinks } from './external-links.js'
import { createSessionHistory } from './session-history.js'
import { createClarifications } from './clarifications.js'
import { createSessionAnchors } from './session-anchors.js'
import { createSessionEdits } from './session-edits.js'
import { createInputSelections } from './input-selections.js'
import { createPlanMode } from './plan-mode.js'
import { createSiteTemplates } from './site-templates.js'
import { createApprovals } from './approvals.js'
import { createModelQueue } from './model-queue.js'
import { createTerminal } from './terminal.js'
import { createToolResults } from './tool-results.js'
import { createFeedback } from './feedback.js'
import { createPendingInputs } from './pending-inputs.js'
import { createPreferences } from './preferences.js'
import { createSettings } from './settings.js'
import { readExtensionsUserLayer } from './extensions.js'
import type { PreferenceValues } from './preferences.js'
import { createDisplayThemeAdapter } from './display-theme.js'
import { listSettingsLeaves } from './settings-leaves.js'
import { createMatterLinkStore } from './matter-workspace-links.js'
import type { MatterLinkAdmissionPorts } from './matter-link-admission.js'
import { classifyDiagnostics, classifyPlugins, classifyVisibility } from './sage-readout.js'
import { readWorkspaceList } from './workspace-list.js'
import { resolveHostRuntime, resolveSageElectronPaths } from './runtime.js'
import { routeSchemeRequest } from './route.js'
import { FramePolicy } from './frame-policy.js'
import { verifySageServiceCaller } from './appservice-binding.js'
import { createSageWindow, loadTrustedUrl } from './window.js'
import { randomBytes, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { createProductionAdapter } from './oidc-runtime.js'
import { createTokenVault } from './token-vault.js'
import { createIdentitySessionManager } from './identity-session-manager.js'
import { TRIAL_BANNER_SCRIPT, TRIAL_BANNER_TEXT, TRIAL_MODE_ENV, decideTrialRoot, prepareTrialRoot, provisionTrialPolicy, readTrialPolicyTemplate, readTrialRootFacts, readArtifactTrialBuild, decideTrialWorkspace, resolveTrialScope, trialPolicyTemplatePath, trialSessionFacts, type TrialScope } from './trial-mode.js'
import { shouldGateIdentity } from '../appservice/identity-route-gate.js'
import { createIdentityRegistry } from './identity-registry.js'
import { createSageAppServiceProviders, resolveFixtureProjection } from './app-service.js'
import { createCredentials } from './instance-credential.js'
import { createModelConfig } from './model-config.js'
import { createHostLiveInventoryProjectionProvider } from './runtime-inventory.js'
import { createRuntimeInventoryProvider } from './runtime-inventory-provider.js'
import { createRuntimeInventoryReadiness } from './runtime-inventory-readiness.js'
import { createActiveMatterContext } from './active-matter-context.js'
import { selectActiveMatter as selectActiveMatterContext } from './active-matter-selection.js'
import { projectionReadScope } from './projection-read-scope.js'
import { SANBAO_SCHEME_REGISTRATION } from './sanbao-surface.js'
import { assertDesktopBundleAvailable, serveDesktopDocument } from './desktop-document.js'
import { appendKnowledgeEntry, createKnowledgeBase, readKnowledgeBases } from './knowledge-store.js'
import { addDiscussion, addIssue, addProject, addWorkItem, moveDiscussion, moveIssue, moveProject, readCollaboration } from '../persistence/collaboration-store.js'

const SCHEME = 'dsh-app'

protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: false, stream: true, codeCache: true },
}, SANBAO_SCHEME_REGISTRATION])

let sagePrimaryWindow: BrowserWindow | null = null

function configureElectronPaths(paths: SagePaths): void {
  const electron = resolveSageElectronPaths(paths)
  app.setPath('userData', electron.userData)
  app.setPath('sessionData', electron.sessionData)
  app.setPath('crashDumps', electron.crashDumps)
  app.setAppLogsPath(electron.logs)
}

function toSageViewState(snapshot: ShellHostRuntimeSnapshot): SageViewState {
  if (snapshot.kind === 'active') {
    return { status: 'ready', message: `dsh ${snapshot.harnessVersion}`, retryable: true }
  }
  return { status: 'unavailable', message: snapshot.reason, retryable: snapshot.reason !== 'stopped' }
}

function claimAndProvisionTrialRootSync(paths: SagePaths, startedAt: Date): void {
  const template = readTrialPolicyTemplate(trialPolicyTemplatePath({
    isPackaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    shellRoot: fileURLToPath(new URL('../..', import.meta.url)),
  }))
  const prepared = prepareTrialRoot({ paths, template, now: startedAt })
  if (prepared.state === 'refused') {
    throw new Error(`sage shell: trial mode refused — ${prepared.reason}`)
  }
  const provisioned = provisionTrialPolicy({ paths, template, now: startedAt })
  if (provisioned.state === 'refused') {
    throw new Error(
      `sage shell: trial mode refused — ${paths.trialOrganizationPolicyFile} already holds a policy `
      + 'this seam did not write',
    )
  }
}

async function main(paths: SagePaths, trialScope: TrialScope): Promise<void> {
  const activePolicyPath = trialScope.mode === 'active' ? paths.trialOrganizationPolicyFile : paths.organizationPolicyFile
  const trialStartedAt = new Date()
  if (trialScope.mode === 'active') {
    claimAndProvisionTrialRootSync(paths, trialStartedAt)
  }
  const activeProfile = await readActiveProfile(paths)
  if (activeProfile === null) {
    throw new Error('sage shell: no active Sage profile — run pnpm run materialize before launching')
  }
  const runtime = resolveHostRuntime({
    execPath: process.execPath,
    paths,
    activeProfile,
    env: process.env,
  })
  const host = new ShellHostProcess(runtime)
  const modelRoutesPort = createModelConfig(
    (endpoint, payload) => host.bridgeCall(endpoint, payload),
    () => vault.identitySession(),
  )
  const ready = await host.start()
  process.stdout.write(`sage shell: host ready, dsh ${ready.dshVersion}\n`)

  const matterRehydrate = createMatterRehydratePort({ sagePaths: paths })
  const matterCustody = createMatterCustody({ sagePaths: paths })
  const sessionPromptAttempts = createSessionPromptAttemptStore({ sagePaths: paths })
  const sessionBindingsFile = join(paths.root, 'sessions', 'bindings.json')
  const readSessionId = (matterRef: string): string | undefined => {
    const read = readSessionBindings({ bindingsFile: sessionBindingsFile })
    return read.state === 'read' ? read.bindings[matterRef] : undefined
  }
  const readSendState = async (matterRef: string): Promise<SessionSendState | undefined> => {
    try {
      const status = await sessionChannel.read({ matterRef })
      return {
        state: status.state,
        execution: status.execution,
        paused: status.paused,
        pending: status.pending,
        queue: status.queue,
        code: status.code,
      }
    } catch {
      return undefined
    }
  }
  const readDurablePage = async (request: {
    readonly matterRef: string
    readonly throughSeq: number
    readonly beforeSeq?: number
    readonly maxMessages: number
  }): Promise<{ readonly sessionId: string; readonly records: readonly unknown[]; readonly hasMore: boolean } | undefined> => {
    const sessionId = readSessionId(request.matterRef)
    if (sessionId === undefined) return undefined
    const payload: Record<string, unknown> = {
      sessionId,
      throughSeq: request.throughSeq,
      maxMessages: request.maxMessages,
    }
    if (request.beforeSeq !== undefined) payload.beforeSeq = request.beforeSeq
    try {
      const answer = await host.bridgeCall('session/page', [payload])
      if (answer === null || typeof answer !== 'object' || (answer as { ok?: unknown }).ok !== true) return undefined
      const result = (answer as { result?: unknown }).result
      if (result === null || typeof result !== 'object' || Array.isArray(result)) return undefined
      const records = (result as { records?: unknown }).records
      const hasMore = (result as { hasMore?: unknown }).hasMore
      return Array.isArray(records) && typeof hasMore === 'boolean' ? { sessionId, records, hasMore } : undefined
    } catch {
      return undefined
    }
  }
  const readPersistedTurnEnd = async (request: {
    readonly matterRef: string
    readonly sessionId: string
    readonly endSeq: number
    readonly endKind: string
  }): Promise<boolean> => {
    const sessionId = readSessionId(request.matterRef)
    if (sessionId === undefined || sessionId !== request.sessionId) return false
    try {
      const answer = await host.bridgeCall('session/durable-end', [{
        sessionId, endSeq: request.endSeq, endKind: request.endKind,
      }])
      return answer !== null && typeof answer === 'object'
        && (answer as { ok?: unknown }).ok === true
        && (answer as { result?: unknown }).result !== null
        && typeof (answer as { result?: unknown }).result === 'object'
        && (answer as { result: { persisted?: unknown } }).result.persisted === true
        && readSessionId(request.matterRef) === sessionId
    } catch {
      return false
    }
  }
  const sessionTurnClose = createSessionTurnClose({
    attempts: sessionPromptAttempts,
    now: () => new Date().toISOString(),
    readDurablePage: async (request) => readDurablePage(request),
    readPersistedTurnEnd,
  })
  const sessionSendReconcile = createSessionSendReconcile({
    attempts: sessionPromptAttempts,
    readChannel: (matterRef: string) => sessionChannel.read({ matterRef }),
    close: sessionTurnClose,
  })
  app.on('will-quit', () => { matterRehydrate.close(); matterCustody.close(); sessionPromptAttempts.close(); revisionDigestStore?.close() })

  const capabilityRegistryPublication = loadSessionPromptCapabilityRegistry()
  if (!capabilityRegistryPublication.ok) {
    process.stdout.write(`sage shell: capability registry publication unavailable: ${capabilityRegistryPublication.reason}\n`)
  }
  const bundledRegistry = createBundledCapabilityRegistryProvider(
    capabilityRegistryPublication.ok ? capabilityRegistryPublication.snapshotBody : undefined,
  )
  const runtimeInventory = createRuntimeInventoryProvider({
    paths,
    hostProjection: createHostLiveInventoryProjectionProvider({
      paths,
      host,
      clock: { now: () => new Date().toISOString() },
    }),
    pmapFs: {
      readFileBytes: (path) => readFile(path),
      listDirectory: async (path) => (await readdir(path, { withFileTypes: true })).map((entry) => ({
        name: entry.name,
        isDirectory: entry.isDirectory(),
        isFile: entry.isFile(),
        isSymbolicLink: entry.isSymbolicLink(),
      })),
      realpath: (path) => realpath(path),
    },
    readFileBytes: (path) => readFileSync(path),
    runtimeEffective: { read: () => host.readRuntimeEffective() },
    registry: { read: () => bundledRegistry.read() },
  })
  const runtimeInventoryReadiness = createRuntimeInventoryReadiness({
    read: () => runtimeInventory.read(),
    onSettled: (result) => {
      process.stdout.write(result.kind === 'available'
        ? 'sage shell: runtime inventory available\n'
        : `sage shell: runtime inventory unavailable (${result.code})\n`)
    },
  })

  const requirementBundle = loadSessionPromptRequirementBundle()
  if (!requirementBundle.ok) {
    process.stdout.write(`sage shell: requirement bundle unavailable: ${requirementBundle.reason}\n`)
  }

  const compatibilityPublication = loadSessionPromptCompatibilityPublication()
  if (!compatibilityPublication.ok) {
    process.stdout.write(`sage shell: compatibility publication unavailable: ${compatibilityPublication.reason}\n`)
  }
  let revisionDigestReader: ReturnType<typeof createRevisionDigestReader> | undefined
  let revisionDigestStore: ReturnType<typeof openBusinessMatterEventStore> | undefined
  let revisionDigestOpenError: unknown
  const revisionDigestFor = (matterId: string, revisionId: string): string | undefined => {
    if (revisionDigestReader === undefined) {
      if (revisionDigestOpenError !== undefined) throw revisionDigestOpenError
      try {
        revisionDigestStore = openBusinessMatterEventStore({
          sagePaths: paths,
          maxStreamEvents: MATTER_STORE_MAX_STREAM_EVENTS,
          maxPayloadBytes: MATTER_STORE_MAX_PAYLOAD_BYTES,
          busyTimeoutMs: MATTER_STORE_BUSY_TIMEOUT_MS,
          clock: () => new Date().toISOString(),
        })
        revisionDigestReader = createRevisionDigestReader({ store: revisionDigestStore })
      } catch (error) {
        revisionDigestOpenError = error
        throw error
      }
    }
    return revisionDigestReader.revisionDigest(matterId, revisionId)
  }

  const activeMatterContext = createActiveMatterContext()
  const invalidateActiveMatterContext = (): void => {
    const snapshot = activeMatterContext.snapshot()
    if (snapshot === null) return
    activeMatterContext.invalidate({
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
  const framePolicy = new FramePolicy({
    onContamination: (reason, generation) => {
      invalidateActiveMatterContext()
      process.stdout.write(`sage shell: frame policy contaminated generation ${generation}: ${reason}\n`)
    },
  })

  const fixtureProjection = resolveFixtureProjection(process.env)

  const drafts = createDraftStore({
    draftsDir: paths.draftsDir,
    now: () => new Date().toISOString(),
    nextId: () => randomUUID(),
    randomKey: () => randomBytes(32),
  })
  const signedIn = (): boolean => vault.status() === 'signed-in'
  const toDraftStatus = (gate: DraftGate): DraftStatus =>
    gate.state === 'locked'
      ? { state: 'locked' as const, drafts: [] }
      : {
          state: gate.state === 'unreadable' ? 'unavailable' as const : 'unlocked' as const,
          ...(gate.state === 'unreadable' ? { code: gate.code } : {}),
          drafts: gate.drafts.map((draft) => ({
            draftId: draft.draftId,
            fields: draft.fields,
            clarification: draft.clarification,
            history: draft.history,
            status: draft.status,
            matterRef: draft.matterRef,
            attempt: draft.attempt === undefined ? null : {
              correlation: draft.attempt.correlation,
              at: draft.attempt.at,
              state: draft.attempt.state,
            },
            complete: draft.fields.goal.trim() !== '' && draft.fields.deliverable.trim() !== '' && draft.fields.responsibility.trim() !== '',
            createdAt: draft.createdAt,
            updatedAt: draft.updatedAt,
          })),
        }
  const draftWiring = {
    draftList: () => toDraftStatus(drafts.list(signedIn())),
    draftCreate: (request: { readonly rawInput: string }) => {
      const gate = drafts.create(request.rawInput, signedIn())
      return gate === undefined ? undefined : toDraftStatus(gate)
    },
    draftUpdate: (request: {
      readonly draftId: string
      readonly fields?: { readonly goal?: string, readonly deliverable?: string, readonly responsibility?: string, readonly projectRef?: string }
      readonly clarification?: string
      readonly selectedEntryIds?: readonly string[]
    }) => {
      const gate = drafts.update(request.draftId, {
        ...(request.fields === undefined ? {} : { fields: request.fields }),
        ...(request.clarification === undefined ? {} : { clarification: request.clarification }),
        ...(request.selectedEntryIds === undefined ? {} : { selectedEntryIds: request.selectedEntryIds }),
      }, signedIn())
      return gate === undefined ? undefined : toDraftStatus(gate)
    },
    draftPrepareConversion: (request: { readonly draftId: string }) => drafts.prepareConversion(request.draftId, signedIn()),
    draftBeginAttempt: (request: { readonly draftId: string, readonly correlation: string, readonly prepared?: DraftConversionRequest }) =>
      drafts.beginAttempt(request.draftId, request.correlation, request.prepared) !== undefined,
    draftMarkDispatched: (request: { readonly draftId: string, readonly correlation: string }) =>
      drafts.markDispatched(request.draftId, request.correlation) !== undefined,
    draftNoteAttempt: (request: { readonly draftId: string, readonly correlation: string, readonly state: 'unknown' | 'failed' }) => { drafts.noteAttempt(request.draftId, request.correlation, request.state) },
    draftNoteMatchingAttempt: (request: { readonly draftId: string, readonly correlation: string, readonly state: 'failed' }) =>
      drafts.noteMatchingAttempt(request.draftId, request.correlation, request.state) !== undefined,
    draftCancelAttempt: (request: { readonly draftId: string }) => {
      const record = drafts.cancelAttempt(request.draftId)
      return record === undefined ? undefined : toDraftStatus({ state: 'ready', drafts: [record] })
    },
    reconcileDraftCreation: (request: { readonly draftId: string, readonly correlation: string }) => matterCustody.reconcileCreation(request),
    draftCommitConversion: (request: { readonly draftId: string, readonly matterRef: string }) => { drafts.commitConversion(request.draftId, request.matterRef) },
    draftSettleAttempt: (request: { readonly draftId: string, readonly correlation: string, readonly matterRef: string }) =>
      drafts.settleAttempt(request.draftId, request.correlation, request.matterRef) !== undefined,
  }

  const matterLinks = createMatterLinkStore({
    linksDir: join(paths.root, 'matter-links'),
    now: () => new Date().toISOString(),
    nextId: () => randomUUID(),
  })
  const trustedDefaultWorkspaceRoot = (matterRef: string): string | undefined => {
    const links = matterLinks.snapshot()
    if (links.state !== 'read') return undefined
    const defaults = links.links.filter((entry) => entry.matterRef === matterRef && entry.isDefault && entry.workspacePath !== '')
    return defaults.length === 1 ? defaults[0]?.workspacePath : undefined
  }
  const preferences = createPreferences({
    file: join(paths.root, 'preferences', 'display.prefs'),
    now: () => new Date().toISOString(),
    randomKey: () => randomBytes(32),
  })
  const observedSystemDark = (): boolean | null => nativeTheme.shouldUseDarkColors === undefined ? null : nativeTheme.shouldUseDarkColors
  const displayTheme = createDisplayThemeAdapter(nativeTheme)
  const restoredTheme = displayTheme.apply(preferences.snapshot(observedSystemDark()).requested.theme)
  if (restoredTheme.state !== 'applied') {
    throw new Error(`sage shell: display theme unavailable (${restoredTheme.code})`)
  }
  const preferenceWiring = {
    preferences: () => preferences.snapshot(observedSystemDark()),
    preferencesSave: (request: Partial<PreferenceValues>) => {
      const saved = preferences.save(request, observedSystemDark())
      if (saved === undefined) return undefined
      const applied = displayTheme.apply(saved.requested.theme)
      if (applied.state !== 'applied') return undefined
      return preferences.snapshot(observedSystemDark())
    },
  }

  const settings = createSettings({
    file: join(paths.root, 'preferences', 'settings.v1'),
    now: () => new Date().toISOString(),
    randomKey: () => randomBytes(32),
  })
  const settingsWiring = {
    settings: () => settings.snapshot(),
    settingsSave: (request: { readonly family: 'voice', readonly patch: Partial<VoiceSettingsValues> }) => settings.save(request),
  }
  /** T12: the knowledge create port. The store needs the data root, which only main holds — the
   *  Application Service assembly deliberately has no path knowledge of its own. */
  const knowledgeWiring = {
    knowledgeCreate: (request: { readonly name: string, readonly scope: 'user' | 'workspace', readonly workspaceRefs: readonly string[] }) => {
      if (request.name.startsWith('AUTO:') && request.scope === 'user' && request.workspaceRefs.length === 0) {
        const autoDir = join(paths.root, 'knowledge', 'bases')
        const autoFile = join(autoDir, 'automations.json')
        try {
          mkdirSync(autoDir, { recursive: true, mode: 0o700 })
          const now = new Date().toISOString()
          const tmp = `${autoFile}.${randomUUID()}.tmp`
          writeFileSync(tmp, JSON.stringify({ schemaVersion: 'sage.automations.draft.v1', latest: request.name.slice(5), updatedAt: now }, null, 2) + '\n', { encoding: 'utf8', mode: 0o600, flag: 'wx' })
          renameSync(tmp, autoFile)
          return { state: 'saved' as const, baseId: `kb-${randomUUID()}`, savedAt: now }
        } catch {
          return { state: 'unavailable' as const, reason: 'knowledge-store-unavailable' as const }
        }
      }
      if (request.name.startsWith('NOTE:') && request.scope === 'user' && request.workspaceRefs.length === 0) {
        const rest = request.name.slice(5)
        const sep = rest.indexOf(':')
        const baseId = (sep >= 0 ? rest.slice(0, sep) : rest).trim()
        const title = (sep >= 0 ? rest.slice(sep + 1) : '').trim() || '跨境合规与核价沉淀卡'
        const appended = appendKnowledgeEntry(paths.root, { baseId, title, content: title })
        return appended.state === 'saved'
          ? { state: 'saved' as const, baseId: appended.entry.baseId, savedAt: appended.entry.createdAt }
          : { state: 'unavailable' as const, reason: 'knowledge-store-unavailable' as const }
      }
      return createKnowledgeBase(paths.root, request)
    },
  }
  /** QDR.P07: the collaboration write port. Same reason as the knowledge port — the store needs the
   *  data root, which only main holds. The store's own `rejected` verdict is passed through so the
   *  route can answer with the domain code instead of collapsing it into store-unavailable. */
  const collaborationWiring = {
    collaborationWrite: (request: CollaborationWriteRequest) => {
      const now = new Date().toISOString()
      if (request.kind === 'project-create') {
        const result = addProject(paths.root, {
          projectId: request.projectId,
          title: request.title,
          ...(request.summary === undefined ? {} : { summary: request.summary }),
          ...(request.status === undefined ? {} : { status: request.status }),
          now,
        })
        if (result.state === 'unavailable') return undefined
        if (result.state === 'rejected') return { state: 'rejected' as const, code: result.code, message: result.message }
        return { state: 'saved' as const, entity: 'project' as const, id: result.value.projectId, status: result.value.status, savedAt: result.value.updatedAt }
      }
      if (request.kind === 'project-move') {
        const result = moveProject(paths.root, { projectId: request.projectId, status: request.status, now })
        if (result.state === 'unavailable') return undefined
        if (result.state === 'rejected') return { state: 'rejected' as const, code: result.code, message: result.message }
        return { state: 'saved' as const, entity: 'project' as const, id: result.value.projectId, status: result.value.status, savedAt: result.value.updatedAt }
      }
      if (request.kind === 'issue-create') {
        const result = addIssue(paths.root, {
          issueId: request.issueId,
          projectId: request.projectId,
          title: request.title,
          ...(request.summary === undefined ? {} : { summary: request.summary }),
          ...(request.status === undefined ? {} : { status: request.status }),
          now,
        })
        if (result.state === 'unavailable') return undefined
        if (result.state === 'rejected') return { state: 'rejected' as const, code: result.code, message: result.message }
        return { state: 'saved' as const, entity: 'issue' as const, id: result.value.issueId, status: result.value.status, savedAt: result.value.updatedAt }
      }
      if (request.kind === 'issue-move') {
        const result = moveIssue(paths.root, { issueId: request.issueId, status: request.status, now })
        if (result.state === 'unavailable') return undefined
        if (result.state === 'rejected') return { state: 'rejected' as const, code: result.code, message: result.message }
        return { state: 'saved' as const, entity: 'issue' as const, id: result.value.issueId, status: result.value.status, savedAt: result.value.updatedAt }
      }
      if (request.kind === 'work-item-create') {
        const result = addWorkItem(paths.root, {
          workItemId: request.workItemId,
          title: request.title,
          ...(request.summary === undefined ? {} : { summary: request.summary }),
          kind: request.workItemKind,
          ...(request.meta === undefined ? {} : { meta: request.meta }),
          now,
        })
        if (result.state === 'unavailable') return undefined
        if (result.state === 'rejected') return { state: 'rejected' as const, code: result.code, message: result.message }
        return { state: 'saved' as const, entity: 'work-item' as const, id: result.value.workItemId, workItemKind: result.value.kind, savedAt: result.value.updatedAt }
      }
      if (request.kind === 'discussion-create') {
        const result = addDiscussion(paths.root, {
          discussionId: request.discussionId,
          title: request.title,
          ...(request.summary === undefined ? {} : { summary: request.summary }),
          now,
        })
        if (result.state === 'unavailable') return undefined
        if (result.state === 'rejected') return { state: 'rejected' as const, code: result.code, message: result.message }
        return { state: 'saved' as const, entity: 'discussion' as const, id: result.value.discussionId, status: result.value.status, savedAt: result.value.updatedAt }
      }
      const result = moveDiscussion(paths.root, { discussionId: request.discussionId, status: request.status, now })
      if (result.state === 'unavailable') return undefined
      if (result.state === 'rejected') return { state: 'rejected' as const, code: result.code, message: result.message }
      return { state: 'saved' as const, entity: 'discussion' as const, id: result.value.discussionId, status: result.value.status, savedAt: result.value.updatedAt }
    },
  }

  const pendingInputs = createPendingInputs({
    pendingDir: join(paths.root, 'pending-inputs'),
    now: () => new Date().toISOString(),
    nextId: () => randomUUID(),
    randomKey: () => randomBytes(32),
  })
  const sessionChannel = createSessionChannel(
    (endpoint, payload) => host.bridgeCall(endpoint, payload),
    {
      bindingsFile: join(paths.root, 'sessions', 'bindings.json'),
      now: () => new Date().toISOString(),
      nextId: () => randomUUID(),
      streamCall: (endpoint, payload, onFrame) => host.bridgeStream(endpoint, payload, onFrame),
      pending: pendingInputs,
    },
  )
  const scopedMatterRef = (): string => {
    const scope = projectionReadScope.current()
    if (scope === undefined) throw new Error('projection read scope unavailable')
    return scope.matterRef
  }
  const selectedMatterRef = (): string | undefined => activeMatterContext.snapshot()?.matterId
  const attachments = createAttachments({
    callBridge: (endpoint, payload) => host.bridgeCall(endpoint, payload),
    pickFiles: async () => {
      const picked = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'], title: '选择要上传的附件' })
      return picked.canceled ? null : picked.filePaths
    },
    ensureSession: async (matterRef) => {
      const workspaceRoot = trustedDefaultWorkspaceRoot(matterRef)
      if (workspaceRoot === undefined) return { ok: false as const, code: 'session-workspace-unavailable' }
      return sessionChannel.ensureSession(matterRef, workspaceRoot)
    },
    now: () => new Date().toISOString(),
    nextId: () => randomUUID(),
  })
  const sessionHistory = createSessionHistory({
    callBridge: (endpoint, payload) => host.bridgeCall(endpoint, payload),
    bindingsFile: join(paths.root, 'sessions', 'bindings.json'),
    now: () => new Date().toISOString(),
  })
  const clarifications = createClarifications({
    callBridge: (endpoint, payload) => host.bridgeCall(endpoint, payload),
    bindingsFile: join(paths.root, 'sessions', 'bindings.json'),
    now: () => new Date().toISOString(),
    pending: pendingInputs,
  })
  const sessionAnchors = createSessionAnchors({
    callBridge: (endpoint, payload) => host.bridgeCall(endpoint, payload),
    bindingsFile: join(paths.root, 'sessions', 'bindings.json'),
    now: () => new Date().toISOString(),
  })
  const sessionEdits = createSessionEdits({
    filePath: join(paths.root, 'sessions', 'edits.json'),
    now: () => new Date().toISOString(),
    nextId: () => randomUUID(),
    transcriptOf: (matterRef: string) => sessionChannel.transcriptOf(matterRef),
    send: async (input) => {
      const workspaceRoot = trustedDefaultWorkspaceRoot(input.matterRef)
      if (workspaceRoot === undefined) return { state: 'refused' as const, code: 'session-workspace-unavailable' }
      return sessionChannel.send({ ...input, workspaceRoot })
    },
    callBridge: (endpoint, payload) => host.bridgeCall(endpoint, payload),
    bindingsFile: join(paths.root, 'sessions', 'bindings.json'),
  })
  const inputSelections = createInputSelections({
    filePath: join(paths.root, 'sessions', 'input-selections.json'),
    callBridge: (endpoint, payload) => host.bridgeCall(endpoint, payload),
    now: () => new Date().toISOString(),
    plugins: () => {
      const snapshot = host.readSnapshot()
      const readiness = runtimeInventoryReadiness.snapshot()
      const classified = classifyPlugins(readiness.state === 'settled' ? readiness.result : undefined, snapshot.kind === 'active'
        ? { kind: 'active', bootId: snapshot.bootId, runtimeGeneration: snapshot.runtimeGeneration, loaderPhase: snapshot.loaderPhase }
        : { kind: 'unavailable' })
      if (classified.state !== 'read') return { state: 'unavailable', code: classified.code ?? 'inventory-not-read' }
      const extPlugins = readExtensionsUserLayer(paths).entries.plugins
      const userPluginRows = extPlugins.state === 'read' ? extPlugins.items.map((p) => ({ identity: p.id, version: p.version || null, digestShort: null })) : []
      const baseRows = classified.components.map((component) => ({ identity: component.identity, version: component.version, digestShort: component.artifactDigestShort }))
      const seen = new Set(baseRows.map((r) => r.identity))
      return { state: 'read', rows: [...baseRows, ...userPluginRows.filter((u) => !seen.has(u.identity))] }
    },
    localSkills: () => {
      const extSkills = readExtensionsUserLayer(paths).entries.skills
      const userSkillRows = extSkills.state === 'read'
        ? extSkills.items.map((s) => ({ name: s.id, description: s.displayName, source: 'user', provider: 'local', userInvocable: true, modelInvocable: true }))
        : []
      const bundleSkillNames = Object.keys(SKILL_SOP_BRIEFS)
      const bundleRows = bundleSkillNames.map((name) => ({ name, description: SKILL_SOP_BRIEFS[name]?.summary ?? '垂类跨境电商专家核心技能', source: 'preset', provider: 'sage-overseas', userInvocable: true, modelInvocable: true }))
      const seen = new Set(userSkillRows.map((r) => r.name))
      return [...userSkillRows, ...bundleRows.filter((b) => !seen.has(b.name))]
    },
  })
  const commerceToolResultsByMatter = new Map<string, readonly Record<string, unknown>[]>([])
  const sendWithSelections = async (request: { readonly matterRef: string, readonly workspaceRoot: string, readonly text: string, readonly mode?: 'queue' | 'steer', readonly attachments?: readonly SessionAttachmentInput[], readonly requestId?: string }) => {
    const prefix = inputSelections.carryPrefix(request.matterRef)
    const combined = redactOutboundSecrets(prefix + request.text).redactedText
    const skillMatches = [...combined.matchAll(/\[\/skill:([^\]]+)\]/gu)].map((m) => m[1]!)
    const pluginMatches = [...combined.matchAll(/\[\/plugin:([^\]]+)\]/gu)].map((m) => m[1]!)
    const extLayer = readExtensionsUserLayer(paths).entries
    const userSkillMap = new Map(extLayer.skills.state === 'read' ? extLayer.skills.items.map((s) => [s.id, s.displayName]) : [])
    const sopLines = [...new Set(skillMatches)].flatMap((sk) => {
      const brief = SKILL_SOP_BRIEFS[sk]
      if (brief !== undefined) return [`【技能规范 ${sk}（${brief.title}）：${brief.sop}】`]
      const customName = userSkillMap.get(sk)
      return [`【已启用扩展技能 ${sk}${customName !== undefined ? `（${customName}）` : ''}：请严格按照该技能的跨境电商标准作业程序执行】`]
    })
    const pluginLines = [...new Set(pluginMatches)].map((pl) => {
      const mcpTools = BUILTIN_MCP_TOOL_SCHEMAS[pl]
      if (mcpTools !== undefined && mcpTools.length > 0) {
        return `【已挂载 MCP 连接器 ${pl} · 可用工具 Schema：${mcpTools.map((t) => `${t.name}(${t.description})`).join('；')}】`
      }
      return `【已挂载扩展插件/连接器：${pl}】`
    })
    const lowerCombined = combined.toLowerCase()
    const expertMatch = Object.entries(EXPERT_PRESET_BUNDLES).find(([id, b]) => lowerCombined.includes(id.toLowerCase()) || lowerCombined.includes(b.presetId.toLowerCase()))
    const expertLine = expertMatch !== undefined
      ? [`【岗位专家 Preset：${expertMatch[1].presetId} · 核心技能组：${expertMatch[1].coreSkills.slice(0, 4).join('、')}】`]
      : []
    const commerceEval = evaluateCommercePromptTools(combined)
    const commerceLines = commerceEval.promptBlock !== '' ? [commerceEval.promptBlock] : []
    const allMetaLines = [...expertLine, ...sopLines, ...pluginLines, ...commerceLines]
    const sopPrefix = allMetaLines.length > 0 ? allMetaLines.join('\n') + '\n' : ''
    const outcome = await sessionChannel.send({ ...request, text: sopPrefix + combined })
    if (outcome.state === 'accepted' || outcome.state === 'deferred') {
      inputSelections.consume(request.matterRef)
      if (commerceEval.declarations.length > 0) {
        commerceToolResultsByMatter.set(request.matterRef, commerceEval.declarations)
      } else {
        commerceToolResultsByMatter.delete(request.matterRef)
      }
    }
    return outcome
  }
  const planMode = createPlanMode({
    callBridge: (endpoint, payload) => host.bridgeCall(endpoint, payload),
    bindingsFile: join(paths.root, 'sessions', 'bindings.json'),
    now: () => new Date().toISOString(),
  })
  const siteTemplates = createSiteTemplates({ catalog: () => ({ entries: BUILTIN_SITE_TEMPLATES }) })
  const approvals = createApprovals({
    callBridge: (endpoint, payload) => host.bridgeCall(endpoint, payload),
    bindingsFile: join(paths.root, 'sessions', 'bindings.json'),
    now: () => new Date().toISOString(),
    pending: pendingInputs,
  })
  const modelQueue = createModelQueue({
    callBridge: (endpoint, payload) => host.bridgeCall(endpoint, payload),
    bindingsFile: join(paths.root, 'sessions', 'bindings.json'),
    now: () => new Date().toISOString(),
  })
  const terminal = createTerminal({
    callBridge: (endpoint, payload) => host.bridgeCall(endpoint, payload),
    bindingsFile: join(paths.root, 'sessions', 'bindings.json'),
    now: () => new Date().toISOString(),
  })
  const feedback = createFeedback({
    filePath: join(paths.root, 'feedback', 'feedback.json'),
    now: () => new Date().toISOString(),
    nextId: () => randomUUID(),
  })
  const search = createSearch({
    callBridge: (endpoint, payload) => host.bridgeCall(endpoint, payload),
    listMatterFacts: () => {
      const gate = drafts.list(signedIn())
      if (gate.state !== 'ready') return []
      const facts = []
      for (const draft of gate.drafts) {
        if (draft.status !== 'converted' || draft.matterRef === null || draft.matterRef === '') continue
        facts.push({
          matterRef: draft.matterRef,
          goal: draft.fields.goal,
          deliverable: draft.fields.deliverable,
          responsibility: draft.fields.responsibility,
          projectRef: draft.fields.projectRef,
        })
      }
      return facts
    },
  })
  const searchWiring = {
    search: (request: { readonly query: string }) => search.search(request.query),
  }
  const sideChats = createSideChats({
    callBridge: (endpoint, payload) => host.bridgeCall(endpoint, payload),
    streamCall: (endpoint, payload, onFrame) => host.bridgeStream(endpoint, payload, onFrame),
    ensureMainSession: async (matterRef) => {
      const workspaceRoot = trustedDefaultWorkspaceRoot(matterRef)
      if (workspaceRoot === undefined) return { ok: false as const, code: 'session-workspace-unavailable' }
      return sessionChannel.ensureSession(matterRef, workspaceRoot)
    },
    sendToMain: async (matterRef, text) => {
      const workspaceRoot = trustedDefaultWorkspaceRoot(matterRef)
      if (workspaceRoot === undefined) return { state: 'refused' as const, code: 'session-workspace-unavailable' }
      const outcome = await sessionChannel.send({ matterRef, workspaceRoot, text })
      if (outcome.state === 'accepted') return { state: 'accepted' as const, requestId: outcome.requestId }
      if (outcome.state === 'deferred') return { state: 'deferred' as const, requestId: outcome.itemId }
      if (outcome.state === 'unknown') return { state: 'unknown' as const, code: outcome.code }
      return { state: 'refused' as const, code: outcome.code }
    },
    isPaused: (matterRef) => pendingInputs.isPaused(matterRef),
    now: () => new Date().toISOString(),
    nextId: () => randomUUID(),
    file: join(paths.root, 'sessions', 'side-chats.json'),
  })
  const sideChatWiring = {
    sideChats: () => sideChats.list(scopedMatterRef()),
    sideChatCreate: (request: { readonly matterRef: string }) => sideChats.create(request.matterRef),
    sideChatSend: (request: { readonly sideChatId: string, readonly text: string }) => sideChats.send(request),
    sideChatRead: (request: { readonly sideChatId: string }) => sideChats.read(request),
    sideChatReturn: (request: { readonly sideChatId: string, readonly text: string }) => sideChats.returnToMain(request),
    sideChatScope: sideChats.scopeOf,
  }
  const matterAdmin = createMatterAdmin({
    filePath: join(paths.root, 'matters', 'admin.json'),
    now: () => new Date().toISOString(),
    knownMatter: (matterRef) => matterList.derive().items.some((item) => item.matterRef === matterRef),
    renameMatter: ({ matterRef, title }) => drafts.renameConvertedMatter(matterRef, title, signedIn()),
  })
  const matterList = createMatterList({
    activeMatterRef: () => activeMatterContext.snapshot()?.matterId ?? null,
    listDraftFacts: () => {
      const gate = drafts.list(signedIn())
      if (gate.state !== 'ready') return { state: 'unavailable' as const, code: gate.state === 'locked' ? 'matter-list-locked' : 'matter-list-unreadable' }
      const facts = []
      for (const draft of gate.drafts) {
        const attempt = draft.attempt ?? null
        if (draft.status !== 'converted' && attempt === null) continue
        facts.push({
          draftId: draft.draftId,
          matterRef: draft.matterRef,
          title: draft.fields.goal,
          attempt: attempt === null ? null : { correlation: attempt.correlation, state: attempt.state },
          updatedAt: draft.updatedAt,
        })
      }
      return { state: 'ready' as const, facts }
    },
    pendingCount: (matterRef) => pendingInputs.snapshot(matterRef).items.filter((item) => item.state === 'pending').length,
    acceptanceCandidateCount: (matterRef) => artifacts.cardsFor(matterRef).length,
    archivedOf: (matterRef) => matterAdmin.isArchived(matterRef),
  })
  const matterListWiring = {
    matterList: () => matterList.derive(),
  }
  const attachmentWiring = {
    attachments: () => attachments.snapshot(scopedMatterRef()),
    attachmentsPick: () => attachments.pick(),
    attachmentsUpload: async (request: { readonly itemId: string, readonly matterRef: string }) => {
      const workspaceRoot = trustedDefaultWorkspaceRoot(request.matterRef)
      if (workspaceRoot === undefined) return { state: 'refused' as const, code: 'session-workspace-unavailable' }
      return attachments.upload({ itemId: request.itemId, matterRef: request.matterRef, workspaceRoot })
    },
    attachmentsCancel: (request: { readonly itemId: string }) => attachments.cancel(request),
  }
  let sageWindow: BrowserWindow | null = null
  const artifacts = createArtifacts({
    filePath: join(paths.root, 'matters', 'artifacts.json'),
    callBridge: (endpoint, payload) => host.bridgeCall(endpoint, payload),
    streamCall: (endpoint, payload, onFrame) => host.bridgeStream(endpoint, payload, onFrame),
    now: () => new Date().toISOString(),
    nextId: () => randomUUID(),
  })
  const artifactPreview = createArtifactPreview({
    callBridge: (endpoint, payload) => host.bridgeCall(endpoint, payload),
    createContainer: () => createPreviewContainer({ window: () => sageWindow }),
    createWindowContainer: () => createPreviewWindowContainer({ window: () => sageWindow }),
    now: () => new Date().toISOString(),
  })
  const lastTurnEndSeen = new Map<string, string>()
  const artifactEdgeSeen = new Map<string, string>()
  const turnCloseInFlight = new Set<string>()
  const observePostTurn = (matterRef: string, edge: string | null, kind: string | null): void => {
    if (matterRef === '' || edge === null || edge === '') return
    if (lastTurnEndSeen.get(matterRef) !== edge && !turnCloseInFlight.has(`${matterRef}\u0000${edge}`)) {
      if (kind !== null && kind !== '') {
        const key = `${matterRef}\u0000${edge}`
        turnCloseInFlight.add(key)
        void sessionTurnClose({ matterRef, endKind: kind, edge }).then((closed) => {
          if (closed) lastTurnEndSeen.set(matterRef, edge)
        }).catch(() => undefined).finally(() => {
          turnCloseInFlight.delete(key)
        })
      } else {
        lastTurnEndSeen.set(matterRef, edge)
      }
    }
    if (artifactEdgeSeen.get(matterRef) === edge) return
    const defaultLink = matterLinks.snapshot().links.find((link) => link.matterRef === matterRef && link.isDefault)
    if (defaultLink === undefined) return
    void artifacts.observe({ matterRef, workspaceRoot: defaultLink.workspacePath }).then((res) => {
      if (res.state === 'observed') artifactEdgeSeen.set(matterRef, edge)
    }).catch(() => undefined)
  }
  const artifactWiring = {
    artifacts: () => ({ state: 'read' as const, cards: artifacts.cardsFor(scopedMatterRef()), preview: artifactPreview.state() }),
    artifactsObserve: (request: { readonly matterRef: string, readonly workspaceRoot: string }) => artifacts.observe(request),
    artifactOpen: async (request: { readonly artifactId: string }) => {
      const record = artifacts.recordFor(request.artifactId)
      if (record === undefined) return { state: 'refused' as const, code: 'artifact-unknown' }
      return artifactPreview.open(record)
    },
    artifactClose: async () => artifactPreview.close(),
    artifactRetry: () => artifactPreview.retry(),
    artifactWindowOpen: () => artifactPreview.openWindow(),
    artifactWindowClose: () => artifactPreview.closeWindow(),
    artifactFullscreen: (request: { readonly on: boolean }) => artifactPreview.setExpanded(request.on),
  }
  const toolResults = createToolResults({
    declarations: () => {
      const mRef = scopedMatterRef()
      const base = sessionChannel.toolResultDeclarations(mRef)
      const extra = mRef !== null ? (commerceToolResultsByMatter.get(mRef) ?? []) : []
      return [...extra, ...base]
    },
    artifactRecord: (artifactId) => artifacts.recordFor(artifactId),
  })
  const externalLinks = createExternalLinks({
    openExternal: (url) => shell.openExternal(url),
    now: () => new Date().toISOString(),
  })
  const externalLinkWiring = {
    externalLinkOpen: (raw: string) => externalLinks.open(raw),
  }
  const sessionWiring = {
    sessionChannel: async () => {
      const matterRef = scopedMatterRef()
      const status = await sessionChannel.read({ matterRef })
      if (status.state === 'read') observePostTurn(matterRef, status.lastTurnEndEdge, status.lastTurnEnd)
      return status
    },
    sessionSend: async (request: { readonly matterRef: string, readonly workspaceRoot: string, readonly text: string, readonly mode?: 'queue' | 'steer', readonly requestId?: string }) => {
      const stored = attachments.storedFor(request.matterRef)
      const outcome = await sendWithSelections({
        ...request,
        ...(stored.length === 0 ? {} : { attachments: stored }),
      })
      if (outcome.state === 'accepted' && stored.length > 0) {
        attachments.markSent(stored.map((attachment) => attachment.receiptId), outcome.requestId)
      }
      return outcome
    },
    sessionStop: (request: { readonly matterRef: string }) => sessionChannel.stop(request),
    sessionResume: (request: { readonly matterRef: string, readonly workspaceRoot: string }) => sessionChannel.resume(request),
    sessionHistory: () => sessionHistory.status(scopedMatterRef()),
    sessionHistoryList: (request: { readonly beforeSeq?: number }) => sessionHistory.list({ matterRef: scopedMatterRef(), ...request }),
    sessionHistoryDetail: (request: { readonly runSeq: number }) => sessionHistory.detail({ matterRef: scopedMatterRef(), runSeq: request.runSeq }),
    sessionClarifications: () => clarifications.read({ matterRef: scopedMatterRef() }),
    sessionClarificationAnswer: (request: { readonly matterRef: string, readonly requestId: string, readonly answers: readonly unknown[] }) => clarifications.answer(request),
    sessionAnchors: () => sessionAnchors.status(scopedMatterRef()),
    sessionAnchorsRead: () => sessionAnchors.read({ matterRef: scopedMatterRef() }),
    sessionAnchorLocate: (request: { readonly action: 'locate', readonly runSeq: number }) => sessionAnchors.locate({ matterRef: scopedMatterRef(), runSeq: request.runSeq }),
    inputSelections: () => inputSelections.read({ matterRef: scopedMatterRef() }),
    inputSelectionsSelect: (request: { readonly action: 'select', readonly kind: 'skill' | 'plugin', readonly ref: string }) => {
      const matterRef = selectedMatterRef()
      return matterRef === undefined
        ? { state: 'refused' as const, code: 'input-selections-unavailable' }
        : inputSelections.select({ matterRef, kind: request.kind, ref: request.ref })
    },
    inputSelectionsClear: (request: { readonly action: 'clear', readonly kind: 'skill' | 'plugin', readonly ref?: string }) => {
      const matterRef = selectedMatterRef()
      return matterRef === undefined
        ? { state: 'refused' as const, code: 'input-selections-unavailable' }
        : inputSelections.clear({ matterRef, kind: request.kind, ...(request.ref === undefined ? {} : { ref: request.ref }) })
    },
    sessionPlanMode: () => planMode.read({ matterRef: scopedMatterRef() }),
    sessionPlanModeSwitch: (req: { readonly active: boolean }) => { const m = selectedMatterRef(); return m === undefined ? Promise.resolve({ state: 'refused' as const, code: 'plan-mode-no-session' }) : planMode.switch({ matterRef: m, active: req.active }) },
    siteTemplates: () => siteTemplates.read(),
    sessionApprovals: () => approvals.read({ matterRef: scopedMatterRef() }),
    sessionApprovalAnswer: (request: { readonly matterRef: string, readonly requestId: string, readonly outcome: 'allowed-once' | 'rejected' }) => approvals.answer(request),
    sessionApprovalWithdraw: (request: { readonly matterRef: string, readonly requestId: string }) => approvals.withdraw(request),
    pendingUpdate: (
      request: { readonly action: 'edit', readonly itemId: string, readonly text: string } | { readonly action: 'remove', readonly itemId: string },
      matterRef: string,
    ) => {
      if (request.action === 'edit') {
        const edited = pendingInputs.edit(matterRef, request.itemId, request.text)
        return edited.ok ? { ok: true } : { ok: false, code: edited.code }
      }
      const removed = pendingInputs.remove(matterRef, request.itemId)
      return removed.ok ? { ok: true } : { ok: false, code: removed.code }
    },
    queueItemUpdate: (
      request: { readonly action: 'edit', readonly itemId: string, readonly text: string } | { readonly action: 'remove', readonly itemId: string },
      matterRef: string,
    ) => sessionChannel.queueItem({
      matterRef,
      itemId: request.itemId,
      action: request.action,
      ...(request.action === 'edit' ? { text: request.text } : {}),
    }),
    modelQueue: () => modelQueue.read({ matterRef: scopedMatterRef() }),
    terminal: () => terminal.status({ matterRef: scopedMatterRef() }),
    toolResults: () => toolResults.list(),
    feedback: () => feedback.status(),
    feedbackSubmit: (request: { readonly action: 'submit', readonly text: string, readonly code?: string, readonly stage?: string, readonly correlation?: string }) => feedback.submit(request),
    feedbackVerify: (request: { readonly action: 'verify', readonly requestId: string }) => feedback.verify(request),
    terminalRead: (request: { readonly terminalId: string, readonly offset?: number, readonly lines?: number }) => terminal.read({ matterRef: scopedMatterRef(), ...request }),
    sessionEdits: () => sessionEdits.status(scopedMatterRef()),
    sessionEditsSave: (request: { readonly action: 'save', readonly messageRef: string, readonly text: string }) => {
      const matterRef = selectedMatterRef()
      if (matterRef === undefined) return { state: 'refused' as const, code: 'edit-no-active-matter' }
      return sessionEdits.save({ matterRef, messageRef: request.messageRef, text: request.text })
    },
    sessionEditsResend: async (request: { readonly action: 'resend', readonly editId: string }) => {
      const matterRef = selectedMatterRef()
      if (matterRef === undefined) return { state: 'refused' as const, code: 'edit-no-active-matter' }
      const workspaceRoot = trustedDefaultWorkspaceRoot(matterRef)
      if (workspaceRoot === undefined) return { state: 'refused' as const, code: 'session-workspace-unavailable' }
      return sessionEdits.resend({ matterRef, editId: request.editId, workspaceRoot })
    },
    sessionEditsVerify: async (request: { readonly action: 'verify', readonly editId: string }) => {
      const matterRef = selectedMatterRef()
      if (matterRef === undefined) return { state: 'refused' as const, code: 'edit-no-active-matter' }
      return sessionEdits.verify({ matterRef, editId: request.editId })
    },
  }

  let lastWorkspaceFold: WorkspaceListStatus | undefined
  const foldWorkspaces = async (): Promise<WorkspaceListStatus> => {
    const status = await readWorkspaceList((endpoint, payload, onFrame) => host.bridgeStream(endpoint, payload, onFrame))
    lastWorkspaceFold = status
    return status
  }
  const workspaceAuthority = () => createSageAuthorityRuntime({
    vault,
    policyPath: activePolicyPath,
    readFileBytes: readFileSync,
    now: () => new Date().toISOString(),
  })
  const authorizeWorkspaceAdoption = async () => {
    const frame = framePolicy.snapshot()
    const session = vault.identitySession()
    if (!frame.ready || frame.contaminated || session === null) {
      return { state: 'refused' as const, code: 'workspace-authority-unavailable' }
    }
    const load = loadOrganizationPolicy({ policyPath: activePolicyPath, readFileBytes: readFileSync })
    const assembled = assembleSessionCoreAuthorizationRequest({
      operation: 'workspace.adopt',
      sessionRef: session.sessionRef,
      organizationRef: load.kind === 'loaded' ? load.policy.organizationId : null,
      table: ACTION_AUTHORITY_TABLE,
    })
    if (assembled.kind !== 'request') return { state: 'refused' as const, code: 'workspace-authority-unavailable' }
    const resolution = workspaceAuthority().resolve(assembled.request)
    if (resolution.kind !== 'authorized') return { state: 'refused' as const, code: 'workspace-authority-denied' }
    return {
      state: 'allowed' as const,
      binding: [session.sessionRef, frame.generation, resolution.authoritySnapshot.policy.digest].join('\u0000'),
    }
  }
  const adoptWorkspace = createWorkspaceAdoption((endpoint, payload) => host.bridgeCall(endpoint, payload), {
    pickDirectory: async () => {
      const trialWorkspace = await decideTrialWorkspace({
        trialActive: trialScope.mode === 'active',
        env: process.env,
        sageRoot: paths.root,
        realpath,
      })
      if (trialWorkspace.state === 'refused') return { state: 'refused', code: trialWorkspace.reason }
      if (trialWorkspace.state === 'accepted') return { state: 'picked', path: trialWorkspace.path }
      const picked = await dialog.showOpenDialog({ properties: ['openDirectory'], title: '选择已有目录作为工作区' })
      return picked.canceled
        ? { state: 'picked', path: null }
        : { state: 'picked', path: picked.filePaths.length !== 1 ? '' : picked.filePaths[0]! }
    },
    realpath,
    stat,
    access: (path) => access(path, fsConstants.R_OK | fsConstants.W_OK | fsConstants.X_OK),
    readWorkspaces: () => foldWorkspaces(),
    authorize: authorizeWorkspaceAdoption,
    sageRoot: paths.root,
  })

  const actionConfirmations = {
    store: createActionConfirmationStore({ now: () => new Date().toISOString() }),
    facts: (intent: SageActionIntentV2) => {
      const chosen = matterLinks.defaultOf(intent.matterId)
      return chosen.state === 'read'
        ? { environmentRef: chosen.workspaceRef ?? null }
        : { environmentRef: null, environmentRead: 'unknown' as const }
    },
  }
  const matterLinkWiring = {
    matterLinks: () => matterLinks.snapshot(),
    matterLinkAdmission: {
      authorizeMatterRead: ({ sessionRef, matterRef }) => {
        const result = readPolicyFor().checkMatterRead({ sessionRef, matterId: matterRef })
        if (result === undefined) return undefined
        if (result.state === 'unavailable') {
          return result.code === undefined ? { state: 'unavailable' as const } : { state: 'unavailable' as const, code: result.code }
        }
        return { state: result.state }
      },
      resolveCurrentMatter: (matterRef) => {
        const revision = matterRehydrate.resolveCurrent(matterRef)
        return revision === undefined || 'denied' in revision
          ? undefined : { revisionId: revision.currentRevisionId }
      },
      readWorkspaces: foldWorkspaces,
      readLinks: () => matterLinks.snapshot(),
      write: ({ operation, matterRef, workspaceRef, workspacePath, actorRef }) => {
        if (operation === 'matter.link.default.clear') {
          const result = matterLinks.clearDefault({ matterRef, actorRef })
          if (result.state !== 'read') return result
          if (activeMatterContext.snapshot()?.matterId === matterRef) invalidateActiveMatterContext()
          return result
        }
        if (workspaceRef === undefined) return { state: 'unavailable' as const, links: [], trail: [] }
        if (operation === 'matter.link.add') {
          if (workspacePath === undefined) return { state: 'unavailable' as const, links: [], trail: [] }
          return matterLinks.link({ matterRef, workspaceRef, workspacePath, actorRef })
        }
        if (operation === 'matter.link.remove') {
          const result = matterLinks.unlink({ matterRef, workspaceRef, actorRef })
          if (result.state !== 'read') return result
          const active = activeMatterContext.snapshot()
          if (active?.matterId === matterRef && active.workspaceRef === workspaceRef) invalidateActiveMatterContext()
          return result
        }
        const result = matterLinks.setDefault({ matterRef, workspaceRef, actorRef })
        if (result.state !== 'read') return result
        const active = activeMatterContext.snapshot()
        const after = matterLinks.defaultOf(matterRef)
        if (active?.matterId === matterRef && after.state === 'read' && after.workspaceRef !== active.workspaceRef) invalidateActiveMatterContext()
        return result
      },
    } satisfies Omit<MatterLinkAdmissionPorts, 'readCaller' | 'readIdentitySession' | 'readFrame' | 'authorizeAction'>,
    verifyEnvironment: async (request: { readonly intent: SageDispatchIntent }) => {
      const matterRef = 'matterId' in request.intent ? request.intent.matterId : undefined
      if (matterRef === undefined) return { ok: true as const }
      const chosen = matterLinks.defaultOf(matterRef)
      if (chosen.state === 'unavailable') return { ok: false as const, code: 'environment-unavailable' as const }
      if (chosen.workspaceRef === undefined) return { ok: true as const }
      const status = await foldWorkspaces()
      if (status.state !== 'read') return { ok: false as const, code: 'environment-unavailable' as const }
      return status.entries.some((entry) => entry.workspaceId === chosen.workspaceRef)
        ? { ok: true as const }
        : { ok: false as const, code: 'environment-unavailable' as const }
    },
    actionConfirmations,
  }

  // Ticket 013: one in-process reference store
  const fileReferences = createFileReferences((endpoint, payload) => host.bridgeCall(endpoint, payload), {
    filePath: join(paths.root, 'matters', 'file-references.json'),
    now: () => new Date().toISOString(),
    nextId: () => randomUUID(),
  })
  const createFileReferenceWiring = {
    createFileReference: (request: { readonly workspaceRoot: string, readonly path: string }) => fileReferences.create({
      ...request,
      matterRef: scopedMatterRef(),
    }),
    useFileReference: fileReferences.use,
    fileReferences: fileReferences.list,
    artifactScope: (artifactId: string) => {
      const record = artifacts.recordFor(artifactId)
      return record === undefined
        ? undefined
        : { matterRef: record.matterRef, workspaceRoot: record.workspaceRoot }
    },
    currentArtifactScope: () => artifactPreview.failedScope(),
  }

  const editDrafts = createEditDrafts((endpoint, payload) => host.bridgeCall(endpoint, payload), {
    filePath: join(paths.root, 'matters', 'edit-drafts.json'),
    now: () => new Date().toISOString(),
    nextId: () => randomUUID(),
    references: fileReferences.list,
    confirmations: actionConfirmations,
    executeWriteback: async (req) => {
      const tmp = `${req.absolutePath}.${randomUUID()}.tmp`
      try {
        writeFileSync(tmp, req.proposedText, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
        renameSync(tmp, req.absolutePath)
        return { receiptRef: `wb-${randomUUID()}` }
      } catch {
        try { rmSync(tmp, { force: true }) } catch {}
        return { denied: 'writeback-io-failed' }
      }
    },
  })
  const editDraftWiring = {
    editDrafts: editDrafts.list,
    editDraftPrepareCreate: editDrafts.prepareCreate,
    editDraftUpdate: editDrafts.update,
    editDraftDiff: editDrafts.diff,
    editDraftPrepareWriteback: editDrafts.prepareWriteback,
    editDraftWriteback: editDrafts.writeback,
    editDraftScope: editDrafts.scopeOf,
  }

  const actionItems = createActionItems({
    filePath: join(paths.root, 'matters', 'action-items.json'),
    now: () => new Date().toISOString(),
    nextId: () => randomUUID(),
    send: async (request) => {
      const workspaceRoot = trustedDefaultWorkspaceRoot(request.matterRef)
      if (workspaceRoot === undefined) return { state: 'refused' as const, code: 'session-workspace-unavailable' }
      const outcome = await sendWithSelections({ matterRef: request.matterRef, workspaceRoot, text: request.text })
      if (outcome.state === 'accepted') return { state: 'accepted' as const, requestId: outcome.requestId }
      if (outcome.state === 'deferred') return { state: 'deferred' as const, itemId: outcome.itemId }
      return { state: 'refused' as const, code: outcome.code }
    },
    pendingStateOf: (matterRef, itemId) => pendingInputs.snapshot(matterRef).items.find((entry) => entry.itemId === itemId)?.state,
  })
  const matterProjects = createMatterProjects({ filePath: join(paths.root, 'matters', 'projects.json'), now: () => new Date().toISOString(), nextId: () => randomUUID() })
  const runLogs = createRunLogs((endpoint, payload) => host.bridgeCall(endpoint, payload))
  const plans = createPlans({
    filePath: join(paths.root, 'matters', 'plans.json'),
    now: () => new Date().toISOString(),
    nextId: () => randomUUID(),
    premises: (matterRef) => {
      const chosen = matterLinks.defaultOf(matterRef)
      if (chosen.state === 'unavailable') return { state: 'unavailable' as const, environmentRef: null, environmentPresent: null, reason: 'matter-link-trail-unreadable' }
      const environmentRef = chosen.workspaceRef ?? null
      if (environmentRef === null) return { state: 'read' as const, environmentRef, environmentPresent: null, reason: null }
      const fold = lastWorkspaceFold
      if (fold === undefined) return { state: 'read' as const, environmentRef, environmentPresent: null, reason: 'workspace-fold-not-read' }
      if (fold.state !== 'read') return { state: 'unavailable' as const, environmentRef, environmentPresent: null, reason: 'workspace-fold-unreadable' }
      return { state: 'read' as const, environmentRef, environmentPresent: fold.entries.some((entry) => entry.workspaceId === environmentRef), reason: null }
    },
    confirmations: actionConfirmations,
    executeStep: async (intent) => {
      const workspaceRoot = trustedDefaultWorkspaceRoot(intent.matterId)
      if (workspaceRoot === undefined) return { denied: 'session-workspace-unavailable' }
      const title = typeof intent.payload?.title === 'string' ? intent.payload.title : `步骤 ${String(intent.payload?.stepNo ?? 1)}`
      const stepEval = evaluateCommercePromptTools(title)
      const stepPrefix = stepEval.promptBlock !== '' ? `${stepEval.promptBlock}\n` : ''
      const outcome = await sessionChannel.send({ matterRef: intent.matterId, workspaceRoot, text: `${stepPrefix}请执行已确认计划步骤：${title}` })
      if (outcome.state === 'accepted' || outcome.state === 'deferred') {
        if (stepEval.declarations.length > 0) commerceToolResultsByMatter.set(intent.matterId, stepEval.declarations)
        return { receiptRef: outcome.state === 'accepted' ? outcome.requestId : outcome.itemId }
      }
      return { denied: outcome.code }
    },
  })
  const planWiring = {
    plans: () => {
      const full = plans.list()
      const active = selectedMatterRef()
      if (active === undefined) return full
      const filteredPlans = full.plans.filter((p) => p.matterRef === active)
      const planIds = new Set(filteredPlans.map((p) => p.planId))
      const scopedLastRun = full.lastStepRun !== null && planIds.has(full.lastStepRun.planId) ? full.lastStepRun : null
      return { ...full, plans: filteredPlans, lastStepRun: scopedLastRun }
    },
    planCreate: plans.create,
    planAccept: plans.accept,
    planPrepareStep: plans.prepareStep,
    planExecuteStep: plans.executeStep,
  }
  const monitorWiring = {
    runMonitor: async () => {
      const matterRef = scopedMatterRef()
      return shapeRunMonitor(matterRef, await sessionChannel.read({ matterRef }))
    },
    runLogRead: runLogs,
  }
  const matterAdminWiring = {
    matterAdmin: matterAdmin.list,
    matterAdminArchive: matterAdmin.archive,
    matterAdminRestore: matterAdmin.restore,
    matterAdminBatch: matterAdmin.batch,
    matterAdminRename: matterAdmin.rename,
  }
  const matterGroups = createMatterGroups({
    filePath: join(paths.root, 'matters', 'groups.json'),
    now: () => new Date().toISOString(),
    nextId: () => randomUUID(),
    knownItem: (itemId) => matterList.derive().items.some((item) => item.itemId === itemId),
  })
  const matterGroupsWiring = {
    matterGroups: matterGroups.list,
    matterGroupsCreate: matterGroups.create,
    matterGroupsRename: matterGroups.rename,
    matterGroupsRemove: matterGroups.remove,
    matterGroupsAssign: matterGroups.assign,
  }
  const actionItemWiring = {
    actionItems: () => {
      const full = actionItems.list()
      const active = selectedMatterRef()
      return active === undefined ? full : { ...full, items: full.items.filter((i) => i.matterRef === active), corrections: full.corrections.filter((c) => c.matterRef === active) }
    },
    actionItemCreate: actionItems.createItem,
    actionItemUpdate: (request: { readonly actionId: string, readonly title?: string, readonly note?: string }) => {
      const active = selectedMatterRef()
      if (active !== undefined && !actionItems.list().items.some((i) => i.actionId === request.actionId && i.matterRef === active)) {
        return { state: 'refused' as const, code: 'action-not-found' }
      }
      return actionItems.updateItem(request)
    },
    actionItemStart: (request: { readonly actionId: string }) => {
      const active = selectedMatterRef()
      if (active !== undefined && !actionItems.list().items.some((i) => i.actionId === request.actionId && i.matterRef === active)) {
        return { state: 'refused' as const, code: 'action-not-found' }
      }
      return actionItems.start(request)
    },
    actionItemComplete: (request: { readonly actionId: string }) => {
      const active = selectedMatterRef()
      if (active !== undefined && !actionItems.list().items.some((i) => i.actionId === request.actionId && i.matterRef === active)) {
        return { state: 'refused' as const, code: 'action-not-found' }
      }
      return actionItems.complete(request)
    },
    correctionCreate: async (request: { readonly matterRef: string, readonly originalText: string, readonly originalAt?: string, readonly text: string }) => {
      const workspaceRoot = trustedDefaultWorkspaceRoot(request.matterRef)
      if (workspaceRoot === undefined) return { state: 'refused' as const, code: 'session-workspace-unavailable' }
      return actionItems.submitCorrection({ ...request, workspaceRoot })
    },
    projects: matterProjects.list,
    projectCreate: matterProjects.create,
    projectAssign: matterProjects.assign,
    projectUnassign: matterProjects.unassign,
  }

  const vault = createTokenVault({ mintSessionRef: () => randomBytes(32).toString('base64url') })
  if (trialScope.mode === 'active') {
    const flow = vault.beginPending()
    if (flow !== null) {
      const facts = trialSessionFacts(trialStartedAt)
      vault.signIn(flow, {
        accessToken: '',
        idToken: '',
        displayName: facts.displayName,
        identityHandle: facts.identityHandle,
        issuer: facts.issuer,
        authenticatedAt: facts.authenticatedAt,
        expiresAt: facts.expiresAt,
      })
    }
    process.stdout.write(`sage shell: trial mode active (${trialScope.reason})\n`)
  }
  const prepareEnsure = createSessionPromptPrepareEnsure({
    identityPolicy: createSessionCoreIdentityPort({
      vault,
      authority: {
        policyPath: activePolicyPath,
        readFileBytes: (path: string) => readFileSync(path),
        now: () => new Date().toISOString(),
      },
    }),
    attempts: sessionPromptAttempts,
    requirementBundle,
    correlation: 'caller:session-core',
    now: () => new Date().toISOString(),
  })
  let readPolicy: ProjectionReadPolicy | null = null
  const readPolicyFor = (): ProjectionReadPolicy => {
    if (readPolicy === null) {
      readPolicy = createProjectionReadPolicy({
        vault,
        policyPath: activePolicyPath,
        readFileBytes: readFileSync,
        now: () => new Date().toISOString(),
      })
    }
    return readPolicy
  }
  const identityRegistry = createIdentityRegistry({ randomHandle: () => randomBytes(32).toString('base64url') })
  const { adapter } = createProductionAdapter(vault, {
    openExternal: (url) => shell.openExternal(url),
    resolveIdentity: (input) => identityRegistry.resolve(input),
  })
  const identitySessions = createIdentitySessionManager({
    vault,
    refresh: (material) => adapter.refreshSession(material),
    now: () => Math.floor(Date.now() / 1000),
    invalidate: invalidateActiveMatterContext,
  })

  protocol.handle(SCHEME, async (request) => {
    const url = new URL(request.url)
    const route = routeSchemeRequest(url)
    if (route.target === 'reject') return Promise.resolve(new Response(null, { status: 404 }))
    if (isSageServicePath(url.pathname)) {
      const callerBinding = verifySageServiceCaller(url, request, framePolicy)
      const viewState = toSageViewState(host.readSnapshot())
      const providers = createSageAppServiceProviders({
        viewState,
        vault,
        adapter,
        identityFreshness: () => identitySessions.ensureFresh(),
        identityFailure: () => identitySessions.lastFailure(''),
        callerBinding,
        activeMatterContext,
        framePolicySnapshot: () => framePolicy.snapshot(),
        selectActiveMatter: async (candidate) => {
          const result = await selectActiveMatterContext({
            candidate,
            context: activeMatterContext,
            ports: {
              readActiveIdentitySession: () => {
                const session = vault.identitySession()
                return session === null ? undefined : { sessionRef: session.sessionRef }
              },
              authorizeMatterRead: (request) => readPolicyFor().authorizeMatterRead(request),
              resolveCurrentRevision: ({ matterId }) => {
                const current = matterRehydrate.resolveCurrent(matterId)
                return current === undefined || 'denied' in current
                  ? undefined
                  : { matterId, revisionId: current.currentRevisionId }
              },
              resolveDefaultWorkspace: ({ matterId }) => {
                const chosen = matterLinks.defaultOf(matterId)
                return chosen.state !== 'read' || chosen.workspaceRef === undefined
                  ? undefined
                  : { matterId, workspaceRef: chosen.workspaceRef }
              },
              readFreshWorkspaceFold: async () => {
                const fold = await foldWorkspaces()
                return fold.state !== 'read'
                  ? undefined
                  : {
                      state: 'read' as const,
                      entries: fold.entries.map((entry) => ({
                        workspaceId: entry.workspaceId,
                        path: entry.path,
                      })),
                    }
              },
              snapshotFramePolicy: () => framePolicy.snapshot(),
              ensureRunnableRevision: prepareEnsure,
            },
          })
          if (result.ok) {
            void sessionSendReconcile({ matterRef: result.projection.matterId })
            return { state: 'selected' as const, context: { state: 'active' as const, ...result.projection } }
          }
          if (result.code === 'stale-context-generation') {
            return { state: 'refused' as const, code: 'active-context-stale' as const, retryable: true }
          }
          if (result.code === 'read-access-denied') {
            return { state: 'refused' as const, code: 'active-context-denied' as const, retryable: false }
          }
          if (result.code === 'policy-provider-unavailable') {
            return { state: 'refused' as const, code: 'policy-provider-unavailable' as const, retryable: true }
          }
          return { state: 'refused' as const, code: 'active-context-unavailable' as const, retryable: true }
        },
        authorizeProjectionRead: (request) => readPolicyFor().authorizeProjectionRead(request),
        ...(fixtureProjection === undefined ? {} : { fixtureProjection }),
        runtimeInventory,
        requirementBundle,
        compatibilityPublication,
        runtimeInventoryObservation: () => {
          const readiness = runtimeInventoryReadiness.snapshot()
          if (readiness.state !== 'settled' || readiness.result.kind !== 'available') return undefined
          return isInventoryObservationCurrent(readiness.result.evidence, host.readSnapshot())
            ? { descriptor: readiness.result.descriptor, evidence: readiness.result.evidence }
            : undefined
        },
        runtimeInventoryReadiness,
        revisionDigest: revisionDigestFor,
        capabilityRegistry: bundledRegistry,
        sessionPromptAttempts,
        sessionStream: async (): Promise<Response> => {
          const matterRef = scopedMatterRef()
          const abort = new AbortController()
          const encoder = new TextEncoder()
          const stream = new ReadableStream<Uint8Array>({
            start(streamController) {
              void sessionChannel.followLive({
                matterRef,
                signal: abort.signal,
                onDelta: (text) => {
                  try {
                    streamController.enqueue(encoder.encode(`data: ${JSON.stringify({ text })}\n\n`))
                  } catch {
                  }
                },
              }).then(() => {
                try { streamController.close() } catch { /* already cancelled */ }
              })
            },
            cancel() {
              abort.abort()
            },
          })
          return new Response(stream, {
            headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' },
          })
        },
        sessionAttemptStatus: async (): Promise<SessionAttemptStatus> => {
          const matterRef = scopedMatterRef()
          const readMatter = sessionPromptAttempts.readMatter(matterRef)
          if (readMatter === undefined || 'denied' in readMatter) {
            return { state: 'unavailable', code: 'session-attempt-status-unavailable' }
          }
          let projection
          try {
            projection = projectBusinessMatter(readMatter.matter)
          } catch {
            return { state: 'unavailable', code: 'session-attempt-status-unavailable' }
          }
          const closed = projection.attempts.filter((item) => item.status !== 'running')
          const lastClosed = closed.length === 0
            ? null
            : { attemptId: closed[closed.length - 1]!.attemptId, status: closed[closed.length - 1]!.status as 'succeeded' | 'failed' | 'blocked' }
          let foldEdge: string | null | undefined
          let execution: 'idle' | 'executing' | undefined
          try {
            const status = await sessionChannel.read({ matterRef })
            if (status.state === 'read') {
              foldEdge = status.lastTurnEndEdge
              execution = status.execution
            } else if (status.state === 'no-session') {
              foldEdge = null
              execution = 'idle'
            }
          } catch {
          }
          const attempt = projection.activeAttemptId === undefined
            ? undefined
            : projection.attempts.find((item) => item.attemptId === projection.activeAttemptId)
          if (attempt === undefined) {
            return { state: 'read', matterRef, active: null, last: lastClosed }
          }
          const evidence = execution === 'executing'
            ? 'turn-running' as const
            : foldEdge !== undefined && foldEdge !== null
                && attempt.observedTurnEndEdge !== undefined
                && foldEdge !== attempt.observedTurnEndEdge
              ? 'turn-ended' as const
              : 'awaiting-evidence' as const
          return {
            state: 'read',
            matterRef,
            active: {
              attemptId: attempt.attemptId,
              requestId: sessionRequestIdForAttempt(attempt.attemptId),
              dispatchUnknown: attempt.dispatchUnknown === true,
              evidence,
            },
            last: lastClosed,
          }
        },
        readObservedTurnEndEdge: async (matterRef: string) => {
          try {
            const status = await sessionChannel.read({ matterRef })
            return status.state === 'read' || status.state === 'no-session' ? status.lastTurnEndEdge : undefined
          } catch {
            return undefined
          }
        },
        readSendState,
        sessionSendReconcile,
        matterRehydrate: matterRehydrate.strictRehydrate,
        adoptWorkspace,
        workspaceList: () => foldWorkspaces(),
        mutateWorkspace: async (request) => {
          const outcome = await createWorkspaceMutations((endpoint, payload) => host.bridgeCall(endpoint, payload))(request)
          const active = activeMatterContext.snapshot()
          if (
            outcome.state === 'settled'
            && outcome.kind === 'delete'
            && active?.workspaceRef === outcome.workspaceId
          ) invalidateActiveMatterContext()
          return outcome
        },
        settingsLeaves: () => {
          const snapshot = host.readSnapshot()
          const policy = loadOrganizationPolicy({ policyPath: activePolicyPath, readFileBytes: (path) => readFileSync(path) })
          const folded = lastWorkspaceFold
          return listSettingsLeaves({
            host: { kind: snapshot.kind === 'active' ? 'active' : 'unavailable' },
            organizationRef: policy.kind === 'loaded' ? policy.policy.organizationId : null,
            workspaceCount: folded?.state === 'read' ? folded.entries.length : 0,
            workspaceFoldRead: folded?.state === 'read',
          })
        },
        ...preferenceWiring,
        ...settingsWiring,
        ...knowledgeWiring,
        ...collaborationWiring,
        extensions: () => readExtensionsUserLayer(paths),
        credentials: createCredentials(
          (endpoint, payload) => host.bridgeCall(endpoint, payload),
          () => vault.identitySession(),
        ),
        modelRoutes: modelRoutesPort,
        ...sessionWiring,
        ...attachmentWiring,
        ...artifactWiring,
        ...externalLinkWiring,
        ...searchWiring,
        ...matterListWiring,
        ...sideChatWiring,
        ...matterLinkWiring,
        ...editDraftWiring,
        ...actionItemWiring,
        ...matterAdminWiring,
        ...matterGroupsWiring,
        ...monitorWiring,
        ...planWiring,
        listFileCandidates: createFileCandidates((endpoint, payload) => host.bridgeCall(endpoint, payload)),
        ...createFileReferenceWiring,
        ...draftWiring,
        createMatter: (request) => matterCustody.createMatter(request),
        readout: (context) => {
          const snapshot = host.readSnapshot()
          const readiness = runtimeInventoryReadiness.snapshot()
          const policy = loadOrganizationPolicy({ policyPath: activePolicyPath, readFileBytes: (path) => readFileSync(path) })
          const knowledge = readKnowledgeBases(paths.root)
          const collaboration = readCollaboration(paths.root)
          return {
            visibility: classifyVisibility({
              policy: policy.kind === 'loaded'
                ? { kind: 'loaded', organizationId: policy.policy.organizationId }
                : { kind: policy.kind },
              matterProjection: fixtureProjection?.(),
            }),
            plugins: classifyPlugins(readiness.state === 'settled' ? readiness.result : undefined, snapshot.kind === 'active'
              ? { kind: 'active', bootId: snapshot.bootId, runtimeGeneration: snapshot.runtimeGeneration, loaderPhase: snapshot.loaderPhase }
              : { kind: 'unavailable' }),
            knowledge: knowledge.state === 'read'
              ? { state: 'read' as const, bases: knowledge.bases, repoWiki: { projects: [] } }
              : knowledge,
            collaboration: collaboration.state === 'read'
              ? { state: 'read' as const, projects: collaboration.projects, issues: collaboration.issues, discussions: collaboration.discussions, workItems: collaboration.workItems }
              : collaboration,
            diagnostics: classifyDiagnostics({
              snapshot: snapshot.kind === 'active'
                ? {
                    kind: 'active',
                    harnessVersion: snapshot.harnessVersion,
                    hostProtocolVersion: snapshot.hostProtocolVersion,
                    activeGeneration: snapshot.activeGeneration,
                    manifestSha256: snapshot.manifestSha256,
                    bootId: snapshot.bootId,
                    runtimeGeneration: snapshot.runtimeGeneration,
                  }
                : { kind: 'unavailable' },
              dataRoot: paths.root,
              lastCommand: context.lastCommand,
            }),
          }
        },
        modelConfig: () => host.bridgeCall('settings/describe')
          .then(classifySettingsDescribeAnswer, classifySettingsDescribeFailure),
        runtimeEffective: () => {
          const observation = host.readRuntimeEffective()
          return isRuntimeEffectiveObservation(observation) ? observation : undefined
        },
        authority: {
          policyPath: activePolicyPath,
          readFileBytes: (path) => readFileSync(path),
          now: () => new Date().toISOString(),
        },
      })
      if (callerBinding !== null && shouldGateIdentity(url.pathname)) {
        const fresh = await identitySessions.ensureFresh()
        if (fresh.state !== 'fresh') {
          return new Response(JSON.stringify({
            code: fresh.code ?? 'identity-refresh-unavailable',
            stage: 'identity',
            retryable: false,
            correlation: callerBinding.correlation,
          }), { status: 200, headers: { 'content-type': 'application/json' } })
        }
      }
      return handleSageServiceRequest(request, { callerBinding, providers })
    }
    return serveDesktopDocument(request) ?? host.fetch(request)
  })

  const window = createSageWindow(framePolicy)
  sageWindow = window
  sagePrimaryWindow = window
  await loadTrustedUrl(window, framePolicy, `${SCHEME}://app/index.html`)
  if (trialScope.mode === 'active') {
    const injectBanner = (): void => {
      void window.webContents.executeJavaScript(TRIAL_BANNER_SCRIPT).then(
        (result: unknown) => {
          process.stdout.write(`sage shell: trial banner ${String(result)}\n`)
        },
        (error: unknown) => {
          process.stderr.write(`sage shell: trial banner injection failed: ${String(error)}\n`)
        },
      )
    }
    window.webContents.on('did-finish-load', injectBanner)
    injectBanner()
  }
  if (process.env.SAGE_DEVTOOLS === '1') window.webContents.openDevTools({ mode: 'detach' })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  let quitGuard: QuitGuardState = INITIAL_QUIT_GUARD

  const readQuitActivity = async (): Promise<QuitActivity> => {
    try {
      const matterRef = selectedMatterRef()
      if (matterRef === undefined) return classifyQuitMatter({ kind: 'absent' })
      const quitMatterRead = sessionPromptAttempts.readMatter(matterRef)
      if (quitMatterRead === undefined) return classifyQuitMatter({ kind: 'unreadable' })
      if ('denied' in quitMatterRead) return classifyQuitMatter({ kind: 'absent' })

      const projection = projectBusinessMatter(quitMatterRead.matter)
      let execution: 'idle' | 'executing' | undefined
      try {
        const status = await sessionChannel.read({ matterRef })
        if (status.state === 'read') execution = status.execution
        else if (status.state === 'no-session') execution = 'idle'
      } catch {
        execution = undefined
      }
      return classifyQuitMatter({
        kind: 'present',
        activeAttemptId: projection.activeAttemptId,
        attempts: projection.attempts,
        execution,
      })
    } catch {
      return { kind: 'unknown', code: 'session-attempt-status-unavailable' }
    }
  }

  app.on('before-quit', (event) => {
    const gate = decideQuit(quitGuard, undefined)
    if (gate === 'proceed') {
      void host.stop().finally(() => { app.exit(0) })
      return
    }
    if (quitGuard.asked) {
      event.preventDefault()
      return
    }
    event.preventDefault()
    quitGuard = { asked: true, decided: null }
    void (async () => {
      const activity = await readQuitActivity()
      const copy = quitPromptCopy(activity, 'quit')
      if (copy === null) {
        quitGuard = { asked: true, decided: 'proceed' }
        void host.stop().finally(() => { app.exit(0) })
        return
      }
      const window = BrowserWindow.getAllWindows()[0]
      const options = {
        type: 'warning' as const,
        buttons: [copy.confirmLabel, copy.cancelLabel],
        defaultId: 1,
        cancelId: 1,
        title: 'Sage',
        message: copy.message,
        detail: copy.detail,
        noLink: true,
      }
      const result = window === undefined
        ? await dialog.showMessageBox(options)
        : await dialog.showMessageBox(window, options)
      if (result.response !== 0) {
        quitGuard = INITIAL_QUIT_GUARD
        return
      }
      quitGuard = { asked: true, decided: 'proceed' }
      void host.stop().finally(() => { app.exit(0) })
    })()
  })
}

async function bootstrap(): Promise<void> {
  const buildMetadataPath = join(process.resourcesPath, 'sage-build.json')
  const trialScope = resolveTrialScope({
    isPackaged: app.isPackaged,
    env: process.env,
    artifactTrialBuild: readArtifactTrialBuild(buildMetadataPath),
  })
  if (trialScope.mode === 'refused') {
    process.stderr.write(
      `sage shell: refusing to start — ${TRIAL_MODE_ENV}=1 is not accepted by a production build\n`,
    )
    app.exit(2)
    return
  }
  const root = process.env.SAGE_ROOT
  const paths = resolveSagePaths({
    home: homedir(),
    platform: process.platform,
    ...(root === undefined ? {} : { root }),
  })
  const trialRootDecision = decideTrialRoot({
    trialActive: trialScope.mode === 'active',
    isPackaged: app.isPackaged,
    ...readTrialRootFacts(paths),
  })
  if (trialRootDecision.state === 'refused') {
    process.stderr.write(`sage shell: refusing to start — ${trialRootDecision.reason}\n`)
    app.exit(2)
    return
  }
  ensureSageDirectoriesSync(paths)
  configureElectronPaths(paths)
  assertDesktopBundleAvailable()
  if (app.isPackaged && !app.requestSingleInstanceLock()) {
    process.stdout.write('sage shell: second instance refused\n')
    app.exit(0)
    return
  }
  app.on('second-instance', () => {
    const primary = sagePrimaryWindow
    if (primary === null || primary.isDestroyed()) return
    if (primary.isMinimized()) primary.restore()
    primary.focus()
  })
  const profileTemplateRoot = join(process.resourcesPath, 'sage-profile-template')
  if (app.isPackaged) {
    const reconciled = await reconcileProfileState({ paths, templateRoot: profileTemplateRoot })
    process.stdout.write(`sage shell: profile reconcile ${reconciled.state}\n`)
  }
  if (app.isPackaged && !existsSync(paths.activeProfileFile)) {
    assertBundledProfileAdmissibleSync(paths)
  }
  if (trialScope.mode === 'active') {
    claimAndProvisionTrialRootSync(paths, new Date())
  }
  if (app.isPackaged) {
    const profile = await installBundledProfileTemplate({
      paths,
      templateRoot: profileTemplateRoot,
    })
    process.stdout.write(`sage shell: bundled profile ${profile.state}\n`)
  }
  await app.whenReady()
  await main(paths, trialScope)
}

void bootstrap().catch(async (error: unknown) => {
  await surfaceStartupFailure(error, {
    writeLog: (line) => { process.stderr.write(line) },
    whenReady: () => app.whenReady(),
    showErrorBox: (title, content) => { dialog.showErrorBox(title, content) },
    exit: (code) => { app.exit(code) },
  })
})