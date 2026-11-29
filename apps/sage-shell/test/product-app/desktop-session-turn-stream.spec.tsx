/** @vitest-environment jsdom */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DesktopSessionView, type DesktopSessionViewProps } from '../../src/product/app/desktop/session/session-view.js'
import type { DesktopTurnStream } from '../../src/product/app/desktop/session/session-turns.js'
import type { DesktopApprovals, DesktopClarifications } from '../../src/product/app/desktop/session/session.js'

const mounted: Array<() => void> = []
afterEach(() => { mounted.splice(0).forEach(dispose => dispose()); vi.unstubAllGlobals() })

function renderSession(overrides: Partial<DesktopSessionViewProps> = {}) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  container.className = 'sage-desktop'
  document.body.append(container)
  const root = createRoot(container)
  const props = {
    title: '会话',
    execution: 'idle' as const,
    lastTurnEnd: 'completed' as const,
    paused: false,
    streamBroken: false,
    messages: [
      { role: 'user' as const, text: '查一下库存' },
      { role: 'assistant' as const, text: '库存充足' },
    ],
    messageEditableRefs: ['req-1', null],
    ...overrides,
  }
  act(() => { root.render(createElement(DesktopSessionView, props)) })
  mounted.push(() => { act(() => root.unmount()); container.remove() })
  return container
}

const TURNS: readonly DesktopTurnStream[] = [{
  runSeq: 10, turn: 1, startedAt: 100, endedAt: 200, endKind: 'completed', endError: null,
  partsTruncated: false,
  parts: [
    { kind: 'user', requestId: 'req-1', text: '查一下库存', files: [], seq: 9 },
    { kind: 'reasoning', turn: 1, step: 1, text: '需要先读表', interrupted: false, seq: 11 },
    { kind: 'tool', callId: 'call-1', name: 'read', file: 'stock.md', turn: 1, step: 1,
      state: 'done', startedAt: 110, endedAt: 120, added: null, removed: null, hunks: [],
      resultType: 'text', resultText: 'ok', seq: 12 },
    { kind: 'tool', callId: 'call-2', name: 'ask_user_question', file: null, turn: 1, step: 1,
      state: 'done', startedAt: 121, endedAt: 122, added: null, removed: null, hunks: [],
      resultType: null, resultText: null, seq: 13 },
    { kind: 'text', turn: 1, step: 1, text: '库存充足', interrupted: false, seq: 14 },
  ],
}]

const PENDING_APPROVAL: DesktopApprovals = {
  state: 'read', code: null,
  pending: [{ requestId: 'ap-1', toolName: 'write', callId: 'call-1', reason: '需要写文件', withdrawable: true }],
}

const PENDING_CLARIFICATION: DesktopClarifications = {
  state: 'read', code: null, deferred: [], receipts: [],
  pending: [{
    requestId: 'cl-1', run: { runSeq: 10, turn: 1 }, raisedAt: '2026-11-20T00:00:00Z',
    questions: [{
      questionId: 'q1', question: '选哪个仓库？', header: null, detail: null,
      options: [{ label: '华东', description: null }], multiSelect: false,
      intentKind: null, approveLabel: null,
    }],
  }],
}

describe('W8-B turn stream transcript', () => {
  it('renders parts in durable order inside one card per turn, without duplicating flat rows', () => {
    const node = renderSession({ turns: TURNS })
    const streams = node.querySelectorAll('.turn-stream')
    expect(streams).toHaveLength(1)
    const stream = streams[0]!
    // One user bubble (the covered flat row is not rendered twice), one assistant card.
    expect(stream.querySelectorAll('.user-message')).toHaveLength(1)
    expect(stream.querySelectorAll('.assistant-message')).toHaveLength(1)
    expect(stream.querySelector('.reply-body')?.textContent).toBe('库存充足')
    expect(stream.querySelectorAll('.stream-tool')).toHaveLength(2)
    expect(stream.querySelector('[data-tool-call="call-1"] .stream-tool-name')?.textContent).toBe('查看资料')
    expect(stream.querySelector('[data-tool-call="call-1"] .stream-tool')?.getAttribute('data-tool-name')).toBe('read')
    // Reasoning rides its own disclosure, not the reply body.
    expect(stream.querySelector('.reasoning-block')?.textContent).toContain('需要先读表')
    // The flat assistant blob must not appear a second time outside the stream.
    expect(node.querySelectorAll('.assistant-message')).toHaveLength(1)
  })

  it('anchors a pending approval inline at its guarded tool call and empties the strip', () => {
    const node = renderSession({ turns: TURNS, approvals: PENDING_APPROVAL })
    const card = node.querySelector('.turn-stream .approval-card')
    expect(card).not.toBeNull()
    expect(card?.getAttribute('data-approval-tool')).toBe('write')
    expect(card?.textContent).toContain('生成文件')
    // The card sits inside the same part slot as its tool row.
    const slot = card?.closest('.turn-stream-part')
    expect(slot?.querySelector('[data-tool-call="call-1"]')).not.toBeNull()
    // No unanchored pending remains — the strip does not render at all.
    expect(node.querySelector('.session-pending')).toBeNull()
  })

  it('keeps an unanchored approval in the pending strip', () => {
    const node = renderSession({
      turns: TURNS,
      approvals: { ...PENDING_APPROVAL, pending: [{ requestId: 'ap-2', toolName: 'exec', callId: null, reason: null, withdrawable: false }] },
    })
    expect(node.querySelector('.turn-stream .approval-card')).toBeNull()
    const pendingCard = node.querySelector('.session-pending .approval-card')
    expect(pendingCard?.getAttribute('data-approval-tool')).toBe('exec')
    expect(pendingCard?.textContent).toContain('处理数据')
  })

  it('anchors a pending clarification at the run\'s ask_user_question call', () => {
    const node = renderSession({ turns: TURNS, clarifications: PENDING_CLARIFICATION })
    const card = node.querySelector('.turn-stream .clarification-card')
    expect(card).not.toBeNull()
    expect(card?.textContent).toContain('选哪个仓库？')
    const slot = card?.closest('.turn-stream-part')
    expect(slot?.querySelector('[data-tool-call="call-2"]')).not.toBeNull()
    expect(node.querySelector('.session-pending')).toBeNull()
  })

  it('keeps a clarification whose run is not in the stream inside the strip', () => {
    const node = renderSession({
      turns: TURNS,
      clarifications: {
        ...PENDING_CLARIFICATION,
        pending: [{ ...PENDING_CLARIFICATION.pending[0]!, run: { runSeq: 999, turn: 9 } }],
      },
    })
    expect(node.querySelector('.turn-stream .clarification-card')).toBeNull()
    expect(node.querySelector('.session-pending .clarification-card')?.textContent).toContain('选哪个仓库？')
  })

  it('renders an uncovered echo after the turns instead of dropping it', () => {
    const node = renderSession({
      turns: TURNS,
      messages: [
        { role: 'user' as const, text: '查一下库存' },
        { role: 'assistant' as const, text: '库存充足' },
        { role: 'user' as const, text: '再查一下领英' },
      ],
      messageEditableRefs: ['req-1', null, 'req-2'],
    })
    const bubbles = node.querySelectorAll('.user-message')
    expect(bubbles).toHaveLength(2)
    expect(bubbles[1]?.textContent).toContain('再查一下领英')
    // The uncovered row sits after the turn stream in document order.
    const stream = node.querySelector('.turn-stream')
    const lastBubble = bubbles[bubbles.length - 1]
    expect(stream!.compareDocumentPosition(lastBubble!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('prepends an uncovered echo the log clock proves older than the turn window', () => {
    const node = renderSession({
      turns: TURNS,
      messages: [
        { role: 'user' as const, text: '窗口之前的提问', at: '1970-01-01T00:00:00.000Z' },
        { role: 'user' as const, text: '查一下库存' },
        { role: 'assistant' as const, text: '库存充足' },
        { role: 'user' as const, text: '再查一下领英' },
      ],
      messageEditableRefs: ['req-old', 'req-1', null, 'req-2'],
    })
    const stream = node.querySelector('.turn-stream')!
    const bubbles = [...node.querySelectorAll('.user-message')]
    expect(bubbles).toHaveLength(3)
    // Older-than-window echo precedes the stream; the rest keep flat order after it.
    expect(bubbles[0]!.textContent).toContain('窗口之前的提问')
    expect(stream.compareDocumentPosition(bubbles[0]!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
    expect(bubbles[2]!.textContent).toContain('再查一下领英')
    expect(stream.compareDocumentPosition(bubbles[2]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('falls back to the flat transcript when turns are absent or empty', () => {
    const absent = renderSession()
    expect(absent.querySelector('.turn-stream')).toBeNull()
    expect(absent.querySelectorAll('.user-message')).toHaveLength(1)
    expect(absent.querySelectorAll('.assistant-message')).toHaveLength(1)
    const empty = renderSession({ turns: [] })
    expect(empty.querySelector('.turn-stream')).toBeNull()
    expect(empty.querySelector('.reply-body')?.textContent).toBe('库存充足')
  })

  it('keeps settled approval facts in the tail while anchored waits sit inline', () => {
    const node = renderSession({
      turns: TURNS,
      approvals: {
        ...PENDING_APPROVAL,
        lapsed: [{ requestId: 'ap-0', toolName: 'exec', callId: null, reason: null, withdrawable: false, lapse: 'gone' }],
      },
    })
    expect(node.querySelector('.turn-stream .approval-card')).not.toBeNull()
    // Settled facts are not duplicated into the strip — they live in the conversation tail.
    expect(node.querySelector('.session-pending .approval-card')).toBeNull()
    expect(node.textContent).toContain('已失效')
  })

  it('keeps engineering names and diff counts out of the default DOM (X-C02, ADR-0546 §6.3)', () => {
    const engineeringTurns: readonly DesktopTurnStream[] = [{
      runSeq: 20, turn: 2, startedAt: 300, endedAt: 400, endKind: 'completed', endError: null,
      partsTruncated: false,
      parts: [
        { kind: 'user', requestId: 'req-2', text: '改一下标题', files: [], seq: 19 },
        { kind: 'tool', callId: 'call-3', name: 'bash', file: 'run.sh', turn: 2, step: 1,
          state: 'running', startedAt: 310, endedAt: null, added: null, removed: null, hunks: [],
          resultType: null, resultText: null, seq: 20 },
        { kind: 'tool', callId: 'call-4', name: 'apply_patch', file: 'listing.csv', turn: 2, step: 2,
          state: 'done', startedAt: 320, endedAt: 330, added: 12, removed: 4, hunks: [],
          resultType: null, resultText: null, seq: 21 },
      ],
    }]
    const node = renderSession({ turns: engineeringTurns })
    const streamText = node.querySelector('.turn-stream')?.textContent ?? ''
    // §6.3 banned words never reach the default view.
    expect(streamText).not.toContain('bash')
    expect(streamText).not.toContain('apply_patch')
    expect(streamText).not.toContain('+12')
    expect(streamText).not.toContain('−4')
    expect(streamText).not.toContain('tokens')
    // The verbs replace them.
    expect(streamText).toContain('处理数据')
    expect(streamText).toContain('修改文件')
    expect(streamText).toContain('进行中')
    expect(streamText).toContain('完成')
    // Raw facts survive on data-* attributes for the tech-detail path.
    expect(node.querySelector('[data-tool-call="call-3"] .stream-tool')?.getAttribute('data-tool-name')).toBe('bash')
    expect(node.querySelector('[data-tool-call="call-4"] .stream-tool')?.getAttribute('data-diff')).toContain('+12')
  })
})
