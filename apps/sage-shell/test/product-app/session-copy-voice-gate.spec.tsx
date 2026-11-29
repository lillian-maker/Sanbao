/** @vitest-environment jsdom */
/** X-C04 (ADR-0546 §6.3): the session-layer default-view banned-word gate. Five real
 *  states render through the same DesktopSessionView the product mounts; every visible
 *  text node outside a `[data-tech-detail]` subtree must speak business copy — no raw
 *  tool names, no KV/cache/tokens, no session ids or receipt numbers. */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DesktopSessionView, type DesktopSessionViewProps } from '../../src/product/app/desktop/session/session-view.js'
import type { DesktopTurnStream } from '../../src/product/app/desktop/session/session-turns.js'

const mounted: Array<() => void> = []
afterEach(() => { mounted.splice(0).forEach(dispose => dispose()); vi.unstubAllGlobals() })

function renderSession(overrides: Partial<DesktopSessionViewProps> = {}) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  container.className = 'sage-desktop'
  document.body.append(container)
  const root = createRoot(container)
  const props: DesktopSessionViewProps = {
    title: '校核事项',
    execution: 'idle',
    lastTurnEnd: null,
    paused: false,
    streamBroken: false,
    messages: [],
    ...overrides,
  }
  act(() => { root.render(createElement(DesktopSessionView, props)) })
  mounted.push(() => { act(() => root.unmount()); container.remove() })
  return container
}

/** §6.3 banned words, plus the machine shapes the copy-voice file rules already reject.
 *  Word-boundary for ascii tokens so camelCase identifiers never match. */
const SESSION_BANNED = [
  /\bbash\b/u, /\bapply_patch\b/u, /\btool\b/u, /\btoken(s)?\b/u, /\bKV\b/u, /\bCache\b/u,
  /\bsessionId\b/u, /\bcallId\b/u, /\brunSeq\b/u, /遥测/u, /KV Cache/u, /缓存命中/u,
  /会话 ?ID/u, /\/dream/u,
]

function visibleText(node: ParentNode): string {
  const clone = node.cloneNode(true) as HTMLElement
  for (const detail of clone.querySelectorAll('[data-tech-detail]')) detail.remove()
  return clone.textContent ?? ''
}

const TOOL_TURN: DesktopTurnStream = {
  runSeq: 1, turn: 1, startedAt: 100, endedAt: 200, endKind: 'completed', endError: null,
  partsTruncated: false,
  parts: [
    { kind: 'user', requestId: 'req-1', text: '查一下库存', files: [], seq: 0 },
    { kind: 'tool', callId: 'call-1', name: 'bash', file: 'run.sh', turn: 1, step: 1,
      state: 'done', startedAt: 110, endedAt: 120, added: 3, removed: 1, hunks: [],
      resultType: null, resultText: null, seq: 1 },
    { kind: 'tool', callId: 'call-2', name: 'apply_patch', file: 'listing.csv', turn: 1, step: 2,
      state: 'running', startedAt: 121, endedAt: null, added: null, removed: null, hunks: [],
      resultType: null, resultText: null, seq: 2 },
    { kind: 'text', turn: 1, step: 3, text: '库存数据已核对完毕。', interrupted: false, seq: 3 },
  ],
}

const FAILED_TURN: DesktopTurnStream = {
  runSeq: 2, turn: 1, startedAt: 100, endedAt: 200, endKind: 'error', endError: null,
  partsTruncated: false,
  parts: [
    { kind: 'user', requestId: 'req-2', text: '重试一次', files: [], seq: 0 },
    { kind: 'tool', callId: 'call-3', name: 'web_search', file: null, turn: 1, step: 1,
      state: 'failed', startedAt: 110, endedAt: 120, added: null, removed: null, hunks: [],
      resultType: null, resultText: null, seq: 1 },
  ],
}

function expectNoBannedWords(node: HTMLElement, label: string): void {
  const text = visibleText(node)
  const hits = SESSION_BANNED.filter((pattern) => pattern.test(text))
  expect(hits.map((pattern) => pattern.source), `${label}: banned words in default view — got ${JSON.stringify(text.slice(0, 200))}`).toEqual([])
}

describe('session default-view banned-word gate (X-C04, ADR-0546 §6.3)', () => {
  it('running with tool parts speaks verbs only', () => {
    const node = renderSession({ execution: 'executing', messages: [], turns: [TOOL_TURN] })
    expectNoBannedWords(node, 'running state')
    expect(node.textContent).toContain('处理数据')
    expect(node.textContent).toContain('修改文件')
  })

  it('completed with a reply and settled facts is clean', () => {
    const node = renderSession({
      execution: 'idle',
      messages: [
        { role: 'user', text: '查一下库存' },
        { role: 'assistant', text: '库存数据已核对完毕。' },
      ],
      turns: [TOOL_TURN],
    })
    expectNoBannedWords(node, 'completed state')
  })

  it('waiting for approval names the verb, not the tool', () => {
    const node = renderSession({
      execution: 'executing',
      messages: [],
      turns: [TOOL_TURN],
      approvals: { state: 'read', code: null, at: null, lapsed: [], receipts: [], pending: [{ requestId: 'approval:1', toolName: 'apply_patch', callId: 'call-2', reason: '需要写入 listing.csv', withdrawable: true, raisedAt: '2026-11-28T00:00:00Z' }] },
    })
    expectNoBannedWords(node, 'approval state')
  })

  it('failed turn shows one named failure, not the raw message twice', () => {
    const node = renderSession({
      execution: 'idle',
      lastTurnEnd: 'error',
      messages: [],
      turns: [FAILED_TURN],
      replyError: { code: 'TIMEOUT', message: 'upstream timeout after 30s' },
    })
    expectNoBannedWords(node, 'failed state')
    // The raw machine message must not reach the default view anywhere.
    expect(visibleText(node)).not.toContain('upstream timeout after 30s')
    // Exactly one named failure home in the transcript (the tail card); the turn row
    // carries only the pointer sentence.
    expect(node.querySelectorAll('.turn-failure-note')).toHaveLength(1)
  })

  it('empty state greets without engineering words', () => {
    const node = renderSession({ execution: 'idle', messages: [] })
    expectNoBannedWords(node, 'empty state')
    expect(node.querySelector('.session-empty')?.textContent).toContain('你好')
  })

  it('stream-broken fallback (flat transcript) stays clean', () => {
    const node = renderSession({
      execution: 'idle',
      streamBroken: true,
      messages: [
        { role: 'user', text: '查一下库存' },
        { role: 'assistant', text: '库存数据已核对完毕。' },
      ],
    })
    expectNoBannedWords(node, 'stream-broken state')
  })
})
