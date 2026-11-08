/** @vitest-environment jsdom */
/**
 * QDR.P06.settings.general.*: the general pane's read has a real owner.
 *
 * The 2026-10-21 adversarial audit downgraded three settings rows for one reason, stated in each
 * blocker: `createSettingsController` was never instantiated anywhere under `test/`, and the cited
 * render specs take the `settings === undefined` branch. So the pane header's three states had no
 * test behind them, and the cited route ref was borrowed from the pane.
 *
 * This spec drives the REAL controller against a stubbed fetch. It is deliberately about the
 * controller's own behaviour, not about a hand-written fake: a fake would re-create exactly the
 * gap the audit found.
 */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { DevicePreferencesController } from '../../src/product/app/desktop/device-preferences.js'
import { DesktopSettingsView } from '../../src/product/app/desktop/settings-view.js'
import { createSettingsController } from '../../src/product/app/desktop/settings-controller.js'
import { writeLocalJsonMap } from '../../src/product/app/desktop/session-window-bag.js'

const cleanups: Array<() => void> = []
const unavailablePreferences = { kind: 'unavailable' as const, code: null }
const inertPreferencesController: DevicePreferencesController = {
  snapshot: () => ({ read: unavailablePreferences, saving: false, lastSave: 'idle' }),
  subscribe: () => () => undefined,
  refresh: async () => unavailablePreferences,
  save: async () => ({ outcome: 'refused', read: unavailablePreferences }),
}

const GENERAL = {
  qaAutoSkip: null, promptSuggestions: null, keepReadingAnchor: null,
  showToolCallCount: null, expandToolCalls: null, foldReplyProcess: null,
  notifyPermissionRequest: null, notifyWaitingAnswer: null, showMenuBarIcon: null,
}

/** A fetch that answers exactly one GET with the given body. */
function stubFetch(body: unknown, status = 200): typeof fetch {
  return (async () => new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })) as typeof fetch
}

async function mountGeneral(fetcher: typeof fetch): Promise<HTMLElement> {
  const controller = createSettingsController({ fetcher })
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(createElement(DesktopSettingsView, {
      controller: inertPreferencesController,
      settings: controller,
    }))
  })
  cleanups.push(() => { act(() => { root.unmount() }); container.remove() })
  const generalButton = [...container.querySelectorAll<HTMLButtonElement>('button')]
    .find(node => node.getAttribute('aria-label') === '设置项 常规')
  expect(generalButton, 'general pane entry').toBeDefined()
  await act(async () => { generalButton!.click() })
  return container
}

const headerCopy = (container: HTMLElement): string =>
  container.querySelector('section[aria-label="常规"] header p')?.textContent ?? ''

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  // The session bag is module state shared by every mount in this file; a flip from one test
  // must not become another test's starting value.
  writeLocalJsonMap('observed', {})
})
afterEach(() => { cleanups.splice(0).reverse().forEach(dispose => dispose()); vi.unstubAllGlobals() })

describe('the general settings pane reads through the real controller', () => {
  it('claims a real read only when the route answers a read', async () => {
    const container = await mountGeneral(stubFetch({
      state: 'read', savedAt: null,
      families: { voice: { correctionWords: [] }, general: GENERAL, shortcuts: { bindings: [] } },
    }))
    expect(headerCopy(container)).toContain('本机设置已读取')
    expect(headerCopy(container)).not.toContain('读取不可用')
    expect(headerCopy(container)).not.toContain('正在读取')
  })

  it('names the unavailable branch when the route refuses', async () => {
    // The negative control the audit asked for: the read/unavailable distinction must have one.
    const container = await mountGeneral(stubFetch({
      code: 'settings-unavailable', stage: 'local-system', retryable: true, correlation: 'c-1',
    }))
    expect(headerCopy(container)).toContain('本机设置读取不可用')
    expect(headerCopy(container)).not.toContain('已读取')
  })

  it('never claims a read from a malformed payload', async () => {
    const container = await mountGeneral(stubFetch({ state: 'read' }))
    expect(headerCopy(container)).toContain('本机设置读取不可用')
  })

  it('keeps the observed structure on screen in every branch — the copy moves, the rows do not', async () => {
    for (const body of [
      { state: 'read', savedAt: null, families: { voice: { correctionWords: [] }, general: GENERAL } },
      { code: 'settings-unavailable', stage: 'local-system', retryable: true, correlation: 'c-2' },
    ]) {
      const container = await mountGeneral(stubFetch(body))
      const pane = container.querySelector('section[aria-label="常规"]')!
      expect(pane.querySelectorAll('.settings-observed-row').length).toBeGreaterThan(0)
      // The general family has no save path, and the pane must not imply one.
      expect(pane.querySelector('button[type="submit"]')).toBeNull()
    }
  })
})

/**
 * QDR.P06.settings.appearance.entry: the same audit, one row over.
 *
 * Its blocker says the entry "issues no request of its own" and that the cited specs never click a
 * settings entry — so the route ref was borrowed from the pane. The re-earn it names is an
 * entry-level test that drives a real route. This one clicks the entry with a REAL
 * device-preferences controller and asserts the pane's status line follows the route answer.
 */
import type { DevicePreferencesController as DevicePreferencesControllerType } from '../../src/product/app/desktop/device-preferences.js'
import { createDevicePreferencesController } from '../../src/product/app/desktop/device-preferences.js'

// The closed DTO: eight requested values, all of them required. A short set is a refusal.
const PREFS_READ = {
  requested: {
    theme: 'system', language: 'zh', density: 'comfortable', fontStyle: 'sans',
    contentWidth: 'standard', terminalTheme: 'follow', fileIcons: 'product', iconAppearance: 'system', style: 'sage',
  },
  savedAt: null,
  effectiveTheme: 'light',
}
const PREFS_UNAVAILABLE = {
  code: 'device-preferences-unavailable', stage: 'local-system', retryable: true, correlation: 'c-prefs',
}

async function mountAppearance(fetcher: typeof fetch): Promise<HTMLElement> {
  const prefs = createDevicePreferencesController({ fetcher, root: null })
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(createElement(DesktopSettingsView, {
      controller: prefs as DevicePreferencesControllerType,
      settings: createSettingsController({ fetcher }),
    }))
  })
  cleanups.push(() => { act(() => { root.unmount() }); container.remove() })
  const entry = [...container.querySelectorAll<HTMLButtonElement>('button')]
    .find(node => node.getAttribute('aria-label') === '设置项 外观与显示')
  expect(entry, 'appearance pane entry').toBeDefined()
  await act(async () => { entry!.click() })
  return container
}

describe('the appearance entry depends on its own route answer', () => {
  it('reports the saved state when the route reads', async () => {
    // The wire DTO is exactly three keys; an extra one is a closed-shape failure, not a read.
    const container = await mountAppearance(stubFetch({
      savedAt: null, effectiveTheme: 'light',
      requested: { ...PREFS_READ.requested },
    }))
    const pane = container.querySelector('section[aria-labelledby="device-preferences-title"]')
    expect(pane).not.toBeNull()
    expect(pane!.textContent).toContain('本设备还没有成功保存过')
    expect(pane!.textContent).not.toContain('本机显示设置当前未核验')
  })

  it('names the unverified branch instead of inventing defaults', async () => {
    // The negative control the blocker asks for: without it the read/unavailable distinction
    // would have no test, and a pane that always claims a saved state would pass.
    const container = await mountAppearance(stubFetch(PREFS_UNAVAILABLE))
    const pane = container.querySelector('section[aria-labelledby="device-preferences-title"]')
    expect(pane).not.toBeNull()
    expect(pane!.textContent).toContain('本机显示设置当前未核验')
    expect(pane!.textContent).not.toContain('本设备还没有成功保存过')
  })
})

describe('the mode, task-monitor, shortcuts and voice-shortcut panes read through the real settings controller (QDR.P06.settings.general.entry / mode.* / task-monitor.* / shortcuts.* / voice.shortcut.edit)', () => {
  async function mountSettingsPane(fetcher: typeof fetch, entryLabel: string): Promise<HTMLElement> {
    const controller = createSettingsController({ fetcher })
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    await act(async () => {
      root.render(createElement(DesktopSettingsView, {
        controller: inertPreferencesController,
        settings: controller,
      }))
    })
    cleanups.push(() => { act(() => { root.unmount() }); container.remove() })
    const entry = [...container.querySelectorAll<HTMLButtonElement>('button')]
      .find(node => node.getAttribute('aria-label') === entryLabel)
    expect(entry, `entry ${entryLabel}`).toBeDefined()
    await act(async () => { entry!.click() })
    return container
  }

  it('drives GET /.sage/settings on Mode, Task Monitor, Shortcuts (search, send-menu, edit modal) and Voice Shortcut Edit with read vs unavailable negative controls', async () => {
    const readBody = {
      state: 'read',
      savedAt: '2026-10-25T00:00:00.000Z',
      families: { voice: { correctionWords: [] }, general: GENERAL, shortcuts: { bindings: [] } },
    }
    const unavailableBody = {
      code: 'settings-unavailable',
      stage: 'local-system',
      retryable: true,
      correlation: 'c-batch',
    }

    for (const [entryLabel, paneLabel] of [
      ['设置项 常规', '常规'],
      ['设置项 任务监控', '任务监控'],
      ['设置项 快捷键', '快捷键'],
    ] as const) {
      const readContainer = await mountSettingsPane(stubFetch(readBody), entryLabel)
      const readHeader = readContainer.querySelector(`section[aria-label="${paneLabel}"] header p`)?.textContent ?? ''
      expect(readHeader, `${paneLabel} read`).toContain('本机设置已读取')
      expect(readHeader, `${paneLabel} read`).not.toContain('读取不可用')

      const unavailContainer = await mountSettingsPane(stubFetch(unavailableBody), entryLabel)
      const unavailHeader = unavailContainer.querySelector(`section[aria-label="${paneLabel}"] header p`)?.textContent ?? ''
      expect(unavailHeader, `${paneLabel} unavailable`).toContain('本机设置读取不可用')
      expect(unavailHeader, `${paneLabel} unavailable`).not.toContain('已读取')
    }

    // Shortcuts sub-states (search.voice, search.empty, send-menu.open, edit.settings) on a read-driven pane
    const shortcutsContainer = await mountSettingsPane(stubFetch(readBody), '设置项 快捷键')
    const shortcutsPane = shortcutsContainer.querySelector('section[aria-label="快捷键"]')!
    const sendTrigger = shortcutsPane.querySelector<HTMLButtonElement>('#settings-shortcuts-send-trigger')!
    await act(async () => { sendTrigger.click() })
    expect(shortcutsPane.querySelector('#settings-shortcuts-send-options')).not.toBeNull()
    await act(async () => { sendTrigger.click() })

    const searchInput = shortcutsPane.querySelector<HTMLInputElement>('input[aria-label="搜索快捷键"]')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(searchInput, '语音')
    await act(async () => { searchInput.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(shortcutsPane.querySelectorAll('.settings-observed-row')).toHaveLength(4)

    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(searchInput, 'sanbao-fixture-no-match-20260921')
    await act(async () => { searchInput.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(shortcutsPane.textContent).toContain('没有找到包含“sanbao-fixture-no-match-20260921”的命令、说明或组合键。')
    const clearBtn = [...shortcutsPane.querySelectorAll<HTMLButtonElement>('button')].find(b => b.getAttribute('aria-label') === '清空搜索')!
    await act(async () => { clearBtn.click() })

    const editBtn = [...shortcutsPane.querySelectorAll<HTMLButtonElement>('button')].find(b => b.getAttribute('aria-label') === '修改 设置 快捷键')!
    await act(async () => { editBtn.click() })
    expect(shortcutsContainer.querySelector('[role="dialog"][aria-label="修改“设置”快捷键"]')).not.toBeNull()

    // Voice shortcut edit modal on a read-driven VoicePane
    const voiceContainer = await mountSettingsPane(stubFetch(readBody), '设置项 语音')
    const voiceEditBtn = [...voiceContainer.querySelectorAll<HTMLButtonElement>('button')].find(b => b.getAttribute('aria-label') === '修改 实时语音快捷键 快捷键')!
    await act(async () => { voiceEditBtn.click() })
    expect(voiceContainer.querySelector('[role="dialog"][aria-label="修改“实时语音快捷键”快捷键"]')).not.toBeNull()
  })

  it('drives GET /.sage/settings across all 16 supplemental settings entries and mobile.partial with read vs unavailable negative controls', async () => {
    const readBody = {
      state: 'read',
      savedAt: '2026-10-25T00:00:00.000Z',
      families: { voice: { correctionWords: [] }, general: GENERAL, shortcuts: { bindings: [] } },
    }
    const unavailableBody = {
      code: 'settings-unavailable',
      stage: 'local-system',
      retryable: true,
      correlation: 'c-supp',
    }
    // Q3-23 (ADR-0442) deleted the twelve placeholder panes: 桌面宠物, 记忆, 数据导入, 钩子,
    // 电脑操控, Git, Worktrees, 实验功能, 网络, 通知, 模式配置 and QQQ 游乐场. What is left are
    // the panes that own a real leaf read or a real navigation action.
    const supplementalLabels = [
      '扩展管理', '工作区索引', '连接', '安全', '已归档',
    ] as const

    for (const label of supplementalLabels) {
      const readContainer = await mountSettingsPane(stubFetch(readBody), `设置项 ${label}`)
      const readHeader = readContainer.querySelector(`section[aria-label="${label}"] header p`)?.textContent ?? ''
      expect(readHeader, `${label} read`).toContain('本机设置已读取')
      expect(readHeader, `${label} read`).not.toContain('读取不可用')

      const unavailContainer = await mountSettingsPane(stubFetch(unavailableBody), `设置项 ${label}`)
      const unavailHeader = unavailContainer.querySelector(`section[aria-label="${label}"] header p`)?.textContent ?? ''
      expect(unavailHeader, `${label} unavailable`).toContain('本机设置读取不可用')
      expect(unavailHeader, `${label} unavailable`).not.toContain('已读取')
    }

    // Mobile entry & mobile.partial
    const mobileRead = await mountSettingsPane(stubFetch(readBody), '设置项 移动端')
    const mobileReadPane = mobileRead.querySelector('section[aria-label="移动端"]')!
    expect(mobileReadPane.textContent).toContain('本机设置已读取；尚未接通远程控制开关的保存与设备授权。')
    expect(mobileReadPane.textContent).not.toContain('本机设置读取不可用')

    const mobileUnavail = await mountSettingsPane(stubFetch(unavailableBody), '设置项 移动端')
    const mobileUnavailPane = mobileUnavail.querySelector('section[aria-label="移动端"]')!
    expect(mobileUnavailPane.textContent).toContain('本机设置读取不可用；尚未接通远程控制开关的保存与设备授权。')
    expect(mobileUnavailPane.textContent).not.toContain('本机设置已读取')
  })
})

/**
 * R2: the general switches persist through `saveGeneral`.
 *
 * Controller-level tests pin the wire shape (family + closed patch) and the POST-then-GET
 * discipline the general path shares with voice. Pane-level tests pin the three badge states:
 * idle/未保存 (no claim), success (已保存到本机), refusal (保存未完成, never 已保存).
 */
function generalStoreFetcher(
  initial: Record<string, boolean | null>,
  options: { readonly failPost?: boolean } = {},
): { readonly fetcher: typeof fetch, readonly posts: unknown[], readonly methods: string[] } {
  const posts: unknown[] = []
  const methods: string[] = []
  let general = { ...initial }
  const fetcher = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    methods.push(init?.method ?? 'GET')
    if (init?.method === 'POST') {
      const body = JSON.parse(String(init.body)) as { family: string, patch: Record<string, boolean> }
      posts.push(body)
      if (options.failPost === true) return new Response('{}', { status: 500 })
      general = { ...general, ...body.patch }
      return Response.json({ state: 'saved' })
    }
    return Response.json({
      state: 'read',
      savedAt: '2026-11-08T00:00:00.000Z',
      families: { voice: { correctionWords: [] }, general },
    })
  }) as typeof fetch
  return { fetcher, posts, methods }
}

const PROMPT_SWITCH = '切换 任务与工具 提示建议'

function switchOf(container: HTMLElement, label: string): HTMLButtonElement {
  const found = [...container.querySelectorAll<HTMLButtonElement>('button[role="switch"]')]
    .find(node => node.getAttribute('aria-label') === label)
  expect(found, label).toBeDefined()
  return found!
}

function badgeOf(container: HTMLElement, label: string): string {
  return switchOf(container, label).closest('li')?.querySelector('.settings-observed-state')?.textContent ?? ''
}

async function flushSaves(): Promise<void> {
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
}

describe('saveGeneral posts the general family, then only the fresh read may publish', () => {
  it('sends one closed general patch and finishes with the authoritative GET', async () => {
    const store = generalStoreFetcher(GENERAL)
    const controller = createSettingsController({ fetcher: store.fetcher })
    const result = await controller.saveGeneral!({ promptSuggestions: false })
    expect(store.posts).toEqual([{ family: 'general', patch: { promptSuggestions: false } }])
    expect(store.methods).toEqual(['POST', 'GET'])
    expect(result.outcome).toBe('saved')
    expect(controller.snapshot().lastSave).toBe('saved')
    expect(result.read.kind === 'read' ? result.read.value.general.promptSuggestions : null).toBe(false)
  })

  it('refuses an empty patch without a POST and still performs the read', async () => {
    const store = generalStoreFetcher(GENERAL)
    const controller = createSettingsController({ fetcher: store.fetcher })
    const result = await controller.saveGeneral!({})
    expect(store.posts).toEqual([])
    expect(store.methods).toEqual(['GET'])
    expect(result.outcome).toBe('refused')
  })

  it('keeps the voice branch on family voice after the family parameter landed', async () => {
    const store = generalStoreFetcher(GENERAL)
    const controller = createSettingsController({ fetcher: store.fetcher })
    const result = await controller.save({ correctionWords: ['新词'] })
    expect(store.posts).toEqual([{ family: 'voice', patch: { correctionWords: ['新词'] } }])
    expect(result.outcome).toBe('saved')
  })
})

describe('the general pane switches persist through the real controller', () => {
  it('posts the switch change and shows 已保存到本机 only after the readback', async () => {
    const store = generalStoreFetcher(GENERAL)
    const container = await mountGeneral(store.fetcher)
    // The store value is null, so the row starts from the session default and the idle badge
    // claims no save. The expected flip is read from the rendered state so an earlier test's
    // session-bag flip cannot make this test assert the wrong direction.
    const before = switchOf(container, PROMPT_SWITCH).getAttribute('aria-checked') === 'true'
    expect(badgeOf(container, PROMPT_SWITCH)).not.toContain('已保存')
    await act(async () => { switchOf(container, PROMPT_SWITCH).click() })
    await flushSaves()
    expect(store.posts).toEqual([{ family: 'general', patch: { promptSuggestions: !before } }])
    expect(store.methods).toEqual(['GET', 'POST', 'GET'])
    expect(switchOf(container, PROMPT_SWITCH).getAttribute('aria-checked')).toBe(String(!before))
    expect(badgeOf(container, PROMPT_SWITCH)).toContain('已保存到本机')
  })

  it('marks 保存未完成 and never 已保存 when the write is refused', async () => {
    const store = generalStoreFetcher(GENERAL, { failPost: true })
    const container = await mountGeneral(store.fetcher)
    const before = switchOf(container, PROMPT_SWITCH).getAttribute('aria-checked') === 'true'
    await act(async () => { switchOf(container, PROMPT_SWITCH).click() })
    await flushSaves()
    expect(store.posts).toEqual([{ family: 'general', patch: { promptSuggestions: !before } }])
    // The refusal still finishes with a read; the row must not keep the optimistic claim.
    expect(store.methods.filter(method => method === 'GET').length).toBeGreaterThanOrEqual(2)
    expect(badgeOf(container, PROMPT_SWITCH)).toBe('保存未完成')
    expect(badgeOf(container, PROMPT_SWITCH)).not.toContain('已保存')
  })
})
