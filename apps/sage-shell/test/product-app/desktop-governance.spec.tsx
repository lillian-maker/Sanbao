/** @vitest-environment jsdom */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DesktopPage } from '../../src/product/app/desktop/page.js'
import { classifyDesktopState, type DesktopBootstrapRead, type DesktopRead } from '../../src/product/app/desktop/client.js'
import type { DevicePreferencesController } from '../../src/product/app/desktop/device-preferences.js'
import { desktopSessionPayload } from '../support/desktop-session-fixture.js'

const cleanups: Array<() => void> = []
const unavailableBootstrap = async (): Promise<DesktopBootstrapRead> => ({ kind: 'unavailable', code: null })
const unavailablePreferences = { kind: 'unavailable' as const, code: null }
const inertPreferencesController: DevicePreferencesController = {
  snapshot: () => ({ read: unavailablePreferences, saving: false, lastSave: 'idle' }),
  subscribe: () => () => undefined,
  refresh: async () => unavailablePreferences,
  save: async () => ({ outcome: 'refused', read: unavailablePreferences }),
}

async function mount(readState: () => Promise<DesktopRead>) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(createElement(DesktopPage, { readState, readBootstrap: unavailableBootstrap, preferencesController: inertPreferencesController }))
  })
  cleanups.push(() => { act(() => root.unmount()); container.remove() })
  return container
}
const control = (container: HTMLElement, label: string) => {
  const button = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  expect(button, `control ${label}`).not.toBeNull()
  return button!
}
const click = async (node: HTMLElement) => { await act(async () => { node.click() }) }

const GOVERNANCE_PAYLOAD = {
  matterList: {
    state: 'read',
    code: null,
    items: [{
      itemId: 'item:one',
      matterRef: 'matter:one',
      title: '走查事项',
      partition: 'action',
      triggers: [],
      acceptanceCandidateCount: 0,
      lifecycle: 'active',
      updatedAt: '2026-10-31T00:00:00Z',
    }],
    counts: { action: 1, inProgress: 0, acceptance: 0 },
  },
  actionItems: {
    state: 'read',
    items: [{
      actionId: 'act-1',
      matterRef: 'matter:one',
      title: '初始行动项',
      note: '待执行',
      state: 'open',
      revision: 1,
      createdAt: '2026-10-31T00:00:00Z',
      updatedAt: '2026-10-31T00:00:00Z',
      records: [],
    }],
    corrections: [{
      correctionId: 'corr-1',
      matterRef: 'matter:one',
      original: { text: '原要求', at: '2026-10-31T00:00:00Z' },
      text: '修订为按月度汇总',
      submittedAt: '2026-10-31T00:00:02Z',
      receipt: { state: 'effective' },
    }],
  },
  projects: {
    state: 'read',
    projects: [{
      projectRef: 'proj-1',
      name: '核心突破专项',
      createdAt: '2026-10-31T00:00:00Z',
      matterRefs: ['matter:one'],
    }],
    trail: [],
  },
}

const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (url.endsWith('/.sage/action-items') && typeof init?.body === 'string') {
    const parsed = JSON.parse(init.body) as Record<string, unknown>
    return Response.json({
      state: 'ok',
      item: {
        actionId: String(parsed.actionId ?? 'act-2'),
        matterRef: 'matter:one',
        title: String(parsed.title ?? '初始行动项'),
        note: String(parsed.note ?? ''),
        state: parsed.action === 'start' ? 'in-progress' : parsed.action === 'complete' ? 'done' : 'open',
        revision: 2,
        createdAt: '2026-10-31T00:00:00Z',
        updatedAt: '2026-10-31T00:00:01Z',
        records: [],
      },
    })
  }
  if (url.endsWith('/.sage/projects') && typeof init?.body === 'string') {
    const parsed = JSON.parse(init.body) as Record<string, unknown>
    return Response.json({
      state: 'ok',
      projects: {
        state: 'read',
        projects: [{
          projectRef: 'proj-1',
          name: String(parsed.name ?? '核心突破专项'),
          createdAt: '2026-10-31T00:00:00Z',
          matterRefs: parsed.action === 'unassign' ? [] : ['matter:one'],
        }],
        trail: [],
      },
    })
  }
  return Response.json({ state: 'accepted', sessionId: 'session:one', requestId: 'request:one', mode: 'queue' })
})

beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.stubGlobal('fetch', fetcher) })
afterEach(() => { cleanups.splice(0).reverse().forEach(dispose => dispose()); vi.unstubAllGlobals() })

describe('DesktopPage matter governance: action items and projects (Ticket 028)', () => {
  it('creates, updates, starts, and completes action items and manages project assignment', async () => {
    const read = classifyDesktopState({ ...desktopSessionPayload(), ...GOVERNANCE_PAYLOAD })
    const container = await mount(async () => read)
    await click(control(container, '工作区'))

    expect(container.textContent).toContain('事项行动项（1）')
    expect(container.textContent).toContain('初始行动项')

    await click(control(container, '开始行动项 act-1'))
    expect(container.textContent).toContain('行动项「初始行动项」状态已更新为 进行中')

    await click(control(container, '完成行动项 act-1'))
    expect(container.textContent).toContain('行动项「初始行动项」状态已更新为 已完成')

    const titleInput = container.querySelector<HTMLInputElement>('input[aria-label="新行动项标题"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(titleInput, '新增回归行动项')
      titleInput.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await click(control(container, '创建行动项'))
    expect(container.textContent).toContain('已创建行动项「新增回归行动项」（本次运行内有效）。')

    expect(container.textContent).toContain('当前事项已归入项目：核心突破专项（proj-1）')
    await click(control(container, '从项目移出当前事项'))
    expect(container.textContent).toContain('已将当前事项从项目移出（本次运行内有效）。')

    const projInput = container.querySelector<HTMLInputElement>('input[aria-label="新项目名称"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(projInput, '新立项分组')
      projInput.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await click(control(container, '创建事项项目'))
    expect(container.textContent).toContain('已创建项目「新立项分组」（本次运行内有效）。')
    expect(container.textContent).toContain('需求更正回执（1）')
    expect(container.textContent).toContain('修订为按月度汇总')
    expect(container.textContent).toContain('已生效')
  })
})

  it('transitions collaboration project, issue, and discussion statuses via /.sage/collaboration', async () => {
    fetcher.mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (url.endsWith('/.sage/collaboration')) return Response.json({ state: 'saved' })
      return Response.json({ state: 'accepted', sessionId: 'session:one', requestId: 'request:one', mode: 'queue' })
    })
    const read = classifyDesktopState({
      ...desktopSessionPayload(),
      readout: {
        collaboration: {
          state: 'read',
          projects: [{ projectId: 'cproj-1', title: '协作主项目', summary: '摘要', status: 'backlog', createdAt: '2026-10-31T00:00:00Z', updatedAt: '2026-10-31T00:00:00Z' }],
          issues: [{ issueId: 'ciss-1', projectId: 'cproj-1', title: '协作议题', summary: '议题摘要', status: 'active', createdAt: '2026-10-31T00:00:00Z', updatedAt: '2026-10-31T00:00:00Z' }],
          discussions: [{ discussionId: 'cdisc-1', title: '架构讨论', summary: '讨论摘要', status: 'open', participantCount: 2, messageCount: 3, createdAt: '2026-10-31T00:00:00Z', updatedAt: '2026-10-31T00:00:00Z' }],
          workItems: [],
        },
      },
    })
    const container = await mount(async () => read)
    // ADR-0442 Q3-15: the header link opens 全部任务 now; the collaboration page is one hop
    // further, behind that page's own link.
    await click(control(container, '全部任务'))
    await click(control(container, '查看项目与 Issue'))

    const projRow = [...container.querySelectorAll<HTMLButtonElement>('.collaboration-row-main')].find((b) => b.textContent?.includes('协作主项目'))!
    await click(projRow)
    await click(control(container, '项目状态设为 进行中'))
    expect(container.textContent).toContain('已更新项目状态为「进行中」。')
    await click(control(container, '返回列表'))

    const issueRow = [...container.querySelectorAll<HTMLButtonElement>('.collaboration-row-main')].find((b) => b.textContent?.includes('协作议题'))!
    await click(issueRow)
    await click(control(container, 'Issue 状态设为 已完成'))
    expect(container.textContent).toContain('已更新 Issue 状态为「已完成」。')

    await click(control(container, '讨论'))
    const discRow = [...container.querySelectorAll<HTMLButtonElement>('.collaboration-row-main')].find((b) => b.textContent?.includes('架构讨论'))!
    await click(discRow)
    await click(control(container, '讨论状态设为 已解决'))
    expect(container.textContent).toContain('已更新讨论状态为「已解决」。')
  })
