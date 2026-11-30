/** T9 domain engine + automation scheduler assembly, extracted from `index.ts` for the
 *  line-count contract (ADR-0429 D69). Same wiring, same deps — the factory only relocates
 *  the assembly. `send` is passed as the channel's bound method because `sessionChannel`
 *  is declared after this factory runs in `main()`; the dispatch closure only executes on
 *  a human Decide, long after that binding exists. */
import { randomBytes, randomUUID } from 'node:crypto'
import { join } from 'node:path'

import { createAutomationWiring, type AutomationExecutionResult } from './domain/automation-scheduler.js'
import { createDomainEngine, type DomainNotifyInput } from './domain/engine.js'
import { createDomainScheduleSource } from './domain/schedule-source.js'
import { createDomainTicketStore } from './domain/ticket-store.js'
import { createDomainWatchSource } from './domain/watch-source.js'
import { createDomainWebhookSource } from './domain/webhook-source.js'
import type { DomainScope, DomainTicket } from './domain/types.js'
import type { DomainStatus, DomainTicketRecord, DomainTicketWriteRequest, DomainTicketWriteOutcome, PlaybookOutcome } from '../appservice/contracts.js'
import { isRuntimeEffectiveObservation, type RuntimeEffectiveObservation } from '../protocol.js'
import type { ShellHostProcess } from './runtime/host-process.js'
import type { SagePaths } from '../profile/paths.js'
import type { SessionChannel } from './session/session-channel.js'
import type { BridgeCaller } from './runtime/bridge-answer.js'
import { DATA_FILES } from '../persistence/data-files.js'

export interface DomainAutomationDeps {
  readonly paths: SagePaths
  readonly notify: (input: DomainNotifyInput) => void
  readonly send: SessionChannel['send']
  /** T15a: the schedule bridge polls `schedule/catalog` through the same host
   *  bridge the Automation page's management read uses. */
  readonly callBridge: BridgeCaller
  /** T15b: the live preset roster for the default-Expert fallback and honest
   *  ref validation — absent/undefined answers the named boundary instead of
   *  a guessed preset. */
  readonly runtimeEffective?: () => RuntimeEffectiveObservation | undefined
  /** A08: the Playbook executor. Absent keeps the honest `executor-not-wired` firing row. */
  readonly execute?: (playbookRef: string) => Promise<AutomationExecutionResult>
}

/**
 * A08: one Playbook run's step records become one automation outcome. A run is `succeeded` only
 * when every step is; a failed step carries its own reason code so the run row names the step
 * that broke rather than a generic failure.
 */
export function createAutomationPlaybookExecutor(
  runPlaybook: (request: { readonly playbookRef: string }) => Promise<PlaybookOutcome>,
): (playbookRef: string) => Promise<AutomationExecutionResult> {
  return async (playbookRef) => {
    let outcome: PlaybookOutcome
    try {
      outcome = await runPlaybook({ playbookRef })
    } catch {
      return { ok: false, reason: 'executor-failed' }
    }
    if (outcome.state === 'refused') return { ok: false, reason: outcome.code }
    if (outcome.state !== 'started') return { ok: false, reason: 'playbook-not-started' }
    const runRef = outcome.run.runRef
    const steps = outcome.run.steps ?? []
    const failed = steps.find((step) => step.status === 'failed')
    if (failed !== undefined) {
      return { ok: false, reason: `step-${String(failed.ordinal)}-${failed.reason ?? 'failed'}`, runRef }
    }
    if (steps.length === 0 || steps.some((step) => step.status !== 'succeeded')) {
      return { ok: false, reason: 'step-incomplete', runRef }
    }
    return { ok: true, runRef }
  }
}

/** T15b: the roster reader — one shape shared by the domain dispatch port
 *  (default-Expert fallback + declared-ref validation) and the service readout.
 *  Stateless; call sites hold their own reference. */
export function runtimeEffectiveReader(
  host: Pick<ShellHostProcess, 'readRuntimeEffective'>,
): () => RuntimeEffectiveObservation | undefined {
  return () => {
    const observation = host.readRuntimeEffective()
    return isRuntimeEffectiveObservation(observation) ? observation : undefined
  }
}

/** The session-binding key a Ticket uses when its Source declared none: one
 *  Executor session per source object, so repeated Tickets of one automation or
 *  one watch reuse the session instead of minting one per Ticket. */
function derivedMatterRef(scope: DomainScope): string {
  if (scope.kind === 'automation') return `domain:automation:${scope.definitionId}`
  if (scope.kind === 'schedule') return `domain:schedule:${scope.scheduleId}`
  if (scope.kind === 'webhook') return `domain:webhook:${scope.sourceId}`
  return `domain:fs-watch:${scope.watchId}`
}

/** The wire record widens `scope` to a plain document — the Panel reads fields,
 *  it never reconstructs the closed union. The spread re-boxes it as an open
 *  object, which is exactly the contract's record shape. */
function toTicketRecord(ticket: DomainTicket): DomainTicketRecord {
  return { ...ticket, mandate: { ...ticket.mandate, scope: { ...ticket.mandate.scope } } }
}

export function createDomainAutomationWiring(deps: DomainAutomationDeps) {
  // T9: the domain engine sits on the same firing facts — every due Run row becomes a
  // Trigger, the rule gate decides, an accepted Trigger becomes a Ticket + immutable
  // Mandate, and the NotificationCenter carries the 待确认 card.
  const domainEngine = createDomainEngine({
    store: createDomainTicketStore({
      file: join(deps.paths.root, DATA_FILES.domainTickets),
      now: () => new Date().toISOString(),
      nextId: () => randomUUID(),
      randomKey: () => randomBytes(32),
    }),
    now: () => new Date().toISOString(),
    nextId: () => randomUUID(),
    notify: deps.notify,
    dispatch: async (ticket) => {
      const { workspaceRoot, expertRef } = ticket.mandate.scope
      if (workspaceRoot === null) return { ok: false, code: 'executor-unbound' }
      // T15b: an Executor binding that names a workspace but no expert resolves
      // the deployment default preset — the person declares once in the rule,
      // the fallback covers the rest. The live roster also VALIDATES a declared
      // ref: unknown/broken presets refuse by name, never a fake unbound.
      const roster = deps.runtimeEffective?.()
      const observed = roster?.kind === 'observed' ? roster : undefined
      let agentPreset = expertRef
      if (agentPreset === null) {
        if (observed === undefined) return { ok: false, code: 'executor-preset-unavailable' }
        agentPreset = observed.defaultPresetId
      }
      if (observed !== undefined) {
        const row = observed.presets.find((preset) => preset.id === agentPreset)
        if (row === undefined) return { ok: false, code: 'executor-preset-unknown' }
        if (row.broken !== undefined) return { ok: false, code: 'executor-preset-broken' }
      }
      const outcome = await deps.send({
        matterRef: ticket.mandate.scope.matterRef ?? derivedMatterRef(ticket.mandate.scope),
        workspaceRoot,
        text: ticket.instruction,
        agentPreset,
      })
      if (outcome.state === 'accepted') return { ok: true, sessionId: outcome.sessionId }
      if (outcome.state === 'deferred') return { ok: true }
      return { ok: false, code: outcome.state === 'refused' ? outcome.code : outcome.state }
    },
  })
  // T9 second Source: the device-local filesystem watch. Rules live in
  // `domain/watch-sources.json`; the Source holds its read position in the
  // sealed `domain/watch-state.v1` so a restart never replays seen files.
  const watchSource = createDomainWatchSource({
    rulesFile: join(deps.paths.root, DATA_FILES.domainWatchSources),
    stateFile: join(deps.paths.root, DATA_FILES.domainWatchState),
    ingest: (trigger) => { domainEngine.ingest(trigger) },
    now: () => new Date().toISOString(),
    randomKey: () => randomBytes(32),
  })
  watchSource.start()
  // T15a third Source: bound `ctx.schedule` deliveries become Triggers. Rules
  // live in `domain/schedule-bindings.json`; the read position (each bound
  // schedule's last observed delivery) sits in sealed `domain/schedule-state.v1`.
  const scheduleSource = createDomainScheduleSource({
    bindingsFile: join(deps.paths.root, DATA_FILES.domainScheduleBindings),
    stateFile: join(deps.paths.root, DATA_FILES.domainScheduleState),
    callBridge: deps.callBridge,
    ingest: (trigger) => { domainEngine.ingest(trigger) },
    now: () => new Date().toISOString(),
    randomKey: () => randomBytes(32),
  })
  scheduleSource.start()
  // T15b fourth Source: declared webhook ingresses. Zero declared sources means
  // no listener exists at all — the HTTP edge is strictly opt-in.
  const webhookSource = createDomainWebhookSource({
    sourcesFile: join(deps.paths.root, DATA_FILES.domainWebhookSources),
    ingest: (trigger) => { domainEngine.ingest(trigger) },
    now: () => new Date().toISOString(),
  })
  webhookSource.start()
  const automationWiring = createAutomationWiring(deps.paths, { ingest: (trigger) => { domainEngine.ingest(trigger) } }, deps.execute)
  return {
    providers: {
      ...automationWiring.providers,
      domain: (): DomainStatus => {
        const tickets = domainEngine.list()
        return tickets === null
          ? { state: 'unavailable', reason: 'domain-store-unavailable' }
          : {
            state: 'read',
            tickets: tickets.map(toTicketRecord),
            sources: [
              ...watchSource.status().map((entry) => ({ kind: 'fs-watch' as const, ...entry })),
              ...scheduleSource.status().map((entry) => ({ kind: 'schedule' as const, ...entry })),
              ...webhookSource.status().map((entry) => ({ kind: 'webhook' as const, ...entry })),
            ],
          }
      },
      domainDecide: async (request: DomainTicketWriteRequest): Promise<DomainTicketWriteOutcome> => {
        const outcome = await domainEngine.decide(request.ticketId, request.action)
        if (outcome.state === 'refused') {
          return outcome.code === 'ticket-store-unavailable'
            ? { state: 'unavailable', reason: 'domain-store-unavailable' }
            : { state: 'refused', code: outcome.code }
        }
        return { state: 'saved', ticket: toTicketRecord(outcome.ticket) }
      },
    },
    /** Test seam: the Source instances' own handles (poll/status) so a spec
     *  drives one poll cycle instead of waiting on the interval. */
    domainSources: { schedule: scheduleSource, watch: watchSource, webhook: webhookSource },
    stop: () => {
      webhookSource.stop()
      scheduleSource.stop()
      watchSource.stop()
      automationWiring.stop()
    },
  }
}
