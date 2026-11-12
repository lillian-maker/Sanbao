/** QDR.P07: the wiring seam that unit tests kept missing.
 *
 *  The bug this file exists for: `collaborationWiring` was DEFINED in `main/index.ts` but never
 *  spread into the provider assembly. Every unit test passed — the route spec injected
 *  `providers` directly, and the page spec mocked `fetch` — while the real app answered
 *  `collaboration-store-unavailable` for every write.
 *
 *  A test that injects the port cannot prove the port is wired. This one reads the source and
 *  asserts the spread, and the matrix gate keeps `localSystemAdmission.source` honest for the
 *  runner itself. Together they cover the two halves: "the runner is right" and "the runner runs".
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const repoRoot = resolve(fileURLToPath(import.meta.url), '..', '..', '..')
const mainIndex = readFileSync(join(repoRoot, 'apps/sage-shell/src/main/index.ts'), 'utf8') + '\n' + readFileSync(join(repoRoot, 'apps/sage-shell/src/main/main-collaboration-knowledge-wiring.ts'), 'utf8')
const appService = readFileSync(join(repoRoot, 'apps/sage-shell/src/main/app-service.ts'), 'utf8')
  + '\n' + readFileSync(join(repoRoot, 'apps/sage-shell/src/main/app-service-verdicts.ts'), 'utf8')

test('main defines the collaboration wiring and spreads it into the provider assembly', () => {
  assert.ok(
    mainIndex.includes('const collaborationWiring = {'),
    'main/index.ts must define collaborationWiring',
  )
  assert.ok(
    mainIndex.includes('...collaborationWiring,'),
    'main/index.ts must SPREAD collaborationWiring into the providers — defining it is not wiring it',
  )
})

test('the collaboration wiring returns the receipt shape the admission kernel validates', () => {
  // The second real-app bug: the wiring returned `{state:'committed', receipt}` while the
  // validator only accepted `{state:'saved',...}`. The store DID commit (index.json had the row)
  // and the route still answered unavailable — the worst kind of failure, where the write
  // happens and the caller is told it did not.
  const block = mainIndex.slice(mainIndex.indexOf('const collaborationWiring = {'))
  const end = block.indexOf('\n  }', block.indexOf('receipt: { state:'))
  const wiring = end === -1 ? block : block.slice(0, end)
  assert.ok(
    !wiring.includes("state: 'committed'"),
    'the wiring must not wrap the receipt in a `committed` envelope the validator rejects',
  )
  assert.ok(
    wiring.includes("state: 'saved' as const"),
    'the wiring must return the receipt itself, marked `saved`',
  )
})

test('the outcome type the port declares matches the receipt the kernel accepts', () => {
  assert.ok(
    appService.includes('export type CollaborationWriteOutcome ='),
    'the outcome type must exist as the single home for the port shape',
  )
  const decl = appService.slice(appService.indexOf('export type CollaborationWriteOutcome ='))
  const body = decl.slice(0, decl.indexOf('\n\n'))
  assert.ok(
    body.includes('CollaborationWriteReceipt'),
    'the outcome must include the receipt branch',
  )
  assert.ok(
    body.includes("state: 'rejected'"),
    'the outcome must keep the domain-refusal branch distinguishable',
  )
  assert.ok(
    !body.includes("state: 'committed'"),
    'a `committed` envelope is not a shape any validator accepts — it must not come back',
  )
})
