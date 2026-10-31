/** @vitest-environment jsdom */
/** W5 O02 (QDR.O02.skills.menu.open / plugins.menu.open / goal.mode.active / plan.mode.active /
 *  sites.templates.open): the composer context menu's five real states. Positive and negative
 *  controls drive <DesktopPage /> over a stubbed GET /.sage/state so the inputSelections and
 *  siteTemplates projections are consumed through the real classifyDesktopState chain. */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DesktopPage } from '../../src/product/app/desktop/page.js'
import { classifyDesktopState, type DesktopBootstrapRead, type DesktopRead } from '../../src/product/app/desktop/client.js'
import type { DevicePreferencesController } from '../../src/product/app/desktop/device-preferences.js'
import { desktopSessionPayload } from '../support/desktop-session-fixture.js'

const cleanups: Array<() => void> = []
const unavailableBootstrap = async (): Promise<DesktopBootstrapRead> => ({ kind: 'unavailable', code: null })
const inertPreferencesController: DevicePreferencesController = {
  snapshot: () => ({ read: { kind: 'unavailable' as const, code: null }, saving: false, lastSave: 'idle' }),
  subscribe: () => () => undefined,
  refresh: async () => ({ kind: 'unavailable' as const, code: null }),
  save: async () => ({ outcome: 'refused' as const, read: { kind: 'unavailable' as const, code: null } }),
}

const SKILLS = [
  { name: '界面研究', description: null, source: 'local', provider: null, userInvocable: true, modelInvocable: false },
  { name: '任务拆解', description: null, source: 'local', provider: null, userInvocable: false, modelInvocable: true },
]
const PLUGINS = [
  { identity: 'qoder-canvas', version: '1.0.0', digestShort: null },
  { identity: 'qoder-qmind', version: null, digestShort: null },
]
const READ_SELECTIONS = {
  state: 'read', skills: SKILLS, skillsNote: null,
  plugins: PLUGINS, pluginsNote: null, selected: [], code: null, at: '2026-10-25T00:00:00.000Z',
}
const CATALOG_READ = {
  state: 'read', reason: null,
  entries: [{ templateId: 'tpl:orbit', name: 'Orbit', source: 'builtin', version: '1.0.0', prompt: '做一页 Orbit 风格的落地页' }],
}

const statePayload = (extras: {
  readonly inputSelections?: unknown
  readonly siteTemplates?: unknown
  readonly sessionPlanMode?: unknown
} = {}) => ({ ...desktopSessionPayload(), ...extras })

async function mountOverFetch(payload: unknown): Promise<HTMLElement> {
  const body = JSON.stringify(payload)
  const fetcher = vi.fn(async (url: string) => url === '/.sage/state'
    ? new Response(body, { status: 200 })
    : Response.json({ state: 'accepted', sessionId: 'session:one', requestId: 'request:one', mode: 'queue' }))
  vi.stubGlobal('fetch', fetcher)
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(createElement(DesktopPage, {
      readBootstrap: unavailableBootstrap, preferencesController: inertPreferencesController,
    }))
  })
  cleanups.push(() => { act(() => { root.unmount() }); container.remove() })
  return container
}

const click = async (node: HTMLElement) => { await act(async () => { node.click() }) }
const menu = (container: HTMLElement, label: string): HTMLElement => {
  const node = container.querySelector<HTMLElement>(`[role="menu"][aria-label="${label}"]`)
  expect(node, `menu ${label}`).not.toBeNull()
  return node!
}
/** Queries are scoped to the open menu: the sidebar nav also carries aria-label="站点". */
const menuControl = (scope: HTMLElement, label: string): HTMLButtonElement => {
  const button = scope.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  expect(button, `control ${label}`).not.toBeNull()
  return button!
}
const control = (container: HTMLElement, label: string): HTMLButtonElement => {
  const button = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  expect(button, `control ${label}`).not.toBeNull()
  return button!
}
const contextMenu = (container: HTMLElement): HTMLElement => menu(container, '上下文类型')
const openContextMenu = async (container: HTMLElement) => {
  await click(control(container, '添加上下文'))
  return contextMenu(container)
}
const type = async (input: HTMLInputElement, value: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  await act(async () => { input.dispatchEvent(new Event('input', { bubbles: true })) })
}
const press = async (node: HTMLElement, key: string) => {
  await act(async () => { node.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })) })
}

beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })
afterEach(() => { cleanups.splice(0).reverse().forEach((dispose) => dispose()); vi.unstubAllGlobals() })

describe('classifyDesktopState parses the three W5 O02 slots', () => {
  it('carries inputSelections, sessionPlanMode and siteTemplates when they validate', () => {
    const read: DesktopRead = classifyDesktopState(statePayload({
      inputSelections: READ_SELECTIONS,
      siteTemplates: CATALOG_READ,
      sessionPlanMode: { state: 'read', reason: null, active: false, pending: false },
    }))
    expect(read.kind).toBe('read')
    if (read.kind !== 'read') return
    expect(read.inputSelections).toEqual(READ_SELECTIONS)
    expect(read.siteTemplates).toEqual(CATALOG_READ)
    expect(read.sessionPlanMode).toEqual({ state: 'read', reason: null, active: false, pending: false })
  })

  it('omits the slots for the legacy fixture and for malformed slot payloads', () => {
    const legacy = classifyDesktopState(desktopSessionPayload())
    expect(legacy.kind).toBe('read')
    if (legacy.kind !== 'read') return
    expect(legacy.inputSelections).toBeUndefined()
    expect(legacy.siteTemplates).toBeUndefined()
    expect(legacy.sessionPlanMode).toBeUndefined()

    const malformed = classifyDesktopState(statePayload({
      inputSelections: { ...READ_SELECTIONS, skills: [{ name: 7 }] },
      siteTemplates: { state: 'unavailable', reason: '', entries: [] },
      sessionPlanMode: { state: 'read', reason: 'x', active: true, pending: false },
    }))
    expect(malformed.kind).toBe('read')
    if (malformed.kind !== 'read') return
    expect(malformed.inputSelections).toBeUndefined()
    expect(malformed.siteTemplates).toBeUndefined()
    expect(malformed.sessionPlanMode).toBeUndefined()
  })
})

describe('QDR.O02.skills.menu.open', () => {
  it('opens the submenu with a focused search and the real skill projection over GET /.sage/state', async () => {
    const container = await mountOverFetch(statePayload({ inputSelections: READ_SELECTIONS, siteTemplates: { state: 'unavailable', reason: 'site-templates-provider-unavailable', entries: [] } }))
    const root = await openContextMenu(container)
    await click(menuControl(root, '技能'))
    const skills = menu(container, '技能选择')
    const search = skills.querySelector<HTMLInputElement>('input[aria-label="搜索技能"]')
    expect(search).not.toBeNull()
    expect(document.activeElement).toBe(search)
    expect(menuControl(skills, '选择技能 界面研究').disabled).toBe(false)
    const modelOnly = menuControl(skills, '选择技能 任务拆解')
    expect(modelOnly.disabled).toBe(true)
    expect(skills.textContent).toContain('仅模型可调用')
    expect(menuControl(skills, '管理技能')).not.toBeNull()
    expect(menuControl(skills, '探索更多技能')).not.toBeNull()
  })

  it('filters skills locally and reports the honest empty match', async () => {
    const container = await mountOverFetch(statePayload({ inputSelections: READ_SELECTIONS }))
    const root = await openContextMenu(container)
    await click(menuControl(root, '技能'))
    const skills = menu(container, '技能选择')
    await type(skills.querySelector<HTMLInputElement>('input[aria-label="搜索技能"]')!, '界面')
    expect(menuControl(skills, '选择技能 界面研究')).not.toBeNull()
    expect(skills.querySelector('button[aria-label="选择技能 任务拆解"]')).toBeNull()
    await type(skills.querySelector<HTMLInputElement>('input[aria-label="搜索技能"]')!, '没有这种技能')
    expect(skills.textContent).toContain('没有匹配的技能')
  })

  it('names the unavailable projection instead of showing an empty catalog', async () => {
    const container = await mountOverFetch(statePayload({
      inputSelections: { ...READ_SELECTIONS, state: 'unavailable', skills: [], plugins: [], code: 'input-selections-unavailable' },
    }))
    const root = await openContextMenu(container)
    await click(menuControl(root, '技能'))
    expect(menu(container, '技能选择').textContent).toContain('技能清单未接通（input-selections-unavailable）')
    expect(container.querySelector('button[aria-label^="选择技能"]')).toBeNull()
  })

  it('picks a user-invocable skill into a local chip and never posts a selection', async () => {
    const container = await mountOverFetch(statePayload({ inputSelections: READ_SELECTIONS }))
    const root = await openContextMenu(container)
    await click(menuControl(root, '技能'))
    await click(menuControl(menu(container, '技能选择'), '选择技能 界面研究'))
    expect(container.querySelector('[role="menu"]')).toBeNull()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('任务输入')
    const chip = control(container, '移除技能 界面研究')
    expect(chip).not.toBeNull()
    expect(container.textContent).toContain('界面研究')
    await click(chip)
    expect(container.querySelector('button[aria-label="移除技能 界面研究"]')).toBeNull()
  })

  it('navigates 管理技能 to the extensions page', async () => {
    const container = await mountOverFetch(statePayload({ inputSelections: READ_SELECTIONS }))
    const root = await openContextMenu(container)
    await click(menuControl(root, '技能'))
    await click(menuControl(menu(container, '技能选择'), '管理技能'))
    expect(container.querySelector('[role="tablist"][aria-label="扩展类型"]')).not.toBeNull()
  })

  it('closes on Escape back to the opener and returns to the root on ArrowLeft', async () => {
    const container = await mountOverFetch(statePayload({ inputSelections: READ_SELECTIONS }))
    const opener = control(container, '添加上下文')
    const root = await openContextMenu(container)
    await click(menuControl(root, '技能'))
    expect(menu(container, '技能选择')).not.toBeNull()
    await press(document.activeElement as HTMLElement, 'Escape')
    expect(container.querySelector('[role="menu"]')).toBeNull()
    expect(document.activeElement).toBe(opener)
    await click(opener)
    await click(menuControl(contextMenu(container), '技能'))
    await press(document.activeElement as HTMLElement, 'ArrowLeft')
    expect(container.querySelector('[role="menu"][aria-label="技能选择"]')).toBeNull()
    expect(document.activeElement).toBe(menuControl(contextMenu(container), '技能'))
  })
})

describe('QDR.O02.plugins.menu.open', () => {
  it('opens the submenu with a focused search and the mounted plugin rows', async () => {
    const container = await mountOverFetch(statePayload({ inputSelections: READ_SELECTIONS }))
    const root = await openContextMenu(container)
    await click(menuControl(root, '插件'))
    const plugins = menu(container, '插件选择')
    const search = plugins.querySelector<HTMLInputElement>('input[aria-label="搜索插件"]')
    expect(search).not.toBeNull()
    expect(document.activeElement).toBe(search)
    expect(menuControl(plugins, '插件 qoder-canvas').disabled).toBe(true)
    expect(plugins.textContent).toContain('1.0.0')
    expect(menuControl(plugins, '插件 qoder-qmind')).not.toBeNull()
    expect(menuControl(plugins, '管理插件')).not.toBeNull()
    expect(menuControl(plugins, '探索更多插件')).not.toBeNull()
  })

  it('filters plugins by query and shows the disabled empty match', async () => {
    const container = await mountOverFetch(statePayload({ inputSelections: READ_SELECTIONS }))
    const root = await openContextMenu(container)
    await click(menuControl(root, '插件'))
    const plugins = menu(container, '插件选择')
    const search = plugins.querySelector<HTMLInputElement>('input[aria-label="搜索插件"]')!
    await type(search, 'canvas')
    expect(menuControl(plugins, '插件 qoder-canvas')).not.toBeNull()
    expect(plugins.querySelector('button[aria-label="插件 qoder-qmind"]')).toBeNull()
    await type(search, 'qoder-fixture-missing')
    const empty = plugins.querySelector<HTMLButtonElement>('button[role="menuitem"]:disabled')
    expect(empty?.textContent).toContain('未找到匹配的插件')
    expect(empty?.disabled).toBe(true)
  })

  it('keeps the honest plugins note when the projection is unavailable', async () => {
    const container = await mountOverFetch(statePayload({
      inputSelections: { ...READ_SELECTIONS, state: 'unavailable', skills: [], plugins: [], pluginsNote: '未核验：挂载清单不可读。', code: 'input-selections-unavailable' },
    }))
    const root = await openContextMenu(container)
    await click(menuControl(root, '插件'))
    const plugins = menu(container, '插件选择')
    expect(plugins.textContent).toContain('未核验：挂载清单不可读。')
    expect(plugins.textContent).toContain('input-selections-unavailable')
  })

  it('returns to the root on ArrowLeft and closes on Escape to the opener', async () => {
    const container = await mountOverFetch(statePayload({ inputSelections: READ_SELECTIONS }))
    const opener = control(container, '添加上下文')
    const root = await openContextMenu(container)
    await click(menuControl(root, '插件'))
    await press(document.activeElement as HTMLElement, 'ArrowLeft')
    expect(container.querySelector('[role="menu"][aria-label="插件选择"]')).toBeNull()
    expect(document.activeElement).toBe(menuControl(contextMenu(container), '插件'))
    await press(document.activeElement as HTMLElement, 'Escape')
    expect(container.querySelector('[role="menu"]')).toBeNull()
    expect(document.activeElement).toBe(opener)
  })

  it('carries a plugin reference into a composer chip and clears it on removal', async () => {
    const container = await mountOverFetch(statePayload({ inputSelections: READ_SELECTIONS }))
    const root = await openContextMenu(container)
    await click(menuControl(root, '插件'))
    const plugins = menu(container, '插件选择')
    await click(menuControl(plugins, '携带插件引用 qoder-canvas'))
    expect(container.querySelector('[role="menu"]')).toBeNull()
    const chip = control(container, '移除插件 qoder-canvas')
    expect(chip).not.toBeNull()
    expect(container.textContent).toContain('qoder-canvas')
    await click(chip)
    expect(container.querySelector('button[aria-label="移除插件 qoder-canvas"]')).toBeNull()
  })
})

describe('QDR.O02.goal.mode.active and QDR.O02.plan.mode.active', () => {
  it('activates goal mode: the menu closes, the input focuses and the close control appears', async () => {
    const container = await mountOverFetch(statePayload())
    const input = container.querySelector<HTMLTextAreaElement>('textarea[aria-label="任务输入"]')!
    const opener = control(container, '添加上下文')
    const root = await openContextMenu(container)
    await click(menuControl(root, '目标'))
    expect(container.querySelector('[role="menu"]')).toBeNull()
    expect(document.activeElement).toBe(input)
    expect(control(container, '关闭目标模式')).not.toBeNull()
    expect(container.querySelector('button[aria-label="关闭计划模式"]')).toBeNull()
    // The observed exit is a local restore: no task was sent.
    const fetcher = vi.mocked(globalThis.fetch)
    expect(fetcher.mock.calls.some(([url]) => String(url).includes('/.sage/session/send'))).toBe(false)
    await click(control(container, '关闭目标模式'))
    expect(container.querySelector('button[aria-label="关闭目标模式"]')).toBeNull()
    expect(opener.getAttribute('aria-expanded')).toBe('false')
  })

  it('activates plan mode and the two modes are mutually exclusive', async () => {
    const container = await mountOverFetch(statePayload())
    const root = await openContextMenu(container)
    await click(menuControl(root, '目标'))
    expect(control(container, '关闭目标模式')).not.toBeNull()
    const rootAgain = await openContextMenu(container)
    await click(menuControl(rootAgain, '计划'))
    expect(control(container, '关闭计划模式')).not.toBeNull()
    expect(container.querySelector('button[aria-label="关闭目标模式"]')).toBeNull()
    await click(control(container, '关闭计划模式'))
    expect(container.querySelector('button[aria-label="关闭计划模式"]')).toBeNull()
  })

  it('exits plan mode without sending and keeps the draft', async () => {
    const container = await mountOverFetch(statePayload())
    const input = container.querySelector<HTMLTextAreaElement>('textarea[aria-label="任务输入"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, '计划一段复盘')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const root = await openContextMenu(container)
    await click(menuControl(root, '计划'))
    await click(control(container, '关闭计划模式'))
    expect(container.querySelector('button[aria-label="关闭计划模式"]')).toBeNull()
    expect(input.value).toBe('计划一段复盘')
    expect(vi.mocked(globalThis.fetch).mock.calls.some(([url]) => String(url).includes('/.sage/session/send'))).toBe(false)
  })

  it('consumes the sessionPlanMode projection on goal and plan chips with read vs unavailable negative control', async () => {
    const readContainer = await mountOverFetch(statePayload({
      sessionPlanMode: { state: 'read', reason: null, active: true, pending: false },
    }))
    let root = await openContextMenu(readContainer)
    await click(menuControl(root, '目标'))
    const goalChip = readContainer.querySelector('span[aria-label="目标模式已开启"]')
    expect(goalChip?.getAttribute('data-plan-mode-state')).toBe('read')
    expect(goalChip?.textContent).toContain('已同步')

    root = await openContextMenu(readContainer)
    await click(menuControl(root, '计划'))
    const planChip = readContainer.querySelector('span[aria-label="计划模式已开启"]')
    expect(planChip?.getAttribute('data-plan-mode-state')).toBe('read')
    expect(planChip?.textContent).toContain('已同步')

    // Negative control: unavailable sessionPlanMode renders the named reason instead of 已同步
    const unavailableContainer = await mountOverFetch(statePayload({
      sessionPlanMode: { state: 'unavailable', reason: 'plan-mode-provider-unavailable', active: null, pending: false },
    }))
    root = await openContextMenu(unavailableContainer)
    await click(menuControl(root, '目标'))
    const unavailChip = unavailableContainer.querySelector('span[aria-label="目标模式已开启"]')
    expect(unavailChip?.getAttribute('data-plan-mode-state')).toBe('unavailable')
    expect(unavailChip?.textContent).toContain('plan-mode-provider-unavailable')
    expect(unavailChip?.textContent).not.toContain('已同步')
  })
})

describe('QDR.O02.sites.templates.open', () => {
  it('opens the panel with the observed six tabs and the site chip, and focuses the input', async () => {
    const container = await mountOverFetch(statePayload())
    const input = container.querySelector<HTMLTextAreaElement>('textarea[aria-label="任务输入"]')!
    const root = await openContextMenu(container)
    await click(menuControl(root, '站点'))
    expect(container.querySelector('[role="menu"]')).toBeNull()
    expect(document.activeElement).toBe(input)
    expect(container.querySelector('section[aria-label="站点起步模板"]')).not.toBeNull()
    expect(container.textContent).toContain('站点起步模板')
    const tabs = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tablist"][aria-label="站点模板分类"] [role="tab"]'))
    expect(tabs.map((tab) => tab.textContent)).toEqual(['落地页', '作品集', '博客与内容', '数据看板', '内部工具', '其他'])
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true')
    expect(container.textContent).toContain('数字粒子')
    expect(control(container, '展开站点模板')).not.toBeNull()
    expect(control(container, '移除站点')).not.toBeNull()
  })

  it('collapses to the chip, reopens from the chip, and removes both on 移除站点', async () => {
    const container = await mountOverFetch(statePayload())
    const root = await openContextMenu(container)
    await click(menuControl(root, '站点'))
    await click(control(container, '收起模板'))
    expect(container.querySelector('section[aria-label="站点起步模板"]')).toBeNull()
    // Collapsing keeps the chip; the chip reopens the panel.
    const expand = control(container, '展开站点模板')
    expect(expand.getAttribute('aria-expanded')).toBe('false')
    await click(expand)
    expect(container.querySelector('section[aria-label="站点起步模板"]')).not.toBeNull()
    expect(expand.getAttribute('aria-expanded')).toBe('true')
    // Escape inside the panel is the prototype's collapse path; the chip stays.
    await press(container.querySelector('section[aria-label="站点起步模板"]')!, 'Escape')
    expect(container.querySelector('section[aria-label="站点起步模板"]')).toBeNull()
    expect(control(container, '展开站点模板')).not.toBeNull()
    await click(control(container, '移除站点'))
    expect(container.querySelector('button[aria-label="展开站点模板"]')).toBeNull()
    expect(container.querySelector('button[aria-label="移除站点"]')).toBeNull()
    expect(container.querySelector('section[aria-label="站点起步模板"]')).toBeNull()
  })

  it('consumes the siteTemplates projection: entries when read, the reason when unavailable', async () => {
    const read = await mountOverFetch(statePayload({ siteTemplates: CATALOG_READ }))
    let root = await openContextMenu(read)
    await click(menuControl(root, '站点'))
    expect(read.textContent).toContain('Orbit')
    expect(read.textContent).toContain('builtin · 1.0.0')

    const unavailable = await mountOverFetch(statePayload({ siteTemplates: { state: 'unavailable', reason: 'site-templates-provider-unavailable', entries: [] } }))
    root = await openContextMenu(unavailable)
    await click(menuControl(root, '站点'))
    expect(unavailable.textContent).toContain('起步模板目录未接通（site-templates-provider-unavailable）')
  })

  it('shows the honest not-collected note for an unobserved category', async () => {
    const container = await mountOverFetch(statePayload())
    const root = await openContextMenu(container)
    await click(menuControl(root, '站点'))
    const portfolio = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find((tab) => tab.textContent === '作品集')
    expect(portfolio).not.toBeNull()
    await click(portfolio!)
    expect(container.querySelector('[role="tabpanel"]')?.textContent).toContain('「作品集」分类的模板内容尚未采集')
  })
})
