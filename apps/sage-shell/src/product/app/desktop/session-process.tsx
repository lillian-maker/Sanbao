import type { ReactNode } from 'react'

import { Icon, type DesktopIconName } from './icons.js'
import type { DesktopToolResult, DesktopToolResults } from './session.js'
import { ToolResultFieldView } from './session-control-sections.js'

/** A1 (Figma 会话域对照 / DSH conversation.md Group Definition): the process assembly —
 *  the tool-results projection folded into class groups so the transcript tail reads as
 *  "命令 ×18 / 检索 ×6 / 提问 ×1" instead of one flat dump, and the same node set renders
 *  expanded inside the rail's 进度 trajectory. Only facts the projection carries are used:
 *  `tool` names a real logged tool, `title`/`fields`/`state` are the typed kernel's own
 *  output. An unrecognized tool name lands in 其他 with its raw name — never re-classified
 *  by guesswork. */

export type ProcessToolClass = 'shell' | 'search' | 'question' | 'file' | 'other'

interface ProcessToolMeta {
  readonly cls: ProcessToolClass
  readonly label: string
  readonly icon: DesktopIconName
}

const PROCESS_TOOL_META: Readonly<Record<ProcessToolClass, ProcessToolMeta>> = {
  shell: { cls: 'shell', label: '命令', icon: 'code' },
  search: { cls: 'search', label: '检索', icon: 'search' },
  question: { cls: 'question', label: '提问', icon: 'chat' },
  file: { cls: 'file', label: '文件', icon: 'file' },
  other: { cls: 'other', label: '其他', icon: 'bolt' },
}

/** Known tool names → class. The write family never reaches this projection (its fact home is
 *  the turn process), so only the non-write names are mapped; anything else stays 其他. */
const TOOL_NAME_CLASS: Readonly<Record<string, ProcessToolClass>> = {
  bash: 'shell', shell: 'shell', exec: 'shell', run_command: 'shell', terminal: 'shell',
  web_search: 'search', WebSearch: 'search', search: 'search',
  web_fetch: 'search', WebFetch: 'search', fetch: 'search',
  ask_user_question: 'question', ask_user: 'question', question: 'question',
  read: 'file', glob: 'file', grep: 'file', ls: 'file', list: 'file', file_read: 'file',
}

const CLASS_ORDER: readonly ProcessToolClass[] = ['shell', 'search', 'question', 'file', 'other']

export function processToolMeta(tool: string): ProcessToolMeta {
  return PROCESS_TOOL_META[TOOL_NAME_CLASS[tool] ?? 'other']
}

export interface ProcessGroup {
  readonly cls: ProcessToolClass
  readonly label: string
  readonly icon: DesktopIconName
  readonly items: readonly DesktopToolResult[]
}

/** Fold read-state results into fixed-order class groups; within a group the fold's own
 *  order (chronological) is preserved. Empty classes produce no group. */
export function groupProcessResults(results: readonly DesktopToolResult[]): readonly ProcessGroup[] {
  const buckets = new Map<ProcessToolClass, DesktopToolResult[]>()
  for (const result of results) {
    const cls = processToolMeta(result.tool).cls
    const bucket = buckets.get(cls)
    if (bucket === undefined) buckets.set(cls, [result])
    else bucket.push(result)
  }
  return CLASS_ORDER
    .map((cls): ProcessGroup | null => {
      const items = buckets.get(cls)
      if (items === undefined) return null
      const meta = PROCESS_TOOL_META[cls]
      return { cls, label: meta.label, icon: meta.icon, items }
    })
    .filter((group): group is ProcessGroup => group !== null)
}

interface ProcessItemHandlers {
  readonly onArtifactOpen?: (artifactId: string) => void
  readonly onOpenExternal?: (url: string) => void
  readonly onSuggest?: (text: string, forceAppend?: boolean) => void
}

function spreadHandlers(handlers: ProcessItemHandlers) {
  return {
    ...(handlers.onArtifactOpen === undefined ? {} : { onArtifactOpen: handlers.onArtifactOpen }),
    ...(handlers.onOpenExternal === undefined ? {} : { onOpenExternal: handlers.onOpenExternal }),
    ...(handlers.onSuggest === undefined ? {} : { onSuggest: handlers.onSuggest }),
  }
}

function ProcessResultItem({ result, handlers }: {
  readonly result: DesktopToolResult
  readonly handlers: ProcessItemHandlers
}): ReactNode {
  return <li className="tool-result-row" data-process-tool={result.tool}>
    <div className="tool-result-head">{result.title === result.tool ? result.title : `${result.title} · ${result.tool}`}</div>
    {result.state === 'unsupported'
      ? <p className="tool-result-note">不支持的结果类型（{result.declaredType}）。</p>
      : result.fields.map((field, index) => <ToolResultFieldView field={field} {...spreadHandlers(handlers)} key={index} />)}
  </li>
}

function ProcessGroupList({ group, handlers }: {
  readonly group: ProcessGroup
  readonly handlers: ProcessItemHandlers
}): ReactNode {
  return <ul className="process-group-list">{group.items.map((result) => <ProcessResultItem result={result} handlers={handlers} key={result.resultId} />)}</ul>
}

/** The 进度 trajectory view: the same folded nodes rendered flat — every group open, no
 *  nested disclosure, because this view exists to show the whole real record. */
export function ProcessTrajectory({ toolResults, ...handlers }: {
  readonly toolResults: DesktopToolResults
} & ProcessItemHandlers): ReactNode {
  if (toolResults.state !== 'read') {
    return <p className="control-note" role="status">工具结果读取不可用（{toolResults.reason}）——不据此断言无结果。</p>
  }
  if (toolResults.results.length === 0) {
    return <p className="control-note">本会话暂无工具执行记录。</p>
  }
  const groups = groupProcessResults(toolResults.results)
  return <div className="process-trajectory">
    {groups.map((group) => <div className="process-trajectory-group" data-process-class={group.cls} key={group.cls}>
      <p className="process-group-label"><Icon name={group.icon} size={13} /><span>{group.label} · {group.items.length}</span></p>
      <ProcessGroupList group={group} handlers={handlers} />
    </div>)}
  </div>
}

/** The conversation-tail process card: one collapsed-by-default disclosure per tool class.
 *  `live` opens the groups while a turn executes so in-flight results stream into view;
 *  when the turn ends the prop flips back and React removes `open`, re-collapsing the
 *  groups — the Devin "worked for Xs" auto-fold. User toggles during idle persist because
 *  the prop value does not change between renders. */
export function ProcessResults({ toolResults, live = false, ...handlers }: {
  readonly toolResults: DesktopToolResults
  readonly live?: boolean
} & ProcessItemHandlers): ReactNode {
  if (toolResults.state !== 'read') {
    // An unavailable read is named with its reason — never rendered as "no results".
    return <section className="tool-results-section" aria-label="工具结果">
      <strong>工具结果</strong>
      <p className="control-note" role="status">工具结果读取不可用（{toolResults.reason}）——不据此断言无结果。</p>
    </section>
  }
  if (toolResults.results.length === 0) return null
  const groups = groupProcessResults(toolResults.results)
  return <section className="tool-results-section" aria-label="工具结果">
    <strong>工具结果（{toolResults.results.length}）</strong>
    {groups.map((group) => <details key={group.cls} className="process-group" data-process-class={group.cls} open={live}>
      <summary className="process-group-summary">
        <Icon name={group.icon} size={13} />
        <span>{group.label} · {group.items.length}</span>
      </summary>
      <ProcessGroupList group={group} handlers={handlers} />
    </details>)}
  </section>
}
