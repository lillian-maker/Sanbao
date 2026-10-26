/** @vitest-environment jsdom */
/** QDR.P07: the collaboration page. Three non-negotiable rules, each with its own negative:
 *  1. a real empty state and the named unavailable must never say the same thing;
 *  2. the undefined slot is a third, distinct state;
 *  3. a refusal keeps the draft and the receipt never becomes the list. */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  DesktopCollaborationDiscussion,
  DesktopCollaborationIssue,
  DesktopCollaborationProject,
  DesktopReadoutCollaboration,
} from '../src/product/app/desktop/client.js'
import { CollaborationPage } from '../src/product/app/desktop/collaboration-page.js'

const cleanups: Array<() => void> = []

const project = (over: Partial<DesktopCollaborationProject> = {}): DesktopCollaborationProject => ({
  projectId: 'p1',
  title: '发布前页面核对',
  summary: '汇总入口',
  status: 'backlog',
  createdAt: '2026-10-25T08:00:00.000Z',
  updatedAt: '2026-10-25T08:00:00.000Z',
  ...over,
})

const issue = (over: Partial<DesktopCollaborationIssue> = {}): DesktopCollaborationIssue => ({
  issueId: 'i1',
  projectId: 'p1',
  title: '核对入口',
  summary: '',
  status: 'active',
  createdAt: '2026-10-25T08:00:00.000Z',
  updatedAt: '2026-10-25T08:00:00.000Z',
  ...over,
})

const discussion = (over: Partial<DesktopCollaborationDiscussion> = {}): DesktopCollaborationDiscussion => ({
  discussionId: 'd1',
  title: '发布流程需要确认',
  summary: '预览入口',
  status: 'open',
  participantCount: 3,
  messageCount: 2,
  createdAt: '2026-10-25T08:00:00.000Z',
  updatedAt: '2026-10-25T08:00:00.000Z',
  ...over,
})

const read = (
  projects: readonly DesktopCollaborationProject[],
  issues: readonly DesktopCollaborationIssue[],
  discussions: readonly DesktopCollaborationDiscussion[] = [],
): DesktopReadoutCollaboration => ({ state: 'read', projects, issues, discussions })

async function mount(readout: DesktopReadoutCollaboration | undefined, onChanged?: () => void): Promise<HTMLElement> {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(createElement(CollaborationPage, {
      ...(readout === undefined ? {} : { readoutCollaboration: readout }),
      ...(onChanged === undefined ? {} : { onChanged }),
    }))
  })
  cleanups.push(() => { act(() => { root.unmount() }); container.remove() })
  return container
}

/** Re-render through the SAME root so component state survives — the readout is the only changing
 *  input, which is exactly the case "the selected row disappeared from the readout". */
async function rerender(root: ReturnType<typeof createRoot>, readout: DesktopReadoutCollaboration): Promise<void> {
  await act(async () => {
    root.render(createElement(CollaborationPage, { readoutCollaboration: readout }))
  })
}

const control = (container: HTMLElement, label: string): HTMLButtonElement => {
  const button = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  expect(button, `control ${label}`).not.toBeNull()
  return button!
}

const click = async (node: HTMLElement): Promise<void> => { await act(async () => { node.click() }) }
const typeInto = async (input: HTMLInputElement, value: string): Promise<void> => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  await act(async () => { input.dispatchEvent(new Event('input', { bubbles: true })) })
}
const byLabel = (container: HTMLElement, label: string): HTMLElement | null =>
  container.querySelector<HTMLElement>(`[aria-label="${label}"]`)
const text = (container: HTMLElement): string => container.textContent ?? ''

beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })
afterEach(() => { cleanups.splice(0).reverse().forEach(dispose => dispose()); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('CollaborationPage', () => {
  it('renders a real empty state for read with zero rows, never the unavailable wording', async () => {
    const container = await mount(read([], []))
    expect(text(container)).toContain('当前筛选下没有本地项目或 Issue。')
    expect(text(container)).not.toContain('协作存储不可用')
    // Here a reset IS meaningful: the store is readable and the filter is the reason for no rows.
    expect(container.querySelector('button[aria-label="重置筛选"]')).not.toBeNull()
  })

  it('renders the named unavailable and does NOT claim an empty list', async () => {
    const container = await mount({ state: 'unavailable', reason: 'collaboration-store-unavailable' })
    expect(text(container)).toContain('协作存储不可用（collaboration-store-unavailable）')
    // The negative control: "no store" must never be worded as "no projects".
    expect(text(container)).not.toContain('当前筛选下没有本地项目或 Issue。')
    // ...and it must not wear the empty-state skin: an alert, not a hollow card.
    const alert = container.querySelector('[role="alert"]')
    expect(alert).not.toBeNull()
    expect(alert!.textContent).toContain('collaboration-store-unavailable')
    // A reset control here would imply the empty result came from a filter — it did not.
    expect(container.querySelector('button[aria-label="重置筛选"]')).toBeNull()
  })

  it('renders the undefined slot as not-yet-read, distinct from both above', async () => {
    const container = await mount(undefined)
    expect(text(container)).toContain('协作数据尚未读取。')
    expect(text(container)).not.toContain('协作存储不可用')
    expect(text(container)).not.toContain('当前筛选下没有本地项目或 Issue。')
    expect(container.querySelector('.collaboration-pending')).not.toBeNull()
    expect(container.querySelector('button[aria-label="重置筛选"]')).toBeNull()
  })

  it('lists real projects and issues with per-project issue counts', async () => {
    const container = await mount(read([project()], [issue(), issue({ issueId: 'i2' })]))
    expect(text(container)).toContain('发布前页面核对')
    expect(text(container)).toContain('核对入口')
    expect(text(container)).toContain('2 个本地 Issue')
    expect(text(container)).toContain('本地项目 1 条 · 本地 Issue 2 条')
  })

  it('filters by status and by query, and says so honestly when nothing matches', async () => {
    const container = await mount(read([project({ status: 'done' })], [issue({ status: 'active' })]))
    await click(control(container, '进行中'))
    expect(text(container)).not.toContain('发布前页面核对')
    expect(text(container)).toContain('核对入口')

    const search = byLabel(container, '搜索项目或 Issue') as HTMLInputElement
    await typeInto(search, '不存在的词')
    expect(text(container)).toContain('当前筛选下没有本地项目或 Issue。')
  })

  it('opens a project detail with its own issues and a back path', async () => {
    const container = await mount(read([project()], [issue()]))
    await click(byLabel(container, '项目列表')!.querySelector('button')!)
    const detail = byLabel(container, '项目详情')
    expect(detail).not.toBeNull()
    expect(detail!.textContent).toContain('汇总入口')
    expect(detail!.textContent).toContain('本地 Issue 1 条')
    await click(control(container, '返回列表'))
    expect(byLabel(container, '项目列表')).not.toBeNull()
  })

  it('says the selected row is gone instead of rendering an empty detail', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    await act(async () => { root.render(createElement(CollaborationPage, { readoutCollaboration: read([project()], []) })) })
    cleanups.push(() => { act(() => { root.unmount() }); container.remove() })

    await click(byLabel(container, '项目列表')!.querySelector('button')!)
    expect(byLabel(container, '项目详情')).not.toBeNull()

    await rerender(root, read([], []))
    expect(text(container)).toContain('选中的条目已不在当前协作数据中。')
  })

  it('does not submit an empty title, and re-reads only after a committed write', async () => {
    const onChanged = vi.fn()
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ state: 'saved', entity: 'project', id: 'project-x', status: 'backlog', savedAt: '2026-10-25T09:00:00.000Z' }),
    } as Response)

    const container = await mount(read([], []), onChanged)
    await click(control(container, '新建项目'))
    expect(control(container, '提交').disabled).toBe(true)
    expect(fetchSpy).not.toHaveBeenCalled()

    await typeInto(byLabel(container, '标题') as HTMLInputElement, '新项目')
    await click(control(container, '提交'))
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('keeps the draft and names the refusal code when the write is rejected', async () => {
    const onChanged = vi.fn()
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      json: async () => ({ code: 'invalid-transition', stage: 'intent', retryable: false }),
    } as Response)

    const container = await mount(read([], []), onChanged)
    await click(control(container, '新建项目'))
    await typeInto(byLabel(container, '标题') as HTMLInputElement, '新项目')
    await click(control(container, '提交'))

    expect(text(container)).toContain('提交被拒绝（invalid-transition）')
    // A refusal must not erase what the user typed.
    expect((byLabel(container, '标题') as HTMLInputElement).value).toBe('新项目')
    expect(onChanged).not.toHaveBeenCalled()
  })
})

describe('CollaborationPage — discussion section (QDR.P08)', () => {
  it('switches to the discussion section and shows the same three-state honesty', async () => {
    const container = await mount(read([], [], []))
    await click(byLabel(container, '讨论')!)
    expect(text(container)).toContain('当前筛选下没有本地讨论。')
    expect(text(container)).not.toContain('协作存储不可用')
  })

  it('renders the named unavailable in the discussion section too', async () => {
    const container = await mount({ state: 'unavailable', reason: 'collaboration-store-unavailable' })
    await click(byLabel(container, '讨论')!)
    expect(text(container)).toContain('协作存储不可用（collaboration-store-unavailable）')
    expect(text(container)).not.toContain('当前筛选下没有本地讨论。')
  })

  it('lists discussions with participants and message counts', async () => {
    const container = await mount(read([], [], [discussion()]))
    await click(byLabel(container, '讨论')!)
    expect(text(container)).toContain('发布流程需要确认')
    expect(text(container)).toContain('3 位本地参与者 · 2 条消息')
    expect(text(container)).toContain('本地讨论 1 条')
  })

  it('filters discussions by the three-state vocabulary, not the work states', async () => {
    const container = await mount(read([], [], [discussion({ discussionId: 'd1', status: 'open' }), discussion({ discussionId: 'd2', title: '范围边界补充', status: 'waiting' })]))
    await click(byLabel(container, '讨论')!)
    await click(byLabel(container, '讨论 等待')!)
    expect(text(container)).not.toContain('发布流程需要确认')
    expect(text(container)).toContain('范围边界补充')
  })

  it('opens a discussion detail with its participant line', async () => {
    const container = await mount(read([], [], [discussion()]))
    await click(byLabel(container, '讨论')!)
    await click(byLabel(container, '讨论列表')!.querySelector('button')!)
    const detail = byLabel(container, '讨论详情')
    expect(detail).not.toBeNull()
    expect(detail!.textContent).toContain('3 位本地参与者 · 2 条消息')
    expect(detail!.textContent).toContain('状态：开放')
  })
})
