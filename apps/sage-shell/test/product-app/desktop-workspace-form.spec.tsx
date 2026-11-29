/** @vitest-environment jsdom */
import { recentRefusals } from '../../src/product/app/desktop/ui/reason-copy.js'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DesktopPage } from '../../src/product/app/desktop/page.js'
import type { DesktopBootstrapRead, DesktopRead } from '../../src/product/app/desktop/client/client.js'
import type { DevicePreferencesController } from '../../src/product/app/desktop/settings/device-preferences.js'

const cleanups: Array<() => void> = []
const workspaceRead: DesktopRead = {
  kind: 'read',
  runtime: { status: 'ready', message: '运行时已连接', retryable: false },
  workspaces: {
    state: 'read', reason: null,
    entries: [], order: [], archivedSessions: 0, frames: 0, unapplied: 0,
  },
}
const unavailableBootstrap = async (): Promise<DesktopBootstrapRead> => ({ kind: 'unavailable', code: null })
const unavailablePreferences = { kind: 'unavailable' as const, code: null }
const inertPreferencesController: DevicePreferencesController = {
  snapshot: () => ({ read: unavailablePreferences, saving: false, lastSave: 'idle' }),
  subscribe: () => () => undefined,
  refresh: async () => unavailablePreferences,
  save: async () => ({ outcome: 'refused', read: unavailablePreferences }),
}

async function mount(read: DesktopRead = workspaceRead): Promise<HTMLElement> {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(createElement(DesktopPage, {
      readState: async () => read,
      readBootstrap: unavailableBootstrap,
      preferencesController: inertPreferencesController,
    }))
  })
  await act(async () => { control(container, '工作区').click() })
  cleanups.push(() => { act(() => root.unmount()); container.remove() })
  return container
}

function control(container: HTMLElement, label: string): HTMLButtonElement {
  const found = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  expect(found, `control ${label}`).not.toBeNull()
  return found!
}

function nodeName(container: HTMLElement, selector: string): HTMLElement {
  const found = container.querySelector<HTMLElement>(selector)
  expect(found, selector).not.toBeNull()
  return found!
}

function noteTexts(container: HTMLElement): string {
  return [...container.querySelectorAll('.workspace-create-note')].map((node) => node.textContent).join(' ')
}

async function typeInto(input: HTMLInputElement, value: string): Promise<void> {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  await act(async () => { input.dispatchEvent(new Event('input', { bubbles: true })) })
}

const adoptedResponse = () => Response.json({ state: 'adopted', workspaceId: 'workspace:new', path: '/chosen/dir', title: '新工作区' })
const cancelledResponse = () => Response.json({ state: 'cancelled' })
const refusedResponse = () => Response.json({ state: 'refused', code: 'adopt-refused' })

beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })
afterEach(() => { cleanups.splice(0).reverse().forEach(dispose => dispose()); vi.unstubAllGlobals() })

describe('Loop-Q R12 line A: the create-workspace form on the workspace page', () => {
  it('renders the empty adoption form with a single selection action and local preview choices', async () => {
    const container = await mount()
    const form = nodeName(container, 'section[aria-label="新建工作区"]')
    expect(form.textContent).toContain('未选择文件夹')
    expect(form.textContent).toContain('选择文件夹后立即接入工作区')
    // ADR-0491 D5: the page reads list → look → matters → drafts; the list block comes first.
    const blocks = [...container.querySelectorAll('section[aria-label="工作区"] > section')].map((block) => block.getAttribute('aria-label'))
    expect(blocks.slice(0, 2)).toEqual(['已接入的工作区', '新建工作区'])
    expect(container.querySelector('section[aria-label="已接入的工作区"] .state-panel[data-tone="empty"]')).not.toBeNull()
    expect(container.querySelector('button[aria-label="选择文件夹"]')).not.toBeNull()
    expect(container.querySelector('button[aria-label="创建工作区"]')).toBeNull()
    expect(container.querySelector('button[aria-label="保存工作区信息"]')).toBeNull()
    expect(container.querySelector('input[aria-label="工作区名称"]')).toBeNull()
    for (const label of ['方格', '闪电', '星标', '绿', '蓝', '橙']) {
      expect(container.querySelector(`button[aria-label="${label}"]`)).not.toBeNull()
    }
    expect(container.querySelector('button[aria-label="方格"]')?.getAttribute('aria-pressed')).toBe('true')
    expect(container.querySelector('button[aria-label="闪电"]')?.getAttribute('aria-pressed')).toBe('false')
    expect(container.querySelector('button[aria-label="星标"]')?.getAttribute('aria-pressed')).toBe('false')
    expect(container.querySelector('button[aria-label="绿"]')?.getAttribute('aria-pressed')).toBe('true')
    expect(container.querySelector('button[aria-label="蓝"]')?.getAttribute('aria-pressed')).toBe('false')
    expect(container.querySelector('button[aria-label="橙"]')?.getAttribute('aria-pressed')).toBe('false')
  })

  it('shows the confirmed registration after selecting a directory and makes no second create claim', async () => {
    const requests = vi.fn(async () => adoptedResponse())
    vi.stubGlobal('fetch', requests)
    const container = await mount()
    await act(async () => { control(container, '选择文件夹').click() })
    const dirRow = nodeName(container, '.workspace-create-dir-row')
    expect(dirRow.textContent).toContain('新工作区')
    expect(dirRow.querySelector('span[aria-label="主要"]')?.textContent).toBe('主要')
    expect(dirRow.textContent).toContain('/chosen/dir')
    expect(container.querySelector('button[aria-label="创建工作区"]')).toBeNull()
    const note = nodeName(container, '.workspace-create-note')
    expect(note.textContent).toContain('已接入工作区 新工作区')
    // The adoption copy no longer claims the metadata is unsaved: the save entry exists now.
    expect(note.textContent).not.toContain('尚未保存')
    expect(container.querySelector('button[aria-label="保存工作区信息"]')).not.toBeNull()
    expect(requests.mock.calls.filter(call => call[0] === '/.sage/workspace/adopt')).toHaveLength(1)
  })

  it('keeps the empty form and names the outcome on a cancelled pick', async () => {
    const requests = vi.fn(async () => cancelledResponse())
    vi.stubGlobal('fetch', requests)
    const container = await mount()
    await act(async () => { control(container, '选择文件夹').click() })
    expect(container.querySelector('.workspace-create-dir-row')).toBeNull()
    expect(nodeName(container, '.workspace-create-note').textContent).toContain('已取消目录选择')
    expect(nodeName(container, '.workspace-create-note').textContent).toContain('没有创建或绑定任何工作区')
    expect(container.querySelector('button[aria-label="创建工作区"]')).toBeNull()
    expect(requests.mock.calls.filter(call => call[0] === '/.sage/workspace/adopt')).toHaveLength(1)
  })

  it('keeps the empty form and names the refusal code on a refused pick', async () => {
    const requests = vi.fn(async () => refusedResponse())
    vi.stubGlobal('fetch', requests)
    const container = await mount()
    await act(async () => { control(container, '选择文件夹').click() })
    expect(container.querySelector('.workspace-create-dir-row')).toBeNull()
    const note = nodeName(container, '.workspace-create-note')
    expect(note.textContent).toContain('本次未接入：')
    expect(recentRefusals().some((item) => item.code === 'adopt-refused')).toBe(true) // B3: the code lives in diagnostics, not in page copy
    expect(note.textContent).toContain('没有创建或绑定任何工作区')
    expect(container.querySelector('button[aria-label="创建工作区"]')).toBeNull()
    expect(requests.mock.calls.filter(call => call[0] === '/.sage/workspace/adopt')).toHaveLength(1)
  })

  it('offers exactly one explicit save entry after selecting a directory and never a second create action', async () => {
    const requests = vi.fn(async () => adoptedResponse())
    vi.stubGlobal('fetch', requests)
    const container = await mount()
    await act(async () => { control(container, '选择文件夹').click() })
    const form = nodeName(container, 'section[aria-label="新建工作区"]')
    expect(form.textContent).toContain('已接入工作区 新工作区')
    expect(form.textContent).not.toContain('尚未保存')
    expect(container.querySelector('button[aria-label="创建工作区"]')).toBeNull()
    expect(container.querySelectorAll('button[aria-label="保存工作区信息"]')).toHaveLength(1)
    expect(requests.mock.calls.filter(call => call[0] === '/.sage/workspace/adopt')).toHaveLength(1)
  })

  it('keeps icon and colour purely local: no adopt request fires on selection', async () => {
    const requests = vi.fn(async () => adoptedResponse())
    vi.stubGlobal('fetch', requests)
    const container = await mount()
    await act(async () => { control(container, '闪电').click() })
    await act(async () => { control(container, '蓝').click() })
    expect(container.querySelector('button[aria-label="闪电"]')?.getAttribute('aria-pressed')).toBe('true')
    expect(container.querySelector('button[aria-label="蓝"]')?.getAttribute('aria-pressed')).toBe('true')
    expect(container.querySelector('button[aria-label="方格"]')?.getAttribute('aria-pressed')).toBe('false')
    expect(container.querySelector('button[aria-label="绿"]')?.getAttribute('aria-pressed')).toBe('false')
    expect(requests).not.toHaveBeenCalled()
  })

  it('R3: saves the picked icon, colour and description to the meta action and reports a local receipt', async () => {
    const requests = vi.fn(async (url: string) => url === '/.sage/workspace/mutate'
      ? Response.json({ state: 'settled', kind: 'meta', workspaceId: 'workspace:new', meta: { icon: '闪电', color: '蓝', description: '团队资料' } })
      : adoptedResponse())
    vi.stubGlobal('fetch', requests)
    const container = await mount()
    await act(async () => { control(container, '选择文件夹').click() })
    await act(async () => { control(container, '闪电').click() })
    await act(async () => { control(container, '蓝').click() })
    await typeInto(nodeName(container, 'input[aria-label="工作区描述"]') as HTMLInputElement, '团队资料')
    await act(async () => { control(container, '保存工作区信息').click() })
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })
    const mutateCall = requests.mock.calls.find(([url]) => url === '/.sage/workspace/mutate')
    expect(mutateCall, 'meta mutation request').toBeDefined()
    expect(JSON.parse(String((mutateCall![1] as RequestInit).body))).toEqual({
      kind: 'meta', workspaceId: 'workspace:new', meta: { icon: '闪电', color: '蓝', description: '团队资料' },
    })
    expect(noteTexts(container)).toContain('已保存到本机')
  })

  it('R3: names the refusal code when the meta save is refused and claims no receipt', async () => {
    const requests = vi.fn(async (url: string) => url === '/.sage/workspace/mutate'
      ? Response.json({ state: 'refused', kind: 'meta', code: 'workspace-meta-store-unavailable' })
      : adoptedResponse())
    vi.stubGlobal('fetch', requests)
    const container = await mount()
    await act(async () => { control(container, '选择文件夹').click() })
    await act(async () => { control(container, '保存工作区信息').click() })
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })
    expect(noteTexts(container)).not.toContain('workspace-meta-store-unavailable')
    expect(recentRefusals().some((item) => item.code === 'workspace-meta-store-unavailable')).toBe(true) // B3: the code lives in diagnostics, not in page copy
    expect(noteTexts(container)).not.toContain('已保存到本机')
  })

  it('R3: echoes the saved icon, colour and description when a registered directory is selected', async () => {
    const read: DesktopRead = {
      ...workspaceRead,
      workspaces: {
        state: 'read', reason: null,
        entries: [{
          workspaceId: 'workspace:one', path: '/controlled/one', title: '工作区A', sessionCount: 2,
          createdAt: '2026-10-05T00:00:00Z', updatedAt: '2026-10-05T00:00:00Z',
          icon: '星标', color: '橙', description: '资料库',
        }],
        order: ['workspace:one'], archivedSessions: 0, frames: 0, unapplied: 0,
      },
    }
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ state: 'settled', kind: 'meta', workspaceId: 'workspace:one', meta: { icon: '星标', color: '橙', description: '资料库' } })))
    const container = await mount(read)
    await act(async () => { control(container, '使用已接入目录').click() })
    expect(container.querySelector('button[aria-label="星标"]')?.getAttribute('aria-pressed')).toBe('true')
    expect(container.querySelector('button[aria-label="橙"]')?.getAttribute('aria-pressed')).toBe('true')
    expect(container.querySelector('button[aria-label="方格"]')?.getAttribute('aria-pressed')).toBe('false')
    expect(container.querySelector('button[aria-label="绿"]')?.getAttribute('aria-pressed')).toBe('false')
    expect((nodeName(container, 'input[aria-label="工作区描述"]') as HTMLInputElement).value).toBe('资料库')
    // ADR-0491 D5: the saved look is drawn on the row itself, not only echoed into the form.
    const mark = nodeName(container, '.workspace-entry .workspace-entry-mark')
    expect(mark.getAttribute('data-icon')).toBe('星标')
    expect(mark.getAttribute('data-tone')).toBe('warning')
    expect(nodeName(container, '.workspace-entry').textContent).toContain('会话数 2 · 资料库')
  })

  it('R3: renders the workspace title as the row main fact and keeps the absolute path in a tooltip', async () => {
    const read: DesktopRead = {
      ...workspaceRead,
      workspaces: {
        state: 'read', reason: null,
        entries: [{
          workspaceId: 'workspace:one', path: '/controlled/one', title: '工作区A', sessionCount: 1,
          createdAt: '2026-10-05T00:00:00Z', updatedAt: '2026-10-05T00:00:00Z',
        }],
        order: ['workspace:one'], archivedSessions: 0, frames: 0, unapplied: 0,
      },
    }
    const container = await mount(read)
    const row = nodeName(container, '.workspace-entry')
    expect(row.querySelector('strong')?.textContent).toBe('工作区A')
    expect(row.querySelector('strong')?.getAttribute('title')).toBe('/controlled/one')
    expect(row.textContent).not.toContain('/controlled/one')
    // No saved look: the neutral mark, never the form's default picks presented as saved.
    const mark = nodeName(row, '.workspace-entry-mark')
    expect(mark.hasAttribute('data-icon')).toBe(false)
    expect(mark.hasAttribute('data-tone')).toBe(false)
  })

  it('names the removal control 移除工作区 and keeps the disk-file guarantee (Q3-18)', async () => {
    const read: DesktopRead = {
      ...workspaceRead,
      workspaces: {
        state: 'read', reason: null,
        entries: [{
          workspaceId: 'workspace:one', path: '/controlled/one', title: '工作区A', sessionCount: 1,
          createdAt: '2026-10-05T00:00:00Z', updatedAt: '2026-10-05T00:00:00Z',
        }],
        order: ['workspace:one'], archivedSessions: 0, frames: 0, unapplied: 0,
      },
    }
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ state: 'settled', kind: 'delete', workspaceId: 'workspace:one' })))
    const container = await mount(read)
    const remove = control(container, '移除工作区 工作区A')
    expect(remove.textContent).toBe('移除工作区')
    expect(container.querySelector('button[aria-label="移除登记 工作区A"]')).toBeNull()
    await act(async () => { remove.click() })
    // 桌面审计 F-009：破坏性操作先原位确认；取消不改变列表，确认才发请求。
    expect(container.textContent).toContain('移除「工作区A」的登记？')
    expect((globalThis.fetch as unknown as { mock: { calls: unknown[] } }).mock.calls).toHaveLength(0)
    await act(async () => { control(container, '取消移除工作区').click() })
    expect(container.querySelector('[aria-label="确认移除工作区"]')).toBeNull()
    await act(async () => { remove.click() })
    await act(async () => { control(container, '确认移除工作区 工作区A').click() })
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })
    expect(container.textContent).toContain('已移除工作区「工作区A」；磁盘上的目录与其中的文件没有被删除')
  })
})
