/**
 * Batch 4: packaged first-run acceptance wrapper.
 *
 * This spec is SKIPPED by default: it needs a packaged Sage.app built from the current HEAD, and
 * the packaging chain is not part of the ordinary CI path. It runs only when SAGE_PACKAGED_APP is
 * set, and it delegates everything to `test/support/packaged-first-run-probe.mjs` — the spec adds
 * no chain logic of its own, so a green here can never drift from the driver's evidence.
 *
 * Manual run (after `produce-inputs` → `assemble` produced a trial artifact):
 *
 *   SAGE_PACKAGED_APP=/abs/path/to/Sage.app \
 *   SAGE_PACKAGED_ROOT=$HOME/sage-first-run-root \
 *   SAGE_PACKAGED_WORKSPACE=$HOME/sage-first-run-workspace \
 *   SAGE_PACKAGED_EVIDENCE=$PWD/tmp/outputs/packaged-first-run \
 *   SAGE_PACKAGED_PORT=60999 \
 *   node scripts/test.mjs run test/packaged-first-run.spec.ts
 *
 * Exit code 0 requires: send `accepted`, turn end `completed`, a readable durable run with a
 * visible assistant reply, and a `succeeded` attempt. The driver writes
 * `packaged-first-run-result.json` into the evidence directory; read it before believing this
 * spec's green.
 */
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { nodeCommand } from '../../scripts/lib/real-node.mjs'

const shellRoot = fileURLToPath(new URL('..', import.meta.url))
const probe = join(shellRoot, 'test', 'support', 'packaged-first-run-probe.mjs')
const configuredApp = process.env.SAGE_PACKAGED_APP

describe('packaged first-run (real trial artifact)', () => {
  it.skipIf(configuredApp === undefined)('drives adopt → draft → bind → select → send and settles the attempt', () => {
    for (const key of ['SAGE_PACKAGED_ROOT', 'SAGE_PACKAGED_WORKSPACE', 'SAGE_PACKAGED_EVIDENCE']) {
      expect(process.env[key], `${key} is required when SAGE_PACKAGED_APP is set`).toBeDefined()
    }
    const { command, env } = nodeCommand()
    const result = spawnSync(command, [
      probe,
      configuredApp as string,
      process.env.SAGE_PACKAGED_ROOT as string,
      process.env.SAGE_PACKAGED_WORKSPACE as string,
      process.env.SAGE_PACKAGED_EVIDENCE as string,
      process.env.SAGE_PACKAGED_PORT ?? '60999',
    ], {
      cwd: shellRoot,
      encoding: 'utf8',
      // The driver launches the packaged app process group itself; it must not inherit a
      // dev-Electron identity for its own interpreter. nodeCommand() supplies a real node.
      env: { ...process.env, ...env },
      timeout: 600_000,
    })
    // Both streams are surfaced on failure: a skip-shaped pass with no evidence is exactly what
    // this spec exists to prevent.
    expect(result.status, `driver exit=${String(result.status)}\n${result.stdout}\n${result.stderr}`).toBe(0)
  }, 610_000)
})
