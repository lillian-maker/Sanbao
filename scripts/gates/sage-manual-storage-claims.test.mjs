import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkManualStorageClaims } from './sage-manual-storage-claims.mjs'

const repoRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const realKnowledgeStore = readFileSync(join(repoRoot, 'apps/sage-shell/src/main/knowledge-store.ts'), 'utf8')

test('sage-manual-storage-claims: red fixture fails when [可用] $SAGE_ROOT/matters/nonexistent-phantom.json has no source evidence', () => {
  const res = checkManualStorageClaims({
    manualText: '| M-01 | Goal | `[可用]` | `$SAGE_ROOT/matters/nonexistent-phantom.json` |',
    sourceText: realKnowledgeStore,
  })
  assert.equal(res.ok, false)
  assert.equal(res.violations.length, 1)
})

test('sage-manual-storage-claims: green fixture passes when [可用] $SAGE_ROOT/knowledge/bases/index.json has real source evidence', () => {
  const res = checkManualStorageClaims({
    manualText: '| M-02 | Knowledge | `[可用]` | `$SAGE_ROOT/knowledge/bases/index.json` |',
    sourceText: realKnowledgeStore,
  })
  assert.equal(res.ok, true)
  assert.deepEqual(res.violations, [])
})

test('sage-manual-storage-claims: exempt fixture ignores [未通] and [结构] rows', () => {
  const res = checkManualStorageClaims({
    manualText: [
      '| M-03 | Goal | `[未通]` | `$SAGE_ROOT/matters/nonexistent-phantom.json` |',
      '| M-04 | Brief | `[结构]` | `$SAGE_ROOT/matters/briefs.json` |',
    ].join('\n'),
    sourceText: realKnowledgeStore,
  })
  assert.equal(res.ok, true)
  assert.deepEqual(res.violations, [])
})
