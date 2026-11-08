/** @vitest-environment jsdom */
import { act, createElement, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DiagnosticsExportSection } from '../../src/product/app/desktop/diagnostics-export-section.js'
import { MonitorPage } from '../../src/product/app/desktop/monitor-and-search-pages.js'

/** R12: the 导出诊断包 half. The bundle is a closed document; the view renders check names and
 *  their three states only. `detail` is the one field that could carry a machine path, so these
 *  specs feed a deliberately hostile one and require that it never reaches the DOM. */

const cleanups: Array<() => void> = []
const calls: string[] = []
let reply: () => Promise<Response> = async () => Response.json(BUNDLE)

const BUNDLE = {
  generatedAt: '2026-11-08T10:00:00.000Z',
  appVersion: '0.4.2',
  platform: 'darwin',
  checks: [
    { checkId: 'harness-version', label: 'Harness 版本', state: 'pass', detail: '1.2.3' },
    { checkId: 'data-root-readable', label: '数据根可读', state: 'fail', detail: '/Users/alice/secret-root' },
    { checkId: 'manifest-verified', label: '安装清单校验', state: 'unknown', detail: null },
  ],
}

function mount(element: ReactElement): HTMLElement {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => { root.render(element) })
  cleanups.push(() => { act(() => { root.unmount() }); container.remove() })
  return container
}

const button = (container: HTMLElement, label: string): HTMLButtonElement => {
  const found = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  expect(found, `button ${label}`).not.toBeNull()
  return found!
}
const click = async (node: HTMLElement) => {
  await act(async () => {
    node.click()
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
  })
}
const exportSection = (container: HTMLElement) => container.querySelector<HTMLElement>('section[aria-label="诊断包导出"]')

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    calls.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    return reply()
  }))
  calls.splice(0)
  reply = async () => Response.json(BUNDLE)
})
afterEach(() => { cleanups.splice(0).reverse().forEach(dispose => dispose()); vi.unstubAllGlobals() })

describe('diagnostics export (R12)', () => {
  it('is reachable and does not read anything before the user clicks', async () => {
    // R12 closed out: the section lives in the settings 「帮助与诊断」 pane, not on 运行模式.
    const container = mount(createElement(DiagnosticsExportSection))
    expect(button(container, '导出诊断包')).not.toBeNull()
    expect(calls).toHaveLength(0)
    expect(container.querySelector('ul[aria-label="诊断检查项"]')).toBeNull()
  })

  it('shows every check with its name and three-state verdict', async () => {
    const container = mount(createElement(DiagnosticsExportSection))
    await click(button(container, '导出诊断包'))
    expect(calls).toEqual(['/.sage/diagnostics/export'])
    const text = exportSection(container)?.textContent ?? ''
    expect(text).toContain('Harness 版本')
    expect(text).toContain('通过')
    expect(text).toContain('数据根可读')
    expect(text).toContain('失败')
    expect(text).toContain('安装清单校验')
    expect(text).toContain('未知')
    expect(text).toContain('0.4.2')
    expect(text).toContain('darwin')
    expect(exportSection(container)?.querySelectorAll('[data-check-state]')).toHaveLength(3)
    expect(exportSection(container)?.querySelector('[data-check-state="fail"]')?.textContent).toContain('数据根可读')
  })

  it('never renders a check detail, even when the bundle carries a machine path', async () => {
    const container = mount(createElement(DiagnosticsExportSection))
    await click(button(container, '导出诊断包'))
    const text = exportSection(container)?.textContent ?? ''
    expect(text).not.toContain('/Users')
    expect(text).not.toContain('alice')
    expect(text).not.toContain('secret-root')
    expect(exportSection(container)?.querySelector('li[data-check-state="fail"]')?.textContent).not.toContain('/')
  })

  it('names the route refusal instead of pretending the export succeeded', async () => {
    reply = async () => Response.json({ code: 'diagnostics-unavailable', stage: 'local-system', retryable: true, correlation: 'correlation:one' })
    const container = mount(createElement(DiagnosticsExportSection))
    await click(button(container, '导出诊断包'))
    const text = exportSection(container)?.textContent ?? ''
    expect(text).toContain('诊断包导出失败（原因 diagnostics-unavailable）')
    expect(text).not.toContain('Harness 版本')
    expect(container.querySelector('ul[aria-label="诊断检查项"]')).toBeNull()
  })

  it('rejects a document with extra keys instead of rendering it', async () => {
    reply = async () => Response.json({ ...BUNDLE, extras: 'not part of the contract' })
    const container = mount(createElement(DiagnosticsExportSection))
    await click(button(container, '导出诊断包'))
    const text = exportSection(container)?.textContent ?? ''
    expect(text).toContain('诊断包导出失败（原因 diagnostics-export-unreadable）')
    expect(container.querySelector('ul[aria-label="诊断检查项"]')).toBeNull()
  })

  it('names a transport failure instead of an empty success', async () => {
    reply = async () => { throw new Error('offline') }
    const container = mount(createElement(DiagnosticsExportSection))
    await click(button(container, '导出诊断包'))
    expect(exportSection(container)?.textContent).toContain('诊断包导出失败（原因 diagnostics-export-request-failed）')
  })
})
