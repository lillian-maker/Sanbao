/** @vitest-environment jsdom */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DesktopPage } from '../../src/product/app/desktop/page.js'
import type { DesktopBootstrapRead, DesktopRead } from '../../src/product/app/desktop/client.js'
import type { DevicePreferencesController } from '../../src/product/app/desktop/device-preferences.js'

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

async function mount(): Promise<HTMLElement> {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(createElement(DesktopPage, {
      readState: async () => workspaceRead,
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
    expect(container.querySelector('button[aria-label="选择文件夹"]')).not.toBeNull()
    expect(container.querySelector('button[aria-label="创建工作区"]')).toBeNull()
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
    expect(note.textContent).toContain('名称、图标和颜色尚未保存')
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
    expect(note.textContent).toContain('本次未接入（adopt-refused）')
    expect(note.textContent).toContain('没有创建或绑定任何工作区')
    expect(container.querySelector('button[aria-label="创建工作区"]')).toBeNull()
    expect(requests.mock.calls.filter(call => call[0] === '/.sage/workspace/adopt')).toHaveLength(1)
  })

  it('does not offer a second create action or imply draft metadata was saved after selecting a directory', async () => {
    const requests = vi.fn(async () => adoptedResponse())
    vi.stubGlobal('fetch', requests)
    const container = await mount()
    await act(async () => { control(container, '选择文件夹').click() })
    const form = nodeName(container, 'section[aria-label="新建工作区"]')
    expect(form.textContent).toContain('已接入工作区 新工作区')
    expect(form.textContent).toContain('名称、图标和颜色尚未保存')
    expect(container.querySelector('button[aria-label="创建工作区"]')).toBeNull()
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
})
