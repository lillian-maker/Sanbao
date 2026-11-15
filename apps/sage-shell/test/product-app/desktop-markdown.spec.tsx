/** @vitest-environment jsdom */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MarkdownText } from '../../src/product/app/markdown.js'

/**
 * T7 (markdown highlighting): the registered-language rehype step annotates fenced code with
 * `hljs` token spans while the existing overrides stay in force — links stay controlled
 * buttons, the `pre` wrapper keeps its raw-text copy button, and GFM keeps its table wrapper.
 */

const mounted: Array<() => void> = []
afterEach(() => { mounted.splice(0).forEach(dispose => dispose()); vi.unstubAllGlobals() })

function renderMarkdown(text: string, onOpenExternal?: (url: string) => void) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => { root.render(createElement(MarkdownText, { text, ...(onOpenExternal === undefined ? {} : { onOpenExternal }) })) })
  mounted.push(() => { act(() => root.unmount()); container.remove() })
  return container
}

describe('MarkdownText code highlighting (T7)', () => {
  it('annotates a fenced block with language- class and hljs token spans', () => {
    const node = renderMarkdown('```ts\nconst x: number = 1\n```')
    const code = node.querySelector('pre code')
    expect(code?.getAttribute('class')).toContain('language-ts')
    expect(code?.getAttribute('class')).toContain('hljs')
    expect(node.querySelector('.hljs-keyword')).not.toBeNull()
    // The custom pre wrapper still owns the copy control.
    expect(node.querySelector('.md-code-block')).not.toBeNull()
    expect(node.querySelector('button[aria-label="复制代码"]')).not.toBeNull()
  })

  it('leaves an unlabeled fence unhighlighted — no invented language claim', () => {
    const node = renderMarkdown('```\nplain text\n```')
    const code = node.querySelector('pre code')
    expect(code?.getAttribute('class') ?? '').not.toContain('hljs')
    expect(node.querySelector('.hljs-keyword')).toBeNull()
  })

  it('keeps external links as controlled buttons and tables wrapped', async () => {
    const opened: string[] = []
    const node = renderMarkdown('[文档](https://example.com/a)\n\n| A | B |\n| - | - |\n| 1 | 2 |', (url) => { opened.push(url) })
    const link = node.querySelector<HTMLButtonElement>('button.md-link-button')
    expect(link).not.toBeNull()
    expect(node.querySelector('a[href]')).toBeNull()
    await act(async () => { link!.click() })
    expect(opened).toEqual(['https://example.com/a'])
    expect(node.querySelector('.md-table-wrap table')).not.toBeNull()
  })

  it('extracts the raw code text for copy, not the highlighted markup', async () => {
    const writes: string[] = []
    vi.stubGlobal('navigator', { clipboard: { writeText: async (text: string) => { writes.push(text) } } })
    const node = renderMarkdown('```ts\nconst x = 1\n```')
    const button = node.querySelector<HTMLButtonElement>('button[aria-label="复制代码"]')
    await act(async () => { button!.click() })
    expect(writes).toEqual(['const x = 1'])
  })
})
