/** R5 / R8: the two device-local runners that have no matter or session binding, kept out of
 *  `app-service.ts` so the assembler stays under its 2000-line contract.
 *
 *  Both ride the same admission kernel as the settings and knowledge writes; only the DTO and
 *  the unavailable code differ. Their validators live here too, next to the runner that consumes
 *  them, so a wire change cannot update one half. */
import { randomUUID } from 'node:crypto'

import { serviceJson } from '../appservice/errors.js'
import { admitLocalSystemRead, admitLocalSystemWrite } from '../appservice/local-system-admission.js'
import { NOTIFICATION_CATEGORIES } from '../appservice/contracts.js'
import type {
  AcceptanceDecideOutcome,
  AcceptanceDecisionRequest,
  ApprovalGrantRevokeOutcome,
  ApprovalGrantRevokeRequest,
  ArtifactDiff,
  ArtifactVersionList,
  AutomationWriteOutcome,
  AutomationWriteRequest,
  DiagnosticBundle,
  KnowledgeBaseDetail,
  NotificationWriteOutcome,
  NotificationWriteRequest,
  WorkspaceRuleRecord,
  WorkspaceRuleWriteOutcome,
  WorkspaceRuleWriteRequest,
} from '../appservice/contracts.js'
import { isArtifactDiff, isArtifactVersionList } from './artifact-versions.js'
import { isDiagnosticBundle } from './diagnostics-bundle.js'
import type { FramePolicyState } from './frame-policy.js'
import { hasExactKeys, isCanonicalIsoTimestamp } from './dto-validation.js'

/** The narrow option surface these runners read; `SageAppServiceOptions` satisfies it. */
export interface LocalSystemRunnerOptions {
  readonly callerBinding?: { readonly correlation: string } | null
  readonly framePolicySnapshot?: () => FramePolicyState
  readonly knowledgeRead?: (request: { readonly baseId: string }) => KnowledgeBaseDetail | undefined
  readonly acceptanceDecide?: (request: AcceptanceDecisionRequest) => AcceptanceDecideOutcome
  readonly notificationWrite?: (request: NotificationWriteRequest) => NotificationWriteOutcome
  readonly approvalGrantRevoke?: (request: ApprovalGrantRevokeRequest) => ApprovalGrantRevokeOutcome
  readonly automationWrite?: (request: AutomationWriteRequest) => AutomationWriteOutcome
  readonly diagnosticsExport?: () => DiagnosticBundle | undefined
  readonly artifactVersions?: (request: { readonly artifactId: string }) => ArtifactVersionList | undefined
  readonly artifactDiff?: (request: {
    readonly artifactId: string
    readonly fromVersion: string
    readonly toVersion: string
  }) => ArtifactDiff | undefined
  /** Figma workspace-rules domain (帧 17): device-local ledger keyed by workspaceRef. */
  readonly workspaceRulesStoreRead?: () => {
    readonly rules: readonly WorkspaceRuleRecord[]
    readonly capturedAt: string
  } | undefined
  readonly workspaceRulesStoreWrite?: (request: WorkspaceRuleWriteRequest) => WorkspaceRuleWriteOutcome | undefined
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

/** R10: the notification write. Same local-system kernel as the acceptance write: the store's
 *  named refusal (`notification-not-found`) is a written value, so the post-write freshness check
 *  still runs and the route reports the refusal with its own code. */
export function createNotificationWriteRunner(options: LocalSystemRunnerOptions): (request: NotificationWriteRequest) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemWrite<NotificationWriteOutcome>({
      correlation,
      unavailableCode: 'notification-store-unavailable',
      validatesWriteValue: isNotificationWriteOutcome,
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
          const written = options.notificationWrite?.(request)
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

/** B03: the approval-grant revoke. Same local-system kernel as the notification write: the
 *  store's named refusal (`approval-grant-not-found`) is a written value, so the post-write
 *  freshness check still runs and the route reports the refusal with its own code. */
export function createApprovalGrantRevokeRunner(options: LocalSystemRunnerOptions): (request: ApprovalGrantRevokeRequest) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemWrite<ApprovalGrantRevokeOutcome>({
      correlation,
      unavailableCode: 'approval-grants-unavailable',
      validatesWriteValue: isApprovalGrantRevokeOutcome,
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
          const written = options.approvalGrantRevoke?.(request)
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

/** B03: the receipt is the store's own value — a recorded revocation or a named refusal. */
function isApprovalGrantRevokeOutcome(value: unknown): value is ApprovalGrantRevokeOutcome {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (record.state === 'refused') {
    return hasExactKeys(record, ['code', 'state'])
      && (record.code === 'approval-grant-not-found' || record.code === 'approval-grants-unavailable')
  }
  return record.state === 'recorded'
    && hasExactKeys(record, ['grantId', 'state'])
    && typeof record.grantId === 'string' && record.grantId !== ''
}

/** R11: the automation write. The refusal (`automation-no-playbook`, `automation-not-found`) is
 *  the store's own named answer and travels whole, exactly like the acceptance family. */
export function createAutomationWriteRunner(options: LocalSystemRunnerOptions): (request: AutomationWriteRequest) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemWrite<AutomationWriteOutcome>({
      correlation,
      unavailableCode: 'automation-store-unavailable',
      validatesWriteValue: isAutomationWriteOutcome,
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
          const written = options.automationWrite?.(request)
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

function isNotificationRecord(value: unknown): value is { readonly notificationId: string, readonly kind: 'task' | 'service' | 'system', readonly title: string, readonly body: string, readonly readAt: string | null, readonly createdAt: string, readonly category?: string } {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  // `category` is the delivery path's optional matrix tag — strip it before the exact-keys
  // check, then validate it against the closed enum when present.
  const { category, ...rest } = record
  return hasExactKeys(rest, ['body', 'createdAt', 'kind', 'notificationId', 'readAt', 'title'])
    && (category === undefined || (typeof category === 'string' && (NOTIFICATION_CATEGORIES as readonly string[]).includes(category)))
    && typeof record.notificationId === 'string' && record.notificationId !== ''
    && (record.kind === 'task' || record.kind === 'service' || record.kind === 'system')
    && typeof record.title === 'string'
    && typeof record.body === 'string'
    && (record.readAt === null || (typeof record.readAt === 'string' && isCanonicalIsoTimestamp(record.readAt)))
    && typeof record.createdAt === 'string' && isCanonicalIsoTimestamp(record.createdAt)
}

/** R10: the receipt is the store's own value — one saved record (or null after mark-all-read)
 *  with a real changed count, a named refusal, or the store unavailable. */
function isNotificationWriteOutcome(value: unknown): value is NotificationWriteOutcome {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (record.state === 'unavailable') {
    return hasExactKeys(record, ['reason', 'state']) && record.reason === 'notification-store-unavailable'
  }
  if (record.state === 'refused') {
    return hasExactKeys(record, ['code', 'state'])
      && (record.code === 'notification-not-found' || record.code === 'notification-invalid')
  }
  return record.state === 'saved'
    && hasExactKeys(record, ['changed', 'record', 'state'])
    && Number.isSafeInteger(record.changed) && (record.changed as number) >= 0
    && (record.record === null || isNotificationRecord(record.record))
}

function isAutomationSchedule(value: unknown): boolean {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (record.kind === 'manual') return hasExactKeys(record, ['kind'])
  return record.kind === 'minutes'
    && hasExactKeys(record, ['everyMinutes', 'kind'])
    && Number.isSafeInteger(record.everyMinutes)
    && (record.everyMinutes as number) >= 1 && (record.everyMinutes as number) <= 10080
}

function isAutomationDefinition(value: unknown): boolean {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return hasExactKeys(record, ['definitionId', 'enabled', 'name', 'nextRunAt', 'playbookRef', 'schedule'])
    && typeof record.definitionId === 'string' && record.definitionId !== ''
    && typeof record.name === 'string' && record.name !== ''
    && isAutomationSchedule(record.schedule)
    && (record.playbookRef === null || (typeof record.playbookRef === 'string' && record.playbookRef !== ''))
    && typeof record.enabled === 'boolean'
    && (record.nextRunAt === null || (typeof record.nextRunAt === 'string' && isCanonicalIsoTimestamp(record.nextRunAt)))
}

function isAutomationRun(value: unknown): boolean {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return hasExactKeys(record, ['definitionId', 'endedAt', 'outcome', 'reason', 'runId', 'startedAt'])
    && typeof record.runId === 'string' && record.runId !== ''
    && typeof record.definitionId === 'string' && record.definitionId !== ''
    && typeof record.startedAt === 'string' && isCanonicalIsoTimestamp(record.startedAt)
    && (record.endedAt === null || (typeof record.endedAt === 'string' && isCanonicalIsoTimestamp(record.endedAt)))
    && (record.outcome === 'running' || record.outcome === 'succeeded' || record.outcome === 'failed' || record.outcome === 'skipped')
    && (record.reason === null || typeof record.reason === 'string')
}

/** R11: the receipt is a saved definition, one written run, a named refusal, or the store
 *  unavailable. A run is `skipped`/`executor-not-wired` until an executor exists. */
function isAutomationWriteOutcome(value: unknown): value is AutomationWriteOutcome {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (record.state === 'unavailable') {
    return hasExactKeys(record, ['reason', 'state']) && record.reason === 'automation-store-unavailable'
  }
  if (record.state === 'refused') {
    return hasExactKeys(record, ['code', 'state'])
      && (record.code === 'automation-not-found' || record.code === 'automation-no-playbook' || record.code === 'automation-invalid')
  }
  if (record.state === 'saved') {
    return hasExactKeys(record, ['definition', 'state']) && isAutomationDefinition(record.definition)
  }
  return record.state === 'ran' && hasExactKeys(record, ['run', 'state']) && isAutomationRun(record.run)
}

/** R12: the diagnostics export. Same device-local read kernel as the knowledge detail read; the
 *  value is the closed bundle, never the raw readout (which carries the machine data root). */
export function createDiagnosticsExportRunner(options: LocalSystemRunnerOptions): () => Promise<Response> {
  return async () => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemRead<DiagnosticBundle>({
      correlation,
      unavailableCode: 'diagnostics-unavailable',
      validatesReadValue: isDiagnosticBundle,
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
          const bundle = options.diagnosticsExport?.()
          if (bundle === undefined) return { state: 'unavailable' as const }
          return { state: 'allowed' as const, value: bundle }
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

/** R13: the artifact version list. Read-only over the artifact store's own record; an unknown
 *  artifact answers the named unavailable, never an empty history. */
export function createArtifactVersionsRunner(options: LocalSystemRunnerOptions): (request: { readonly artifactId: string }) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemRead<ArtifactVersionList>({
      correlation,
      unavailableCode: 'artifact-versions-unavailable',
      validatesReadValue: isArtifactVersionList,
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
          const versions = options.artifactVersions?.(request)
          if (versions === undefined) return { state: 'unavailable' as const }
          return { state: 'allowed' as const, value: versions }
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

/** R13: the two-version diff. It compares only versions the store really holds; a version it does
 *  not hold is named, so a diff can never be invented from a single retained version. */
export function createArtifactDiffRunner(options: LocalSystemRunnerOptions): (request: {
  readonly artifactId: string
  readonly fromVersion: string
  readonly toVersion: string
}) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemRead<ArtifactDiff>({
      correlation,
      unavailableCode: 'artifact-versions-unavailable',
      validatesReadValue: isArtifactDiff,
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
          const diff = options.artifactDiff?.(request)
          if (diff === undefined) return { state: 'unavailable' as const }
          return { state: 'allowed' as const, value: diff }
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

/** Figma workspace-rules domain (帧 17): the read answers every rule row in one
 *  snapshot — the renderer scopes by workspaceRef. The write keeps the store's own
 *  verdict so a domain refusal keeps its code. */
export function createWorkspaceRulesReadRunner(options: LocalSystemRunnerOptions): () => Promise<Response> {
  return async () => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemRead<WorkspaceRulesReadValue>({
      correlation,
      unavailableCode: 'workspace-rules-unavailable',
      validatesReadValue: isWorkspaceRulesReadValue,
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
          const store = options.workspaceRulesStoreRead?.()
          if (store === undefined) return { state: 'unavailable' as const }
          return { state: 'allowed' as const, value: { state: 'read' as const, capturedAt: store.capturedAt, rules: store.rules } }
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

type WorkspaceRulesReadValue =
  | { readonly state: 'read', readonly capturedAt: string, readonly rules: readonly WorkspaceRuleRecord[] }

function isWorkspaceRulesReadValue(value: unknown): value is WorkspaceRulesReadValue {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return record.state === 'read'
    && typeof record.capturedAt === 'string' && isCanonicalIsoTimestamp(record.capturedAt)
    && Array.isArray(record.rules)
}

function isWorkspaceRuleWriteOutcome(value: unknown): value is WorkspaceRuleWriteOutcome {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (record.state === 'unavailable') return true
  if (record.state === 'rejected') {
    return typeof record.code === 'string' && record.code !== '' && typeof record.message === 'string'
  }
  return record.state === 'saved'
    && record.entity === 'rule'
    && typeof record.id === 'string' && record.id !== ''
    && typeof record.savedAt === 'string' && isCanonicalIsoTimestamp(record.savedAt)
}

export function createWorkspaceRulesWriteRunner(options: LocalSystemRunnerOptions): (request: WorkspaceRuleWriteRequest) => Promise<Response> {
  return async (request) => {
    const correlation = options.callerBinding?.correlation ?? randomUUID()
    const result = await admitLocalSystemWrite<WorkspaceRuleWriteOutcome>({
      correlation,
      unavailableCode: 'workspace-rules-unavailable',
      validatesWriteValue: isWorkspaceRuleWriteOutcome,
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
          const written = options.workspaceRulesStoreWrite?.(request)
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

