/** @vitest-environment jsdom */
/**
 * QDR.OBS02: the Repo Wiki controls that used to move nothing.
 *
 * Four of the thirteen OBS02 states name a control whose only effect was its own
 * `aria-pressed`. A toggle that repaints nothing is worse than a missing one: the pressed state
 * claims a view that does not exist, and a reader of the matrix cannot tell the difference.
 *
 * These tests are written against the observed behaviour, not against the current code:
 *  - `repo-wiki.search.empty`: a query with no match shows 没有匹配的 Repo Wiki 项目 /
 *    尝试调整搜索词或生成状态, and keeps the query.
 *  - `repo-wiki.knowledge-cards.wide`: 宽阅读视图 collapses the right configuration column,
 *    the reading column takes the whole area, and the top bar offers 打开侧边栏.
 *  - `repo-wiki.knowledge-cards`: the knowledge-card section really changes the configuration
 *    column, not only the copy.
 */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { classifyDesktopState, type DesktopBootstrapRead, type DesktopRead } from '../../src/product/app/desktop/client.js'
import type { DevicePreferencesController } from '../../src/product/app/desktop/device-preferences.js'
import { DesktopPage } from '../../src/product/app/desktop/page.js'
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

const PROJECTS = [
  { workspaceId: 'w1', title: '示例项目', status: 'ungenerated' as const, pageCount: 0, cardCount: 0 },
  { workspaceId: 'w2', title: '已生成项目', status: 'generated' as const, pageCount: 12, cardCount: 4 },
]
const snapshot = (): DesktopRead => classifyDesktopState({
  ...desktopSessionPayload(),
  readout: { knowledge: { state: 'read', bases: [], repoWiki: { projects: PROJECTS } } },
})

async function mount(readState: () => Promise<DesktopRead>): Promise<HTMLElement> {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(createElement(DesktopPage, {
      readState,
      readBootstrap: unavailableBootstrap,
      preferencesController: inertPreferencesController,
    }))
  })
  cleanups.push(() => { act(() => { root.unmount() }); container.remove() })
  return container
}
const click = async (node: HTMLElement) => { await act(async () => { node.click() }) }
const type = async (input: HTMLInputElement, value: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  await act(async () => { input.dispatchEvent(new Event('input', { bubbles: true })) })
}
const searchBox = (page: HTMLElement): HTMLInputElement =>
  page.querySelector<HTMLInputElement>('input[aria-label="搜索 Repo Wiki 项目"]')!

async function openRepoWiki(): Promise<HTMLElement> {
  const container = await mount(async () => snapshot())
  await click(container.querySelector<HTMLButtonElement>('button[aria-label="知识中心"]')!)
  const page = container.querySelector<HTMLElement>('section[aria-label="知识中心"]')!
  await click(page.querySelector<HTMLButtonElement>('button[aria-label="Repo Wiki"]')!)
  return page
}

beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })
afterEach(() => { cleanups.splice(0).reverse().forEach(dispose => dispose()); vi.unstubAllGlobals() })

describe('Repo Wiki controls that must move something (QDR.OBS02)', () => {
  it('narrows the rows to the query and names the observed no-match state', async () => {
    const page = await openRepoWiki()
    expect(page.querySelectorAll('[data-repo-wiki-status]')).toHaveLength(2)

    await type(searchBox(page), '示例')
    const matched = page.querySelectorAll('[data-repo-wiki-status]')
    expect(matched).toHaveLength(1)
    expect(matched[0]?.textContent).toContain('示例项目')

    await type(searchBox(page), 'sanbao-fixture-no-match')
    expect(page.querySelectorAll('[data-repo-wiki-status]')).toHaveLength(0)
    expect(page.textContent).toContain('没有匹配的 Repo Wiki 项目')
    expect(page.textContent).toContain('尝试调整搜索词或生成状态')
    // The query survives: the observed state keeps it while showing the empty result.
    expect(searchBox(page).value).toBe('sanbao-fixture-no-match')

    // Clearing restores the rows — the no-match state is not sticky.
    await type(searchBox(page), '')
    expect(page.querySelectorAll('[data-repo-wiki-status]')).toHaveLength(2)
  })

  it('keeps a status filter and a query as one intersection, not two competing truths', async () => {
    const page = await openRepoWiki()
    const filterButton = (label: string): HTMLElement => [...page.querySelectorAll('[aria-label="Repo Wiki 筛选"] button')]
      .find(node => node.textContent === label) as HTMLElement
    await click(filterButton('已生成'))
    expect(page.querySelectorAll('[data-repo-wiki-status]')).toHaveLength(1)

    await type(searchBox(page), '示例')
    // 示例项目 is ungenerated, so the generated filter and the query together match nothing —
    // and the filter's own phrase would be a second claim about the same empty result.
    expect(page.querySelectorAll('[data-repo-wiki-status]')).toHaveLength(0)
    expect(page.textContent).toContain('没有匹配的 Repo Wiki 项目')
  })

  it('collapses the configuration column into the observed wide reading view', async () => {
    const page = await openRepoWiki()
    const directory = page.querySelector<HTMLElement>('[aria-label="Wiki 目录"]')!
    await click([...directory.querySelectorAll('button')].find(node => node.textContent === '知识卡片')!)

    const config = page.querySelector<HTMLElement>('section[aria-label="生成知识卡片"]')!
    expect(config).not.toBeNull()
    const wide = config.querySelector<HTMLButtonElement>('button[aria-label="宽阅读视图"]')!
    expect(wide.getAttribute('aria-pressed')).toBe('false')

    await click(wide)
    // The configuration column is gone from the page, and the reading column takes the area.
    expect(page.querySelector('section[aria-label="生成知识卡片"]')).toBeNull()
    expect(page.querySelector('.repo-wiki-layout')?.getAttribute('data-wide')).toBe('true')
    expect(page.textContent).toContain('打开侧边栏')

    await click([...page.querySelectorAll('button')].find(node => node.textContent === '打开侧边栏')!)
    expect(page.querySelector('section[aria-label="生成知识卡片"]')).not.toBeNull()
    expect(page.querySelector('.repo-wiki-layout')?.getAttribute('data-wide')).toBe('false')
  })
})

describe('Repo Wiki project selection and layout (QDR.OBS02)', () => {
  const projectRowButton = (page: HTMLElement, title: string): HTMLButtonElement =>
    [...page.querySelectorAll<HTMLButtonElement>('.repo-wiki-project button')]
      .find(node => node.textContent === title) as HTMLButtonElement

  it('enters the project configuration page from a project row and returns to the default page', async () => {
    const page = await openRepoWiki()
    // The default page lists projects; it is not the configuration page for any one of them.
    expect(page.querySelectorAll('[data-repo-wiki-status]')).toHaveLength(2)
    const goGenerate = [...page.querySelectorAll<HTMLButtonElement>('button')]
      .filter(node => node.textContent === '去生成')
    expect(goGenerate).toHaveLength(2)

    await click(goGenerate[0]!)
    // The configuration column is now scoped to the project that was chosen.
    const config = page.querySelector<HTMLElement>('section[aria-label="生成 Repo Wiki"]')!
    expect(config.querySelector('h2')?.textContent).toContain('示例项目')
    // The directory takes the observed setup shape: the ungenerated empty state, not the rows.
    const directory = page.querySelector<HTMLElement>('[aria-label="Wiki 目录"]')!
    expect(directory.querySelector('input[aria-label="搜索 Wiki 页面"]')).not.toBeNull()
    expect(directory.textContent).toContain('还没有生成 Wiki 页面')

    // The observed exit is the top Repo Wiki entry, which restores the default 全部/卡片 page.
    await click(page.querySelector<HTMLButtonElement>('button[aria-label="Repo Wiki"]')!)
    expect(page.querySelectorAll('[data-repo-wiki-status]')).toHaveLength(2)
    expect(page.querySelector('.repo-wiki-projects')?.getAttribute('data-layout')).toBe('卡片')
  })

  it('renders the project rows in the chosen layout', async () => {
    const page = await openRepoWiki()
    const toggle = (label: string): HTMLElement => [...page.querySelectorAll('[aria-label="Repo Wiki 视图切换"] button')]
      .find(node => node.textContent === label) as HTMLElement
    expect(page.querySelector('.repo-wiki-projects')?.getAttribute('data-layout')).toBe('卡片')
    await click(toggle('列表'))
    // jsdom does no layout, so the arrangement itself is the stylesheet's job. What this asserts
    // is that the switch reaches the rows at all — the defect it replaces never did.
    expect(page.querySelector('.repo-wiki-projects')?.getAttribute('data-layout')).toBe('列表')
    expect(page.querySelectorAll('[data-repo-wiki-status]')).toHaveLength(2)
    await click(toggle('卡片'))
    expect(page.querySelector('.repo-wiki-projects')?.getAttribute('data-layout')).toBe('卡片')
  })
})
