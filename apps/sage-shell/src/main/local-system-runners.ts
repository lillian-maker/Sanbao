/** R5 / R8: the two device-local runners that have no matter or session binding, kept out of
 *  `app-service.ts` so the assembler stays under its 2000-line contract.
 *
 *  Both ride the same admission kernel as the settings and knowledge writes; only the DTO and
 *  the unavailable code differ. Their validators live here too, next to the runner that consumes
 *  them, so a wire change cannot update one half. */
import { randomUUID } from 'node:crypto'

import { serviceJson } from '../appservice/errors.js'
import { admitLocalSystemRead, admitLocalSystemWrite } from '../appservice/local-system-admission.js'
import type {
  AcceptanceDecideOutcome,
  AcceptanceDecisionRequest,
  KnowledgeBaseDetail,
} from '../appservice/contracts.js'
import type { FramePolicyState } from './frame-policy.js'
import { hasExactKeys, isCanonicalIsoTimestamp } from './dto-validation.js'

/** The narrow option surface these runners read; `SageAppServiceOptions` satisfies it. */
export interface LocalSystemRunnerOptions {
  readonly callerBinding?: { readonly correlation: string } | null
  readonly framePolicySnapshot?: () => FramePolicyState
  readonly knowledgeRead?: (request: { readonly baseId: string }) => KnowledgeBaseDetail | undefined
  readonly acceptanceDecide?: (request: AcceptanceDecisionRequest) => AcceptanceDecideOutcome
}

/** R8: the knowledge detail read. Same local-system kernel as the write half — one named base,
 *  its entries, and the store's own summary of it. */
export function createKnowledgeReadRunner(options: LocalSystemRunnerOptions): (request: { readonly baseId: string }) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemRead<KnowledgeBaseDetail>({
      correlation,
      unavailableCode: 'knowledge-store-unavailable',
      validatesReadValue: isKnowledgeBaseDetail,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        read: async () => {
          const detail = options.knowledgeRead?.(request)
          if (detail === undefined) return { state: 'unavailable' as const }
          return { state: 'allowed' as const, value: detail }
        },
        checkPostReadFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'read'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}

/** R5: the acceptance decision write. The store answers a rule refusal (`acceptance-locked`, …)
 *  as a written value so the kernel's post-write freshness still runs; the route then reports the
 *  refusal with its own code, never as a transport failure. */
export function createAcceptanceDecideRunner(options: LocalSystemRunnerOptions): (request: AcceptanceDecisionRequest) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemWrite<AcceptanceDecideOutcome>({
      correlation,
      unavailableCode: 'acceptance-store-unavailable',
      validatesWriteValue: isAcceptanceDecideOutcome,
      ports: {
        verifyCaller: async () => {
          const binding = options.callerBinding
          return binding === undefined || binding === null
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { bindingRef: binding.correlation } }
        },
        verifyFrame: async () => {
          const frame = options.framePolicySnapshot?.()
          return frame === undefined || !frame.ready || frame.contaminated
            ? { state: 'unavailable' as const }
            : { state: 'allowed' as const, value: { frameGeneration: frame.generation } }
        },
        write: async () => {
          const written = options.acceptanceDecide?.(request)
          if (written === undefined) return { state: 'unavailable' as const }
          return { state: 'allowed' as const, value: written }
        },
        checkPostWriteFreshness: async (frameGeneration) => {
          const frame = options.framePolicySnapshot?.()
          if (frame === undefined || !frame.ready || frame.contaminated) return { state: 'unavailable' as const }
          return frame.generation === frameGeneration ? { state: 'allowed' as const } : { state: 'stale' as const }
        },
      },
    })
    return result.state === 'saved'
      ? serviceJson(result.value, 200)
      : serviceJson({ code: result.code, stage: result.stage, retryable: result.retryable, correlation: result.correlation }, 200)
  }
}

/** R8: the detail DTO is closed — a base summary plus entries, or the named unavailable. */
function isKnowledgeBaseDetail(value: unknown): value is KnowledgeBaseDetail {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (record.state === 'unavailable') {
    return hasExactKeys(record, ['reason', 'state'])
      && (record.reason === 'knowledge-store-unavailable' || record.reason === 'knowledge-base-not-found')
  }
  if (record.state !== 'read' || !hasExactKeys(record, ['base', 'entries', 'state'])) return false
  const base = record.base
  if (base === null || typeof base !== 'object' || Array.isArray(base)) return false
  if (!hasExactKeys(base as Record<string, unknown>, ['baseId', 'documentCount', 'name', 'path', 'scope', 'updatedAt', 'workspaceRefs'])) return false
  if (!Array.isArray(record.entries)) return false
  return record.entries.every((entry) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return false
    const row = entry as Record<string, unknown>
    return hasExactKeys(row, ['baseId', 'content', 'createdAt', 'entryId', 'sourceRef', 'title'])
      && typeof row.entryId === 'string' && row.entryId !== ''
      && typeof row.baseId === 'string' && row.baseId !== ''
      && typeof row.title === 'string'
      && typeof row.content === 'string'
      && typeof row.createdAt === 'string'
      && (row.sourceRef === null || typeof row.sourceRef === 'string')
  })
}

/** R5: the decision receipt is the store's own value — a saved decision (+ optional lock), a
 *  named rule refusal, or the store unavailable. Nothing else may leave the write path. */
function isAcceptanceDecideOutcome(value: unknown): value is AcceptanceDecideOutcome {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (record.state === 'unavailable') {
    return hasExactKeys(record, ['reason', 'state']) && record.reason === 'acceptance-store-unavailable'
  }
  if (record.state === 'refused') {
    return hasExactKeys(record, ['code', 'state'])
      && (record.code === 'acceptance-locked' || record.code === 'acceptance-reason-required' || record.code === 'acceptance-invalid')
  }
  if (record.state !== 'saved' || !hasExactKeys(record, ['decision', 'lock', 'state'])) return false
  const decision = record.decision
  if (decision === null || typeof decision !== 'object' || Array.isArray(decision)) return false
  const row = decision as Record<string, unknown>
  if (!hasExactKeys(row, ['artifactVersion', 'decidedAt', 'decisionId', 'matterRef', 'outcome', 'reason'])) return false
  if (typeof row.decisionId !== 'string' || row.decisionId === '') return false
  if (row.outcome !== 'accepted' && row.outcome !== 'returned') return false
  if (typeof row.reason !== 'string') return false
  if (row.artifactVersion !== null && typeof row.artifactVersion !== 'string') return false
  if (typeof row.decidedAt !== 'string' || !isCanonicalIsoTimestamp(row.decidedAt)) return false
  if (record.lock === null) return true
  if (typeof record.lock !== 'object' || Array.isArray(record.lock)) return false
  const lock = record.lock as Record<string, unknown>
  return hasExactKeys(lock, ['artifactVersion', 'lockedAt', 'matterRef'])
    && typeof lock.matterRef === 'string'
    && typeof lock.artifactVersion === 'string' && lock.artifactVersion !== ''
    && typeof lock.lockedAt === 'string' && isCanonicalIsoTimestamp(lock.lockedAt)
}

/** P04: the local extensions store read. Same admission family as the other device-local reads;
 *  the per-category empty-vs-absent distinction rides the DTO, never a synthesized row. */
