import type { ReactNode } from 'react'

import type { ConversationNode, FailureAction } from './session-assembly.js'

/**
 * X-C06: the failure card (D6/§6.4) — one named failure per turn with the actions the
 * wire allows (C3: unknown → verify only; C4: retry only from reply.actions). The copy
 * comes assembled from session-copy's fallback shape; the raw message stays in the
 * turn row's data-* (X-C04), never duplicated here.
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
  return <div className="session-failure-card" role="alert" data-turn={node.turn === null ? undefined : String(node.turn)}>
    <p className="session-failure-title">{node.copy.title}</p>
    <p className="session-failure-body">{node.copy.body}</p>
    {node.actions.length > 0
      ? <div className="session-failure-actions">
        {node.actions.map((action) => <button type="button" key={action} className="text-button"
          data-failure-action={action}
          onClick={onAction === undefined ? undefined : () => onAction(action, node)}>{ACTION_LABEL[action]}</button>)}
      </div>
      : null}
  </div>
}
