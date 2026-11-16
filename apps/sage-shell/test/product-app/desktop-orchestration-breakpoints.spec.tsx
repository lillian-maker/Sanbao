/** @vitest-environment jsdom */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OrchestrationPage } from '../../src/product/app/desktop/orchestration-page.js'

/** B6/B7 (ADR-0438 D9): the orchestration page's honest skeleton and the two pinned breakpoints.
 *
 *  Orchestration has no domain facts (no Playbook type, no route, no parallel-run record), so the page
 *  must state the gap rather than draw lanes or offer "save as Playbook". The breakpoints are read
 *  from the shipped stylesheet text — jsdom cannot compute media queries. */

const cleanups: Array<() => void> = []
const navigate = () => undefined

beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })
afterEach(() => { cleanups.splice(0).reverse().forEach(dispose => dispose()) })

function mount() {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => { root.render(createElement(OrchestrationPage, { navigate })) })
  cleanups.push(() => { act(() => root.unmount()); container.remove() })
  return container
}

describe('orchestration page (frames 21-22)', () => {
  it('names the missing facts instead of drawing placeholder lanes', () => {
    const container = mount()
    const page = container.querySelector('[aria-label="编排视图"]')!
    expect(page).not.toBeNull()
    expect(page.textContent).toContain('编排视图尚未接通')
    // ADR-0441 / B6: the Playbook store now exists, so the honest sentence names only what is
    // still missing — the multi-expert execution runtime — instead of also denying the store.
    expect(page.textContent).toContain('没有多专家并行执行的运行时记录')
    expect(page.textContent).not.toContain('也没有 Playbook 存储')
    // A lane canvas is still absent, and that has to stay visible rather than implied.
    expect(page.textContent).toContain('泳道编排')
    // Q3-19: internal frame/feature codenames are gone from the page body.
    expect(page.textContent).not.toContain('帧 22')
    expect(page.textContent).not.toContain('WakerFlow 七要素草稿')
  })

  it('offers save-as-Playbook only as a real write, and still no fabricated lane canvas', () => {
    const container = mount()
    // Without a store the save control is still present but disabled and explained: a button that
    // cannot write must not look like it can.
    const save = container.querySelector<HTMLButtonElement>('button[aria-label="存为 Playbook"]')
    expect(save).not.toBeNull()
    expect(save!.disabled).toBe(true)
    expect(container.textContent).toContain('Playbook 存储不可用，因此不能保存')
    // The lane canvas is still not drawn: there is no runtime to draw it from.
    expect(container.querySelector('[aria-label="泳道"]')).toBeNull()
  })

  it('separates what works today from what is still missing', () => {
    const container = mount()
    expect(container.textContent).toContain('现在可以做什么')
    expect(container.textContent).toContain('那是一段提示词文本，不是可保存的编排对象')
    // ADR-0441 made the store real; the needs list must name execution gaps, not deny storage.
    expect(container.textContent).toContain('步骤执行')
    expect(container.textContent).not.toContain('Playbook 存储：可命名保存')
  })

  it('binds experts per step and renders saved Playbooks with step-expert labels (S6)', async () => {
    const savedPayloads: unknown[] = []
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    act(() => {
      root.render(createElement(OrchestrationPage, {
        navigate,
        playbooks: [{
          playbookRef: 'PB-001',
          name: '新品上架巡检',
          steps: [{ ordinal: 1, instruction: '核对库存与价格', expertRef: 'AGT-001' }],
          savedAt: '2026-11-17T00:00:00Z',
          savedFrom: 'orchestration',
        }],
        onSaved: async (req) => { savedPayloads.push(req); return null },
      }))
    })
    cleanups.push(() => { act(() => root.unmount()); container.remove() })

    expect(container.querySelector('[aria-label="已保存 Playbook 列表"]')?.textContent).toContain('新品上架巡检')
    expect(container.querySelector('[aria-label="已保存 Playbook 列表"]')?.textContent).toContain('核对库存与价格')

    const nameInput = container.querySelector<HTMLInputElement>('input[aria-label="Playbook 名称"]')!
    const stepsInput = container.querySelector<HTMLTextAreaElement>('textarea[aria-label="Playbook 步骤"]')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(nameInput, '跨境周报编排')
    act(() => { nameInput.dispatchEvent(new Event('input', { bubbles: true })) })
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(stepsInput, '第一步收集销量\n第二步核算毛利')
    act(() => { stepsInput.dispatchEvent(new Event('input', { bubbles: true })) })

    const step1Select = container.querySelector<HTMLSelectElement>('select[aria-label="步骤 1 负责专家"]')!
    expect(step1Select).not.toBeNull()
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(step1Select, 'AGT-001')
    act(() => { step1Select.dispatchEvent(new Event('change', { bubbles: true })) })

    const saveBtn = container.querySelector<HTMLButtonElement>('button[aria-label="存为 Playbook"]')!
    await act(async () => { saveBtn.click() })
    expect(savedPayloads).toEqual([{
      name: '跨境周报编排',
      steps: [
        { instruction: '第一步收集销量', expertRef: 'AGT-001' },
        { instruction: '第二步核算毛利', expertRef: null },
      ],
    }])
  })
})

describe('pinned breakpoints (frames 99-104)', () => {
  // jsdom gives no file-scheme import.meta.url, so resolve from the package cwd instead.
  const css = readFileSync(resolve(process.cwd(), 'src/product/app/desktop/styles-lifecycle.ts'), 'utf8')

  it('ships the 1100 breakpoint that collapses the right rail', () => {
    expect(css).toContain('@media (max-width: 1100px)')
    const start = css.indexOf('@media (max-width: 1100px)')
    const block = css.slice(start, css.indexOf('}', start))
    expect(block).toContain('preview-open')
  })

  it('ships the 860 breakpoint that collapses the sidebar to an icon rail', () => {
    expect(css).toContain('@media (max-width: 860px)')
    const start = css.indexOf('@media (max-width: 860px)')
    const block = css.slice(start, css.indexOf('`', start))
    expect(block).toContain('.sage-desktop .product-sidebar { width: 52px; }')
    expect(block).toContain('.sidebar-row { justify-content: center; font-size: 0;')
  })
})
