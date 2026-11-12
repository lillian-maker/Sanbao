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
    // the device preference write, the local settings families and the local extensions store
    // are local projections that must never trigger a network refresh. `/.sage/preferences`
    // joined on 2026-10-21 (ADR-0384): its write lands only in <Sage root>/preferences/.
    // T12 joined 2026-10-24: a knowledge-base create writes only inside the Sage data root.
    // QDR.P07 joined 2026-10-25: a project/issue write is device-local collaboration data and
    // claims no matter, session or external project system — same exemption class as the above.
    // Figma inbox/billing/graph joins: device-local channel config, estimate records and graph
    // data — none claims a matter, session or external service.
    expect([...IDENTITY_EXEMPT_PATHS].sort()).toEqual([
      '/.sage/billing',
      '/.sage/bootstrap',
      '/.sage/collaboration',
      '/.sage/device-preferences',
      '/.sage/experts',
      '/.sage/extensions',
      '/.sage/inbox/channels',
      '/.sage/inbox/messages',
      '/.sage/knowledge/bases',
      '/.sage/knowledge/graph',
      '/.sage/login',
      '/.sage/logout',
      '/.sage/memory',
      '/.sage/preferences',
      '/.sage/reviews',
      '/.sage/settings',
      '/.sage/teams',
    ])
    for (const path of IDENTITY_EXEMPT_PATHS) expect(shouldGateIdentity(path)).toBe(false)
  })

  it('still gates every product route that leaves the local data root', () => {
    // Negative control for the exemption: adding a local-preference path must not turn the gate
    // into a blanket. These routes reach the Host, matter context or session state, so a stale
    // identity must keep stopping them before dispatch.
    for (const path of ['/.sage/state', '/.sage/session/send', '/.sage/session/resume', '/.sage/workspace/adopt', '/.sage/artifacts/open']) {
      expect(shouldGateIdentity(path), path).toBe(true)
    }
  })

  it('does not claim paths outside the product service prefix', () => {
    expect(shouldGateIdentity('/index.html')).toBe(false)
    expect(shouldGateIdentity('/.sage')).toBe(false)
    expect(shouldGateIdentity('/.sagex/state')).toBe(false)
  })
})
