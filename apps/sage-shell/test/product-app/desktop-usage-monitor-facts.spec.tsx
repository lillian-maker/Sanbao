/** @vitest-environment jsdom */
/** ADR-0493 D13 (A02): the sidebar usage popover shows recorded tokens and context composition.
 *  A monitor without facts must not gain a line; the axis rows keep their own unknown wording. */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { UsageEntry } from '../../src/product/app/desktop/desktop-sidebar-shell.js'

const cleanups: Array<() => void> = []
beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })
afterEach(() => { cleanups.splice(0).reverse().forEach((dispose) => dispose()) })

function mount(monitor?: Parameters<typeof UsageEntry>[0]['monitor']): HTMLElement {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => { root.render(createElement(UsageEntry, monitor === undefined ? {} : { monitor })) })
  cleanups.push(() => { act(() => root.unmount()); container.remove() })
  return container
}

function openUsage(container: HTMLElement): HTMLElement {
  const opener = container.querySelector<HTMLButtonElement>('button[aria-label="用量"]')!
  act(() => { opener.click() })
  return container.querySelector<HTMLElement>('[role="dialog"][aria-label="用量"]')!
}

describe('sidebar usage popover with run facts (ADR-0493 D13)', () => {
  it('renders recorded tokens and context composition', () => {
    const container = mount({
      state: 'read',
      steps: { state: 'idle', observedRecords: 4 },
      usage: { uncachedInputTokens: 1200, outputTokens: 340, cacheReadTokens: 8000, cacheWriteTokens: 500, at: '2026-11-17T08:00:00.000Z' },
      contextUsage: { systemTokens: 300, toolsTokens: 200, messageTokens: 700, at: '2026-11-17T08:00:00.000Z' },
    })
    const dialog = openUsage(container)
    expect(dialog.textContent).toContain('运行监控已读（记录 4 条）')
    expect(dialog.querySelector('[aria-label="本轮 tokens"]')?.textContent).toBe('本轮 tokens：输入 1200 · 输出 340 · 缓存读 8000')
    expect(dialog.querySelector('[aria-label="上下文构成"]')?.textContent).toBe('上下文构成：系统 300 · 工具 200 · 消息 700')
  })

  it('adds no usage line when the monitor carried no facts', () => {
    const container = mount({ state: 'read', steps: { state: 'idle', observedRecords: 1 } })
    const dialog = openUsage(container)
    expect(dialog.querySelector('[aria-label="本轮 tokens"]')).toBeNull()
    expect(dialog.querySelector('[aria-label="上下文构成"]')).toBeNull()
  })
})
