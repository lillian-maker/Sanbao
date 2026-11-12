/** @vitest-environment jsdom */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DesktopPage } from '../../src/product/app/desktop/page.js'
import { classifyDesktopState, type DesktopBootstrapRead, type DesktopMatterList, type DesktopRead } from '../../src/product/app/desktop/client.js'
import type { DevicePreferencesController } from '../../src/product/app/desktop/device-preferences.js'
import { desktopSessionPayload } from '../support/desktop-session-fixture.js'
import { sidebarMatterGroups } from '../../src/product/app/desktop/desktop-sidebar-shell.js'

/** Frame 03 sidebar tree: the 工作区 section renders the matterList projection as
 *  workspace groups with matter rows, an 展开显示 · 另 N 个 expander past three rows, and a
 *  未关联工作区 bucket for matters without a workspace link. These specs pin the grouping
 *  rules and the row→context/select handoff; the fallback (matter list unread) keeps the
 *  single bound-workspace row. */

const cleanups: Array<() => void> = []
const unavailableBootstrap = async (): Promise<DesktopBootstrapRead> => ({ kind: 'unavailable', code: null })
const unavailablePreferences = { kind: 'unavailable' as const, code: null }
const inertPreferencesController: DevicePreferencesController = {
  snapshot: () => ({ read: unavailablePreferences, saving: false, lastSave: 'idle' }),
  subscribe: () => () => undefined,
  refresh: async () => unavailablePreferences,
  save: async () => ({ outcome: 'refused', read: unavailablePreferences }),
}
const settle = async () => { await act(async () => { await Promise.resolve() }) }

const item = (id: string, extra: Record<string, unknown> = {}) => ({
  itemId: `matter:${id}`, matterRef: `matter:${id}`, title: `事项 ${id}`,
  partition: 'in-progress' as const, triggers: [], acceptanceCandidateCount: 0,
  lifecycle: 'active' as const, updatedAt: '2026-11-06T00:00:00.000Z',
  workspaceRef: 'workspace:one', workspaceTitle: '工作区一', ...extra,
})
const matterList = (items: readonly unknown[]): DesktopMatterList => ({
  state: 'read', code: null, items: items as never,
  counts: { action: 0, inProgress: items.length, acceptance: 0 },
})

async function mount(list?: DesktopMatterList) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const payload = { ...desktopSessionPayload(), matter: null }
  const readState = async (): Promise<DesktopRead> => classifyDesktopState({
    ...payload,
    ...(list === undefined ? {} : { matterList: list }),
  })
  await act(async () => {
    root.render(createElement(DesktopPage, { readState, readBootstrap: unavailableBootstrap, preferencesController: inertPreferencesController }))
  })
  cleanups.push(() => { act(() => root.unmount()); container.remove() })
  await settle()
  return container
}
const sidebar = (container: HTMLElement) => container.querySelector<HTMLElement>('.product-sidebar')
const button = (container: HTMLElement, label: string) =>
  [...(sidebar(container)?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
    .find(node => node.getAttribute('aria-label') === label || node.textContent?.trim() === label) ?? null

beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })
afterEach(() => { cleanups.splice(0).reverse().forEach(dispose => dispose()); vi.unstubAllGlobals() })

describe('sidebarMatterGroups', () => {
  it('groups active matters by workspace and buckets the unlinked ones', () => {
    const groups = sidebarMatterGroups([
      item('a'), item('b', { workspaceRef: 'workspace:two', workspaceTitle: '工作区二' }),
      item('c', { workspaceRef: null, workspaceTitle: null }),
      item('d', { lifecycle: 'archived' }),
    ] as never)
    expect(groups.map(group => group.label)).toEqual(['工作区一', '工作区二', '未关联工作区'])
    expect(groups[0]?.items.map(entry => entry.itemId)).toEqual(['matter:a'])
    expect(groups[2]?.items.map(entry => entry.itemId)).toEqual(['matter:c'])
  })
})

describe('sidebar workspace tree', () => {
  it('renders the 全部 section with workspace rows and matter rows', async () => {
    const container = await mount(matterList([item('a'), item('b', { workspaceRef: 'workspace:two', workspaceTitle: '工作区二' })]))
    const tree = sidebar(container)
    expect(tree?.textContent).toContain('全部')
    expect(tree?.querySelectorAll('.sidebar-tree-workspace')).toHaveLength(2)
    expect(tree?.querySelectorAll('.sidebar-tree-matter')).toHaveLength(2)
    expect(button(container, '工作区 工作区一')).not.toBeNull()
    expect(button(container, '事项 a')).not.toBeNull()
  })

  it('collapses groups past three matters behind 展开显示 · 另 N 个', async () => {
    const container = await mount(matterList([item('a'), item('b'), item('c'), item('d'), item('e')]))
    const tree = sidebar(container)
    expect(tree?.querySelectorAll('.sidebar-tree-matter')).toHaveLength(3)
    const more = tree?.querySelector<HTMLButtonElement>('.sidebar-tree-more')
    expect(more?.textContent).toBe('展开显示 · 另 2 个')
    await act(async () => { more?.click() })
    await settle()
    expect(tree?.querySelectorAll('.sidebar-tree-matter')).toHaveLength(5)
    expect(tree?.querySelector<HTMLButtonElement>('.sidebar-tree-more')?.textContent).toBe('收起')
    await act(async () => { tree?.querySelector<HTMLButtonElement>('.sidebar-tree-more')?.click() })
    await settle()
    expect(tree?.querySelectorAll('.sidebar-tree-matter')).toHaveLength(3)
  })

  it('opens the matter through context/select when a matter row is clicked', async () => {
    const calls: Array<{ readonly url: string, readonly body: unknown }> = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const body = init?.body === undefined ? undefined : JSON.parse(String(init.body)) as { matterId?: string }
      calls.push({ url, body })
      if (url === '/.sage/context/select') return Response.json({ state: 'selected', context: { state: 'active', matterId: body?.matterId, contextGeneration: 4 } })
      return Response.json({ code: 'unexpected-request' }, { status: 404 })
    }))
    const container = await mount(matterList([item('a')]))
    await act(async () => { button(container, '事项 a')?.click() })
    await settle()
    await settle()
    expect(calls.map(call => call.url)).toContain('/.sage/context/select')
    expect(calls.find(call => call.url === '/.sage/context/select')?.body).toMatchObject({ matterId: 'matter:a' })
  })

  it('keeps the bound-workspace row when the matter list was not read', async () => {
    const container = await mount()
    const tree = sidebar(container)
    expect(tree?.querySelector('.sidebar-tree-group')).toBeNull()
    expect(button(container, '工作区 工作区')).not.toBeNull()
  })
})
