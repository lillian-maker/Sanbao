import { useState, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

function extractCodeText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(extractCodeText).join('')
  if (node !== null && typeof node === 'object' && 'props' in node) {
    const props = (node as { readonly props?: { readonly children?: ReactNode } }).props
    return extractCodeText(props?.children)
  }
  return ''
}

function CodeBlockPre({ children }: { readonly children?: ReactNode }): ReactNode {
  const [copied, setCopied] = useState(false)
  const rawCode = extractCodeText(children).replace(/\n$/u, '')
  return <div className="md-code-block">
    <div className="md-code-header">
      <button type="button" className="text-button md-copy-btn" aria-label="复制代码"
        onClick={() => {
          if (typeof navigator !== 'undefined' && navigator.clipboard !== undefined) {
            void navigator.clipboard.writeText(rawCode).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            }).catch(() => {})
          }
        }}>{copied ? '已复制' : '复制代码'}</button>
    </div>
    <pre>{children}</pre>
  </div>
}

/** ADR-0299: one markdown renderer for assistant text — the durable reply and the live stream
 *  share it, so a heading or list renders identically whether it is still arriving or finished.
 *  Raw HTML is never rendered (react-markdown escapes it by default).
 *
 *  Links are buttons, not anchors: main owns the one controlled external-link path, and it also
 *  owns the scheme allowlist. Rendering a real `<a href>` would let the renderer propose a
 *  navigation main never admitted, so the click goes through `onOpenExternal` and the answer is
 *  reported back to the caller. When no handler is supplied the link stays inert text. */
export function MarkdownText({ text, onOpenExternal }: {
  readonly text: string
  readonly onOpenExternal?: (url: string) => void
}): ReactNode {
  return <ReactMarkdown
    remarkPlugins={[remarkGfm]}
    components={{
      a: ({ children, href }) => (onOpenExternal === undefined || typeof href !== 'string' || href === ''
        ? <span className="md-link">{children}</span>
        : <button type="button" className="md-link md-link-button" onClick={() => { onOpenExternal(href) }}>{children}</button>),
      table: ({ children }) => <div className="md-table-wrap"><table>{children}</table></div>,
      pre: ({ children }) => <CodeBlockPre>{children}</CodeBlockPre>,
    }}
  >{text}</ReactMarkdown>
}
