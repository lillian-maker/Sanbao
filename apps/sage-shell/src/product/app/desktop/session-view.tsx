import { ArtifactRail, LiveProcessRow, TurnProcessFooter } from './session-artifact-rail.js'
import { distanceFromTranscriptEnd, followDecision, followTargetScrollTop, isAnchoredToEnd, isExplicitSend } from './session-scroll.js'
export { TurnProcessFooter }
import { ApprovalsSection, ClarificationsSection, ControlItemList, ModelQueueCard, ToolResultsSection } from './session-control-sections.js'
import { DeliveryAcceptanceCard } from './delivery-acceptance-card.js'
import { SessionForkMenuItem } from './session-fork-menu-item.js'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { MarkdownText } from '../markdown.js'
import type { DesktopArtifacts } from './client.js'
import { Icon } from './icons.js'
import type { DesktopApprovals, DesktopClarificationAnswer, DesktopClarifications, DesktopModelQueue, DesktopPendingItem, DesktopQueue, DesktopSideChats, DesktopTerminal, DesktopToolResults, DesktopTurnProcess } from './session.js'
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
import type { SessionControlResult } from './session-controls.js'
import {
  resendDesktopSessionEdit,
  saveDesktopSessionEdit,
  verifyDesktopSessionEdit,
  type DesktopSessionEditRecord,
  type DesktopSessionEditVersion,
} from './session-edits.js'
import { createDesktopSideChat } from './side-chats.js'
import { explainTurnFailure, rawTurnFailureLine } from '../turn-failure.js'
import { submitDesktopFeedback, verifyDesktopFeedback } from './governance.js'
import { recordRelayFailure } from './relay-hub-engine.js'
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
  readonly sessionId?: string | null // R7: fork source — a matter ref must never stand in for it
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
  readonly onArtifactOpen?: (artifactId: string) => void | Promise<unknown>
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
  readonly onSuggest?: (text: string, forceAppend?: boolean) => void
  readonly onConfigureModels?: () => void; readonly onOpenOrchestration?: () => void
}

export { TerminalSection, SideChatsSection, SessionArchiveSection } from './session-rail-sections.js'
import { SessionHeaderState } from './session-header-actions.js'

import { TerminalSection, SideChatsSection, SessionArchiveSection } from './session-rail-sections.js'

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

  const ecMatch = /^【EffectiveContext sha256:([a-f0-9]{12}) · sources:([^】]*)】\n?/u.exec(text)
  const afterEc = ecMatch !== null ? text.slice(ecMatch[0].length) : text
  const strippedLines = ecMatch !== null
    ? afterEc.split('\n').filter((line) => !/^【(?:EffectiveContext|已启用扩展技能|岗位专家 Preset|已挂载|Listing v1\.1 返工归因账本实况|Sage 跨境|Sage 头程|Sage 欧美站点|Sage 1688|Sage Outcome|Sage Better Harness|Sage Ultra Review|Sage Dreams|Sage Goal|Sage WakerFlow|Sage Insights|Sage Magpie|Sage 跨中转站|知识库「)/u.test(line.trim()))
    : []
  const displayUserText = ecMatch === null ? text : (strippedLines.join('\n').trim() !== '' ? strippedLines.join('\n').trim() : afterEc.trim())
  const ecHash = ecMatch !== null ? ecMatch[1]! : null
  const ecSources = ecMatch !== null && ecMatch[2]!.trim() !== '' ? ecMatch[2]!.split(',') : []

  return <div className="user-message">
    <span>{displayUserText}</span>
    {ecHash !== null
      ? <div className="effective-context-chip" aria-label={`有效上下文指纹 ${ecHash}`} data-context-hash={ecHash}>
        <strong>EffectiveContext</strong> · <code>sha256:{ecHash}</code> · {String(ecSources.length)} 项来源（{ecSources.slice(0, 3).join(', ')}{ecSources.length > 3 ? '…' : ''}）
      </div>
      : null}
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
  approvals = null, clarifications = null, modelQueue = null, pending = [], queue = { state: 'read', occurrences: [], reason: null },
  terminal = null, toolResults = null, sideChats = null, matterRef, sessionId = null, onSideChatChanged,
  onApprovalAnswer, onApprovalWithdraw, onClarificationAnswer, onPendingChange, onQueueChange, onVerifyQueue, onTerminalRead,
  runs = null, anchors = null, selectedInputs = [], onReadRuns, onMoreRuns, onReadRunDetail,
  onReadAnchors, onLocateAnchor, onSelectInput, onClearInput, onObserve, observeBusy, observeNote, onOpenExternal, onSuggest, onConfigureModels, onOpenOrchestration,
}: DesktopSessionViewProps): ReactNode {
  // ADR-0309 + WP-3e: the four-section right rail is open by default on wide viewports and collapses
  // into a drawer when the viewport is narrow (≤950px); the header button toggles it at any width.
  const [railClosed, setRailClosed] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      && window.matchMedia('(max-width: 950px)').matches)
  const [replyMenuOpen, setReplyMenuOpen] = useState(false)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mql = window.matchMedia('(max-width: 950px)')
    const onChange = (ev: MediaQueryListEvent) => { if (ev.matches) setRailClosed(true) }
    mql.addEventListener?.('change', onChange)
    return () => mql.removeEventListener?.('change', onChange)
  }, [])
  useEffect(() => {
    if (!replyMenuOpen) return
    const onKey = (ev: globalThis.KeyboardEvent) => {
      if (ev.key === 'Escape') { ev.preventDefault(); setReplyMenuOpen(false) }
    }
    const onPointer = (ev: PointerEvent) => {
      if (ev.target instanceof Element && !ev.target.closest('.reply-more-wrap')) setReplyMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [replyMenuOpen])
  const [replyNote, setReplyNote] = useState('')
  const [feedbackRequestId, setFeedbackRequestId] = useState<string | null>(null)
  const [anchorOpen, setAnchorOpen] = useState(false)
  const [anchorPreviewOutcome, setAnchorPreviewOutcome] = useState<DesktopAnchorOutcome | null>(anchors)
  const previousTurnEnd = useRef(lastTurnEnd)
  useEffect(() => {
    const prev = previousTurnEnd.current
    previousTurnEnd.current = lastTurnEnd
    if (prev === 'error' || lastTurnEnd !== 'error' || replyError === undefined) return
    const status = replyError.code === 'RATE_LIMIT'
      ? 429
      : replyError.code === 'SERVER'
        ? 503
        : replyError.code === 'TIMEOUT' || replyError.code === 'TRANSPORT'
          ? 'timeout'
          : null
    if (status === null) return
    const retries = modelQueue?.retries ?? []
    for (let i = retries.length - 1; i >= 0; i -= 1) {
      const r = retries[i]
      if (r !== undefined && r.failureCode === replyError.code && r.provider.trim() !== '') {
        recordRelayFailure({ provider: r.provider, status })
        break
      }
    }
  }, [lastTurnEnd, replyError, modelQueue])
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
  // The scroller is `.conversation` (the single scroll owner since Wave 141); `transcriptEnd`
  // marks the end of the transcript so following stops at the last message rather than at the
  // observation cards below it.
  const scroller = useRef<HTMLDivElement | null>(null)
  const transcriptEnd = useRef<HTMLDivElement | null>(null)
  /** The reader's intent, captured from their OWN scrolling. Growth never re-decides it. */
  const anchored = useRef(true)
  const previousRoles = useRef<string[]>(messages.map((message) => message.role))
  /** One measuring pass, one coordinate system (ADR-0437 D6). */
  const measure = (node: HTMLDivElement, end: HTMLElement): { readonly distancePx: number } => {
    const nodeRect = node.getBoundingClientRect()
    const endRect = end.getBoundingClientRect()
    return { distancePx: distanceFromTranscriptEnd({ scrollerBottom: nodeRect.bottom, transcriptEndBottom: endRect.bottom }) }
  }
  const followIfAnchored = (node: HTMLDivElement, end: HTMLElement): void => {
    const { distancePx } = measure(node, end)
    const decision = followDecision({ anchored: anchored.current, distancePx, scrollTop: node.scrollTop })
    if (decision.follow) node.scrollTop = decision.targetScrollTop
  }
  // The reader's own scroll is the only thing that changes the intent.
  useEffect(() => {
    const node = scroller.current
    if (node === null) return
    const onScroll = (): void => {
      const end = transcriptEnd.current
      if (end === null) return
      anchored.current = isAnchoredToEnd(measure(node, end).distancePx)
    }
    node.addEventListener('scroll', onScroll, { passive: true })
    return () => node.removeEventListener('scroll', onScroll)
  })
  // Growth: keep the anchored reader at the end; never pull back a reader who scrolled up.
  useEffect(() => {
    const node = scroller.current
    const end = transcriptEnd.current
    if (node === null || end === null) return
    if (streaming === null && readGeneralToggle('新消息保持在阅读起点', false)) return
    followIfAnchored(node, end)
  }, [streaming, messages.length])
  // An explicit send always follows; the toggle governs the rest of the turn.
  useEffect(() => {
    const node = scroller.current
    const end = transcriptEnd.current
    const roles = messages.map((message) => message.role)
    const sent = isExplicitSend(previousRoles.current.map((role) => ({ role })), roles.map((role) => ({ role })))
    previousRoles.current = roles
    if (node === null || end === null || !sent) return
    anchored.current = true
    node.scrollTop = followTargetScrollTop({ scrollTop: node.scrollTop, distancePx: measure(node, end).distancePx })
  }, [messages])
  // A reopened/preview-resized window keeps the reader where they were.
  useEffect(() => {
    const node = scroller.current
    const end = transcriptEnd.current
    if (node === null || end === null || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => followIfAnchored(node, end))
    observer.observe(node)
    if (end.parentElement !== null) observer.observe(end.parentElement)
    return () => observer.disconnect()
  }, [])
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
      <SessionHeaderState state={state} label={label} {...(onOpenOrchestration === undefined ? {} : { onOpenOrchestration })} />
      {messages.length > 0
        ? <div className="message-anchor-wrap">
          <button type="button" className="text-button message-anchor" aria-label="预览最后一轮消息"
            title="预览最后一轮消息"
            aria-expanded={anchorOpen} aria-controls={anchorOpen ? 'message-anchor-preview' : undefined}
            onClick={toggleAnchorPreview}><Icon name="chat" size={14} /></button>
          {anchorOpen
            ? <div id="message-anchor-preview" className="anchor-popover" role="dialog" aria-label="会话锚点内容预览">
              <strong>{(() => { const raw = latestAnchor?.promptPreview ?? lastUserPrompt ?? title; const lines = raw.split('\n').filter(l => !l.trim().startsWith('【EffectiveContext') && !l.trim().startsWith('【已启用扩展技能') && !l.trim().startsWith('【Listing v1.1') && !l.trim().startsWith('【Sage ')); const clean = (lines.join(' ').trim() || raw).slice(0, 96); return clean.length < (lines.join(' ').trim() || raw).length ? `${clean}…` : clean })()}</strong>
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
      <div className="session-main">
      <div className="session-pending" aria-label="待处理" data-session-pending="true">
        <div className="session-pending-scroll">
          {approvals !== null && (approvals.state === 'unavailable' || approvals.pending.length > 0)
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
        </div>
      </div>
      <div className="conversation" role="region" aria-label="会话消息" tabIndex={0} ref={scroller}>
        <div className="message-scroll">
          {/* QDR.S12: the failure belongs to the transcript, not to the page chrome — it shares the
              same padding and scrolls with the messages. Before 2026-10-27 it sat outside and touched
              the window edge. */}
          {lastTurnEnd === 'error'
            ? <p className="turn-failure-note" role="alert" data-turn-failure="named">
              <span className="turn-failure-label">{turnFailureLabel(replyError)}</span>
              <span className="turn-failure-summary">{turnFailureSummary(replyError)}</span>
              <span className="turn-failure-raw">{turnFailureRaw(replyError)}</span>
              {replyError?.code === 'MISSING_CREDENTIAL' && onConfigureModels !== undefined
                ? <button type="button" className="text-button" aria-label="前往模型设置"
                  onClick={onConfigureModels}>前往模型设置</button>
                : null}
              {lastUserPrompt !== null && onSuggest !== undefined
                ? <button type="button" className="text-button" aria-label="恢复失败回合指令至输入框"
                  onClick={() => onSuggest(lastUserPrompt, true)}>恢复失败指令至输入框</button>
                : null}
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
                        }}><Icon name="copy" size={14} /></button>
                      <button type="button" className="icon-button" aria-label="评价回复"
                        onClick={() => {
                          void submitDesktopFeedback({ text: `评价回复：${message.text.slice(0, 120) || '空回复'}` }).then((outcome) => {
                            if (outcome.kind === 'accepted') {
                              setFeedbackRequestId(outcome.requestId)
                              setReplyNote(`已记录回复评价（回执 ${outcome.requestId}）。`)
                            } else {
                              setReplyNote('评价回复尚未接通服务写路径。')
                            }
                          })
                        }}><Icon name="chat" size={14} /></button>
                      <button type="button" className="icon-button" aria-label="从回复新建侧聊"
                        onClick={() => {
                          if (matterRef === undefined || matterRef.trim() === '') {
                            setReplyNote('从回复新建侧聊尚未接通。')
                            return
                          }
                          void createDesktopSideChat(matterRef).then((outcome) => {
                            if (outcome.kind === 'created') {
                              setReplyNote(`已从当前回复新建侧聊 ${outcome.item.sideChatId}（派生自 ${outcome.item.sessionId}）。`)
                              onSideChatChanged?.()
                            } else if (outcome.kind === 'unknown') {
                              setReplyNote('从回复新建侧聊结果未知（网络或超时）。')
                            } else {
                              setReplyNote(`从回复新建侧聊未接通（${outcome.code}）。`)
                            }
                          })
                        }}>⑂</button>
                      <div className="reply-more-wrap">
                        <button type="button" className="icon-button" aria-label="更多回复操作"
                          aria-expanded={replyMenuOpen}
                          onClick={() => setReplyMenuOpen((value) => !value)}>⋯</button>
                        {replyMenuOpen
                          ? <div className="small-menu reply-more-menu" role="menu" aria-label="更多回复操作菜单">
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
                            <button type="button" role="menuitem" aria-label="引用此回复追问" onClick={() => {
                              setReplyMenuOpen(false)
                              const quoteText = `> 引用回复：${message.text.slice(0, 120)}\n\n请基于上述结论补充确定性核算与可执行交付物：`
                              if (onSuggest !== undefined) onSuggest(quoteText, true)
                              setReplyNote('已将该条回复作为引用上下文填入输入框。')
                            }}>引用此回复追问</button>
                            <button type="button" role="menuitem" aria-label="提炼回复为知识卡片" onClick={() => {
                              setReplyMenuOpen(false)
                              const dreamCmd = `/dream ${message.text.slice(0, 120)}`
                              if (onSuggest !== undefined) onSuggest(dreamCmd, true)
                              setReplyNote('已将该条回复带入 /dream 记忆蒸馏草稿。')
                            }}>提炼为知识卡片</button>
                            <SessionForkMenuItem sessionId={sessionId} turn={index} text={message.text} onNote={setReplyNote} onClose={() => setReplyMenuOpen(false)} />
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
          {messages.length > 0 && lastAssistantIndex === messages.length - 1 ? <DeliveryAcceptanceCard {...(artifacts === undefined ? {} : { artifacts })} {...(matterRef === undefined ? {} : { matterRef })} /> : null}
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
          <div ref={transcriptEnd} aria-hidden="true" data-transcript-end="true" />
        </div>
        {approvals !== null && approvals.state === 'read' && approvals.pending.length === 0 && ((approvals.lapsed?.length ?? 0) > 0 || (approvals.receipts?.length ?? 0) > 0 || (approvals.partialWarning ?? null) !== null)
          ? <ApprovalsSection approvals={approvals} />
          : null}
        {toolResults !== null
          ? <ToolResultsSection toolResults={toolResults} {...(onArtifactOpen === undefined ? {} : { onArtifactOpen })} {...(onOpenExternal === undefined ? {} : { onOpenExternal })} {...(onSuggest === undefined ? {} : { onSuggest })} />
          : null}
        {sideChats !== null ? <SideChatsSection sideChats={sideChats} {...(matterRef === undefined ? {} : { matterRef })} {...(onSideChatChanged === undefined ? {} : { onChanged: onSideChatChanged })} /> : null}
        <ControlItemList label="待继续输入"
          items={pending.map((item) => ({
            id: item.itemId, text: item.text,
            badge: { pending: '待继续', dispatching: '派发中', submitted: '已提交', consumed: '已消费' }[item.state],
            editable: item.editable,
            removable: item.state !== 'consumed',
          }))}
          {...(onPendingChange === undefined ? {} : {
            onEdit: (itemId: string, text: string) => onPendingChange({ kind: 'edit', itemId, text }),
            onRemove: (itemId: string) => onPendingChange({ kind: 'remove', itemId }),
          })}
        />
        <ControlItemList label="队列"
          items={queue.occurrences.map((occurrence) => {
            // Producer-owned fact. null = older payload: integrity unknown, editing off.
            const integrityUnknown = occurrence.truncated === null
            const truncated = occurrence.truncated === true
            const queued = occurrence.position === 'queued'
            return {
              id: occurrence.queueItemId, text: occurrence.preview,
              badge: { queued: '排队', steering: '插队', context: '上下文' }[occurrence.position],
              editable: queued && !truncated && !integrityUnknown,
              removable: queued,
              ...(queued
                ? truncated
                  ? { lockNote: '这条排队项的文本超过预览上限，预览不完整；已锁定编辑，需要修改请移除后重发。' }
                  : integrityUnknown
                    ? { lockNote: '这条排队项来自旧版本快照，无法确认文本是否完整，已锁定编辑；可按需移除。' }
                    : {}
                : { lockNote: '已进入处理，不可修改——以服务快照为准。' }),
            }
          })}
          {...(onQueueChange === undefined ? {} : {
            onEdit: (itemId: string, text: string) => onQueueChange({ kind: 'edit', itemId, text }),
            onRemove: (itemId: string) => onQueueChange({ kind: 'remove', itemId }),
          })}
        />
        {queue.state === 'unavailable'
          ? <p className="control-note" role="status">
            队列快照不可用{queue.reason === null ? '' : `（${queue.reason}）`}——不据此断言没有排队项。
          </p>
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
      </div>
      {railVisible
        ? <ArtifactRail
          title={title}
          {...(turnProcess === undefined ? {} : { turnProcess })}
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
