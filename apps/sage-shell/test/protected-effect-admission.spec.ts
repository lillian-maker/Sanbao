import { describe, expect, it, vi } from 'vitest'
import { admitProtectedEffect } from '../src/appservice/protected-effect-admission.js'
import type {
  ProtectedEffectAdmissionPorts,
  ProtectedEffectAdmissionStep,
  ProtectedEffectStepResult,
  RequestScopedActiveContext,
  SessionCoreProtectedEffectIntent,
} from '../src/appservice/protected-effect-admission.js'

const intent: SessionCoreProtectedEffectIntent = {
  family: 'session-core',
  requestId: 'request-1',
  operation: 'session.send',
  candidate: { kind: 'matter', matterRef: 'matter-1' },
  payload: { message: 'hello' },
}

const activeContext: RequestScopedActiveContext = {
  scope: 'request',
  callerBindingRef: 'caller-binding-1',
  sessionRef: 'session-1',
  matterRef: 'matter-1',
  revisionRef: 'revision-1',
  generation: 'generation-1',
}

function allowed<T>(value: T): ProtectedEffectStepResult<T> {
  return { state: 'allowed', value }
}

function recordingPorts(): {
  readonly ports: ProtectedEffectAdmissionPorts
  readonly calls: string[]
  readonly dispatchSpy: ReturnType<typeof vi.fn>
} {
  const calls: string[] = []
  const dispatchSpy = vi.fn(async () => {
    calls.push('dispatch')
    return { state: 'receipt' as const, receiptRef: 'receipt-1' }
  })
  const ports: ProtectedEffectAdmissionPorts = {
    verifyCaller: async () => {
      calls.push('caller')
      return allowed({ bindingRef: 'caller-binding-1' })
    },
    resolveActiveContext: async () => {
      calls.push('context')
      return allowed(activeContext)
    },
    matchCandidate: async () => {
      calls.push('candidate-match')
      return allowed({ candidateRef: 'candidate-1' })
    },
    resolveIdentityPolicy: async (request) => {
      calls.push('identity-policy')
      expect(request.context).toEqual(activeContext)
      return allowed({ decisionRef: 'decision-1', actorScopeRef: 'actor-scope-1' })
    },
    resolveTarget: async () => {
      calls.push('target')
      return allowed({ targetRef: 'target-1' })
    },
    resolveCompatibility: async () => {
      calls.push('compatibility')
      return allowed({ evaluationRef: 'evaluation-1', outcome: 'equivalent' })
    },
    resolveRegistry: async () => {
      calls.push('registry')
      return allowed({ mappingRef: 'mapping-1' })
    },
    preflight: async () => {
      calls.push('preflight')
      return allowed({ preflightRef: 'preflight-1' })
    },
    persist: async () => {
      calls.push('persistence')
      return allowed({ operationRef: 'operation-1', dispatchRef: 'dispatch-1' })
    },
    dispatch: dispatchSpy,
  }
  return { ports, calls, dispatchSpy }
}

function omitPort(
  ports: ProtectedEffectAdmissionPorts,
  key: keyof ProtectedEffectAdmissionPorts,
): ProtectedEffectAdmissionPorts {
  const copy = { ...ports }
  delete (copy as { [name: string]: unknown })[key]
  return copy
}

function replacePortWithState(
  ports: ProtectedEffectAdmissionPorts,
  key: Exclude<keyof ProtectedEffectAdmissionPorts, 'dispatch'>,
  state: 'unavailable' | 'denied' | 'stale',
): ProtectedEffectAdmissionPorts {
  return {
    ...ports,
    [key]: async () => ({ state }),
  } as ProtectedEffectAdmissionPorts
}

describe('admitProtectedEffect', () => {
  it('checks the request-scoped authorities in fixed order before one async dispatch', async () => {
    const { ports, calls, dispatchSpy } = recordingPorts()

    const result = await admitProtectedEffect({ intent, correlation: 'correlation-1', ports })

    expect(result).toEqual({
      state: 'dispatched',
      correlation: 'correlation-1',
      operationRef: 'operation-1',
      receiptRef: 'receipt-1',
    })
    expect(calls).toEqual([
      'caller',
      'context',
      'candidate-match',
      'identity-policy',
      'target',
      'compatibility',
      'registry',
      'preflight',
      'persistence',
      'dispatch',
    ])
    expect(dispatchSpy).toHaveBeenCalledTimes(1)
    expect(dispatchSpy).toHaveBeenCalledWith(expect.objectContaining({
      context: activeContext,
      operationRef: 'operation-1',
      dispatchRef: 'dispatch-1',
    }))
  })

  // T19 (ADR-0490): the compatibility fact seam must carry `historicalMatrix` — dropping it made
  // every generation-local admission fail closed at persistence (the fact's matrixId names an
  // artifact outside the shipped bundle, so persist cannot re-derive its bytes).
  it('carries the compatibility fact\'s historicalMatrix through persistence and dispatch', async () => {
    const historicalMatrix = {
      matrixId: 'urn:sage:compatibility-matrix:sha256:8948ec30f76caf024a4d945708e2b24ce06ee5693404bd0a2011b2c42911ed5e',
      canonicalBytesDigest: 'sha256:8948ec30f76caf024a4d945708e2b24ce06ee5693404bd0a2011b2c42911ed5e',
      artifactReference: 'urn:sage:compatibility-matrix-artifact:sha256:8948ec30f76caf024a4d945708e2b24ce06ee5693404bd0a2011b2c42911ed5e',
      canonicalBytes: '{"rules":[]}',
      revocationSource: {
        schemaVersion: 'sage.compatibility-matrix-revocation-source.v2' as const,
        canonicalizationVersion: 'sage.compatibility-matrix-revocation-canonical-json.v2' as const,
        createdAt: '2026-11-15T00:00:00.000Z',
        sourceProvenanceDigest: 'sha256:0000000000000000000000000000000000000000000000000000000000000000',
        entries: [],
        sourceId: 'urn:sage:compatibility-matrix-revocation-source:sha256:9837c233d165e19c205a31c80962917102b16768475ecef3e03bd5806ae2d5a1',
      },
    }
    const { ports, dispatchSpy } = recordingPorts()
    const persistSpy = vi.fn(ports.persist)
    const compatSpy = vi.fn(async () => allowed({
      evaluationRef: 'evaluation-1',
      outcome: 'equivalent' as const,
      historicalMatrix,
    }))
    const result = await admitProtectedEffect({
      intent,
      correlation: 'correlation-1',
      ports: { ...ports, resolveCompatibility: compatSpy, persist: persistSpy },
    })

    expect(result.state).toBe('dispatched')
    expect(persistSpy).toHaveBeenCalledWith(expect.objectContaining({
      compatibility: expect.objectContaining({ historicalMatrix }),
    }))
    expect(dispatchSpy).toHaveBeenCalledWith(expect.objectContaining({
      compatibility: expect.objectContaining({ historicalMatrix }),
    }))
  })

  it('rejects a caller binding that is not the binding used to resolve the active context', async () => {
    const { ports, calls, dispatchSpy } = recordingPorts()
    const result = await admitProtectedEffect({
      intent,
      correlation: 'correlation-binding',
      ports: {
        ...ports,
        resolveActiveContext: async () => {
          calls.push('context')
          return allowed({ ...activeContext, callerBindingRef: 'different-caller' })
        },
      },
    })

    expect(result).toEqual({
      state: 'denied',
      code: 'protected-effect-denied',
      stage: 'context',
      retryable: false,
      correlation: 'correlation-binding',
    })
    expect(calls).toEqual(['caller', 'context'])
    expect(dispatchSpy).not.toHaveBeenCalled()
  })

  it('marks a matter candidate stale before identity policy when it differs from active context', async () => {
    const { ports, calls, dispatchSpy } = recordingPorts()
    const result = await admitProtectedEffect({
      intent: { ...intent, candidate: { kind: 'matter', matterRef: 'different-matter' } },
      correlation: 'correlation-stale',
      ports,
    })

    expect(result).toEqual({
      state: 'stale',
      code: 'protected-effect-stale',
      stage: 'candidate-match',
      retryable: false,
      correlation: 'correlation-stale',
    })
    expect(calls).toEqual(['caller', 'context'])
    expect(dispatchSpy).not.toHaveBeenCalled()
  })

  it('admits an active-session candidate without inventing a matter or revision in the intent', async () => {
    const { ports, dispatchSpy } = recordingPorts()
    const result = await admitProtectedEffect({
      intent: { ...intent, operation: 'session.queue.edit', candidate: { kind: 'active-session' } },
      correlation: 'correlation-active-session',
      ports,
    })

    expect(result).toMatchObject({ state: 'dispatched', receiptRef: 'receipt-1' })
    expect(dispatchSpy).toHaveBeenCalledTimes(1)
  })

  it('admits a side-chat candidate whose id agrees with the executed payload id', async () => {
    const { ports, calls, dispatchSpy } = recordingPorts()
    const result = await admitProtectedEffect({
      intent: {
        ...intent,
        operation: 'session.side-chat.read',
        candidate: { kind: 'side-chat', sideChatId: 'sc-1' },
        payload: { sideChatId: 'sc-1' },
      },
      correlation: 'correlation-side-chat',
      ports,
    })

    expect(result).toMatchObject({ state: 'dispatched', receiptRef: 'receipt-1' })
    expect(calls).toContain('candidate-match')
    expect(dispatchSpy).toHaveBeenCalledTimes(1)
  })

  it('marks a side-chat candidate stale when the payload runs a different id than the one checked', async () => {
    // The check would otherwise pass on `sc-1` while the effect operates on `sc-2`.
    const { ports, calls, dispatchSpy } = recordingPorts()
    const result = await admitProtectedEffect({
      intent: {
        ...intent,
        operation: 'session.side-chat.send',
        candidate: { kind: 'side-chat', sideChatId: 'sc-1' },
        payload: { sideChatId: 'sc-2', text: 'hello' },
      },
      correlation: 'correlation-side-chat-mismatch',
      ports,
    })

    expect(result).toEqual({
      state: 'stale',
      code: 'protected-effect-stale',
      stage: 'candidate-match',
      retryable: false,
      correlation: 'correlation-side-chat-mismatch',
    })
    expect(calls).toEqual(['caller', 'context'])
    expect(dispatchSpy).not.toHaveBeenCalled()
  })

  it('marks a side-chat candidate stale when the id is missing or empty', async () => {
    for (const candidate of [
      { kind: 'side-chat' as const },
      { kind: 'side-chat' as const, sideChatId: '' },
    ]) {
      const { ports, dispatchSpy } = recordingPorts()
      const result = await admitProtectedEffect({
        intent: {
          ...intent,
          operation: 'session.side-chat.read',
          candidate: candidate as never,
          payload: { sideChatId: 'sc-1' },
        },
        correlation: 'correlation-side-chat-shape',
        ports,
      })
      expect(result).toMatchObject({ state: 'stale', stage: 'candidate-match' })
      expect(dispatchSpy).not.toHaveBeenCalled()
    }
  })

  const requiredPorts: readonly [keyof ProtectedEffectAdmissionPorts, ProtectedEffectAdmissionStep][] = [
    ['verifyCaller', 'caller'],
    ['resolveActiveContext', 'context'],
    ['matchCandidate', 'candidate-match'],
    ['resolveIdentityPolicy', 'identity-policy'],
    ['resolveTarget', 'target'],
    ['resolveCompatibility', 'compatibility'],
    ['resolveRegistry', 'registry'],
    ['preflight', 'preflight'],
    ['persist', 'persistence'],
    ['dispatch', 'dispatch'],
  ]

  for (const [port, stage] of requiredPorts) {
    it(`fails closed when ${port} is missing`, async () => {
      const { ports, dispatchSpy } = recordingPorts()
      const result = await admitProtectedEffect({
        intent,
        correlation: `correlation-missing-${String(port)}`,
        ports: omitPort(ports, port),
      })

      expect(result).toEqual({
        state: 'unavailable',
        code: 'protected-effect-unavailable',
        stage,
        retryable: true,
        correlation: `correlation-missing-${String(port)}`,
      })
      expect(dispatchSpy).not.toHaveBeenCalled()
    })
  }

  const preDispatchPorts = requiredPorts.slice(0, -1) as readonly [
    Exclude<keyof ProtectedEffectAdmissionPorts, 'dispatch'>,
    ProtectedEffectAdmissionStep,
  ][]
  // WT-02D: a step's own code must reach the route. The compatibility step is the first one that
  // answers with a cause the caller can act on (`runtime-inventory-pending`), so the explicit
  // case below proves the seam forwards it instead of flattening it into the generic code.
  it('forwards a pre-dispatch step\'s own named code instead of the generic one', async () => {
    const { ports, dispatchSpy } = recordingPorts()
    const result = await admitProtectedEffect({
      intent,
      correlation: 'correlation-named-code',
      ports: {
        ...ports,
        resolveCompatibility: async () => ({ state: 'unavailable', code: 'runtime-inventory-pending' }),
      },
    })

    expect(result).toEqual({
      state: 'unavailable',
      code: 'runtime-inventory-pending',
      stage: 'compatibility',
      retryable: true,
      correlation: 'correlation-named-code',
    })
    expect(dispatchSpy).not.toHaveBeenCalled()
  })

  for (const state of ['unavailable', 'denied', 'stale'] as const) {
    for (const [port, stage] of preDispatchPorts) {
      it(`maps ${state} from ${port} without dispatch`, async () => {
        const { ports, dispatchSpy } = recordingPorts()
        const result = await admitProtectedEffect({
          intent,
          correlation: `correlation-${state}-${String(port)}`,
          ports: replacePortWithState(ports, port, state),
        })

        expect(result).toEqual({
          state,
          code: `protected-effect-${state}`,
          stage,
          retryable: state === 'unavailable',
          correlation: `correlation-${state}-${String(port)}`,
        })
        expect(dispatchSpy).not.toHaveBeenCalled()
      })
    }
  }

  it('grades the static publication refusals as non-retryable, unlike the readiness family', async () => {
    // These four codes answer identically for the same publication + observed runtime, so a
    // retryable grading would invite an endless identical attempt (the packaged/dev runtime
    // halves keep disagreeing until a re-publish). The pending-readiness case above pins the
    // other half of the contract: a missing prerequisite stays retryable:true.
    for (const code of ['matrix-pair-not-found', 'matrix-not-found', 'matrix-ambiguous', 'matrix-request-invalid']) {
      const { ports, dispatchSpy } = recordingPorts()
      const result = await admitProtectedEffect({
        intent,
        correlation: `correlation-static-${code}`,
        ports: { ...ports, resolveCompatibility: async () => ({ state: 'unavailable', code }) },
      })

      expect(result).toEqual({
        state: 'unavailable',
        code,
        stage: 'compatibility',
        retryable: false,
        correlation: `correlation-static-${code}`,
      })
      expect(dispatchSpy).not.toHaveBeenCalled()
    }
  })

  it('redacts a provider throw before dispatch and returns stable unavailable output', async () => {
    const { ports, dispatchSpy } = recordingPorts()
    const result = await admitProtectedEffect({
      intent,
      correlation: 'correlation-redacted',
      ports: {
        ...ports,
        resolveRegistry: async () => {
          throw new Error('secret-token at /Users/lute/private-provider.ts')
        },
      },
    })

    expect(result).toEqual({
      state: 'unavailable',
      code: 'protected-effect-unavailable',
      stage: 'registry',
      retryable: true,
      correlation: 'correlation-redacted',
    })
    expect(JSON.stringify(result)).not.toContain('secret-token')
    expect(JSON.stringify(result)).not.toContain('/Users/')
    expect(dispatchSpy).not.toHaveBeenCalled()
  })

  it('maps a dispatch throw to outcome-unknown and never automatically resends', async () => {
    const { ports, calls } = recordingPorts()
    const dispatchSpy = vi.fn(async () => {
      calls.push('dispatch')
      throw new Error('upstream secret and uncertain result')
    })
    const result = await admitProtectedEffect({
      intent,
      correlation: 'correlation-unknown',
      ports: { ...ports, dispatch: dispatchSpy },
    })

    expect(result).toEqual({
      state: 'outcome-unknown',
      code: 'protected-effect-outcome-unknown',
      stage: 'dispatch',
      retryable: false,
      correlation: 'correlation-unknown',
    })
    expect(dispatchSpy).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(result)).not.toContain('secret')
  })

  it('carries each session-control receipt detail through the dispatched result (ADR-0317)', async () => {
    const receipt = {
      requestId: 'approval:1',
      state: 'accepted' as const,
      outcome: 'allowed-once' as const,
      submittedAt: '2026-10-11T12:00:00Z',
      code: null,
      verifyOnly: false,
    }
    const details = [
      { kind: 'approval-answer-recorded' as const, requestId: 'approval:1', receipt },
      { kind: 'approval-withdraw-recorded' as const, requestId: 'approval:1', receipt: { ...receipt, outcome: 'withdrawn' as const } },
      { kind: 'pending-edited' as const, itemId: 'pending:1' },
      { kind: 'pending-removed' as const, itemId: 'pending:1' },
      { kind: 'queue-edited' as const, itemId: 'queue:1' },
      { kind: 'queue-removed' as const, itemId: 'queue:1' },
    ]
    for (const detail of details) {
      const { ports } = recordingPorts()
      const dispatchSpy = vi.fn(async () => ({ state: 'receipt' as const, receiptRef: `receipt:${detail.kind}`, detail }))
      const result = await admitProtectedEffect({ intent, correlation: `corr-${detail.kind}`, ports: { ...ports, dispatch: dispatchSpy } })
      expect(result).toMatchObject({ state: 'dispatched', detail })
    }
  })

  it('answers outcome-unknown for a malformed session-control detail (ADR-0317)', async () => {
    const receipt = {
      requestId: 'approval:1',
      state: 'accepted' as const,
      outcome: 'allowed-once' as const,
      submittedAt: '2026-10-11T12:00:00Z',
      code: null,
      verifyOnly: false,
    }
    const malformed = [
      { kind: 'approval-answer-recorded' },
      // Stage 3: the approval receipt is load-bearing — a receipt-less or drifted detail is a
      // fabricated receipt and must never reach the route as dispatched.
      { kind: 'approval-answer-recorded', requestId: 'approval:1' },
      { kind: 'approval-answer-recorded', requestId: 'approval:1', receipt: { ...receipt, requestId: 'approval:other' } },
      { kind: 'approval-withdraw-recorded', requestId: 'approval:1', receipt: { ...receipt, state: 'made-up' } },
      { kind: 'pending-edited', itemId: '' },
      { kind: 'queue-removed', itemId: 7 },
    ]
    for (const detail of malformed) {
      const { ports } = recordingPorts()
      const dispatchSpy = vi.fn(async () => ({ state: 'receipt' as const, receiptRef: 'receipt-1', detail: detail as never }))
      const result = await admitProtectedEffect({ intent, correlation: 'corr-bad-detail', ports: { ...ports, dispatch: dispatchSpy } })
      expect(result).toMatchObject({ state: 'outcome-unknown' })
    }
  })

  it('preserves an explicit unknown dispatch outcome without replaying it', async () => {
    const { ports, calls } = recordingPorts()
    const dispatchSpy = vi.fn(async () => {
      calls.push('dispatch')
      return { state: 'outcome-unknown' as const }
    })
    const result = await admitProtectedEffect({
      intent,
      correlation: 'correlation-explicit-unknown',
      ports: { ...ports, dispatch: dispatchSpy },
    })

    expect(result).toMatchObject({
      state: 'outcome-unknown',
      code: 'protected-effect-outcome-unknown',
      stage: 'dispatch',
      retryable: false,
    })
    expect(dispatchSpy).toHaveBeenCalledTimes(1)
  })
})
