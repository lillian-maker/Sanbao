/** T05-mid step 9 (ADR-0288): the persistence step — pre-write re-verification, then one atomic
 *  append of the attempt-preparation event and the exact compatibility evaluation evidence the
 *  chain admitted.
 *
 *  Boundary discipline (application-service-boundary item 8/9):
 *  - What is written: the v1 domain `attempt-started` event (built through the domain kernel —
 *    its state machine and revision-policy checks are the sole author of the payload) plus the
 *    sealed `CompatibilityEvaluationEvidenceV1` carried by the compatibility fact. No raw
 *    subject, token, session or runtime authority snapshot touches the store. ADR-0296 adds one
 *    pre-write observation: the session fold's turn-end edge, recorded as the attempt's closure
 *    baseline (only a NEWER edge may later close it).
 *  - Where: the Sage-owned matter event store, one transaction (`appendWithCompatibilityEvidence`);
 *    `commit-unknown` answers unavailable and never proceeds to dispatch.
 *  - Re-verification (the cheap, real subset of item 9): the live context still equals the
 *    admitted request context, the identity session still matches, the frame is still ready at
 *    the same generation, the store still validates the admitted revision digest, and the live
 *    runtime epoch is still observed. Any moved fact is `stale`; a missing provider is
 *    `unavailable`. Re-running the full resolver against a fresh observation is 50–200s of work
 *    and stays with the registered host-lifecycle invalidation ticket (ADR-0284/0286).
 *
 *  The operation identity is service-issued: attemptId comes from the admitted evidence (the
 *  compatibility step minted it from the per-request service-issued requestId); operationRef and
 *  dispatchRef are that same identity re-namespaced, so every ref in the chain traces to one
 *  attempt. Replays of the same appendId answer allowed (idempotent retry); everything else
 *  fails closed.
 */
import type { ProtectedEffectAdmissionPorts } from '../appservice/protected-effect-admission.js'
import { recordSessionOp, startAttempt, type BusinessMatter } from '../domain/business-matter.js'
import { encodeBusinessMatterEvents } from '../domain/business-matter-codec.js'
import { ACTION_AUTHORITY_TABLE } from './action-authority-table.js'
import { isIdleFirstSend, type SessionSendState } from './session-prompt-dispatch.js'
import type { CompatibilityEvaluationHistoricalMatrixV1 } from '../security/compatibility-evaluation-evidence.js'
import type { CompatibilityMatrixPublicationLoad, RequirementBundleLoad } from './publication-bundle.js'
import { matrixBytesReference } from './session-prompt-evaluation-evidence.js'
import { matterStoreFailureOf, type SessionPromptAttemptStorePort } from './session-prompt-attempt-store.js'
import { verifyAdmittedFactsStillHold, type SessionPromptReverifyReads } from './session-prompt-reverify.js'

/** The reads are the shared step-9/10 re-verification shape (single home, ADR-0289). */
export interface SessionPromptPersistenceOptions extends SessionPromptReverifyReads {
  readonly requirementBundle: RequirementBundleLoad
  readonly publication: CompatibilityMatrixPublicationLoad
  /** The full store handle; the re-verification reads use its rehydrate/digest surfaces. */
  readonly attempts: SessionPromptAttemptStorePort
  /** ADR-0296: the session fold's current turn-end edge, observed just before the attempt is
   *  recorded (`null` = observed, none exists). `undefined` = the fold was unreadable — the
   *  attempt may not be recorded without its closure baseline, so the step fails closed. */
  readonly readObservedTurnEndEdge: (matterRef: string) => Promise<string | null | undefined>
  /** Bound channel state at attempt creation. Missing read means no P0 send attempt. */
  readonly readSendState?: (matterRef: string) => Promise<SessionSendState | undefined>
  readonly now: () => string
}

/**
 * ADR-0392 D5: a channel read that failed has a named cause, and that cause has to survive this
 * step. Answering a bare `unavailable` let the route render `retryable: true` for a corrupt
 * bindings table, which no retry can repair.
 */
function notIdle(sendState: SessionSendState | undefined): { readonly state: 'unavailable', readonly code?: string } {
  const named = (value: unknown): string | undefined => typeof value === 'string' && value !== '' ? value : undefined
  // A29: the queue slot's own `reason` is the named cause when the top-level read succeeded —
  // without it a cold-session queue miss collapsed into the generic `protected-effect-unavailable`.
  const code = named(sendState?.code) ?? (sendState?.queue?.state === 'unavailable' ? named(sendState.queue.reason) : undefined)
  return code === undefined ? { state: 'unavailable' } : { state: 'unavailable', code }
}

function storeUnavailable(
  attempts: SessionPromptAttemptStorePort,
  error?: unknown,
): { readonly state: 'unavailable', readonly code?: string } {
  const cause = matterStoreFailureOf(error) ?? attempts.openFailure?.()
  return typeof cause === 'string' && cause !== '' ? { state: 'unavailable', code: cause } : { state: 'unavailable' }
}

export function createSessionPromptPersistencePort(
  options: SessionPromptPersistenceOptions,
): NonNullable<ProtectedEffectAdmissionPorts['persist']> {
  const bundleOk = options.requirementBundle.ok
  const publicationOk = options.publication.ok
  // Same SAGE_DISPATCH_PROBE convention as the compatibility step (P1-T25): one line per
  // refusal branch so a live `protected-effect-unavailable` can be attributed; the returned
  // admission result is never altered by the probe.
  const probe = process.env.SAGE_DISPATCH_PROBE === '1'
  const probeBranch = (branch: string, detail: Readonly<Record<string, unknown>> = {}): void => {
    if (probe) console.error('PERSISTENCE-PROBE', JSON.stringify({ branch, ...detail }))
  }
  const sendSummary = (sendState: SessionSendState | undefined): Readonly<Record<string, unknown>> => ({
    state: sendState?.state, execution: sendState?.execution, paused: sendState?.paused,
    code: sendState?.code, pending: sendState?.pending?.length, queue: sendState?.queue?.occurrences?.length,
  })
  return async ({ intent, context, registry, compatibility }) => {
    const bundle = options.requirementBundle
    const publication = options.publication
    if (!bundleOk || !bundle.ok || !publicationOk || !publication.ok) {
      probeBranch('inputs')
      return { state: 'unavailable' }
    }
    if (!registry.mappingRef.startsWith('mapping:')) {
      probeBranch('registry-ref')
      return { state: 'unavailable' }
    }

    // The evidence the compatibility step admitted; without it nothing may be written.
    const evidence = compatibility.evidence
    if (evidence === undefined || typeof evidence.evidenceDigest !== 'string') return { state: 'unavailable' }

    const table = ACTION_AUTHORITY_TABLE[intent.operation]
    if (table === undefined) {
      probeBranch('authority-entry', { operation: intent.operation })
      return { state: 'unavailable' }
    }
    // ADR-0548 D1: the persist fork. `session.send` is the only legitimate attempt owner —
    // every other session-core operation (approval answers, pending/queue edits, schedule
    // writes) is a decision ABOUT an attempt or a metadata write, and the old unconditional
    // startAttempt here made approval answers structurally collide with the active parent
    // attempt (Sanbao#1: 100% of approval answers refused with active-attempt).
    const createsAttempt = intent.operation === 'session.send'
    if (intent.operation === 'session.send') {
      if (intent.payload.mode !== undefined && intent.payload.mode !== 'queue') {
        probeBranch('send-mode', { mode: intent.payload.mode })
        return { state: 'unavailable' }
      }
      let sendState: SessionSendState | undefined
      try {
        sendState = await options.readSendState?.(context.matterRef)
      } catch {
        probeBranch('send-state-read')
        return { state: 'unavailable' }
      }
      if (!isIdleFirstSend(sendState)) {
        probeBranch('send-not-idle', sendSummary(sendState))
        return notIdle(sendState)
      }
    }
    // ADR-0548 D1: the requirement declaration (provider/model/agent/preset payload) is an
    // attempt-owned fact — decision/control branches carry no executionSnapshot. The
    // requirement gate stays send-only; non-session-family scopes keep their separate
    // governance path (S3 ticket) instead of silently passing here.
    const requirement = createsAttempt
      ? (() => {
        const declaring = bundle.snapshot.entries.filter((candidate) => candidate.actionRequirements
          .some((action) => action.actionScope === table.actionScope))
        if (declaring.length !== 1) {
          probeBranch('requirement-declaration', { declaring: declaring.length })
          return undefined
        }
        return declaring[0]
      })()
      : undefined
    if (createsAttempt && requirement === undefined) {
      return { state: 'unavailable' }
    }

    // Pre-write re-verification (item 9, cheap real subset): the shared step-9/10 helper.
    // Missing providers are unavailable; facts that moved since admission are stale.
    const reverified = verifyAdmittedFactsStillHold(options, {
      context,
      revisionDigest: evidence.revisionDigest,
    })
    if (!reverified.ok) {
      probeBranch('reverify', { state: reverified.state })
      return reverified.state === 'unavailable'
        ? storeUnavailable(options.attempts)
        : { state: reverified.state }
    }

    // T19: the artifact the evidence names may live outside the shipped bundle (the
    // generation-local overlay minted at materialize). The compat step already carried
    // the exact bytes it resolved — trust only a fact whose matrixId matches the sealed
    // evidence; otherwise derive the row from the shipped bundle as before.
    const admitted = compatibility.historicalMatrix
    let historicalMatrix: CompatibilityEvaluationHistoricalMatrixV1
    if (admitted !== undefined && admitted.matrixId === evidence.matrixArtifact.matrixId) {
      historicalMatrix = admitted
    } else {
      const canonicalBytes = publication.bundle.artifacts
        .find((artifact) => artifact.matrixId === evidence.matrixArtifact.matrixId)?.canonicalMatrix
      if (canonicalBytes === undefined) {
        probeBranch('historical-matrix', {
          admittedMatrixId: admitted?.matrixId, evidenceMatrixId: evidence.matrixArtifact.matrixId,
        })
        return { state: 'unavailable' }
      }
      historicalMatrix = {
        matrixId: evidence.matrixArtifact.matrixId,
        ...matrixBytesReference(canonicalBytes),
        canonicalBytes,
        revocationSource: publication.revocationSource,
      }
    }

    // ADR-0296: the closure baseline is observed BEFORE the event is authored — a turn-end edge
    // may later close this attempt only when it differs from this reading. An unreadable fold
    // cannot yield a baseline; recording the attempt anyway would leave it unadjudicable.
    // ADR-0548 D1: decision/control branches never mint attempts — no closure baseline to
    // observe, and reading it here would be one more needless fail-closed surface.
    const observedTurnEndEdge = createsAttempt
      ? await options.readObservedTurnEndEdge(context.matterRef)
      : null
    if (createsAttempt && observedTurnEndEdge === null) return { state: 'unavailable' }
    if (intent.operation === 'session.send') {
      let sendState: SessionSendState | undefined
      try {
        sendState = await options.readSendState?.(context.matterRef)
      } catch {
        probeBranch('send-state-read-2')
        return { state: 'unavailable' }
      }
      if (!isIdleFirstSend(sendState)) {
        probeBranch('send-not-idle-2', sendSummary(sendState))
        return notIdle(sendState)
      }
    }

    // The domain kernel authors the event payload; anything it refuses stays unwritten.
    // ADR-0548 D1: send mints the attempt; every other operation records a zero-state
    // decision marker instead — no activeAttemptId collision, no pseudo attempt-started.
    let next: BusinessMatter
    try {
      next = createsAttempt
        ? startAttempt(reverified.matter, {
          eventId: `attempt-started:${evidence.attemptId}`,
          occurredAt: options.now(),
          attemptId: evidence.attemptId,
          observedTurnEndEdge: observedTurnEndEdge as string | null,
          revisionId: context.revisionRef,
          actionScopes: [table.actionScope],
          decisionIds: [],
          executionSnapshot: {
            provider: {
              identity: requirement!.provider.identity,
              version: requirement!.provider.version,
              digest: requirement!.provider.artifactDigest,
            },
            model: {
              identity: requirement!.model.identity,
              version: requirement!.model.version,
              digest: requirement!.model.artifactDigest,
            },
            agent: {
              identity: requirement!.agent.identity,
              version: requirement!.agent.version,
              digest: requirement!.agent.artifactDigest,
            },
            preset: {
              identity: requirement!.preset.identity,
              version: requirement!.preset.version,
              digest: requirement!.preset.artifactDigest,
            },
            capabilities: requirement!.capabilities.map((capability) => ({
              identity: capability.identity,
              version: capability.version,
              digest: capability.artifactDigest,
            })),
          },
          compatibility: {
            outcome: 'equivalent',
            matrixId: evidence.matrixArtifact.matrixId,
            reason: evidence.reason,
          },
        })
        : recordSessionOp(reverified.matter, {
          // ADR-0548 D5: the decision branch's own appendId namespace lives in the appendId
          // (below), not in the eventId; the eventId mirrors the attempt form so the store's
          // event-id uniqueness stays uniform across both branches.
          eventId: `session-op:${evidence.attemptId}`,
          occurredAt: options.now(),
          decisionId: evidence.evaluationId,
          revisionId: context.revisionRef,
          operation: intent.operation,
          actionScope: table.actionScope,
          outcome: 'recorded',
          // ADR-0548 D2: the parent attempt id rides the compatibility evidence's attempt
          // identity — it names WHICH attempt this decision belongs to, without minting one.
          parentAttemptId: evidence.attemptId,
          actor: { kind: 'human', roleRef: 'role:owner' },
          reason: evidence.reason,
        })
    } catch (error) {
      probeBranch('domain-refusal', {
        code: error instanceof Error && 'code' in error ? (error as { code?: unknown }).code : undefined,
        error: error instanceof Error ? error.message : String(error),
      })
      return { state: 'unavailable' }
    }

    const events = encodeBusinessMatterEvents(next).slice(reverified.matter.events.length).map((event) => ({
      matterId: event.matterId,
      eventId: event.eventId,
      eventType: event.eventType,
      eventSchemaVersion: event.eventSchemaVersion,
      occurredAt: event.occurredAt,
      payloadBytes: event.payloadBytes.slice(),
    }))
    if (events.length === 0) {
      probeBranch('events-empty')
      return { state: 'unavailable' }
    }

    let result
    try {
      result = options.attempts.appendAttempt({
        matterId: context.matterRef,
        expectedVersion: { kind: 'exact', value: reverified.version },
        // ADR-0548 D5: attempt-class and decision-class writes live in separate appendId
        // namespaces — a decision replay can never collide with an attempt replay.
        appendId: createsAttempt
          ? `session-prompt-attempt:${evidence.attemptId}`
          : `session-op:${evidence.evaluationId}`,
        events,
        evidence: { evidence, historicalMatrix },
      })
    } catch (error) {
      probeBranch('append-throw', { error: error instanceof Error ? error.message : String(error) })
      return storeUnavailable(options.attempts, error)
    }

    switch (result.kind) {
      case 'appended':
      case 'replayed':
        return {
          state: 'allowed',
          value: {
            operationRef: evidence.attemptId.replace(/^attempt:/u, 'operation:'),
            dispatchRef: evidence.attemptId.replace(/^attempt:/u, 'dispatch:'),
          },
        }
      default:
        // commit-unknown, version/idempotency conflicts, duplicate ids, blocked storage and
        // invalid requests all fail closed: nothing may proceed to dispatch without a proven
        // commit.
        probeBranch('append-result', { kind: result.kind })
        return result.kind === 'blocked' ? storeUnavailable(options.attempts) : { state: 'unavailable' }
    }
  }
}
