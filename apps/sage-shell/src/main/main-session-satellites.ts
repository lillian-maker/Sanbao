/** Session satellite stores extracted from `index.ts` (line-count contract, ADR-0429 D69).
 *  Same wiring, same deps — the factory only relocates the assembly so `main()` stays
 *  under its pinned line budget. `commerceToolResultsByMatter` stays in `index.ts`
 *  because `sessionEdits.send` (declared earlier) closes over it. */
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'

import { buildCommercePromptEnrichment } from './commerce-session-bridge.js'
import type { createCommerceToolResultsStore } from './commerce-session-bridge.js'
import type { createDraftStore } from './draft-store.js'
import { readExtensionsUserLayer } from './extensions.js'
import { createFeedback } from './feedback.js'
import type { ShellHostProcess } from './host-process.js'
import { createInputSelections } from './input-selections.js'
import { buildLocalSkillsRoster } from './main-collaboration-knowledge-wiring.js'
import { createApprovals } from './approvals.js'
import { createModelQueue } from './model-queue.js'
import { createPlanMode } from './plan-mode.js'
import type { createPendingInputs } from './pending-inputs.js'
import { classifyPlugins } from './sage-readout.js'
import { createSearch } from './search.js'
import type { SessionAttachmentInput, SessionChannel } from './session-channel.js'
import { createSideChats } from './side-chats.js'
import { createTerminal } from './terminal.js'
import type { SagePaths } from '../profile/paths.js'
import type { createRuntimeInventoryReadiness } from './runtime-inventory-readiness.js'

export interface SessionSatellitesDeps {
  readonly paths: SagePaths
  readonly host: ShellHostProcess
  readonly runtimeInventoryReadiness: ReturnType<typeof createRuntimeInventoryReadiness>
  readonly pendingInputs: ReturnType<typeof createPendingInputs>
  readonly sessionChannel: SessionChannel
  readonly trustedDefaultWorkspaceRoot: (matterRef: string) => string | undefined
  readonly drafts: ReturnType<typeof createDraftStore>
  readonly signedIn: () => boolean
  readonly scopedMatterRef: () => string
  readonly commerceToolResultsByMatter: ReturnType<typeof createCommerceToolResultsStore>
  /** needsAction producer hook: fired once per newly-observed approval wait (see approvals.ts). */
  readonly onApprovalPending?: (event: {
    readonly matterRef: string
    readonly requestId: string
    readonly toolName: string
    readonly reason: string | null
  }) => void
  /** B03: fired after an accepted allowed-once answer carrying grantScopes — index.ts verifies
   *  each scope's ref and registers the device-local grant ledger. */
  readonly onApprovalGrantScopes?: (input: {
    readonly scopes: readonly import('../appservice/contracts.js').ApprovalGrantScope[]
    readonly matterRef: string
    readonly requestId: string
    readonly toolName: string
  }) => void
  /** B03: the device-local grant ledger + the matter's workspace resolver. */
  readonly approvalGrants?: import('./approval-grants.js').ApprovalGrantStore
  readonly workspaceRootOf?: (matterRef: string) => string | undefined
}

export function createSessionSatellitesWiring(deps: SessionSatellitesDeps) {
  const { paths, host, runtimeInventoryReadiness, pendingInputs, sessionChannel, trustedDefaultWorkspaceRoot, drafts, signedIn, scopedMatterRef, commerceToolResultsByMatter } = deps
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
    localSkills: () => buildLocalSkillsRoster(paths),
  })
  const sendWithSelections = async (request: { readonly matterRef: string, readonly workspaceRoot: string, readonly text: string, readonly mode?: 'queue' | 'steer', readonly attachments?: readonly SessionAttachmentInput[], readonly requestId?: string }) => {
    const prefix = inputSelections.carryPrefix(request.matterRef)
    const enriched = buildCommercePromptEnrichment(paths, prefix + request.text, { deferPersist: true, matterRef: request.matterRef })
    const outcome = await sessionChannel.send({ ...request, text: enriched.enrichedText })
    if (outcome.state === 'accepted' || outcome.state === 'deferred') {
      enriched.commit(request.matterRef)
      inputSelections.consume(request.matterRef)
      commerceToolResultsByMatter.set(request.matterRef, enriched.declarations)
    }
    return outcome
  }
  const planMode = createPlanMode({
    callBridge: (endpoint, payload) => host.bridgeCall(endpoint, payload),
    bindingsFile: join(paths.root, 'sessions', 'bindings.json'),
    now: () => new Date().toISOString(),
  })
  const approvals = createApprovals({
    callBridge: (endpoint, payload) => host.bridgeCall(endpoint, payload),
    bindingsFile: join(paths.root, 'sessions', 'bindings.json'),
    now: () => new Date().toISOString(),
    pending: pendingInputs,
    ...(deps.onApprovalPending === undefined ? {} : { onNewPending: deps.onApprovalPending }),
    ...(deps.onApprovalGrantScopes === undefined ? {} : { onGrantScopes: deps.onApprovalGrantScopes }),
    ...(deps.approvalGrants === undefined ? {} : { grants: deps.approvalGrants }),
    ...(deps.workspaceRootOf === undefined ? {} : { workspaceRootOf: deps.workspaceRootOf }),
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
      const enriched = buildCommercePromptEnrichment(paths, text, { deferPersist: true, matterRef })
      const outcome = await sessionChannel.send({ matterRef, workspaceRoot, text: enriched.enrichedText })
      if (outcome.state === 'accepted' || outcome.state === 'deferred') { enriched.commit(matterRef); commerceToolResultsByMatter.set(matterRef, enriched.declarations) }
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
  return { inputSelections, sendWithSelections, planMode, approvals, modelQueue, terminal, feedback, searchWiring, sideChatWiring }
}
