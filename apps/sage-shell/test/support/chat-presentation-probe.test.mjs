import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertChatPresentation } from './chat-presentation-probe.mjs'

const card = { background: 'raised', raised: 'raised', surface: 'surface', radius: '10px', border: '1px', shadow: 'none', expectedShadow: 'none', scrollWidth: 100, clientWidth: 100 }
const snapshot = () => ({ l1: [{ ...card }], l2: [], heads: [], dock: [], turns: [], warnings: [], artifactLabels: [] })

test('presentation probe accepts valid cards and rejects missing coverage or broken recipes', () => {
  assert.doesNotThrow(() => assertChatPresentation(snapshot(), ['l1']))
  assert.throws(() => assertChatPresentation(snapshot(), ['dock']), /missing dock coverage/)
  for (const [field, value, message] of [
    ['background', 'surface', /L1 uses raised/], ['radius', '0px', /Chat card family radius/],
    ['border', '0px', /Chat card family top border/], ['scrollWidth', 200, /Chat card content does not overflow/],
  ]) {
    const input = snapshot()
    input.l1[0][field] = value
    assert.throws(() => assertChatPresentation(input, ['l1']), message)
  }
  const input = snapshot()
  input.heads.push({ tone: 'unknown', headTint: null, background: 'surface' })
  assert.throws(() => assertChatPresentation(input), /unsupported header tone/)
})

test('Dock may use a theme without shadows but must match that theme token', () => {
  const input = snapshot()
  input.dock.push({ ...card, background: 'surface' })
  assert.doesNotThrow(() => assertChatPresentation(input, ['dock']))
  input.dock[0].shadow = 'unexpected-shadow'
  assert.throws(() => assertChatPresentation(input), /Dock follows/)
})

test('approval warning preserves diagnostics and only promises retained pending items when present', () => {
  const input = snapshot()
  input.warnings.push({ code: 'receipts-malformed', hasPending: false, text: '部分确认记录暂时无法显示。' })
  assert.doesNotThrow(() => assertChatPresentation(input, ['warnings']))
  input.warnings[0].hasPending = true
  assert.throws(() => assertChatPresentation(input, ['warnings']))
  input.warnings[0].text = '部分确认记录暂时无法显示。当前可处理的请求仍保留。'
  assert.doesNotThrow(() => assertChatPresentation(input, ['warnings']))
  input.warnings[0].text += 'receipts-malformed'
  assert.throws(() => assertChatPresentation(input))
})

test('ordinary L2 and all header tones use surface recipes including the fallback success tone', () => {
  const input = snapshot()
  input.l2.push({ ...card, background: 'surface' })
  for (const tone of ['brand', 'danger', 'warning', 'success']) input.heads.push({ tone, headTint: `tint-${tone}`, background: `tint-${tone}` })
  assert.doesNotThrow(() => assertChatPresentation(input, ['l2', 'heads']))
  input.l2[0].background = 'raised'
  assert.throws(() => assertChatPresentation(input), /L2 uses surface/)
  input.l2[0].background = 'surface'
  input.heads[3].background = 'wrong-tint'
  assert.throws(() => assertChatPresentation(input), /L2 header uses 10% tone/)
})
