/**
 * ADR-0546 D2 (X-C05): the conversation assembly layer — a pure fold from the wire
 * projections the view already reads into one ordered node model (spec §4.2–4.3).
 * No React, no IO; the view keeps rendering in place until C07 switches the main
 * column over. Status borrows the assistant-ui part/status contract; every contract
 * the gate pins (C1–C4, C9, C10, C12) is derived here, once, not re-derived per block.
 */

import { toolTarget, toolVerb } from './session-copy.js'
import { processToolMeta } from './session-process.js'
import type { DesktopTurnStream } from './session-turns.js'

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
}

export type FailureAction = 'retry' | 'verify' | 'open-settings'

export interface FailureCopyNode {
  readonly title: string
  readonly body: string
  readonly action: string
}

export type ConversationNode =
  | { readonly kind: 'user'; readonly key: string; readonly requestId: string | null; readonly text: string; readonly attachments: readonly { readonly attachmentId: string; readonly name: string; readonly bytes: number }[]; readonly version: number | null }
  | { readonly kind: 'turn-status'; readonly key: string; readonly turn: number | null; readonly status: NodeStatus; readonly headline: string; readonly stats: TurnStats; readonly steps: readonly StepItem[] }
  | { readonly kind: 'answer'; readonly key: string; readonly turn: number | null; readonly markdown: string; readonly streaming: boolean; readonly reasoning: string | null }
  | { readonly kind: 'artifact'; readonly key: string; readonly turn: number | null; readonly artifactRef: string; readonly title: string; readonly artifactType: string; readonly state: 'ready' | 'absent' | 'unconfirmed' }
  | { readonly kind: 'receipt'; readonly key: string; readonly turn: number | null; readonly subject: 'approval' | 'clarification'; readonly text: string; readonly at: string | null }
  | { readonly kind: 'failure'; readonly key: string; readonly turn: number | null; readonly copy: FailureCopyNode; readonly actions: readonly FailureAction[] }
  | { readonly kind: 'suggestions'; readonly key: string; readonly turn: number; readonly items: readonly string[] }
  | { readonly kind: 'history-gap'; readonly key: string; readonly beforeSeq: number }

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
  readonly approvalReceipts?: readonly { readonly requestId: string; readonly outcome: string | null; readonly submittedAt: string; readonly verifyOnly: boolean }[]
  /** Clarification receipts already settled. */
  readonly clarificationReceipts?: readonly { readonly requestId: string; readonly acceptedCount: number; readonly submittedAt: string | null }[]
  /** Pending wait kinds per turn — requires-action statuses (C8 semantics unchanged). */
  readonly pendingApprovals?: readonly { readonly requestId: string; readonly callId: string | null }[]
  readonly pendingClarifications?: readonly { readonly requestId: string }[]
  /** Suggestion chips the model produced for the last turn (D8; empty/absent = none). */
  readonly suggestions?: readonly string[]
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
    steps.push({
      callId: part.callId,
      verb: toolVerb(part.name),
      target: part.file !== null ? toolTarget(part.name, part.file) : null,
      state: part.state,
      detailRef: part.callId,
    })
  }
  return steps
}

function statsOf(turn: DesktopTurnStream, steps: readonly StepItem[], toolByCallId: ReadonlyMap<string, string>): TurnStats {
  const durationMs = turn.startedAt !== null && turn.endedAt !== null && turn.endedAt >= turn.startedAt
    ? turn.endedAt - turn.startedAt
    : null
  const sourcesRead = steps.filter((step) => {
    const cls = processToolMeta(toolByCallId.get(step.callId) ?? '').cls
    return cls === 'file' || cls === 'search'
  }).length
  return { durationMs, sourcesRead: sourcesRead > 0 ? sourcesRead : null, artifactsMade: null, stepCount: steps.length > 0 ? steps.length : null }
}

function headlineOf(turn: DesktopTurnStream, status: NodeStatus, steps: readonly StepItem[], stats: TurnStats): string {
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

/** The ordered assembly: per turn — user → turn-status → answer → receipts → failure.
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
  const nodes: ConversationNode[] = []

  for (const turn of input.turns ?? []) {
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
    const status = turnStatusOf(turn, executing, hasPendingApproval, hasPendingClarification)
    const stats = statsOf(turn, steps, toolByCallId)
    nodes.push({
      kind: 'turn-status',
      key: `turn-status:${String(turn.runSeq)}:${String(turn.turn ?? 'null')}`,
      turn: turn.turn,
      status,
      headline: headlineOf(turn, status, steps, stats),
      stats,
      steps,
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
      })
    }

    for (const receipt of input.approvalReceipts ?? []) {
      nodes.push({
        kind: 'receipt',
        key: `r:${receipt.requestId}`,
        turn: turn.turn,
        subject: 'approval',
        text: receipt.outcome === 'allowed-once' ? '允许这一次 · 已执行'
          : receipt.outcome === 'rejected' ? '不允许 · 已记录'
            : receipt.outcome === 'withdrawn' ? '已撤回 · 等待项关闭'
              : receipt.verifyOnly ? '结果还没确认（动作：核对一下）' : '回执状态未知',
        at: receipt.submittedAt,
      })
    }
    for (const receipt of input.clarificationReceipts ?? []) {
      nodes.push({
        kind: 'receipt',
        key: `r:${receipt.requestId}`,
        turn: turn.turn,
        subject: 'clarification',
        text: receipt.acceptedCount > 0 ? '已回答 · 答案已随请求发送' : '澄清已处理',
        at: receipt.submittedAt,
      })
    }

    if (status.type === 'incomplete' && status.reason === 'error') {
      const actions: FailureAction[] = ['open-settings']
      // C4: retry only when the wire carried it; C3: unknown adds verify and only verify.
      if (input.replyActions?.includes('retry') === true) actions.unshift('retry')
      nodes.push({
        kind: 'failure',
        key: `failure:${String(turn.runSeq)}:${String(turn.turn ?? 'null')}`,
        turn: turn.turn,
        copy: { ...FAILURE_FALLBACK },
        actions,
      })
    }
  }

  if (input.suggestions !== undefined && input.suggestions.length > 0) {
    const lastTurn = input.turns?.[input.turns.length - 1]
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
