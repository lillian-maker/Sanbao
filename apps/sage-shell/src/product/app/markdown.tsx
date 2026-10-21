import type { ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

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
    }}
  >{text}</ReactMarkdown>
}
