/**
 * BR-73 / BR-74 / BR-75: one main-owned root lifecycle controller uniting:
 * - Root eligibility & access-generation tracking (RG10)
 * - Device-level auth gate (RG09)
 * - Synchronous session-end revocation & awaitable dispatcher drain (RG11 / RG13)
 * - Fail-closed Host boot-failure cleanup keeping the root lock unless Host exited cleanly (RG12)
 */
import { createRootEligibility, type RootEligibility } from '../../base/root-eligibility.js'
import { createDeviceAuthFacade, type DeviceAuthFacade } from '../authority/device-auth-facade.js'
import type { ManagedStop } from './host-stop.js'
import { drainRoot, type DrainOutcome, type DrainOwner } from './root-drain.js'
import { createStopCoordinator, type StopResult } from './root-stop-coordinator.js'

export interface RootLifecycleDeps {
  readonly rootEligibility?: RootEligibility
  readonly isSignedIn: () => boolean
  readonly invalidateActiveMatterContext: () => void
  readonly abortSessionStreams: () => void
  readonly closeCompanionBrowser: () => void | Promise<unknown>
  readonly stopInbox: () => void | Promise<unknown>
  readonly stopAutomation: () => void | Promise<unknown>
  readonly revokeMobileBridge: () => Promise<unknown>
  readonly closeOidcLoopback?: () => Promise<unknown>
  readonly restartDispatchers?: () => void
  readonly drainTimeoutMs?: number
}

export interface RootLifecycleController {
  readonly eligibility: RootEligibility
  readonly deviceAuth: DeviceAuthFacade
  readonly activate: (canonicalRoot: string) => void
  readonly businessAvailability: () => { readonly available: true } | { readonly available: false; readonly code: string }
  readonly currentRootGeneration: () => number | null
  readonly onSessionStarted: (canonicalRoot: string) => void
  readonly onSessionEnded: (reason: 'sign-out' | 'identity-lost') => Promise<DrainOutcome>
  readonly lastSessionDrain: () => Promise<DrainOutcome> | null
}

export function createRootLifecycleController(deps: RootLifecycleDeps): RootLifecycleController {
  const eligibility = deps.rootEligibility ?? createRootEligibility()
  const deviceAuth = createDeviceAuthFacade({
    isRootActive: () => eligibility.current() !== null,
    isSignedIn: deps.isSignedIn,
  })
  let pendingDrain: Promise<DrainOutcome> | null = null

  const runSessionDrain = (): Promise<DrainOutcome> => {
    const owners: DrainOwner[] = [
      {
        name: 'inbox',
        stop: async () => {
          await deps.stopInbox()
          return { state: 'stopped' }
        },
      },
      {
        name: 'automation',
        stop: async () => {
          await deps.stopAutomation()
          return { state: 'stopped' }
        },
      },
      {
        name: 'mobile-bridge',
        stop: async () => {
          await deps.revokeMobileBridge()
          return { state: 'stopped' }
        },
      },
      ...(deps.closeOidcLoopback === undefined
        ? []
        : [{
            name: 'oidc-loopback',
            stop: async () => {
              await deps.closeOidcLoopback!()
              return { state: 'stopped' as const }
            },
          }]),
    ]
    const promise = drainRoot({
      owners,
      ...(deps.drainTimeoutMs === undefined ? {} : { timeoutMs: deps.drainTimeoutMs }),
    })
    pendingDrain = promise
    return promise
  }

  return {
    eligibility,
    deviceAuth,
    activate: (canonicalRoot) => {
      eligibility.activate(canonicalRoot)
      deviceAuth.beginSession()
    },
    businessAvailability: () => {
      const admitted = eligibility.admit()
      if (admitted.state === 'refused') return { available: false as const, code: admitted.code }
      const gate = deviceAuth.businessGate()
      return gate.state === 'available' ? { available: true as const } : { available: false as const, code: gate.code }
    },
    currentRootGeneration: () => eligibility.current()?.generation ?? null,
    onSessionStarted: (canonicalRoot) => {
      deviceAuth.beginSession()
      eligibility.activate(canonicalRoot)
      deps.restartDispatchers?.()
    },
    onSessionEnded: (reason) => {
      // Synchronous fail-closed boundary: close gate, bump generation away, abort active streams & preview.
      eligibility.invalidate()
      deviceAuth.endSession(reason)
      deps.invalidateActiveMatterContext()
      deps.abortSessionStreams()
      void Promise.resolve(deps.closeCompanionBrowser()).catch(() => undefined)
      return runSessionDrain()
    },
    lastSessionDrain: () => pendingDrain,
  }
}

export async function handleBootFailureShutdown(input: {
  readonly host: { readonly stopWithFacts: (budgetMs?: number) => Promise<ManagedStop> } | null
  readonly releaseLock: () => void
  readonly budgetMs?: number
}): Promise<StopResult> {
  const coordinator = createStopCoordinator({
    drain: async () => {
      if (input.host === null) {
        return { drain: { state: 'drained' }, host: { state: 'stopped' } }
      }
      const host = await input.host.stopWithFacts(input.budgetMs)
      return { drain: { state: 'drained' }, host }
    },
    releaseLock: input.releaseLock,
  })
  return coordinator.stop('boot-failure')
}
