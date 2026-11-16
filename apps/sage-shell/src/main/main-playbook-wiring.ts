import { join } from 'node:path'
import type { SagePaths } from '../profile/paths.js'
import { EXPERT_REGISTRY } from '../product/expert-registry.generated.js'
import { readExpertDirectory } from './expert-directory-store.js'
import { createPlaybookStore } from './playbook-store.js'
import type { SessionChannel } from './session-channel.js'

export interface PlaybookRuntimeWiringDeps {
  readonly send?: SessionChannel['send']
  readonly resolveWorkspaceRoot?: () => string | undefined
}

/**
 * ADR-0441 / B6 + ADR-0493 P2: the Playbook wiring lives here rather than inline in `main/index.ts`.
 *
 * `main/index.ts` is under an AST census ceiling (paper-tiger Wave 146: < 1680 lines).
 * ADR-0493 P2 wires sequential step execution: each step validates its bound `expertRef` against
 * the builtin registry (`EXPERT_REGISTRY`) and device custom experts (`readExpertDirectory`),
 * then dispatches sequentially via `sessionChannel.send` and records per-step outcomes.
 */
export function createPlaybookWiring(paths: SagePaths, runtime?: PlaybookRuntimeWiringDeps) {
  const normalizeExpertId = (expertRef: string): string =>
    expertRef.startsWith('expert:') ? expertRef.slice('expert:'.length) : expertRef

  const validateExpertRef = (expertRef: string): { readonly ok: true } | { readonly ok: false, readonly reason: string } => {
    const id = normalizeExpertId(expertRef.trim())
    if (id === '') return { ok: false, reason: 'expert-not-found' }
    if (EXPERT_REGISTRY.experts.some((e) => e.id === id || e.alias === id)) return { ok: true }
    const custom = readExpertDirectory(paths.root)
    if (custom.state === 'read' && custom.experts.some((e) => e.expertId === id || e.name === id)) return { ok: true }
    return { ok: false, reason: 'expert-not-found' }
  }

  const playbooks = createPlaybookStore({
    filePath: join(paths.root, 'playbooks', 'playbooks.json'),
    runsFilePath: join(paths.root, 'playbooks', 'runs.json'),
    now: () => new Date().toISOString(),
    validateExpertRef,
    ...(runtime?.send === undefined
      ? {}
      : {
        executeStep: async (step) => {
          const workspaceRoot = runtime.resolveWorkspaceRoot?.()
          if (workspaceRoot === undefined || workspaceRoot === '') {
            return { status: 'failed' as const, reason: 'session-workspace-unavailable' }
          }
          const expertTag = step.expertRef !== null ? `[@preset:${normalizeExpertId(step.expertRef)}] ` : ''
          const text = `${expertTag}【Playbook 步骤 ${String(step.ordinal)}】${step.instruction}`
          const outcome = await runtime.send!({
            matterRef: `playbook:${step.playbookRef}:${step.runRef}:step-${String(step.ordinal)}`,
            workspaceRoot,
            text,
          })
          if (outcome.state === 'accepted') {
            return { status: 'succeeded' as const, outputRef: outcome.requestId ?? outcome.sessionId }
          }
          if (outcome.state === 'deferred') {
            return { status: 'succeeded' as const, outputRef: outcome.itemId }
          }
          return { status: 'failed' as const, reason: outcome.code }
        },
      }),
  })
  return {
    playbooks: () => playbooks.list(),
    playbookRuns: () => playbooks.runs(),
    playbookSave: (request: unknown) => playbooks.save(request),
    playbookRun: (request: unknown) => playbooks.run(request),
  }
}
