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
    expect(fetch).not.toHaveBeenCalled()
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
})
