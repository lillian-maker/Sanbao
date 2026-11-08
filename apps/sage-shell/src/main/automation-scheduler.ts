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

import { computeNextRunAt, createAutomationStore, type AutomationStore } from './automation-store.js'

/** Production tick cadence. Minute schedules are the finest grain this batch admits. */
const DEFAULT_INTERVAL_MS = 30_000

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
    deps.ledger.commit({ definitions: plan.definitions, runs: [...ledger.runs, ...plan.runs] })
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

/** R11 main-side construction. Kept here so `index.ts` gains one import and one spread. */
export function createAutomationWiring(paths: SagePaths) {
  const store = createAutomationStore({
    definitionsFile: join(paths.root, 'automation', 'definitions.v1'),
    runsFile: join(paths.root, 'automation', 'runs.v1'),
    now: () => new Date().toISOString(),
    nextId: () => randomUUID(),
    randomKey: () => randomBytes(32),
  })
  const scheduler = createAutomationScheduler({
    ledger: store,
    now: () => new Date().toISOString(),
    runId: () => randomUUID(),
  })
  scheduler.start()
  return {
    providers: {
      automation: () => store.snapshot(scheduler.state()),
      automationWrite: (request: AutomationWriteRequest) => store.writeRequest(request),
    },
    stop: () => scheduler.stop(),
  }
}
