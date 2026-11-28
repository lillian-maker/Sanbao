import type { ReactNode } from 'react'

import { SessionFailureCard } from './session-failure-card.js'
import { SessionReceiptLine } from './session-receipt-line.js'
import { SessionTurnStatus } from './session-turn-status.js'
import type { ConversationNode } from './session-assembly.js'

/**
 * X-C06 (ADR-0546 §4.4): the card registry — the only place node kinds map to cards.
 * The main column (C07) renders through this table; an unregistered kind renders
 * nothing and warns once in development builds, never the raw JSON (C10's honest
 * absence, not a dump).
 */

export interface RenderNodeContext {
  /** Answer/user bodies reuse the existing renderer components until C07 migrates them. */
  readonly renderUser?: (node: Extract<ConversationNode, { kind: 'user' }>) => ReactNode
  readonly renderAnswer?: (node: Extract<ConversationNode, { kind: 'answer' }>) => ReactNode
}

export function renderNode(node: ConversationNode, ctx: RenderNodeContext = {}): ReactNode {
  switch (node.kind) {
    case 'turn-status':
      return <SessionTurnStatus node={node} />
    case 'receipt':
      return <SessionReceiptLine node={node} />
    case 'failure':
      return <SessionFailureCard node={node} />
    case 'artifact':
      // C09 moves the artifact card in; the kind is registered here so the contract
      // shape is testable before its card exists — absent stays absent (never JSON).
      return null
    case 'user':
      return ctx.renderUser === undefined ? null : ctx.renderUser(node)
    case 'answer':
      return ctx.renderAnswer === undefined ? null : ctx.renderAnswer(node)
    case 'suggestions':
    case 'history-gap':
      // C11 (suggestions) and the history pager own these kinds; registered, not yet
      // rendered — absence here never invents content.
      return null
    default: {
      // The switch is exhaustive over ConversationNode['kind']; this branch exists only
      // if a kind is added to the union without a registry entry.
      const unknownKind = (node as { readonly kind?: unknown }).kind
      if (process.env.NODE_ENV !== 'production') {
        console.warn(`[session-card-registry] unregistered node kind: ${String(unknownKind ?? 'unknown')} — nothing rendered`)
      }
      return null
    }
  }
}
