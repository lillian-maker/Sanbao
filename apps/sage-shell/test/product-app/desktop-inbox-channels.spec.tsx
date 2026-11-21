/** @vitest-environment jsdom */
/** S047/S051/S052: the inbox channel section over `/.sage/inbox/channels` — real
 *  channel cards (type/name/status/wake-policy/credential-name), the add form and
 *  pause/resume/remove writes that re-read the route. */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { InboxChannelsSection } from '../../src/product/app/desktop/inbox-channels-section.js'

const originalActEnvironment = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT
const cleanups: Array<() => void> = []

beforeEach(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true })

afterEach(() => {
  let cleanup = cleanups.pop()
  while (cleanup !== undefined) {
    cleanup()
    cleanup = cleanups.pop()
  }
  vi.unstubAllGlobals()
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = originalActEnvironment
})

const CHANNELS = [
  {
    channelId: 'INB-AAAAAAAA', type: 'feishu', source: 'file', name: '产品讨论群',
    credentialsRef: 'FEISHU_APP_CREDENTIAL',
    wakePolicy: { mode: 'poll', intervalSec: 300 }, deliveryMode: 'realtime', status: 'active',
    lastPollAt: '2026-11-10T08:00:00.000Z', lastError: null,
    dropDirectory: '/Users/tester/Sage/inbox/drop/INB-AAAAAAAA',
    createdAt: '2026-11-01T09:00:00.000Z', updatedAt: '2026-11-10T08:00:00.000Z',
  },
  {
    channelId: 'INB-BBBBBBBB', type: 'wecom', source: 'platform', name: '客服群',
    credentialsRef: null,
    wakePolicy: { mode: 'poll', intervalSec: 600 }, deliveryMode: 'silent', status: 'error',
    lastPollAt: null, lastError: 'credentials-missing', dropDirectory: null,
    createdAt: '2026-11-02T09:00:00.000Z', updatedAt: '2026-11-10T09:00:00.000Z',
  },
] as const

function stubFetch() {
  const calls: Array<{ method: string, url: string, body?: unknown }> = []
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const method = init?.method ?? 'GET'
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) as unknown : undefined
    calls.push({ method, url, body })
    if (method === 'GET') {
      return new Response(JSON.stringify({ state: 'read', channels: CHANNELS, capturedAt: '2026-11-10T00:00:00.000Z' }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    return new Response(JSON.stringify({ state: 'saved', entity: 'channel', id: 'INB-NEW00001', savedAt: '2026-11-10T00:00:00.000Z' }), { status: 200, headers: { 'content-type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fetchMock)
  return calls
}

async function mountSection() {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => {
    root.render(createElement(InboxChannelsSection))
  })
  cleanups.push(() => { act(() => { root.unmount() }); container.remove() })
  await act(async () => {})
  await act(async () => {})
  return container
}

function button(scope: HTMLElement, label: string): HTMLButtonElement {
  const found = Array.from(scope.querySelectorAll('button')).find(item =>
    (item.getAttribute('aria-label') ?? item.textContent?.trim()) === label)
  expect(found, `button: ${label}`).toBeDefined()
  return found!
}

describe('inbox channels section (S047/S051/S052)', () => {
  it('renders channel cards with type, status, wake policy and credential name', async () => {
    stubFetch()
    const container = await mountSection()
    const region = container.querySelector('[aria-label="消息渠道"]') as HTMLElement
    expect(region).not.toBeNull()
    expect(region.textContent).toContain('飞书 · 产品讨论群')
    expect(region.textContent).toContain('企业微信 · 客服群')
    expect(region.textContent).toContain('运行中')
    expect(region.textContent).toContain('异常')
    expect(region.textContent).toContain('本地轮询 · 每 300 秒')
    expect(region.textContent).toContain('本地轮询 · 每 600 秒')
    expect(region.textContent).toContain('新消息：实时通知')
    expect(region.textContent).toContain('新消息：静默')
    expect(region.textContent).toContain('凭据 FEISHU_APP_CREDENTIAL')
    expect(region.textContent).toContain('未配置凭据')
    expect(region.textContent).toContain('credentials-missing')
    // A13: the source badge and the drop directory the user has to put files into.
    expect(region.textContent).toContain('文件投放')
    expect(region.textContent).toContain('平台接入')
    expect(region.textContent).toContain('投放目录：/Users/tester/Sage/inbox/drop/INB-AAAAAAAA')
  })

  it('暂停 posts channel-update with status paused and re-reads', async () => {
    const calls = stubFetch()
    const container = await mountSection()
    const region = container.querySelector('[aria-label="消息渠道"]') as HTMLElement
    const readsBefore = calls.filter((call) => call.method === 'GET').length
    act(() => { button(region, '暂停渠道 产品讨论群').click() })
    await act(async () => {})
    const post = calls.find((call) => call.method === 'POST')
    expect(post?.body).toEqual({ action: 'channel-update', channelId: 'INB-AAAAAAAA', status: 'paused' })
    expect(calls.filter((call) => call.method === 'GET').length).toBeGreaterThan(readsBefore)
  })

  it('移除 posts channel-remove for the real channelId', async () => {
    const calls = stubFetch()
    const container = await mountSection()
    const region = container.querySelector('[aria-label="消息渠道"]') as HTMLElement
    act(() => { button(region, '移除渠道 客服群').click() })
    await act(async () => {})
    const post = calls.find((call) => call.method === 'POST')
    expect(post?.body).toEqual({ action: 'channel-remove', channelId: 'INB-BBBBBBBB' })
  })

  it('添加渠道 opens the form and posts channel-create with poll wake policy', async () => {
    const calls = stubFetch()
    const container = await mountSection()
    const region = container.querySelector('[aria-label="消息渠道"]') as HTMLElement
    act(() => { button(region, '添加消息渠道').click() })
    await act(async () => {})
    const nameInput = region.querySelector<HTMLInputElement>('input[aria-label="渠道名称"]')!
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!
    act(() => {
      setter.call(nameInput, '海外群')
      nameInput.dispatchEvent(new Event('input', { bubbles: true }))
    })
    act(() => { button(region, '保存新渠道').click() })
    await act(async () => {})
    const post = calls.find((call) => call.method === 'POST')
    expect(post?.body).toMatchObject({
      action: 'channel-create', type: 'feishu', name: '海外群',
      wakePolicy: { mode: 'poll', intervalSec: 300 },
      deliveryMode: 'realtime',
    })
  })

  it('per-channel delivery select posts channel-update with deliveryMode', async () => {
    const calls = stubFetch()
    const container = await mountSection()
    const region = container.querySelector('[aria-label="消息渠道"]') as HTMLElement
    const select = region.querySelector<HTMLSelectElement>('select[aria-label="新消息通知策略 产品讨论群"]')!
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')!.set!
    act(() => {
      setter.call(select, 'digest')
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await act(async () => {})
    const post = calls.find((call) => call.method === 'POST')
    expect(post?.body).toEqual({ action: 'channel-update', channelId: 'INB-AAAAAAAA', deliveryMode: 'digest' })
  })

  it('shows the honest unavailable face when the route denies', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ code: 'inbox-channels-unavailable' }), { status: 200 })))
    const container = await mountSection()
    const region = container.querySelector('[aria-label="消息渠道"]') as HTMLElement
    expect(region.textContent).toContain('渠道配置暂时读不出来')
    // B3: the code is machine-readable only.
    expect(region.textContent).not.toContain('inbox-channels-unavailable')
    expect(region.querySelector('[data-reason="inbox-channels-unavailable"]')).not.toBeNull()
    expect(region.textContent).not.toContain('已配置消息渠道')
  })

  it('shows the honest empty state when no channels exist', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ state: 'read', channels: [], capturedAt: '2026-11-10T00:00:00.000Z' }), { status: 200, headers: { 'content-type': 'application/json' } })))
    const container = await mountSection()
    const region = container.querySelector('[aria-label="消息渠道"]') as HTMLElement
    expect(region.textContent).toContain('还没有接入消息渠道')
    expect(region.textContent).toContain('本地优先轮询')
  })

  it('re-reads on the poll cadence so poll outcomes surface without a remount', async () => {
    vi.useFakeTimers()
    try {
      let polled = false
      vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const method = init?.method ?? 'GET'
        if (method === 'GET') {
          const channels = polled ? [...CHANNELS] : []
          return new Response(JSON.stringify({ state: 'read', channels, capturedAt: '2026-11-10T00:00:00.000Z' }), { status: 200, headers: { 'content-type': 'application/json' } })
        }
        return new Response(JSON.stringify({ state: 'saved', entity: 'channel', id: 'INB-NEW00001', savedAt: '2026-11-10T00:00:00.000Z' }), { status: 200, headers: { 'content-type': 'application/json' } })
      }))
      const container = await mountSection()
      const region = container.querySelector('[aria-label="消息渠道"]') as HTMLElement
      expect(region.textContent).toContain('还没有接入消息渠道')
      polled = true
      await act(async () => { vi.advanceTimersByTime(15_000) })
      await act(async () => {})
      expect(region.textContent).toContain('产品讨论群')
      expect(region.querySelector('[data-channel-id="INB-AAAAAAAA"]')).not.toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })
})
