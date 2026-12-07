/** BR-73/74/75/78: one quit path for every exit reason.
 *
 *  Dispatch owners stop first (inbox polling, domain automation, mobile bridge), then the
 *  Host stops under a budget. Only a clean Host exit counts as `stopped`; a rejected stop is
 *  `failed` and an over-budget stop is `unknown`, so the coordinator answers `lock-kept`.
 *  Boot-time lock acquisition and the logout/identity-lost branches stay with later slices.
 */
import { drainRoot, type DrainOwner } from './root-drain.js'
import type { ManagedStop } from './host-stop.js'
import { createStopCoordinator, type StopCoordinator } from './root-stop-coordinator.js'

const DEFAULT_HOST_STOP_BUDGET_MS = 5000

export interface QuitDrainInput {
  readonly stopInbox: () => void | Promise<unknown>
  readonly stopAutomation: () => void | Promise<unknown>
  readonly revokeMobileBridge: () => Promise<unknown>
  readonly closeOidcLoopback?: () => Promise<unknown>
  readonly abortSessionStreams?: () => void
  readonly disposeCompanionBrowser?: () => void | Promise<unknown>
  readonly stopHost: () => Promise<unknown>
  readonly stopHostManaged?: () => Promise<ManagedStop>
  readonly releaseLock?: () => void
  readonly hostStopBudgetMs?: number
}

export function createQuitDrain(input: QuitDrainInput): StopCoordinator {
  const budgetMs = input.hostStopBudgetMs ?? DEFAULT_HOST_STOP_BUDGET_MS
  const stopHostWithBudget = async (): Promise<ManagedStop> => {
    if (input.stopHostManaged !== undefined) return input.stopHostManaged()
    let timer: NodeJS.Timeout | undefined
    const stopped = input.stopHost().then(
      () => ({ state: 'stopped' as const }),
      (error: unknown) => ({ state: 'failed' as const, reason: error instanceof Error ? error.message : 'host stop rejected' }),
    )
    const timeout = new Promise<ManagedStop>((resolve) => {
      timer = setTimeout(() => { resolve({ state: 'unknown', reason: `host stop exceeded ${String(budgetMs)}ms` }) }, budgetMs)
    })
    try { return await Promise.race([stopped, timeout]) } finally { if (timer !== undefined) clearTimeout(timer) }
  }
  const owners: DrainOwner[] = [
    { name: 'inbox', stop: async () => { await input.stopInbox(); return { state: 'stopped' } } },
    { name: 'automation', stop: async () => { await input.stopAutomation(); return { state: 'stopped' } } },
    { name: 'mobile-bridge', stop: async () => { await input.revokeMobileBridge(); return { state: 'stopped' } } },
    ...(input.closeOidcLoopback === undefined
      ? []
      : [{ name: 'oidc-loopback', stop: async () => { await input.closeOidcLoopback!(); return { state: 'stopped' as const } } }]),
    ...(input.abortSessionStreams === undefined
      ? []
      : [{ name: 'session-streams', stop: async () => { input.abortSessionStreams!(); return { state: 'stopped' as const } } }]),
    ...(input.disposeCompanionBrowser === undefined
      ? []
      : [{ name: 'companion-browser', stop: async () => { await input.disposeCompanionBrowser!(); return { state: 'stopped' as const } } }]),
  ]
  return createStopCoordinator({
    drain: async () => ({
      drain: await drainRoot({
        owners,
        timeoutMs: budgetMs,
      }),
      host: await stopHostWithBudget(),
    }),
    releaseLock: input.releaseLock ?? (() => undefined),
  })
}
