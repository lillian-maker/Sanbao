/** @vitest-environment jsdom */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DesktopPage } from '../../src/product/app/desktop/page.js'
import { classifyDesktopState, type DesktopBootstrapRead, type DesktopRead } from '../../src/product/app/desktop/client.js'
import type { DevicePreferencesController } from '../../src/product/app/desktop/device-preferences.js'
import { EXPERT_REGISTRY } from '../../src/product/app/desktop/expert-registry.generated.js'
import { desktopSessionPayload } from '../support/desktop-session-fixture.js'

/** B3 (ADR-0438): the expert team and network views.
 *
 *  The registry is `design_only`. These specs pin that the views read the registry's real grouping
 *  and never dress an organisational fact up as a runtime collaboration or a created expert. */

const cleanups: Array<() => void> = []
const unavailableBootstrap = async (): Promise<DesktopBootstrapRead> => ({ kind: 'unavailable', code: null })
const unavailablePreferences = { kind: 'unavailable' as const, code: null }
const inertPreferencesController: DevicePreferencesController = {
  snapshot: () => ({ read: unavailablePreferences, saving: false, lastSave: 'idle' }),
  subscribe: () => () => undefined,
  refresh: async () => unavailablePreferences,
  save: async () => ({ outcome: 'refused', read: unavailablePreferences }),
}
const ack = () => Response.json({ state: 'accepted', sessionId: 'session:one', requestId: 'request:one', mode: 'queue' })

async function mount() {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const read = async (): Promise<DesktopRead> => classifyDesktopState({ ...desktopSessionPayload(), matter: null })
  await act(async () => {
    root.render(createElement(DesktopPage, { readState: read, readBootstrap: unavailableBootstrap, preferencesController: inertPreferencesController }))
  })
  cleanups.push(() => { act(() => root.unmount()); container.remove() })
  return container
}
const button = (container: HTMLElement, label: string) => {
  const found = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  expect(found, `button ${label}`).not.toBeNull()
  return found!
}
const click = async (node: HTMLElement) => { await act(async () => { node.click() }) }
const section = (container: HTMLElement, label: string) => container.querySelector<HTMLElement>(`section[aria-label="${label}"]`)

beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.stubGlobal('fetch', vi.fn(async () => ack())) })
afterEach(() => { cleanups.splice(0).reverse().forEach(dispose => dispose()); vi.unstubAllGlobals() })

describe('expert teams (frame 30)', () => {
  it('groups members exactly as the registry declares them', async () => {
    const container = await mount()
    await click(button(container, '专家'))
    await click(button(container, '专家团队'))
    const page = section(container, '专家团队')!
    expect(page.textContent).toContain(`${String(EXPERT_REGISTRY.counts.total)} 位`)
    for (const group of ['经营与组织', '产品与创新', '供应与履约', '渠道经营', '品牌与增长', '服务与体验', '财务与合规', '数据与AI运行']) {
      expect(page.textContent, group).toContain(group)
    }
  })

  it('names itself a design catalogue, not a staffing or permission fact', async () => {
    const container = await mount()
    await click(button(container, '专家'))
    await click(button(container, '专家团队'))
    const text = section(container, '专家团队')?.textContent ?? ''
    expect(text).toContain('设计目录')
    expect(text).toContain('不代表权限')
  })

  it('expands a group to its real member count', async () => {
    const container = await mount()
    await click(button(container, '专家'))
    await click(button(container, '专家团队'))
    await click(button(container, '展开 经营与组织'))
    const members = section(container, '专家团队')?.querySelector('[aria-label="经营与组织 成员"]')
    const expected = EXPERT_REGISTRY.experts.filter(expert => expert.group === '经营与组织').length
    expect(members?.querySelectorAll('li')).toHaveLength(expected)
  })
})

describe('expert network (frame 29)', () => {
  it('lists the real manager seats and every business group', async () => {
    const container = await mount()
    await click(button(container, '专家'))
    await click(button(container, '专家协作网络'))
    const page = section(container, '专家协作网络')!
    const managers = EXPERT_REGISTRY.experts.filter(expert => expert.roleKind === 'MGT')
    expect(page.querySelectorAll('[aria-label="管理身份列表"] li')).toHaveLength(managers.length)
    expect(page.querySelectorAll('[aria-label="经营域列表"] li')).toHaveLength(8)
  })

  it('says the edges are registry grouping, not runtime collaboration', async () => {
    const container = await mount()
    await click(button(container, '专家'))
    await click(button(container, '专家协作网络'))
    const text = section(container, '专家协作网络')?.textContent ?? ''
    expect(text).toContain('这不是运行时协作记录')
  })
})

describe('new expert wizard (frames 32-38)', () => {
  it('walks seven steps and refuses to claim it created anything', async () => {
    const container = await mount()
    await click(button(container, '专家'))
    await click(button(container, '新建专家'))
    await click(button(container, '前往新建专家向导'))
    const page = section(container, '新建专家')!
    expect(page.textContent).toContain('第 1 / 7 步')

    for (let step = 1; step < 7; step += 1) await click(button(container, '下一步'))
    expect(section(container, '新建专家')?.textContent).toContain('第 7 / 7 步')

    const submit = button(container, '创建专家')
    expect(submit.hasAttribute('disabled')).toBe(true)
    // 文案收口后：页头 role=status 是唯一说明，同时写清「能做什么」与「为什么不能保存」。
    const note = section(container, '新建专家')?.querySelector('[role="status"]')?.textContent ?? ''
    expect(note).toContain('走完七步')
    expect(note).toContain('保存能力尚未开放')
    // 同一事实不再重复：底部那条旧说明已删除。
    expect(section(container, '新建专家')?.textContent).not.toContain('落盘路径不存在')
  })

  it('keeps the registry untouched — the counts the catalogue shows never move', async () => {
    const before = EXPERT_REGISTRY.counts.total
    const container = await mount()
    await click(button(container, '专家'))
    await click(button(container, '新建专家'))
    await click(button(container, '前往新建专家向导'))
    for (let step = 1; step < 7; step += 1) await click(button(container, '下一步'))
    await click(button(container, '返回专家目录'))
    expect(button(container, '专家')).not.toBeNull()
    expect(EXPERT_REGISTRY.counts.total).toBe(before)
  })
})
