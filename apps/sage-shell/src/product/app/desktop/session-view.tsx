import { ArtifactRail, LiveProcessRow, TurnProcessFooter } from './session-artifact-rail.js'
import { distanceFromTranscriptEnd, followDecision, followTargetScrollTop, isAnchoredToEnd, isExplicitSend } from './session-scroll.js'
export { TurnProcessFooter }
import { ApprovalsSection, ClarificationsSection, ControlItemList, ModelQueueCard } from './session-control-sections.js'
import { collectProcessSources, groupResultsByTurn, ProcessResults, ProcessTrajectory, ProcessTurnDetails, processTurnStatsOf } from './session-process.js'
import { DeliveryAcceptanceCard } from './delivery-acceptance-card.js'
import { ReviewReportsSection } from './review-reports-section.js'
import { SessionForkMenuItem } from './session-fork-menu-item.js'
import { SessionStageRail } from './session-stage-rail.js'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { MarkdownText } from '../markdown.js'
import type { DesktopAcceptance, DesktopArtifacts, DesktopReviews } from './client.js'
import { Icon } from './icons.js'
import type { DesktopApprovalGrantScope, DesktopApprovals, DesktopClarificationAnswer, DesktopClarifications, DesktopJobs, DesktopModelQueue, DesktopPendingItem, DesktopQueue, DesktopSideChats, DesktopTerminal, DesktopToolResults, DesktopTurnProcess } from './session.js'
import type {
  DesktopAnchorLocateOutcome,
  DesktopAnchorOutcome,
  DesktopRunDetail,
  DesktopRunOutcome,
  DesktopSelectedRef,
  DesktopSelectionOutcome,
} from './session-family.js'
import type { DesktopJobRead } from './jobs.js'
import type { DesktopTerminalRead } from './terminal.js'
import type { DesktopAttachmentStatus } from './attachments.js'
import type { SessionStreamReasoningBlock } from './session-transport.js'
import { ReasoningDisclosure, UserMessageItem } from './session-message-items.js'
import type { DesktopObserveOutcome } from './run-log.js'
import type { SessionControlResult } from './session-controls.js'
import type { DesktopSessionEditRecord } from './session-edits.js'
import { createDesktopSideChat } from './side-chats.js'
import { MessageFlagBadge, MessageFlagMenuItem, useSessionMessageFlags } from './session-message-flag.js'
import { explainRefusal, recordRefusal } from './reason-copy.js'
import { explainTurnFailure } from '../turn-failure.js'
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
  /** A2-5: the matter's flagged message keys; absent = store unread, flag controls stay hidden. */
  readonly messageFlags?: readonly string[]
  /** Called after a settled flag write so the state poll re-reads the projection. */
  readonly onMessageFlagsChanged?: () => void
  /** QDR.S12: the failed turn's own scalars. Rendered as an explanation, never as a guess. */
  readonly replyError?: { readonly code: string, readonly message: string }
  /** Batch C / T12: the last slash command's settled outcome — `command/done` is log-only, so
   *  without this slot the execution would be invisible to the user. */
  readonly lastCommand?: { readonly kind: string, readonly text: string | null } | null
  /** ADR-0298: the live delta text while the turn executes (null when nothing is streaming). */
  readonly streaming?: string | null
  /** T7: live reasoning deltas grouped by model block index — presentation only, cleared when
   *  the stream ends because the durable fold carries no reasoning rows. */
  readonly streamingReasoning?: readonly SessionStreamReasoningBlock[]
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
  /** Ticket T3: the read-only background-job roster (owner-fenced list + bounded output ring). */
  readonly jobs?: DesktopJobs | null
  readonly onJobRead?: (jobId: string, range?: { readonly offset?: number }) => Promise<DesktopJobRead>
  /** ADR-0316 / ADR-0428: the side-chat roster and its active matter ref for create/send/read/return. */
  readonly sideChats?: DesktopSideChats | null
  readonly matterRef?: string
  readonly sessionId?: string | null // R7: fork source — a matter ref must never stand in for it
  readonly onSideChatChanged?: () => void
  /** Figma review domain (S023): the state-poll review projection for this matter. */
  readonly reviews?: DesktopReviews
  readonly onReviewsChanged?: () => void
  readonly onApprovalAnswer?: (requestId: string, outcome: 'allowed-once' | 'rejected', grantScopes?: readonly DesktopApprovalGrantScope[]) => Promise<SessionControlResult>
  readonly onApprovalWithdraw?: (requestId: string) => Promise<SessionControlResult>
  /** B03: revoke one recorded approval grant. */
  readonly onGrantRevoke?: (grantId: string) => Promise<SessionControlResult>
  /** B03: the session's trusted default workspace root — the workspace grant's ref. */
  readonly workspaceRoot?: string
  readonly onClarificationAnswer?: (requestId: string, answers: readonly DesktopClarificationAnswer[]) => Promise<SessionControlResult>
  readonly onPendingChange?: (action: { readonly kind: 'edit', readonly itemId: string, readonly text: string } | { readonly kind: 'remove', readonly itemId: string }) => Promise<SessionControlResult>
  readonly onQueueChange?: (action: { readonly kind: 'edit', readonly itemId: string, readonly text: string } | { readonly kind: 'remove', readonly itemId: string }) => Promise<SessionControlResult>
  readonly onVerifyQueue?: () => void
  /** ADR-0300: the artifact cards and the one side-preview state (absent = slot omitted). */
  readonly artifacts?: DesktopArtifacts
  readonly acceptance?: DesktopAcceptance
  readonly onAcceptanceChanged?: () => void
  /** ADR-0459 (frame 05/13 资料 tab): the session attachment roster; absent = slot never read. */
  readonly attachments?: DesktopAttachmentStatus
  /** Figma 05/13 参与者 tab: real session participants from an authoritative projection —
   *  absent or empty means the tab does not render (never a fabricated roster). */
  readonly participants?: readonly { readonly id: string, readonly name: string, readonly role: string }[]
  readonly workspace?: { readonly title: string; readonly path: string }
  readonly onArtifactOpen?: (artifactId: string) => void | Promise<unknown>
  readonly onArtifactRetry?: () => void
  readonly onArtifactClose?: () => void
  readonly onArtifactFullscreen?: (on: boolean) => void
  readonly onArtifactWindow?: (action: 'open' | 'close') => void
  /** The cold archive: history reads are explicit user actions, never mount effects. */
  readonly runs?: DesktopRunOutcome | null
  /** B4-01: no ordinary-session UI consumer; kept so the developer-mode route stays reachable. */
  readonly anchors?: DesktopAnchorOutcome | null
  readonly selectedInputs?: readonly DesktopSelectedRef[]
  readonly onReadRuns?: () => Promise<DesktopRunOutcome>
  readonly onMoreRuns?: (beforeSeq: number) => Promise<DesktopRunOutcome>
  readonly onReadRunDetail?: (runSeq: number) => Promise<DesktopRunDetail>
  /** B4-01: no ordinary-session UI consumer; the /.sage/session/anchors route stays reachable. */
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
  readonly onRetryTurn?: (text: string) => void
  readonly onConfigureModels?: () => void; readonly onOpenOrchestration?: () => void
}

export { TerminalSection, JobsSection, SideChatsSection, SessionArchiveSection, MaterialsSection, OrchestrationSection } from './session-rail-sections.js'
import { SessionHeaderState } from './session-header-actions.js'

import { TerminalSection, JobsSection, SideChatsSection, SessionArchiveSection, MaterialsSection, OrchestrationSection } from './session-rail-sections.js'

const DESKTOP_LICENSE_AUTH_PATTERN = /\b(?:403|permission|forbidden|license|subscription|seat|entitlement|plan)\b|许可证|权限|订阅|席位/iu

/** B08: only these kinds' guidance names model settings — network/timeout/filesystem/abort have no such remedy. */
const MODEL_SETTINGS_FAILURE_KINDS: ReadonlySet<string> = new Set(['quota', 'throttled', 'credential', 'license', 'model-unavailable'])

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


export function DesktopSessionView({
  title, execution, lastTurnEnd, paused, streamBroken, messages, messageEditableRefs, sessionEdits, messageFlags, onMessageFlagsChanged, replyError, lastCommand = null, streaming = null, streamingReasoning = [],
  turnProcess, artifacts, acceptance, onAcceptanceChanged, attachments, participants, workspace, onArtifactOpen, onArtifactRetry, onArtifactClose, onArtifactFullscreen, onArtifactWindow,
  approvals = null, clarifications = null, modelQueue = null, pending = [], queue = { state: 'read', occurrences: [], reason: null },
  terminal = null, jobs = null, toolResults = null, sideChats = null, matterRef, sessionId = null, onSideChatChanged, reviews, onReviewsChanged,
  onApprovalAnswer, onApprovalWithdraw, onGrantRevoke, workspaceRoot, onClarificationAnswer, onPendingChange, onQueueChange, onVerifyQueue, onTerminalRead, onJobRead,
  runs = null, selectedInputs = [], onReadRuns, onMoreRuns, onReadRunDetail,
  onSelectInput, onClearInput, onObserve, observeBusy, observeNote, onOpenExternal, onSuggest, onRetryTurn, onConfigureModels, onOpenOrchestration,
}: DesktopSessionViewProps): ReactNode {
  // ADR-0309 + WP-3e + B2 (ADR-0491 D8): the rail is a detail surface, not the page — it
  // starts closed at every width and the header toggle carries an attention dot only while
  // closed and real 成果/资料 facts exist. A preview opening forces it open: the preview
  // tab lives inside the rail, so a closed rail would hide what the user just asked for.
  const [railClosed, setRailClosed] = useState(true)
  const previewActive = artifacts !== undefined && (artifacts.preview.state === 'opening' || artifacts.preview.state === 'ready')
  useEffect(() => {
    if (previewActive) setRailClosed(false)
  }, [previewActive])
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
  // A2-5 标为重要: projection-driven controls live in session-message-flag.tsx; the projection's
  // key set is the only truth — controls render only when the store read succeeded and the row
  // carries a real target ref.
  const assistantTurn = turnProcess?.turn ?? null
  const { flagControls, assistantFlagged, userFlagProps, toggleAssistantFlag } = useSessionMessageFlags({
    messageFlags,
    messageEditableRefs,
    assistantTurn,
    onChanged: onMessageFlagsChanged,
    onNote: setReplyNote,
  })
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
  const runningWrite = execution === 'executing'
    ? turnProcess?.fileWrites.find((item) => item.state === 'running')
    : undefined
  const railVisible = !railClosed
  // B2: the toggle hints only while closed, and only on facts a read actually returned —
  // 成果 cards or 资料 items. An unread slot earns no dot.
  const railAttention = railClosed && (
    (artifacts?.state === 'read' && artifacts.cards.length > 0)
    || (attachments?.state === 'read' && attachments.items.length > 0))
  // ADR-0298 + ADR-0458: the viewport follows the output while it grows, as the observed
  // product does. The scroller is `.conversation` (the single scroll owner since Wave 141);
  // `transcriptEnd` marks the bottom of the whole conversation column — transcript, settled
  // approvals, tool results and queue state — so following reaches the newest visible output
  // rather than stopping at the last message.
  const scroller = useRef<HTMLDivElement | null>(null)
  const transcriptEnd = useRef<HTMLDivElement | null>(null)
  /** The reader's intent, captured from their OWN scrolling. Growth never re-decides it. */
  const anchored = useRef(true)
  const [showScrollBottom, setShowScrollBottom] = useState(false)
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
      const dist = measure(node, end).distancePx
      const isAnchored = isAnchoredToEnd(dist)
      anchored.current = isAnchored
      setShowScrollBottom(!isAnchored && dist > 80)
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
    // Transcript growth and tail growth are separate boxes; both feed the same sentinel.
    const transcript = node.querySelector('.message-scroll')
    if (transcript instanceof HTMLElement) observer.observe(transcript)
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
  // B2 (ADR-0491 D8): the settled last turn's process folds into the reply that produced
  // it. The visible assistant row is always the last turn's own text (the fold resets per
  // turn), so `turnProcess.turn` names its owner exactly — while a turn executes there is
  // no reply to attach to and every group stays in the tail with `live` open.
  const processGroups = toolResults !== null && toolResults.state === 'read'
    ? groupResultsByTurn(toolResults.results, processTurnStatsOf(turnProcess))
    : []
  const inlineProcessTurn = execution !== 'executing' && lastAssistantIndex >= 0
    && typeof turnProcess?.turn === 'number'
    && processGroups.some((group) => group.turn === turnProcess.turn)
    ? turnProcess.turn
    : null
  const inlineProcessGroup = inlineProcessTurn === null
    ? undefined
    : processGroups.find((group) => group.turn === inlineProcessTurn)
  const inlineProcessSources = inlineProcessTurn === null || toolResults === null || toolResults.state !== 'read'
    ? undefined
    : collectProcessSources(toolResults.results.filter((result) => result.turn === inlineProcessTurn))
  const lastUserPrompt = [...messages].reverse().find((item) => item.role === 'user')?.text ?? null

  return <section className="session-page" aria-label="当前会话" data-rail={railVisible ? 'open' : 'closed'}>
    <header className="session-header">
      <strong>{title}</strong>
      <SessionStageRail execution={execution} lastTurnEnd={lastTurnEnd} paused={paused} streamBroken={streamBroken}
        approvals={approvals} clarifications={clarifications} toolResults={toolResults}
        {...(artifacts === undefined ? {} : { artifacts })}
        {...(acceptance === undefined ? {} : { acceptance })} />
      <SessionHeaderState state={state} label={label} {...(onOpenOrchestration === undefined ? {} : { onOpenOrchestration })} />
      <button type="button" className="text-button side-panel-toggle" aria-label="侧面板"
        aria-pressed={railVisible} data-attention={railAttention ? 'true' : undefined}
        onClick={() => setRailClosed((value) => !value)}>侧面板{railAttention ? <span className="rail-attention-dot" aria-hidden="true" /> : null}</button>
    </header>
    <div className={`session-layout${previewActive ? ' preview-open' : ''}`}>
      <div className="session-main">
      <div className="session-pending" aria-label="待处理" data-session-pending="true">
        <div className="session-pending-scroll">
          {approvals !== null && (approvals.state === 'unavailable' || approvals.pending.length > 0)
            ? <ApprovalsSection approvals={approvals}
              {...(onApprovalAnswer === undefined ? {} : { onAnswer: onApprovalAnswer })}
              {...(onApprovalWithdraw === undefined ? {} : { onWithdraw: onApprovalWithdraw })}
              {...(onGrantRevoke === undefined ? {} : { onRevokeGrant: onGrantRevoke })}
              {...(matterRef === undefined ? {} : { matterRef })}
              {...(workspaceRoot === undefined ? {} : { workspaceRoot })} />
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
              {/* F-003 (2026-11-10 audit): the raw code/provider line belongs to 帮助与诊断 (Figma 83), not the card. */}
              {/* B08: every model-service failure kind's next step lives in model settings. */}
              {onConfigureModels !== undefined && replyError !== undefined
                && MODEL_SETTINGS_FAILURE_KINDS.has(explainDesktopTurnFailure(replyError).kind)
                ? <button type="button" className="text-button" aria-label="前往模型设置"
                  onClick={onConfigureModels}>前往模型设置</button>
                : null}
              {lastUserPrompt !== null && onRetryTurn !== undefined
                ? <button type="button" className="text-button" aria-label="重新发送失败回合"
                  onClick={() => onRetryTurn(lastUserPrompt)}>重新发送</button>
                : null}
              {lastUserPrompt !== null && onSuggest !== undefined
                ? <button type="button" className="text-button" aria-label="恢复失败回合指令至输入框"
                  onClick={() => onSuggest(lastUserPrompt, true)}>恢复失败指令至输入框</button>
                : null}
            </p>
            : null}
          {messages.length === 0 && lastTurnEnd !== 'error' ? <p className="session-empty">当前会话尚无可读消息</p>
            : messages.map((message, index) => message.role === 'user'
              ? <UserMessageItem
                key={index}
                text={message.text}
                messageRef={messageEditableRefs?.[index] ?? null}
                initialRecord={messageEditableRefs?.[index] != null ? (sessionEdits?.find((r) => r.messageRef === messageEditableRefs[index]) ?? null) : null}
                {...(workspace === undefined ? {} : { workspacePath: workspace.path })}
                {...(onSideChatChanged === undefined ? {} : { onChanged: onSideChatChanged })}
                {...userFlagProps(index)}
              />
              : <div className="assistant-message" key={index}>
                <div className="assistant-heading"><strong>Sage</strong>{index === lastAssistantIndex && assistantFlagged ? <MessageFlagBadge /> : null}</div>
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
                              setReplyNote(`已记录回复评价（回执 ${outcome.requestId}；仅保存在本机，遥测未启用）。`)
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
                              setReplyNote(explainRefusal('从回复新建侧聊未完成', outcome.code))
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
                                  setReplyNote(`已提交回复反馈（回执 ${outcome.requestId}；仅保存在本机，遥测未启用）。`)
                                } else if (outcome.kind === 'unavailable') {
                                  setReplyNote(explainRefusal('反馈未提交', outcome.code, '未提交任何内容。'))
                                } else if (outcome.kind === 'unknown') {
                                  setFeedbackRequestId(outcome.requestId)
                                  recordRefusal('反馈提交结果未知', outcome.code); setReplyNote('反馈提交结果未知，请核对回执，勿重复提交。')
                                } else {
                                  setReplyNote(explainRefusal('反馈被拒绝', outcome.code))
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
                            <MessageFlagMenuItem visible={flagControls && assistantTurn !== null} flagged={assistantFlagged} onSelect={() => {
                              setReplyMenuOpen(false)
                              toggleAssistantFlag()
                            }} />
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
                            else if (v.kind === 'refused') setReplyNote(explainRefusal('反馈回执核对被拒绝', v.code))
                            else setReplyNote(v.kind === 'unavailable' ? explainRefusal('反馈回执暂时核对不到', v.code) : '反馈回执状态未知，请稍后重试。')
                          })
                        }}>核对反馈回执</button>
                        : null}
                    </p> : null}
                  </>
                  : null}
                {index === lastAssistantIndex && inlineProcessGroup !== undefined
                  ? <ProcessTurnDetails group={inlineProcessGroup} compact
                    {...(inlineProcessSources === undefined ? {} : { sources: inlineProcessSources })}
                    {...(onArtifactOpen === undefined ? {} : { onArtifactOpen })}
                    {...(onOpenExternal === undefined ? {} : { onOpenExternal })}
                    {...(onSuggest === undefined ? {} : { onSuggest })} />
                  : null}
              </div>)}
          {messages.length > 0 && lastAssistantIndex === messages.length - 1
            ? <DeliveryAcceptanceCard
              {...(artifacts === undefined ? {} : { artifacts })}
              {...(matterRef === undefined ? {} : { matterRef })}
              {...(acceptance === undefined ? {} : { acceptance })}
              {...(onAcceptanceChanged === undefined ? {} : { onDecided: onAcceptanceChanged })} />
            : null}
          {runningWrite !== undefined ? <LiveProcessRow item={runningWrite} key={runningWrite.file ?? runningWrite.name} /> : null}
          {streamingReasoning.length > 0 || (streaming !== null && streaming !== '')
            ? <div className="assistant-message streaming-message" aria-label="正在生成">
              <div className="assistant-heading"><strong>Sage</strong></div>
              {streamingReasoning.map((block, position) => <ReasoningDisclosure
                key={block.index} block={block}
                running={execution === 'executing' && position === streamingReasoning.length - 1} />)}
              {streaming !== null && streaming !== ''
                ? <div className="reply-body"><MarkdownText text={streaming} {...(onOpenExternal === undefined ? {} : { onOpenExternal })} /></div>
                : null}
            </div>
            : null}
          {turnProcess !== undefined && (lastTurnEnd !== null || (execution === 'executing' && (turnProcess.fileWrites.length > 0 || turnProcess.iterations !== null)))
            ? (() => {
              const writtenFilesCount = new Set(turnProcess.fileWrites.filter((item) => item.state === 'done' && item.file !== null).map((item) => item.file)).size
              const effectiveArtifactCount = artifacts?.state === 'read' ? Math.max(artifacts.cards.length, writtenFilesCount) : undefined
              const footerTurnProcess = inlineProcessGroup !== undefined && turnProcess.fileWrites.length === 0
                ? { ...turnProcess, durationMs: null, iterations: null }
                : turnProcess
              return <TurnProcessFooter lastTurnEnd={lastTurnEnd} turnProcess={footerTurnProcess}
                {...(effectiveArtifactCount !== undefined ? { artifactCount: effectiveArtifactCount } : {})}
                {...(attachments?.state === 'read' ? { materialCount: attachments.items.length } : {})} />
            })()
            : null}
        </div>
        {showScrollBottom && messages.length > 0
          ? <button type="button" className="text-button scroll-bottom-pill" aria-label="回到底部"
            onClick={() => {
              const node = scroller.current
              const end = transcriptEnd.current
              if (node === null || end === null) return
              anchored.current = true
              setShowScrollBottom(false)
              node.scrollTop = followTargetScrollTop({ scrollTop: node.scrollTop, distancePx: measure(node, end).distancePx })
            }}>↓ 回到底部</button>
          : null}
        <div className="conversation-tail">
        {approvals !== null && approvals.state === 'read' && approvals.pending.length === 0 && ((approvals.lapsed?.length ?? 0) > 0 || (approvals.receipts?.length ?? 0) > 0 || (approvals.activeGrants?.length ?? 0) > 0 || (approvals.partialWarning ?? null) !== null)
          ? <ApprovalsSection approvals={approvals}
            {...(onGrantRevoke === undefined ? {} : { onRevokeGrant: onGrantRevoke })}
            {...(matterRef === undefined ? {} : { matterRef })}
            {...(workspaceRoot === undefined ? {} : { workspaceRoot })} />
          : null}
        {lastCommand !== null
          ? <div className={`session-command-result${lastCommand.kind === 'success' ? '' : ' session-command-result-failed'}`} role="status">
            <strong>命令{lastCommand.kind === 'success' ? '已完成' : '失败'}</strong>
            {lastCommand.text === null ? null : <div className="reply-body"><MarkdownText text={lastCommand.text} {...(onOpenExternal === undefined ? {} : { onOpenExternal })} /></div>}
          </div>
          : null}
        {toolResults !== null
          ? <ProcessResults toolResults={toolResults} live={execution === 'executing'} excludeTurns={inlineProcessTurn === null ? [] : [inlineProcessTurn]} {...(turnProcess === undefined ? {} : { turnProcess })} {...(onArtifactOpen === undefined ? {} : { onArtifactOpen })} {...(onOpenExternal === undefined ? {} : { onOpenExternal })} {...(onSuggest === undefined ? {} : { onSuggest })} />
          : null}
        <ReviewReportsSection {...(matterRef === undefined ? {} : { matterRef })} {...(reviews === undefined ? {} : { reviews })} {...(onReviewsChanged === undefined ? {} : { onChanged: onReviewsChanged })} />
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
          ? <p className="control-note" role="status" {...(queue.reason === null ? {} : { 'data-reason': queue.reason })}>
            排队信息暂时读不出来，这不代表没有排队项。
          </p>
          : null}
        <div ref={transcriptEnd} aria-hidden="true" data-transcript-end="true" />
        </div>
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
          materialsContent={<MaterialsSection {...(attachments === undefined ? {} : { attachments })} />}
          {...(attachments !== undefined && attachments.state === 'read' ? { materialsCount: attachments.items.length } : {})}
          {...(participants === undefined ? {} : { participants })}
          {...(toolResults === null ? {} : { trajectory: <ProcessTrajectory toolResults={toolResults} {...(turnProcess === undefined ? {} : { turnProcess })} {...(onArtifactOpen === undefined ? {} : { onArtifactOpen })} {...(onOpenExternal === undefined ? {} : { onOpenExternal })} {...(onSuggest === undefined ? {} : { onSuggest })} /> })}
          threadSections={[
            ...(sideChats !== null ? [{ id: 'sidechats', label: `侧聊${sideChats.state === 'read' && sideChats.items.length > 0 ? ` ${String(sideChats.items.length)}` : ''}`, content: <SideChatsSection sideChats={sideChats} {...(matterRef === undefined ? {} : { matterRef })} {...(onSideChatChanged === undefined ? {} : { onChanged: onSideChatChanged })} /> }] : []),
            ...(terminal !== null ? [{ id: 'terminal', label: '终端', content: <TerminalSection terminal={terminal} {...(onTerminalRead === undefined ? {} : { onRead: onTerminalRead })} /> }] : []),
            ...(jobs !== null ? [{ id: 'jobs', label: `任务${jobs.state === 'read' && jobs.jobs.length > 0 ? ` ${String(jobs.jobs.length)}` : ''}`, content: <JobsSection jobs={jobs} {...(onJobRead === undefined ? {} : { onRead: onJobRead })} /> }] : []),
            { id: 'archive', label: '档案', content: <SessionArchiveSection
              runs={runs}
              selected={selectedInputs}
              {...(onReadRuns === undefined ? {} : { onReadRuns })}
              {...(onMoreRuns === undefined ? {} : { onMoreRuns })}
              {...(onReadRunDetail === undefined ? {} : { onReadDetail: onReadRunDetail })}
              {...(onSelectInput === undefined ? {} : { onSelect: onSelectInput })}
              {...(onClearInput === undefined ? {} : { onClear: onClearInput })}
            /> },
            { id: 'orchestration', label: '编排', content: <OrchestrationSection {...(onOpenOrchestration === undefined ? {} : { onOpen: onOpenOrchestration })} /> },
          ]}
        />
        : null}
    </div>
  </section>
}
