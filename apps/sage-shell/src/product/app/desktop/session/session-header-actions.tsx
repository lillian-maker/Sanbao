import type { ReactNode } from 'react'

import { isMgtAdvisoryRef } from '../../../experts/mgt-advisory.js'
import { DESKTOP_COPY } from '../ui/copy-catalog.js'

/**
 * ADR-0441 / B6 (frames 21 / 59): the session header's state chip and orchestration entry.
 *
 * They live in their own file because `session-view.tsx` sits immediately under the §D69 <800-line
 * ceiling (ADR-0429, measured by `split('\n').length`). The inline version pushed it to 801 and the
 * AST census said so; the answer is one small component, not a raised ceiling.
 *
 * Frame 21 puts 编排 at the right of the 任务详情 top bar. With no navigation the button is not
 * rendered at all rather than rendered dead.
 */
export function SessionHeaderState({ state, label, agentPreset, onOpenOrchestration }: {
  readonly state: string
  readonly label: string
  readonly agentPreset?: string | null
  readonly onOpenOrchestration?: () => void
}): ReactNode {
  return <>
    <span className="session-state" data-session-state={state} role="status">{label}</span>
    {isMgtAdvisoryRef(agentPreset)
      ? <span className="session-state" data-mgt-advisory="true">{DESKTOP_COPY.experts.mgtAdvisoryBadge}</span>
      : null}
    {onOpenOrchestration === undefined
      ? null
      : <button type="button" className="text-button" aria-label="协作流程" title="查看协作流程（⌘⇧G）"
        onClick={onOpenOrchestration}>协作流程</button>}
  </>
}
