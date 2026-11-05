import { describe, expect, it } from 'vitest'

import { createUnavailableFirstService } from '../src/appservice/composition.js'
import { handleSageServiceRequest } from '../src/appservice/route-skeleton.js'
import { withProjectionReadTestAdmission } from './support/projection-read-test-runner.js'

/**
 * Ticket 045 (US-206~208): the user menu and the profile page must read one identity projection
 * owned by Electron main — never a second copy, never a renderer-side claim, and never a name the
 * shell keeps after the identity stops being verifiable.
 *
 * Seams: S1 (`/.sage/state` projection) and the served document's own script (same harness as
 * appservice-command-outcome.spec.ts). No ctx.get and no new ports: the value is the one main
 * already injects through `authSnapshot`.
 */

function stateWith(auth: { status: string; displayName: string | null }): Promise<Record<string, unknown>> {
  const providers = withProjectionReadTestAdmission(createUnavailableFirstService(null, {
    authSnapshot: () => ({ status: auth.status as 'signed-in', displayName: auth.displayName }),
  }))
  const request = new Request('dsh-app://app/.sage/state', { method: 'GET' })
  return handleSageServiceRequest(request, {
    providers,
    callerBinding: { correlation: 'c-45' },
  } as never).then((response) => response.json() as Promise<Record<string, unknown>>)
}

function serviceBlock(payload: Record<string, unknown>): Record<string, unknown> {
  return (payload.service ?? {}) as Record<string, unknown>
}

describe('identity projection is single-sourced from main', () => {
  it('projects the main snapshot verbatim for signed-in, pending and signed-out', async () => {
    expect(serviceBlock(await stateWith({ status: 'signed-in', displayName: 'Alice' })).auth)
      .toEqual({ status: 'signed-in', displayName: 'Alice' })
    expect(serviceBlock(await stateWith({ status: 'pending', displayName: null })).auth)
      .toEqual({ status: 'pending', displayName: null })
    expect(serviceBlock(await stateWith({ status: 'signed-out', displayName: null })).auth)
      .toEqual({ status: 'signed-out', displayName: null })
  })
})
