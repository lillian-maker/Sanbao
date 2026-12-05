import assert from 'node:assert/strict'

export function assertReturnControl(row) {
  assert.ok(Number.isFinite(row.width) && Number.isFinite(row.zoom) && row.zoom > 0)
  assert.ok(Math.abs(row.viewport.width * row.zoom - row.width) <= 2, 'actual viewport must match zoom')
  assert.ok(row.button.width > 0 && row.button.height > 0 && row.conversation.height > 0, 'usable control and transcript')
  assert.equal(row.position, 'static', 'control must be in normal flow')
  assert.equal(row.overlaps.length, 0, 'visible transcript must not overlap control')
  assert.equal(row.dockOverlap, false, 'input must not overlap control')
  assert.equal(row.hit, true, 'control must be hit-testable')
  assert.ok(row.button.x >= 2 && row.button.right <= row.viewport.width - 2, 'horizontal focus space')
  assert.ok(row.button.y >= row.conversation.bottom + 2 && row.button.bottom <= row.viewport.height - 2, 'vertical focus space')
}

export function assertSettlingHandoff(row, expectedText) {
  assert.equal(row.initial.live.length, 1)
  assert.equal(row.initial.live[0].phase, 'streaming')
  assert.equal(row.settling.live.length, 1)
  assert.equal(row.settling.live[0].phase, 'settling')
  assert.equal(row.settling.live[0].executing, 'false')
  assert.equal(row.delayed.live.length, 1)
  assert.equal(row.delayed.live[0].phase, 'settling')
  assert.ok(row.delayed.live[0].text.includes(expectedText), 'complete stream text remains')
  assert.equal(row.delayed.durable, 0)
  assert.equal(row.final.live.length, 0)
  assert.equal(row.final.durable, 1)
  assert.ok(row.samples.length > 3, 'nonempty frame coverage')
  assert.ok(row.samples.every(s => s.live + s.durable === 1), 'exactly one answer in every sampled frame')
}
