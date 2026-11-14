/** @vitest-environment jsdom */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ExpertsPage } from '../../src/product/app/desktop/experts.js'

const originalActEnvironment = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT
const cleanups: Array<() => void> = []

beforeEach(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true })
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup()
  vi.restoreAllMocks()
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = originalActEnvironment
})

function mount(props: Parameters<typeof ExpertsPage>[0] = {}) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => { root.render(createElement(ExpertsPage, props)) })
  cleanups.push(() => { act(() => { root.unmount() }); container.remove() })
  return container
}

async function mountFlushed(props: Parameters<typeof ExpertsPage>[0] = {}) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => { root.render(createElement(ExpertsPage, props)) })
  cleanups.push(() => { act(() => { root.unmount() }); container.remove() })
  return container
}

function button(container: HTMLElement, label: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll('button')).find(item =>
    (item.getAttribute('aria-label') ?? item.textContent?.trim()) === label)
  expect(found, `button: ${label}`).toBeDefined()
  return found!
}

function click(element: HTMLElement): void {
  act(() => { element.click() })
}

function typeInto(input: HTMLInputElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  act(() => { input.dispatchEvent(new Event('input', { bubbles: true })) })
}

describe('EP-1 expert design catalogue (Sage 2.0 4-column UI Kit)', () => {
  it('renders 3 management identities and 50 job designs with 88x88 same-origin avatars and role-first layout', () => {
    const container = mount()
    expect(container.querySelector('[aria-label="专家"]')).not.toBeNull()
    expect(container.querySelectorAll('.expert-card')).toHaveLength(53)
    expect(container.querySelectorAll('.expert-card[data-role-kind="MGT"]')).toHaveLength(3)
    expect(container.querySelectorAll('.expert-card[data-role-kind="AGT"]')).toHaveLength(50)
    expect(container.textContent).toContain('内置专家 53')
    expect(container.textContent).toContain('设计目录')
    expect(container.textContent).toContain('天時')
    expect(container.textContent).toContain('管理身份 · 首席执行官 CEO')
    expect(container.textContent).toContain('衡远')
    expect(container.textContent).toContain('岗位专家 · 经营目标与资源统筹')
    for (const img of container.querySelectorAll<HTMLImageElement>('.expert-avatar')) {
      expect(img.getAttribute('src')).toMatch(/^\/assets\/experts\/avatars\/(mgt|agt)-\d{3}\/light\/list-64\.webp$/)
      expect(img.getAttribute('alt')).toBe('')
    }
  })

  it('filters management and job designs without creating a runtime or a team', () => {
    const container = mount()
    click(button(container, '管理身份 3'))
    expect(container.querySelectorAll('.expert-card')).toHaveLength(3)
    expect(container.querySelectorAll('.expert-card[data-role-kind="AGT"]')).toHaveLength(0)
    expect(button(container, '管理身份 3').getAttribute('aria-pressed')).toBe('true')
    click(button(container, '岗位专家 50'))
    expect(container.querySelectorAll('.expert-card')).toHaveLength(50)
    expect(container.querySelectorAll('.expert-card[data-role-kind="MGT"]')).toHaveLength(0)
    click(button(container, '全部 53'))
    expect(container.querySelectorAll('.expert-card')).toHaveLength(53)
  })

  it('combines case-insensitive search with the active filter and supports empty-state recovery', () => {
    const container = mount()
    const search = container.querySelector<HTMLInputElement>('input[aria-label="搜索专家"]')!
    expect(search.getAttribute('placeholder')).toBe('搜索名称、岗位或使命')
    typeInto(search, '衡远')
    expect(container.querySelectorAll('.expert-card')).toHaveLength(1)
    expect(container.querySelector('.expert-card')?.textContent).toContain('衡远')
    typeInto(search, ' agt-001 ')
    expect(container.querySelectorAll('.expert-card')).toHaveLength(1)
    click(button(container, '管理身份 3'))
    expect(container.querySelectorAll('.expert-card')).toHaveLength(0)
    expect(container.textContent).toContain('没有匹配的专家')
    click(button(container, '清空搜索'))
    expect(search.value).toBe('')
    expect(container.querySelectorAll('.expert-card')).toHaveLength(53)
  })

  it('opens the anchored 新建专家 popover and opens the employee profile view on avatar click', () => {
    const container = mount()
    const create = button(container, '新建专家')
    expect(create.getAttribute('aria-expanded')).toBe('false')
    click(create)
    expect(create.getAttribute('aria-expanded')).toBe('true')
    const notice = container.querySelector('#expert-create-notice')
    expect(notice?.textContent).toContain('暂未开放')
    expect(notice?.textContent).toContain('可先与内置专家对话。')
    click(create)
    expect(container.querySelector('#expert-create-notice')).toBeNull()

    // Click avatar to open profile view
    click(button(container, '查看天時资料'))
    expect(container.querySelector('.sg-profile-hero')).not.toBeNull()
    expect(container.textContent).toContain('员工资料')
    expect(container.textContent).toContain('负责事项')
    expect(container.textContent).toContain('工作方式')
    expect(container.textContent).toContain('交办示例')
    expect(container.textContent).toContain('岗位 Preset 与专属垂类技能包（mgt-001）')
    click(button(container, '返回专家目录'))
    expect(container.querySelectorAll('.expert-card')).toHaveLength(53)
  })

  it('opens the profile from the card body, while 对话 stays a separate action (桌面审计 2026-11-11)', () => {
    const onStartChat = vi.fn()
    const container = mount({ onStartChat })
    const card = container.querySelector<HTMLElement>('.expert-card[data-expert-id]')
    expect(card).not.toBeNull()
    // 卡片正文（使命文本）点击进入资料页——用户预期整张卡可点。
    click(card!.querySelector('.expert-mission') as HTMLElement)
    expect(container.querySelector('.sg-profile-hero')).not.toBeNull()
    expect(container.textContent).toContain('员工资料')
    click(button(container, '返回专家目录'))
    // 「对话」按钮不被卡片点击吞掉：走 onStartChat 且停留在目录。
    const chatBtn = container.querySelector<HTMLElement>('.expert-card .expert-actions button') as HTMLElement
    click(chatBtn)
    expect(onStartChat).toHaveBeenCalledTimes(1)
    expect(container.querySelector('.sg-profile-hero')).toBeNull()
    expect(container.querySelectorAll('.expert-card')).toHaveLength(53)
  })

  it('keeps conversation controls disabled when onStartChat is omitted, and invokes onStartChat when wired (Option B)', () => {
    const fetch = vi.spyOn(globalThis, 'fetch')
    const storage = vi.spyOn(Storage.prototype, 'setItem')
    const container = mount()
    expect(container.querySelector('.expert-create-card')).not.toBeNull()
    const conversations = Array.from(container.querySelectorAll<HTMLButtonElement>('.expert-card .expert-actions button'))
    expect(conversations).toHaveLength(53)
    expect(conversations.every(item => item.disabled)).toBe(true)
    const reason = container.querySelector('#expert-catalogue-note')
    expect(reason?.textContent).toContain('暂不支持新建或对话')
    for (const control of conversations) {
      expect(control.getAttribute('aria-describedby')).toBe('expert-catalogue-note')
      click(control)
    }
    // 目录挂载会读一次 /.sage/experts（自建专家合并）；交互控件本身不得发起任何请求。
    expect(fetch.mock.calls.every(call => call[0] === '/.sage/experts')).toBe(true)
    expect(storage).not.toHaveBeenCalled()

    // Option B: wired onStartChat callback
    const onStartChat = vi.fn()
    const wiredContainer = mount({ onStartChat })
    const wiredChatBtn = button(wiredContainer, '与 天時 对话')
    expect(wiredChatBtn.disabled).toBe(false)
    click(wiredChatBtn)
    expect(onStartChat).toHaveBeenCalledTimes(1)
    expect(onStartChat.mock.calls[0]?.[0]?.alias).toBe('天時')
    expect(onStartChat.mock.calls[0]?.[1]).toContain('首席执行官 CEO（天時）')
    expect(onStartChat.mock.calls[0]?.[2]).toBeUndefined()

    const agtChatBtn = button(wiredContainer, '与 衡远 对话')
    click(agtChatBtn)
    expect(onStartChat).toHaveBeenCalledTimes(2)
    expect(onStartChat.mock.calls[1]?.[0]?.id).toBe('AGT-001')
    expect(onStartChat.mock.calls[1]?.[1]).toContain('[agt-001]')
    expect(onStartChat.mock.calls[1]?.[2]).toBe('agt-001')
  })

  it('merges persisted custom experts into the catalogue with a 自建 marker and initials avatar', async () => {
    const customExpert = {
      expertId: 'USR-12345678', name: '小满', role: '私域运营', duty: '负责社群与复购',
      style: '直接', skills: ['需求分析'], tools: ['工作区文件', '外部连接'], knowledge: '产品文档、经营周报', group: null,
      createdAt: '2026-11-11T00:00:00.000Z', updatedAt: '2026-11-11T00:00:00.000Z',
    }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (String(input) === '/.sage/experts') {
        return Response.json({ state: 'read', capturedAt: '2026-11-11T00:00:00.000Z', experts: [customExpert] })
      }
      return Response.json({ state: 'accepted' })
    })
    const container = await mountFlushed()
    expect(container.querySelectorAll('.expert-card')).toHaveLength(54)
    expect(container.textContent).toContain('内置专家 53 · 自建 1')
    expect(container.textContent).toContain('岗位专家 51')

    const card = container.querySelector<HTMLElement>('.expert-card[data-expert-id="USR-12345678"]')
    expect(card).not.toBeNull()
    expect(card?.textContent).toContain('自建专家')
    expect(card?.textContent).toContain('小满')
    expect(card?.textContent).toContain('私域运营')
    // 自建专家没有形象资产：首字兜底，不借用内置头像。
    expect(card?.querySelector('.expert-avatar-initial')?.textContent).toBe('小')
    expect(card?.querySelector('img.expert-avatar')).toBeNull()

    // 搜索与筛选把自建专家当作普通目录条目。
    const search = container.querySelector<HTMLInputElement>('input[aria-label="搜索专家"]')!
    typeInto(search, '小满')
    expect(container.querySelectorAll('.expert-card')).toHaveLength(1)
    typeInto(search, '')
    click(button(container, '岗位专家 51'))
    expect(container.querySelectorAll('.expert-card[data-role-kind="AGT"]')).toHaveLength(51)

    // 资料页同样识别自建身份。
    click(button(container, '查看小满资料'))
    expect(container.querySelector('.sg-profile-hero .expert-avatar-initial')).not.toBeNull()
    expect(container.textContent).toContain('自建专家')
    // 向导收集的 skills/tools/knowledge 是已持久化的用户声明，资料页必须读得回来，
    // 且如实标注它们不代表运行时授权。
    expect(container.textContent).toContain('自建技能')
    expect(container.textContent).toContain('需求分析')
    expect(container.textContent).toContain('工具与连接')
    expect(container.textContent).toContain('外部连接')
    expect(container.textContent).toContain('知识范围')
    expect(container.textContent).toContain('产品文档、经营周报')
    expect(container.textContent).toContain('不代表已授予的运行时能力')
  })
})
