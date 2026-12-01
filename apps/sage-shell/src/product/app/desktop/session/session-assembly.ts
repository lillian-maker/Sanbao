/**
 * ADR-0546 D2 (X-C05) + ADR-0585 (CUX-04): unified 13-kind conversation assembly layer.
 * Pure projection fold into ordered ConversationNode items with stable deterministic keys.
 */

import type { DesktopArtifactCard, DesktopReviewFinding, DesktopReviewReport } from '../client/client.js'
import type { DesktopSubRuns } from '../lifecycle-actions.js'
import { toolTarget, toolVerb } from './session-copy.js'
import { processToolMeta } from './session-process.js'
import type { DesktopTurnStream } from './session-turns.js'
import type { SessionStreamReasoningBlock } from './session-transport.js'
import type { DesktopModelQueue } from './session.js'

// §4.2 status — `running` only from a live execution flag (C1), never inferred.
export type NodeStatus =
  | { readonly type: 'running' }
  | { readonly type: 'requires-action'; readonly reason: 'approval' | 'clarification' }
  | { readonly type: 'complete' }
  | { readonly type: 'incomplete'; readonly reason: 'stopped' | 'error' | 'unknown' | 'stream-broken' }

export interface TurnStats {
  readonly durationMs: number | null
  readonly sourcesRead: number | null
  readonly artifactsMade: number | null
  readonly stepCount: number | null
}

export interface StepItem {
  readonly callId: string
  readonly verb: string
  readonly target: string | null
  readonly state: 'running' | 'done' | 'failed'
  readonly detailRef: string
  readonly techDetail?: string
}

export type FailureAction = 'retry' | 'verify' | 'open-settings'

export interface FailureCopyNode {
  readonly title: string
  readonly body: string
  readonly action: string
}

export interface SessionArtifactItem {
  readonly artifactRef: string
  readonly title: string
  readonly artifactType: string
  readonly state: 'ready' | 'absent' | 'unconfirmed'
  readonly bytes?: number | null
  readonly summary?: string | null
  readonly techDetail?: string | null
}

export interface DeliveryAcceptanceViewModel {
  readonly matterRef?: string | null
  readonly summary: string
  readonly verdict: 'pending' | 'accepted' | 'returned' | 'locked' | 'unavailable'
  readonly items: readonly { readonly name: string; readonly state: 'ready' | 'absent' | 'unconfirmed' }[]
  readonly techDetail?: string | null
}

export interface ReviewReportViewModel {
  readonly report: DesktopReviewReport
  readonly findings: readonly DesktopReviewFinding[]
  readonly title?: string
  readonly techDetail?: string | null
}

export type ParallelSubRunsNode = {
  readonly kind: 'parallel-subruns'
  readonly key: string
  readonly turn: number | null
  readonly subRuns: Extract<DesktopSubRuns, { readonly state: 'read' }>
  readonly executing: boolean
}

export type DeliveryAcceptanceNode = {
  readonly kind: 'delivery-acceptance'
  readonly key: string
  readonly turn: number | null
  readonly view: DeliveryAcceptanceViewModel
}

export type ReviewReportNode = {
  readonly kind: 'review-report'
  readonly key: string
  readonly turn: number | null
  readonly view: ReviewReportViewModel
}

export type ModelQueueNode = {
  readonly kind: 'model-queue'
  readonly key: string
  readonly turn: number | null
  readonly queue: DesktopModelQueue
}

export type CommandResultNode = {
  readonly kind: 'command-result'
  readonly key: string
  readonly turn: number | null
  readonly command: string
  readonly title: string
  readonly body: string
  readonly status: 'ok' | 'info' | 'warning' | 'error'
  readonly techDetail?: string | null
}

export type ConversationNode =
  | { readonly kind: 'user'; readonly key: string; readonly requestId: string | null; readonly text: string; readonly attachments: readonly { readonly attachmentId: string; readonly name: string; readonly bytes: number }[]; readonly version: number | null }
  | { readonly kind: 'turn-status'; readonly key: string; readonly turn: number | null; readonly status: NodeStatus; readonly headline: string; readonly stats: TurnStats; readonly steps: readonly StepItem[]; readonly reasoning?: readonly SessionStreamReasoningBlock[] }
  | { readonly kind: 'answer'; readonly key: string; readonly turn: number | null; readonly markdown: string; readonly streaming: boolean; readonly reasoning: string | null; readonly mgtAdvisor?: boolean; readonly localTokenWarning?: string | null }
  | ({ readonly kind: 'artifact'; readonly key: string; readonly turn: number | null } & SessionArtifactItem)
  | ParallelSubRunsNode
  | DeliveryAcceptanceNode
  | ReviewReportNode
  | ModelQueueNode
  | { readonly kind: 'receipt'; readonly key: string; readonly turn: number | null; readonly subject: 'approval' | 'clarification' | 'acceptance'; readonly text: string; readonly at: string | null; readonly withdrawable?: boolean; readonly requestId?: string | null }
  | { readonly kind: 'failure'; readonly key: string; readonly turn: number | null; readonly copy: FailureCopyNode; readonly actions: readonly FailureAction[]; readonly techDetail?: string | null }
  | { readonly kind: 'suggestions'; readonly key: string; readonly turn: number; readonly items: readonly string[] }
  | CommandResultNode
  | { readonly kind: 'history-gap'; readonly key: string; readonly beforeSeq: number; readonly hiddenCount?: number }

export interface AssemblyInput {
  /** Live execution flag — the only `running` source (C1). Absent = not executing. */
  readonly executing?: boolean
  readonly turns?: readonly DesktopTurnStream[]
  /** Flat transcript fallback: streamBroken degrades to user/answer nodes only (C10). */
  readonly messages?: readonly { readonly role: 'user' | 'assistant'; readonly text: string }[]
  readonly streamBroken?: boolean
  /** Reply action names the wire carried (C4: retry only when the wire said retry). */
  readonly replyActions?: readonly string[]
  /** Approval receipts already settled (subject receipt nodes). */
  readonly approvalReceipts?: readonly { readonly requestId: string; readonly outcome: string | null; readonly submittedAt: string; readonly verifyOnly: boolean; readonly withdrawable?: boolean }[]
  /** Clarification receipts already settled. */
  readonly clarificationReceipts?: readonly { readonly requestId: string; readonly acceptedCount: number; readonly submittedAt: string | null }[]
  /** Pending wait kinds per turn — requires-action statuses (C8 semantics unchanged). */
  readonly pendingApprovals?: readonly { readonly requestId: string; readonly callId: string | null }[]
  readonly pendingClarifications?: readonly { readonly requestId: string }[]
  /** Suggestion chips the model produced for the last turn (D8; empty/absent = none). */
  readonly suggestions?: readonly string[]
  /** CUX-04: optional business card inputs and reserved slots (omitted = zero extra nodes). */
  readonly artifacts?: readonly DesktopArtifactCard[]
  readonly parallelSubRuns?: DesktopSubRuns | null
  readonly deliveryAcceptance?: DeliveryAcceptanceViewModel | null
  readonly reviewReport?: ReviewReportViewModel | null
  readonly modelQueue?: DesktopModelQueue | null
  readonly commandResult?: { readonly command: string; readonly title: string; readonly body: string; readonly status?: 'ok' | 'info' | 'warning' | 'error'; readonly techDetail?: string | null } | null
  readonly historyGap?: { readonly beforeSeq: number; readonly hiddenCount?: number } | null
  readonly mgtAdvisor?: boolean
  readonly localTokenWarning?: string | null
  readonly failureTechDetail?: string | null
}

// §6.2 copy comes from session-copy.ts; failure phrasing reuses its fallback shape.
const FAILURE_FALLBACK = { title: '这一步没有完成', body: '可以稍后重试，或查看技术详情', action: '重试' } as const

function turnStatusOf(turn: DesktopTurnStream, executing: boolean, hasPendingApproval: boolean, hasPendingClarification: boolean): NodeStatus {
  if (hasPendingApproval) return { type: 'requires-action', reason: 'approval' }
  if (hasPendingClarification) return { type: 'requires-action', reason: 'clarification' }
  if (turn.endKind === null) return executing ? { type: 'running' } : { type: 'incomplete', reason: 'unknown' }
  if (turn.endKind === 'error') return { type: 'incomplete', reason: 'error' }
  if (turn.endKind === 'stopped' || turn.endKind === 'cancelled') return { type: 'incomplete', reason: 'stopped' }
  return { type: 'complete' }
}

function stepsOf(turn: DesktopTurnStream): readonly StepItem[] {
  const steps: StepItem[] = []
  for (const part of turn.parts) {
    if (part.kind !== 'tool') continue
    const diff = part.added !== null || part.removed !== null
      ? ` (+${String(part.added ?? 0)} -${String(part.removed ?? 0)})`
      : ''
    steps.push({
      callId: part.callId,
      verb: toolVerb(part.name),
      target: part.file !== null ? toolTarget(part.name, part.file) : null,
      state: part.state,
      detailRef: part.callId,
      techDetail: `${part.name}${part.file !== null ? ` · ${part.file}` : ''}${diff}`,
    })
  }
  return steps
}

function reasoningOf(turn: DesktopTurnStream): readonly SessionStreamReasoningBlock[] {
  const blocks: SessionStreamReasoningBlock[] = []
  for (const part of turn.parts) {
    if (part.kind !== 'reasoning' || part.text.trim() === '') continue
    blocks.push({ index: part.step ?? part.seq, text: part.text })
  }
  return blocks
}

function statsOf(turn: DesktopTurnStream, steps: readonly StepItem[], toolByCallId: ReadonlyMap<string, string>, artifactsCount: number | null): TurnStats {
  const durationMs = turn.startedAt !== null && turn.endedAt !== null && turn.endedAt >= turn.startedAt
    ? turn.endedAt - turn.startedAt
    : null
  const sourcesRead = steps.filter((step) => {
    const cls = processToolMeta(toolByCallId.get(step.callId) ?? '').cls
    return cls === 'file' || cls === 'search'
  }).length
  return {
    durationMs,
    sourcesRead: sourcesRead > 0 ? sourcesRead : null,
    artifactsMade: artifactsCount !== null && artifactsCount > 0 ? artifactsCount : null,
    stepCount: steps.length > 0 ? steps.length : null,
  }
}

function headlineOf(status: NodeStatus, steps: readonly StepItem[], stats: TurnStats): string {
  if (status.type === 'running') {
    const running = steps.find((step) => step.state === 'running')
    if (running !== undefined) {
      return running.target === null ? `正在${running.verb}` : `正在${running.verb}：${running.target}`
    }
    return '正在思考'
  }
  if (status.type === 'requires-action') {
    return status.reason === 'approval' ? '需要你确认一个操作' : '需要你回答几个问题'
  }
  if (status.type === 'incomplete') {
    if (status.reason === 'stopped') return stats.durationMs === null ? '已停止' : `已停止 · 用时 ${formatMs(stats.durationMs)}`
    if (status.reason === 'error') return FAILURE_FALLBACK.title
    return status.reason === 'stream-broken' ? '实时显示中断，内容以保存记录为准' : '结果还没确认'
  }
  const parts = ['已完成']
  if (stats.durationMs !== null) parts.push(`用时 ${formatMs(stats.durationMs)}`)
  if (stats.sourcesRead !== null) parts.push(`查阅 ${String(stats.sourcesRead)} 份资料`)
  if (stats.artifactsMade !== null) parts.push(`生成 ${String(stats.artifactsMade)} 份成果`)
  return parts.join(' · ')
}

function formatMs(ms: number): string {
  if (ms < 1000) return `${String(ms)}ms`
  const totalSeconds = Math.round(ms / 1000)
  if (totalSeconds < 60) return `${String(totalSeconds)} 秒`
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return seconds === 0 ? `${String(minutes)} 分` : `${String(minutes)} 分 ${String(seconds)} 秒`
}

function artifactSummaryText(card: DesktopArtifactCard): string | null {
  const parts: string[] = []
  if (card.bytes !== null) {
    if (card.bytes < 1024) parts.push(`${String(card.bytes)} B`)
    else if (card.bytes < 1024 * 1024) parts.push(`${String(Math.max(1, Math.round(card.bytes / 1024)))} KB`)
    else parts.push(`${(card.bytes / (1024 * 1024)).toFixed(1)} MB`)
  }
  if (card.preflight !== undefined && card.preflight.summary.trim() !== '') {
    parts.push(card.preflight.summary.trim())
  }
  return parts.length > 0 ? parts.join(' · ') : null
}

function shouldShowModelQueue(queue: DesktopModelQueue | null | undefined): queue is DesktopModelQueue {
  if (queue === null || queue === undefined) return false
  if (queue.state === 'unavailable') return true
  return queue.state === 'read' && queue.verdict !== 'idle'
}

/** The ordered assembly: per turn — user → turn-status → answer → artifacts → business cards → receipts → failure → suggestions.
 *  Keys are stable across polls: same fact, same key; an appended part never renumbers
 *  an earlier node (C05 acceptance). */
export function assembleConversation(input: AssemblyInput): readonly ConversationNode[] {
  if (input.streamBroken === true) {
    // C10: degraded mode — the flat transcript is the only honest shape.
    const nodes: ConversationNode[] = []
    for (const message of input.messages ?? []) {
      if (message.role === 'user') {
        nodes.push({
          kind: 'user',
          key: `u:flat:${String(nodes.length)}`,
          requestId: null,
          text: message.text,
          attachments: [],
          version: null,
        })
      } else {
        nodes.push({
          kind: 'answer',
          key: `answer:flat:${String(nodes.length)}`,
          turn: null,
          markdown: message.text,
          streaming: false,
          reasoning: null,
        })
      }
    }
    return nodes
  }

  const toolByCallId = new Map<string, string>()
  for (const turn of input.turns ?? []) {
    for (const part of turn.parts) {
      if (part.kind === 'tool') toolByCallId.set(part.callId, part.name)
    }
  }

  const hasPendingApproval = (input.pendingApprovals ?? []).length > 0
  const hasPendingClarification = (input.pendingClarifications ?? []).length > 0
  const executing = input.executing === true
  const turns = input.turns ?? []
  const nodes: ConversationNode[] = []

  if (input.historyGap !== null && input.historyGap !== undefined) {
    nodes.push({
      kind: 'history-gap',
      key: `history-gap:${String(input.historyGap.beforeSeq)}`,
      beforeSeq: input.historyGap.beforeSeq,
      ...(input.historyGap.hiddenCount === undefined ? {} : { hiddenCount: input.historyGap.hiddenCount }),
    })
  }

  const pushTailAdditions = (turnNumber: number | null, isLastTurn: boolean) => {
    if (!isLastTurn) return

    for (const card of input.artifacts ?? []) {
      nodes.push({
        kind: 'artifact',
        key: `a:${card.artifactId}`,
        turn: turnNumber,
        artifactRef: card.artifactId,
        title: card.name,
        artifactType: card.kind,
        state: card.state,
        bytes: card.bytes,
        summary: artifactSummaryText(card),
        techDetail: card.artifactId,
      })
    }

    if (input.parallelSubRuns !== null && input.parallelSubRuns !== undefined
      && input.parallelSubRuns.state === 'read' && input.parallelSubRuns.subRuns.length > 0) {
      nodes.push({
        kind: 'parallel-subruns',
        key: `subruns:${input.parallelSubRuns.parentSessionId || 'active'}`,
        turn: turnNumber,
        subRuns: input.parallelSubRuns,
        executing,
      })
    }

    if (input.deliveryAcceptance !== null && input.deliveryAcceptance !== undefined) {
      nodes.push({
        kind: 'delivery-acceptance',
        key: `accept:${input.deliveryAcceptance.matterRef ?? 'current'}`,
        turn: turnNumber,
        view: input.deliveryAcceptance,
      })
    }

    if (input.reviewReport !== null && input.reviewReport !== undefined) {
      nodes.push({
        kind: 'review-report',
        key: `review:${input.reviewReport.report.reportId}`,
        turn: turnNumber,
        view: input.reviewReport,
      })
    }

    if (shouldShowModelQueue(input.modelQueue)) {
      nodes.push({
        kind: 'model-queue',
        key: 'model-queue:current',
        turn: turnNumber,
        queue: input.modelQueue,
      })
    }

    if (input.commandResult !== null && input.commandResult !== undefined) {
      nodes.push({
        kind: 'command-result',
        key: `cmd:${input.commandResult.command}`,
        turn: turnNumber,
        command: input.commandResult.command,
        title: input.commandResult.title,
        body: input.commandResult.body,
        status: input.commandResult.status ?? 'info',
        ...(input.commandResult.techDetail === undefined ? {} : { techDetail: input.commandResult.techDetail }),
      })
    }

    for (const receipt of input.approvalReceipts ?? []) {
      nodes.push({
        kind: 'receipt',
        key: `r:${receipt.requestId}`,
        turn: turnNumber,
        subject: 'approval',
        text: receipt.outcome === 'allowed-once' ? '允许这一次 · 已执行'
          : receipt.outcome === 'rejected' ? '不允许 · 已记录'
            : receipt.outcome === 'withdrawn' ? '已撤回 · 等待项关闭'
              : receipt.verifyOnly ? '结果还没确认（动作：核对一下）' : '回执状态未知',
        at: receipt.submittedAt,
        requestId: receipt.requestId,
        ...(receipt.withdrawable === undefined ? {} : { withdrawable: receipt.withdrawable }),
      })
    }
    for (const receipt of input.clarificationReceipts ?? []) {
      nodes.push({
        kind: 'receipt',
        key: `r:${receipt.requestId}`,
        turn: turnNumber,
        subject: 'clarification',
        text: receipt.acceptedCount > 0 ? '已回答 · 答案已随请求发送' : '澄清已处理',
        at: receipt.submittedAt,
        requestId: receipt.requestId,
      })
    }
  }

  for (let turnIndex = 0; turnIndex < turns.length; turnIndex += 1) {
    const turn = turns[turnIndex]!
    const isLastTurn = turnIndex === turns.length - 1
    for (const part of turn.parts) {
      if (part.kind !== 'user') continue
      nodes.push({
        kind: 'user',
        key: part.requestId === null ? `u:null:${String(part.seq)}` : `u:${part.requestId}`,
        requestId: part.requestId,
        text: part.text,
        attachments: part.files,
        version: null,
      })
    }

    const steps = stepsOf(turn)
    const reasoning = reasoningOf(turn)
    const status = turnStatusOf(turn, executing, hasPendingApproval, hasPendingClarification)
    const stats = statsOf(turn, steps, toolByCallId, isLastTurn && input.artifacts !== undefined ? input.artifacts.length : null)
    nodes.push({
      kind: 'turn-status',
      key: `turn-status:${String(turn.runSeq)}:${String(turn.turn ?? 'null')}`,
      turn: turn.turn,
      status,
      headline: headlineOf(status, steps, stats),
      stats,
      steps,
      ...(reasoning.length === 0 ? {} : { reasoning }),
    })

    for (const part of turn.parts) {
      if (part.kind !== 'text') continue
      nodes.push({
        kind: 'answer',
        key: `answer:${String(turn.runSeq)}:${String(turn.turn ?? 'null')}:${String(part.seq)}`,
        turn: turn.turn,
        markdown: part.text,
        // C2: streaming is a display state only — the poll result replaces it at turn end.
        streaming: turn.endKind === null,
        reasoning: null,
        ...(isLastTurn && input.mgtAdvisor !== undefined ? { mgtAdvisor: input.mgtAdvisor } : {}),
        ...(isLastTurn && input.localTokenWarning !== undefined ? { localTokenWarning: input.localTokenWarning } : {}),
      })
    }

    pushTailAdditions(turn.turn, isLastTurn)

    if (status.type === 'incomplete' && status.reason === 'error') {
      const actions: FailureAction[] = ['open-settings']
      // C4: retry only when the wire carried it; C3: unknown adds verify and only verify.
      if (input.replyActions?.includes('retry') === true) actions.unshift('retry')
      const detail = turn.endError?.message ?? input.failureTechDetail
      nodes.push({
        kind: 'failure',
        key: `failure:${String(turn.runSeq)}:${String(turn.turn ?? 'null')}`,
        turn: turn.turn,
        copy: { ...FAILURE_FALLBACK },
        actions,
        ...(detail === undefined || detail === null || detail === '' ? {} : { techDetail: detail }),
      })
    }
  }

  if (turns.length === 0) {
    pushTailAdditions(null, true)
  }

  if (input.suggestions !== undefined && input.suggestions.length > 0) {
    const lastTurn = turns[turns.length - 1]
    if (lastTurn !== undefined && lastTurn.turn !== null) {
      nodes.push({
        kind: 'suggestions',
        key: `suggestions:${String(lastTurn.turn)}`,
        turn: lastTurn.turn,
        items: [...input.suggestions],
      })
    }
  }

  return nodes
}
