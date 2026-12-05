/** @vitest-environment jsdom */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DesktopSessionView } from '../../src/product/app/desktop/session/session-view.js'
import { ArtifactRail } from '../../src/product/app/desktop/session/session-artifact-rail.js'
import type { DesktopArtifacts } from '../../src/product/app/desktop/client/client.js'

const disposers: Array<() => void> = []
afterEach(() => { disposers.splice(0).forEach(dispose => dispose()); vi.unstubAllGlobals() })

describe('PREVIEW-01-F preview workface', () => {
  it('keeps controls outside the native slot and preserves mounted rail state while the workface is single', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    let resize: (() => void) | undefined
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { resize = callback }
      observe() {}
      disconnect() {}
    })
    let width = 845
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { x: 0, y: 0, left: 0, top: 0, right: width, bottom: 600, width: this.classList.contains('artifact-rail') ? 300 : width, height: 600, toJSON() {} }
    })
    const host = document.createElement('div'); document.body.append(host)
    const root = createRoot(host)
    disposers.push(() => { act(() => root.unmount()); host.remove(); rect.mockRestore() })
    const close = vi.fn()
    act(() => root.render(createElement(DesktopSessionView, {
      title: '原事项', execution: 'idle', lastTurnEnd: 'completed', messages: [], matterRef: 'one',
      artifacts: { state: 'read', cards: [], preview: { state: 'ready', artifactId: 'one', name: '成果.txt', kind: 'text', expanded: false, window: false } },
      onArtifactClose: close,
    })))
    const page = host.querySelector('.session-page')!
    expect(page.getAttribute('data-preview-mode')).toBe('single')
    const rail = host.querySelector('.artifact-rail')!
    const controls = host.querySelector('[data-preview-controls]')!
    expect(controls).not.toBeNull()
    expect(rail.contains(controls)).toBe(false)
    expect(host.querySelector('[data-preview-slot]')?.contains(controls)).toBe(false)
    expect(host.querySelector('.session-main')?.hasAttribute('inert')).toBe(true)
    width = 1500
    act(() => resize?.())
    expect(page.getAttribute('data-preview-mode')).toBe('parallel')
    expect(host.querySelector('.artifact-rail')).toBe(rail)
    expect(host.querySelector('.session-main')?.hasAttribute('inert')).toBe(false)
    act(() => controls.querySelector<HTMLButtonElement>('[aria-label="关闭预览"]')!.click())
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('preserves the open rail when zoom crosses the legacy narrow breakpoint during preview', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    let change: ((event: { matches: boolean }) => void) | undefined
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: (_name: string, callback: typeof change) => { change = callback },
      removeEventListener() {},
    }))
    const host = document.createElement('div'); document.body.append(host)
    const root = createRoot(host)
    disposers.push(() => { act(() => root.unmount()); host.remove() })
    const render = (preview: DesktopArtifacts['preview']) => act(() => root.render(createElement(DesktopSessionView, {
      title: '原事项', execution: 'idle', lastTurnEnd: 'completed', messages: [], matterRef: 'one',
      artifacts: { state: 'read', cards: [], preview },
    })))
    render({ state: 'ready', artifactId: 'one', name: '成果.txt', kind: 'text', expanded: false, window: false })
    const rail = host.querySelector('.artifact-rail')
    expect(rail).not.toBeNull()
    act(() => change?.({ matches: true }))
    expect(host.querySelector('.artifact-rail')).toBe(rail)
    expect(host.querySelector('.session-page')?.getAttribute('data-rail')).toBe('open')
    render({ state: 'closed' })
    act(() => change?.({ matches: true }))
    expect(host.querySelector('.session-page')?.getAttribute('data-rail')).toBe('closed')
  })

  it('restores the selected base tab after toolbar-owned preview closes', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const host = document.createElement('div'); document.body.append(host)
    const root = createRoot(host)
    disposers.push(() => { act(() => root.unmount()); host.remove() })
    const render = (preview: DesktopArtifacts['preview']) => act(() => root.render(createElement(ArtifactRail, {
      title: '原事项', artifacts: { state: 'read', cards: [], preview }, previewControlsInToolbar: true,
    })))
    render({ state: 'closed' })
    const materials = host.querySelector<HTMLElement>('#artifact-rail-tab-materials')!
    act(() => materials.click())
    render({ state: 'ready', artifactId: 'one', name: '成果.txt', kind: 'text', expanded: false, window: false })
    render({ state: 'closed' })
    expect(materials.getAttribute('aria-selected')).toBe('true')
  })

  it('hands focus to visible controls on single mode and restores it on close without unmounting the base tab', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    let resize: (() => void) | undefined
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { resize = callback }
      observe() {}
      disconnect() {}
    })
    let width = 1500
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
      return { x: 0, y: 0, left: 0, top: 0, right: width, bottom: 600, width, height: 600, toJSON() {} }
    })
    const host = document.createElement('div'); document.body.append(host)
    const root = createRoot(host)
    disposers.push(() => { act(() => root.unmount()); host.remove(); rect.mockRestore() })
    const render = (preview: DesktopArtifacts['preview']) => act(() => root.render(createElement(DesktopSessionView, {
      title: '原事项', execution: 'idle', lastTurnEnd: 'completed', messages: [], matterRef: 'one',
      artifacts: { state: 'read', cards: [], preview },
    })))
    render({ state: 'closed' })
    act(() => host.querySelector<HTMLButtonElement>('.side-panel-toggle')!.click())
    const materials = host.querySelector<HTMLElement>('#artifact-rail-tab-materials')!
    act(() => materials.click())
    materials.focus()
    const clientRects = vi.spyOn(materials, 'getClientRects').mockReturnValue({ length: 1 } as DOMRectList)
    disposers.push(() => clientRects.mockRestore())
    const ready = { state: 'ready', artifactId: 'one', name: '成果.txt', kind: 'text', expanded: false, window: false } as const
    render(ready)
    width = 845
    act(() => resize?.())
    expect(document.activeElement).toBe(host.querySelector('[aria-label="关闭预览"]'))
    render({ state: 'closed' })
    expect(document.activeElement).toBe(materials)
    expect(materials.getAttribute('aria-selected')).toBe('true')
  })
})
