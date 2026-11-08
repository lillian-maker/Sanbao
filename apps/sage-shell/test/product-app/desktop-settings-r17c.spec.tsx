/** @vitest-environment jsdom */
/** R17-C (wave C, QDR.P06) / wave voice: the 快捷键 and 语音 pages — observed structure verbatim,
 *  the REAL local shortcut search (QB18-01/02), the modal shell (QB18-04 / QB19-02) and the word
 *  draft (QB19-03, including its observed enable/disable dynamics). The shortcuts stay local;
 *  the voice word draft saves through the supplied settings controller (POST /.sage/settings). */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GENERAL_SETTINGS_DEFAULTS } from '../../src/appservice/contracts.js'
import { DesktopSettingsView, readGeneralToggle } from '../../src/product/app/desktop/settings-view.js'
import type { DevicePreferencesController } from '../../src/product/app/desktop/device-preferences.js'
import { createSettingsController, type SettingsController, type SettingsRead } from '../../src/product/app/desktop/settings-controller.js'

const originalActEnvironment = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT
const cleanups: Array<() => void> = []

beforeEach(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true })

afterEach(() => {
  let cleanup = cleanups.pop()
  while (cleanup !== undefined) {
    cleanup()
    cleanup = cleanups.pop()
  }
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = originalActEnvironment
})

const unavailablePreferences = { kind: 'unavailable' as const, code: null }
const inertController: DevicePreferencesController = {
  snapshot: () => ({ read: unavailablePreferences, saving: false, lastSave: 'idle' }),
  subscribe: () => () => undefined,
  refresh: async () => unavailablePreferences,
  save: async () => ({ outcome: 'refused', read: unavailablePreferences }),
}

function mount(options: {
  readonly settings?: SettingsController
  readonly onNavigatePage?: (page: '扩展' | '工作区' | '运行模式') => void
} = {}) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => {
    root.render(createElement(DesktopSettingsView, {
      controller: inertController,
      ...(options.settings === undefined ? {} : { settings: options.settings }),
      ...(options.onNavigatePage === undefined ? {} : { onNavigatePage: options.onNavigatePage }),
    }))
  })
  cleanups.push(() => { act(() => { root.unmount() }); container.remove() })
  return { container }
}

function button(container: HTMLElement, label: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll('button')).find(item =>
    (item.getAttribute('aria-label') ?? item.textContent?.trim()) === label)
  expect(found, `button: ${label}`).toBeDefined()
  return found!
}

function click(element: HTMLElement): void {
  act(() => { element.click() })
}

function typeInto(input: HTMLInputElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  act(() => { input.dispatchEvent(new Event('input', { bubbles: true })) })
}

describe('R17-C: the shortcuts page (QDR.P06.settings.shortcuts)', () => {
  it('reproduces the five observed groups and filters over command or description', () => {
    const { container } = mount()
    click(button(container, '设置项 快捷键'))
    const pane = container.querySelector('[aria-label="快捷键"]')!
    for (const group of ['输入', '导航', '任务', '语音', '系统']) {
      expect(pane.querySelector(`[aria-label="${group}"]`), group).not.toBeNull()
    }
    expect(pane.querySelectorAll('.settings-observed-row')).toHaveLength(16)
    expect(pane.textContent).toContain('共 16 条观测命令，0 个已自定义')
    expect(pane.textContent).toContain('发送消息')

    // The real local search: '语音' narrows to the four voice commands (QB18-01).
    const search = pane.querySelector<HTMLInputElement>('input[aria-label="搜索快捷键"]')!
    typeInto(search, '语音')
    expect(pane.querySelectorAll('.settings-observed-row')).toHaveLength(4)
    expect(pane.querySelector('[aria-label="导航"]')).toBeNull()
    expect(pane.textContent).toContain('实时语音快捷键')

    // The no-match copy and the clear-restores behaviour (QB18-02).
    typeInto(search, 'sanbao-fixture-no-match')
    expect(pane.querySelectorAll('.settings-observed-row')).toHaveLength(0)
    expect(pane.textContent).toContain('没有找到包含“sanbao-fixture-no-match”的命令、说明或组合键。')
    click(button(pane, '清空搜索'))
    expect(pane.querySelectorAll('.settings-observed-row')).toHaveLength(16)
  })

  it('opens the observed edit-modal shell from a pencil and cancels back', () => {
    const { container } = mount()
    click(button(container, '设置项 快捷键'))
    const pane = container.querySelector('[aria-label="快捷键"]')!
    // The 发送消息 row has no pencil in this build (its observed interaction is the combo menu).
    expect(Array.from(pane.querySelectorAll('button')).some(item => item.getAttribute('aria-label') === '修改 发送消息 快捷键')).toBe(false)
    click(button(pane, '修改 设置 快捷键'))
    const modal = container.querySelector('[role="dialog"]')!
    expect(modal.getAttribute('aria-label')).toBe('修改“设置”快捷键')
    expect(modal.textContent).toContain('按下包含 ⌘/Ctrl、⌃ 或 Option/Alt 的新组合键。Escape 可取消修改。')
    expect(modal.textContent).toContain('录制与保存未接线')
    expect(button(modal as HTMLElement, '按下新快捷键').disabled).toBe(true)
    expect(button(modal as HTMLElement, '保存快捷键').disabled).toBe(true)
    click(button(modal as HTMLElement, '取消修改'))
    expect(container.querySelector('[role="dialog"]')).toBeNull()
  })

  it('opens the 发送消息 combobox menu with Enter and ⌘ Enter and closes on Escape restoring Enter (QDR.P06.settings.shortcuts.send-menu.open)', () => {
    const { container } = mount()
    click(button(container, '设置项 快捷键'))
    const pane = container.querySelector('[aria-label="快捷键"]')!
    const trigger = pane.querySelector<HTMLButtonElement>('#settings-shortcuts-send-trigger')!
    expect(trigger).not.toBeNull()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(trigger.textContent).toContain('Enter')

    click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    const listbox = pane.querySelector<HTMLElement>('#settings-shortcuts-send-options[role="listbox"]')!
    expect(listbox).not.toBeNull()
    const options = Array.from(listbox.querySelectorAll<HTMLButtonElement>('[role="option"]'))
    expect(options.map((item) => item.querySelector('span')?.textContent?.trim())).toEqual(['Enter', '⌘ Enter'])
    expect(options[0]!.getAttribute('aria-selected')).toBe('true')
    expect(options[1]!.getAttribute('aria-selected')).toBe('false')

    act(() => {
      listbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(pane.querySelector('#settings-shortcuts-send-options')).toBeNull()
    expect(trigger.textContent).toContain('Enter')
  })
})

describe('R17-C: the voice page (QDR.P06.settings.voice)', () => {
  it('reproduces the four groups with the modal shell and the honest word draft without a controller', () => {
    const { container } = mount()
    click(button(container, '设置项 语音'))
    const pane = container.querySelector('[aria-label="语音"]')!
    for (const group of ['通用', '语音输入', '实时语音', '录音纪要']) {
      expect(pane.querySelector(`[aria-label="${group}"]`), group).not.toBeNull()
    }
    expect(pane.querySelectorAll('.settings-observed-row')).toHaveLength(13)
    expect(pane.textContent).toContain('常用词纠正')
    expect(pane.textContent).toContain('录音纪要最长时长') // guard against mis-slicing the group table
    expect(pane.textContent).toContain('未接线')

    // The 实时语音快捷键 pencil opens the observed modal shell (QB19-02).
    click(button(pane, '修改 实时语音快捷键 快捷键'))
    expect(container.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('修改“实时语音快捷键”快捷键')
    click(button(container, '取消修改'))
    expect(container.querySelector('[role="dialog"]')).toBeNull()

    // Display-only consumers keep the honest disabled state: the draft still takes local input,
    // but 添加 stays disabled and nothing is added or persisted (QB19-03).
    const draft = pane.querySelector<HTMLInputElement>('input[aria-label="添加词汇"]')!
    typeInto(draft, 'sanbao-fixture')
    expect(draft.value).toBe('sanbao-fixture')
    expect(button(pane, '添加词汇按钮').disabled).toBe(true)
    typeInto(draft, '')
    expect(pane.querySelectorAll('.settings-observed-row')).toHaveLength(13)
  })

  it('reads the voice family on open and saves the draft word through the settings controller', async () => {
    const read: SettingsRead = {
      kind: 'read',
      value: { correctionWords: ['已有词'], general: GENERAL_SETTINGS_DEFAULTS },
      savedAt: '2026-10-21T00:00:00.000Z',
    }
    const refresh = vi.fn(async () => read)
    const save = vi.fn(async () => ({ outcome: 'saved' as const, read }))
    const controller: SettingsController = {
      snapshot: () => ({ read, saving: false, lastSave: 'idle' }),
      subscribe: () => () => undefined,
      refresh,
      save,
    }
    const { container } = mount({ settings: controller })
    click(button(container, '设置项 语音'))
    // Opening the entry reads the family through the route-backed controller (voice.entry/default).
    expect(refresh).toHaveBeenCalledTimes(1)

    const pane = container.querySelector('[aria-label="语音"]')!
    expect(pane.textContent).toContain('常用词草稿由本机设置保存')

    // The observed draft dynamics (QB19-03): 输入后添加按钮可用; 清空后重新禁用.
    const draft = pane.querySelector<HTMLInputElement>('input[aria-label="添加词汇"]')!
    expect(button(pane, '添加词汇按钮').disabled).toBe(true)
    typeInto(draft, 'sanbao-fixture')
    expect(button(pane, '添加词汇按钮').disabled).toBe(false)
    click(button(pane, '添加词汇按钮'))
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })

    // The word is appended to the stored list through the settings route, then the draft clears.
    expect(save).toHaveBeenCalledWith({ correctionWords: ['已有词', 'sanbao-fixture'] })
    expect(draft.value).toBe('')
    expect(button(pane, '添加词汇按钮').disabled).toBe(true)
    expect(pane.textContent).toContain('已保存到本机设置')
  })

  it('refuses to add a word when the stored list could not be read', async () => {
    // `correctionWords` is a whole-list replacement key: sending a list built from an unread
    // family would persist ONLY the new word and delete every existing one. So an unread family
    // must not open the add path at all — the read failure must not become data loss.
    const read: SettingsRead = { kind: 'unavailable', code: 'settings-unavailable' }
    const save = vi.fn(async () => ({ outcome: 'saved' as const, read }))
    const controller: SettingsController = {
      snapshot: () => ({ read, saving: false, lastSave: 'idle' }),
      subscribe: () => () => undefined,
      refresh: vi.fn(async () => read),
      save,
    }
    const { container } = mount({ settings: controller })
    click(button(container, '设置项 语音'))

    const pane = container.querySelector('[aria-label="语音"]')!
    const draft = pane.querySelector<HTMLInputElement>('input[aria-label="添加词汇"]')!
    typeInto(draft, 'should-not-be-saved')
    // Typing is still allowed (the input is not the hazard); the ADD is what must stay closed.
    expect(button(pane, '添加词汇按钮').disabled).toBe(true)
    click(button(pane, '添加词汇按钮'))
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })
    expect(save).not.toHaveBeenCalled()
  })

  it('opens and closes the four voice dropdown menus (tone, speed, duration, input-device) with real fetch-driven settings controller and negative control (QDR.P06.settings.voice.tone.open / speed.open / duration.open / input-device.open)', async () => {
    let storedVoice: Record<string, unknown> = {
      inputDevice: 'auto',
      correctionWords: ['已有词'],
      speakVoice: 'Amy',
      speakSpeed: 'normal',
      recordingMaxMinutes: 5,
    }
    const calls: Array<{ method: string; body: unknown }> = []
    const fetcher: typeof fetch = vi.fn(async (_input, init) => {
      const method = init?.method ?? 'GET'
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null
      calls.push({ method, body })
      if (method === 'POST' && body !== null && typeof body === 'object') {
        const patch = (body as { patch?: Record<string, unknown> }).patch ?? {}
        storedVoice = { ...storedVoice, ...patch }
        return Response.json({ state: 'saved', savedAt: '2026-10-25T00:00:00.000Z' })
      }
      return Response.json({
        state: 'read',
        savedAt: '2026-10-25T00:00:00.000Z',
        families: { voice: storedVoice, general: GENERAL_SETTINGS_DEFAULTS },
      })
    })
    const controller = createSettingsController({ fetcher })
    const { container } = mount({ settings: controller })
    await act(async () => {
      click(button(container, '设置项 语音'))
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    const pane = container.querySelector('[aria-label="语音"]')!

    // 1. QDR.P06.settings.voice.tone.open (7 voices, Amy selected, Escape closes)
    const toneTrigger = pane.querySelector<HTMLButtonElement>('#voice-tone-trigger')!
    expect(toneTrigger.textContent).toContain('Amy')
    click(toneTrigger)
    const toneMenu = pane.querySelector<HTMLElement>('#voice-tone-options[role="listbox"]')!
    expect(toneMenu).not.toBeNull()
    const toneOptions = Array.from(toneMenu.querySelectorAll<HTMLButtonElement>('[role="option"]'))
    expect(toneOptions.map((item) => item.querySelector('span')?.textContent?.trim())).toEqual([
      'Amy', 'Siqi Liu （刘思齐）', 'Evan', 'Anna Su', 'Anna', 'Lily', 'Lufeng',
    ])
    expect(toneOptions[0]!.getAttribute('aria-selected')).toBe('true')
    act(() => { toneMenu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(pane.querySelector('#voice-tone-options')).toBeNull()
    expect(toneTrigger.textContent).toContain('Amy')

    // 2. QDR.P06.settings.voice.speed.open (3 speeds, 正常 selected, Escape closes)
    const speedTrigger = pane.querySelector<HTMLButtonElement>('#voice-speed-trigger')!
    expect(speedTrigger.textContent).toContain('正常')
    click(speedTrigger)
    const speedMenu = pane.querySelector<HTMLElement>('#voice-speed-options[role="listbox"]')!
    expect(speedMenu).not.toBeNull()
    const speedOptions = Array.from(speedMenu.querySelectorAll<HTMLButtonElement>('[role="option"]'))
    expect(speedOptions.map((item) => item.querySelector('span')?.textContent?.trim())).toEqual(['慢速', '正常', '快速'])
    expect(speedOptions[1]!.getAttribute('aria-selected')).toBe('true')
    act(() => { speedMenu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(pane.querySelector('#voice-speed-options')).toBeNull()
    expect(speedTrigger.textContent).toContain('正常')

    // 3. QDR.P06.settings.voice.duration.open (3 durations, 5 分钟 selected, upward menu, Escape closes)
    const durationTrigger = pane.querySelector<HTMLButtonElement>('#voice-duration-trigger')!
    expect(durationTrigger.textContent).toContain('5 分钟')
    click(durationTrigger)
    const durationMenu = pane.querySelector<HTMLElement>('#voice-duration-options[role="listbox"]')!
    expect(durationMenu).not.toBeNull()
    expect(durationMenu.classList.contains('settings-voice-options-up')).toBe(true)
    const durationOptions = Array.from(durationMenu.querySelectorAll<HTMLButtonElement>('[role="option"]'))
    expect(durationOptions.map((item) => item.querySelector('span')?.textContent?.trim())).toEqual(['5 分钟', '7 分钟', '10 分钟'])
    expect(durationOptions[0]!.getAttribute('aria-selected')).toBe('true')
    act(() => { durationMenu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(pane.querySelector('#voice-duration-options')).toBeNull()
    expect(durationTrigger.textContent).toContain('5 分钟')

    // 4. QDR.P06.settings.voice.input-device.open (3 devices, 自动 selected, Escape closes)
    const deviceTrigger = pane.querySelector<HTMLButtonElement>('#voice-input-device-trigger')!
    expect(deviceTrigger.textContent).toContain('自动')
    click(deviceTrigger)
    const deviceMenu = pane.querySelector<HTMLElement>('#voice-input-device-options[role="listbox"]')!
    expect(deviceMenu).not.toBeNull()
    const deviceOptions = Array.from(deviceMenu.querySelectorAll<HTMLButtonElement>('[role="option"]'))
    expect(deviceOptions.map((item) => item.querySelector('span')?.textContent?.trim())).toEqual([
      '自动', 'Default - MacBook Pro麦克风 (Built-in)', 'MacBook Pro麦克风 (Built-in)',
    ])
    expect(deviceOptions[0]!.getAttribute('aria-selected')).toBe('true')
    act(() => { deviceMenu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(pane.querySelector('#voice-input-device-options')).toBeNull()
    expect(deviceTrigger.textContent).toContain('自动')

    // Positive + negative control on route-driven values: selecting Evan updates via POST + authoritative GET
    click(toneTrigger)
    const evanOption = Array.from(pane.querySelectorAll<HTMLButtonElement>('#voice-tone-options [role="option"]'))
      .find((item) => item.querySelector('span')?.textContent?.trim() === 'Evan')!
    await act(async () => {
      evanOption.click()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(calls.some((call) => call.method === 'POST')).toBe(true)
    expect(toneTrigger.textContent).toContain('Evan')
    expect(toneTrigger.textContent).not.toContain('Amy')
  })

  it('wires voice boolean switches, word chip removal, realtime shortcut save, shortcut recording, and observed pane controls when settings controller is supplied', async () => {
    const read: SettingsRead = {
      kind: 'read',
      value: {
        correctionWords: ['词汇A', '词汇B'],
        general: GENERAL_SETTINGS_DEFAULTS,
        // R6: the controller read carries the shortcuts family, so a fake must too.
        shortcuts: { bindings: [] },
        dictationEnabled: false,
        realtimeShortcut: '',
      },
      savedAt: '2026-10-28T00:00:00.000Z',
    }
    const save = vi.fn(async () => ({ outcome: 'saved' as const, read }))
    const controller: SettingsController = {
      snapshot: () => ({ read, saving: false, lastSave: 'idle' }),
      subscribe: (listener) => { listener({ read, saving: false, lastSave: 'idle' }); return () => undefined },
      refresh: vi.fn(async () => read),
      save,
    }
    const onNavigatePage = vi.fn()
    const { container } = mount({ settings: controller, onNavigatePage })

    // 1. Voice boolean switches & word chip removal & realtimeShortcut modal save
    click(button(container, '设置项 语音'))
    const voicePane = container.querySelector('[aria-label="语音"]')!
    expect(voicePane.querySelectorAll('[role="switch"]')).toHaveLength(6)
    click(button(voicePane as HTMLElement, '切换 语音输入 语音输入'))
    expect(save).toHaveBeenCalledWith({ dictationEnabled: true })

    click(button(voicePane as HTMLElement, '移除词汇 词汇A'))
    expect(save).toHaveBeenCalledWith({ correctionWords: ['词汇B'] })

    click(button(voicePane as HTMLElement, '修改 实时语音快捷键 快捷键'))
    const voiceModal = container.querySelector('[role="dialog"]')!
    act(() => {
      voiceModal.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', metaKey: true, shiftKey: true, bubbles: true }))
    })
    click(button(voiceModal as HTMLElement, '保存快捷键'))
    expect(save).toHaveBeenCalledWith({ realtimeShortcut: '⌘ + Shift + V' })

    // 2. Shortcuts pane custom shortcut recording
    click(button(container, '设置项 快捷键'))
    const shortcutsPane = container.querySelector('[aria-label="快捷键"]')!
    click(button(shortcutsPane as HTMLElement, '修改 设置 快捷键'))
    const scModal = container.querySelector('[role="dialog"]')!
    act(() => {
      scModal.dispatchEvent(new KeyboardEvent('keydown', { key: ',', metaKey: true, bubbles: true }))
    })
    click(button(scModal as HTMLElement, '保存快捷键'))
    expect(shortcutsPane.textContent).toContain('快捷键：⌘ + ,')
    expect(shortcutsPane.textContent).toContain('1 个已自定义（本机保存）')

    // 3. General pane local switch & Extensions / Archived jump actions
    click(button(container, '设置项 常规'))
    const generalPane = container.querySelector('[aria-label="常规"]')!
    const sw = button(generalPane as HTMLElement, '切换 任务与工具 提示建议')
    // B2-7: generalToggleValue unifies settings & session defaults (提示建议 defaults to true)
    expect(sw.getAttribute('aria-checked')).toBe('true')
    expect(generalPane.querySelectorAll('[role="switch"]')).toHaveLength(5)
    click(sw)
    expect(sw.getAttribute('aria-checked')).toBe('false')
    expect(readGeneralToggle('提示建议', true)).toBe(false)
    click(sw)
    expect(sw.getAttribute('aria-checked')).toBe('true')
    expect(readGeneralToggle('提示建议', false)).toBe(true)

    // B2-6: unwired observed panes render 0 switches and no 本机保存 copy. Q3-22 deleted the
    // 模式配置 pane, so 连接 carries this assertion (it is a leaf read with no writable control).
    click(button(container, '设置项 连接'))
    const unwiredPane = container.querySelector('[aria-label="连接"]')!
    expect(unwiredPane.querySelectorAll('[role="switch"]')).toHaveLength(0)
    expect(unwiredPane.textContent).not.toContain('本机保存')

    click(button(container, '设置项 扩展管理'))
    click(button(container, '前往扩展页'))
    expect(onNavigatePage).toHaveBeenCalledWith('扩展')

    click(button(container, '设置项 已归档'))
    click(button(container, '前往工作区事项管理'))
    expect(onNavigatePage).toHaveBeenCalledWith('工作区')
  })
})
