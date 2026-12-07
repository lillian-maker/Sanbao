/** @vitest-environment jsdom */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { MarkdownText } from '../../src/product/app/markdown.js'
import { ToolResultFieldView } from '../../src/product/app/desktop/session/session-control-sections.js'
import { describeControlRefusal } from '../../src/product/app/desktop/session/session-controls.js'
import { SAGE_DESKTOP_CRAFT_CSS } from '../../src/product/app/desktop/ui/styles-craft.js'

const SHELL_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const cleanups: Array<() => void> = []

afterEach(() => {
  cleanups.splice(0).reverse().forEach((dispose) => dispose())
  vi.unstubAllGlobals()
})

function mountNode(node: ReturnType<typeof createElement>): HTMLElement {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => { root.render(node) })
  cleanups.push(() => { act(() => root.unmount()); container.remove() })
  return container
}

describe('ADR-0637 Wave 2.5 spring motion, touch tolerance, progressive rendering & refusal alignment', () => {
  it('ships D5 native CSS linear() springs, @starting-style transitions, hit-slop, coarse pointer & scroll-snap', () => {
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('linear(0, 0.012')
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('allow-discrete')
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('@starting-style {')
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('touch-action: manipulation;')
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('inset: -6px;')
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('@media (pointer: coarse)')
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('scroll-snap-type: x proximity;')
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('scroll-snap-align: start;')
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('content-visibility: auto; contain-intrinsic-size: auto 76px;')
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('@media (max-width: 900px) { .sage-desktop .context-files-menu, .sage-desktop .context-submenu')
  })

  it('splits long markdown with external links into blocks while preserving global [1]..[N] citation numbering', () => {
    const filler = '跨境电商履约成本核算需要同时对齐头程海运、目的国清关关税、尾程配送费与仓储阶梯计费标准。'.repeat(5)
    const longMd = [
      `第一段参考 [亚马逊费率说明](https://example.com/fee) 与常规规则：${filler}`,
      `第二段无链接正文说明：${filler}`,
      '第三段继续引用 [关税手册](https://example.com/tariff) 并复引 [费率原文](https://example.com/fee)。',
    ].join('\n\n')
    expect(longMd.length).toBeGreaterThan(400)

    const opened: string[] = []
    const container = mountNode(createElement(MarkdownText, {
      text: longMd,
      onOpenExternal: (url: string) => { opened.push(url) },
    }))
    const chips = [...container.querySelectorAll<HTMLButtonElement>('.md-cite-chip')]
    expect(chips.map((c) => c.textContent?.trim())).toEqual([
      '[1] 亚马逊费率说明',
      '[2] 关税手册',
      '[1] 费率原文',
    ])
    act(() => { chips[1]!.click() })
    expect(opened).toEqual(['https://example.com/tariff'])
  })

  it('progressively truncates >50 row tool tables, expands on demand, and preserves full CSV export', async () => {
    const rows = Array.from({ length: 65 }, (_, index) => [`SKU-${String(index + 1)}`, String(index * 10)])
    const written: string[] = []
    vi.stubGlobal('navigator', { clipboard: { writeText: async (text: string) => { written.push(text) } } })

    const container = mountNode(createElement(ToolResultFieldView, {
      field: { kind: 'table', columns: ['SKU', '销量'], rows },
    }))
    expect(container.querySelectorAll('tbody tr')).toHaveLength(50)

    const toggle = [...container.querySelectorAll<HTMLButtonElement>('button')]
      .find((btn) => btn.textContent?.includes('展开全部 65 行'))
    expect(toggle).toBeDefined()
    expect(toggle?.getAttribute('aria-expanded')).toBe('false')

    const copyBtn = container.querySelector<HTMLButtonElement>('button[aria-label="复制表格CSV"]')!
    await act(async () => { copyBtn.click() })
    expect(written).toHaveLength(1)
    expect(written[0]!.split('\n')).toHaveLength(66)

    act(() => { toggle!.click() })
    expect(container.querySelectorAll('tbody tr')).toHaveLength(65)
    expect(toggle?.getAttribute('aria-expanded')).toBe('true')
    expect(toggle?.textContent).toContain('收起至前 50 行')
  })

  it('unifies approval-inflight refusal spelling and surfaces friendly copy for all inflight codes', () => {
    const approvalsSource = readFileSync(join(SHELL_ROOT, 'src', 'main', 'session', 'approvals.ts'), 'utf8')
    expect(approvalsSource).not.toContain('approval-in-flight')
    expect(approvalsSource.match(/'approval-inflight'/gu)?.length).toBe(2)
    expect(describeControlRefusal('approval-inflight')).toBe('上一笔操作仍在处理中，请稍候再试。')
    expect(describeControlRefusal('clarification-inflight')).toBe('上一笔操作仍在处理中，请稍候再试。')
    expect(describeControlRefusal('edit-inflight')).toBe('上一笔操作仍在处理中，请稍候再试。')
  })
})
