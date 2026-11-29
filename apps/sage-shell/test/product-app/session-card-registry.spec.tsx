/** @vitest-environment jsdom */
/** X-C06 (ADR-0546 §4.4): the card registry. Every registered kind gets a component
 *  test; the unknown-kind branch renders nothing and never the raw JSON (C10's honest
 *  absence). Keys and copy come from the assembly (X-C05) — the registry only maps. */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { assembleConversation } from '../../src/product/app/desktop/session/session-assembly.js'
import { renderNode, type RenderNodeContext } from '../../src/product/app/desktop/session/session-card-registry.js'
import { SessionTurnStatus } from '../../src/product/app/desktop/session/session-turn-status.js'
import { SessionReceiptLine } from '../../src/product/app/desktop/session/session-receipt-line.js'
import { SessionFailureCard } from '../../src/product/app/desktop/session/session-failure-card.js'

const mounted: Array<() => void> = []
afterEach(() => { mounted.splice(0).forEach(dispose => dispose()); vi.unstubAllGlobals() })

function render(element: React.ReactNode): HTMLElement {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => { root.render(element) })
  mounted.push(() => { act(() => root.unmount()); container.remove() })
  return container
}

const TURNS = [{
  runSeq: 1, turn: 1, startedAt: 1_000, endedAt: 4_000, endKind: 'completed', endError: null,
  partsTruncated: false,
  parts: [
    { kind: 'user' as const, requestId: 'req-1', text: '查库存', files: [], seq: 0 },
    { kind: 'tool' as const, callId: 'c1', name: 'bash', file: 'run.sh', turn: 1, step: 1,
      state: 'done' as const, startedAt: 1_100, endedAt: 1_200, added: null, removed: null, hunks: [],
      resultType: null, resultText: null, seq: 1 },
    { kind: 'text' as const, turn: 1, step: 2, text: '库存充足。', interrupted: false, seq: 2 },
  ],
}]

describe('turn-status card', () => {
  it('completed headline collapses the stats; steps live in the disclosure', () => {
    const nodes = assembleConversation({ executing: false, turns: TURNS })
    const status = nodes.find((node) => node.kind === 'turn-status')
    const node = render(createElement(SessionTurnStatus, { node: status! }))
    expect(node.querySelector('.session-turn-headline')?.textContent).toContain('已完成')
    expect(node.querySelector('.session-turn-headline')?.textContent).not.toContain('查阅 0')
    const steps = node.querySelector<HTMLElement>('.session-turn-steps')
    expect(steps?.querySelectorAll('.session-step-row')).toHaveLength(1)
    // Steps are collapsed by default — content is real, collapse is presentation.
    expect(steps?.querySelector('.session-step-row')?.textContent).toContain('处理数据')
    expect(steps?.getAttribute('open')).toBeNull()
  })
  it('running headline names the live verb; no steps means no disclosure', () => {
    const nodes = assembleConversation({
      executing: true,
      turns: [{
        ...TURNS[0]!, endKind: null, endedAt: null,
        parts: [
          { kind: 'user', requestId: 'req-1', text: '查库存', files: [], seq: 0 },
          { kind: 'tool', callId: 'c1', name: 'read', file: '/tmp/stock.csv', turn: 1, step: 1,
            state: 'running', startedAt: 1_100, endedAt: null, added: null, removed: null, hunks: [],
            resultType: null, resultText: null, seq: 1 },
        ],
      }],
    })
    const status = nodes.find((node) => node.kind === 'turn-status')
    const node = render(createElement(SessionTurnStatus, { node: status! }))
    expect(node.querySelector('.session-turn-headline')?.textContent).toBe('正在查看资料：stock.csv')
    expect(node.querySelector('.session-turn-steps')).not.toBeNull()
  })
})

describe('receipt line', () => {
  it('renders the settled wording; requestId rides data-*, never the text', () => {
    const nodes = assembleConversation({
      executing: false, turns: TURNS,
      approvalReceipts: [{ requestId: 'ap-9', outcome: 'allowed-once', submittedAt: '2026-11-28T00:00:00Z', verifyOnly: false }],
    })
    const receipt = nodes.find((node) => node.kind === 'receipt')
    const node = render(createElement(SessionReceiptLine, { node: receipt! }))
    expect(node.querySelector('.session-receipt-text')?.textContent).toContain('允许这一次')
    expect(node.querySelector('.session-receipt-line')?.getAttribute('data-request-id')).toBe('ap-9')
    expect(node.textContent).not.toContain('ap-9')
  })
})

describe('failure card', () => {
  it('retry only with the wire action; actions call back through the registry consumer', () => {
    const nodes = assembleConversation({
      executing: false, replyActions: ['retry'],
      turns: [{ ...TURNS[0]!, endKind: 'error', endedAt: 2_000 }],
    })
    const failure = nodes.find((node) => node.kind === 'failure')
    const node = render(createElement(SessionFailureCard, {
      node: failure!,
      onAction: (action) => { node.dataset.lastAction = action },
    }))
    expect(node.querySelectorAll('.session-failure-actions button')).toHaveLength(2)
    const retry = node.querySelector<HTMLButtonElement>('button[data-failure-action="retry"]')
    retry?.click()
    expect(node.dataset.lastAction).toBe('retry')
  })
  it('without retry action only 去设置 shows', () => {
    const nodes = assembleConversation({
      executing: false,
      turns: [{ ...TURNS[0]!, endKind: 'error', endedAt: 2_000 }],
    })
    const failure = nodes.find((node) => node.kind === 'failure')
    const node = render(createElement(SessionFailureCard, { node: failure! }))
    expect(node.querySelectorAll('.session-failure-actions button')).toHaveLength(1)
    expect(node.querySelector('button[data-failure-action="open-settings"]')?.textContent).toBe('去设置')
    expect(node.querySelectorAll('button[data-failure-action="retry"]')).toHaveLength(0)
  })
})

describe('registry dispatch', () => {
  const ctx: RenderNodeContext = {
    renderUser: (node) => createElement('div', { className: 'user-stub' }, node.text),
    renderAnswer: (node) => createElement('div', { className: 'answer-stub' }, node.markdown),
  }

  it('dispatches every kind through renderNode', () => {
    const nodes = assembleConversation({ executing: false, turns: TURNS })
    for (const node of nodes) {
      const out = renderNode(node, ctx)
      if (node.kind === 'artifact' || node.kind === 'suggestions' || node.kind === 'history-gap') {
        expect(out, `${node.kind} is registered but not yet rendered`).toBeNull()
        continue
      }
      expect(out, `${node.kind} must produce a card`).not.toBeNull()
    }
  })
  it('unknown kind renders nothing and never JSON', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const forged = { kind: 'mystery-kind', key: 'x', text: '{"leak":true}' } as unknown as Parameters<typeof renderNode>[0]
    const out = renderNode(forged, ctx)
    expect(out).toBeNull()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('mystery-kind'))
    warn.mockRestore()
  })
})
