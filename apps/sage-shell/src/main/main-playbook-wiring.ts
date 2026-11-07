import { join } from 'node:path'
import type { SagePaths } from '../profile/paths.js'
import { createPlaybookStore } from './playbook-store.js'

/**
 * ADR-0441 / B6: the Playbook wiring lives here rather than inline in `main/index.ts`.
 *
 * `main/index.ts` is under an AST census ceiling (paper-tiger Wave 146: < 1680 lines). Inlining
 * these twelve lines pushed it to 1690 and the census said so — the fix belongs in this file, not
 * in a raised ceiling.
 *
 * The two files are separate on purpose: a Playbook list and its run history grow independently,
 * and a bounded run log must never be able to truncate the Playbooks themselves.
 */
export function createPlaybookWiring(paths: SagePaths) {
  const playbooks = createPlaybookStore({
    filePath: join(paths.root, 'playbooks', 'playbooks.json'),
    runsFilePath: join(paths.root, 'playbooks', 'runs.json'),
    now: () => new Date().toISOString(),
  })
  return {
    playbooks: () => playbooks.list(),
    playbookRuns: () => playbooks.runs(),
    playbookSave: (request: unknown) => playbooks.save(request),
    playbookRun: (request: unknown) => playbooks.run(request),
  }
}
