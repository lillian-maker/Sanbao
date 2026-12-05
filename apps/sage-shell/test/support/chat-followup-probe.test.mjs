import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertReturnControl, assertSettlingHandoff } from './chat-followup-probe.mjs'

const control = () => ({ width: 1280, zoom: 2, viewport: { width: 640, height: 450 }, button: { x: 270, y: 300, right: 370, bottom: 336, width: 100, height: 36 }, conversation: { height: 180, bottom: 296 }, position: 'static', overlaps: [], dockOverlap: false, hit: true })
const handoff = () => ({ initial: { live: [{ phase: 'streaming' }] }, settling: { live: [{ phase: 'settling', executing: 'false' }] }, delayed: { live: [{ phase: 'settling', text: '完整尾帧' }], durable: 0 }, final: { live: [], durable: 1 }, samples: Array.from({ length: 4 }, () => ({ live: 1, durable: 0 })) })

test('accepts non-overlapping return control with actual zoom', () => assertReturnControl(control()))
test('rejects visible overlap, failed hit, wrong zoom and clipped control', () => {
  for (const edit of [r => r.overlaps.push({}), r => { r.hit = false }, r => { r.zoom = 1 }, r => { r.button.bottom = 451 }, r => { r.conversation.height = 0 }, r => { r.dockOverlap = true }]) {
    const row = control(); edit(row); assert.throws(() => assertReturnControl(row))
  }
})
test('accepts sampled single-answer handoff', () => assertSettlingHandoff(handoff(), '完整尾帧'))
test('rejects empty, blank or duplicate-answer frame coverage', () => {
  for (const samples of [[], [{ live: 0, durable: 0 }, ...handoff().samples], [{ live: 1, durable: 1 }, ...handoff().samples]]) {
    assert.throws(() => assertSettlingHandoff({ ...handoff(), samples }, '完整尾帧'))
  }
})
