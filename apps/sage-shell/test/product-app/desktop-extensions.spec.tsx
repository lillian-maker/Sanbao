/** @vitest-environment jsdom */
/** Loop-Q R11 line A: the extension-management page rebuild and the market shell (QDR.P04.
 *  installed.* / market.*). No extension-store or market provider exists, so the data areas show
 *  the named not-wired reasons and never the observed empty-list wording — "no provider" is not
 *  "empty list". The add menus and the ADR-0306 add-MCP entry stay structure-only and fail-closed. */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ExtensionsPage } from '../../src/product/app/desktop/page.js'
import { classifyExtensionsRead } from '../../src/product/app/desktop/extensions-controller.js'
import type { ExtensionsController, ExtensionsRead } from '../../src/product/app/desktop/extensions-controller.js'

beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })
const cleanups: Array<() => void> = []
afterEach(() => { cleanups.splice(0).reverse().forEach((dispose) => dispose()); vi.unstubAllGlobals() })

async function mount(node: React.ReactElement): Promise<HTMLElement> {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => { root.render(node) })
  cleanups.push(() => { act(() => root.unmount()); container.remove() })
  return container
}
const control = (container: HTMLElement, label: string): HTMLButtonElement => {
  const button = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  expect(button, `control ${label}`).not.toBeNull()
  return button!
}
const click = async (node: HTMLElement) => { await act(async () => { node.click() }) }
const tab = (container: HTMLElement, label: string): HTMLButtonElement => {
  const found = container.querySelector<HTMLButtonElement>(`[role="tablist"][aria-label="扩展类型"] [role="tab"][aria-label="${label}"]`)
  expect(found, `tab ${label}`).not.toBeNull()
  return found!
}
const statusNote = (container: HTMLElement, scope: HTMLElement = container): HTMLElement => {
  const found = scope.querySelector<HTMLElement>('[role="status"]')
  expect(found, 'status note').not.toBeNull()
  return found!
}
// The sort pair is scoped by its own tool row (the observed product gives 热门/最新 no labels).
const sortPair = (container: HTMLElement): HTMLElement => {
  const found = container.querySelector<HTMLElement>('[aria-label="市场排序"]')
  expect(found, 'sort pair').not.toBeNull()
  return found!
}

describe('the extension-management page and market shell (Loop-Q R11 line A)', () => {
  it('shows the four installed tabs with dash counts, the tool row and the named not-wired data area on every tab, never empty-list wording (installed.plugins/skills/connectors/agents.empty)', async () => {
    const container = await mount(createElement(ExtensionsPage))
    expect(container.querySelector('h1')?.textContent).toBe('扩展管理')
    expect(container.textContent).toContain('管理本机已安装的插件、技能、连接器和智能体。')
    // Tool row: market entry, local refresh, installed search.
    expect(control(container, '市场')).not.toBeNull()
    expect(control(container, '刷新已安装项')).not.toBeNull()
    const search = container.querySelector<HTMLInputElement>('input[aria-label="搜索已安装项"]')!
    expect(search.placeholder).toBe('搜索已安装项')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, 'sanbao-fixture')
    await act(async () => { search.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(search.value).toBe('sanbao-fixture')
    // Four tabs, 插件 selected, every count shows "—" (never 0).
    const tablist = container.querySelector('[role="tablist"][aria-label="扩展类型"]')!
    expect(tablist.querySelectorAll('[role="tab"]')).toHaveLength(4)
    for (const label of ['插件', '技能', '连接器', '智能体']) {
      expect(tab(container, label).textContent).toContain('—')
      expect(tab(container, label).textContent).not.toContain('0')
    }
    expect(tab(container, '插件').getAttribute('aria-selected')).toBe('true')
    expect(statusNote(container).textContent).toBe('扩展服务未接通（extensions-store-unavailable）')
    // Each tab keeps the same named not-wired area; counts never become numbers.
    for (const label of ['技能', '连接器', '智能体']) {
      await click(tab(container, label))
      expect(tab(container, label).getAttribute('aria-selected')).toBe('true')
      expect(statusNote(container).textContent).toBe('扩展服务未接通（extensions-store-unavailable）')
      expect(tab(container, '插件').textContent).toContain('—')
    }
    // "No provider" is never rendered as the observed store-empty wording.
    expect(container.textContent).not.toContain('暂无已安装')
    expect(container.textContent).not.toContain('从市场安装或本地上传的扩展会显示在这里')
  })

  it('keeps 智能体 without any add entry and keeps the ADR-0306 添加 MCP inside the connector tab', async () => {
    const container = await mount(createElement(ExtensionsPage))
    // 插件/技能 carry their add triggers; 连接器 carries the ADR-0306 one.
    expect(control(container, '添加插件')).not.toBeNull()
    await click(tab(container, '技能'))
    expect(control(container, '添加技能')).not.toBeNull()
    await click(tab(container, '智能体'))
    for (const label of ['添加插件', '添加技能', '添加 MCP']) {
      expect(container.querySelector(`button[aria-label="${label}"]`)).toBeNull()
    }
    expect(statusNote(container).textContent).toBe('扩展服务未接通（extensions-store-unavailable）')
    await click(tab(container, '连接器'))
    expect(control(container, '添加 MCP')).not.toBeNull()
    await click(control(container, '添加 MCP'))
    expect(container.querySelector('[aria-label="添加自定义 MCP"]')).not.toBeNull()
    await click(control(container, '取消'))
    expect(container.querySelector('[aria-label="添加自定义 MCP"]')).toBeNull()
    expect(statusNote(container).textContent).toBe('扩展服务未接通（extensions-store-unavailable）')
  })

  it('opens the plugin add menu with the two observed entries and answers the named refusal (installed.plugins.add.open)', async () => {
    const container = await mount(createElement(ExtensionsPage))
    await click(control(container, '添加插件'))
    const menu = container.querySelector('[role="menu"][aria-label="插件添加菜单"]') as HTMLElement
    expect(menu).not.toBeNull()
    const items = menu.querySelectorAll('[role="menuitem"]')
    expect(items).toHaveLength(2)
    expect(items[0]!.textContent).toContain('通过 Qoder 创建')
    expect(items[0]!.textContent).toContain('在新任务中创建个性化 Plugin，并保存在本地使用。')
    expect(items[1]!.textContent).toContain('上传 Plugin')
    expect(items[1]!.textContent).toContain('导入 Plugin ZIP，仅安装到本机。')
    await click(items[0] as HTMLElement)
    expect(statusNote(container).textContent).toBe('创建/上传尚未接通：扩展安装治理链未建立；不会创建或安装。')
  })

  it('opens the skill add menu with the observed skill wording and the same named refusal (installed.skills.add.open)', async () => {
    const container = await mount(createElement(ExtensionsPage))
    await click(tab(container, '技能'))
    await click(control(container, '添加技能'))
    const menu = container.querySelector('[role="menu"][aria-label="技能添加菜单"]') as HTMLElement
    expect(menu).not.toBeNull()
    const items = menu.querySelectorAll('[role="menuitem"]')
    expect(items).toHaveLength(2)
    expect(items[0]!.textContent).toContain('通过 Qoder 创建')
    expect(items[0]!.textContent).toContain('在新任务中创建个性化 Skill，并保存在本地使用。')
    expect(items[1]!.textContent).toContain('上传 Skill')
    expect(items[1]!.textContent).toContain('导入 ZIP 或 SKILL.md，仅安装到本机。')
    await click(items[1] as HTMLElement)
    expect(statusNote(container).textContent).toBe('创建/上传尚未接通：扩展安装治理链未建立；不会创建或安装。')
  })

  it('shows the skill market shell with sort pair, category row, search and the named not-wired data area, then returns to installed (market.skills.default)', async () => {
    const container = await mount(createElement(ExtensionsPage))
    await click(tab(container, '技能'))
    await click(control(container, '市场'))
    const market = container.querySelector('section[aria-label="扩展市场"]') as HTMLElement
    expect(market).not.toBeNull()
    expect(market.querySelector('h1')?.textContent).toBe('发现 Skills')
    expect(market.textContent).toContain('聚焦 效率提升、内容创作、官方精选。')
    // Top bar: back entry, three kind tabs, market refresh, market search.
    expect(control(market, '已安装')).not.toBeNull()
    const tabs = market.querySelector('[role="tablist"][aria-label="扩展类型"]')!
    expect(tabs.querySelectorAll('[role="tab"]')).toHaveLength(3)
    expect(market.querySelector('[role="tab"][aria-label="技能"]')?.getAttribute('aria-selected')).toBe('true')
    expect(control(market, '刷新市场')).not.toBeNull()
    const search = market.querySelector<HTMLInputElement>('input[aria-label="搜索市场"]')!
    expect(search.placeholder).toBe('搜索名称/说明/标签')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, 'deep-research')
    await act(async () => { search.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(search.value).toBe('deep-research')
    // Sort pair (热门 default) and the 全部 category row.
    const sorts = sortPair(market).querySelectorAll('button')
    expect([...sorts].map((button) => button.textContent)).toEqual(['热门', '最新'])
    expect(sorts[0]!.getAttribute('aria-pressed')).toBe('true')
    expect(sorts[1]!.getAttribute('aria-pressed')).toBe('false')
    await click(sorts[1] as HTMLElement)
    expect(sorts[1]!.getAttribute('aria-pressed')).toBe('true')
    expect(sorts[0]!.getAttribute('aria-pressed')).toBe('false')
    expect(market.querySelector('[aria-label="市场类别"]')?.textContent).toContain('全部')
    expect(market.querySelector('[aria-label="市场类别"] button')?.getAttribute('aria-pressed')).toBe('true')
    // Data area: the named not-wired reason — no entries, no recommendation slots, no install
    // buttons, no fake generate entries; refresh stays local and the note is unchanged.
    expect(statusNote(container, market).textContent).toBe('市场服务未接通（market-provider-unavailable）')
    await click(control(market, '刷新市场'))
    // Refresh answers a named refusal (no provider polled); the data area keeps its own note.
    expect(market.textContent).toContain('刷新尚未接通')
    expect(market.querySelector('.extensions-empty')?.textContent).toBe('市场服务未接通（market-provider-unavailable）')
    expect(market.querySelectorAll('li')).toHaveLength(0)
    expect(market.textContent).not.toContain('去生成')
    // No install buttons for market items — the only 安装 text is the 已安装 back entry.
    expect([...market.querySelectorAll('button')].filter((button) => button.textContent?.includes('安装'))
      .map((button) => button.textContent)).toEqual(['已安装'])
    // Back to the installed view.
    await click(control(market, '已安装'))
    expect(container.querySelector('h1')?.textContent).toBe('扩展管理')
    expect(statusNote(container).textContent).toBe('扩展服务未接通（extensions-store-unavailable）')
  })

  it('switches the market between plugins and connectors with their observed headings (market.plugins.default / market.connectors.default)', async () => {
    const container = await mount(createElement(ExtensionsPage))
    await click(control(container, '市场'))
    expect(container.querySelector('h1')?.textContent).toBe('发现 Plugins')
    expect(container.textContent).toContain('聚焦 编码、数据分析、设计。')
    expect(container.querySelector('[role="tab"][aria-label="插件"]')?.getAttribute('aria-selected')).toBe('true')
    expect(statusNote(container).textContent).toBe('市场服务未接通（market-provider-unavailable）')
    await click(container.querySelector('[role="tab"][aria-label="连接器"]') as HTMLElement)
    expect(container.querySelector('h1')?.textContent).toBe('发现 Connectors')
    expect(container.textContent).toContain('聚焦 内容创作、知识研究。')
    expect(statusNote(container).textContent).toBe('市场服务未接通（market-provider-unavailable）')
    expect(container.textContent).not.toContain('暂无')
    expect([...container.querySelectorAll('button')].filter((button) => button.textContent?.includes('安装'))
      .map((button) => button.textContent)).toEqual(['已安装'])
  })
})

describe('the extensions store wiring (P04 wave: installed.plugins.empty)', () => {
  function stubController(read: ExtensionsRead) {
    const refresh = vi.fn(async () => read)
    const controller: ExtensionsController = {
      snapshot: () => ({ read }),
      subscribe: () => () => undefined,
      refresh,
    }
    return { controller, refresh }
  }

  const READ_EMPTY: ExtensionsRead = {
    kind: 'read',
    capturedAt: '2026-10-21T00:00:00.000Z',
    categories: {
      plugins: { state: 'read', count: 0, code: null, items: [] },
      skills: { state: 'unavailable', count: null, code: 'extensions-home-absent', items: [] },
      connectors: { state: 'unavailable', count: null, code: 'extensions-home-absent', items: [] },
      agents: { state: 'unavailable', count: null, code: 'extensions-home-absent', items: [] },
    },
  }

  /**
   * The branch this pane could never reach. The wire sent the entries, the controller read them
   * and then kept only their count, so every successful read rendered "暂无已扩展" whether it held
   * three plugins or none — a non-empty read was indistinguishable from an empty one.
   */
  it('renders the entries a successful read actually carried', async () => {
    const READ_ONE: ExtensionsRead = {
      kind: 'read',
      capturedAt: '2026-10-21T00:00:00.000Z',
      categories: {
        plugins: {
          state: 'read', count: 2, code: null,
          items: [
            { id: 'plugin:alpha', displayName: 'Alpha 插件', version: '1.2.0', origin: 'user' },
            { id: 'plugin:beta', displayName: 'Beta 插件', version: '0.4.1', origin: 'local-upload' },
          ],
        },
        skills: { state: 'unavailable', count: null, code: 'extensions-home-absent', items: [] },
        connectors: { state: 'unavailable', count: null, code: 'extensions-home-absent', items: [] },
        agents: { state: 'unavailable', count: null, code: 'extensions-home-absent', items: [] },
      },
    }
    const { controller } = stubController(READ_ONE)
    const container = await mount(createElement(ExtensionsPage, { controller }))

    const rows = container.querySelectorAll('[data-extension-id]')
    expect(rows).toHaveLength(2)
    expect(container.textContent).toContain('Alpha 插件')
    expect(container.textContent).toContain('1.2.0')
    expect(container.textContent).toContain('Beta 插件')
    // The empty sentence must not appear beside real entries.
    expect(container.textContent).not.toContain('暂无已安装扩展')
    expect(tab(container, '插件').textContent).toContain('2')
  })

  /**
   * Through the classifier, not around it. The earlier case builds an already-classified
   * `ExtensionsRead`, so it cannot see `classifyCategory` — measured: dropping `items` there left
   * that test green. This one hands the raw wire body to `classifyExtensionsRead`.
   */
  it('keeps the entries the wire sent through classification', () => {
    const wire = {
      state: 'read',
      capturedAt: '2026-10-21T00:00:00.000Z',
      entries: {
        plugins: { state: 'read', items: [
          { id: 'plugin:alpha', displayName: 'Alpha 插件', version: '1.2.0', origin: 'user' },
        ] },
        skills: { state: 'unavailable', code: 'extensions-home-absent' },
        connectors: { state: 'unavailable', code: 'extensions-home-absent' },
        agents: { state: 'unavailable', code: 'extensions-home-absent' },
      },
    }
    const read = classifyExtensionsRead(wire)
    expect(read.kind).toBe('read')
    if (read.kind !== 'read') return
    expect(read.categories.plugins.count).toBe(1)
    // The count alone is not enough: the pane lists `items`, so losing them here makes every
    // successful read render as "暂无已安装扩展".
    expect(read.categories.plugins.items).toEqual([
      { id: 'plugin:alpha', displayName: 'Alpha 插件', version: '1.2.0', origin: 'user' },
    ])
  })

  it('reads on mount and renders the observed empty copy with a real zero on the plugins tab only', async () => {
    const { controller, refresh } = stubController(READ_EMPTY)
    const container = await mount(createElement(ExtensionsPage, { controller }))
    expect(refresh).toHaveBeenCalledTimes(1)
    // The plugins tab carries the real count; the other three keep the honest dash.
    expect(tab(container, '插件').textContent).toContain('0')
    expect(tab(container, '技能').textContent).toContain('—')
    expect(tab(container, '连接器').textContent).toContain('—')
    expect(tab(container, '智能体').textContent).toContain('—')
    // The observed empty wording from QDR.P04.installed.plugins.empty (source.notes).
    expect(container.textContent).toContain('暂无已安装扩展')
    expect(container.textContent).toContain('从市场安装或本地上传的扩展会显示在这里。')
    // The other tabs never borrow the plugins empty copy — and never the plugins tab's code:
    // each tab answers with its OWN category's state.
    await click(tab(container, '技能'))
    expect(container.textContent).not.toContain('暂无已安装扩展')
    expect(statusNote(container).textContent).toBe('这一类扩展还没有本地存储（extensions-home-absent）——本版本未接通，不是读取失败')
  })

  it('never renders the observed empty copy while the store is unavailable', async () => {
    const { controller } = stubController({ kind: 'unavailable', code: 'extensions-store-unavailable' })
    const container = await mount(createElement(ExtensionsPage, { controller }))
    expect(tab(container, '插件').textContent).toContain('—')
    expect(container.textContent).not.toContain('暂无已安装扩展')
    expect(container.textContent).not.toContain('从市场安装或本地上传的扩展会显示在这里')
    expect(statusNote(container).textContent).toBe('扩展服务未接通（extensions-store-unavailable）')
    // A refused store read without its own code keeps the same generic sentence.
    const nullCode = await mount(createElement(ExtensionsPage, { controller: stubController({ kind: 'unavailable', code: null }).controller }))
    expect(statusNote(nullCode).textContent).toBe('扩展服务未接通（extensions-store-unavailable）')
  })

  it('speaks each wire code on its own tab: a broken declaration file is a file to fix, not a feature to wait for', async () => {
    // The codes are exactly the set main can produce (main/extensions.ts + the local-system
    // admission). The generic line read every one of them as "未接通" — the user waited for an
    // update that could never fix a corrupt file. An unknown code keeps the generic sentence WITH
    // the actual code echoed — never a manufactured one.
    const readWith = (pluginsCode: string | null): ExtensionsRead => ({
      kind: 'read',
      capturedAt: '2026-10-21T00:00:00.000Z',
      categories: {
        plugins: pluginsCode === null
          ? { state: 'read', count: 0, code: null, items: [] }
          : { state: 'unavailable', count: null, code: pluginsCode, items: [] },
        skills: { state: 'unavailable', count: null, code: 'extensions-home-absent', items: [] },
        connectors: { state: 'unavailable', count: null, code: 'extensions-home-absent', items: [] },
        agents: { state: 'unavailable', count: null, code: 'extensions-home-absent', items: [] },
      },
    })
    const cases: ReadonlyArray<readonly [string, string]> = [
      ['extensions-home-absent', '这一类扩展还没有本地存储（extensions-home-absent）——本版本未接通，不是读取失败'],
      ['extensions-plugins-unreadable', '插件声明文件不可读（extensions-plugins-unreadable）——请检查文件权限后重试'],
      ['extensions-plugins-unparseable', '插件声明文件解析失败（extensions-plugins-unparseable）——请修复或移除后重试'],
      ['extensions-plugins-unsupported-shape', '插件声明结构不支持（extensions-plugins-unsupported-shape）——按 insert 声明形状修正文件'],
      ['future-unknown-code', '扩展服务未接通（future-unknown-code）'],
    ]
    for (const [code, text] of cases) {
      const container = await mount(createElement(ExtensionsPage, { controller: stubController(readWith(code)).controller }))
      expect(statusNote(container).textContent, code).toBe(text)
      // The plugins tab's code never bleeds into another tab's own answer.
      await click(tab(container, '连接器'))
      expect(statusNote(container).textContent, code).toBe('这一类扩展还没有本地存储（extensions-home-absent）——本版本未接通，不是读取失败')
    }
  })
})
