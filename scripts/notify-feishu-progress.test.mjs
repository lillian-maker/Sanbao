import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { buildSummaryLines, dimensionReading } from './notify-feishu-progress.mjs'
import { buildDesiredRows } from './sync-feishu-progress.mjs'

const repoRoot = resolve(fileURLToPath(import.meta.url), '..', '..')
const readJson = (rel) => JSON.parse(readFileSync(join(repoRoot, rel), 'utf8'))

const matrix = () => readJson('docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json')
const taxonomy = () => readJson('docs/specs/sage-product-progress-taxonomy.json')

const row = (id, delivery) => ({ sourceStateId: id, source: { title: id }, delivery })
const required = (over = {}) => ({ applicability: 'required', ...over })

test('buildSummaryLines states the required denominator and the integrated ratio', () => {
  const lines = buildSummaryLines(matrix(), taxonomy())
  const first = lines[0]
  assert.match(first, /required \d+ 行/)
  assert.match(first, /integrated \d+\/\d+（\d+\.\d%）/)

  const tracked = matrix().states.filter(s => s.delivery?.applicability === 'required').length
  const integrated = matrix().states.filter(s => s.delivery?.integrationStatus === 'integrated').length
  assert.ok(first.includes(`integrated ${integrated}/${tracked}`), first)
})

test('buildSummaryLines separates 待展开 umbrella rows from real 阻塞', () => {
  const lines = buildSummaryLines(matrix(), taxonomy())
  const statusLine = lines.find(line => line.startsWith('状态分布：'))
  assert.ok(statusLine, 'status line must exist')
  assert.match(statusLine, /待展开 \d+/)
  assert.match(statusLine, /阻塞 \d+/)

  // The invariant is the separation, not the number: umbrellas are 待展开, and every 阻塞 row
  // carries a real blocker. Before 2026-10-27 the count happened to be 0, which made this
  // assertion accidentally about "no blockers exist" rather than "umbrellas are not blockers".
  const blocking = lines.find(line => line.startsWith('阻塞：'))
  const { rows } = buildDesiredRows(matrix(), taxonomy())
  const umbrellaIds = new Set(
    matrix().states.filter(s => s.sourceStateId.endsWith('.scope.unexpanded')).map(s => s.sourceStateId),
  )
  const realBlockers = rows.filter(row => row['完成状态'] === '阻塞')
  assert.equal(
    realBlockers.filter(row => umbrellaIds.has(row['事项ID'])).length,
    0,
    'umbrella rows must never be projected as 阻塞',
  )
  assert.equal(blocking, `阻塞：${realBlockers.length} 条`, blocking)
  for (const row of realBlockers) {
    assert.ok(String(row['阻塞原因'] ?? '').trim() !== '', `blocked row ${row['事项ID']} must carry a blocker reason`)
  }
})

test('buildSummaryLines reads all five dimensions across required rows', () => {
  const lines = buildSummaryLines(matrix(), taxonomy())
  const dims = lines.find(line => line.startsWith('五维读数：'))
  for (const label of ['UI', '应用服务', 'Host 接入', '桌面验收', '视觉验收']) {
    assert.ok(dims.includes(label), `missing dimension label ${label}`)
  }
})

test('dimensionReading counts only required rows where the dimension is applicable in the denominator', () => {
  const fixture = {
    states: [
      row('A', { ...required(), ui: { status: 'verified' } }),
      row('B', { ...required(), ui: { status: 'pending' } }),
      row('C', { applicability: 'unreviewed', ui: { status: 'verified' } }),
      row('D', { applicability: 'not-applicable', ui: { status: 'not-applicable' } }),
      row('E', { ...required(), ui: { status: 'not-applicable' } }),
    ],
  }
  assert.deepEqual(dimensionReading(fixture, 'ui'), { verified: 1, required: 2 })
})

test('buildSummaryLines reports 0.0% when there is no required row rather than dividing by zero', () => {
  const fixture = {
    states: [row('A', { applicability: 'unreviewed', integrationStatus: 'pending' })],
  }
  const lines = buildSummaryLines(fixture, { entries: { A: { l1: 'L1', l2: 'L2', l3: 'L3' } } })
  assert.ok(lines[0].includes('（0.0%）'), lines[0])
})
