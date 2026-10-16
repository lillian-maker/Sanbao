/** L1-C (ADR-0323): the draft-custody admission family — the five-step profile, the
 *  active-session candidate rule, the per-step failure vocabulary and the detail guard. */
import { describe, expect, it, vi } from 'vitest'

import {
  admitDraftCustodyEffect,
  isDraftCustodyDispatchDetail,
  type DraftCustodyAdmissionPorts,
  type DraftCustodyIntent,
} from '../src/appservice/draft-custody-admission.js'

const intent: DraftCustodyIntent = {
  family: 'draft-custody',
  requestId: 'draft-fixture-1',
  operation: 'draft.create',
  candidate: { kind: 'active-session' },
  payload: { rawInput: '把季度复盘整理成对外说明' },
}

const STATUS = { state: 'unlocked' as const, drafts: [] }

function ports(overrides: Partial<DraftCustodyAdmissionPorts> = {}): DraftCustodyAdmissionPorts {
  return {
    verifyCaller: async () => ({ state: 'allowed', value: { bindingRef: 'caller:1' } }),
    resolveActiveContext: async () => ({
      state: 'allowed',
      value: {
        scope: 'request',
        callerBindingRef: 'caller:1',
        sessionRef: 'session:1',
        matterRef: 'matter:1',
        revisionRef: 'revision:1',
        generation: '1',
      },
    }),
    matchCandidate: async () => ({ state: 'allowed', value: { candidateRef: 'matter:1' } }),
    resolveIdentityPolicy: async () => ({ state: 'allowed', value: { decisionRef: 'decision:1', actorScopeRef: 'actor:1' } }),
    dispatch: async () => ({
      state: 'receipt',
      receiptRef: 'receipt:draft-create',
      detail: { kind: 'draft-created', status: STATUS },
    }),
    ...overrides,
  }
}

const call = (overrides: Partial<DraftCustodyAdmissionPorts> = {}, testIntent: DraftCustodyIntent = intent) =>
  admitDraftCustodyEffect({ intent: testIntent, correlation: 'correlation:1', ports: ports(overrides) })

describe('the draft-custody family (ADR-0323)', () => {
  it('runs the five-step profile and returns the receipt with its family detail', async () => {
    const result = await call()
    expect(result).toMatchObject({
      state: 'dispatched',
      correlation: 'correlation:1',
      receiptRef: 'receipt:draft-create',
      detail: { kind: 'draft-created' },
    })
  })

  it('rejects a non-active-session candidate as stale and names every moved step', async () => {
    const drifted = await call({}, { ...intent, candidate: { kind: 'matter', matterRef: 'matter:1' } } as never)
    expect(drifted).toMatchObject({ state: 'stale', code: 'protected-effect-stale', stage: 'candidate-match' })

    const cases = [
      [{ verifyCaller: async () => ({ state: 'unavailable' as const }) }, 'caller', 'unavailable'],
      [{ resolveActiveContext: async () => ({ state: 'stale' as const }) }, 'context', 'stale'],
      [{ resolveIdentityPolicy: async () => ({ state: 'denied' as const }) }, 'identity-policy', 'denied'],
    ] as const
    for (const [overrides, stage, state] of cases) {
      expect(await call(overrides), stage).toMatchObject({ state, stage })
    }
  })

  it('keeps a missing dispatch port retryable and a thrown dispatch unknown', async () => {
    const noDispatch = await admitDraftCustodyEffect({ intent, correlation: 'correlation:1', ports: ports({ dispatch: undefined }) })
    expect(noDispatch).toMatchObject({ state: 'unavailable', stage: 'dispatch', retryable: true })

    expect(await call({ dispatch: async () => { throw new Error('probe') } }))
      .toMatchObject({ state: 'outcome-unknown', code: 'protected-effect-outcome-unknown' })

    expect(await call({ dispatch: async () => ({ state: 'refused', code: 'draft-create-refused' }) }))
      .toMatchObject({ state: 'refused', code: 'draft-create-refused' })
  })

  it('validates the family detail guard per kind', () => {
    const outcome = { state: 'settled' as const, draftId: 'draft-1', matterRef: 'receipt:1' }
    expect(isDraftCustodyDispatchDetail({ kind: 'draft-created', status: STATUS })).toBe(true)
    expect(isDraftCustodyDispatchDetail({ kind: 'draft-updated', draftId: 'draft-1', status: STATUS })).toBe(true)
    expect(isDraftCustodyDispatchDetail({ kind: 'draft-canceled', draftId: '', status: STATUS })).toBe(false)
    expect(isDraftCustodyDispatchDetail({ kind: 'draft-reconciled', draftId: 'draft-1', outcome })).toBe(true)
    // The reconcile outcome's identity must equal the detail's draftId — no drifted receipts.
    expect(isDraftCustodyDispatchDetail({ kind: 'draft-reconciled', draftId: 'draft-2', outcome })).toBe(false)
    expect(isDraftCustodyDispatchDetail({ kind: 'draft-reconciled', draftId: 'draft-1', outcome: { state: 'made-up', draftId: 'draft-1' } })).toBe(false)
  })

  it.each([
    ['draft.create', { rawInput: '首个事项草案' }, { kind: 'draft-created', status: STATUS }],
    ['draft.update', { draftId: 'draft:1', fields: { goal: '目标' } }, { kind: 'draft-updated', draftId: 'draft:1', status: STATUS }],
    ['draft.cancel', { draftId: 'draft:1' }, { kind: 'draft-canceled', draftId: 'draft:1', status: STATUS }],
    ['draft.reconcile', { draftId: 'draft:1' }, { kind: 'draft-reconciled', draftId: 'draft:1', outcome: { state: 'settled', draftId: 'draft:1', matterRef: 'matter:1' } }],
  ] as const)('admits %s as a device draft without an active matter context', async (operation, payload, detail) => {
    const dispatch = vi.fn(async () => ({
      state: 'receipt' as const,
      receiptRef: `receipt:${operation}`,
      detail,
    }))
    const result = await admitDraftCustodyEffect({
      intent: {
        family: 'draft-custody',
        requestId: `device-${operation}`,
        operation,
        candidate: operation === 'draft.create'
          ? { kind: 'device-draft' }
          : { kind: 'device-draft', draftId: 'draft:1' },
        payload,
      } as unknown as DraftCustodyIntent,
      correlation: `device:${operation}`,
      ports: {
        verifyCaller: async () => ({ state: 'allowed', value: { bindingRef: 'caller:device' } }),
        resolveActiveContext: undefined,
        resolveDeviceDraftContext: async () => ({
          state: 'allowed',
          value: {
            scope: 'device-draft',
            callerBindingRef: 'caller:device',
            sessionRef: 'session:device',
            frameGeneration: 7,
          },
        }),
        matchDeviceDraftCandidate: async () => ({ state: 'allowed', value: { candidateRef: 'draft:1' } }),
        resolveIdentityPolicy: async () => ({ state: 'allowed', value: { decisionRef: 'decision:device', actorScopeRef: 'actor:device' } }),
        resolveFrame: async () => ({ state: 'allowed', value: { generation: 7, ready: true, contaminated: false } }),
        dispatch,
      } as unknown as DraftCustodyAdmissionPorts,
    })

    expect(result).toMatchObject({ state: 'dispatched', correlation: `device:${operation}` })
    expect(dispatch).toHaveBeenCalledTimes(1)
  })

  it('keeps the active-session path and does not substitute a device scope when it is used', async () => {
    const activeDispatch = vi.fn(async () => ({
      state: 'receipt' as const,
      receiptRef: 'receipt:active',
      detail: { kind: 'draft-created' as const, status: STATUS },
    }))
    const deviceContext = vi.fn(async () => ({ state: 'allowed' as const, value: {
      scope: 'device-draft', callerBindingRef: 'caller:1', sessionRef: 'session:device', frameGeneration: 7,
    } }))
    const result = await call({
      resolveActiveContext: ports().resolveActiveContext,
      dispatch: activeDispatch,
      resolveDeviceDraftContext: deviceContext,
    } as unknown as Partial<DraftCustodyAdmissionPorts>)

    expect(result).toMatchObject({ state: 'dispatched', detail: { kind: 'draft-created' } })
    expect(activeDispatch).toHaveBeenCalledTimes(1)
    expect(deviceContext).not.toHaveBeenCalled()
  })

  it('fails closed before any device-draft provider when caller, identity, policy, or frame is missing', async () => {
    const cases = [
      {
        name: 'caller',
        overrides: { verifyCaller: async () => ({ state: 'unavailable' as const }) },
        expected: { state: 'unavailable', stage: 'caller' },
      },
      {
        name: 'identity-policy',
        overrides: { resolveIdentityPolicy: async () => ({ state: 'denied' as const }) },
        expected: { state: 'denied', stage: 'identity-policy' },
      },
      {
        name: 'frame',
        overrides: { resolveFrame: async () => ({ state: 'unavailable' as const }) },
        expected: { state: 'unavailable', stage: 'frame' },
      },
    ] as const

    for (const testCase of cases) {
      const dispatch = vi.fn(async () => ({
        state: 'receipt' as const,
        receiptRef: 'receipt:must-not-run',
        detail: { kind: 'draft-created' as const, status: STATUS },
      }))
      const result = await admitDraftCustodyEffect({
        intent: {
          family: 'draft-custody',
          requestId: `missing-${testCase.name}`,
          operation: 'draft.create',
          candidate: { kind: 'device-draft' },
          payload: { rawInput: '不能越过准入' },
        } as unknown as DraftCustodyIntent,
        correlation: `missing:${testCase.name}`,
        ports: {
          verifyCaller: async () => ({ state: 'allowed', value: { bindingRef: 'caller:device' } }),
          resolveActiveContext: undefined,
          resolveDeviceDraftContext: async () => ({ state: 'allowed', value: {
            scope: 'device-draft', callerBindingRef: 'caller:device', sessionRef: 'session:device', frameGeneration: 7,
          } }),
          matchDeviceDraftCandidate: async () => ({ state: 'allowed', value: { candidateRef: 'draft:1' } }),
          resolveIdentityPolicy: async () => ({ state: 'allowed', value: { decisionRef: 'decision:device', actorScopeRef: 'actor:device' } }),
          resolveFrame: async () => ({ state: 'allowed', value: { generation: 7, ready: true, contaminated: false } }),
          dispatch,
          ...testCase.overrides,
        } as unknown as DraftCustodyAdmissionPorts,
      })

      expect(result, testCase.name).toMatchObject(testCase.expected)
      expect(dispatch, testCase.name).not.toHaveBeenCalled()
    }
  })

  it('does not reveal whether an unknown device draft exists', async () => {
    const dispatch = vi.fn()
    const result = await admitDraftCustodyEffect({
      intent: {
        family: 'draft-custody',
        requestId: 'unknown-device-draft',
        operation: 'draft.update',
        candidate: { kind: 'device-draft', draftId: 'draft:unknown' },
        payload: { draftId: 'draft:unknown', fields: { goal: 'x' } },
      } as unknown as DraftCustodyIntent,
      correlation: 'unknown-device-draft',
      ports: {
        verifyCaller: async () => ({ state: 'allowed', value: { bindingRef: 'caller:device' } }),
        resolveActiveContext: undefined,
        resolveDeviceDraftContext: async () => ({ state: 'allowed', value: {
          scope: 'device-draft', callerBindingRef: 'caller:device', sessionRef: 'session:device', frameGeneration: 7,
        } }),
        matchDeviceDraftCandidate: async () => ({ state: 'unavailable' as const }),
        resolveIdentityPolicy: async () => ({ state: 'allowed', value: { decisionRef: 'decision:device', actorScopeRef: 'actor:device' } }),
        dispatch,
      } as unknown as DraftCustodyAdmissionPorts,
    })

    expect(result).toMatchObject({ state: 'unavailable', stage: 'candidate-match' })
    expect(JSON.stringify(result)).not.toContain('draft:unknown')
    expect(dispatch).not.toHaveBeenCalled()
  })
})
