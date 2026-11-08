/** @vitest-environment jsdom */
/** Loop-Q R9 (OBS02/OBS03): the knowledge-centre and sites page shells. The data area shows the
 *  named not-wired reason — "no provider" is never rendered as an empty list. */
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
const snapshot = (): DesktopRead => classifyDesktopState(desktopSessionPayload())
const knowledgeSnapshot = (knowledge: unknown): DesktopRead => classifyDesktopState({
  ...desktopSessionPayload(),
  readout: { knowledge },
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
const control = (container: HTMLElement, label: string): HTMLButtonElement => {
  const button = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  expect(button, `control ${label}`).not.toBeNull()
  return button!
}
const click = async (node: HTMLElement) => { await act(async () => { node.click() }) }
const type = async (input: HTMLInputElement, value: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  await act(async () => { input.dispatchEvent(new Event('input', { bubbles: true })) })
}
const section = (container: HTMLElement, label: string): HTMLElement => {
  const found = container.querySelector<HTMLElement>(`section[aria-label="${label}"]`)
  expect(found, `section ${label}`).not.toBeNull()
  return found!
}

beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })
afterEach(() => { cleanups.splice(0).reverse().forEach(dispose => dispose()); vi.unstubAllGlobals() })

describe('knowledge-centre and sites page shells (Loop-Q R9)', () => {
  it('reaches both pages from the sidebar entries by their h1 titles', async () => {
    const container = await mount(async () => snapshot())
    await click(control(container, '知识中心'))
    expect(container.querySelector('h1')?.textContent).toBe('知识中心')
    await click(control(container, '站点'))
    expect(container.querySelector('h1')?.textContent).toBe('站点')
  })

  it('renders the honest empty knowledge list when the read is empty (knowledge.empty)', async () => {
    const container = await mount(async () => knowledgeSnapshot({ state: 'read', bases: [], repoWiki: { projects: [] } }))
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    const tabs = page.querySelector('[role="tablist"][aria-label="知识视图"]')
    expect(tabs?.querySelectorAll('[role="tab"]')).toHaveLength(2)
    expect(tabs?.querySelector('[role="tab"][aria-label="知识库"]')?.getAttribute('aria-selected')).toBe('true')
    expect(tabs?.querySelector('[role="tab"][aria-label="Repo Wiki"]')?.getAttribute('aria-selected')).toBe('false')
    const toggle = page.querySelector('[aria-label="知识库工具"]')
    expect(toggle?.textContent).toContain('卡片')
    expect(toggle?.textContent).toContain('列表')
    expect(toggle?.textContent).toContain('创建知识库')
    expect(page.textContent).toContain('暂无知识库')
    expect(page.textContent).not.toContain('知识库服务未接通')
    expect(page.querySelectorAll('[data-knowledge-base-id]')).toHaveLength(0)
  })

  /**
   * The Repo Wiki directory column must render the rows the state read carries.
   *
   * `repoWiki.projects` was computed in composition, parsed in `client.ts`, asserted in
   * `desktop-client.spec.ts` — and then dropped: `RepoWikiPane` only called `notWiredNote`, so a
   * read with projects still painted the empty phrases. Data reaching the renderer is not the same
   * as the user seeing it (P-20).
   */
  it('renders the Repo Wiki project rows the read carries instead of always claiming none exist (repo-wiki.list)', async () => {
    const container = await mount(async () => knowledgeSnapshot({
      state: 'read',
      bases: [],
      repoWiki: {
        projects: [
          { workspaceId: 'w1', title: '示例项目', status: 'ungenerated', pageCount: 0, cardCount: 0 },
          { workspaceId: 'w2', title: '已生成项目', status: 'generated', pageCount: 12, cardCount: 4 },
        ],
      },
    }))
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    await click(control(page, 'Repo Wiki'))
    const rows = page.querySelectorAll('[data-repo-wiki-status]')
    expect(rows).toHaveLength(2)
    expect(page.textContent).toContain('示例项目')
    expect(page.textContent).toContain('未生成')
    expect(page.textContent).toContain('已生成 · 12 页 · 4 张卡片')
    // The empty phrase belongs to the zero case only; with rows present it must be gone.
    expect(page.textContent).not.toContain('还没有生成 Wiki 页面')
  })

  /**
   * The 全部 / 已生成 / 未生成 filter must actually filter.
   *
   * The button carried `aria-pressed={filter === label}` and nothing else: the pressed state moved
   * while every row stayed on screen, so the tool row and the list disagreed about the same fact.
   */
  it('filters the Repo Wiki rows by status instead of only moving the pressed button (repo-wiki.default)', async () => {
    const container = await mount(async () => knowledgeSnapshot({
      state: 'read',
      bases: [],
      repoWiki: {
        projects: [
          { workspaceId: 'w1', title: '未生成项目', status: 'ungenerated', pageCount: 0, cardCount: 0 },
          { workspaceId: 'w2', title: '已生成项目', status: 'generated', pageCount: 3, cardCount: 1 },
        ],
      },
    }))
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    await click(control(page, 'Repo Wiki'))
    expect(page.querySelectorAll('[data-repo-wiki-status]')).toHaveLength(2)

    const filterButton = (label: string): HTMLElement => {
      const found = [...page.querySelectorAll('[aria-label="Repo Wiki 筛选"] button')]
        .find((node) => node.textContent === label)
      expect(found, `filter ${label}`).not.toBeUndefined()
      return found as HTMLElement
    }
    await click(filterButton('已生成'))
    expect(filterButton('已生成').getAttribute('aria-pressed')).toBe('true')
    const generated = page.querySelectorAll('[data-repo-wiki-status]')
    expect(generated).toHaveLength(1)
    expect(generated[0]?.getAttribute('data-repo-wiki-status')).toBe('generated')

    await click(filterButton('未生成'))
    const ungenerated = page.querySelectorAll('[data-repo-wiki-status]')
    expect(ungenerated).toHaveLength(1)
    expect(ungenerated[0]?.getAttribute('data-repo-wiki-status')).toBe('ungenerated')

    await click(filterButton('全部'))
    expect(page.querySelectorAll('[data-repo-wiki-status]')).toHaveLength(2)
  })

  it('keeps the honest empty phrase when the read carries no projects (negative control)', async () => {
    const container = await mount(async () => knowledgeSnapshot({ state: 'read', bases: [], repoWiki: { projects: [] } }))
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    await click(control(page, 'Repo Wiki'))
    expect(page.querySelectorAll('[data-repo-wiki-status]')).toHaveLength(0)
    expect(page.textContent).toContain('还没有生成 Wiki 页面')
  })

  it('renders each real base with its name and derived path (knowledge.read)', async () => {
    const base = {
      baseId: 'kb-1',
      name: '工程手册',
      scope: 'workspace',
      workspaceRefs: ['w1'],
      documentCount: 2,
      updatedAt: '2026-10-21T00:00:00.000Z',
      path: '/sage/knowledge/bases/kb-1',
    }
    const container = await mount(async () => knowledgeSnapshot({ state: 'read', bases: [base], repoWiki: { projects: [] } }))
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    const rows = page.querySelectorAll('[data-knowledge-base-id]')
    expect(rows).toHaveLength(1)
    expect(rows[0]?.textContent).toContain('工程手册')
    expect(rows[0]?.textContent).toContain('/sage/knowledge/bases/kb-1')
    expect(page.textContent).not.toContain('暂无知识库')
  })

  it('ADR-0397 follow-up: filters knowledge bases by search query, workspace filter, and card/list layout toggle', async () => {
    const bases = [
      {
        baseId: 'kb-1',
        name: '工程手册',
        scope: 'workspace',
        workspaceRefs: ['workspace:one'],
        documentCount: 2,
        updatedAt: '2026-10-21T00:00:00.000Z',
        path: '/sage/knowledge/bases/kb-1',
      },
      {
        baseId: 'kb-2',
        name: '其他工作区规范',
        scope: 'workspace',
        workspaceRefs: ['workspace:other'],
        documentCount: 1,
        updatedAt: '2026-10-21T00:00:00.000Z',
        path: '/sage/knowledge/bases/kb-2',
      },
      {
        baseId: 'kb-3',
        name: '通用术语表',
        scope: 'user',
        workspaceRefs: [],
        documentCount: 5,
        updatedAt: '2026-10-21T00:00:00.000Z',
        path: '/sage/knowledge/bases/kb-3',
      },
    ]
    const container = await mount(async () => knowledgeSnapshot({ state: 'read', bases, repoWiki: { projects: [] } }))
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    const list = page.querySelector('[aria-label="知识库列表"]') as HTMLElement
    expect(list.getAttribute('data-layout')).toBe('卡片')
    expect(page.querySelectorAll('[data-knowledge-base-id]')).toHaveLength(3)

    const tools = page.querySelector('[aria-label="知识库工具"]') as HTMLElement
    const listBtn = [...tools.querySelectorAll('button')].find((b) => b.textContent === '列表') as HTMLElement
    await click(listBtn)
    expect(page.querySelector('[aria-label="知识库列表"]')?.getAttribute('data-layout')).toBe('列表')

    await click(control(page, '全部工作区'))
    const menu = page.querySelector('[aria-label="工作区筛选"]') as HTMLElement
    await click(menu.querySelectorAll('[role="menuitemradio"]')[1] as HTMLElement)
    expect([...page.querySelectorAll('[data-knowledge-base-id]')].map((el) => el.getAttribute('data-knowledge-base-id'))).toEqual(['kb-1', 'kb-3'])

    const search = page.querySelector<HTMLInputElement>('input[aria-label="搜索知识库"]')!
    await type(search, '工程')
    expect([...page.querySelectorAll('[data-knowledge-base-id]')].map((el) => el.getAttribute('data-knowledge-base-id'))).toEqual(['kb-1'])

    await type(search, '不存在的词')
    expect(page.querySelectorAll('[data-knowledge-base-id]')).toHaveLength(0)
    expect(page.textContent).toContain('没有匹配的知识库')
  })

  it('keeps the named reason and zero rows when the store is unavailable (knowledge.unavailable)', async () => {
    const container = await mount(async () => knowledgeSnapshot({ state: 'unavailable', reason: 'knowledge-store-unavailable' }))
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    expect(page.textContent).toContain('知识库服务未接通（knowledge-store-unavailable）')
    expect(page.textContent).not.toContain('暂无知识库')
    expect(page.querySelectorAll('[data-knowledge-base-id]')).toHaveLength(0)
  })

  it('switches the Repo Wiki tab to its filter pair and search input with the named reason, never no-match (repo-wiki.search.empty)', async () => {
    const container = await mount(async () => snapshot())
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    await click(control(page, 'Repo Wiki'))
    expect(page.querySelector('[role="tab"][aria-label="Repo Wiki"]')?.getAttribute('aria-selected')).toBe('true')
    const filter = page.querySelector('[aria-label="Repo Wiki 筛选"]')
    expect(filter?.textContent).toContain('全部')
    expect(filter?.textContent).toContain('已生成')
    const search = page.querySelector<HTMLInputElement>('input[aria-label="搜索 Repo Wiki 项目"]')
    expect(search?.placeholder).toBe('搜索项目')
    const note = page.querySelector('[role="status"]')
    expect(note?.textContent).toContain('知识库服务未接通（knowledge-store-unavailable）')
    expect(page.textContent).not.toContain('没有匹配')
    // Typing a query keeps the query and the named reason — no source to search, never a
    // fabricated no-match result (the observation typed a query into this exact input).
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, 'sanbao-fixture')
    await act(async () => { search!.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(search!.value).toBe('sanbao-fixture')
    expect(page.querySelector('[role="status"]')?.textContent).toContain('知识库服务未接通')
  })

  it('keeps the sites page on one view and the named not-wired reason, never an empty list (sites.empty)', async () => {
    const container = await mount(async () => snapshot())
    await click(control(container, '站点'))
    const page = section(container, '站点')
    // Q3-08: the shared tab and the add-site entry are gone; only the local view remains.
    expect(page.querySelector('[role="tab"][aria-label="共享给我的"]')).toBeNull()
    expect(page.querySelector('button[aria-label="添加站点"]')).toBeNull()
    expect(page.textContent).not.toContain('共享给我的')
    expect(page.querySelector('[role="status"]')?.textContent).toContain('站点服务未接通（sites-store-unavailable）')
    expect(page.textContent).not.toContain('还没有站点')
  })

  it('falls back to the default named reason when the read carries no readoutKnowledge slot', async () => {
    const read = classifyDesktopState(desktopSessionPayload())
    expect(read.kind === 'read' && 'readoutKnowledge' in read).toBe(false)
    const container = await mount(async () => read)
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    expect(page.querySelector('[role="status"]')?.textContent).toContain('知识库服务未接通（knowledge-store-unavailable）')
  })

  it('carries the wired readout reason from the state envelope into the note', async () => {
    const wired = classifyDesktopState({ ...desktopSessionPayload(), readout: { knowledge: { state: 'unavailable', reason: 'knowledge-store-unavailable' } } })
    expect(wired.kind === 'read' && wired.readoutKnowledge?.reason).toBe('knowledge-store-unavailable')
    const container = await mount(async () => wired)
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    expect(page.querySelector('[role="status"]')?.textContent).toContain('知识库服务未接通（knowledge-store-unavailable）')
  })

  it('keeps every action path fail-closed: no submit forms, no fabricated generate entries', async () => {
    const container = await mount(async () => snapshot())
    await click(control(container, '知识中心'))
    const knowledge = section(container, '知识中心')
    expect(knowledge.querySelector('button[type="submit"]')).toBeNull()
    // 创建知识库 opens the dialog (R10); its own 创建 answers the named refusal, never creates.
    await click(control(knowledge, '创建知识库'))
    expect(knowledge.querySelector('[role="dialog"]')).not.toBeNull()
    await click(control(knowledge, '取消'))
    expect(knowledge.querySelector('[role="dialog"]')).toBeNull()
    await click(control(container, '站点'))
    const sites = section(container, '站点')
    expect(sites.querySelector('button[type="submit"]')).toBeNull()
    expect(sites.textContent).not.toContain('创建站点')
    expect(sites.textContent).not.toContain('生成')
  })

  it('opens the create dialog with the observed shape and fail-closed create (knowledge.create.open)', async () => {
    const container = await mount(async () => snapshot())
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    await click(control(page, '创建知识库'))
    const dialog = page.querySelector('[role="dialog"]') as HTMLElement
    expect(dialog.textContent).toContain('创建知识库')
    const name = dialog.querySelector<HTMLInputElement>('input[aria-label="知识库名称"]')!
    expect(name.placeholder).toBe('例如：工程手册')
    expect(name.value).toBe('')
    expect(name.maxLength).toBe(50)
    expect(dialog.textContent).toContain('0/50')
    expect(dialog.querySelector<HTMLInputElement>('input[aria-label="用户"]')?.checked).toBe(true)
    expect(dialog.textContent).toContain('当前用户的所有现有及未来工作区均可使用此知识库')
    expect(control(dialog, '创建').disabled).toBe(true)
    expect(control(dialog, '关闭')).not.toBeNull()
    expect(control(dialog, '取消')).not.toBeNull()
  })

  it('switches the create dialog to the workspace scope with selection chips (create.workspace / create.ready)', async () => {
    const container = await mount(async () => snapshot())
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    await click(control(page, '创建知识库'))
    const dialog = page.querySelector('[role="dialog"]') as HTMLElement
    await click(dialog.querySelector('input[aria-label="工作区"]') as HTMLElement)
    expect(dialog.textContent).toContain('至少选择一个可以使用此知识库的工作区')
    expect(control(dialog, '创建').disabled).toBe(true)
    await click(control(dialog, '选择工作区'))
    // The fixture carries one workspace; picking it plus a name reaches the observed ready state.
    await click(control(dialog, '工作区选项 工作区'))
    expect(dialog.querySelector('[aria-label="已选工作区"]')?.textContent).toContain('工作区')
    await type(dialog.querySelector<HTMLInputElement>('input[aria-label="知识库名称"]')!, 'sanbao-fixture-kb')
    expect(dialog.textContent).toContain('17/50')
    const create = control(dialog, '创建')
    expect(create.disabled).toBe(false)
    // T12: ready now posts the real route. The dialog must say nothing about success — the row
    // belongs to the list, which comes from the next state read, not from the receipt.
    const fetcher = vi.fn(async (url: string) => url === '/.sage/knowledge/bases'
      ? Response.json({ state: 'saved', baseId: 'kb-0f0e9c1a-1111-4222-8333-444455556666', savedAt: '2026-10-24T05:00:00.000Z' })
      : Response.json({ state: 'unavailable', code: 'unexpected-route' }))
    vi.stubGlobal('fetch', fetcher)
    await click(create)
    const call = fetcher.mock.calls.find(([url]) => url === '/.sage/knowledge/bases')
    expect(call).toBeDefined()
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      name: 'sanbao-fixture-kb', scope: 'workspace', workspaceRefs: ['workspace:one'],
    })
    // The dialog is gone: a committed create closes it rather than reporting success into a form.
    expect(page.querySelector('[role="dialog"]')).toBeNull()
  })

  it('reports a refused create by its own code and never claims the base was created', async () => {
    const container = await mount(async () => snapshot())
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    await click(control(page, '创建知识库'))
    const dialog = page.querySelector('[role="dialog"]') as HTMLElement
    await click(dialog.querySelector('input[aria-label="工作区"]') as HTMLElement)
    await click(control(dialog, '选择工作区'))
    await click(control(dialog, '工作区选项 工作区'))
    await type(dialog.querySelector<HTMLInputElement>('input[aria-label="知识库名称"]')!, '被拒绝的知识库')
    const fetcher = vi.fn(async (url: string) => url === '/.sage/knowledge/bases'
      ? Response.json({ code: 'knowledge-store-unavailable', stage: 'local-system', retryable: true, correlation: 'c-1' })
      : Response.json({ state: 'unavailable', code: 'unexpected-route' }))
    vi.stubGlobal('fetch', fetcher)
    await click(control(dialog, '创建'))
    // The named cause reaches the user, and the dialog stays open so the text is not lost.
    expect(dialog.textContent).toContain('knowledge-store-unavailable')
    expect(dialog.textContent).not.toContain('已创建')
    expect(page.querySelector('[role="dialog"]')).not.toBeNull()
  })

  /**
   * The filter menu must hang off a POSITIONED ancestor.
   *
   * `.small-menu` is `position: absolute; bottom: 100%`. With no positioned ancestor it resolves
   * against `.product-surface`, so on the knowledge page — whose tools row sits near the top —
   * the menu landed at y = -32.5 with its only option centred at y = -11.25, i.e. entirely above
   * the viewport. Measured in the packaged app on 2026-10-24; a real user could not click it
   * either, so DMG-06's knowledge phase could never pass.
   *
   * This test can only check the structure (jsdom does no layout), so that is all it claims: the
   * trigger and the menu share a `.relative` wrapper. The geometric proof is the packaged run.
   */
  it('hangs the workspace filter menu off a positioned ancestor (workspace-filter.open)', async () => {
    const container = await mount(async () => snapshot())
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    await click(control(page, '全部工作区'))
    const menu = page.querySelector('[aria-label="工作区筛选"]') as HTMLElement
    const wrapper = menu.parentElement
    // `position: absolute` resolves against the nearest positioned ancestor; without one the
    // menu is placed against the page surface and lands off-screen.
    expect(wrapper?.className ?? '').toContain('relative')
    // The trigger must be inside that same wrapper, or the menu is anchored to the page, not to
    // the button it belongs to.
    expect(wrapper?.querySelector('[aria-label="全部工作区"]')).not.toBeNull()
  })

  it('opens the workspace filter menu from the knowledge list tools (workspace-filter.open)', async () => {
    const container = await mount(async () => snapshot())
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    await click(control(page, '全部工作区'))
    const menu = page.querySelector('[aria-label="工作区筛选"]') as HTMLElement
    expect(menu.textContent).toContain('全部工作区')
    expect(menu.textContent).toContain('工作区')
    await click(menu.querySelectorAll('[role="menuitemradio"]')[1] as HTMLElement)
    // The trigger keeps its stable label; its text names the picked scope.
    expect(control(page, '全部工作区').textContent).toBe('工作区')
    expect(page.querySelector('[aria-label="工作区筛选"]')).toBeNull()
  })

  it('shows the Repo Wiki default shape: three filters, view toggle, never a zero metric (repo-wiki.default / repo-wiki.list)', async () => {
    const container = await mount(async () => snapshot())
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    await click(control(page, 'Repo Wiki'))
    expect(page.textContent).toContain('将代码转化为 Repo Wiki／涵盖技术栈与架构')
    const filter = page.querySelector('[aria-label="Repo Wiki 筛选"]') as HTMLElement
    for (const label of ['全部', '已生成', '未生成']) {
      expect(filter.textContent).toContain(label)
    }
    const viewToggle = filter.querySelector('[aria-label="Repo Wiki 视图切换"]') as HTMLElement
    expect(viewToggle.textContent).toContain('卡片')
    expect(viewToggle.textContent).toContain('列表')
    // Both views stay on the named not-wired note — no fabricated card, no zero-metric row.
    await click((viewToggle.querySelectorAll('button')[1] as HTMLElement))
    expect(page.querySelector('[role="status"]')?.textContent).toContain('知识库服务未接通')
    expect(page.textContent).not.toContain('去生成')
  })
})

describe('the Repo Wiki ungenerated workspace (OBS02.repo-wiki.setup / knowledge-cards)', () => {
  it('shows the directory column and the configuration column with the observed defaults', async () => {
    const container = await mount(async () => snapshot())
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    await click(control(page, 'Repo Wiki'))

    // Left column: a disabled search, the two directory entries, and the ungenerated empty state.
    const directory = page.querySelector('[aria-label="Wiki 目录"]') as HTMLElement
    expect(directory).not.toBeNull()
    const search = directory.querySelector<HTMLInputElement>('input[aria-label="搜索 Wiki 页面"]')
    expect(search?.disabled).toBe(true)
    expect(directory.textContent).toContain('页面')
    expect(directory.textContent).toContain('知识卡片')
    expect(directory.textContent).toContain('还没有生成 Wiki 页面')
    expect(directory.textContent).toContain('在右侧完成配置并生成 Repo Wiki')

    // Right column: language pair with 中文 selected, two disabled-off toggles, one on.
    const config = page.querySelector('[aria-label="生成 Repo Wiki"]') as HTMLElement
    expect(config).not.toBeNull()
    const languages = [...config.querySelectorAll<HTMLButtonElement>('[aria-label="语言"] button')]
    expect(languages.map((item) => [item.textContent, item.getAttribute('aria-pressed')]))
      .toEqual([['English', 'false'], ['简体中文', 'true']])
    for (const label of ['自动更新', '自动导出']) {
      const toggle = config.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!
      expect(toggle.checked, label).toBe(false)
      expect(toggle.disabled, label).toBe(true)
    }
    const agent = config.querySelector<HTMLInputElement>('input[aria-label="智能体引用"]')!
    expect(agent.checked).toBe(true)
    expect(agent.disabled).toBe(true)
    expect(config.textContent).toContain('仅支持 Git 仓库')

    // 生成 answers the honest refusal; nothing is generated.
    await click(control(config, '生成'))
    // Two status regions exist: the persistent not-wired note and the action receipt.
    // The receipt is the last one; taking the first would read the standing note instead.
    const receipts = [...page.querySelectorAll('[role="status"]')]
    expect(receipts.at(-1)?.textContent).toContain('生成 Repo Wiki 尚未接通')
  })

  it('switches to the knowledge-card view with its own copy, export path and wide toggle', async () => {
    const container = await mount(async () => snapshot())
    await click(control(container, '知识中心'))
    const page = section(container, '知识中心')
    await click(control(page, 'Repo Wiki'))

    const directory = page.querySelector('[aria-label="Wiki 目录"]') as HTMLElement
    await click([...directory.querySelectorAll('button')].find((item) => item.textContent === '知识卡片') as HTMLElement)

    expect(directory.querySelector<HTMLInputElement>('input[aria-label="搜索知识卡片"]')?.disabled).toBe(true)
    expect(directory.textContent).toContain('还没有知识卡片')
    expect(directory.textContent).toContain('在右侧完成配置并生成知识卡片')

    const config = page.querySelector('[aria-label="生成知识卡片"]') as HTMLElement
    expect(config).not.toBeNull()
    // The export path is the observed one.
    expect(config.textContent).toContain('.qoder/repowiki/knowledge')
    // The observation says the joint-generation sentence is NOT in this view: it belongs to the
    // Repo Wiki configuration column, which is what gets hidden. Rendering it here would copy the
    // sentence into the one section built to replace it.
    expect(config.textContent).not.toContain('共同生成、共同更新')
    // The wide reading view starts off. Pressing it is asserted in repo-wiki-controls.spec.tsx:
    // the observed wide view removes this whole column, so the button that pressed it is gone
    // and cannot carry its own `aria-pressed` back to false.
    const wide = control(config, '宽阅读视图')
    expect(wide.getAttribute('aria-pressed')).toBe('false')

    // Still reachable before the column is collapsed.
    await click(control(config, '生成'))
    const receipts = [...page.querySelectorAll('[role="status"]')]
    expect(receipts.at(-1)?.textContent).toContain('生成知识卡片尚未接通')
  })

  it('drives Sites, Automation, Usage, Search, Home Workspace, Workspace Create, Context Menu and Terminal/Sidepanel over stubbed global fetch with positive and negative controls (QDR.OBS03.sites.* / QDR.P03.* / QDR.OBS01.usage.open / QDR.P02.search.empty / QDR.P01.home.workspace / QDR.P13.create.* / QDR.O01.context.menu.open / QDR.P14.*)', async () => {
    const basePayload = desktopSessionPayload()
    let wire: unknown = {
      ...basePayload,
      siteTemplates: {
        state: 'read',
        reason: null,
        entries: [{ templateId: 'tpl:1', name: 'Orbit', source: 'builtin', version: '1.0.0', prompt: null }],
      },
      terminal: {
        state: 'read',
        reason: null,
        terminals: [{ terminalId: 'term:1', name: 'build', type: 'shell', status: { kind: 'running' } }],
      },
    }

    const fetcher = vi.fn(async (url: string) => {
      if (url === '/.sage/state') return Response.json(wire)
      if (url === '/.sage/search') {
        return Response.json({
          state: 'read',
          query: 'no-hit',
          matters: [],
          sessions: { state: 'available', items: [], hasMore: false },
        })
      }
      if (url === '/.sage/workspace/adopt') {
        return Response.json({ state: 'adopted', workspaceId: 'workspace:two', path: '/tmp/example-dir', title: '示例目录' })
      }
      return Response.json({ state: 'unavailable', code: 'stub-unwired' })
    })
    vi.stubGlobal('fetch', fetcher)

    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    await act(async () => {
      root.render(createElement(DesktopPage, {
        readBootstrap: unavailableBootstrap,
        preferencesController: inertPreferencesController,
      }))
    })
    cleanups.push(() => { act(() => { root.unmount() }); container.remove() })

    // 1. Q3-03 removed the top-bar terminal entry; the session-area integrated terminal stays.
    // QDR.P14.terminal.entry + QDR.P14.sidepanel.entry + QDR.O01.context.menu.open
    expect(container.querySelector('button[aria-label="终端"]')).toBeNull()
    const terminal = section(container, '集成终端')
    expect(terminal.querySelector<HTMLDetailsElement>('details.session-drawer')?.open).toBe(true)
    expect(terminal.textContent).toContain('build · shell')
    const sideBtn = control(container, '侧面板')
    expect(sideBtn.getAttribute('aria-pressed')).toBe('true')
    await click(sideBtn)
    expect(sideBtn.getAttribute('aria-pressed')).toBe('false')
    await click(control(container, '添加上下文'))
    expect(container.querySelector('[role="menu"][aria-label="上下文类型"]')).not.toBeNull()
    await click(control(container, '添加上下文'))

    // 2. QDR.OBS03.sites.entry / empty: the template catalogue stays, the shared tab and the
    // add-site entry are removed (Q3-08), and no loading placeholder pretends a reload.
    await click(control(container, '站点'))
    const sitesPage = section(container, '站点')
    expect(sitesPage.textContent).toContain('起步模板目录已读取（1 项）')
    expect(sitesPage.querySelector('[role="tab"][aria-label="共享给我的"]')).toBeNull()
    expect(sitesPage.querySelector('[role="tab"][aria-label="我的站点"]')).toBeNull()
    expect(sitesPage.querySelector('button[aria-label="添加站点"]')).toBeNull()
    expect(sitesPage.querySelector('.sites-loading')).toBeNull()

    // 3. QDR.P03.list.empty / create.empty
    await click(control(container, '自动化'))
    const autoPage = section(container, '自动化')
    expect(autoPage.getAttribute('data-automation-workspaces')).toBe('1')
    expect(autoPage.textContent).toContain('已读取可用工作区：1 个')
    await click(control(autoPage, '新建自动化'))
    const autoDialog = autoPage.querySelector('[role="dialog"][aria-label="新建自动化"]')!
    expect(autoDialog.querySelector<HTMLInputElement>('input[aria-label="工作区"]')?.placeholder).toBe('可选工作区：工作区')
    await click(control(autoDialog as HTMLElement, '取消'))

    // 4. QDR.OBS01.usage.open
    await click(control(container, '用量'))
    const usageDialog = container.querySelector('[role="dialog"][aria-label="用量"]')!
    expect(usageDialog.getAttribute('data-usage-monitor')).toBe('read')
    expect(usageDialog.textContent).toContain('运行监控已读（记录 2 条）')
    await click(control(container, '用量'))

    // 5. QDR.P02.search.empty
    await click(control(container, '搜索'))
    const searchArea = container.querySelector<HTMLTextAreaElement>('textarea[aria-label="搜索查询"]')!
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(searchArea, 'no-hit')
    await act(async () => { searchArea.dispatchEvent(new Event('input', { bubbles: true })) })
    await click(control(container, '执行搜索'))
    expect(container.textContent).toContain('没有事项命中。')
    expect(container.textContent).toContain('没有会话命中。')

    // 6. QDR.P13.create.empty / create.ready
    await click(control(container, '工作区'))
    const wsPage = section(container, '工作区')
    expect(wsPage.textContent).toContain('未选择文件夹')
    await click(control(wsPage, '选择文件夹'))
    expect(wsPage.textContent).toContain('示例目录')
    expect(wsPage.querySelector('[aria-label="主要"]')?.textContent).toBe('主要')

    // Negative control: when state slots are unavailable, none of the read-only indicators appear
    wire = {
      ...basePayload,
      sessionChannel: { ...basePayload.sessionChannel, state: 'unavailable' },
      workspaces: { source: 'workspace-follow', state: 'unavailable', reason: 'not-read', entries: [], order: [], archivedSessions: 0, frames: 0, unapplied: 0 },
      siteTemplates: { state: 'unavailable', reason: 'site-templates-provider-unavailable', entries: [] },
      runMonitor: { state: 'unavailable', steps: { state: 'unavailable', lastTurnEnd: null, observedRecords: 0, reason: 'monitor-not-read' }, axes: [] },
    }
    const negContainer = document.createElement('div')
    document.body.append(negContainer)
    const negRoot = createRoot(negContainer)
    await act(async () => {
      negRoot.render(createElement(DesktopPage, {
        readBootstrap: unavailableBootstrap,
        preferencesController: inertPreferencesController,
      }))
    })
    cleanups.push(() => { act(() => { negRoot.unmount() }); negContainer.remove() })
    expect(negContainer.querySelector('[aria-label="工作区状态未知"]')).not.toBeNull()
    await click(control(negContainer, '站点'))
    expect(negContainer.textContent).not.toContain('起步模板目录已读取')
    await click(control(negContainer, '自动化'))
    expect(negContainer.querySelector('section[aria-label="自动化"]')?.getAttribute('data-automation-workspaces')).toBe('unverified')
    await click(control(negContainer, '用量'))
    expect(negContainer.querySelector('[role="dialog"][aria-label="用量"]')?.getAttribute('data-usage-monitor')).toBe('unavailable')
  })
})

/** R8: the list row opens the base's own page in place. The detail read is the only source of the
 *  entries — an unavailable read names its reason and an empty read says 「还没有资料」 without an
 *  add button, because no add action is wired. */
describe('R8 knowledge base detail', () => {
  const BASE = {
    baseId: 'kb-1',
    name: '工程手册',
    scope: 'workspace' as const,
    workspaceRefs: ['w1'],
    documentCount: 1,
    updatedAt: '2026-10-21T00:00:00.000Z',
    path: '/sage/knowledge/bases/kb-1',
  }
  const listSnapshot = () => knowledgeSnapshot({ state: 'read', bases: [BASE], repoWiki: { projects: [] } })
  const detailFetch = (body: unknown) => vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    return url === '/.sage/knowledge/detail?baseId=kb-1'
      ? Response.json(body)
      : Response.json({ state: 'unavailable', code: 'unscripted' })
  })
  const openPage = async (): Promise<HTMLElement> => {
    const container = await mount(async () => listSnapshot())
    await click(control(container, '知识中心'))
    return section(container, '知识中心')
  }

  it('opens from the whole row and renders the base name, entry titles, and each entry\'s own summary', async () => {
    const content = '部署脚本必须使用 0600 权限并通过原子 rename 落盘。'.repeat(6)
    const fetcher = detailFetch({
      state: 'read',
      base: BASE,
      entries: [{ entryId: 'entry-1', baseId: 'kb-1', title: '部署约定', content, createdAt: '2026-10-21T00:00:00.000Z', sourceRef: null }],
    })
    vi.stubGlobal('fetch', fetcher)
    const page = await openPage()

    await click(page.querySelector('[data-knowledge-base-id="kb-1"]') as HTMLElement)
    expect(fetcher).toHaveBeenCalledWith('/.sage/knowledge/detail?baseId=kb-1', expect.anything())
    expect(page.querySelector('[data-knowledge-detail-id="kb-1"]')).not.toBeNull()
    expect(page.querySelector('.knowledge-detail-head h2')?.textContent).toBe('工程手册')

    const entries = page.querySelectorAll('[data-knowledge-entry-id]')
    expect(entries).toHaveLength(1)
    expect(entries[0]?.textContent).toContain('部署约定')
    const summary = entries[0]?.querySelector('.knowledge-entry-summary')?.textContent ?? ''
    expect(summary.endsWith('…')).toBe(true)
    expect(summary.slice(0, -1)).toBe(content.slice(0, 120))
    // The full body is not painted as the summary.
    expect(entries[0]?.textContent).not.toContain(content)

    await click(control(page, '返回知识库列表'))
    expect(page.querySelector('[data-knowledge-detail-id]')).toBeNull()
    expect(page.querySelectorAll('[data-knowledge-base-id]')).toHaveLength(1)
  })

  it('says 还没有资料 on a true empty read and offers no add action', async () => {
    vi.stubGlobal('fetch', detailFetch({ state: 'read', base: BASE, entries: [] }))
    const page = await openPage()
    await click(control(page, '打开知识库 工程手册'))
    expect(page.querySelector('[data-knowledge-detail-id="kb-1"]')).not.toBeNull()
    expect(page.textContent).toContain('还没有资料')
    expect(page.querySelectorAll('[data-knowledge-entry-id]')).toHaveLength(0)
    expect(page.querySelector('[aria-label="知识库条目"]')).toBeNull()
    expect(page.querySelector('button[aria-label*="添加"]')).toBeNull()
    expect(page.querySelector('button[aria-label*="上传"]')).toBeNull()
  })

  it('keeps the named reason when the store cannot be read, and names a vanished base separately', async () => {
    vi.stubGlobal('fetch', detailFetch({ state: 'unavailable', reason: 'knowledge-store-unavailable' }))
    const page = await openPage()
    await click(control(page, '打开知识库 工程手册'))
    expect(page.textContent).toContain('知识库详情读取不可用（knowledge-store-unavailable）——不据此断言没有资料。')
    expect(page.textContent).not.toContain('还没有资料')
  })

  it('names knowledge-base-not-found instead of an empty detail', async () => {
    vi.stubGlobal('fetch', detailFetch({ state: 'unavailable', reason: 'knowledge-base-not-found' }))
    const page = await openPage()
    await click(control(page, '打开知识库 工程手册'))
    expect(page.textContent).toContain('知识库不存在（knowledge-base-not-found）——请返回列表刷新后重试。')
    expect(page.textContent).not.toContain('还没有资料')
  })

  it('the row action buttons keep their own action and do not open the detail', async () => {
    const fetcher = detailFetch({ state: 'read', base: BASE, entries: [] })
    vi.stubGlobal('fetch', fetcher)
    const page = await openPage()
    await click(control(page, '沉淀知识卡片 工程手册'))
    expect(page.querySelector('[data-knowledge-detail-id]')).toBeNull()
    expect(fetcher.mock.calls.some(([input]) => String(input).startsWith('/.sage/knowledge/detail'))).toBe(false)
  })
})
