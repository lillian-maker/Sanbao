/**
 * R11: the main-side automation scheduler.
 *
 * The rules this file exists to keep, each spelled out where it is implemented:
 *  1. The only timer is the one in this file, inside Electron main. No renderer creates a
 *     trigger; the surface only reads state and sends the four named writes.
 *  2. `pause` really stops firing, and `resume` rebases every enabled definition's `nextRunAt`
 *     from the resume instant. Missed ticks are deliberately not replayed — a replay would
 *     execute the same work twice.
 *  3. Every firing writes exactly one Run row, failures included, with a reason code.
 *  4. App exit (`stop`) clears the interval; boot resumes from the persisted `nextRunAt`.
 *  5. An enabled definition without a `playbookRef` never becomes due: enable/save refuse by
 *     name, and a definition that reached the file enabled without one is failed once with
 *     `no-playbook` and disarmed instead of being shown as scheduled.
 *  6. The scheduler never calls a model and never executes a Playbook. A due trigger writes
 *     `skipped` / `executor-not-wired`; that is the honest boundary of this batch, not a defect.
 *
 * Tests drive `planAutomationTick` directly with an injected clock; the interval below is only
 * the production carrier.
 */
import { randomBytes, randomUUID } from 'node:crypto'
import { join } from 'node:path'

import type {
  AutomationDefinition,
  AutomationRun,
  AutomationSchedulerState,
  AutomationWriteRequest,
} from '../appservice/contracts.js'
import type { SagePaths } from '../profile/paths.js'
import type { DomainTrigger } from './domain/types.js'

import { computeNextRunAt, createAutomationStore, type AutomationStore } from './automation-store.js'

/** Production tick cadence. Minute schedules are the finest grain this batch admits. */
const DEFAULT_INTERVAL_MS = 30_000

/** Boot-reconcile horizon: run rows younger than this are re-offered to the
 *  domain engine on start. Older rows predate the domain layer by definition
 *  and stay ledger facts only. */
const RECONCILE_WINDOW_MS = 24 * 60 * 60 * 1000

export interface AutomationTickPlan {
  readonly definitions: readonly AutomationDefinition[]
  readonly runs: readonly AutomationRun[]
}

/** Pure tick planner: same inputs, same output; the clock is a parameter, never read here. */
export function planAutomationTick(
  now: string,
  definitions: readonly AutomationDefinition[],
  runId: () => string,
): AutomationTickPlan {
  const runs: AutomationRun[] = []
  const next: AutomationDefinition[] = []
  for (const definition of definitions) {
    if (!definition.enabled) {
      next.push(definition)
      continue
    }
    // Criterion 5: an enabled definition without a Playbook is a misconfiguration, never a
    // schedule. It is failed once by name and disarmed so it cannot show as "scheduled".
    if (definition.playbookRef === null) {
      runs.push({ runId: `automation-run-${runId()}`, definitionId: definition.definitionId, startedAt: now, endedAt: now, outcome: 'failed', reason: 'no-playbook' })
      next.push({ ...definition, enabled: false, nextRunAt: null })
      continue
    }
    if (definition.schedule.kind !== 'minutes' || definition.nextRunAt === null) {
      next.push(definition)
      continue
    }
    if (Date.parse(definition.nextRunAt) > Date.parse(now)) {
      next.push(definition)
      continue
    }
    // Criterion 3: the firing is recorded even though the executor is absent.
    runs.push({ runId: `automation-run-${runId()}`, definitionId: definition.definitionId, startedAt: now, endedAt: now, outcome: 'skipped', reason: 'executor-not-wired' })
    // Criterion 2: advance from `now`, not from the missed `nextRunAt`, so a long pause or a
    // stopped app cannot replay a burst of missed ticks.
    next.push({ ...definition, nextRunAt: computeNextRunAt(definition.schedule, now) })
  }
  return { definitions: next, runs }
}

export interface AutomationSchedulerDeps {
  readonly ledger: Pick<AutomationStore, 'read' | 'commit'>
  readonly now: () => string
  readonly runId: () => string
  readonly intervalMs?: number
  /** T9: fired after a tick's run rows are durable. The definition is the
   *  PRE-tick row (its `nextRunAt` still names the slot that fired). */
  readonly onRun?: (run: AutomationRun, definition: AutomationDefinition | undefined) => void
}

export interface AutomationScheduler {
  readonly state: () => AutomationSchedulerState
  readonly start: () => void
  readonly pause: () => void
  readonly resume: () => void
  readonly stop: () => void
  /** One planner pass. Exposed so a test can advance the injected clock instead of waiting. */
  readonly tick: () => void
}

export function createAutomationScheduler(deps: AutomationSchedulerDeps): AutomationScheduler {
  const intervalMs = deps.intervalMs ?? DEFAULT_INTERVAL_MS
  let schedulerState: AutomationSchedulerState = 'stopped'
  let timer: ReturnType<typeof setInterval> | undefined

  const disarm = (): void => {
    if (timer !== undefined) clearInterval(timer)
    timer = undefined
  }

  const tick = (): void => {
    // Criterion 2: a callback queued just before `pause` must not run. The state guard is the
    // pause that actually holds, not just the absent interval.
    if (schedulerState !== 'running') return
    const ledger = deps.ledger.read()
    if (ledger === null) return
    const plan = planAutomationTick(deps.now(), ledger.definitions, deps.runId)
    if (plan.runs.length === 0) return
    if (!deps.ledger.commit({ definitions: plan.definitions, runs: [...ledger.runs, ...plan.runs] })) return
    // T9: the run row is the durable firing fact; the domain Trigger derives from
    // it AFTER the commit so a crash between the two can be reconciled from the
    // ledger itself (the run row survives, the ingest is idempotent).
    if (deps.onRun !== undefined) {
      for (const run of plan.runs) {
        deps.onRun(run, ledger.definitions.find(definition => definition.definitionId === run.definitionId))
      }
    }
  }

  const arm = (): void => {
    if (timer !== undefined) return
    timer = setInterval(tick, intervalMs)
    timer.unref?.()
  }

  return {
    state: () => schedulerState,
    start() {
      if (schedulerState === 'running') return
      schedulerState = 'running'
      arm()
    },
    pause() {
      disarm()
      schedulerState = 'stopped'
    },
    resume() {
      if (schedulerState === 'running') return
      // Criterion 2: rebase from the resume instant before re-arming, so ticks that elapsed
      // while paused are skipped rather than replayed.
      const ledger = deps.ledger.read()
      if (ledger !== null) {
        const now = deps.now()
        const definitions = ledger.definitions.map((definition) =>
          definition.enabled && definition.schedule.kind === 'minutes'
            ? { ...definition, nextRunAt: computeNextRunAt(definition.schedule, now) }
            : definition)
        deps.ledger.commit({ definitions, runs: ledger.runs })
      }
      schedulerState = 'running'
      arm()
    },
    stop() {
      // Criterion 4: app exit clears the timer. The persisted `nextRunAt` is left untouched so
      // the next boot resumes from it.
      disarm()
      schedulerState = 'stopped'
    },
    tick,
  }
}

/** T9: one automation Run row → one domain Trigger. The runId is the Source's
 *  event identity, so a reconciled re-ingest of the same row dedupes by key. */
export function triggerFromAutomationRun(run: AutomationRun, definition: AutomationDefinition): DomainTrigger {
  return {
    sourceId: 'automation',
    sourceEventId: run.runId,
    threadKey: definition.definitionId,
    occurredAt: run.startedAt,
    summary: definition.name,
    instruction: `执行自动化「${definition.name}」（Playbook：${definition.playbookRef ?? '无'}）。触发事实：${run.startedAt}。`,
    scope: {
      kind: 'automation',
      definitionId: definition.definitionId,
      playbookRef: definition.playbookRef,
      // T9: the definition's declared Executor binding rides the Mandate; absent
      // facts stay null and dispatch answers executor-unbound, never a guess.
      matterRef: definition.executor?.matterRef ?? null,
      workspaceRoot: definition.executor?.workspaceRoot ?? null,
      expertRef: definition.executor?.expertRef ?? null,
    },
    payload: { runOutcome: run.outcome, runReason: run.reason ?? '' },
  }
}

/** T9 main-side construction. Kept here so `index.ts` gains one import and one spread.
 *  `domain` is the optional event-driven intake: every fired Run row (timer tick or
 *  run-now) becomes a Trigger, and boot reconciles the durable run ledger so a
 *  crash between commit and ingest loses nothing. */
export function createAutomationWiring(
  paths: SagePaths,
  domain?: { readonly ingest: (trigger: DomainTrigger) => void },
) {
  const store = createAutomationStore({
    definitionsFile: join(paths.root, 'automation', 'definitions.v1'),
    runsFile: join(paths.root, 'automation', 'runs.v1'),
    now: () => new Date().toISOString(),
    nextId: () => randomUUID(),
    randomKey: () => randomBytes(32),
  })
  const ingestRun = (run: AutomationRun, known?: AutomationDefinition): void => {
    if (domain === undefined) return
    const definition = known ?? store.read()?.definitions.find(entry => entry.definitionId === run.definitionId)
    if (definition !== undefined) domain.ingest(triggerFromAutomationRun(run, definition))
  }
  const scheduler = createAutomationScheduler({
    ledger: store,
    now: () => new Date().toISOString(),
    runId: () => randomUUID(),
    ...(domain === undefined ? {} : { onRun: ingestRun }),
  })
  scheduler.start()
  // Boot reconcile (bounded): the only un-offered runs a crash can leave are
  // run rows committed between the ledger commit and the synchronous ingest
  // offer — a microsecond-scale window, but the run row is durable while the
  // Trigger is not. Re-offering the recent tail is safe because the engine's
  // processedKeys dedupe makes already-ingested rows cheap no-ops, and the
  // 24h bound keeps firings that predate the domain layer from minting Tickets
  // on every upgrade boot. Definitions that no longer exist are skipped — a
  // deleted automation's firing has no Mandate scope to carry.
  if (domain !== undefined) {
    const ledger = store.read()
    if (ledger !== null) {
      const cutoff = Date.now() - RECONCILE_WINDOW_MS
      const definitions = ledger.definitions
      for (const run of ledger.runs) {
        if (Date.parse(run.startedAt) < cutoff) continue
        const definition = definitions.find(entry => entry.definitionId === run.definitionId)
        if (definition !== undefined) ingestRun(run, definition)
      }
    }
  }
  return {
    providers: {
      automation: () => store.snapshot(scheduler.state()),
      automationWrite: (request: AutomationWriteRequest) => {
        const outcome = store.writeRequest(request)
        // run-now fires through the store, not the tick — translate its 'ran' receipt
        // into the same Trigger shape the timer path produces.
        if (outcome.state === 'ran') ingestRun(outcome.run)
        return outcome
      },
    },
    stop: () => scheduler.stop(),
  }
}
