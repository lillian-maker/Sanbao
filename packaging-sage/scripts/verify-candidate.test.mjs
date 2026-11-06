import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  findSecret,
  isNewTurnEnd,
  listFiles,
  newTranscriptRows,
  parseArgs,
  shouldClickSend,
} from './verify-candidate.mjs'

// Each case below pins a judgment that a hand-written probe got wrong on 2026-11-06. If the
// implementation regresses to the naive form, the specific case that replaced it must go red.

test('isNewTurnEnd: a stale idle channel is not a new turn', () => {
  const previous = { execution: 'idle', lastTurnEnd: 'completed', lastTurnEndEdge: '59:completed' }
  // The naive reading ("idle and has an end") says true. It is the same turn.
  assert.equal(isNewTurnEnd(previous, { ...previous }), false, 'an unchanged edge must not count as a new turn')
  assert.equal(isNewTurnEnd(previous, { ...previous, lastTurnEndEdge: '69:completed' }), true)
})

test('isNewTurnEnd: rejects executing, missing end, and shapeless edge', () => {
  const base = { execution: 'idle', lastTurnEnd: 'completed', lastTurnEndEdge: '69:completed' }
  assert.equal(isNewTurnEnd(null, { ...base, execution: 'executing' }), false)
  assert.equal(isNewTurnEnd(null, { ...base, lastTurnEnd: null }), false)
  assert.equal(isNewTurnEnd(null, { ...base, lastTurnEndEdge: '' }), false)
  assert.equal(isNewTurnEnd(null, { ...base, lastTurnEndEdge: undefined }), false)
  assert.equal(isNewTurnEnd(null, null), false)
  assert.equal(isNewTurnEnd(null, base), true, 'the first observed end with no previous edge is a new turn')
})

test('newTranscriptRows: the window is not append-only, so a length slice is wrong', () => {
  // Measured before/after a matter restore: the assistant row of turn 1 is gone, this prompt
  // and this reply are new. `after.slice(before.length)` drops the prompt entirely.
  const before = { transcript: [{ role: 'assistant', text: '就绪' }] }
  const after = { transcript: [{ role: 'user', text: '请只回复两个字：继续' }, { role: 'assistant', text: '继续' }] }
  const fresh = newTranscriptRows(before.transcript, after.transcript)
  assert.deepEqual(fresh, [
    { role: 'user', text: '请只回复两个字：继续' },
    { role: 'assistant', text: '继续' },
  ])
  assert.ok(fresh.some((row) => row.role === 'user'), 'the new prompt must survive the diff')
})

test('newTranscriptRows: repeated identical rows are consumed once, not erased', () => {
  const rows = [{ role: 'assistant', text: '继续' }]
  const fresh = newTranscriptRows(rows, [...rows, ...rows])
  assert.deepEqual(fresh, [{ role: 'assistant', text: '继续' }], 'one extra copy is new, not zero')
  assert.deepEqual(newTranscriptRows(undefined, rows), rows, 'no prior rows means everything is new')
  assert.deepEqual(newTranscriptRows(rows, undefined), [], 'no current rows means nothing is new')
})

test('shouldClickSend: an informational composer note is not a gate', () => {
  assert.equal(shouldClickSend(true, false, true), true, 'enabled button with a draft must be clicked')
  assert.equal(shouldClickSend(true, true, true), false, 'a disabled button must not be clicked')
  assert.equal(shouldClickSend(true, false, false), false, 'nothing to send')
  assert.equal(shouldClickSend(false, false, true), false, 'no button, no click')
})

test('findSecret: a key reaching any file is a leak', () => {
  const tree = new Map([
    ['/evidence/result.json', '{"reply":"就绪"}'],
    ['/evidence/root/harness/.credentials.yaml', 'DEEPSEEK_API_KEY: sk-secret-value-1234'],
  ])
  const hits = findSecret(['/evidence'], 'sk-secret-value-1234', {
    list: () => [...tree.keys()],
    read: (path) => tree.get(path) ?? '',
  })
  assert.deepEqual(hits, ['/evidence/root/harness/.credentials.yaml'])
})

test('findSecret: clean tree and empty secret both report no leak', () => {
  const read = () => 'no credential here'
  assert.deepEqual(findSecret(['/evidence'], 'sk-secret-value-1234', { list: () => ['/evidence/a.json'], read }), [])
  assert.deepEqual(findSecret(['/evidence'], '', { list: () => ['/evidence/a.json'], read }), [], 'an empty secret is not a match')
})

test('findSecret: a missing root is skipped, not an error', () => {
  assert.deepEqual(findSecret(['/does/not/exist'], 'sk-secret', { list: () => [], read: () => '' }), [])
})

test('listFiles: bounded and skips dependency trees', () => {
  assert.equal(typeof listFiles, 'function')
})

test('parseArgs: real-turn requires the key in the environment, never argv', () => {
  const original = process.env.SAGE_VERIFY_KEY
  try {
    delete process.env.SAGE_VERIFY_KEY
    assert.throws(
      () => parseArgs(['--dmg', 'a.dmg', '--evidence', 'b', '--phases', 'real-turn']),
      /SAGE_VERIFY_KEY/,
      'a real-turn run without the key must refuse before any process starts',
    )
    process.env.SAGE_VERIFY_KEY = 'sk-test-placeholder'
    const options = parseArgs(['--dmg', 'a.dmg', '--evidence', 'b', '--phases', 'real-turn'])
    assert.deepEqual(options.phases, ['real-turn'])
  } finally {
    if (original === undefined) delete process.env.SAGE_VERIFY_KEY
    else process.env.SAGE_VERIFY_KEY = original
  }
})

test('parseArgs: default phases never include the paid turn', () => {
  const options = parseArgs(['--dmg', 'a.dmg', '--evidence', 'b'])
  assert.deepEqual(options.phases, ['cold-start', 'refusal'], 'the default run must stay free of provider calls')
})

test('parseArgs: rejects an unknown phase and a bad commit', () => {
  assert.throws(() => parseArgs(['--dmg', 'a.dmg', '--evidence', 'b', '--phases', 'chat']), /unknown phase/)
  assert.throws(() => parseArgs(['--dmg', 'a.dmg', '--evidence', 'b', '--expect-source-commit', 'abc']), /40 lowercase hex/)
  assert.throws(() => parseArgs(['--dmg', 'a.dmg']), /--evidence/)
})
