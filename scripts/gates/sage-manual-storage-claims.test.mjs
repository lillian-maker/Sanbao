import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { checkManualStorageClaims } from './sage-manual-storage-claims.mjs'

test('B5-B8: inherits [可用] from section heading and rejects unimplemented $SAGE_ROOT paths in body lines', () => {
  const res = checkManualStorageClaims({
    manualText: [
      '### 3.1 会话与工作区 [可用]',
      '存储在 `$SAGE_ROOT/nonexistent/phantom-store.json`。',
    ].join('\n'),
    sourceText: 'const file = "preferences/display.prefs"',
  })
  assert.equal(res.ok, false)
  assert.equal(res.checkedCount, 1)
  assert.match(res.violations[0], /phantom-store\.json/u)
})

test('B5-B8: does not flag $SAGE_ROOT paths under [部分] or [未通] sections', () => {
  const res = checkManualStorageClaims({
    manualText: [
      '### 3.2 未来规划 [部分]',
      '存储在 `$SAGE_ROOT/future/planned.json`。',
    ].join('\n'),
    sourceText: 'const file = "preferences/display.prefs"',
  })
  assert.equal(res.ok, true)
  assert.equal(res.checkedCount, 0)
})

test('B5-B8: authoritative user manual checks > 0 [可用] storage claims and passes', () => {
  const manualText = readFileSync('docs/product/product-manual-sage-user-guide-and-closure-roadmap-stable.md', 'utf8')
  const sourceText = [
    readFileSync('apps/sage-shell/src/main/preferences.ts', 'utf8'),
    readFileSync('apps/sage-shell/src/main/knowledge-store.ts', 'utf8'),
    readFileSync('apps/sage-shell/src/main/qoder-domain-stores.ts', 'utf8'),
    readFileSync('apps/sage-shell/src/main/index.ts', 'utf8'),
  ].join('\n')
  const res = checkManualStorageClaims({ manualText, sourceText })
  assert.equal(res.ok, true, JSON.stringify(res.violations))
  assert.ok(res.checkedCount > 0, 'expected checkedCount > 0')
})
