/** @vitest-environment jsdom */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DeliverablesAssetLibrarySection } from '../../src/product/app/desktop/session/deliverables-asset-library.js'
import { SessionPlanCard } from '../../src/product/app/desktop/session/session-plan-card.js'
import { SessionReplyActions } from '../../src/product/app/desktop/session/session-reply-actions.js'
import { WorkspaceFilesTab } from '../../src/product/app/desktop/workspace/workspace-files-tab.js'

const cleanups: Array<() => void> = []

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
})

afterEach(() => {
  cleanups.splice(0).reverse().forEach((dispose) => dispose())
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function flushMicrotasks(): Promise<void> {
  await act(async () => { await Promise.resolve() })
  await act(async () => { await Promise.resolve() })
  await act(async () => { await Promise.resolve() })
}

describe('Wave C1 UI Closure (BC-12, BC-16, BC-17)', () => {
  it('BC-12: SessionPlanCard renders local reference cost estimate and drives interactive estimate lifecycle', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) as { action?: string } : {}
      if (url === '/.sage/plans' && body.action === 'prepare-step') {
        return Response.json({
          state: 'prepared',
          planId: 'plan-1',
          stepNo: 1,
          card: {
            confirmationId: 'cf-ui-1',
            preparedAt: '2026-12-07T00:00:00.000Z',
            target: { matterRef: 'matter:1', revisionRef: 'rev:1' },
            action: { type: 'execute-plan-step', scope: 'revision' },
            resources: [{ kind: 'execution-environment', ref: 'ws:1', state: 'selected' }],
            prerequisites: [{ name: 'execution-environment', state: 'met', note: 'environment-chosen' }],
            costEstimate: {
              state: 'estimated',
              estimated: true,
              basis: 'local-reference',
              currency: 'CNY',
              minAmount: 2,
              maxAmount: 2.5,
              unit: 'flow-run',
              label: 'CNY 2.00–2.50（本机参考估算 · 单次会话流）',
              note: 'local-reference-estimate',
            },
            effect: 'not-yet-happened',
          },
        })
      }
      if (url === '/.sage/plans' && body.action === 'execute-step') {
        return Response.json({ state: 'settled', plans: { state: 'read', plans: [], environment: { state: 'selected', ref: 'ws:1' }, lastStepRun: null }, receiptRef: 'step-ok-1' })
      }
      return Response.json({ state: 'unavailable' }, { status: 404 })
    }))

    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    act(() => {
      root.render(createElement(SessionPlanCard, {
        plans: {
          state: 'read',
          plans: [{
            planId: 'plan-1',
            matterRef: 'matter:1',
            title: '欧站VAT核查',
            state: 'accepted',
            createdAt: '2026-12-07T00:00:00.000Z',
            acceptedAt: '2026-12-07T00:01:00.000Z',
            steps: [{ stepNo: 1, title: '核验税号', readiness: 'ready', readinessNote: '工作区已就绪' }],
          }],
          environment: { state: 'selected', ref: 'ws:1' },
          lastStepRun: null,
        },
      }))
    })
    cleanups.push(() => { act(() => root.unmount()); container.remove() })

    act(() => {
      container.querySelector<HTMLButtonElement>('button[aria-label="准备确认卡 欧站VAT核查 第 1 步"]')!.click()
    })
    await flushMicrotasks()

    expect(container.querySelector('.sage-estimate-panel')?.textContent).toContain('CNY 2.00–2.50（本机参考估算')
    expect(container.querySelector('[data-estimate-card="true"]')?.getAttribute('data-estimate-state')).toBe('estimated')

    act(() => {
      const rejectBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('退回重估'))
      rejectBtn?.click()
    })
    await flushMicrotasks()
    expect(container.querySelector('[data-estimate-card="true"]')?.getAttribute('data-estimate-state')).toBe('rejected-pending-estimate')
  })

  it('BC-16: WorkspaceFilesTab paginates read-only preview and EditDraftsSection executes one-click writeback undo', async () => {
    const fetchCalls: Array<{ url: string; body: unknown }> = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) as { offset?: number } : undefined
      fetchCalls.push({ url, body })
      if (url === '/.sage/workspace/files/reference') {
        return Response.json({
          state: 'created',
          code: null,
          reference: {
            referenceId: 'ref-p1',
            matterRef: 'matter:1',
            workspaceRoot: '/ws',
            path: 'big.txt',
            version: 'v1',
            bytes: 4000,
            createdAt: '2026-12-07T00:00:00.000Z',
            lastUse: 'unused',
          },
        })
      }
      if (url === '/.sage/workspace/files/use') {
        const offset = body?.offset ?? 1
        return Response.json({
          state: 'live',
          code: null,
          reference: {
            referenceId: 'ref-p1',
            matterRef: 'matter:1',
            workspaceRoot: '/ws',
            path: 'big.txt',
            version: 'v1',
            bytes: 4000,
            createdAt: '2026-12-07T00:00:00.000Z',
            lastUse: 'live',
          },
          text: offset === 1 ? 'first-page-line' : 'second-page-line',
          offset,
          limit: 200,
          lines: 200,
          eof: offset >= 201,
        })
      }
      if (url === '/.sage/edit-drafts/writeback') {
        return Response.json({ state: 'undone', draftId: 'draft-wb-1', receiptRef: 'undo-123' })
      }
      return Response.json({ state: 'unavailable' }, { status: 404 })
    }))

    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    const onChanged = vi.fn()
    act(() => {
      root.render(createElement(WorkspaceFilesTab, {
        workspaceRoot: '/ws',
        listFiles: async () => ({
          state: 'read',
          entries: [{ name: 'big.txt', path: 'big.txt' }],
          truncated: false,
        }),
        editDrafts: {
          state: 'read',
          drafts: [{
            draftId: 'draft-wb-1',
            matterRef: 'matter:1',
            path: 'note.md',
            name: 'note.md',
            proposedText: 'new text',
            basedVersion: 'v1',
            generatedBy: 'file-observation',
            createdAt: '2026-12-07T00:00:00.000Z',
            updatedAt: '2026-12-07T00:00:00.000Z',
            sourceCharacters: 8,
            proposedCharacters: 8,
            sourceState: 'unchanged',
            writeback: { state: 'written', receiptRef: 'wb-1' },
          }],
        },
        onDraftsChanged: onChanged,
      }))
    })
    cleanups.push(() => { act(() => root.unmount()); container.remove() })
    await flushMicrotasks()

    act(() => {
      container.querySelector<HTMLButtonElement>('button[aria-label="只读预览 big.txt"]')!.click()
    })
    await flushMicrotasks()
    expect(container.querySelector('.ws-file-preview')?.textContent).toContain('first-page-line')

    act(() => {
      container.querySelector<HTMLButtonElement>('button[aria-label="文件预览下一页"]')!.click()
    })
    await flushMicrotasks()
    expect(container.querySelector('.ws-file-preview')?.textContent).toContain('second-page-line')
    expect(fetchCalls.some((c) => c.url === '/.sage/workspace/files/use' && (c.body as { offset?: number }).offset === 201)).toBe(true)

    act(() => {
      container.querySelector<HTMLButtonElement>('button[aria-label="撤销写回 note.md"]')!.click()
    })
    await flushMicrotasks()
    expect(fetchCalls.some((c) => c.url === '/.sage/edit-drafts/writeback' && JSON.stringify(c.body).includes('"action":"undo"'))).toBe(true)
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('BC-17: SessionReplyActions supports regenerate + direct KB/memory save, and DeliverablesAssetLibrary supports cross-matter toggle + export', async () => {
    const fetchCalls: Array<{ url: string; body?: unknown }> = []
    const createObjectUrlSpy = vi.fn(() => 'blob:mock-url')
    const revokeObjectUrlSpy = vi.fn()
    vi.stubGlobal('URL', { createObjectURL: createObjectUrlSpy, revokeObjectURL: revokeObjectUrlSpy })
    const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) as unknown : undefined
      fetchCalls.push({ url, body })
      if (url === '/.sage/state') {
        return Response.json({ knowledgeBases: { state: 'read', bases: [{ baseId: 'KB-AUTO-1' }] } })
      }
      if (url === '/.sage/knowledge/bases') {
        return Response.json({ state: 'saved', baseId: 'KB-AUTO-1', savedAt: '2026-12-07T00:00:00.000Z' })
      }
      if (url === '/.sage/memory') {
        return Response.json({ state: 'saved', entity: 'memory', id: 'MEM-NEW-1', savedAt: '2026-12-07T00:00:00.000Z' })
      }
      if (url === '/.sage/artifacts/versions?scope=all') {
        return Response.json({
          state: 'read',
          cards: [{
            artifactId: 'art-other',
            matterRef: 'matter:other',
            name: 'report-other.md',
            kind: 'markdown',
            bytes: 120,
            version: 'v1',
            state: 'ready',
            source: 'changes-observed',
            observedAt: '2026-12-07T00:00:00.000Z',
          }],
        })
      }
      if (url === '/.sage/artifacts/versions?artifactId=art-other&download=1') {
        return Response.json({
          state: 'read',
          artifactId: 'art-other',
          name: 'report-other.md',
          mimeType: 'text/markdown;charset=utf-8',
          encoding: 'utf8',
          content: '# 跨任务报告',
          bytes: 14,
        })
      }
      return Response.json({ state: 'unavailable' }, { status: 404 })
    }))

    const onRegenerate = vi.fn()
    const onNote = vi.fn()
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    act(() => {
      root.render(createElement('div', {},
        createElement(SessionReplyActions, {
          text: '# 欧站合规总结\n所有新品均须提供CE与WEEE编码。',
          matterRef: 'matter:eu',
          forkTurn: 1,
          flagControls: false,
          assistantTurn: 1,
          assistantFlagged: false,
          onToggleAssistantFlag: () => {},
          onRegenerate,
          menuOpen: true,
          onMenuOpenChange: () => {},
          note: '',
          onNote,
          feedbackRequestId: null,
          onFeedbackRequestId: () => {},
        }),
        createElement(DeliverablesAssetLibrarySection, {
          artifacts: {
            state: 'read',
            cards: [{
              artifactId: 'art-cur',
              name: 'current.csv',
              kind: 'csv',
              bytes: 32,
              version: 'v1',
              state: 'ready',
              source: 'changes-observed',
              observedAt: '2026-12-07T00:00:00.000Z',
            }],
            preview: { state: 'closed' },
          },
          matterTitle: '当前事项',
        }),
      ))
    })
    cleanups.push(() => { act(() => root.unmount()); container.remove() })

    act(() => {
      container.querySelector<HTMLButtonElement>('button[aria-label="重新生成回复"]')!.click()
      container.querySelector<HTMLButtonElement>('button[aria-label="写入知识库条目"]')!.click()
      container.querySelector<HTMLButtonElement>('button[aria-label="固定到个人记忆"]')!.click()
    })
    await flushMicrotasks()

    expect(onRegenerate).toHaveBeenCalledTimes(1)
    expect(fetchCalls.some((c) => c.url === '/.sage/knowledge/bases' && JSON.stringify(c.body).includes('"kind":"note-append"'))).toBe(true)
    expect(fetchCalls.some((c) => c.url === '/.sage/memory' && JSON.stringify(c.body).includes('"action":"item-create"'))).toBe(true)
    expect(onNote).toHaveBeenCalledWith('已写入知识库条目。')
    expect(onNote).toHaveBeenCalledWith('已固定到个人记忆。')

    act(() => {
      container.querySelector<HTMLButtonElement>('button[aria-label="切换跨任务成果"]')!.click()
    })
    await flushMicrotasks()
    expect(container.textContent).toContain('report-other.md')
    expect(container.textContent).toContain('所属任务：matter:other')

    act(() => {
      container.querySelector<HTMLButtonElement>('button[aria-label="导出成果 report-other.md"]')!.click()
    })
    await flushMicrotasks()
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1)
    expect(anchorClickSpy).toHaveBeenCalledTimes(1)
    expect(revokeObjectUrlSpy).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('已导出「report-other.md」（14 B）')
  })
})
