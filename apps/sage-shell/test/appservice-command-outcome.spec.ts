import { describe, expect, it } from 'vitest'

import { handleSageServiceRequest } from '../src/appservice/route-skeleton.js'
import { createUnavailableFirstService, PRODUCTION_FAIL_CLOSED_PORTS } from '../src/appservice/composition.js'
import type { CommandPipelinePorts, SageActionIntentV2 } from '../src/appservice/command-contracts.js'
import { identityResolutionDenied } from './fixtures/command-fakes.js'
import { withProjectionReadTestAdmission } from './support/projection-read-test-runner.js'

/**
 * Ticket 001 (US-117~123): the three command result states must reach the surface as three
 * different entry sets, and a not-ready command must never be rendered as a failure.
 *
 * The renderer cases compile only this repository's own rendered document (same seam as
 * renderer-state-parse.spec.ts); payloads arrive through the fetch stub, never into the body.
 */

const intent: SageActionIntentV2 = {
  matterId: 'm1',
  revisionId: 'r1',
  actionType: 'start-attempt',
  actionScope: 'revision',
  payload: {},
  origin: 'renderer-action',
}

const passingPorts: CommandPipelinePorts = {
  ...PRODUCTION_FAIL_CLOSED_PORTS,
  checkAuthorizationAvailability: () => ({ ok: true as const }),
  resolveIdentityPolicy: () => ({ kind: 'authorized' as const, actor: {}, authoritySnapshot: {} }),
  strictRehydrate: () => ({ matter: {} as never, current: true }),
  resolveTarget: () => ({ targetRequirement: {} }),
  resolveCompatibility: () => ({ outcome: 'equivalent' as const }),
  resolveRegistry: () => ({ mapping: {} as never }),
  preflightAvailability: () => ({ ok: true as const }),
  persistPreparation: () => ({ persisted: true as const }),
  dispatchOperation: () => ({ receipt: { receiptRef: 'receipt-1' } }),
}

function createService(commandPorts?: CommandPipelinePorts) {
  const providers = withProjectionReadTestAdmission(
    createUnavailableFirstService(null, commandPorts === undefined ? {} : { commandPorts }),
  )
  return {
    dispatch: async (body: unknown) => handleSageServiceRequest(
      new Request('dsh-app://app/.sage/actions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
      { callerBinding: { correlation: 'cb-1' }, providers },
    ),
    readState: async () => handleSageServiceRequest(
      new Request('dsh-app://app/.sage/state'),
      { callerBinding: { correlation: 'cb-1' }, providers },
    ),
  }
}

interface ProjectedCommand {
  readonly correlation: string
  readonly outcome: string
  readonly code: string | null
  readonly retryable: boolean
}

interface ProjectedState {
  readonly service: { readonly command: ProjectedCommand | null }
}

async function stateOf(response: Response): Promise<ProjectedState> {
  return await response.json() as ProjectedState
}

describe('command outcome projection at the S1 route', () => {
  it('carries no command slot at all before anything is dispatched', async () => {
    const service = createService()
    const state = await stateOf(await service.readState())
    expect(state.service.command).toBeNull()
  })

  it('projects a provider-less command as not-ready, keeping the machine code and its retryable flag', async () => {
    const service = createService()
    const denial = await stateOf(await service.dispatch(intent))
    expect(denial).toMatchObject({ code: 'identity-unavailable', stage: 'identity-policy', retryable: true })

    const state = await stateOf(await service.readState())
    expect(state.service.command).toMatchObject({
      outcome: 'not-ready',
      code: 'identity-unavailable',
      retryable: true,
    })
    expect(typeof state.service.command.correlation).toBe('string')
  })

  it('projects outcome-unknown as its own state, distinct from availability unknown and from failure', async () => {
    const service = createService({ ...passingPorts, dispatchOperation: () => ({ outcome: 'outcome-unknown' as const }) })
    const denial = await stateOf(await service.dispatch(intent))
    expect(denial).toMatchObject({ code: 'outcome-unknown', stage: 'dispatch', retryable: false })

    const state = await stateOf(await service.readState())
    expect(state.service.command).toMatchObject({ outcome: 'unknown', code: 'outcome-unknown', retryable: false })
  })

  it('projects a determinate policy denial as failed, not as not-ready', async () => {
    const service = createService({
      ...passingPorts,
      resolveIdentityPolicy: () => identityResolutionDenied('policy-not-active'),
    })
    const denial = await stateOf(await service.dispatch(intent))
    expect(denial).toMatchObject({ code: 'policy-denied', retryable: false })

    const state = await stateOf(await service.readState())
    expect(state.service.command).toMatchObject({ outcome: 'failed', code: 'policy-denied', retryable: false })
  })

  it('projects an accepted command as settled with no denial code', async () => {
    const service = createService(passingPorts)
    await service.dispatch(intent)
    const state = await stateOf(await service.readState())
    expect(state.service.command).toMatchObject({ outcome: 'settled', code: null, retryable: false })
  })

  it('never lets a machine path or a secret-shaped value reach the projected slot', async () => {
    const service = createService()
    await service.dispatch(intent)
    const state = await stateOf(await service.readState())
    const text = JSON.stringify(state.service.command)
    expect(text).not.toMatch(/\//u)
    expect(text).not.toMatch(/Users|\.\.\//u)
    expect(text).not.toMatch(/sk-[A-Za-z0-9]/u)
  })
})
