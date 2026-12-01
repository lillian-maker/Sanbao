import type { ReactNode } from 'react'

import { Icon } from '../ui/icons.js'
import type { ConversationNode, StepItem } from './session-assembly.js'
import { ReasoningDisclosure } from './session-message-items.js'

/**
 * X-C06 + CUX-04: the turn-status card — one process home per turn (D4 / ADR-0585 §6 #3).
 * Linear state icons (with executing-only breathing dot), optional step-0 reasoning fold,
 * and per-step `[data-tech-detail="true"]` for raw tool names & diffs.
 */

function StatusGlyph({ status }: { readonly status: Extract<ConversationNode, { kind: 'turn-status' }>['status'] }): ReactNode {
  if (status.type === 'running') {
    return <span className="sage-status-dot" aria-hidden="true" />
  }
  if (status.type === 'complete') {
    return <Icon name="check" size={14} />
  }
  if (status.type === 'requires-action') {
    return <Icon name="clock" size={14} />
  }
  return <Icon name={status.reason === 'stopped' ? 'stop' : 'close'} size={14} />
}

function StepRow({ step }: { readonly step: StepItem }): ReactNode {
  return <li className="session-step-row" data-step-state={step.state} data-step-ref={step.detailRef}>
    <Icon name={step.state === 'running' ? 'progress' : step.state === 'done' ? 'check' : 'close'} size={14} />
    <span className="session-step-verb">{step.verb}</span>
    {step.target !== null ? <span className="session-step-target">{step.target}</span> : null}
    <span className="session-step-state">{step.state === 'running' ? '进行中' : step.state === 'done' ? '完成' : '没成功'}</span>
    {step.techDetail !== undefined && step.techDetail !== ''
      ? <details className="sage-tech-detail" data-tech-detail="true">
        <summary>查看技术详情</summary>
        <span>{step.techDetail}</span>
      </details>
      : null}
  </li>
}

export function SessionTurnStatus({ node }: { readonly node: Extract<ConversationNode, { kind: 'turn-status' }> }): ReactNode {
  const state = node.status.type
  const reasoning = node.reasoning ?? []
  const hasDisclosure = node.steps.length > 0 || reasoning.length > 0
  return <div className="session-turn-status sage-chat-turn-status sage-chat-card-l0"
    data-node-kind="turn-status"
    data-status={state}
    data-executing={state === 'running' ? 'true' : 'false'}
    data-turn={node.turn === null ? undefined : String(node.turn)}>
    <p className="session-turn-headline"><StatusGlyph status={node.status} /><span>{node.headline}</span></p>
    {hasDisclosure
      ? <details className="session-turn-steps">
        <summary>{`查看步骤（${String(node.steps.length)}）`}</summary>
        <ul className="session-step-list">
          {reasoning.map((block) => <li className="session-step-reasoning" key={`reasoning-${String(block.index)}`}>
            <ReasoningDisclosure block={block} running={state === 'running'} />
          </li>)}
          {node.steps.map((step) => <StepRow step={step} key={step.callId} />)}
        </ul>
      </details>
      : null}
  </div>
}
