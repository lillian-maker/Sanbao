/** @vitest-environment jsdom */
import { act, createElement, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { handleTablistKeyDown } from '../../src/product/app/desktop/ui/tablist.js'
import { TabPanel } from '../../src/product/app/desktop/ui/tab-panel.js'

beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })
afterEach(() => { document.body.replaceChildren() })

function Fixture(): ReactNode {
  const [value, setValue] = useState('a')
  return <div role="tablist" aria-label="测试视图" onKeyDown={handleTablistKeyDown}>
    {['a', 'b', 'c'].map((option) => <button key={option} type="button" role="tab"
      aria-selected={value === option} tabIndex={value === option ? 0 : -1}
      onClick={() => setValue(option)}>{option}</button>)}
  </div>
}

describe('handleTablistKeyDown', () => {
  it('moves focus and selection with ArrowLeft/ArrowRight and wraps at the ends', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    await act(async () => { root.render(createElement(Fixture)) })
    const tabs = [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
    tabs[0]!.focus()
    const press = async (key: string): Promise<void> => {
      await act(async () => { tabs.find((tab) => tab.getAttribute('aria-selected') === 'true')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })) })
    }
    await press('ArrowRight')
    expect(tabs[1]!.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(tabs[1])
    await press('ArrowRight')
    await press('ArrowRight')
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true')
    await press('ArrowLeft')
    expect(tabs[2]!.getAttribute('aria-selected')).toBe('true')
    await press('Home')
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true')
    await press('End')
    expect(tabs[2]!.getAttribute('aria-selected')).toBe('true')
    await act(async () => { root.unmount() })
  })

  it('ignores other keys', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    await act(async () => { root.render(createElement(Fixture)) })
    const first = container.querySelector<HTMLButtonElement>('[role="tab"]')!
    first.focus()
    await act(async () => { first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) })
    expect(first.getAttribute('aria-selected')).toBe('true')
    await act(async () => { root.unmount() })
  })

  it('renders the tabpanel relationship', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    await act(async () => {
      root.render(createElement(TabPanel, { id: 'probe-panel', labelledBy: 'probe-tab' }, createElement('p', null, 'body')))
    })
    const panel = container.querySelector('[role="tabpanel"]')
    expect(panel?.id).toBe('probe-panel')
    expect(panel?.getAttribute('aria-labelledby')).toBe('probe-tab')
    expect(panel?.classList.contains('sg-tab-panel')).toBe(true)
    await act(async () => { root.unmount() })
  })
})
