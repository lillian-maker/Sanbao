import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { createActionConfirmationStore } from '../src/appservice/action-confirmations.js'
import { createUnavailableFirstService } from '../src/appservice/composition.js'
import { handleSageServiceRequest } from '../src/appservice/route-skeleton.js'
import { mutateBillingStore } from '../src/main/commerce/billing-store.js'
import { executeGovernedEditDraftWriteback, undoGovernedEditDraftWriteback } from '../src/main/commerce/commerce-session-bridge.js'
import { createLocalCostEstimator } from '../src/main/commerce/cost-estimator.js'
import { createLocalSystemBasePorts, createArtifactVersionsRunner } from '../src/main/local-system-runners.js'
import { createArtifactVersions } from '../src/main/matter/artifact-versions.js'
import type { ArtifactRecord } from '../src/main/matter/artifacts.js'
import {
  createBridgeDistillInvoker,
  distillTurnMemoryCandidatesAsync,
  parseLlmDistillCandidates,
  readMemoryCandidates,
} from '../src/main/memory/memory-candidates.js'
import {
  computeRecallDecayMultiplier,
  recallMemory,
} from '../src/main/memory/memory-recall.js'
import { memoryItemsPath } from '../src/main/memory/memory-store.js'
import { editDraftBackupPath, readEditDraftBackup } from '../src/main/session/edit-draft-backups.js'
import { createEditDrafts } from '../src/main/session/edit-drafts.js'
import { createFileReferences } from '../src/main/workspace/workspace-files.js'
import { writeAtomicJson0600 } from '../src/persistence/atomic-json-store.js'
import type { SagePaths } from '../src/profile/paths.js'
import { withProjectionReadTestAdmission } from './support/projection-read-test-runner.js'

const roots: string[] = []
function tempRoot(prefix = 'sage-wave-c1-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  roots.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function testPaths(root: string): SagePaths {
  return {
    root,
    electronUserData: join(root, 'electron'),
    harnessHome: join(root, 'harness'),
    configDir: join(root, 'config'),
    dataDir: join(root, 'data'),
    cacheDir: join(root, 'cache'),
  } as SagePaths
}

describe('Wave C1 Backend Closure (BC-12, BC-16, BC-17)', () => {
  it('BC-12: computes deterministic local reference cost estimate only from non-zero price book and keeps writeback unavailable', () => {
    const root = tempRoot('sage-bc12-')
    const estimator = createLocalCostEstimator(root, { readContextPressure: () => 0.5 })
    const confirmations = createActionConfirmationStore({
      now: () => '2026-12-07T00:00:00.000Z',
      nextId: () => 'cf-c1-1',
      estimateCost: estimator,
    })

    // Default price book has 0 prices -> must remain honest unavailable
    const zeroCard = confirmations.prepare(
      {
        matterId: 'matter:1',
        revisionId: 'rev:1',
        actionType: 'execute-plan-step',
        actionScope: 'revision',
        origin: { kind: 'ui' },
        payload: {},
      },
      { environmentRef: 'ws:1' },
    )
    expect(zeroCard.costEstimate).toEqual({ state: 'unavailable', note: 'estimate-unavailable' })

    // Price book configured -> emits explicit local-reference range with zero banned words
    const updated = mutateBillingStore(root, {
      kind: 'price-book-update',
      units: [
        { unit: 'flow-run', unitPrice: 2.0 },
        { unit: 'playbook-run', unitPrice: 5.0 },
      ],
    })
    expect(updated.state).toBe('saved')

    const pricedCard = confirmations.prepare(
      {
        matterId: 'matter:1',
        revisionId: 'rev:1',
        actionType: 'execute-plan-step',
        actionScope: 'matter',
        origin: { kind: 'ui' },
        payload: {},
      },
      { environmentRef: 'ws:1' },
    )
    expect(pricedCard.costEstimate).toEqual({
      state: 'estimated',
      estimated: true,
      basis: 'local-reference',
      currency: 'CNY',
      minAmount: 3.0,
      maxAmount: 4.5,
      unit: 'flow-run',
      label: 'CNY 3.00–4.50（本机参考估算 · 专家流程运行）',
      note: 'local-reference-estimate',
    })
    for (const banned of ['approver', 'approval', 'queue', 'delegate']) {
      expect(JSON.stringify(pricedCard)).not.toContain(banned)
    }

    // writeback-source-file is unmetered filesystem mutation -> stays honest unavailable
    const writebackCard = confirmations.prepare(
      {
        matterId: 'matter:1',
        revisionId: 'rev:1',
        actionType: 'writeback-source-file',
        actionScope: 'revision',
        origin: { kind: 'ui' },
        payload: {},
      },
      { environmentRef: 'ws:1' },
    )
    expect(writebackCard.costEstimate).toEqual({ state: 'unavailable', note: 'estimate-unavailable' })
  })

  it('BC-16: supports paginated workspace file preview over 400 lines and atomic backup + one-click writeback undo', async () => {
    const root = tempRoot('sage-bc16-')
    const ws = join(root, 'workspace')
    mkdirSync(ws, { recursive: true })
    const filePath = join(ws, 'large.ts')
    const allLines = Array.from({ length: 450 }, (_, idx) => `const line${String(idx + 1)} = ${String(idx + 1)}`)
    writeFileSync(filePath, `${allLines.join('\n')}\n`, 'utf8')
    const targetFile = join(ws, 'note.md')
    writeFileSync(targetFile, '原始第一行\n原始第二行\n', 'utf8')

    let tick = 0
    const callBridge = async (endpoint: string, payload: readonly unknown[] = []) => {
      const req = (payload[0] ?? {}) as Record<string, unknown>
      const abs = join(String(req.workspaceRoot), String(req.path))
      if (endpoint === 'workspaceFiles/stat') {
        const st = statSync(abs)
        return { ok: true, result: { absolutePath: abs, version: `${Math.round(st.mtimeMs)}:${st.size}`, bytes: st.size } }
      }
      if (endpoint === 'workspaceFiles/read') {
        const st = statSync(abs)
        const contentLines = readFileSync(abs, 'utf8').split('\n')
        const range = (req.range ?? { offset: 1, limit: 200 }) as { offset: number; limit: number }
        const slice = contentLines.slice(range.offset - 1, range.offset - 1 + range.limit)
        const eof = range.offset - 1 + range.limit >= contentLines.length
        return {
          ok: true,
          result: {
            absolutePath: abs,
            version: `${Math.round(st.mtimeMs)}:${st.size}`,
            offset: range.offset,
            text: slice.join('\n'),
            lines: slice.length,
            eof,
          },
        }
      }
      return { ok: false, code: 'bridge-answer-unrecognised' }
    }

    const refs = createFileReferences(callBridge, {
      now: () => '2026-12-07T00:00:00.000Z',
      nextId: () => `ref-${tick += 1}`,
    })
    const createdRef = await refs.create({ matterRef: 'matter:1', workspaceRoot: ws, path: 'large.ts' })
    expect(createdRef.state).toBe('created')
    const noteRef = await refs.create({ matterRef: 'matter:1', workspaceRoot: ws, path: 'note.md' })
    expect(noteRef.state).toBe('created')

    const confirmations = createActionConfirmationStore({
      now: () => '2026-12-07T00:00:00.000Z',
      nextId: () => `cf-${tick += 1}`,
    })
    const paths = testPaths(root)
    const drafts = createEditDrafts(callBridge, {
      filePath: join(root, 'matters', 'edit-drafts.json'),
      now: () => '2026-12-07T00:00:00.000Z',
      nextId: () => `draft-${tick += 1}`,
      references: refs.list,
      confirmations: { store: confirmations, facts: () => ({ environmentRef: null }) },
      executeWriteback: (req, meta) => executeGovernedEditDraftWriteback(paths, req, meta),
      undoWriteback: (req) => undoGovernedEditDraftWriteback(paths, req),
    })

    const providers = withProjectionReadTestAdmission({
      ...createUnavailableFirstService(null, {
        useFileReference: refs.use,
        editDrafts: drafts.list,
        editDraftPrepareCreate: drafts.prepareCreate,
        editDraftUpdate: drafts.update,
        editDraftPrepareWriteback: drafts.prepareWriteback,
        editDraftWriteback: drafts.writeback,
      }),
    } as never)

    const post = (path: string, body: unknown) => handleSageServiceRequest(
      new Request(`dsh-app://app${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
      { callerBinding: { correlation: 'c-bc16' }, providers } as never,
    )

    // 1. Paginated read over 450 lines + invalid pagination refusal
    const page1 = await (await post('/.sage/workspace/files/use', {
      referenceId: createdRef.reference!.referenceId,
      offset: 1,
      limit: 200,
    })).json() as { state: string; offset: number; lines: number; eof: boolean; text: string }
    expect(page1).toMatchObject({ state: 'live', offset: 1, lines: 200, eof: false })
    expect(page1.text).toContain('const line1 = 1')

    const page3 = await (await post('/.sage/workspace/files/use', {
      referenceId: createdRef.reference!.referenceId,
      offset: 401,
      limit: 200,
    })).json() as { state: string; offset: number; lines: number; eof: boolean; text: string }
    expect(page3).toMatchObject({ state: 'live', offset: 401, eof: true })
    expect(page3.text).toContain('const line450 = 450')

    expect((await post('/.sage/workspace/files/use', { referenceId: createdRef.reference!.referenceId, offset: 0 })).status).toBe(400)
    expect((await post('/.sage/workspace/files/use', { referenceId: createdRef.reference!.referenceId, extra: true })).status).toBe(400)

    // 2. Writeback creates backup snapshot in $SAGE_ROOT/edit-drafts/backups/<draftId>.json and undo restores exact original bytes
    const draftCreated = await (await post('/.sage/edit-drafts/create', { referenceId: noteRef.reference!.referenceId })).json() as {
      state: string
      draft: { draftId: string }
    }
    const draftId = draftCreated.draft.draftId
    await post('/.sage/edit-drafts/update', { draftId, proposedText: '修改后的安全内容\n' })
    const prep = await (await post('/.sage/edit-drafts/prepare-writeback', { draftId })).json() as {
      card: { confirmationId: string }
    }
    const written = await (await post('/.sage/edit-drafts/writeback', {
      draftId,
      confirmationId: prep.card.confirmationId,
    })).json() as { state: string; receiptRef: string }
    expect(written.state).toBe('written')
    expect(readFileSync(targetFile, 'utf8')).toBe('修改后的安全内容\n')

    const backupFile = editDraftBackupPath(root, draftId)
    expect(backupFile).not.toBeNull()
    const backup = readEditDraftBackup(root, draftId)
    expect(backup?.originalText).toBe('原始第一行\n原始第二行\n')
    expect(backup?.restoredAt).toBeNull()

    const undone = await (await post('/.sage/edit-drafts/writeback', { draftId, action: 'undo' })).json() as {
      state: string
      draftId: string
      receiptRef: string
    }
    expect(undone.state).toBe('undone')
    expect(undone.receiptRef.startsWith('undo-')).toBe(true)
    expect(readFileSync(targetFile, 'utf8')).toBe('原始第一行\n原始第二行\n')

    // Double-undo is refused deterministically
    const doubleUndo = await (await post('/.sage/edit-drafts/writeback', { draftId, action: 'undo' })).json() as {
      state: string
      code: string
    }
    expect(doubleUndo).toMatchObject({ state: 'refused', code: 'writeback-undo-not-written' })
  })

  it('BC-17: distills via async LLM + 4-check filter + regex fallback, decays stale recall, and exports artifacts', async () => {
    const root = tempRoot('sage-bc17-')

    // 1. Parse LLM candidates + enforce 4 security gates (blocks secrets/PII & supports bridge invoker cleanup)
    const parsed = parseLlmDistillCandidates('```json\n[{"category":"lessons","content":"德站包装清单以后统一附带欧盟WEEE注册号"}]\n```')
    expect(parsed).toEqual([{ category: 'lessons', content: '德站包装清单以后统一附带欧盟WEEE注册号' }])

    const llmRes = await distillTurnMemoryCandidatesAsync(
      root,
      { matterRef: 'matter:de', goalText: '检查包装规范', assistantReply: '收到', now: '2026-12-07T00:00:00.000Z' },
      {
        invokeModel: async () => JSON.stringify([
          { category: 'lessons', content: '德站包装清单以后统一附带欧盟WEEE注册号' },
          { category: 'lessons', content: '密码是 secret-password-12345 务必保密' },
        ]),
      },
    )
    expect(llmRes.state).toBe('staged')
    if (llmRes.state === 'staged') {
      expect(llmRes.mode).toBe('llm')
      expect(llmRes.added).toHaveLength(1)
      expect(llmRes.added[0]?.content).toContain('WEEE注册号')
    }
    const storedCandidates = readMemoryCandidates(root)
    expect(storedCandidates.state === 'read' && storedCandidates.candidates.length).toBe(1)

    // Failing LLM falls back to regex distillation cleanly
    const fallbackRes = await distillTurnMemoryCandidatesAsync(
      root,
      {
        matterRef: 'matter:uk',
        goalText: '核对英站定价公式',
        assistantReply: '- 切记英站FBA定价以后都必须单列20%VAT税额',
        now: '2026-12-07T01:00:00.000Z',
      },
      { invokeModel: async () => { throw new Error('offline') } },
    )
    expect(fallbackRes.state).toBe('staged')
    if (fallbackRes.state === 'staged') {
      expect(fallbackRes.mode).toBe('regex-fallback')
      expect(fallbackRes.added.some((c) => c.content.includes('20%VAT'))).toBe(true)
    }

    // Bridge distill invoker always calls session/cancel when timeout occurs
    const bridgeCalls: string[] = []
    const invoker = createBridgeDistillInvoker({
      callBridge: async (endpoint) => {
        bridgeCalls.push(endpoint)
        if (endpoint === 'session/create') return { ok: true, result: { sessionId: 'distill-sess-1' } }
        if (endpoint === 'session/prompt') return { ok: true, result: { accepted: true } }
        if (endpoint === 'session/pages') return { ok: true, result: { events: [] } }
        return { ok: true }
      },
      scratchDir: join(root, 'scratch-distill'),
      pollMs: 5,
    })
    const timedOut = await invoker({ model: 'sage-standard', prompt: 'test', timeoutMs: 15 })
    expect(timedOut).toBeNull()
    expect(bridgeCalls).toContain('session/cancel')

    // 2. Time decay ranks fresh memory entry above 120-day stale entry
    const nowMs = Date.parse('2026-12-07T00:00:00.000Z')
    expect(computeRecallDecayMultiplier({ kind: 'memory', updatedAt: '2026-12-07T00:00:00.000Z', nowMs }))
      .toBeGreaterThan(computeRecallDecayMultiplier({ kind: 'memory', updatedAt: '2026-08-01T00:00:00.000Z', nowMs }))

    writeAtomicJson0600(memoryItemsPath(root), {
      schemaVersion: 'sage.memory.items.v1',
      entries: [
        {
          memoryId: 'MEM-OLD00001',
          category: 'lessons',
          content: '德站关税复核流程说明 old record',
          source: { kind: 'manual', refId: '', label: '旧记录' },
          status: 'active',
          createdAt: '2026-06-01T00:00:00.000Z',
          updatedAt: '2026-06-01T00:00:00.000Z',
        },
        {
          memoryId: 'MEM-NEW00001',
          category: 'lessons',
          content: '德站关税复核流程说明 new record',
          source: { kind: 'manual', refId: '', label: '新记录' },
          status: 'active',
          createdAt: '2026-12-06T00:00:00.000Z',
          updatedAt: '2026-12-06T00:00:00.000Z',
        },
      ],
    })
    const recalled = recallMemory(root, '德站关税', 5, { nowMs })
    expect(recalled.state).toBe('ok')
    if (recalled.state === 'ok') {
      expect(recalled.hits[0]?.ref).toBe('MEM-NEW00001')
    }

    // 3. Cross-matter artifact list (?scope=all) and export (?artifactId=...&download=1) with symlink guard
    const csvFile = join(root, 'quote.csv')
    writeFileSync(csvFile, 'sku,price\nA1,19.9\n', 'utf8')
    const linkTarget = join(root, 'secret.txt')
    writeFileSync(linkTarget, 'hidden', 'utf8')
    const symFile = join(root, 'sym.txt')
    symlinkSync(linkTarget, symFile)

    const records: ArtifactRecord[] = [
      {
        artifactId: 'art-csv',
        matterRef: 'matter:a',
        workspaceRoot: root,
        path: csvFile,
        name: 'quote.csv',
        kind: 'csv',
        version: 'v1',
        bytes: 18,
        state: 'ready',
        observedAt: '2026-12-07T00:00:00.000Z',
      },
      {
        artifactId: 'art-sym',
        matterRef: 'matter:b',
        workspaceRoot: root,
        path: symFile,
        name: 'sym.txt',
        kind: 'text',
        version: 'v1',
        bytes: 6,
        state: 'ready',
        observedAt: '2026-12-07T00:00:00.000Z',
      },
    ]
    const ports = createArtifactVersions(
      (id) => records.find((r) => r.artifactId === id),
      () => records.map((r) => ({
        artifactId: r.artifactId,
        matterRef: r.matterRef,
        name: r.name,
        kind: r.kind,
        bytes: r.bytes,
        version: r.version,
        state: r.state,
        source: 'changes-observed' as const,
        observedAt: r.observedAt,
      })),
    )
    const runner = createArtifactVersionsRunner({
      callerBinding: { correlation: 'c-bc17' },
      framePolicySnapshot: () => ({ ready: true, contaminated: false, generation: 1 }) as never,
      ...ports,
    })
    const providers = { ...createUnavailableFirstService(null, {}), artifactVersions: runner }

    const allRes = await handleSageServiceRequest(
      new Request('dsh-app://app/.sage/artifacts/versions?scope=all', { method: 'GET' }),
      { callerBinding: { correlation: 'c-bc17' }, providers } as never,
    )
    expect(allRes.status).toBe(200)
    const allJson = await allRes.json() as { state: string; cards: Array<{ artifactId: string; matterRef: string }> }
    expect(allJson.state).toBe('read')
    expect(allJson.cards.map((c) => `${c.matterRef}:${c.artifactId}`)).toEqual(['matter:a:art-csv', 'matter:b:art-sym'])

    const exportRes = await handleSageServiceRequest(
      new Request('dsh-app://app/.sage/artifacts/versions?artifactId=art-csv&download=1', { method: 'GET' }),
      { callerBinding: { correlation: 'c-bc17' }, providers } as never,
    )
    expect(await exportRes.json()).toEqual({
      state: 'read',
      artifactId: 'art-csv',
      name: 'quote.csv',
      mimeType: 'text/csv;charset=utf-8',
      encoding: 'utf8',
      content: 'sku,price\nA1,19.9\n',
      bytes: 18,
    })

    const symRes = await handleSageServiceRequest(
      new Request('dsh-app://app/.sage/artifacts/versions?artifactId=art-sym&download=1', { method: 'GET' }),
      { callerBinding: { correlation: 'c-bc17' }, providers } as never,
    )
    expect(await symRes.json()).toEqual({ state: 'unavailable', reason: 'artifact-symlink-refused' })
  })
})
