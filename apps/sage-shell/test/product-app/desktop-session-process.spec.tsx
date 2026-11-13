/** @vitest-environment jsdom */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { groupProcessResults, groupResultsByTurn, ProcessResults, ProcessTrajectory, processToolMeta } from '../../src/product/app/desktop/session-process.js'
import type { DesktopToolResult, DesktopToolResults, DesktopTurnProcess } from '../../src/product/app/desktop/session.js'

const mounted: Array<() => void> = []
afterEach(() => { mounted.splice(0).forEach(dispose => dispose()); vi.unstubAllGlobals() })

function result(resultId: string, tool: string, turn: number | null = 1, title = tool): DesktopToolResult {
  return { resultId, tool, title, at: '', turn, state: 'read', fields: [{ kind: 'text', text: 'OK' }] }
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
      result('r1', 'web_fetch'), result('r2', 'bash'), result('r3', 'bash'),
      result('r4', 'unknown_x'), result('r5', 'ask_user_question'),
    ])
    expect(groups.map((group) => group.cls)).toEqual(['shell', 'search', 'question', 'other'])
    expect(groups[0]?.items.map((item) => item.resultId)).toEqual(['r2', 'r3'])
    expect(groups[3]?.label).toBe('其他')
  })
})

describe('A2 process assembly — turn grouping', () => {
  it('groups by the fold turn stamp in first-seen order and summarizes classes per turn', () => {
    const groups = groupResultsByTurn([
      result('r1', 'bash', 1), result('r2', 'web_fetch', 2), result('r3', 'bash', 1),
      result('r4', 'mystery', null),
    ])
    expect(groups.map((group) => group.turn)).toEqual([1, 2, null])
    expect(groups[0]?.label).toBe('第 1 回合')
    expect(groups[0]?.count).toBe(2)
    expect(groups[0]?.classSummary).toBe('命令×2')
    expect(groups[2]?.label).toBe('回合未记录')
    expect(groups[2]?.classes[0]?.cls).toBe('other')
  })

  it('quotes duration and steps only for the turn the turn-process projection describes', () => {
    const turnProcess = { turn: 2, durationMs: 303_000, endedAt: null, iterations: 27, retries: 0, fileWrites: [] } as DesktopTurnProcess
    const groups = groupResultsByTurn([result('r1', 'bash', 1), result('r2', 'bash', 2)], {
      turn: turnProcess.turn, durationMs: turnProcess.durationMs, iterations: turnProcess.iterations,
    })
    expect(groups[0]?.stats).toBeNull()
    expect(groups[1]?.stats).toBe('耗时 5m3s · 27 步')
  })
})

describe('A1+A2 process assembly — conversation tail groups', () => {
  const toolResults: DesktopToolResults = { state: 'read', results: [
    result('r1', 'bash', 1), result('r2', 'bash', 1), result('r3', 'web_search', 1),
    result('r4', 'bash', 2),
  ] }

  it('renders one collapsed disclosure per turn with honest counts and class summary', () => {
    const node = render(createElement(ProcessResults, { toolResults }))
    const section = node.querySelector('[aria-label="工具结果"]')
    expect(section?.textContent).toContain('工具结果（4）')
    const turns = node.querySelectorAll('details.process-turn')
    expect(turns).toHaveLength(2)
    expect(turns[0]?.getAttribute('data-process-turn')).toBe('1')
    expect(turns[0]?.hasAttribute('open')).toBe(false)
    expect(turns[0]?.querySelector('summary')?.textContent).toContain('第 1 回合 · 3 项')
    expect(turns[0]?.querySelector('summary')?.textContent).toContain('命令×2 · 检索×1')
    expect(turns[1]?.querySelector('summary')?.textContent).toContain('第 2 回合 · 1 项')
    // Members stay in the DOM inside the disclosure — content is real, collapse is presentation.
    expect(node.textContent).toContain('OK')
  })

  it('opens the turn groups while executing and shows live step stats on the active turn', () => {
    const turnProcess = { turn: 2, durationMs: null, endedAt: null, iterations: 5, retries: 0, fileWrites: [] } as DesktopTurnProcess
    const live = render(createElement(ProcessResults, { toolResults, turnProcess, live: true }))
    const turns = live.querySelectorAll('details.process-turn[open]')
    expect(turns).toHaveLength(2)
    expect(turns[1]?.textContent).toContain('5 步')
    expect(turns[0]?.textContent).not.toContain('步')
  })

  it('names an unavailable read with its reason instead of rendering emptiness', () => {
    const node = render(createElement(ProcessResults, {
      toolResults: { state: 'unavailable', reason: 'tool-results-provider-unavailable' },
    }))
    expect(node.textContent).toContain('工具结果读取不可用（tool-results-provider-unavailable）')
    expect(node.querySelector('details.process-turn')).toBeNull()
  })

  it('renders nothing for a verified-empty read', () => {
    const node = render(createElement(ProcessResults, { toolResults: { state: 'read', results: [] } }))
    expect(node.querySelector('[aria-label="工具结果"]')).toBeNull()
    expect(node.textContent).toBe('')
  })
})

describe('A1+A2 process assembly — 进度 trajectory view', () => {
  it('renders every turn and class flat with all items visible — the whole real record', () => {
    const node = render(createElement(ProcessTrajectory, {
      toolResults: { state: 'read', results: [result('r1', 'bash', 1), result('r2', 'web_fetch', 1)] },
    }))
    const trajectory = node.querySelector('.process-trajectory')
    expect(trajectory).not.toBeNull()
    expect(node.querySelectorAll('.process-trajectory-turn')).toHaveLength(1)
    expect(node.querySelectorAll('.process-trajectory li.tool-result-row')).toHaveLength(2)
    expect(node.querySelector('.process-trajectory details')).toBeNull()
    expect(node.textContent).toContain('第 1 回合 · 2 项')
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
