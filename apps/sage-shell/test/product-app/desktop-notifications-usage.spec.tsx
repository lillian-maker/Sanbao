/** @vitest-environment jsdom */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DesktopPage } from '../../src/product/app/desktop/page.js'
import { classifyDesktopState, type DesktopBootstrapRead, type DesktopRead } from '../../src/product/app/desktop/client.js'
import type { DevicePreferencesController } from '../../src/product/app/desktop/device-preferences.js'
import { formatRelativeTime } from '../../src/product/app/desktop/relative-time.js'
import { desktopSessionPayload } from '../support/desktop-session-fixture.js'

/** B2 (ADR-0438): the notification centre and the usage page.
 *
 *  The product has no notification event source and no billing endpoint. These specs pin what that
 *  means in practice: the centre lists real matter facts only, the usage page carries the three
 *  honest answers (read / unavailable / not-yet-read) and never a fabricated zero. */

const cleanups: Array<() => void> = []
const unavailableBootstrap = async (): Promise<DesktopBootstrapRead> => ({ kind: 'unavailable', code: null })
const unavailablePreferences = { kind: 'unavailable' as const, code: null }
const inertPreferencesController: DevicePreferencesController = {
  snapshot: () => ({ read: unavailablePreferences, saving: false, lastSave: 'idle' }),
  subscribe: () => () => undefined,
  refresh: async () => unavailablePreferences,
  save: async () => ({ outcome: 'refused', read: unavailablePreferences }),
}
const ack = () => Response.json({ state: 'accepted', sessionId: 'session:one', requestId: 'request:one', mode: 'queue' })

async function mount(readState: () => Promise<DesktopRead>) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(createElement(DesktopPage, { readState, readBootstrap: unavailableBootstrap, preferencesController: inertPreferencesController }))
  })
  cleanups.push(() => { act(() => root.unmount()); container.remove() })
  return container
}
const button = (container: HTMLElement, label: string) => {
  const found = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  expect(found, `button ${label}`).not.toBeNull()
  return found!
}
const click = async (node: HTMLElement) => { await act(async () => { node.click() }) }
const section = (container: HTMLElement, label: string) => container.querySelector<HTMLElement>(`section[aria-label="${label}"]`)
const openUsagePage = async (container: HTMLElement) => {
  await click(button(container, '用量'))
  const dialog = container.querySelector<HTMLElement>('[role="dialog"][aria-label="用量"]')
  expect(dialog, 'usage popover').not.toBeNull()
  await click(button(dialog as HTMLElement, '用量详情'))
}

beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.stubGlobal('fetch', vi.fn(async () => ack())) })
afterEach(() => { cleanups.splice(0).reverse().forEach(dispose => dispose()); vi.unstubAllGlobals() })

const item = (id: string, partition: 'action' | 'in-progress' | 'acceptance', extra: Record<string, unknown> = {}) => ({
  itemId: id, matterRef: `matter:${id}`, title: `事项 ${id}`, partition,
  triggers: [], acceptanceCandidateCount: 0, lifecycle: 'active' as const,
  updatedAt: '2026-11-06T00:00:00Z', ...extra,
})
const LIST = {
  state: 'read' as const, code: null,
  items: [
    item('a1', 'action', { triggers: [{ kind: 'attempt-failed', ref: 'matter:a1' }] }),
    item('p1', 'in-progress'),
    item('c1', 'acceptance', { acceptanceCandidateCount: 2 }),
  ],
  counts: { action: 1, inProgress: 1, acceptance: 1 },
}
const withState = (patch: Record<string, unknown>) => () => classifyDesktopState({ ...desktopSessionPayload(), matter: null, ...patch })

describe('relative time (Q3-17)', () => {
  const now = Date.parse('2026-11-08T12:00:00Z')

  it('names the four bands and nothing else', () => {
    expect(formatRelativeTime('2026-11-08T11:59:30Z', now)).toBe('刚刚')
    expect(formatRelativeTime('2026-11-08T11:59:00Z', now)).toBe('1 分钟前')
    expect(formatRelativeTime('2026-11-08T11:01:00Z', now)).toBe('59 分钟前')
    expect(formatRelativeTime('2026-11-08T11:00:00Z', now)).toBe('1 小时前')
    expect(formatRelativeTime('2026-11-07T12:00:01Z', now)).toBe('23 小时前')
  })

  it('drops to a bare calendar date past a day — no 天前, no time of day', () => {
    expect(formatRelativeTime('2026-11-01T12:00:00Z', now)).toMatch(/^\d{4}-\d{2}-\d{2}$/u)
  })

  it('returns null for an unparseable stamp instead of inventing 刚刚', () => {
    expect(formatRelativeTime('not-a-stamp', now)).toBeNull()
  })
})

describe('notification centre (frame 61)', () => {
  it('is reachable from the shell bell on every page, not from the sidebar', async () => {
    const container = await mount(withState({ matterList: LIST }))
    expect(container.querySelector('nav[aria-label="主导航"]')?.textContent).not.toContain('通知中心')
    await click(button(container, '通知中心'))
    expect(section(container, '通知中心')).not.toBeNull()
  })

  it('lists real matter facts and says the unread/push half is unwired', async () => {
    const container = await mount(withState({ matterList: LIST }))
    await click(button(container, '通知中心'))
    const text = section(container, '通知中心')?.textContent ?? ''
    expect(text).toContain('事项 a1')
    expect(text).toContain('待我处理')
    expect(text).toContain('尝试失败')
    expect(text).toContain('候选成果 2 项')
    // The raw ISO lives only in `title`; the visible text is the relative form.
    const stamp = section(container, '通知中心')?.querySelector('time')
    expect(stamp?.getAttribute('title')).toBe('2026-11-06T00:00:00Z')
    expect(stamp?.textContent).not.toContain('2026-11-06T00:00:00Z')
    expect(stamp?.textContent).toContain('更新于')
    // No fabricated unread count and no fabricated push state.
    expect(text).toContain('未读标记与系统推送尚未接通')
    expect(text).not.toContain('全部已读')
  })

  it('routes an unopenable row to its owning page instead of faking an action', async () => {
    const container = await mount(withState({ matterList: { ...LIST, items: [{ ...item('c1', 'acceptance'), matterRef: null }] } }))
    await click(button(container, '通知中心'))
    await click(button(container, '前往成果页'))
    expect(section(container, '成果')).not.toBeNull()
  })
})

describe('usage and billing (frames 62-66)', () => {
  it('renders real quota numbers when the read succeeds', async () => {
    const container = await mount(withState({
      usage: { state: 'read', plan: { remaining: 375, total: 500 }, resources: { remaining: 12, total: 20 }, readAt: '2026-11-06T10:00:00Z' },
    }))
    await openUsagePage(container)
    const text = section(container, '用量与账单')?.textContent ?? ''
    expect(text).toContain('375')
    expect(text).toContain('500')
    expect(text).toContain('2026-11-06T10:00:00Z')
  })

  it('carries the unavailable reason rather than drawing an empty budget', async () => {
    const container = await mount(withState({ usage: { state: 'unavailable', reason: 'usage-provider-unavailable' } }))
    await openUsagePage(container)
    const text = section(container, '用量与账单')?.textContent ?? ''
    expect(text).toContain('用量读数不可用')
    expect(text).toContain('usage-provider-unavailable')
    expect(text).toContain('不据此断言额度充足或耗尽')
    expect(text).not.toContain('0%')
  })

  it('distinguishes never-read from unavailable', async () => {
    const container = await mount(withState({ usage: undefined }))
    await openUsagePage(container)
    const text = section(container, '用量与账单')?.textContent ?? ''
    expect(text).toContain('用量尚未读取')
    expect(text).not.toContain('用量读数不可用')
  })

  it('shows the tokens this turn actually consumed, from the same projection as the chip', async () => {
    const container = await mount(withState({
      usageTokens: { state: 'read', pressureTokens: 6335, contextWindow: 1000000, readAt: '2026-11-06T10:00:00Z' },
    }))
    await openUsagePage(container)
    const text = section(container, '本回合消耗')?.textContent ?? ''
    expect(text).toContain('6335')
    expect(text).toContain('1000000')
  })

  it('never lets a token count read as a quota', async () => {
    const container = await mount(withState({
      usageTokens: { state: 'read', pressureTokens: 6335, contextWindow: 1000000, readAt: '2026-11-06T10:00:00Z' },
    }))
    await openUsagePage(container)
    const text = section(container, '本回合消耗')?.textContent ?? ''
    expect(text).toContain('不等于套餐额度')
    expect(text).toContain('不代表账单金额')
    // A consumption figure rendered as a percentage of quota is the exact misreading to prevent.
    expect(text).not.toContain('%')
  })

  it('carries the token read failure reason instead of zero tokens', async () => {
    const container = await mount(withState({ usageTokens: { state: 'unavailable', reason: 'context-usage-unavailable' } }))
    await openUsagePage(container)
    const text = section(container, '本回合消耗')?.textContent ?? ''
    expect(text).toContain('context-usage-unavailable')
    expect(text).toContain('不据此断言没有消耗')
    expect(text).not.toContain('0 tokens')
  })

  it('renders a one-sided null as not-provided rather than zero', async () => {
    const container = await mount(withState({
      usageTokens: { state: 'read', pressureTokens: 6335, contextWindow: null, readAt: '2026-11-06T10:00:00Z' },
    }))
    await openUsagePage(container)
    const text = section(container, '本回合消耗')?.textContent ?? ''
    expect(text).toContain('6335')
    expect(text).not.toContain('上下文窗口')
  })

  it('distinguishes a never-read token slot from an unavailable one', async () => {
    const container = await mount(withState({ usageTokens: undefined }))
    await openUsagePage(container)
    const text = section(container, '本回合消耗')?.textContent ?? ''
    expect(text).toContain('本回合消耗尚未读取')
    expect(text).not.toContain('context-usage-unavailable')
  })

  it('states that billing has no endpoint instead of showing placeholder money', async () => {
    const container = await mount(withState({ usage: { state: 'unavailable', reason: 'usage-provider-unavailable' } }))
    await openUsagePage(container)
    const text = section(container, '用量与账单')?.textContent ?? ''
    expect(text).toContain('账单列表、账单详情与发票申请尚未接通')
    expect(text).not.toMatch(/¥|CNY|USD|\$\d/)
  })
})
