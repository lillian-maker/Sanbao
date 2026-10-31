import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPlans } from '../src/main/plans.js'
import { createMatterProjects } from '../src/main/matter-projects.js'
import { createMatterGroups } from '../src/main/matter-groups.js'
import { createMatterAdmin } from '../src/main/matter-admin.js'
import { createSessionEdits } from '../src/main/session-edits.js'
import { createArtifacts } from '../src/main/artifacts.js'
import { createEditDrafts } from '../src/main/edit-drafts.js'
import { createInputSelections } from '../src/main/input-selections.js'
import { createFeedback } from '../src/main/feedback.js'
import { createFileReferences } from '../src/main/workspace-files.js'
import { createActionConfirmationStore } from '../src/appservice/action-confirmations.js'
import { describe, expect, it } from 'vitest'

import { createActionItems } from '../src/main/action-items.js'
import type { ActionItemSendOutcome } from '../src/main/action-items.js'

/**
 * Ticket 028, the action items and their corrections (US-146~149).
 *
 * The acceptance lives here as data assertions: a record freezes the basis it was registered
 * against; 完成 is a state change that sends nothing and touches nothing; a correction is exactly
 * one send of the NEW text (the original is never re-sent), and its receipt only upgrades on the
 * queue's own readings.
 */

function harness(overrides: {
  readonly outcomes?: ActionItemSendOutcome[]
  readonly pending?: Map<string, 'pending' | 'submitted' | 'consumed'>
} = {}) {
  const sends: Array<{ matterRef: string, workspaceRoot: string, text: string }> = []
  const outcomes = [...(overrides.outcomes ?? [])]
  let tick = 0
  const store = createActionItems({
    now: () => `2026-10-03T09:00:0${tick}.000Z`,
    nextId: () => `id-${tick += 1}`,
    send: async (request) => {
      sends.push(request)
      return outcomes.shift() ?? { state: 'accepted', requestId: 'rq-default' }
    },
    pendingStateOf: (matterRef, itemId) => overrides.pending?.get(`${matterRef}:${itemId}`) ?? (undefined as never),
  })
  return { store, sends, pending: overrides.pending ?? new Map() }
}

const createOne = (store: ReturnType<typeof createActionItems>) => {
  const outcome = store.createItem({ matterRef: 'matter:1', title: '补齐季度数据', note: '先对账再做图' })
  if (outcome.state !== 'ok') throw new Error('expected item')
  return outcome.item
}

describe('action items are work under a matter — nothing else (US-146/147)', () => {
  it('starts open; 登记一次执行 freezes the basis, and later edits never rewrite old records', () => {
    const h = harness()
    const item = createOne(h.store)
    expect(item).toMatchObject({ state: 'open', revision: 1, records: [] })
    // The view is a pinned shape: no delivery/receipt/tool/run vocabulary anywhere.
    expect(Object.keys(item).sort()).toEqual([
      'actionId', 'createdAt', 'matterRef', 'note', 'records', 'revision', 'state', 'title', 'updatedAt',
    ])
    const text = JSON.stringify(item)
    for (const banned of ['receipt', 'delivery', 'toolCall', 'toolInvocation', 'sessionRun', 'attempt']) {
      expect(text, banned).not.toContain(banned)
    }

    const started = h.store.start({ actionId: item.actionId })
    if (started.state !== 'ok') throw new Error('expected start')
    expect(started.item.state).toBe('in-progress')
    expect(started.item.records).toEqual([
      { recordNo: 1, at: '2026-10-03T09:00:01.000Z', basis: { revision: 1, title: '补齐季度数据', note: '先对账再做图' } },
    ])

    const edited = h.store.updateItem({ actionId: item.actionId, note: '对账口径改为财务版' })
    if (edited.state !== 'ok') throw new Error('expected update')
    expect(edited.item.revision).toBe(2)

    const second = h.store.start({ actionId: item.actionId })
    if (second.state !== 'ok') throw new Error('expected second start')
    expect(second.item.records).toHaveLength(2)
    expect(second.item.records[0]?.basis.revision).toBe(1)
    expect(second.item.records[1]?.basis).toEqual({ revision: 2, title: '补齐季度数据', note: '对账口径改为财务版' })
    // No step of the item's own lifecycle ever sent anything.
    expect(h.sends).toEqual([])
  })

  it('完成 is a state change only: no record is appended, nothing is sent', () => {
    const h = harness()
    const item = createOne(h.store)
    const done = h.store.complete({ actionId: item.actionId })
    if (done.state !== 'ok') throw new Error('expected complete')
    expect(done.item.state).toBe('done')
    expect(done.item.records).toEqual([])
    expect(h.sends).toEqual([])
    // A finished item has no reopen path in v1, and a record must not pretend otherwise.
    expect(h.store.start({ actionId: item.actionId })).toEqual({ state: 'refused', code: 'action-done' })
  })

  it('refuses malformed or unknown operations with their own codes', () => {
    const h = harness()
    expect(h.store.createItem({ matterRef: 'matter:1', title: '   ' })).toEqual({ state: 'refused', code: 'item-title-invalid' })
    expect(h.store.createItem({ matterRef: 'matter:1', title: 'ok', note: 'x'.repeat(2001) })).toEqual({ state: 'refused', code: 'item-note-too-large' })
    expect(h.store.updateItem({ actionId: 'nope', title: 'x' })).toEqual({ state: 'refused', code: 'action-not-found' })
    expect(h.store.updateItem({ actionId: createOne(h.store).actionId })).toEqual({ state: 'refused', code: 'item-update-empty' })
    expect(h.store.start({ actionId: 'nope' })).toEqual({ state: 'refused', code: 'action-not-found' })
    expect(h.store.complete({ actionId: 'nope' })).toEqual({ state: 'refused', code: 'action-not-found' })
  })
})

describe('corrections link, never overwrite and never replay (US-148, D-057)', () => {
  it('sends exactly one new linked message; the original is neither re-sent nor rewritten', async () => {
    const h = harness({ outcomes: [{ state: 'accepted', requestId: 'rq-9' }] })
    const outcome = await h.store.submitCorrection({
      matterRef: 'matter:1',
      workspaceRoot: '/Users/someone/project',
      originalText: '原要求：先出季度对账单',
      originalAt: '2026-10-03T08:00:00.000Z',
      text: '更正副本：先出季度对账单（对账口径按财务版）',
    })
    expect(outcome.state).toBe('created')
    if (outcome.state !== 'created') return
    expect(h.sends).toEqual([{
      matterRef: 'matter:1',
      workspaceRoot: '/Users/someone/project',
      text: '更正副本：先出季度对账单（对账口径按财务版）',
    }])
    expect(outcome.correction.original).toEqual({ text: '原要求：先出季度对账单', at: '2026-10-03T08:00:00.000Z' })
    expect(outcome.correction.receipt).toEqual({ state: 'received', requestId: 'rq-9' })
    // 受理≠生效 stays literal: even when the queue later reports a consumption for some item,
    // a `received` correction has no item to look up and keeps its received receipt.
    expect(h.store.list().corrections[0]?.receipt).toEqual({ state: 'received', requestId: 'rq-9' })
  })

  it("upgrades the receipt only on the queue's own readings — queued is 待应用, consumed is 已生效", async () => {
    const pending = new Map<string, 'pending' | 'submitted' | 'consumed'>()
    const h = harness({ outcomes: [{ state: 'deferred', itemId: 'p-1' }], pending })
    const outcome = await h.store.submitCorrection({
      matterRef: 'matter:1', workspaceRoot: '/w', originalText: '原要求', text: '更正',
    })
    if (outcome.state !== 'created') throw new Error('expected correction')
    pending.set('matter:1:p-1', 'pending')
    expect(h.store.list().corrections[0]?.receipt).toEqual({ state: 'pending-application', reason: 'deferred' })
    pending.set('matter:1:p-1', 'submitted')
    expect(h.store.list().corrections[0]?.receipt).toEqual({ state: 'pending-application', reason: 'queued' })
    pending.set('matter:1:p-1', 'consumed')
    expect(h.store.list().corrections[0]?.receipt).toEqual({ state: 'effective' })
    // No reading at all never manufactures an upgrade either.
    pending.delete('matter:1:p-1')
    expect(h.store.list().corrections[0]?.receipt).toEqual({ state: 'pending-application', reason: 'unobserved' })
  })

  it('records a refused send as refused and never retries it', async () => {
    const h = harness({ outcomes: [{ state: 'refused', code: 'session-send-unavailable' }] })
    const outcome = await h.store.submitCorrection({
      matterRef: 'matter:1', workspaceRoot: '/w', originalText: '原要求', text: '更正',
    })
    if (outcome.state !== 'created') throw new Error('expected correction')
    expect(outcome.correction.receipt).toEqual({ state: 'refused', code: 'session-send-unavailable' })
    expect(h.sends).toHaveLength(1)
    // A second correction is its own one-send submission; the first is never replayed.
    await h.store.submitCorrection({ matterRef: 'matter:1', workspaceRoot: '/w', originalText: '原要求', text: '再更正' })
    expect(h.sends.map((call) => call.text)).toEqual(['更正', '再更正'])
  })

  it('preserves an unknown send outcome as pending-application/unobserved instead of folding into refused (ADR-0426 D7)', async () => {
    const h = harness({ outcomes: [{ state: 'unknown', code: 'session-binding-outcome-unknown' }] })
    const outcome = await h.store.submitCorrection({
      matterRef: 'matter:1', workspaceRoot: '/w', originalText: '原要求', text: '未知结果更正',
    })
    expect(outcome.state).toBe('created')
    if (outcome.state !== 'created') return
    expect(outcome.correction.receipt).toEqual({ state: 'pending-application', reason: 'unobserved' })
    expect(h.store.list().corrections[0]?.receipt).toEqual({ state: 'pending-application', reason: 'unobserved' })
  })

  it('refuses empty or oversized correction bodies before any send', async () => {
    const h = harness()
    expect(await h.store.submitCorrection({ matterRef: 'matter:1', workspaceRoot: '/w', originalText: '  ', text: 'x' }))
      .toEqual({ state: 'refused', code: 'correction-original-invalid' })
    expect(await h.store.submitCorrection({ matterRef: 'matter:1', workspaceRoot: '/w', originalText: 'x', text: '  ' }))
      .toEqual({ state: 'refused', code: 'correction-text-invalid' })
    expect(await h.store.submitCorrection({ matterRef: 'matter:1', workspaceRoot: '/w', originalText: 'x', text: 'x'.repeat(16_385) }))
      .toEqual({ state: 'refused', code: 'correction-text-invalid' })
    expect(h.sends).toEqual([])
  })
})

describe('durable file persistence across restarts (Batch D)', () => {
  it('persists action items, corrections, matter projects, plans, and matter groups across restarts when filePath is supplied', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sage-batch-d-persist-'))
    try {
      const aiFile = join(dir, 'matters', 'action-items.json')
      const mpFile = join(dir, 'matters', 'projects.json')
      const plFile = join(dir, 'matters', 'plans.json')

      const ai1 = createActionItems({
        filePath: aiFile,
        now: () => '2026-10-31T00:00:00Z',
        nextId: () => 'act-persist-1',
        send: async () => ({ state: 'accepted', requestId: 'r1' }),
        pendingStateOf: () => undefined,
      })
      expect(ai1.createItem({ matterRef: 'matter:1', title: '持久化行动项', note: '备注' }).state).toBe('ok')
      expect(ai1.start({ actionId: 'act-persist-1' }).state).toBe('ok')
      expect((await ai1.submitCorrection({ matterRef: 'matter:1', workspaceRoot: '/w', originalText: '旧口径', text: '新口径' })).state).toBe('created')

      const ai2 = createActionItems({
        filePath: aiFile,
        now: () => '2026-10-31T00:01:00Z',
        nextId: () => 'act-persist-2',
        send: async () => ({ state: 'accepted', requestId: 'r1' }),
        pendingStateOf: () => undefined,
      })
      expect(ai2.list().items).toHaveLength(1)
      expect(ai2.list().items[0]).toMatchObject({ actionId: 'act-persist-1', title: '持久化行动项', state: 'in-progress' })
      expect(ai2.list().corrections).toHaveLength(1)
      expect(ai2.list().corrections[0]).toMatchObject({ matterRef: 'matter:1', text: '新口径', receipt: { state: 'received', requestId: 'r1' } })

      const mgFile = join(dir, 'matters', 'groups.json')
      const mg1 = createMatterGroups({ filePath: mgFile, now: () => '2026-10-31T00:00:00Z', nextId: () => 'grp-persist-1', knownItem: () => true })
      expect(mg1.create({ name: '核心事项组', targets: ['m-1'] }).state).toBe('created')
      const mg2 = createMatterGroups({ filePath: mgFile, now: () => '2026-10-31T00:01:00Z', nextId: () => 'grp-persist-2', knownItem: () => true })
      expect(mg2.list().groups).toEqual([{ groupId: 'grp-persist-1', name: '核心事项组', memberIds: ['m-1'], createdAt: '2026-10-31T00:00:00Z', updatedAt: '2026-10-31T00:00:00Z' }])

      const maFile = join(dir, 'matters', 'admin.json')
      const ma1 = createMatterAdmin({ filePath: maFile, now: () => '2026-10-31T00:00:00Z', knownMatter: () => true })
      expect(ma1.archive({ matterRef: 'matter:1', ground: 'completed' }).state).toBe('ok')
      const ma2 = createMatterAdmin({ filePath: maFile, now: () => '2026-10-31T00:01:00Z', knownMatter: () => true })
      expect(ma2.isArchived('matter:1')).toBe(true)
      expect(ma2.list().entries).toEqual([{ matterRef: 'matter:1', archivedAt: '2026-10-31T00:00:00Z', ground: 'completed' }])

      const seFile = join(dir, 'sessions', 'edits.json')
      const se1 = createSessionEdits({
        filePath: seFile,
        now: () => '2026-10-31T00:00:00Z',
        nextId: () => '1',
        transcriptOf: () => [{ role: 'user', text: '原始消息', source: 'history', messageRef: 'msg-1' }],
        send: async () => ({ state: 'accepted' }),
        callBridge: async () => ({}),
        bindingsFile: join(dir, 'sessions', 'bindings.json'),
      })
      expect(se1.save({ matterRef: 'matter:1', messageRef: 'msg-1', text: '修改后版本一' }).state).toBe('saved')
      const se2 = createSessionEdits({
        filePath: seFile,
        now: () => '2026-10-31T00:01:00Z',
        nextId: () => '2',
        transcriptOf: () => [],
        send: async () => ({ state: 'accepted' }),
        callBridge: async () => ({}),
        bindingsFile: join(dir, 'sessions', 'bindings.json'),
      })
      expect(se2.status('matter:1').records).toHaveLength(1)
      expect(se2.status('matter:1').records[0]?.versions[0]?.text).toBe('修改后版本一')

      const artFile = join(dir, 'matters', 'artifacts.json')
      const art1 = createArtifacts({
        filePath: artFile,
        callBridge: async () => ({ ok: true, result: { version: 'v1', bytes: 42 } }),
        streamCall: async (_ep, _pl, onFrame) => {
          onFrame({ kind: 'change', change: { absolutePath: '/w/report.md', version: 'v1', absent: false } })
          onFrame({ kind: 'ready' })
          return { ok: true, result: {} }
        },
        now: () => '2026-10-31T00:00:00Z',
        nextId: () => 'a1',
      })
      expect((await art1.observe({ matterRef: 'matter:1', workspaceRoot: '/w' })).state).toBe('observed')
      const art2 = createArtifacts({
        filePath: artFile,
        callBridge: async () => ({ ok: true, result: {} }),
        streamCall: async () => ({ ok: true, result: {} }),
        now: () => '2026-10-31T00:01:00Z',
        nextId: () => 'a2',
      })
      expect(art2.cardsFor('matter:1')).toHaveLength(1)
      expect(art2.cardsFor('matter:1')[0]?.name).toBe('report.md')

      const confirmations = { store: createActionConfirmationStore({ now: () => '2026-10-31T00:00:00Z' }), facts: () => ({ environmentRef: null }) }
      const edFile = join(dir, 'matters', 'edit-drafts.json')
      const edBridge = async (ep: string) => ep === 'workspaceFiles/stat'
        ? { ok: true, result: { version: 'v1' } }
        : { ok: true, result: { text: 'hello', version: 'v1', eof: true } }
      const ed1 = createEditDrafts(edBridge, {
        filePath: edFile,
        now: () => '2026-10-31T00:00:00Z',
        nextId: () => 'ed-1',
        references: () => [{ referenceId: 'ref-1', matterRef: 'matter:1', workspaceRoot: '/w', path: 'src/a.ts', absolutePath: '/w/src/a.ts', version: 'v1', createdAt: '2026-10-31T00:00:00Z' }],
        confirmations,
      })
      expect((await ed1.create({ referenceId: 'ref-1', matterRef: 'matter:1' })).state).toBe('created')
      expect(ed1.update({ draftId: 'ed-1', proposedText: 'hello world' }).state).toBe('updated')
      const ed2 = createEditDrafts(edBridge, {
        filePath: edFile,
        now: () => '2026-10-31T00:01:00Z',
        nextId: () => 'ed-2',
        references: () => [],
        confirmations,
      })
      expect(ed2.list().drafts).toHaveLength(1)
      expect(ed2.list().drafts[0]?.proposedText).toBe('hello world')

      const iselFile = join(dir, 'sessions', 'input-selections.json')
      const isel1 = createInputSelections({
        filePath: iselFile,
        callBridge: async () => ({ ok: true, result: { complete: true, skills: [{ name: 's1', userInvocable: true, modelInvocable: true }] } }),
        now: () => '2026-10-31T00:00:00Z',
        plugins: () => ({ state: 'read', rows: [{ identity: 'p1', version: '1.0.0', digestShort: null }] }),
      })
      expect(isel1.select({ matterRef: 'matter:1', kind: 'plugin', ref: 'p1' }).state).toBe('selected')
      const isel2 = createInputSelections({
        filePath: iselFile,
        callBridge: async () => ({ ok: true, result: { complete: true, skills: [] } }),
        now: () => '2026-10-31T00:01:00Z',
        plugins: () => ({ state: 'read', rows: [{ identity: 'p1', version: '1.0.0', digestShort: null }] }),
      })
      expect(isel2.selectedOf('matter:1')).toEqual([{ kind: 'plugin', ref: 'p1' }])

      const fbFile = join(dir, 'feedback', 'feedback.json')
      const fb1 = createFeedback({
        filePath: fbFile,
        now: () => '2026-10-31T00:00:00Z',
        nextId: () => 'fb-persist-1',
      })
      expect((await fb1.submit({ text: '真机反馈落盘验证' })).state).toBe('accepted')
      const fb2 = createFeedback({
        filePath: fbFile,
        now: () => '2026-10-31T00:01:00Z',
        nextId: () => 'fb-persist-2',
      })
      expect(await fb2.verify({ requestId: 'fb-persist-1' })).toMatchObject({ state: 'accepted', requestId: 'fb-persist-1' })

      const frFile = join(dir, 'matters', 'file-references.json')
      const frBridge = async () => ({ ok: true, result: { absolutePath: '/w/readme.md', version: 'v1', bytes: 100 } })
      const fr1 = createFileReferences(frBridge, { filePath: frFile, now: () => '2026-10-31T00:00:00Z', nextId: () => 'fref-1' })
      expect((await fr1.create({ matterRef: 'matter:1', workspaceRoot: '/w', path: 'readme.md' })).state).toBe('created')
      const fr2 = createFileReferences(frBridge, { filePath: frFile, now: () => '2026-10-31T00:01:00Z', nextId: () => 'fref-2' })
      expect(fr2.list()).toHaveLength(1)
      expect(fr2.list()[0]?.referenceId).toBe('fref-1')

      const mp1 = createMatterProjects({ filePath: mpFile, now: () => '2026-10-31T00:00:00Z', nextId: () => 'proj-persist-1' })
      expect(mp1.create({ name: '持久化项目' }).state).toBe('ok')
      expect(mp1.assign({ matterRef: 'matter:1', projectRef: 'proj-persist-1' }).state).toBe('ok')

      const mp2 = createMatterProjects({ filePath: mpFile, now: () => '2026-10-31T00:01:00Z', nextId: () => 'proj-persist-2' })
      expect(mp2.list().projects).toEqual([{ projectRef: 'proj-persist-1', name: '持久化项目', createdAt: '2026-10-31T00:00:00Z', matterRefs: ['matter:1'] }])

      const pl1 = createPlans({
        filePath: plFile,
        now: () => '2026-10-31T00:00:00Z',
        nextId: () => 'plan-persist-1',
        premises: () => ({ state: 'read', environmentRef: null, environmentPresent: null, reason: null }),
        confirmations,
      })
      expect(pl1.create({ matterRef: 'matter:1', title: '持久化方案', steps: ['步骤一'] }).state).toBe('ok')
      expect(pl1.accept({ planId: 'plan-persist-1' }).state).toBe('ok')

      const pl2 = createPlans({
        filePath: plFile,
        now: () => '2026-10-31T00:01:00Z',
        nextId: () => 'plan-persist-2',
        premises: () => ({ state: 'read', environmentRef: null, environmentPresent: null, reason: null }),
        confirmations,
      })
      expect(pl2.list().plans).toHaveLength(1)
      expect(pl2.list().plans[0]).toMatchObject({ planId: 'plan-persist-1', title: '持久化方案', state: 'accepted' })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
