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
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, describe, expect, it } from 'vitest'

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

/**
 * The fresh-root precondition (#9). These tests need no packaged app: the driver decides
 * freshness before it launches anything, so a dummy app path proves the refusal came from the
 * precondition and not from the launch. The p4 run proved why this exists: its root had a
 * marker, `drifts/`, `harness/` and an `existing` bundled profile, so its readings were not
 * attributable to a first install.
 */
describe('packaged first-run driver: fresh-root precondition', () => {
  const roots: string[] = []
  afterEach(() => {
    while (roots.length > 0) rmSync(roots.pop() as string, { recursive: true, force: true })
  })

  it('refuses a non-empty root before launching anything', () => {
    const base = mkdtempSync(join(tmpdir(), 'sage-first-run-'))
    roots.push(base)
    const root = join(base, 'sage-root')
    mkdirSync(root)
    writeFileSync(join(root, 'leftover.txt'), 'x')
    const evidenceDir = join(base, 'evidence')
    const { command, env } = nodeCommand()
    const result = spawnSync(command, [
      probe,
      join(base, 'NoSuchApp.app'),
      root,
      join(base, 'workspace'),
      evidenceDir,
      '60997',
    ], { cwd: shellRoot, encoding: 'utf8', env: { ...process.env, ...env }, timeout: 60_000 })
    expect(result.status, `driver exit=${String(result.status)}\n${result.stdout}\n${result.stderr}`).toBe(2)
    expect(result.stderr).toContain('blocked precondition: root-not-fresh')
    const evidence = JSON.parse(readFileSync(join(evidenceDir, 'packaged-first-run-result.json'), 'utf8'))
    expect(evidence.rootFreshness).toEqual({ fresh: false, state: 'non-empty:1' })
    expect(evidence.blockers[0]).toMatchObject({ step: 'precondition', reason: 'root-not-fresh' })
    expect(evidence.launch.pid).toBeNull()
  })

  it('lets a nonexistent root pass the precondition', () => {
    const base = mkdtempSync(join(tmpdir(), 'sage-first-run-'))
    roots.push(base)
    const { command, env } = nodeCommand()
    // The app path does not exist either: the run is expected to die at the launch, which is
    // downstream of the precondition and not this test's subject.
    const result = spawnSync(command, [
      probe,
      join(base, 'NoSuchApp.app'),
      join(base, 'root-absent'),
      join(base, 'workspace'),
      join(base, 'evidence'),
      '60998',
    ], { cwd: shellRoot, encoding: 'utf8', env: { ...process.env, ...env }, timeout: 30_000 })
    expect(result.stderr).toContain('[first-run] root-freshness: absent')
    expect(result.stderr).not.toContain('root-not-fresh')
    expect(result.status).not.toBe(2)
  })
})
