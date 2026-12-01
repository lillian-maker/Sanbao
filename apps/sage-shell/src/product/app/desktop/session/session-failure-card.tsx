import type { ReactNode } from 'react'

import { Icon } from '../ui/icons.js'
import type { ConversationNode, FailureAction } from './session-assembly.js'

/**
 * X-C06 + CUX-04: Level 2 failure card (D6/§6.4) — one named failure per turn with
 * wire-gated actions (C3/C4) and folded `[data-tech-detail="true"]` troubleshooting text.
 */

const ACTION_LABEL: Readonly<Record<FailureAction, string>> = {
  retry: '重试',
  verify: '核对一下',
  'open-settings': '去设置',
}

export function SessionFailureCard({ node, onAction }: {
  readonly node: Extract<ConversationNode, { kind: 'failure' }>
  readonly onAction?: (action: FailureAction, node: Extract<ConversationNode, { kind: 'failure' }>) => void
}): ReactNode {
  return <div className="session-failure-card sage-chat-card-l2 sage-failure-card"
    data-node-kind="failure"
    data-tone="danger"
    role="alert"
    data-turn={node.turn === null ? undefined : String(node.turn)}>
    <div className="sage-chat-card-head">
      <p className="session-failure-title"><Icon name="close" size={16} /><span>{node.copy.title}</span></p>
    </div>
    <p className="session-failure-body">{node.copy.body}</p>
    {node.actions.length > 0
      ? <div className="session-failure-actions">
        {node.actions.map((action) => <button type="button" key={action} className="text-button"
          data-failure-action={action}
          onClick={onAction === undefined ? undefined : () => onAction(action, node)}>{ACTION_LABEL[action]}</button>)}
      </div>
      : null}
    {node.techDetail !== undefined && node.techDetail !== null && node.techDetail !== ''
      ? <details className="sage-tech-detail" data-tech-detail="true">
        <summary>查看技术详情</summary>
        <span>{node.techDetail}</span>
      </details>
      : null}
  </div>
}
