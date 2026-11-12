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

let adoptedName = 'pasted.txt'
const adoptedItems = new Map<string, { name: string, bytes: number }>()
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
    const parsed = JSON.parse(String(init?.body ?? '{}')) as { itemId?: string }
    const adopted = parsed.itemId !== undefined ? adoptedItems.get(parsed.itemId) : undefined
    return Response.json({
      state: 'stored',
      item: {
        itemId: parsed.itemId ?? 'att-1',
        name: adopted?.name ?? 'spec.pdf',
        bytes: adopted?.bytes ?? 1024,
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
  if (url.endsWith('/.sage/attachments/adopt')) {
    const parsed = JSON.parse(String(init?.body ?? '{}')) as { action?: string, adoptId?: string, seq?: number, final?: boolean, name?: string }
    if (parsed.action === 'open') {
      if (typeof parsed.name === 'string' && parsed.name !== '') adoptedName = parsed.name
      return Response.json({ state: 'opened', adoptId: 'adopt-1' })
    }
    if (parsed.action === 'abort') return Response.json({ state: 'aborted', adoptId: parsed.adoptId ?? 'adopt-1' })
    if (parsed.final === true) {
      adoptedItems.set('att-adopted', { name: adoptedName, bytes: 5 })
      return Response.json({
        state: 'adopted',
        item: {
          itemId: 'att-adopted',
          name: adoptedName,
          bytes: 5,
          stage: 'candidate',
          sentBytes: null,
          code: null,
        },
      })
    }
    return Response.json({ state: 'chunked', received: 5 })
  }
  return Response.json({ state: 'accepted', sessionId: 'session:one', requestId: 'request:one', mode: 'queue' })
})

beforeEach(() => { adoptedName = 'pasted.txt'; adoptedItems.clear(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.stubGlobal('fetch', fetcher) })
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

  it('adopts a pasted file through open/chunk and auto-uploads it to stored', async () => {
    const read = classifyDesktopState(desktopSessionPayload())
    const container = await mount(async () => read)
    const textarea = container.querySelector<HTMLTextAreaElement>('textarea[aria-label="任务输入"]')
    expect(textarea).not.toBeNull()

    const file = new File(['hello'], 'pasted.txt', { type: 'text/plain' })
    const paste = new Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(paste, 'clipboardData', { value: { files: [file] } })
    await act(async () => {
      textarea!.dispatchEvent(paste)
      // The adopt chain is open → chunk(s) → adopted → upload; flush the microtask/IO turns.
      await new Promise((resolve) => { setTimeout(resolve, 0) })
      await new Promise((resolve) => { setTimeout(resolve, 0) })
    })

    const adoptCalls = fetcher.mock.calls.filter(([input]) => String(input).endsWith('/.sage/attachments/adopt'))
    expect(adoptCalls.length).toBeGreaterThanOrEqual(2)
    const bodies = adoptCalls.map(([, init]) => JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>)
    expect(bodies[0]).toMatchObject({ action: 'open', name: 'pasted.txt', bytes: 5 })
    expect(bodies.some((body) => body.action === 'chunk' && body.final === true)).toBe(true)

    const chip = container.querySelector('[aria-label="附件 pasted.txt"]')
    expect(chip).not.toBeNull()
    expect(chip?.getAttribute('data-attachment-stage')).toBe('stored')
    expect(container.textContent).toContain('1 个已上传')
  })

  it('adopts dropped files and highlights the card during drag-over', async () => {
    const read = classifyDesktopState(desktopSessionPayload())
    const container = await mount(async () => read)
    const card = container.querySelector<HTMLElement>('.composer')
    expect(card).not.toBeNull()

    const file = new File(['drop'], 'drop.txt', { type: 'text/plain' })
    const dragOver = new Event('dragover', { bubbles: true, cancelable: true })
    Object.defineProperty(dragOver, 'dataTransfer', { value: { types: ['Files'], files: [file] } })
    await act(async () => { card!.dispatchEvent(dragOver) })
    expect(card!.className).toContain('composer-drop-hover')

    const drop = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(drop, 'dataTransfer', { value: { types: ['Files'], files: [file] } })
    await act(async () => {
      card!.dispatchEvent(drop)
      await new Promise((resolve) => { setTimeout(resolve, 0) })
      await new Promise((resolve) => { setTimeout(resolve, 0) })
    })
    expect(card!.className).not.toContain('composer-drop-hover')
    expect(container.querySelector('[aria-label="附件 drop.txt"]')).not.toBeNull()
    expect(fetcher.mock.calls.some(([input]) => String(input).endsWith('/.sage/attachments/adopt'))).toBe(true)
  })
})
