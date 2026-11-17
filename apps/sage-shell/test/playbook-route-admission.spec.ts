import { describe, expect, it } from 'vitest'

import { createUnavailableFirstService } from '../src/appservice/composition.js'
import { handleSageServiceRequest } from '../src/appservice/route-skeleton.js'
import type { PlaybookOutcome } from '../src/appservice/contracts.js'

/**
 * Audit must-fix (2026-11-18): `runPlaybook` used to run the session-core precheck only while a
 * matter was active. With no matter selected the route skipped admission entirely and dispatched
 * agent turns, with `executeStep` falling back to the first workspace of the fold. A run is a
 * protected effect and must admit every time.
 */

const RUN = {
  runRef: 'run:1',
  playbookRef: 'pb-1',
  playbookName: '上架前检查',
  stepCount: 1,
  startedAt: '2026-11-18T00:00:00.000Z',
  steps: [],
}

const ADMITTED_PORTS = {
  verifyCaller: async () => ({ state: 'allowed' as const, value: { bindingRef: 'caller:1' } }),
  resolveActiveContext: async () => ({
    state: 'allowed' as const,
    value: {
      scope: 'request' as const,
      callerBindingRef: 'caller:1',
      sessionRef: 's:1',
      matterRef: 'matter:1',
      revisionRef: 'rev:1',
      generation: '1',
    },
  }),
  matchCandidate: async () => ({ state: 'allowed' as const, value: { candidateRef: 'matter:1' } }),
  resolveIdentityPolicy: async () => ({ state: 'allowed' as const, value: { decisionRef: 'dec:1', actorScopeRef: 'act:1' } }),
}

const ACTIVE = {
  state: 'active' as const,
  contextGeneration: 1,
  matterId: 'matter:1',
  revisionId: 'rev:1',
  workspaceRef: 'ws:1',
  frameGeneration: 1,
}

const post = (providers: ReturnType<typeof createUnavailableFirstService>, body: unknown): Promise<Response> =>
  handleSageServiceRequest(
    new Request('dsh-app://app/.sage/playbook', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    { callerBinding: { correlation: 'c-pb' }, providers } as never,
  )

describe('the playbook run route admits every time', () => {
  it('refuses to run with no active matter instead of dispatching unadmitted', async () => {
    let ran = false
    const providers = createUnavailableFirstService(null, {
      activeMatterContext: () => ({ state: 'inactive', contextGeneration: 0 }),
      // `resolveIdentityPolicy` is present, so the old guard's first operand was true; the old code
      // still skipped the precheck because the active-matter operand was false.
      protectedEffectPorts: { resolveIdentityPolicy: ADMITTED_PORTS.resolveIdentityPolicy },
      playbookRun: async () => { ran = true; return { state: 'started', run: RUN } },
    })
    const body = await (await post(providers, { action: 'run', playbookRef: 'pb-1' })).json() as { state: string }
    expect(body.state).toBe('refused')
    expect(ran).toBe(false)
  })

  it('still runs when the full admission allows', async () => {
    let ran = false
    const providers = createUnavailableFirstService(null, {
      activeMatterContext: () => ACTIVE,
      protectedEffectPorts: ADMITTED_PORTS,
      playbookRun: async () => { ran = true; return { state: 'started', run: RUN } },
    })
    const body = await (await post(providers, { action: 'run', playbookRef: 'pb-1' })).json() as PlaybookOutcome
    expect(body).toMatchObject({ state: 'started' })
    expect(ran).toBe(true)
  })

  it('saving stays device-local and does not require an active matter', async () => {
    let saved = false
    const providers = createUnavailableFirstService(null, {
      activeMatterContext: () => ({ state: 'inactive', contextGeneration: 0 }),
      protectedEffectPorts: { resolveIdentityPolicy: ADMITTED_PORTS.resolveIdentityPolicy },
      playbookSave: () => {
        saved = true
        return { state: 'saved', playbook: { playbookRef: 'pb-1', name: 'x', savedFrom: 'delivery', createdAt: 't', steps: [{ ordinal: 1, instruction: 'y', expertRef: null }] } }
      },
    })
    const body = await (await post(providers, { action: 'save', name: 'x', steps: [{ instruction: 'y' }] })).json() as { state: string }
    expect(body.state).toBe('saved')
    expect(saved).toBe(true)
  })
})
