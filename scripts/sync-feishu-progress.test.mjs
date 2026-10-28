import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  blockerFor,
  buildDesiredRows,
  deriveStatus,
  diffRows,
  evidenceFor,
  lastEvidenceDate,
} from './sync-feishu-progress.mjs'

const row = (over = {}) => ({
  sourceStateId: 'QDR.X.y',
  source: { title: '样例' },
  delivery: { integrationStatus: 'pending', ...over },
})

test('deriveStatus：与矩阵同词汇，不另造词', () => {
  assert.equal(deriveStatus(row({ integrationStatus: 'integrated' })), '已完成')
  assert.equal(deriveStatus(row({ applicationService: { status: 'blocked' } })), '阻塞')
  assert.equal(deriveStatus(row({ ui: { status: 'verified' } })), '进行中')
  assert.equal(deriveStatus(row({ integrationStatus: 'not-applicable' })), '不适用')
  assert.equal(deriveStatus(row({})), '未开始')
})

test('deriveStatus：integrated 优先于 blocked —— 行已交付时不得读成阻塞', () => {
  assert.equal(deriveStatus(row({
    integrationStatus: 'integrated',
    applicationService: { status: 'blocked' },
  })), '已完成')
})

test('deriveStatus：伞行记「待展开」，不得读成阻塞（ADR-0379 D1）', () => {
  // 55 条 *.scope.unexpanded 的 applicationService 一律 blocked，但那是「组未展开、无叶可派」
  const umbrella = {
    sourceStateId: 'QDR.P01.scope.unexpanded',
    source: { title: '新任务组占位' },
    delivery: {
      applicability: 'unreviewed',
      applicationService: { status: 'blocked' },
      integrationStatus: 'pending',
    },
  }
  assert.equal(deriveStatus(umbrella), '待展开')
  // 同样的 delivery 形状但不是伞行 → 仍是真阻塞
  const realLeaf = { ...umbrella, sourceStateId: 'QDR.P01.some.leaf' }
  assert.equal(deriveStatus(realLeaf), '阻塞')
  // 伞行也必须是 not-applicable 优先
  assert.equal(deriveStatus({
    ...umbrella,
    delivery: { ...umbrella.delivery, integrationStatus: 'not-applicable' },
  }), '不适用')
})

test('blockerFor：待展开伞行不得把展开说明导入成阻塞原因', () => {
  const umbrella = {
    sourceStateId: 'QDR.P01.scope.unexpanded',
    delivery: {
      applicability: 'unreviewed',
      applicationService: { status: 'blocked' },
      integrationStatus: 'pending',
      blockers: ['group expanded 2/2 leaves implementing'],
    },
  }
  assert.equal(blockerFor('待展开', umbrella), null)
})

test('lastEvidenceDate：取证据文件名里的最新日期，无证据返回 null', () => {
  const withDates = row({
    ui: { status: 'verified', evidenceRefs: [{ ref: 'docs/a/2026-10-20-x.json' }] },
    visualAcceptance: { status: 'verified', evidenceRefs: [{ ref: 'docs/a/2026-10-24-y.md' }] },
  })
  assert.equal(lastEvidenceDate(withDates), '2026-10-24')
  assert.equal(lastEvidenceDate(row({})), null)
})

test('blockerFor：已完成行不导入历史 blocker 文本（实测 18 行已脱节）', () => {
  const stale = row({ integrationStatus: 'integrated', blockers: ['自动化 Application Service 仍 blocked：…'] })
  assert.equal(blockerFor('已完成', stale), null)
  const blocked = row({ blockers: ['缺设计输入'] })
  assert.equal(blockerFor('阻塞', blocked), '缺设计输入')
})

test('buildDesiredRows：台账缺分类的行必须报出来，不得静默丢弃', () => {
  const matrix = { states: [row({}), { ...row({}), sourceStateId: 'QDR.MISSING' }] }
  const taxonomy = { entries: { 'QDR.X.y': { l1: 'L1', l2: 'L2', l3: 'L3' } } }
  const { rows, unclassified } = buildDesiredRows(matrix, taxonomy)
  assert.equal(rows.length, 1)
  assert.deepEqual(unclassified, ['QDR.MISSING'])
})

test('diffRows：新增 / 更新 / 未变 / 多余 四分类', () => {
  const desired = [
    { '事项ID': 'A', '完成状态': '已完成', '实际完成日期': null, '最后同步': 1 },
    { '事项ID': 'B', '完成状态': '阻塞', '实际完成日期': null, '最后同步': 1 },
  ]
  const existing = [
    { record_id: 'recA', fields: { '事项ID': 'A', '完成状态': '已完成', '实际完成日期': null } },
    { record_id: 'recB', fields: { '事项ID': 'B', '完成状态': '已完成', '实际完成日期': null } },
    { record_id: 'recC', fields: { '事项ID': 'C', '完成状态': '已完成' } },
  ]
  const diff = diffRows(desired, existing)
  assert.equal(diff.create.length, 0)
  assert.equal(diff.update.length, 1)
  assert.equal(diff.update[0].recordId, 'recB')
  assert.equal(diff.unchanged, 1)
  assert.deepEqual(diff.stale, ['recC'])
})

test('diffRows：最后同步 时间戳不触发全量更新', () => {
  const desired = [{ '事项ID': 'A', '完成状态': '已完成', '最后同步': 999 }]
  const existing = [{ record_id: 'r', fields: { '事项ID': 'A', '完成状态': '已完成', '最后同步': 1 } }]
  assert.equal(diffRows(desired, existing).unchanged, 1)
})

test('diffRows：富文本段数组按文本比较，不因形状差异误判变更', () => {
  const desired = [{ '事项ID': 'A', '事项明细': '自动化空列表' }]
  const existing = [{ record_id: 'r', fields: { '事项ID': 'A', '事项明细': [{ type: 'text', text: '自动化空列表' }] } }]
  assert.equal(diffRows(desired, existing).unchanged, 1)
})

test('evidenceFor：有待展开理由但无 tracked 证据时，理由进「实现与证据」而不是「阻塞原因」', () => {
  const deferred = {
    ...row(),
    legacyUi00Review: { rationale: 'A档-数据安全前置' },
  }
  // 这条待展开行没有任何 tracked 证据，但它的延期理由是真实信息，不该丢。
  assert.equal(evidenceFor(deferred), 'A档-数据安全前置')
  // 同时它不得被读成阻塞：那是另一件事的另一栏。
  assert.equal(blockerFor(deriveStatus(deferred), deferred), null)
})

test('evidenceFor：有 tracked 证据时优先用证据，不掺入延期理由', () => {
  const integrated = {
    ...row({ integrationStatus: 'integrated', ui: { status: 'verified', evidenceRefs: [{ ref: 'apps/x.spec.tsx', countsAsVerification: true }] } }),
    legacyUi00Review: { rationale: '不该出现在这里' },
  }
  assert.equal(evidenceFor(integrated), 'apps/x.spec.tsx')
})

test('an umbrella row leads with its tier, not with derived test paths', () => {
  // 2026-10-27: 37 of 55 umbrellas showed test paths because their ui dimension is verified by
  // derivation from their leaves. For a leaf "what proves this is done" is the right column; for
  // an umbrella the useful fact is which tier it is in, so the rationale has to come first.
  const umbrella = {
    sourceStateId: 'QDR.ZZ.scope.unexpanded',
    delivery: {
      applicability: 'unreviewed',
      integrationStatus: 'pending',
      ui: { status: 'verified', evidenceRefs: [{ kind: 'tracked-test', ref: 'apps/sage-shell/test/some.spec.ts' }] },
      applicationService: { status: 'blocked', routeRefs: [], evidenceRefs: [] },
      hostIntegration: { status: 'pending', evidenceRefs: [] },
      electronAcceptance: { status: 'pending', evidenceRefs: [] },
      visualAcceptance: { status: 'pending', evidenceRefs: [] },
      blockers: [],
    },
    legacyUi00Review: { rationale: 'A 档：源有工作台 + Sage 有契约字段，只差建叶流程。' },
  }
  const shown = evidenceFor(umbrella)
  assert.ok(shown.startsWith('A 档'), shown)
  assert.ok(!shown.includes('some.spec.ts'), shown)
})
