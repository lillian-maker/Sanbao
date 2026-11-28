import type { ReactNode } from 'react'

import type { ConversationNode, StepItem } from './session-assembly.js'

/**
 * X-C06: the turn-status card — one process home per turn (D4). Collapsed it speaks the
 * headline (running verb / completed stats); the step list is the same node set the rail's
 * 进度 shows, never a second copy of the facts elsewhere.
 */

function StepRow({ step }: { readonly step: StepItem }): ReactNode {
  return <li className="session-step-row" data-step-state={step.state} data-step-ref={step.detailRef}>
    <span className="session-step-verb">{step.verb}</span>
    {step.target !== null ? <span className="session-step-target">{step.target}</span> : null}
    <span className="session-step-state">{step.state === 'running' ? '进行中' : step.state === 'done' ? '完成' : '没成功'}</span>
  </li>
}

export function SessionTurnStatus({ node }: { readonly node: Extract<ConversationNode, { kind: 'turn-status' }> }): ReactNode {
  const state = node.status.type
  return <div className="session-turn-status" data-status={state} data-turn={node.turn === null ? undefined : String(node.turn)}>
    <p className="session-turn-headline">{node.headline}</p>
    {node.steps.length > 0
      ? <details className="session-turn-steps">
        <summary>{`查看步骤（${String(node.steps.length)}）`}</summary>
        <ul className="session-step-list">{node.steps.map((step) => <StepRow step={step} key={step.callId} />)}</ul>
      </details>
      : null}
  </div>
}
