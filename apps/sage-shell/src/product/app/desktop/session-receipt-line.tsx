import type { ReactNode } from 'react'

import type { ConversationNode } from './session-assembly.js'

/**
 * X-C06: the receipt line — the settled wait (approval/clarification) stays in the
 * transcript as one line (D6). The requestId rides data-*, never the visible text
 * (D6 constraint: 回执不得外露 requestId).
 */
export function SessionReceiptLine({ node }: { readonly node: Extract<ConversationNode, { kind: 'receipt' }> }): ReactNode {
  const requestId = node.key.startsWith('r:') ? node.key.slice(2) : ''
  return <p className="session-receipt-line" data-subject={node.subject} {...(requestId === '' ? {} : { 'data-request-id': requestId })}>
    <span className="session-receipt-text">{node.text}</span>
  </p>
}
