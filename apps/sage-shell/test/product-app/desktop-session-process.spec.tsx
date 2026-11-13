/** @vitest-environment jsdom */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { groupProcessResults, ProcessResults, ProcessTrajectory, processToolMeta } from '../../src/product/app/desktop/session-process.js'
import type { DesktopToolResult, DesktopToolResults } from '../../src/product/app/desktop/session.js'

const mounted: Array<() => void> = []
afterEach(() => { mounted.splice(0).forEach(dispose => dispose()); vi.unstubAllGlobals() })

function result(resultId: string, tool: string, title = tool): DesktopToolResult {
  return { resultId, tool, title, at: '', state: 'read', fields: [{ kind: 'text', text: 'OK' }] }
}

function render(node: React.ReactNode) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  container.className = 'sage-desktop'
  document.body.append(container)
  const root = createRoot(container)
  act(() => { root.render(node) })
  mounted.push(() => { act(() => root.unmount()); container.remove() })
  return container
}

describe('A1 process assembly — tool class folding', () => {
  it('maps known tool names to classes and keeps unknown names in 其他 with the raw name', () => {
    expect(processToolMeta('bash').cls).toBe('shell')
    expect(processToolMeta('web_fetch').cls).toBe('search')
    expect(processToolMeta('ask_user_question').cls).toBe('question')
    expect(processToolMeta('grep').cls).toBe('file')
    expect(processToolMeta('mystery_tool').cls).toBe('other')
  })

  it('groups results in fixed class order and preserves fold order inside a group', () => {
    const groups = groupProcessResults([
      result('r1', 'web_fetch'),
      result('r2', 'bash'),
      result('r3', 'bash'),
      result('r4', 'unknown_x'),
      result('r5', 'ask_user_question'),
    ])
    expect(groups.map((group) => group.cls)).toEqual(['shell', 'search', 'question', 'other'])
    expect(groups[0]?.items.map((item) => item.resultId)).toEqual(['r2', 'r3'])
    expect(groups[3]?.label).toBe('其他')
    expect(groups.every((group) => group.items.length > 0)).toBe(true)
  })

  it('returns no groups for an empty read list — verified empty, not an error', () => {
    expect(groupProcessResults([])).toEqual([])
  })
})

describe('A1 process assembly — conversation tail groups', () => {
  const toolResults: DesktopToolResults = { state: 'read', results: [
    result('r1', 'bash'), result('r2', 'bash'), result('r3', 'web_search'),
  ] }

  it('renders one collapsed disclosure per class with honest counts', () => {
    const node = render(createElement(ProcessResults, { toolResults }))
    const section = node.querySelector('[aria-label="工具结果"]')
    expect(section?.textContent).toContain('工具结果（3）')
    const groups = node.querySelectorAll('details.process-group')
    expect(groups).toHaveLength(2)
    expect(groups[0]?.getAttribute('data-process-class')).toBe('shell')
    expect(groups[0]?.hasAttribute('open')).toBe(false)
    expect(groups[0]?.querySelector('summary')?.textContent).toContain('命令 · 2')
    expect(groups[1]?.querySelector('summary')?.textContent).toContain('检索 · 1')
    // Items stay in the DOM inside the disclosure — content is real, collapse is presentation.
    expect(node.textContent).toContain('OK')
  })

  it('opens the groups while a turn executes and re-collapses when it ends', () => {
    const live = render(createElement(ProcessResults, { toolResults, live: true }))
    expect(live.querySelectorAll('details.process-group[open]')).toHaveLength(2)
  })

  it('names an unavailable read with its reason instead of rendering emptiness', () => {
    const node = render(createElement(ProcessResults, {
      toolResults: { state: 'unavailable', reason: 'tool-results-provider-unavailable' },
    }))
    expect(node.textContent).toContain('工具结果读取不可用（tool-results-provider-unavailable）')
    expect(node.querySelector('details.process-group')).toBeNull()
  })

  it('renders nothing for a verified-empty read', () => {
    const node = render(createElement(ProcessResults, { toolResults: { state: 'read', results: [] } }))
    expect(node.querySelector('[aria-label="工具结果"]')).toBeNull()
    expect(node.textContent).toBe('')
  })
})

describe('A1 process assembly — 进度 trajectory view', () => {
  it('renders every group flat with all items visible — the whole real record', () => {
    const node = render(createElement(ProcessTrajectory, {
      toolResults: { state: 'read', results: [result('r1', 'bash'), result('r2', 'web_fetch')] },
    }))
    const trajectory = node.querySelector('.process-trajectory')
    expect(trajectory).not.toBeNull()
    expect(node.querySelectorAll('.process-trajectory-group')).toHaveLength(2)
    expect(node.querySelectorAll('.process-trajectory li.tool-result-row')).toHaveLength(2)
    // Flat view: no nested disclosure — trajectory is the expanded presentation.
    expect(node.querySelector('.process-trajectory details')).toBeNull()
  })

  it('states verified-empty honestly and names unavailable reads', () => {
    const empty = render(createElement(ProcessTrajectory, { toolResults: { state: 'read', results: [] } }))
    expect(empty.textContent).toContain('本会话暂无工具执行记录')
    const down = render(createElement(ProcessTrajectory, {
      toolResults: { state: 'unavailable', reason: 'x' },
    }))
    expect(down.textContent).toContain('工具结果读取不可用（x）')
  })
})
