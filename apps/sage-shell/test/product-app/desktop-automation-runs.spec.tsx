/** @vitest-environment jsdom */
import { recentRefusals } from '../../src/product/app/desktop/reason-copy.js'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AutomationPage } from '../../src/product/app/desktop/observed-pages.js'
import type { DesktopAutomation } from '../../src/product/app/desktop/lifecycle-actions.js'

/** R11 UI half: the ledger is main's real state, and no word here may upgrade a skip into a
 *  success or an unbound definition into "scheduled". */

const cleanups: Array<() => void> = []

const READ: DesktopAutomation = {
  state: 'read',
  schedulerState: 'running',
  definitions: [
    { definitionId: 'automation-1', name: '每日巡检', schedule: { kind: 'minutes', everyMinutes: 30 }, playbookRef: 'playbook-1', enabled: true, nextRunAt: '2026-11-08T10:30:00Z' },
    { definitionId: 'automation-2', name: '未绑定巡检', schedule: { kind: 'minutes', everyMinutes: 60 }, playbookRef: null, enabled: true, nextRunAt: null },
    { definitionId: 'automation-3', name: '暂停巡检', schedule: { kind: 'manual' }, playbookRef: 'playbook-2', enabled: false, nextRunAt: null },
  ],
  // The store appends; the panel shows the newest row first.
  runs: [
    { runId: 'run-4', definitionId: 'automation-1', startedAt: '2026-11-08T08:00:00Z', endedAt: '2026-11-08T08:00:00Z', outcome: 'succeeded', reason: null },
    { runId: 'run-3', definitionId: 'automation-3', startedAt: '2026-11-08T09:00:00Z', endedAt: null, outcome: 'running', reason: null },
    { runId: 'run-2', definitionId: 'automation-1', startedAt: '2026-11-08T09:30:00Z', endedAt: '2026-11-08T09:30:00Z', outcome: 'failed', reason: 'no-playbook' },
    { runId: 'run-1', definitionId: 'automation-1', startedAt: '2026-11-08T10:00:00Z', endedAt: '2026-11-08T10:00:00Z', outcome: 'skipped', reason: 'executor-not-wired' },
  ],
}

async function mount(props: Parameters<typeof AutomationPage>[0]) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => { root.render(createElement(AutomationPage, props)) })
  cleanups.push(() => { act(() => root.unmount()); container.remove() })
  return container
}

const control = (container: ParentNode, label: string) => {
  const button = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  expect(button, `control ${label}`).not.toBeNull()
  return button!
}
const row = (container: ParentNode, definitionId: string) => {
  const found = container.querySelector<HTMLElement>(`[data-definition-id="${definitionId}"]`)
  expect(found, definitionId).not.toBeNull()
  return found!
}
const flush = async () => { await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) }) }
const click = async (node: HTMLElement) => { await act(async () => { node.click() }); await flush() }

beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })
afterEach(() => { cleanups.splice(0).reverse().forEach((dispose) => dispose()); vi.unstubAllGlobals() })

describe('automation run ledger (R11)', () => {
  it('shows the live scheduler state, definitions, and the four run outcomes without upgrading a skip', async () => {
    const container = await mount({ onBack: () => undefined, automation: READ })

    expect(container.textContent).toContain('调度器：运行中')
    expect(container.textContent).toContain('定时调度已开启')

    const bound = row(container, 'automation-1')
    expect(bound.textContent).toContain('每日巡检')
    expect(bound.textContent).toContain('每 30 分钟')
    expect(bound.textContent).toContain('已开启')
    expect(bound.textContent).toContain('已调度 · 下次')
    expect(bound.textContent).toContain('运行内容：playbook-1')

    // 硬约束: enabled true + no playbook never renders "scheduled", and both writes that would
    // create work are disabled with the reason on screen.
    const unbound = row(container, 'automation-2')
    expect(unbound.textContent).toContain('还没有绑定流程模板，不会触发')
    expect(unbound.textContent).not.toContain('已调度')
    expect(unbound.textContent).toContain('恢复调度与立即运行不可用')
    expect(control(container, '恢复调度 未绑定巡检').disabled).toBe(true)
    expect(control(container, '立即运行 未绑定巡检').disabled).toBe(true)

    const paused = row(container, 'automation-3')
    expect(paused.textContent).toContain('已暂停')
    expect(control(container, '暂停调度 暂停巡检').disabled).toBe(true)
    expect(control(container, '恢复调度 暂停巡检').disabled).toBe(false)
    expect(control(container, '立即运行 暂停巡检').disabled).toBe(false)

    const outcomes = [...container.querySelectorAll<HTMLElement>('.automation-run-outcome')].map((node) => node.textContent)
    expect(outcomes).toEqual(['跳过', '失败', '运行中', '成功'])
    // B3: run rows speak the user's language; the raw reason rides data-reason.
    expect(container.textContent).toContain('到点已触发，但自动执行尚未开放')
    expect(container.textContent).not.toContain('executor-not-wired')
    expect(container.querySelector('.automation-run-reason[data-reason="executor-not-wired"]')).not.toBeNull()
    expect(container.textContent).toContain('还没有绑定流程模板，没有可运行的内容')

    const skipped = container.querySelector<HTMLElement>('.automation-run-row[data-outcome="skipped"]')!
    expect(skipped.textContent).toContain('跳过')
    expect(skipped.textContent).not.toContain('成功')
  })

  it('wires 暂停调度 / 恢复调度 / 立即运行 to the three operations and reports the receipt honestly', async () => {
    const calls: Array<Record<string, unknown>> = []
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (!url.endsWith('/.sage/automation') || typeof init?.body !== 'string') return Response.json({})
      const body = JSON.parse(init.body) as { operation: string, definitionId: string }
      calls.push(body)
      if (body.operation === 'run-now') {
        return Response.json({
          state: 'ran',
          run: { runId: 'automation-run-9', definitionId: body.definitionId, startedAt: '2026-11-08T11:00:00Z', endedAt: '2026-11-08T11:00:00Z', outcome: 'skipped', reason: 'executor-not-wired' },
        })
      }
      const definition = READ.state === 'read' ? READ.definitions.find((entry) => entry.definitionId === body.definitionId)! : null
      return Response.json({ state: 'saved', definition: { ...definition, enabled: body.operation === 'enable' } })
    })
    vi.stubGlobal('fetch', fetcher)
    const onAutomationChanged = vi.fn(async () => undefined)
    const container = await mount({ onBack: () => undefined, automation: READ, onAutomationChanged })

    await click(control(container, '暂停调度 每日巡检'))
    expect(calls[0]).toEqual({ operation: 'disable', definitionId: 'automation-1' })
    expect(container.querySelector('.automation-runs-panel p[role="status"]')?.textContent).toBe('已暂停调度：每日巡检')

    await click(control(container, '恢复调度 暂停巡检'))
    expect(calls[1]).toEqual({ operation: 'enable', definitionId: 'automation-3' })
    expect(container.querySelector('.automation-runs-panel p[role="status"]')?.textContent).toBe('已恢复调度：暂停巡检')

    await click(control(container, '立即运行 每日巡检'))
    expect(calls[2]).toEqual({ operation: 'run-now', definitionId: 'automation-1' })
    const ranNotice = container.querySelector('.automation-runs-panel p[role="status"]')?.textContent ?? ''
    // B3: the run reason is named in the user's words; the raw code stays in the run ledger rows.
    expect(ranNotice).toBe('已记录一次运行：跳过，这项能力尚未开放')
    expect(ranNotice).not.toContain('成功')
    expect(onAutomationChanged).toHaveBeenCalledTimes(3)
  })

  it('keeps the honest unwired card and issues no request when the caller forwards no slot', async () => {
    const fetcher = vi.fn(async () => Response.json({}))
    vi.stubGlobal('fetch', fetcher)
    const container = await mount({ onBack: () => undefined })
    expect(container.querySelector('.automation-page .outstanding-feature')?.textContent)
      .toBe('自动化尚未接通。暂时不能安排任务或启动定时运行。')
    expect(container.querySelector('.automation-runs-panel')).toBeNull()
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('names the stopped timer from the state value instead of assuming it runs', async () => {
    const container = await mount({ onBack: () => undefined, automation: { ...READ, schedulerState: 'stopped' } })
    expect(container.textContent).toContain('调度器：已停止')
    expect(container.textContent).toContain('暂停期间不会触发任何规则')
  })

  it('keeps the named store failure visible instead of rendering an empty ledger', async () => {
    const container = await mount({
      onBack: () => undefined,
      automation: { state: 'unavailable', reason: 'automation-store-unavailable' },
    })
    expect(container.textContent).toContain('自动化存储不可用：')
    expect(recentRefusals().some((item) => item.code === 'automation-store-unavailable')).toBe(true) // B3: the code lives in diagnostics, not in page copy
    expect(container.querySelector('.automation-definition-row')).toBeNull()
    expect(container.querySelector('.automation-run-row')).toBeNull()
  })
})
