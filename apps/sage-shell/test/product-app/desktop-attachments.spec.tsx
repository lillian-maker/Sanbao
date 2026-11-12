/** @vitest-environment jsdom */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DesktopPage } from '../../src/product/app/desktop/page.js'
import { classifyDesktopState, type DesktopBootstrapRead, type DesktopRead } from '../../src/product/app/desktop/client.js'
import type { DevicePreferencesController } from '../../src/product/app/desktop/device-preferences.js'
import { desktopSessionPayload } from '../support/desktop-session-fixture.js'

const cleanups: Array<() => void> = []
const unavailableBootstrap = async (): Promise<DesktopBootstrapRead> => ({ kind: 'unavailable', code: null })
const unavailablePreferences = { kind: 'unavailable' as const, code: null }
const inertPreferencesController: DevicePreferencesController = {
  snapshot: () => ({ read: unavailablePreferences, saving: false, lastSave: 'idle' }),
  subscribe: () => () => undefined,
  refresh: async () => unavailablePreferences,
  save: async () => ({ outcome: 'refused', read: unavailablePreferences }),
}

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
const control = (container: HTMLElement, label: string) => {
  const button = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  expect(button, `control ${label}`).not.toBeNull()
  return button!
}
const click = async (node: HTMLElement) => { await act(async () => { node.click() }) }

const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (url.endsWith('/.sage/attachments/pick')) {
    return Response.json({
      state: 'picked',
      items: [{
        itemId: 'att-1',
        name: 'spec.pdf',
        bytes: 1024,
        stage: 'candidate',
        sentBytes: null,
        code: null,
      }],
      refused: [],
    })
  }
  if (url.endsWith('/.sage/attachments/upload')) {
    return Response.json({
      state: 'stored',
      item: {
        itemId: 'att-1',
        name: 'spec.pdf',
        bytes: 1024,
        stage: 'stored',
        sentBytes: null,
        code: null,
      },
    })
  }
  if (url.endsWith('/.sage/attachments/cancel')) {
    const parsed = JSON.parse(String(init?.body ?? '{}')) as { itemId?: string }
    return Response.json({ state: 'cancelled', itemId: parsed.itemId ?? 'att-1' })
  }
  return Response.json({ state: 'accepted', sessionId: 'session:one', requestId: 'request:one', mode: 'queue' })
})

beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.stubGlobal('fetch', fetcher) })
afterEach(() => { cleanups.splice(0).reverse().forEach(dispose => dispose()); vi.unstubAllGlobals() })

describe('desktop composer attachment pick -> upload -> cancel lifecycle', () => {
  it('picks a file candidate, uploads it to stored stage, and cancels it via /.sage/attachments/*', async () => {
    const read = classifyDesktopState(desktopSessionPayload())
    const container = await mount(async () => read)

    await click(control(container, '资料'))
    await click(control(container, '上传附件'))
    const chip = container.querySelector('[aria-label="附件 spec.pdf"]')
    expect(chip).not.toBeNull()
    expect(chip?.getAttribute('data-attachment-stage')).toBe('candidate')
    expect(chip?.textContent).toContain('待上传')

    await click(control(container, '上传附件 spec.pdf'))
    expect(chip?.getAttribute('data-attachment-stage')).toBe('stored')
    expect(chip?.textContent).toContain('已就绪（随下条消息发送）')
    expect(container.textContent).toContain('附件「spec.pdf」已上传就绪')

    await click(control(container, '取消附件 spec.pdf'))
    expect(container.querySelector('[aria-label="附件 spec.pdf"]')).toBeNull()
    expect(container.textContent).toContain('已取消附件「spec.pdf」。')
  })
})
