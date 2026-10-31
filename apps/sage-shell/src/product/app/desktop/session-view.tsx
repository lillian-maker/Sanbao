import { useEffect, useRef, useState, type ReactNode } from 'react'

import { MarkdownText } from '../markdown.js'
import type { DesktopArtifacts } from './client.js'
import { Icon } from './icons.js'
import type { DesktopApprovals, DesktopClarificationAnswer, DesktopClarifications, DesktopModelQueue, DesktopPendingItem, DesktopQueue, DesktopSideChats, DesktopTerminal, DesktopToolResultField, DesktopToolResults, DesktopTurnProcess } from './session.js'
import type {
  DesktopAnchor,
  DesktopAnchorLocateOutcome,
  DesktopAnchorOutcome,
  DesktopRunDetail,
  DesktopRunOutcome,
  DesktopSelectedRef,
  DesktopSelectionOutcome,
} from './session-family.js'
import type { DesktopTerminalRead } from './terminal.js'
import type { DesktopObserveOutcome } from './run-log.js'
import { describeControlRefusal, type SessionControlResult } from './session-controls.js'
import {
  resendDesktopSessionEdit,
  saveDesktopSessionEdit,
  verifyDesktopSessionEdit,
  type DesktopSessionEditRecord,
  type DesktopSessionEditVersion,
} from './session-edits.js'
import {
  createDesktopSideChat,
  readDesktopSideChat,
  returnDesktopSideChat,
  sendDesktopSideChat,
  type DesktopSideChatMessage,
} from './side-chats.js'
import { explainTurnFailure, rawTurnFailureLine } from '../turn-failure.js'
import { submitDesktopFeedback, verifyDesktopFeedback } from './governance.js'
import { readGeneralToggle } from './settings-view.js'

export interface DesktopSessionViewProps {
  readonly title: string
  readonly execution: 'idle' | 'executing'
  readonly lastTurnEnd: string | null
  readonly paused: boolean
  readonly streamBroken: boolean
  readonly messages: readonly { role: 'user' | 'assistant'; text: string }[]
  readonly messageEditableRefs?: readonly (string | null)[]
  readonly sessionEdits?: readonly DesktopSessionEditRecord[]
  /** QDR.S12: the failed turn's own scalars. Rendered as an explanation, never as a guess. */
  readonly replyError?: { readonly code: string, readonly message: string }
  /** ADR-0298: the live delta text while the turn executes (null when nothing is streaming). */
  readonly streaming?: string | null
  /** ADR-0301: the last turn's process facts (footer + live file activity). */
  readonly turnProcess?: DesktopTurnProcess
  /** ADR-0313: the session-control surfaces (S03/S05/S06/S07) plus Ticket 034 clarifications. */
  readonly approvals?: DesktopApprovals | null
  readonly clarifications?: DesktopClarifications | null
  readonly modelQueue?: DesktopModelQueue | null
  readonly pending?: readonly DesktopPendingItem[]
  readonly queue?: DesktopQueue
  /** ADR-0314: the read-only terminal roster (M03) and the typed tool results (M05). */
  readonly terminal?: DesktopTerminal | null
  readonly toolResults?: DesktopToolResults | null
  readonly onTerminalRead?: (terminalId: string) => Promise<DesktopTerminalRead>
  /** ADR-0316 / ADR-0428: the side-chat roster and its active matter ref for create/send/read/return. */
  readonly sideChats?: DesktopSideChats | null
  readonly matterRef?: string
  readonly onSideChatChanged?: () => void
  readonly onApprovalAnswer?: (requestId: string, outcome: 'allowed-once' | 'rejected') => Promise<SessionControlResult>
  readonly onApprovalWithdraw?: (requestId: string) => Promise<SessionControlResult>
  readonly onClarificationAnswer?: (requestId: string, answers: readonly DesktopClarificationAnswer[]) => Promise<SessionControlResult>
  readonly onPendingChange?: (action: { readonly kind: 'edit', readonly itemId: string, readonly text: string } | { readonly kind: 'remove', readonly itemId: string }) => Promise<SessionControlResult>
  readonly onQueueChange?: (action: { readonly kind: 'edit', readonly itemId: string, readonly text: string } | { readonly kind: 'remove', readonly itemId: string }) => Promise<SessionControlResult>
  readonly onVerifyQueue?: () => void
  /** ADR-0300: the artifact cards and the one side-preview state (absent = slot omitted). */
  readonly artifacts?: DesktopArtifacts
  readonly workspace?: { readonly title: string; readonly path: string }
  readonly onArtifactOpen?: (artifactId: string) => void
  readonly onArtifactRetry?: () => void
  readonly onArtifactClose?: () => void
  readonly onArtifactFullscreen?: (on: boolean) => void
  readonly onArtifactWindow?: (action: 'open' | 'close') => void
  /** The cold archive: history/anchor reads are explicit user actions, never mount effects. */
  readonly runs?: DesktopRunOutcome | null
  readonly anchors?: DesktopAnchorOutcome | null
  readonly selectedInputs?: readonly DesktopSelectedRef[]
  readonly onReadRuns?: () => Promise<DesktopRunOutcome>
  readonly onMoreRuns?: (beforeSeq: number) => Promise<DesktopRunOutcome>
  readonly onReadRunDetail?: (runSeq: number) => Promise<DesktopRunDetail>
  readonly onReadAnchors?: () => Promise<DesktopAnchorOutcome>
  readonly onLocateAnchor?: (runSeq: number) => Promise<DesktopAnchorLocateOutcome>
  readonly onSelectInput?: (kind: 'skill' | 'plugin', ref: string) => Promise<DesktopSelectionOutcome>
  readonly onClearInput?: (kind: 'skill' | 'plugin', ref?: string) => Promise<DesktopSelectionOutcome>
  /** Ask the service to observe file changes into artifact cards (cards arrive on next state). */
  readonly onObserve?: () => Promise<DesktopObserveOutcome>
  readonly observeBusy?: boolean
  readonly observeNote?: string | null
  /** Main owns the one external-link path and its scheme allowlist; links are buttons. */
  readonly onOpenExternal?: (url: string) => void
  /** QDR.M01.reply.actions: suggestion chips fill the composer draft without overwriting existing text. */
  readonly onSuggest?: (text: string) => void
}

function formatDuration(ms: number): string {
  if (ms < 1000) return '<1s'
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`
  const minutes = Math.floor(ms / 60_000)
  const seconds = Math.round((ms % 60_000) / 1000)
  return `${minutes}m${seconds}s`
}

// The service's scheduled delay is a fact: only whole seconds collapse, everything else keeps
// its exact value (500ms is 0.5s — never rounded to 1s, never to 0s).
function formatDelayMs(ms: number): string {
  return ms % 1000 === 0 ? `${ms / 1000}s` : `${(ms / 1000).toFixed(1)}s`
}

// ADR-0314 (M03): the network tools' display names — the map applies only to names that
// actually arrive from the base log; no item is ever synthesized from these keys.
const TOOL_VERB: Record<string, string> = {
  write: '写入', edit: '编辑', apply_patch: '编辑',
  WebFetch: '打开网页', WebSearch: '搜索网页', web_fetch: '打开网页', web_search: '搜索网页',
}

/** ADR-0301: the live file activity row — elapsed counts from the moment Sage observed the run. */
function LiveProcessRow({ item }: { readonly item: DesktopTurnProcess['fileWrites'][number] }): ReactNode {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setElapsed((value) => value + 1), 1000)
    return () => clearInterval(timer)
  }, [])
  return <div className="process-live" role="status">
    正在{TOOL_VERB[item.name] ?? item.name} {item.file ?? '文件'}… · {elapsed}s
  </div>
}

/** ADR-0302: one bounded hunk rendered as removed/added lines (red/green, monospace). */
function DiffHunk({ hunk, index }: {
  readonly hunk: DesktopTurnProcess['fileWrites'][number]['hunks'][number]
  readonly index: number
}): ReactNode {
  return <div className="diff-hunk" key={index}>
    {hunk.old !== null
      ? <pre className="diff-old">{hunk.old.split('\n').map((line, lineIndex) => <div key={lineIndex}>{`- ${line}`}</div>)}</pre>
      : null}
    {hunk.new !== null
      ? <pre className="diff-new">{hunk.new.split('\n').map((line, lineIndex) => <div key={lineIndex}>{`+ ${line}`}</div>)}</pre>
      : null}
  </div>
}

/** ADR-0301: the settled or running turn's process card — outcome, duration, iterations and the file list.
 *  ADR-0302 adds the round's change summary and the review surface (审阅 opens the same list). */
export function TurnProcessFooter({ lastTurnEnd, turnProcess }: {
  readonly lastTurnEnd: string | null
  readonly turnProcess: DesktopTurnProcess
}): ReactNode {
  const [open, setOpen] = useState(() => readGeneralToggle('默认展开工具调用', false) || !readGeneralToggle('折叠回复过程', true))
  const label = lastTurnEnd === null ? '正在执行'
    : lastTurnEnd === 'completed' ? '已完成'
    : lastTurnEnd === 'error' ? '回合失败'
      : lastTurnEnd === 'aborted' ? '已停止'
        : lastTurnEnd === 'blocked' ? '被阻断结束'
          : '本轮已结束'
  const meta: string[] = []
  if (turnProcess.durationMs !== null && lastTurnEnd !== null && lastTurnEnd !== 'error' && lastTurnEnd !== 'aborted') {
    meta.push(`耗时 ${formatDuration(turnProcess.durationMs)}`)
  }
  if (turnProcess.iterations !== null) meta.push(`${turnProcess.iterations} 步`)
  if (readGeneralToggle('显示工具调用次数', false)) meta.push(`工具调用 ${String(turnProcess.fileWrites.length)} 次`)
  const changed = turnProcess.fileWrites.filter((item) => item.added !== null || item.removed !== null)
  const fileCount = new Set(turnProcess.fileWrites.map((item) => item.file).filter((file): file is string => file !== null)).size
  const addedTotal = changed.reduce((sum, item) => sum + (item.added ?? 0), 0)
  const removedTotal = changed.reduce((sum, item) => sum + (item.removed ?? 0), 0)
  return <div className="turn-process" {...(lastTurnEnd !== null ? { 'data-turn-end': lastTurnEnd } : { 'data-turn-process': 'running' })}>
    <span className="turn-process-label" role="status">{label}{meta.length === 0 ? '' : ` · ${meta.join(' · ')}`}</span>
    {changed.length > 0
      ? <span className="turn-process-summary">
        本轮文件修改摘要：{fileCount} 个文件 · +{addedTotal}/-{removedTotal}
        {' '}
        <button className="text-button" aria-label="审阅本轮修改" onClick={() => setOpen((value) => !value)}>审阅</button>
      </span>
      : null}
    {turnProcess.fileWrites.length > 0
      ? <div className="turn-process-files">
        <button className="text-button turn-process-toggle" aria-label="执行过程" aria-expanded={open} onClick={() => setOpen((value) => !value)}><Icon name={open ? 'down' : 'chevron'} size={12} />执行过程（{turnProcess.fileWrites.length}）</button>
        {open
          ? <ul>
            {turnProcess.fileWrites.map((item, index) => <li key={index}>
              <div className="turn-item-head">
                {TOOL_VERB[item.name] ?? item.name} {item.file ?? '文件'} · {item.state === 'done' ? '完成' : item.state === 'failed' ? '失败' : '进行中'}
                {item.durationMs !== null ? ` · ${formatDuration(item.durationMs)}` : ''}
                {item.added !== null || item.removed !== null ? ` · +${item.added ?? 0}/-${item.removed ?? 0}` : ''}
              </div>
              {item.hunks.length > 0
                ? <details className="turn-item-diff">
                  <summary>查看本次修改</summary>
                  {item.hunks.map((hunk, hunkIndex) => <DiffHunk hunk={hunk} index={hunkIndex} key={hunkIndex} />)}
                </details>
                : null}
            </li>)}
          </ul>
          : null}
      </div>
      : null}
  </div>
}

// Review fix: every refusal code the failed state can carry gets its own sentence — the raw
// identifier never reaches the user (walkthrough step 17); unknown codes keep the identifier as
// the honest fallback.
const ARTIFACT_FAILURE_SENTENCE: Readonly<Record<string, string>> = {
  'artifact-source-absent': '文件已不在工作区',
  'artifact-version-changed': '文件版本已变化——不会静默切到新版本',
  'artifact-not-text': '非文本内容，无法预览',
  'artifact-too-large': '文件超过预览上限，未读取',
  'artifact-format-deferred': '原格式预览尚未接通',
  'artifact-format-unsupported': '不支持预览',
  'artifact-csv-parse-failed': '表格解析未通过',
  'artifact-load-failed': '预览装载失败',
  'artifact-preview-window-unavailable': '预览窗口不可用',
  'artifact-window-closed': '预览窗口已关闭',
  'artifact-window-load-failed': '预览窗口装载失败',
}

function bytesLabel(bytes: number | null): string {
  if (bytes === null) return '大小未知'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** ADR-0300 + WP-3e: the four-section right rail — task thread, environment facts, artifacts, and sources. */
function ArtifactRail({ title, turnProcess, workspace, artifacts, onArtifactOpen, onArtifactRetry, onArtifactClose, onArtifactFullscreen, onArtifactWindow, onObserve, observeBusy, observeNote }: {
  readonly title: string
  readonly turnProcess?: DesktopTurnProcess
  readonly workspace?: { readonly title: string; readonly path: string }
  /** Absent means the state slot was never read — NOT that there are no artifacts. The two
   *  must never be drawn the same way: an empty list under `read` is a fact, an absent slot
   *  is an open question. */
  readonly artifacts?: DesktopArtifacts
  readonly onArtifactOpen?: (artifactId: string) => void
  readonly onArtifactRetry?: () => void
  readonly onArtifactClose?: () => void
  readonly onArtifactFullscreen?: (on: boolean) => void
  readonly onArtifactWindow?: (action: 'open' | 'close') => void
  /** Ask the service to observe file changes; the cards arrive on the next state read. */
  readonly onObserve?: () => Promise<DesktopObserveOutcome>
  readonly observeBusy?: boolean
  readonly observeNote?: string | null
}): ReactNode {
  const preview = artifacts?.preview ?? { state: 'closed' as const }
  return <aside className="artifact-rail" aria-label="产出物">
    <section className="rail-section rail-thread" aria-label="任务脉络">
      <h2>任务脉络</h2>
      <p className="rail-thread-title">{title}</p>
      <p className="rail-thread-updated">{turnProcess?.endedAt !== null && turnProcess?.endedAt !== undefined
        ? `更新于 ${new Date(turnProcess.endedAt).toLocaleString('zh-CN', { hour12: false })}`
        : '尚无已结束回合'}</p>
    </section>
    <section className="rail-section rail-environment" aria-label="环境信息">
      <h2>环境信息</h2>
      {workspace !== undefined
        ? <>
          <p className="rail-env-row">工作区：{workspace.title}</p>
          <p className="rail-env-row">路径：{workspace.path}</p>
        </>
        : <p className="rail-env-row">工作区待接入</p>}
      <p className="rail-env-row rail-env-unwired">分支与变更读数未接通。</p>
    </section>
    <section className="rail-section rail-artifacts" aria-label="产出">
      <header className="artifact-rail-header">
        <strong>产出物</strong>
        {onObserve === undefined ? null : <button className="text-button" aria-label="观察本次运行的文件变化"
          disabled={observeBusy === true} onClick={() => { void onObserve() }}>
          {observeBusy === true ? '观察中…' : '观察文件变化'}
        </button>}
      </header>
      {observeNote !== undefined && observeNote !== null ? <p className="artifact-rail-note" role="status">{observeNote}</p> : null}
      {artifacts === undefined
        ? <p className="artifact-empty">产物尚未读取——不据此断言没有产出物。</p>
        : artifacts.state !== 'read'
          ? <p className="artifact-empty">产出物读取不可用——不据此断言没有产出物。</p>
          : artifacts.cards.length === 0
            ? <p className="artifact-empty">尚无观察到产出物</p>
            : artifacts.cards.map((card) => <div className="artifact-card" key={card.artifactId}>
          <div className="artifact-card-title"><span className="artifact-name">{card.name}</span><span className="artifact-kind">{card.kind}</span></div>
          {card.kind === 'office'
            ? <div className="artifact-kind-note">原格式预览尚未接通</div>
            : card.kind === 'binary'
              ? <div className="artifact-kind-note">不支持预览</div>
              : null}
          <div className="artifact-card-meta">{card.state === 'ready' ? bytesLabel(card.bytes) : card.state === 'absent' ? '已不在工作区' : '尚未确认'}</div>
          <div className="artifact-card-actions">
            <button className="text-button" aria-label={`面板打开 ${card.name}`} onClick={() => onArtifactOpen?.(card.artifactId)}>打开</button>
          </div>
          <details className="artifact-menu">
            <summary aria-label={`更多文件操作 ${card.name}`}>更多操作</summary>
            <div className="artifact-menu-body">
              <button className="text-button" aria-label={`面板打开选项 ${card.name}`} onClick={() => onArtifactOpen?.(card.artifactId)}>面板打开</button>
              <button
                className="text-button"
                aria-label={`独立窗口 ${card.name}`}
                disabled={preview.state !== 'ready'}
                onClick={() => onArtifactWindow?.('open')}
              >独立窗口</button>
            </div>
          </details>
        </div>)}
      {preview.state === 'opening'
        ? <div className="artifact-preview-status" data-artifact-preview="opening" role="status">正在打开：{preview.name}</div>
        : null}
      {preview.state === 'ready'
        ? <div className="artifact-preview-status" data-artifact-preview="ready" role="status">
          <p>已在右侧打开：{preview.name}</p>
          <div className="artifact-card-actions">
            <button className="text-button" aria-label="关闭预览" onClick={() => onArtifactClose?.()}>关闭预览</button>
            <button className="text-button" aria-label={preview.expanded ? '退出全屏' : '全屏查看'} onClick={() => onArtifactFullscreen?.(!preview.expanded)}>{preview.expanded ? '退出全屏' : '全屏查看'}</button>
            {preview.window
              ? <button className="text-button" aria-label="关闭独立窗口" onClick={() => onArtifactWindow?.('close')}>关闭独立窗口</button>
              : <button className="text-button" aria-label="打开独立窗口" onClick={() => onArtifactWindow?.('open')}>独立窗口</button>}
          </div>
        </div>
        : null}
      {preview.state === 'failed'
        ? <div className="artifact-preview-status" data-artifact-preview="failed" role="status">
          <p>打开失败：{ARTIFACT_FAILURE_SENTENCE[preview.code] ?? preview.code}</p>
          {preview.retryable ? <button className="text-button" aria-label="重试打开" onClick={() => onArtifactRetry?.()}>重试</button> : null}
        </div>
        : null}
    </section>
    <section className="rail-section rail-sources" aria-label="来源">
      <h2>来源</h2>
      <p className="rail-env-row rail-env-unwired">来源读数未接通。</p>
    </section>
  </aside>
}

// Sanbao src/pages/SessionPage.tsx:78–86: transcript structure only, without observation-driven content.
/** ADR-0313 (S03): the external-authorization wait cards — an answer is never approval-by-UI:
 *  the button posts the real action and echoes the service's receipt verbatim — a recorded but
 *  unconfirmed receipt ('unknown') is named as such, never as a confirmed decision. A button
 *  exists only when its own handler is wired (a display-only consumer gets no dead controls). */
function ApprovalsSection({ approvals, onAnswer, onWithdraw }: {
  readonly approvals: DesktopApprovals
  readonly onAnswer?: (requestId: string, outcome: 'allowed-once' | 'rejected') => Promise<SessionControlResult>
  readonly onWithdraw?: (requestId: string) => Promise<SessionControlResult>
}): ReactNode {
  const [note, setNote] = useState('')
  if (approvals.state !== 'read' || approvals.pending.length === 0) return null
  const run = (action: () => Promise<SessionControlResult>, recorded: string) => {
    void action().then((result) => {
      setNote(!result.ok
        ? describeControlRefusal(result.code) ?? `未受理（${result.code ?? 'unknown'}）。`
        : result.receiptState === 'unknown'
          ? '结果未知（已记录，待核对，不自动重试）。'
          : recorded)
    })
  }
  return <section className="approvals-section" aria-label="外部授权等待">
    <strong>等待授权的操作（{approvals.pending.length}）</strong>
    {approvals.pending.map((card) => <div className="approval-card" key={card.requestId}>
      <div className="approval-card-head"><span className="approval-tool">{card.toolName}</span></div>
      {card.reason !== null ? <p className="approval-reason">{card.reason}</p> : null}
      <div className="approval-actions">
        {onAnswer !== undefined
          ? <>
            <button type="button" className="text-button" aria-label={`允许一次 ${card.toolName}`}
              onClick={() => run(() => onAnswer(card.requestId, 'allowed-once'), '已提交并等待服务记录。')}>允许一次</button>
            <button type="button" className="text-button" aria-label={`拒绝 ${card.toolName}`}
              onClick={() => run(() => onAnswer(card.requestId, 'rejected'), '已提交并等待服务记录。')}>拒绝</button>
          </>
          : null}
        {card.withdrawable && onWithdraw !== undefined
          ? <button type="button" className="text-button" aria-label={`撤回等待 ${card.toolName}`}
            onClick={() => run(() => onWithdraw(card.requestId), '已撤回等待。')}>撤回等待</button>
          : null}
      </div>
    </div>)}
    {note !== '' ? <p className="approval-note" role="status">{note}</p> : null}
  </section>
}

const CLARIFICATION_REFUSAL: Readonly<Record<string, string>> = {
  'clarification-paused': '会话已暂停：停止可能已中止该提问——回答不会送达；继续会话后再回答。',
  'clarification-not-pending': '该提问已不在等待中（可能已中止或已被处理）：未提交，不给重试。',
  'clarification-answer-invalid': '回答不完整或不在候选项内：每个问题至少选一项或填自定义（两者同权）。',
}

const CLARIFICATION_RECEIPT_LABEL: Readonly<Record<'accepted' | 'effective' | 'aborted' | 'unknown', string>> = {
  accepted: '已接收（等待生效）',
  effective: '已生效',
  aborted: '已中止（停止可能已中止该提问；回答不会送达）',
  unknown: '结果未知（已记录，待核对，不自动重试）',
}

/** WP-3c (Ticket 034): the clarification wait cards, deferred rows and receipts. */
function ClarificationsSection({ clarifications, onAnswer }: {
  readonly clarifications: DesktopClarifications
  readonly onAnswer?: (requestId: string, answers: readonly DesktopClarificationAnswer[]) => Promise<SessionControlResult>
}): ReactNode {
  const [drafts, setDrafts] = useState<Record<string, { readonly selected: readonly string[]; readonly custom: string; readonly customOpen: boolean }>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  if (clarifications.state !== 'read'
    || (clarifications.pending.length === 0 && clarifications.deferred.length === 0 && clarifications.receipts.length === 0)) {
    return null
  }
  const keyOf = (requestId: string, questionId: string) => `${requestId}::${questionId}`
  const stateOf = (requestId: string, questionId: string) =>
    drafts[keyOf(requestId, questionId)] ?? { selected: [], custom: '', customOpen: false }
  const toggleOption = (requestId: string, questionId: string, label: string, multiSelect: boolean) => {
    const key = keyOf(requestId, questionId)
    const current = stateOf(requestId, questionId)
    const nextSelected = multiSelect
      ? (current.selected.includes(label) ? current.selected.filter((item) => item !== label) : [...current.selected, label])
      : (current.selected[0] === label ? [] : [label])
    setDrafts((previous) => ({ ...previous, [key]: { ...current, selected: nextSelected } }))
  }
  const toggleCustom = (requestId: string, questionId: string) => {
    const key = keyOf(requestId, questionId)
    const current = stateOf(requestId, questionId)
    setDrafts((previous) => ({ ...previous, [key]: { ...current, customOpen: !current.customOpen } }))
  }
  const setCustom = (requestId: string, questionId: string, custom: string) => {
    const key = keyOf(requestId, questionId)
    const current = stateOf(requestId, questionId)
    setDrafts((previous) => ({ ...previous, [key]: { ...current, custom } }))
  }
  const submit = (requestId: string, questions: DesktopClarifications['pending'][number]['questions']) => {
    if (onAnswer === undefined || busyId !== null) return
    const answers: DesktopClarificationAnswer[] = questions.map((question) => {
      const current = stateOf(requestId, question.questionId)
      const trimmed = current.custom.trim()
      return trimmed === ''
        ? { questionId: question.questionId, selected: current.selected }
        : { questionId: question.questionId, selected: current.selected, custom: trimmed }
    })
    setBusyId(requestId)
    void onAnswer(requestId, answers).then((result) => {
      setBusyId(null)
      const message = !result.ok
        ? (result.code !== null ? CLARIFICATION_REFUSAL[result.code] : undefined)
          ?? describeControlRefusal(result.code)
          ?? `回答提交失败（${result.code ?? '未知'}）：未确认送达，请核对。`
        : result.receiptState === 'unknown'
          ? '结果未知（已记录，待核对，不自动重试）。'
          : '已提交并等待服务记录。'
      setNotes((previous) => ({ ...previous, [requestId]: message }))
    })
  }
  return <section className="clarifications-section" aria-label="等待澄清">
    {clarifications.pending.length > 0 ? <strong>需要你的选择（{clarifications.pending.length}）</strong> : null}
    {clarifications.pending.map((card) => {
      const answeredAll = card.questions.every((question) => {
        const current = stateOf(card.requestId, question.questionId)
        return current.selected.length > 0 || current.custom.trim() !== ''
      })
      const singleApproveLabel = card.questions.length === 1 ? card.questions[0]?.approveLabel ?? null : null
      const submitLabel = singleApproveLabel !== null && singleApproveLabel.trim() !== '' ? singleApproveLabel : '发送答案'
      const cardNote = notes[card.requestId]
      return <div className="clarification-card" key={card.requestId} data-clarification-request={card.requestId}>
        <div className="clarification-heading">
          <Icon name="chat" size={16} />
          <strong>{card.questions.length > 1 ? `${card.questions.length} 个问题` : '需要你的选择'}</strong>
        </div>
        {card.questions.map((question) => {
          const current = stateOf(card.requestId, question.questionId)
          return <div className="clarification-question" key={question.questionId}>
            {question.header !== null ? <span className="clarification-header">{question.header}</span> : null}
            <p className="clarification-prompt">{question.question}</p>
            {question.detail !== null ? <small className="clarification-detail">{question.detail}</small> : null}
            <div className="clarification-options">
              {question.options.map((option, index) => {
                const badge = String.fromCharCode(65 + (index % 26))
                const selected = current.selected.includes(option.label)
                return onAnswer !== undefined
                  ? <button key={option.label} type="button"
                    className={selected ? 'clarification-option selected' : 'clarification-option'}
                    aria-label={`选择 ${option.label}`} aria-pressed={selected}
                    onClick={() => toggleOption(card.requestId, question.questionId, option.label, question.multiSelect)}>
                    <span className="clarification-badge">{badge}</span>
                    <span>{option.label}{option.description !== null ? ` — ${option.description}` : ''}</span>
                  </button>
                  : <div key={option.label} className="clarification-option">
                    <span className="clarification-badge">{badge}</span>
                    <span>{option.label}{option.description !== null ? ` — ${option.description}` : ''}</span>
                  </div>
              })}
              {onAnswer !== undefined
                ? <button type="button" className={current.customOpen ? 'clarification-option selected' : 'clarification-option'}
                  aria-label={`自定义答案 ${question.question}`} aria-expanded={current.customOpen}
                  onClick={() => toggleCustom(card.requestId, question.questionId)}>
                  <span className="clarification-badge">+</span>
                  <span>自定义答案</span>
                </button>
                : null}
            </div>
            {onAnswer !== undefined && current.customOpen
              ? <textarea className="clarification-custom" aria-label={`输入自定义答案 ${question.question}`}
                placeholder="输入补充说明…" rows={2} value={current.custom}
                onChange={(event) => setCustom(card.requestId, question.questionId, event.currentTarget.value)} />
              : null}
          </div>
        })}
        {onAnswer !== undefined
          ? <div className="clarification-footer">
            <button type="button" className="text-button" aria-label={submitLabel}
              disabled={!answeredAll || busyId === card.requestId}
              onClick={() => submit(card.requestId, card.questions)}>{submitLabel}</button>
          </div>
          : null}
        {cardNote !== undefined && cardNote !== '' ? <p className="control-note" role="status">{cardNote}</p> : null}
      </div>
    })}
    {clarifications.deferred.map((item) => <p className="control-note" key={`deferred:${item.requestId}`} data-clarification-deferred={item.reason}>
      {item.questions[0]?.question ?? item.requestId} · {item.reason === 'stopped' ? '待继续' : '已中止'}
    </p>)}
    {clarifications.receipts.map((receipt) => <p className="control-note" key={`receipt:${receipt.requestId}`} data-clarification-receipt={receipt.state}>
      {receipt.requestId} · {CLARIFICATION_RECEIPT_LABEL[receipt.state]}
    </p>)}
  </section>
}

/** ADR-0313 (S05): the model-queue verdict card — the service's own facts; retry rows display the
 *  service's scheduled delay as a fact (never counted down by the UI). */
function ModelQueueCard({ queue, onVerify }: {
  readonly queue: DesktopModelQueue
  readonly onVerify?: () => void
}): ReactNode {
  if (queue.state !== 'read' || queue.verdict === 'idle') return null
  const label = { waiting: '等待模型就绪', retrying: '正在重试', ready: '模型已就绪', unknown: '排队状态未核验' }[queue.verdict as 'waiting' | 'retrying' | 'ready' | 'unknown']
  return <section className="model-queue-card" aria-label="模型排队" data-queue-verdict={queue.verdict}>
    <strong>{label}</strong>
    {queue.retries.map((retry) => <p className="queue-retry" key={retry.retryId}>
      {retry.provider} · 第 {retry.attempt}{retry.maxAttempts === null ? '' : `/${retry.maxAttempts}`} 次 · {retry.failureCode}
      {retry.started ? '（已重启）' : `（服务计划 ${formatDelayMs(retry.delayMs)} 后重试）`}
    </p>)}
    {queue.reason !== null ? <p className="queue-reason">{queue.reason}</p> : null}
    {queue.verifyOnly || queue.verdict === 'unknown'
      ? <button type="button" className="text-button" aria-label="核对排队状态" onClick={() => onVerify?.()}>核对</button>
      : null}
  </section>
}

// Every control outcome is named (the legacy queue wording, kept): a refusal is never silent and
// the editor stays open so the draft is not lost.
function controlItemNote(result: SessionControlResult, kind: 'edit' | 'remove'): string {
  if (result.ok) return kind === 'edit'
    ? '已提交修改（以权威快照为准，刷新后可见）。'
    : '已提交移除（若已开始处理则改不动——以快照为准）。'
  const family = describeControlRefusal(result.code)
  if (family !== null) return family
  if (result.code === 'queue-item-not-found') return '这一项已开始处理（不在队列里了）——以服务快照为准。'
  if (result.code === 'queue-no-session') return '还没有会话：没有队列项可改。'
  if (result.code === 'queue-edit-invalid') return '修改内容为空或超长：没有提交。'
  return `未受理（${result.code ?? 'unknown'}）。`
}

/** ADR-0313 (S07): one editable item list shared by the pending inputs and the queue occurrences.
 *  Edit is inline (draft swap); remove is explicit — both ride the existing compliant routes, and
 *  every outcome is named in the list's own note. Editing is offered only where the list's facts
 *  allow it (pending: the item's own editable; queue: the queued position only), and only when a
 *  handler is wired — never a dead control. */
function ControlItemList({ label, items, onEdit, onRemove }: {
  readonly label: string
  readonly items: readonly { readonly id: string, readonly text: string, readonly badge: string, readonly editable: boolean, readonly lockNote?: string }[]
  readonly onEdit?: (itemId: string, text: string) => Promise<SessionControlResult>
  readonly onRemove?: (itemId: string) => Promise<SessionControlResult>
}): ReactNode {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [note, setNote] = useState('')
  if (items.length === 0) return null
  const save = (itemId: string) => {
    if (onEdit === undefined) return
    const text = draft.trim()
    if (text === '') { setNote('未提交（内容为空）。'); return }
    void onEdit(itemId, text).then((result) => {
      setNote(controlItemNote(result, 'edit'))
      if (result.ok) setEditingId(null)
    })
  }
  const remove = (itemId: string) => {
    if (onRemove === undefined) return
    void onRemove(itemId).then((result) => setNote(controlItemNote(result, 'remove')))
  }
  return <div className="control-list" aria-label={label}>
    <strong>{label}（{items.length}）</strong>
    <ul>{items.map((item) => <li key={item.id}>
      {editingId === item.id
        ? <>
          <input aria-label={`编辑 ${item.text}`} value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button type="button" className="text-button" aria-label="保存修改" onClick={() => save(item.id)}>保存</button>
          <button type="button" className="text-button" aria-label="取消编辑" onClick={() => setEditingId(null)}>取消</button>
        </>
        : <>
          <span className="control-item-text">{item.text}</span>
          <span className="control-item-badge">{item.badge}</span>
          {item.editable && onEdit !== undefined
            ? <button type="button" className="text-button" aria-label={`编辑项 ${item.text}`}
              onClick={() => { setEditingId(item.id); setDraft(item.text) }}>编辑</button>
            : null}
          {item.editable && onRemove !== undefined
            ? <button type="button" className="text-button" aria-label={`移除项 ${item.text}`}
              onClick={() => remove(item.id)}>移除</button>
            : null}
          {!item.editable && item.lockNote !== undefined
            ? <small className="control-item-lock">{item.lockNote}</small>
            : null}
        </>}
    </li>)}</ul>
    {note !== '' ? <p className="control-note" role="status">{note}</p> : null}
  </div>
}

/** ADR-0314 (M05): the typed tool results (Ticket 033 kernel) — text / key-values / table / link /
 *  image fields render through owned shapes only; an unsupported declared type and a refused field
 *  are named, never approximated. Images open through the existing artifact action. */
function ToolResultFieldView({ field, onArtifactOpen }: {
  readonly field: DesktopToolResultField
  readonly onArtifactOpen?: (artifactId: string) => void
}): ReactNode {
  if (field.kind === 'text') return <pre className="tool-result-text">{field.text}</pre>
  if (field.kind === 'key-values') return <div className="tool-result-kvs">
    {field.entries.map((entry, index) => <span className="tool-result-kv" key={index}>{entry.name}：{entry.value}</span>)}
  </div>
  if (field.kind === 'table') return <table className="tool-result-table">
    <thead><tr>{field.columns.map((column, index) => <th key={index}>{column}</th>)}</tr></thead>
    <tbody>{field.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody>
  </table>
  if (field.kind === 'link') return <span className="tool-result-link">{field.label}（{field.host}）</span>
  if (field.kind === 'image') {
    return onArtifactOpen !== undefined
      ? <button type="button" className="text-button" aria-label={`打开图片产物 ${field.name}`} onClick={() => onArtifactOpen(field.artifactId)}>{field.name}</button>
      : <span className="tool-result-link">{field.name}</span>
  }
  return <span className="tool-result-note">未受理（{field.code}）。</span>
}

function ToolResultsSection({ toolResults, onArtifactOpen }: {
  readonly toolResults: DesktopToolResults
  readonly onArtifactOpen?: (artifactId: string) => void
}): ReactNode {
  if (toolResults.state !== 'read') {
    // An unavailable read is named with its reason — never rendered as "no results".
    return <section className="tool-results-section" aria-label="工具结果">
      <strong>工具结果</strong>
      <p className="control-note" role="status">工具结果读取不可用（{toolResults.reason}）——不据此断言无结果。</p>
    </section>
  }
  if (toolResults.results.length === 0) return null
  return <section className="tool-results-section" aria-label="工具结果">
    <strong>工具结果（{toolResults.results.length}）</strong>
    <ul>{toolResults.results.map((result) => {
      // The log's event.time unit is not pinned by any evidence — no absolute timestamp is
      // fabricated from it (review fix); the row shows the title and tool only.
      return <li key={result.resultId} className="tool-result-row">
        <div className="tool-result-head">{result.title === result.tool ? result.title : `${result.title} · ${result.tool}`}</div>
        {result.state === 'unsupported'
          ? <p className="tool-result-note">不支持的结果类型（{result.declaredType}）。</p>
          : result.fields.map((field, index) => <ToolResultFieldView field={field} {...(onArtifactOpen === undefined ? {} : { onArtifactOpen })} key={index} />)}
      </li>
    })}</ul>
  </section>
}

/** ADR-0314 (M03): the read-only terminal roster and bounded output pages (the Ticket 043 route).
 *  Opening/closing the output never touches the run, and nothing here writes. */
export function TerminalSection({ terminal, onRead }: {
  readonly terminal: DesktopTerminal
  readonly onRead?: (terminalId: string) => Promise<DesktopTerminalRead>
}): ReactNode {
  const [openedId, setOpenedId] = useState<string | null>(null)
  // Review fix: the page carries the terminal it belongs to — a late response for terminal A can
  // never render under terminal B's open state.
  const [page, setPage] = useState<{ readonly terminalId: string, readonly read: DesktopTerminalRead } | null>(null)
  // P1-T22: every hook runs on every render. Moving this ref below the early return changed the
  // hook count when the terminal projection switched between read and no-session/unavailable.
  // Request-sequence token (review fix): a late response for a previous terminal is dropped —
  // it neither renders under another row nor overwrites the current row's page.
  const requestSeq = useRef(0)
  if (terminal.state !== 'read') {
    return <section className="terminal-section" aria-label="集成终端">
      <details className="session-drawer">
        <summary><strong>集成终端（只读运行观察）</strong></summary>
        <div className="session-drawer-body">
          <p className="control-note" role="status">{terminal.state === 'no-session'
            ? '还没有会话：没有终端可读。'
            : `终端不可用（${terminal.reason ?? 'terminal-unavailable'}）。`}</p>
        </div>
      </details>
    </section>
  }
  const toggle = (terminalId: string) => {
    if (openedId === terminalId) { requestSeq.current += 1; setOpenedId(null); setPage(null); return }
    if (onRead === undefined) return
    const seq = ++requestSeq.current
    setOpenedId(terminalId)
    setPage(null)
    void onRead(terminalId).then((result) => { if (requestSeq.current === seq) setPage({ terminalId, read: result }) })
  }
  const showPage = page !== null && openedId !== null && page.terminalId === openedId
  return <section className="terminal-section" aria-label="集成终端">
    <details className="session-drawer" open={terminal.terminals.length > 0}>
      <summary><strong>集成终端（只读运行观察：打开/关闭不影响执行；输出不进对话历史、不作产物）</strong></summary>
      <div className="session-drawer-body">
        {terminal.terminals.length === 0
          ? <p className="control-note" role="status">当前没有被观察到的终端。</p>
          : <ul>{terminal.terminals.map((session) => <li key={session.terminalId}>
            <span className="control-item-text">{session.name ?? session.terminalId} · {session.type}</span>
            <span className="control-item-badge">{session.status.kind === 'exited'
              ? `已退出${session.status.exitCode === null ? '' : `（exitCode ${session.status.exitCode}）`}${session.status.signal === null ? '' : `（${session.status.signal}）`}`
              : '运行中'}</span>
            {onRead !== undefined
              ? <button type="button" className="text-button" aria-label={`${openedId === session.terminalId ? '关闭输出' : '打开输出'} ${session.name ?? session.terminalId}`}
                onClick={() => toggle(session.terminalId)}>{openedId === session.terminalId ? '关闭输出' : '打开输出（只读）'}</button>
              : null}
          </li>)}</ul>}
        {showPage && page !== null
          ? page.read.state === 'read'
            ? <>
              <pre className="terminal-output">{page.read.text}</pre>
              <p className="control-note" role="status">只读运行观察（第 {page.read.lineBegin}–{page.read.lineEnd} 行 / 共 {page.read.totalLines} 行）{page.read.truncated ? '——本页有截断标注' : ''}</p>
            </>
            : <p className="control-note" role="status">输出未受理（{page.read.code}）。</p>
          : null}
      </div>
    </details>
  </section>
}

/** ADR-0316 / ADR-0428 (R16/P15): the side-chat roster and its four admitted actions (create,
 *  send, read, return). Every action posts to `/.sage/side-chats` through `admitSessionCorePrecheck`
 *  and renders the service receipt verbatim. */
function SideChatsSection({
  sideChats,
  matterRef,
  onChanged,
}: {
  readonly sideChats: DesktopSideChats
  readonly matterRef?: string
  readonly onChanged?: () => void
}): ReactNode {
  const [note, setNote] = useState('')
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Readonly<Record<string, string>>>({})
  const [viewed, setViewed] = useState<{
    readonly sideChatId: string
    readonly execution: 'idle' | 'executing' | 'not-read'
    readonly messages: readonly DesktopSideChatMessage[]
  } | null>(null)

  if (sideChats.state !== 'read') {
    return <section className="side-chats-section" aria-label="侧聊">
      <details className="session-drawer">
        <summary><strong>侧聊</strong></summary>
        <div className="session-drawer-body">
          <p className="control-note" role="status">侧聊读取不可用（{sideChats.code ?? 'side-chats-unavailable'}）——不据此断言无侧聊。</p>
        </div>
      </details>
    </section>
  }

  const runCreate = async () => {
    if (busyKey !== null) return
    if (matterRef === undefined || matterRef.trim() === '') {
      setNote('当前事项尚未激活，无法新建侧聊。')
      return
    }
    setBusyKey('create')
    try {
      const outcome = await createDesktopSideChat(matterRef)
      if (outcome.kind === 'created') {
        setNote(`已新建侧聊 ${outcome.item.sideChatId}（派生自 ${outcome.item.sessionId}）。`)
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setNote('新建侧聊未完成（网络或超时）——请刷新核对。')
      } else {
        setNote(`新建侧聊被拒绝（${outcome.code}）。`)
      }
    } finally {
      setBusyKey(null)
    }
  }

  const runSend = async (sideChatId: string) => {
    if (busyKey !== null) return
    const text = (drafts[sideChatId] ?? '').trim()
    if (text === '') {
      setNote(`请先输入要发送到侧聊 ${sideChatId} 的内容。`)
      return
    }
    setBusyKey(`send:${sideChatId}`)
    try {
      const outcome = await sendDesktopSideChat(sideChatId, text)
      if (outcome.kind === 'accepted') {
        setDrafts((prev) => ({ ...prev, [sideChatId]: '' }))
        setNote(`已发送到侧聊 ${sideChatId}（回执 ${outcome.requestId}）。`)
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setNote(`发送到侧聊 ${sideChatId} 结果未知（网络或超时）——请先单独回看核对，勿直接重发。`)
      } else {
        setNote(`发送到侧聊 ${sideChatId} 被拒绝（${outcome.code}）。`)
      }
    } finally {
      setBusyKey(null)
    }
  }

  const runRead = async (sideChatId: string) => {
    if (busyKey !== null) return
    setBusyKey(`read:${sideChatId}`)
    try {
      const outcome = await readDesktopSideChat(sideChatId)
      if (outcome.kind === 'read') {
        setViewed({ sideChatId, execution: outcome.execution, messages: outcome.messages })
        setNote(`已读取侧聊 ${sideChatId}（共 ${String(outcome.messages.length)} 条消息）。`)
      } else if (outcome.kind === 'unknown') {
        setNote(`回看侧聊 ${sideChatId} 未完成（网络或超时）。`)
      } else {
        setNote(`回看侧聊 ${sideChatId} 被拒绝（${outcome.code}）。`)
      }
    } finally {
      setBusyKey(null)
    }
  }

  const runReturn = async (sideChatId: string) => {
    if (busyKey !== null) return
    const lastViewedAssistant = viewed?.sideChatId === sideChatId
      ? [...viewed.messages].reverse().find((m) => m.role === 'assistant')?.text ?? ''
      : ''
    const text = ((drafts[sideChatId] ?? '').trim() || lastViewedAssistant.trim())
    if (text === '') {
      setNote(`请先在侧聊 ${sideChatId} 输入框填写要带回主对话的结论，或先点击「单独回看」读取侧聊回复。`)
      return
    }
    setBusyKey(`return:${sideChatId}`)
    try {
      const outcome = await returnDesktopSideChat(sideChatId, text)
      if (outcome.kind === 'accepted') {
        setDrafts((prev) => ({ ...prev, [sideChatId]: '' }))
        setNote(`已从侧聊 ${sideChatId} 带回主对话（主会话回执 ${outcome.mainRequestId}）。`)
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setNote(`带回主对话结果未确认（${outcome.code}）——主对话可能已收到，请核对主会话消息，切勿直接重发。`)
      } else {
        setNote(`带回主对话被拒绝（${outcome.code}）。`)
      }
    } finally {
      setBusyKey(null)
    }
  }

  return <section className="side-chats-section" aria-label="侧聊">
    <details className="session-drawer" open={sideChats.items.length > 0}>
      <summary><strong>侧聊（{sideChats.items.length}）</strong></summary>
      <div className="session-drawer-body">
        {sideChats.items.length === 0
          ? <p className="control-note" role="status">当前没有侧聊。</p>
          : <ul>{sideChats.items.map((chat) => <li key={chat.sideChatId}>
            <span className="control-item-text">{chat.sideChatId}</span>
            <span className="control-item-badge">{chat.execution === 'executing' ? '执行中' : chat.execution === 'idle' ? '空闲' : '状态未读'}</span>
            <span className="tool-result-note">派生自 {chat.sessionId}{chat.atSeq === null ? '（整段前缀）' : `（锚点 ${String(chat.atSeq)}）`}</span>
            <input
              type="text"
              aria-label={`侧聊输入 ${chat.sideChatId}`}
              placeholder="输入发送到侧聊或带回主对话的内容…"
              value={drafts[chat.sideChatId] ?? ''}
              onChange={(event) => {
                const value = event.target.value
                setDrafts((prev) => ({ ...prev, [chat.sideChatId]: value }))
              }}
            />
            <button type="button" className="text-button" aria-label={`发送到侧聊 ${chat.sideChatId}`} disabled={busyKey !== null} onClick={() => { void runSend(chat.sideChatId) }}>发送到侧聊</button>
            <button type="button" className="text-button" aria-label={`带回主对话 ${chat.sideChatId}`} disabled={busyKey !== null} onClick={() => { void runReturn(chat.sideChatId) }}>带回主对话</button>
            <button type="button" className="text-button" aria-label={`单独回看 ${chat.sideChatId}`} disabled={busyKey !== null} onClick={() => { void runRead(chat.sideChatId) }}>单独回看</button>
          </li>)}</ul>}
        {viewed !== null
          ? <div className="side-chat-transcript" aria-label={`侧聊回看 ${viewed.sideChatId}`}>
            <strong>侧聊 {viewed.sideChatId} 消息记录（{viewed.messages.length}）</strong>
            {viewed.messages.length === 0
              ? <p className="control-note">该侧聊尚无消息。</p>
              : <ul>{viewed.messages.map((msg, idx) => <li key={idx}><strong>{msg.role === 'user' ? '你' : 'Sage'}：</strong>{msg.text}</li>)}</ul>}
          </div>
          : null}
        <button type="button" className="text-button" aria-label="新建侧聊" disabled={busyKey !== null} onClick={() => { void runCreate() }}>新建侧聊（派生主对话）</button>
        {note !== '' ? <p className="control-note" role="status">{note}</p> : null}
      </div>
    </details>
  </section>
}

/**
 * The cold-archive rail: cold runs, message anchors and the per-request input selections.
 *
 * Everything here is a read the user explicitly asks for. Nothing is fetched on mount, because
 * a background read would make an unasked question look answered. Each action keeps its own
 * busy key so one slow read cannot disable another, and every non-`read` answer keeps the
 * service's code on screen — `runs: []` is only "no runs" under `kind: 'read'`.
 */
function SessionArchiveSection({
  runs, anchors, selected, onReadRuns, onMoreRuns, onReadDetail, onReadAnchors, onLocate, onSelect, onClear,
}: {
  readonly runs: DesktopRunOutcome | null
  readonly anchors: DesktopAnchorOutcome | null
  readonly selected: readonly DesktopSelectedRef[]
  readonly onReadRuns?: () => Promise<DesktopRunOutcome>
  readonly onMoreRuns?: (beforeSeq: number) => Promise<DesktopRunOutcome>
  readonly onReadDetail?: (runSeq: number) => Promise<DesktopRunDetail>
  readonly onReadAnchors?: () => Promise<DesktopAnchorOutcome>
  readonly onLocate?: (runSeq: number) => Promise<DesktopAnchorLocateOutcome>
  readonly onSelect?: (kind: 'skill' | 'plugin', ref: string) => Promise<DesktopSelectionOutcome>
  readonly onClear?: (kind: 'skill' | 'plugin', ref?: string) => Promise<DesktopSelectionOutcome>
}): ReactNode {
  const [busy, setBusy] = useState<string | null>(null)
  const [detail, setDetail] = useState<DesktopRunDetail | null>(null)
  const [located, setLocated] = useState<DesktopAnchorLocateOutcome | null>(null)
  const [note, setNote] = useState('')
  // The reads live here rather than in the page: a history/anchor answer is this section's own
  // fact, and hoisting it would make the page re-render every other pane on each keystroke of
  // a pagination cursor.
  const [runState, setRunState] = useState<DesktopRunOutcome | null>(runs)
  const [anchorState, setAnchorState] = useState<DesktopAnchorOutcome | null>(anchors)

  const guarded = async (key: string, run: () => Promise<void>) => {
    if (busy !== null) return
    setBusy(key)
    setNote('')
    try {
      await run()
    } finally {
      setBusy(null)
    }
  }

  const readRuns = () => guarded('runs', async () => {
    if (onReadRuns === undefined) return
    const outcome = await onReadRuns()
    setRunState(outcome)
    if (outcome.kind === 'unknown') setNote('历史运行读取未完成（网络或超时）——这不表示没有历史。')
  })

  const moreRuns = (beforeSeq: number) => guarded('more', async () => {
    if (onMoreRuns === undefined) return
    const outcome = await onMoreRuns(beforeSeq)
    // A stale cursor is a determinate answer about the page, not a permanent failure: the
    // recovery is to re-read from the top, which the button below offers.
    if (outcome.kind === 'refused' && outcome.code === 'history-cursor-stale') {
      setNote('这个游标已过期（会话在翻页期间前进过）——请重新从头读取。')
      return
    }
    if (outcome.kind === 'unknown') setNote('继续读取未完成（网络或超时）。')
    // Append the older page; the cursor and hasMore come from the newest answer.
    if (outcome.kind === 'read' && runState !== null && runState.kind === 'read') {
      setRunState({ ...outcome, runs: [...runState.runs, ...outcome.runs] })
    } else {
      setRunState(outcome)
    }
  })

  const readDetail = (runSeq: number) => guarded(`detail:${String(runSeq)}`, async () => {
    if (onReadDetail === undefined) return
    setDetail(await onReadDetail(runSeq))
  })

  const readAnchors = () => guarded('anchors', async () => {
    if (onReadAnchors === undefined) return
    const outcome = await onReadAnchors()
    setAnchorState(outcome)
    if (outcome.kind === 'unknown') setNote('锚点读取未完成（网络或超时）。')
  })

  const locate = (runSeq: number) => guarded(`locate:${String(runSeq)}`, async () => {
    if (onLocate === undefined) return
    setLocated(await onLocate(runSeq))
  })

  const toggleSelection = (kind: 'skill' | 'plugin', ref: string) => guarded(`sel:${ref}`, async () => {
    const already = selected.some((entry) => entry.kind === kind && entry.ref === ref)
    const outcome = already
      ? await onClear?.(kind, ref)
      : await onSelect?.(kind, ref)
    if (outcome === undefined) return
    if (outcome.kind === 'unknown') setNote('选择未确认（网络或超时）——以服务快照为准。')
    else if (outcome.kind === 'refused') setNote(`选择被拒绝（${outcome.code}）。`)
  })

  const archiveOpen = runState !== null || anchorState !== null || selected.length > 0 || detail !== null
  return <section className="session-archive-section" aria-label="会话档案">
    <details className="session-drawer" open={archiveOpen}>
      <summary><strong>会话档案</strong></summary>
      <div className="session-drawer-body">
        <div className="archive-group">
          <div className="archive-head">
            <span>历史运行</span>
            <button type="button" className="text-button" aria-label="读取历史运行"
              disabled={busy !== null || onReadRuns === undefined} onClick={() => { void readRuns() }}>
              {busy === 'runs' ? '读取中…' : '读取历史运行'}
            </button>
          </div>
          {runs === null
            ? <p className="control-note">尚未读取——历史需要显式读取，不在此处断言有没有。</p>
            : runs.kind === 'read'
              ? (runs.runs.length === 0
                ? <p className="control-note" role="status">没有历史运行。</p>
                : <>
                  <ul className="archive-runs">{runs.runs.map((run) => <li key={run.runSeq}>
                    <span className="control-item-text">运行 @{String(run.runSeq)}</span>
                    <span className="control-item-badge">{run.provider !== null && run.model !== null ? `${run.provider}/${run.model}` : '未记录请求头模型'}</span>
                    <span className="tool-result-note">{run.endReason ?? (run.endSeq === null ? '进行中' : '已结束')} · {String(run.messages)} 条</span>
                    <button type="button" className="text-button" aria-label={`展开详情 运行 @${String(run.runSeq)}`}
                      disabled={busy !== null || onReadDetail === undefined}
                      onClick={() => { void readDetail(run.runSeq) }}>展开详情</button>
                  </li>)}</ul>
                  {runs.hasMore
                    ? <button type="button" className="text-button" aria-label="加载更早运行"
                      disabled={busy !== null || runs.nextBeforeSeq === null || onMoreRuns === undefined}
                      onClick={() => { if (runs.nextBeforeSeq !== null) void moreRuns(runs.nextBeforeSeq) }}>加载更早运行</button>
                    : null}
                </>)
              : runs.kind === 'no-session'
                ? <p className="control-note" role="status">当前事项还没有会话。</p>
                : runs.kind === 'unknown'
                  ? <p className="control-note" role="status">读取未完成——历史未核验。</p>
                  : <p className="control-note" role="status">历史读取被拒绝（{runs.code}）——不据此断言没有历史。</p>}
        </div>

        {detail !== null
          ? <div className="archive-group">
            <div className="archive-head"><span>运行详情</span></div>
            <RunDetailBody detail={detail} />
          </div>
          : null}

        <div className="archive-group">
          <div className="archive-head">
            <span>消息锚点</span>
            <button type="button" className="text-button" aria-label="读取锚点"
              disabled={busy !== null || onReadAnchors === undefined} onClick={() => { void readAnchors() }}>
              {busy === 'anchors' ? '读取中…' : '读取锚点'}
            </button>
          </div>
          {anchors === null
            ? <p className="control-note">尚未读取。</p>
            : anchors.kind === 'read'
              ? (anchors.anchors.length === 0
                ? <p className="control-note" role="status">没有锚点。</p>
                : <ul className="archive-anchors">{anchors.anchors.map((anchor) => <li key={anchor.runSeq}>
                  <span className="control-item-text">运行 @{String(anchor.runSeq)}{anchor.turn === null ? '' : `·第 ${String(anchor.turn)} 轮`}</span>
                  {anchor.promptPreview !== null ? <span className="tool-result-note">{anchor.promptPreview}</span> : null}
                  <button type="button" className="text-button" aria-label={`定位 运行 @${String(anchor.runSeq)}`}
                    disabled={busy !== null || onLocate === undefined}
                    onClick={() => { void locate(anchor.runSeq) }}>定位到此轮消息</button>
                </li>)}</ul>)
              : anchors.kind === 'no-session'
                ? <p className="control-note" role="status">当前事项还没有会话。</p>
                : anchors.kind === 'unknown'
                  ? <p className="control-note" role="status">读取未完成——锚点未核验。</p>
                  : <p className="control-note" role="status">锚点不可用（{'code' in anchors ? anchors.code : 'unknown'}）——不据此断言没有锚点。</p>}
          {located !== null
            ? <p className="control-note" role="status">{located.kind === 'located'
              ? `已定位到运行 @${String(located.runSeq)}${located.turn === null ? '' : `·第 ${String(located.turn)} 轮`}${located.promptPreview === null ? '' : `：${located.promptPreview}`}`
              : located.kind === 'missing' ? `该运行读不到（${located.code}）——列表保持原样。`
                : located.kind === 'no-session' ? '当前事项还没有会话。'
                  : located.kind === 'unknown' ? '定位未完成（网络或超时）。'
                    : `定位被拒绝（${located.code}）。`}</p>
            : null}
        </div>

        <div className="archive-group">
          <div className="archive-head"><span>本次请求的技能与插件</span></div>
          <p className="control-note">选择只是随下一次发送携带的引用，不是启用，也不代表能力可用。</p>
          {selected.length === 0
            ? <p className="control-note" role="status">当前没有已选引用。</p>
            : <ul className="archive-selected">{selected.map((entry) => <li key={`${entry.kind}:${entry.ref}`}>
              <span className="control-item-text">{entry.kind === 'skill' ? '技能' : '插件'} · {entry.ref}</span>
              <button type="button" className="text-button" aria-label={`清除引用 ${entry.ref}`}
                disabled={busy !== null || onClear === undefined}
                onClick={() => { void toggleSelection(entry.kind, entry.ref) }}>清除</button>
            </li>)}</ul>}
        </div>

        {note !== '' ? <p className="control-note" role="status">{note}</p> : null}
      </div>
    </details>
  </section>
}

function RunDetailBody({ detail }: { readonly detail: DesktopRunDetail }): ReactNode {
  if (detail.kind === 'read') {
    return <>
      <p className="tool-result-note">运行 @{String(detail.runSeq)} · {detail.provider !== null && detail.model !== null ? `${detail.provider}/${detail.model}` : '未记录请求头模型'}
        {detail.retries === null ? '' : ` · 重试 ${String(detail.retries)} 次`}</p>
      {detail.errorCode !== null
        ? <p className="control-note" role="status">本轮失败（{detail.errorCode}）{detail.errorMessage === null ? '' : `：${detail.errorMessage}`}</p>
        : null}
      {detail.userTexts.length === 0
        ? <p className="control-note" role="status">该运行没有记录用户输入。</p>
        : <ol className="archive-user-texts">{detail.userTexts.map((text, index) => <li key={index}>{text}</li>)}</ol>}
      {detail.outputPreview !== null
        ? <pre className="archive-output">{detail.outputPreview}{detail.outputTruncated ? '\n…（已截断）' : ''}</pre>
        : null}
      {detail.clarifications.length === 0 ? null : <ul className="archive-clarifications">
        {detail.clarifications.map((item, index) => <li key={index}>
          <span className="control-item-text">{item.question}</span>
          <span className="tool-result-note">{item.answered ? `已回答：${item.selected.join('、') || item.custom || '（空）'}` : '未回答'}</span>
        </li>)}
      </ul>}
    </>
  }
  if (detail.kind === 'missing') return <p className="control-note" role="status">该运行读不到（{detail.code}）。</p>
  if (detail.kind === 'no-session') return <p className="control-note" role="status">当前事项还没有会话。</p>
  if (detail.kind === 'unknown') return <p className="control-note" role="status">读取未完成——详情未核验。</p>
  return <p className="control-note" role="status">详情读取被拒绝（{detail.code}）。</p>
}

const DESKTOP_LICENSE_AUTH_PATTERN = /\b(?:403|permission|forbidden|license|subscription|seat|entitlement|plan)\b|许可证|权限|订阅|席位/iu

/** ADR-0409 (QDR.S12): map canonical base LLM failure codes (`QUOTA`, `ACCOUNT_QUOTA`,
 *  `RATE_LIMIT`, `AUTH`, `INVALID_CREDENTIAL`, `SERVER`) to user-readable explanations on the default
 *  desktop without touching `src/product/app/turn-failure.ts` (which is sealed in `HOST_LIB_FILES`). */
export function explainDesktopTurnFailure(error: { readonly code: string, readonly message: string } | undefined): {
  readonly kind: string
  readonly label: string
  readonly summary: string
  readonly nextStep: string | null
} {
  if (error !== undefined) {
    if (error.code === 'QUOTA' || error.code === 'ACCOUNT_QUOTA') {
      return {
        kind: 'quota',
        label: '配额耗尽',
        summary: '当前模型服务商报告配额或余额不足，这一轮没有完成。',
        nextStep: '到模型设置里切换到其他可用模型，或在服务商侧补充额度后再发送。',
      }
    }
    if (error.code === 'RATE_LIMIT') {
      return {
        kind: 'throttled',
        label: '请求受限',
        summary: '模型服务触发请求频率限制，这一轮没有完成。',
        nextStep: '稍后重新发送，或切换到其他模型路由。',
      }
    }
    if (error.code === 'AUTH') {
      if (DESKTOP_LICENSE_AUTH_PATTERN.test(error.message)) {
        return {
          kind: 'license',
          label: '许可证不可用',
          summary: '模型服务拒绝了当前账号或席位的访问权限（HTTP 403 / 权限受限），这一轮没有完成。',
          nextStep: '在设置中核对当前账号授权，或切换到有权限的模型路由。',
        }
      }
      return {
        kind: 'credential',
        label: '缺少凭证',
        summary: '这次调用提供的凭证未被模型服务接受，这一轮没有完成。',
        nextStep: '到设置的模型配置里核对凭证后重新发送。',
      }
    }
    if (error.code === 'INVALID_CREDENTIAL' || error.code === 'ACCOUNT_SIGN_IN_REQUIRED' || error.code === 'ACCOUNT_TOKEN_INVALID') {
      return {
        kind: 'credential',
        label: '缺少凭证',
        summary: '这次调用没有可用的有效凭证，请求没有发出去。',
        nextStep: '到设置的模型配置里补上凭证后重新发送。',
      }
    }
    if (error.code === 'SERVER') {
      return {
        kind: 'model-unavailable',
        label: '模型不可用',
        summary: '当前模型暂时无法响应，这一轮没有完成。',
        nextStep: '换一个模型，或稍后重新发送。',
      }
    }
  }
  return explainTurnFailure(error)
}

function turnFailureLabel(error: { readonly code: string, readonly message: string } | undefined): string {
  return explainDesktopTurnFailure(error).label
}
function turnFailureSummary(error: { readonly code: string, readonly message: string } | undefined): string {
  const explained = explainDesktopTurnFailure(error)
  return explained.nextStep === null ? explained.summary : `${explained.summary} ${explained.nextStep}`
}
function turnFailureRaw(error: { readonly code: string, readonly message: string } | undefined): string {
  return rawTurnFailureLine(error) ?? ''
}


function UserMessageItem({
  text,
  messageRef,
  initialRecord = null,
  workspacePath,
  onChanged,
}: {
  readonly text: string
  readonly messageRef: string | null
  readonly initialRecord?: DesktopSessionEditRecord | null
  readonly workspacePath?: string
  readonly onChanged?: () => void
}): ReactNode {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(text)
  const [busy, setBusy] = useState(false)
  const [record, setRecord] = useState<DesktopSessionEditRecord | null>(initialRecord)
  const [latestVersion, setLatestVersion] = useState<DesktopSessionEditVersion | null>(() =>
    initialRecord === null
      ? null
      : initialRecord.versions.find((x) => x.version === initialRecord.activeVersion) ?? initialRecord.versions[initialRecord.versions.length - 1] ?? null)
  const [note, setNote] = useState('')

  const runSave = async () => {
    if (busy || messageRef === null) return
    const trimmed = draft.trim()
    if (trimmed === '') {
      setNote('编辑内容不能为空。')
      return
    }
    setBusy(true)
    try {
      const outcome = await saveDesktopSessionEdit(messageRef, trimmed)
      if (outcome.kind === 'saved') {
        setRecord(outcome.record)
        const v = outcome.record.versions.find((x) => x.version === outcome.record.activeVersion) ?? outcome.record.versions[outcome.record.versions.length - 1] ?? null
        setLatestVersion(v)
        setEditing(false)
        setNote(`已保存编辑版本 v${String(outcome.record.activeVersion)}（原消息保持不变）。`)
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setNote('保存编辑版本未完成（网络或超时）。')
      } else {
        setNote(`保存编辑版本被拒绝（${outcome.code}）。`)
      }
    } finally {
      setBusy(false)
    }
  }

  const runResend = async () => {
    if (busy || record === null) return
    setBusy(true)
    try {
      const outcome = await resendDesktopSessionEdit(record.editId, workspacePath)
      if (outcome.kind === 'recorded') {
        setLatestVersion(outcome.version)
        if (outcome.version.submission === 'accepted' || outcome.version.submission === 'effective') {
          setNote(`编辑版本 v${String(outcome.version.version)} 已重发（回执 ${outcome.version.requestId}）。`)
        } else if (outcome.version.submission === 'unknown') {
          setNote(`编辑版本 v${String(outcome.version.version)} 重发结果未知（${outcome.version.code ?? 'unknown'}）——请先点击「核对重发状态」，切勿直接重发。`)
        } else {
          setNote(`编辑版本 v${String(outcome.version.version)} 状态：${outcome.version.submission}。`)
        }
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setNote('重发请求结果未知（网络或超时）——请先点击「核对重发状态」。')
      } else {
        setNote(`重发编辑版本被拒绝（${outcome.code}）。`)
      }
    } finally {
      setBusy(false)
    }
  }

  const runVerify = async () => {
    if (busy || record === null) return
    setBusy(true)
    try {
      const outcome = await verifyDesktopSessionEdit(record.editId)
      if (outcome.kind === 'checked') {
        setLatestVersion(outcome.version)
        setNote(`核对完成：版本 v${String(outcome.version.version)} 状态为 ${outcome.version.submission}${outcome.code === null ? '' : `（${outcome.code}）`}`)
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setNote('核对未完成（网络或超时）。')
      } else {
        setNote(`核对被拒绝（${outcome.code}）。`)
      }
    } finally {
      setBusy(false)
    }
  }

  return <div className="user-message">
    <span>{text}</span>
    {messageRef !== null && !editing
      ? <button type="button" className="text-button" aria-label={`编辑消息 ${messageRef}`} disabled={busy} onClick={() => { setDraft(latestVersion?.text ?? text); setEditing(true) }}>编辑</button>
      : null}
    {editing
      ? <div className="user-message-edit" aria-label={`编辑消息面板 ${messageRef ?? ''}`}>
        <input
          type="text"
          aria-label={`编辑消息输入 ${messageRef ?? ''}`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="button" className="text-button" aria-label={`保存消息编辑 ${messageRef ?? ''}`} disabled={busy} onClick={() => { void runSave() }}>保存版本</button>
        <button type="button" className="text-button" aria-label={`取消消息编辑 ${messageRef ?? ''}`} disabled={busy} onClick={() => setEditing(false)}>取消</button>
      </div>
      : null}
    {record !== null
      ? <div className="user-message-versions" aria-label={`消息编辑版本 ${record.editId}`}>
        <span className="control-item-badge">版本 v{String(latestVersion?.version ?? record.activeVersion)} · {latestVersion?.submission ?? 'unsent'}</span>
        {latestVersion?.submission !== 'unknown'
          ? <button type="button" className="text-button" aria-label={`重发编辑版本 ${record.editId}`} disabled={busy} onClick={() => { void runResend() }}>重发此版本</button>
          : null}
        <button type="button" className="text-button" aria-label={`核对编辑版本 ${record.editId}`} disabled={busy} onClick={() => { void runVerify() }}>核对重发状态</button>
      </div>
      : null}
    {note !== '' ? <p className="control-note" role="status">{note}</p> : null}
  </div>
}

export function DesktopSessionView({
  title, execution, lastTurnEnd, paused, streamBroken, messages, messageEditableRefs, sessionEdits, replyError, streaming = null,
  turnProcess, artifacts, workspace, onArtifactOpen, onArtifactRetry, onArtifactClose, onArtifactFullscreen, onArtifactWindow,
  approvals = null, clarifications = null, modelQueue = null, pending = [], queue = { state: 'read', occurrences: [] },
  terminal = null, toolResults = null, sideChats = null, matterRef, onSideChatChanged,
  onApprovalAnswer, onApprovalWithdraw, onClarificationAnswer, onPendingChange, onQueueChange, onVerifyQueue, onTerminalRead,
  runs = null, anchors = null, selectedInputs = [], onReadRuns, onMoreRuns, onReadRunDetail,
  onReadAnchors, onLocateAnchor, onSelectInput, onClearInput,
  onObserve, observeBusy, observeNote, onOpenExternal, onSuggest,
}: DesktopSessionViewProps): ReactNode {
  // ADR-0309 + WP-3e: the four-section right rail is open by default on wide viewports and collapses
  // into a drawer when the viewport is narrow (≤950px); the header button toggles it at any width.
  const [railClosed, setRailClosed] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      && window.matchMedia('(max-width: 950px)').matches)
  const [replyMenuOpen, setReplyMenuOpen] = useState(false)
  const [replyNote, setReplyNote] = useState('')
  const [feedbackRequestId, setFeedbackRequestId] = useState<string | null>(null)
  const [anchorOpen, setAnchorOpen] = useState(false)
  const [anchorPreviewOutcome, setAnchorPreviewOutcome] = useState<DesktopAnchorOutcome | null>(anchors)
  const [anchorLocated, setAnchorLocated] = useState<DesktopAnchorLocateOutcome | null>(null)
  useEffect(() => {
    if (anchors !== null) setAnchorPreviewOutcome(anchors)
  }, [anchors])
  useEffect(() => {
    if (!anchorOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      setAnchorOpen(false)
    }
    const closeOnComposerPointer = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('.home-composer, .composer')) {
        setAnchorOpen(false)
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    document.addEventListener('pointerdown', closeOnComposerPointer)
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      document.removeEventListener('pointerdown', closeOnComposerPointer)
    }
  }, [anchorOpen])
  const toggleAnchorPreview = () => {
    if (anchorOpen) {
      setAnchorOpen(false)
      return
    }
    setAnchorOpen(true)
    if (anchorPreviewOutcome === null && onReadAnchors !== undefined) {
      void onReadAnchors().then((outcome) => setAnchorPreviewOutcome(outcome))
    }
  }
  const locateFromPreview = (runSeq: number) => {
    if (onLocateAnchor === undefined) return
    void onLocateAnchor(runSeq).then((outcome) => setAnchorLocated(outcome))
  }
  const runningWrite = execution === 'executing'
    ? turnProcess?.fileWrites.find((item) => item.state === 'running')
    : undefined
  const railVisible = !railClosed
  // ADR-0298: the viewport follows the output while it grows, as the observed product does.
  const scroller = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const node = scroller.current
    if (node === null || streaming === null || readGeneralToggle('新消息保持在阅读起点', false)) return
    node.scrollTop = node.scrollHeight
  }, [streaming])
  const state = paused ? 'paused'
    : streamBroken ? 'interrupted'
      : execution === 'executing' ? 'executing'
        : lastTurnEnd === 'error' ? 'error'
          : lastTurnEnd !== null ? 'ended' : 'idle'
  const label = {
    paused: '已暂停',
    interrupted: '连接中断',
    executing: '正在执行',
    error: '回合失败',
    ended: '本轮已结束',
    idle: '待命',
  }[state]
  const lastAssistantIndex = (() => {
    for (let idx = messages.length - 1; idx >= 0; idx -= 1) {
      if (messages[idx]?.role === 'assistant') return idx
    }
    return -1
  })()
  const showCompletedReplyActions = execution === 'idle' && !paused && !streamBroken
    && (lastTurnEnd === 'completed' || (lastTurnEnd === null && lastAssistantIndex >= 0))
  const lastUserPrompt = [...messages].reverse().find((item) => item.role === 'user')?.text ?? null
  const lastAssistantText = lastAssistantIndex >= 0 ? messages[lastAssistantIndex]?.text ?? null : null
  const latestAnchor: DesktopAnchor | null = anchorPreviewOutcome?.kind === 'read' && anchorPreviewOutcome.anchors.length > 0
    ? anchorPreviewOutcome.anchors[0] ?? null
    : null

  return <section className="session-page" aria-label="当前会话" data-rail={railVisible ? 'open' : 'closed'}>
    <header className="session-header">
      <strong>{title}</strong>
      <span className="session-state" data-session-state={state} role="status">{label}</span>
      {messages.length > 0
        ? <div className="message-anchor-wrap">
          <button type="button" className="text-button message-anchor" aria-label="预览最后一轮消息"
            aria-expanded={anchorOpen} aria-controls={anchorOpen ? 'message-anchor-preview' : undefined}
            onClick={toggleAnchorPreview}>━</button>
          {anchorOpen
            ? <div id="message-anchor-preview" className="anchor-popover" role="dialog" aria-label="会话锚点内容预览">
              <strong>{latestAnchor?.promptPreview ?? lastUserPrompt ?? title}</strong>
              <p>{lastAssistantText ?? '当前回合尚无助手回复摘要。'}</p>
              {latestAnchor !== null && onLocateAnchor !== undefined
                ? <button type="button" className="text-button" aria-label="定位到最后一轮消息"
                  onClick={() => locateFromPreview(latestAnchor.runSeq)}>定位到此轮消息</button>
                : null}
              {anchorLocated !== null && anchorLocated.kind === 'located'
                ? <small className="control-note" role="status">{`已定位到运行 @${String(anchorLocated.runSeq)}`}</small>
                : null}
              <button type="button" className="text-button" aria-label="收起锚点预览" onClick={() => setAnchorOpen(false)}>收起预览</button>
            </div>
            : null}
        </div>
        : null}
      <button type="button" className="text-button side-panel-toggle" aria-label="侧面板"
        aria-pressed={railVisible} onClick={() => setRailClosed((value) => !value)}>侧面板</button>
    </header>
    <div className={`session-layout${artifacts !== undefined && (artifacts.preview.state === 'opening' || artifacts.preview.state === 'ready') ? ' preview-open' : ''}`}>
      <div className="conversation">
        {approvals !== null
          ? <ApprovalsSection approvals={approvals}
            {...(onApprovalAnswer === undefined ? {} : { onAnswer: onApprovalAnswer })}
            {...(onApprovalWithdraw === undefined ? {} : { onWithdraw: onApprovalWithdraw })} />
          : null}
        {clarifications !== null
          ? <ClarificationsSection clarifications={clarifications}
            {...(onClarificationAnswer === undefined ? {} : { onAnswer: onClarificationAnswer })} />
          : null}
        {modelQueue !== null
          ? <ModelQueueCard queue={modelQueue} {...(onVerifyQueue === undefined ? {} : { onVerify: onVerifyQueue })} />
          : null}
        <div className="message-scroll" role="region" aria-label="会话消息" tabIndex={0} ref={scroller}>
          {/* QDR.S12: the failure belongs to the transcript, not to the page chrome — it shares the
              same padding and scrolls with the messages. Before 2026-10-27 it sat outside and touched
              the window edge. */}
          {lastTurnEnd === 'error'
            ? <p className="turn-failure-note" role="alert" data-turn-failure="named">
              <span className="turn-failure-label">{turnFailureLabel(replyError)}</span>
              <span className="turn-failure-summary">{turnFailureSummary(replyError)}</span>
              <span className="turn-failure-raw">{turnFailureRaw(replyError)}</span>
            </p>
            : null}
          {messages.length === 0 ? <p className="session-empty">当前会话尚无可读消息</p>
            : messages.map((message, index) => message.role === 'user'
              ? <UserMessageItem
                key={index}
                text={message.text}
                messageRef={messageEditableRefs?.[index] ?? null}
                initialRecord={messageEditableRefs?.[index] != null ? (sessionEdits?.find((r) => r.messageRef === messageEditableRefs[index]) ?? null) : null}
                {...(workspace === undefined ? {} : { workspacePath: workspace.path })}
                {...(onSideChatChanged === undefined ? {} : { onChanged: onSideChatChanged })}
              />
              : <div className="assistant-message" key={index}>
                <div className="assistant-heading"><strong>Sage</strong></div>
                <div className="reply-body"><MarkdownText text={message.text} {...(onOpenExternal === undefined ? {} : { onOpenExternal })} /></div>
                {showCompletedReplyActions && index === lastAssistantIndex
                  ? <>
                    <div className="reply-actions" role="group" aria-label="回复操作">
                      <button type="button" className="icon-button" aria-label="复制回复"
                        onClick={() => {
                          const writeText = typeof navigator !== 'undefined' ? navigator.clipboard?.writeText : undefined
                          if (typeof writeText === 'function') {
                            void writeText.call(navigator.clipboard, message.text).then(
                              () => setReplyNote('已复制回复内容到剪贴板。'),
                              () => setReplyNote('回复复制入口已记录；剪贴板写入未授权。'),
                            )
                          } else {
                            setReplyNote('回复复制入口已记录；本环境未提供系统剪贴板写入接口。')
                          }
                        }}><Icon name="file" size={14} /></button>
                      <button type="button" className="icon-button" aria-label="评价回复"
                        onClick={() => setReplyNote('评价回复尚未接通服务写路径。')}>♧</button>
                      <button type="button" className="icon-button" aria-label="从回复分支"
                        onClick={() => setReplyNote('从回复分支尚未接通。')}>⑂</button>
                      <div className="reply-more-wrap">
                        <button type="button" className="icon-button" aria-label="更多回复操作"
                          aria-expanded={replyMenuOpen}
                          onClick={() => setReplyMenuOpen((value) => !value)}>⋯</button>
                        {replyMenuOpen
                          ? <div className="small-menu reply-more-menu" role="menu" aria-label="更多回复操作菜单">
                            <button type="button" role="menuitem" onClick={() => { setReplyMenuOpen(false); setReplyNote('回复操作 · 待采集') }}>回复操作 · 待采集</button>
                            <button type="button" role="menuitem" onClick={() => {
                              setReplyMenuOpen(false)
                              void submitDesktopFeedback({ text: `反馈回复：${message.text.slice(0, 120) || '空回复'}` }).then((outcome) => {
                                if (outcome.kind === 'accepted') {
                                  setFeedbackRequestId(outcome.requestId)
                                  setReplyNote(`已提交回复反馈（回执 ${outcome.requestId}）。`)
                                } else if (outcome.kind === 'unavailable') {
                                  setReplyNote(`反馈服务未就绪（${outcome.code}）——未提交任何内容。`)
                                } else if (outcome.kind === 'unknown') {
                                  setFeedbackRequestId(outcome.requestId)
                                  setReplyNote(`反馈提交结果未知（${outcome.code ?? 'unknown'}）——请核对回执，勿重复提交。`)
                                } else {
                                  setReplyNote(`反馈被拒绝（${outcome.code}）。`)
                                }
                              })
                            }}>反馈此回复</button>
                          </div>
                          : null}
                      </div>
                    </div>
                    {replyNote !== '' ? <p className="control-note" role="status">{replyNote}
                      {feedbackRequestId !== null
                        ? <button type="button" className="text-button" aria-label="核对反馈回执" onClick={() => {
                          void verifyDesktopFeedback(feedbackRequestId).then((v) => {
                            if (v.kind === 'accepted') setReplyNote(`反馈回执已核实（${v.requestId}）。`)
                            else if (v.kind === 'refused') setReplyNote(`反馈回执核对：${v.code}。`)
                            else setReplyNote(`反馈回执状态：${v.kind}。`)
                          })
                        }}>核对反馈回执</button>
                        : null}
                    </p> : null}
                    {readGeneralToggle('提示建议', true) ? <div className="suggestion-chips" role="group" aria-label="后续建议">
                      {['按计划创建页面', '进一步明确设计', '查看示例产物'].map((chip) => (
                        <button key={chip} type="button" className="text-button suggestion-chip"
                          aria-label={`建议 ${chip}`}
                          onClick={() => {
                            if (onSuggest !== undefined) onSuggest(chip)
                            else setReplyNote(`已选择建议：${chip}`)
                          }}>
                          <span>{chip}</span><Icon name="arrow" size={12} />
                        </button>
                      ))}
                    </div> : null}
                  </>
                  : null}
              </div>)}
          {runningWrite !== undefined ? <LiveProcessRow item={runningWrite} key={runningWrite.file ?? runningWrite.name} /> : null}
          {streaming !== null && streaming !== ''
            ? <div className="assistant-message streaming-message" aria-label="正在生成">
              <div className="assistant-heading"><strong>Sage</strong></div>
              <div className="reply-body"><MarkdownText text={streaming} {...(onOpenExternal === undefined ? {} : { onOpenExternal })} /></div>
            </div>
            : null}
          {turnProcess !== undefined && (lastTurnEnd !== null || (execution === 'executing' && (turnProcess.fileWrites.length > 0 || turnProcess.iterations !== null)))
            ? <TurnProcessFooter lastTurnEnd={lastTurnEnd} turnProcess={turnProcess} />
            : null}
        </div>
        {toolResults !== null
          ? <ToolResultsSection toolResults={toolResults} {...(onArtifactOpen === undefined ? {} : { onArtifactOpen })} />
          : null}
        {sideChats !== null ? <SideChatsSection sideChats={sideChats} {...(matterRef === undefined ? {} : { matterRef })} {...(onSideChatChanged === undefined ? {} : { onChanged: onSideChatChanged })} /> : null}
        <ControlItemList label="待继续输入"
          items={pending.map((item) => ({
            id: item.itemId, text: item.text,
            badge: { pending: '待继续', dispatching: '派发中', submitted: '已提交', consumed: '已消费' }[item.state],
            editable: item.editable,
          }))}
          {...(onPendingChange === undefined ? {} : {
            onEdit: (itemId: string, text: string) => onPendingChange({ kind: 'edit', itemId, text }),
            onRemove: (itemId: string) => onPendingChange({ kind: 'remove', itemId }),
          })}
        />
        <ControlItemList label="队列"
          items={queue.occurrences.map((occurrence) => ({
            id: occurrence.queueItemId, text: occurrence.preview,
            badge: { queued: '排队', steering: '插队', context: '上下文' }[occurrence.position],
            editable: occurrence.position === 'queued',
            ...(occurrence.position === 'queued' ? {} : { lockNote: '已进入处理，不可修改——以服务快照为准。' }),
          }))}
          {...(onQueueChange === undefined ? {} : {
            onEdit: (itemId: string, text: string) => onQueueChange({ kind: 'edit', itemId, text }),
            onRemove: (itemId: string) => onQueueChange({ kind: 'remove', itemId }),
          })}
        />
        {queue.state === 'unavailable'
          ? <p className="control-note" role="status">队列快照不可用——以服务恢复后为准。</p>
          : null}
        {terminal !== null
          ? <TerminalSection terminal={terminal} {...(onTerminalRead === undefined ? {} : { onRead: onTerminalRead })} />
          : null}
        <SessionArchiveSection
          runs={runs}
          anchors={anchors}
          selected={selectedInputs}
          {...(onReadRuns === undefined ? {} : { onReadRuns })}
          {...(onMoreRuns === undefined ? {} : { onMoreRuns })}
          {...(onReadRunDetail === undefined ? {} : { onReadDetail: onReadRunDetail })}
          {...(onReadAnchors === undefined ? {} : { onReadAnchors })}
          {...(onLocateAnchor === undefined ? {} : { onLocate: onLocateAnchor })}
          {...(onSelectInput === undefined ? {} : { onSelect: onSelectInput })}
          {...(onClearInput === undefined ? {} : { onClear: onClearInput })}
        />
      </div>
      {railVisible
        ? <ArtifactRail
          title={title}
          {...(turnProcess === undefined ? {} : { turnProcess })}
          {...(workspace === undefined ? {} : { workspace })}
          {...(artifacts === undefined ? {} : { artifacts })}
          {...(onArtifactOpen === undefined ? {} : { onArtifactOpen })}
          {...(onArtifactRetry === undefined ? {} : { onArtifactRetry })}
          {...(onArtifactClose === undefined ? {} : { onArtifactClose })}
          {...(onArtifactFullscreen === undefined ? {} : { onArtifactFullscreen })}
          {...(onArtifactWindow === undefined ? {} : { onArtifactWindow })}
          {...(onObserve === undefined ? {} : { onObserve })}
          {...(observeBusy === undefined ? {} : { observeBusy })}
          {...(observeNote === undefined ? {} : { observeNote })}
        />
        : null}
    </div>
  </section>
}
