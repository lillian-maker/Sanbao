import { describe, expect, it } from 'vitest'

import { IDENTITY_EXEMPT_PATHS, shouldGateIdentity } from '../src/appservice/identity-route-gate.js'

describe('identity route gate (A3)', () => {
  it('gates every product command and read route', () => {
    for (const path of [
      '/.sage/state',
      '/.sage/actions',
      '/.sage/actions/prepare',
      '/.sage/session/send',
      '/.sage/session/stop',
      '/.sage/session/approval-answer',
      '/.sage/draft/create',
      '/.sage/matter/link',
      '/.sage/workspace/adopt',
      '/.sage/context/select',
      '/.sage/session/stream',
    ]) {
      expect(shouldGateIdentity(path)).toBe(true)
    }
  })

  it('never gates the identity recovery and local-status routes', () => {
    // Login/logout must stay reachable from a signed-out state; bootstrap, device preferences,
    // the local settings families and the local extensions store are local projections that
    // must never trigger a network refresh.
    expect([...IDENTITY_EXEMPT_PATHS].sort()).toEqual([
      '/.sage/bootstrap',
      '/.sage/device-preferences',
      '/.sage/extensions',
      '/.sage/login',
      '/.sage/logout',
      '/.sage/settings',
    ])
    for (const path of IDENTITY_EXEMPT_PATHS) expect(shouldGateIdentity(path)).toBe(false)
  })

  it('does not claim paths outside the product service prefix', () => {
    expect(shouldGateIdentity('/index.html')).toBe(false)
    expect(shouldGateIdentity('/.sage')).toBe(false)
    expect(shouldGateIdentity('/.sagex/state')).toBe(false)
  })
})
