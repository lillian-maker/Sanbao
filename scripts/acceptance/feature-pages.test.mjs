import assert from 'node:assert/strict'
import { test } from 'node:test'

import { CHECK_IDS, assertSafeRoot, buildReport, compareVersion, parseArgs, parseDropDirectory, sageVersionOf } from './feature-pages.mjs'

test('argument parsing rejects unknown flags, bad ports and unknown skip ids', () => {
  assert.deepEqual(parseArgs([]), { app: '/Applications/Sage.app', port: 9231, cleanRoot: false, skip: [] })
  assert.deepEqual(parseArgs(['--app', '/tmp/Sage.app', '--out', 'tmp/x', '--port', '9240', '--clean-root', '--skip', 'A11.search, A12.audit']), {
    app: '/tmp/Sage.app', out: 'tmp/x', port: 9240, cleanRoot: true, skip: ['A11.search', 'A12.audit'],
  })
  assert.throws(() => parseArgs(['--nope', 'x']), /unknown argument/u)
  assert.throws(() => parseArgs(['--port', '80']), /1024/u)
  assert.throws(() => parseArgs(['--app']), /requires a value/u)
  assert.throws(() => parseArgs(['--skip', 'A11.search,not.a.check']), /unknown check id/u)
})

test('a caller-supplied root may not be home, root, or a default Sage data root', () => {
  assert.throws(() => assertSafeRoot(process.env.HOME), /must not be/u)
  assert.throws(() => assertSafeRoot('/'), /must not be/u)
  assert.throws(() => assertSafeRoot(`${process.env.HOME}/Library/Application Support/Sage/anything`), /must not be/u)
  assert.doesNotThrow(() => assertSafeRoot('/tmp/sage-acceptance-probe'))
})

test('the expected check manifest is non-empty and unique', () => {
  assert.ok(CHECK_IDS.length >= 10)
  assert.equal(new Set(CHECK_IDS).size, CHECK_IDS.length)
})

test('drop directory parsing takes only the rendered path', () => {
  assert.equal(parseDropDirectory('文件投放\n投放目录：/Users/x/Sage/inbox/drop/INB-AAAAAAAA\n实时通知'), '/Users/x/Sage/inbox/drop/INB-AAAAAAAA')
  assert.equal(parseDropDirectory('还没有接入消息渠道。'), null)
})

test('version parsing prefers the Sage token and compares numerically', () => {
  assert.equal(sageVersionOf('Mozilla/5.0 Sage/0.1.16 Chrome/150'), '0.1.16')
  assert.equal(sageVersionOf('Mozilla/5.0 Chrome/150'), null)
  assert.equal(compareVersion('0.1.17', '0.1.16'), 1)
  assert.equal(compareVersion('0.1.16', '0.1.16'), 0)
  assert.equal(compareVersion(null, '0.1.16'), -1)
  assert.equal(compareVersion('unknown', '0.1.16'), -1)
})

test('report fails when any check fails and counts skips separately', () => {
  const report = buildReport([
    { id: 'a', status: 'pass', detail: '' },
    { id: 'b', status: 'skipped', detail: 'no key' },
    { id: 'c', status: 'fail', detail: 'boom' },
  ], { app: '/Applications/Sage.app', version: '0.1.16', expected: ['a', 'b', 'c'] })
  assert.equal(report.passed, false)
  assert.deepEqual(report.summary, { total: 3, passed: 1, failed: 1, skipped: 1, missing: 0 })
  // A check that never ran is a failure of the instrument, not a skip.
  const missing = buildReport([{ id: 'a', status: 'pass', detail: '' }], { expected: ['a', 'b'] })
  assert.equal(missing.passed, false)
  assert.deepEqual(missing.missing, ['b'])
  const clean = buildReport([{ id: 'a', status: 'pass', detail: '' }, { id: 'b', status: 'skipped', detail: 'older build' }], { version: '0.1.16' })
  assert.equal(clean.passed, true)
})
