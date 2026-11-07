/** @vitest-environment jsdom */
/**
 * The remaining settings entries (QDR.P06.settings.*.entry, 21 rows).
 *
 * Every entry is reached through the real navigation — the same button a user clicks — and each
 * pane must render its observed heading plus an honest state: either a real structure pane, or
 * the supplemental observed-shell with the "不保存任何设置" note. This spec pins per-entry
 * behaviour so the row's evidence is about what the pane does, not about the file existing.
 */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { DesktopSettingsView } from '../../src/product/app/desktop/settings-view.js'
import type { DevicePreferencesController } from '../../src/product/app/desktop/device-preferences.js'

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

function mount() {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => { root.render(createElement(DesktopSettingsView, { controller: inertController })) })
  cleanups.push(() => { act(() => { root.unmount() }); container.remove() })
  return container
}

function navEntry(container: HTMLElement, label: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll('button'))
    .find((item) => item.getAttribute('aria-label') === `设置项 ${label}`)
  if (found === undefined) throw new Error(`missing settings entry: ${label}`)
  return found as HTMLButtonElement
}

function openPane(container: HTMLElement, label: string): HTMLElement {
  act(() => { navEntry(container, label).click() })
  const current = container.querySelector('[aria-current="page"]')
  if (current === null) throw new Error(`no current entry after opening ${label}`)
  return container.querySelector('.settings-pane') as HTMLElement
}

/**
 * label -> the heading the pane must render, and the honest statement it must carry.
 *
 * Three panes do not use the generic "不保存任何设置" sentence: 数据导入 and 扩展管理 state
 * their own scope (import does not sync; extensions are managed on the sidebar page), and
 * 已归档's heading is the shorter "已归档". Asserting the generic sentence there would have
 * forced the implementation to change its honest copy to match a test — the wrong direction.
 */
const PANES: ReadonlyArray<{ label: string, heading: string, honest: string | null }> = [
  { label: '常规', heading: '常规', honest: '不保存任何设置' },
  { label: '模式配置', heading: '模式配置', honest: '不保存任何设置' },
  { label: '任务监控', heading: '任务监控', honest: '不保存任何设置' },
  { label: '快捷键', heading: '快捷键', honest: null },
  { label: '语音', heading: '语音', honest: null },
  { label: '桌面宠物', heading: '桌面宠物', honest: '不保存任何设置' },
  { label: '记忆', heading: '记忆', honest: '不保存任何设置' },
  { label: '数据导入', heading: '数据导入', honest: '不建立自动同步' },
  { label: '扩展管理', heading: '扩展管理', honest: '此处只登记设置入口' },
  { label: '钩子', heading: '钩子', honest: '不保存任何设置' },
  { label: '电脑操控', heading: '电脑操控', honest: '不保存任何设置' },
  { label: '移动端', heading: '移动端', honest: null },
  { label: 'Git', heading: 'Git', honest: '不保存任何设置' },
  { label: 'Worktrees', heading: 'Worktrees', honest: '不保存任何设置' },
  { label: '工作区索引', heading: '工作区索引', honest: '不保存任何设置' },
  { label: '连接', heading: '连接', honest: '不保存任何设置' },
  { label: '安全', heading: '安全', honest: null },
  { label: '已归档', heading: '已归档', honest: '不保存任何设置' },
  { label: '实验功能', heading: '实验功能', honest: '不保存任何设置' },
  { label: '网络', heading: '网络', honest: '不保存任何设置' },
  { label: 'QQQ 游乐场', heading: 'QQQ 游乐场', honest: '不保存任何设置' },
]

describe('every settings entry opens its own pane (QDR.P06.settings.*.entry)', () => {
  for (const pane of PANES) {
    it(`opens ${pane.label} and renders ${pane.heading} honestly`, () => {
      const container = mount()
      const region = openPane(container, pane.label)
      expect(navEntry(container, pane.label).getAttribute('aria-current')).toBe('page')
      // The pane shows its own heading — not a neighbouring pane's.
      const heading = region.querySelector('h1, h2')
      expect(heading?.textContent).toBe(pane.heading)
      if (pane.honest !== null) {
        // The honest negative for observed-only shells: each states its own scope rather than
        // presenting live controls that would write nothing.
        expect(region.textContent).toContain(pane.honest)
      }
      // No pane fabricates a stored value or a credential.
      expect(region.innerHTML).not.toMatch(/api[_-]?key/iu)
      expect(region.textContent).not.toMatch(/Bearer\s/iu)
    })
  }

  // ADR-0438 B2 added 通知 and 帮助与诊断 (24 -> 26); B5 added the four 企业管理 panes (26 -> 30).
  it('lists exactly the thirty entries the navigation declares', () => {
    const container = mount()
    const nav = container.querySelector('[aria-label="设置导航"]') as HTMLElement
    expect(nav.querySelectorAll('li button')).toHaveLength(30)
  })

  it('marks exactly one entry as current at a time', () => {
    const container = mount()
    const countCurrent = () => container.querySelectorAll('[aria-current="page"]').length
    expect(countCurrent()).toBe(1)
    for (const pane of PANES.slice(0, 6)) {
      openPane(container, pane.label)
      expect(countCurrent(), pane.label).toBe(1)
    }
  })
})
