/** @vitest-environment jsdom */
/** 扩展管理 › 工作流 (PRD 6.2, App 设计规范 v1.3 §8): the Store tab over a stubbed `/.sage/store`.
 *  Cards act into a bottom-right toast, the drawer acts inline, and a failed read is a panel
 *  with 重试; a machine reason code rides `data-reason` and never reaches the visible text. */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetStoreCatalogForTests } from '../../src/product/app/desktop/extensions/store-catalog-client.js'
import { STORE_CONNECT_PROMPT } from '../../src/product/app/desktop/extensions/store-workflow-catalog.js'
import type { StoreWorkflowUse } from '../../src/product/app/desktop/extensions/workflows-pane.js'
import { ExtensionsPage } from '../../src/product/app/desktop/page.js'

const LISTED = { slug: 'content-review', status: 'listed', name_zh: '工业级内容审核', name_en: 'Industrial-grade content review', runnable: true, trial_available: true, signup: null }
const PREPARING = { slug: 'storyboard', status: 'preparing', name_zh: '商品分镜', name_en: 'Product storyboard', runnable: false, trial_available: null, signup: null }
const catalog = (workflows: readonly object[] = [LISTED, PREPARING]) => ({
  state: 'read',
  value: { accounts: [{ id: 'acc-1', name: '个人', kind: 'personal', role: 'owner' }], account: 'acc-1', workflows, productUpdates: true },
})

type Answer = (init: RequestInit | undefined) => unknown
let readAnswer: Answer
let signupAnswer: Answer
let fetcher: ReturnType<typeof vi.fn>
let writeText: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  resetStoreCatalogForTests()
  readAnswer = () => catalog()
  signupAnswer = () => ({ state: 'saved', value: { notify: true } })
  fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith('/.sage/store?')) return Response.json(readAnswer(init))
    if (url === '/.sage/store' && init?.method === 'POST') return Response.json(signupAnswer(init))
    return Response.json({ state: 'unavailable', code: 'not-stubbed' })
  })
  vi.stubGlobal('fetch', fetcher)
  writeText = vi.fn(async () => undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
})
const cleanups: Array<() => void> = []
afterEach(() => { cleanups.splice(0).reverse().forEach((dispose) => dispose()); vi.unstubAllGlobals(); vi.useRealTimers() })

const settle = async () => { await act(async () => { for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0)) }) }
async function mount(props: Parameters<typeof ExtensionsPage>[0] = { initialTab: '工作流' }): Promise<HTMLElement> {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => { root.render(createElement(ExtensionsPage, props)) })
  await settle()
  cleanups.push(() => { act(() => root.unmount()); container.remove() })
  return container
}
const click = async (node: Element) => { await act(async () => { (node as HTMLElement).click() }); await settle() }
const byText = (scope: ParentNode, text: string): HTMLButtonElement => {
  const found = Array.from(scope.querySelectorAll<HTMLButtonElement>('button')).find((node) => node.textContent?.trim() === text)
  expect(found, `button ${text}`).toBeDefined()
  return found!
}
const card = (container: HTMLElement, slug: string): HTMLElement => {
  const found = container.querySelector<HTMLElement>(`article[data-workflow="${slug}"]`)
  expect(found, `card ${slug}`).not.toBeNull()
  return found!
}
const workflowsTab = (container: HTMLElement) => container.querySelector<HTMLButtonElement>('#extensions-management-tab-工作流')!
const drawer = () => document.querySelector<HTMLElement>('.sg-dialog.store-drawer')
const toast = () => document.querySelector<HTMLElement>('.store-toast')
const signupBodies = () => fetcher.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === 'POST')
  .map(([, init]) => JSON.parse(String((init as RequestInit).body)) as Record<string, unknown>)

describe('扩展管理 › 工作流 (PRD 6.2)', () => {
  it('leads the tab list with 工作流, counts the catalog, and keeps only 市场 in the tool row', async () => {
    const container = await mount()
    const tabs = Array.from(container.querySelectorAll('[role="tablist"][aria-label="扩展类型"] [role="tab"]'))
    expect(tabs.map((node) => node.getAttribute('aria-label'))).toEqual(['工作流', '插件', '技能', '连接器'])
    expect(workflowsTab(container).getAttribute('aria-selected')).toBe('true')
    expect(workflowsTab(container).querySelector('.extensions-count')?.textContent).toBe('2')
    expect(container.querySelector('#extensions-management-panel')?.getAttribute('aria-labelledby')).toBe('extensions-management-tab-工作流')
    expect(container.querySelector('button[aria-label="市场"]')).not.toBeNull()
    expect(container.querySelector('button.market-add')).toBeNull()
    expect(fetcher.mock.calls[0]?.[0]).toBe('/.sage/store?view=catalog')
    // Leaving for 技能 brings that tab's add entry back; returning hides it again.
    await click(container.querySelector('[role="tab"][aria-label="技能"]')!)
    expect(workflowsTab(container).getAttribute('aria-selected')).toBe('false')
    expect(container.querySelector('button[aria-label="添加技能"]')).not.toBeNull()
    await click(workflowsTab(container))
    expect(container.querySelector('button[aria-label="添加技能"]')).toBeNull()
  })

  it('shows status tags and the right card action, and hands 免费试用 a marked draft', async () => {
    const used: StoreWorkflowUse[] = []
    const container = await mount({ initialTab: '工作流', onUseWorkflow: (use) => used.push(use) })
    const listed = card(container, 'content-review')
    expect(listed.querySelector('.store-tag')?.textContent).toBe('已上架')
    expect(listed.querySelector('.store-tag')?.getAttribute('data-tone')).toBe('success')
    const preparing = card(container, 'storyboard')
    expect(preparing.querySelector('.store-tag')?.textContent).toBe('筹备中')
    expect(byText(preparing, '登记需求')).not.toBeNull()
    expect(Array.from(preparing.querySelectorAll('button')).some((node) => node.textContent?.includes('免费试用'))).toBe(false)
    await click(byText(listed, '免费试用'))
    expect(used).toHaveLength(1)
    expect(used[0]).toMatchObject({ slug: 'content-review', name: '工业级内容审核', trial: true })
    expect(used[0]!.draft.startsWith('[/workflow:content-review] ')).toBe(true)
    expect(used[0]!.draft).toContain('「工业级内容审核」')
  })

  it('opens the edge drawer with focus on close, marks the card, and closes on Esc back to the opener', async () => {
    const container = await mount()
    const opener = container.querySelector<HTMLButtonElement>('button[aria-label="查看「商品分镜」详情"]')!
    opener.focus()
    await click(opener)
    const box = drawer()
    expect(box).not.toBeNull()
    expect(box!.getAttribute('role')).toBe('dialog')
    expect(box!.getAttribute('aria-label')).toBe('商品分镜')
    expect(box!.parentElement?.classList.contains('store-drawer-backdrop')).toBe(true)
    expect(document.activeElement?.classList.contains('store-drawer-close')).toBe(true)
    expect(card(container, 'storyboard').getAttribute('data-selected')).toBe('true')
    expect(box!.textContent).toContain('筹备中，暂不能试用、报价或接入 AI 工具。')
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(drawer()).toBeNull()
    expect(card(container, 'storyboard').hasAttribute('data-selected')).toBe(false)
    expect(document.activeElement).toBe(opener)
  })

  it('copies the connect prompt from a listed drawer and confirms it twice: the button and a toast', async () => {
    const container = await mount()
    await click(container.querySelector('button[aria-label="查看「工业级内容审核」详情"]')!)
    await click(byText(drawer()!, '接入其他 AI 工具'))
    expect(writeText).toHaveBeenCalledWith(STORE_CONNECT_PROMPT.zh)
    expect(byText(drawer()!, '已复制')).not.toBeNull()
    expect(toast()?.getAttribute('role')).toBe('status')
    expect(toast()?.textContent).toContain('已复制接入提示词')
  })

  it('registers demand inside the drawer and updates the drawer and the card in place', async () => {
    const container = await mount()
    await click(container.querySelector('button[aria-label="查看「商品分镜」详情"]')!)
    await click(byText(drawer()!, '登记需求'))
    expect(signupBodies()).toEqual([{ action: 'signup', account: 'acc-1', workflow: 'storyboard', notify: true }])
    expect(byText(drawer()!, '已登记需求').disabled).toBe(true)
    expect(drawer()!.textContent).toContain('已记录你的需求，上架时通知你。')
    expect(byText(card(container, 'storyboard'), '已登记需求').disabled).toBe(true)
  })

  it('keeps a drawer signup failure inline under the button, without the reason code in the text', async () => {
    signupAnswer = () => ({ state: 'refused', code: 'store-upstream-failed' })
    const container = await mount()
    await click(container.querySelector('button[aria-label="查看「商品分镜」详情"]')!)
    await click(byText(drawer()!, '登记需求'))
    const error = drawer()!.querySelector('.store-inline-error')
    expect(error?.getAttribute('role')).toBe('alert')
    expect(error?.textContent).toBe('登记未完成，请稍后重试。')
    expect(drawer()!.textContent).not.toContain('store-upstream-failed')
    expect(toast()).toBeNull()
  })

  it('fails a card signup into a toast that names the workflow, offers 重试 and does not auto-dismiss', async () => {
    signupAnswer = () => ({ state: 'refused', code: 'store-upstream-failed' })
    const container = await mount()
    await click(byText(card(container, 'storyboard'), '登记需求'))
    expect(toast()?.getAttribute('role')).toBe('alert')
    expect(toast()?.textContent).toContain('「商品分镜」登记需求失败，请重试')
    expect(toast()?.textContent).not.toContain('store-upstream-failed')
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 3200)) })
    expect(toast()).not.toBeNull()
    signupAnswer = () => ({ state: 'saved', value: { notify: true } })
    await click(byText(toast()!, '重试'))
    expect(signupBodies()).toHaveLength(2)
    expect(toast()?.getAttribute('role')).toBe('status')
    expect(byText(card(container, 'storyboard'), '已登记需求')).not.toBeNull()
  }, 10_000)

  it('shows a read failure as a panel with 重试 and a dash count, never an empty grid', async () => {
    readAnswer = () => ({ state: 'unavailable', code: 'store-unreachable' })
    const container = await mount()
    const panel = container.querySelector<HTMLElement>('.state-panel')
    expect(panel?.textContent).toContain('扩展暂时无法读取')
    expect(panel?.getAttribute('data-reason')).toBe('store-unreachable')
    expect(panel?.textContent).not.toContain('store-unreachable')
    expect(container.querySelector('.market-snapshot-grid')).toBeNull()
    expect(workflowsTab(container).querySelector('.extensions-count')?.textContent).toBe('—')
    readAnswer = () => catalog()
    await click(byText(panel!, '重试'))
    expect(card(container, 'content-review')).not.toBeNull()
    expect(workflowsTab(container).querySelector('.extensions-count')?.textContent).toBe('2')
  })

  it('asks a signed-out user to sign in and still lets them copy the connect prompt', async () => {
    readAnswer = () => ({ state: 'refused', code: 'store-sign-in-required' })
    const container = await mount()
    const panel = container.querySelector<HTMLElement>('.state-panel')
    expect(panel?.textContent).toContain('登录后查看工作流')
    await click(byText(panel!, '复制接入提示词'))
    expect(writeText).toHaveBeenCalledWith(STORE_CONNECT_PROMPT.zh)
    expect(toast()?.textContent).toContain('已复制接入提示词')
  })

  it('filters cards by the search box', async () => {
    const container = await mount()
    const search = container.querySelector<HTMLInputElement>('input[aria-label="搜索已安装项"]')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, '分镜')
    await act(async () => { search.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(container.querySelector('article[data-workflow="storyboard"]')).not.toBeNull()
    expect(container.querySelector('article[data-workflow="content-review"]')).toBeNull()
  })
})
