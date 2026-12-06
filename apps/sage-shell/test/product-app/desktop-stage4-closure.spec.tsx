/** @vitest-environment jsdom */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DesktopSessionView } from '../../src/product/app/desktop/session/session-view.js'
import { scrubTrajectoryText } from '../../src/product/models/trajectory-export.js'
import type { DesktopArtifacts } from '../../src/product/app/desktop/client/client.js'

const mounted: Array<() => void> = []
beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })
afterEach(() => { mounted.splice(0).forEach((dispose) => dispose()); vi.unstubAllGlobals() })

describe('Stage 4 dynamic Chat closure wiring', () => {
  it('wires toolResults, interactive plans with estimate confirmation, preflight deliverableContract, acceptance history, anchors locator, and trajectory export', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : {}
      if (url.endsWith('/.sage/plans') && body.action === 'prepare-step') {
        return Response.json({
          state: 'prepared',
          planId: String(body.planId),
          stepNo: Number(body.stepNo),
          card: {
            confirmationId: 'conf:s4-1',
            preparedAt: '2026-12-07T00:00:00Z',
            effect: 'not-yet-happened',
            target: { matterRef: 'matter:s4', revisionRef: 'rev:1' },
            action: { type: 'plan-step', scope: 'revision' },
            resources: [{ kind: 'execution-environment', state: 'selected', ref: 'ws:1' }],
            prerequisites: [{ name: 'execution-environment', state: 'met', note: 'environment-chosen' }],
            costEstimate: { state: 'unavailable', note: 'estimate-unavailable' },
          },
        })
      }
      if (url.endsWith('/.sage/plans') && body.action === 'accept') {
        return Response.json({ state: 'ok', planId: String(body.planId) })
      }
      return Response.json({ state: 'refused', code: 'stub-unwired' })
    })
    vi.stubGlobal('fetch', fetchMock)

    const artifacts: DesktopArtifacts = {
      state: 'read',
      cards: [{
        artifactId: 'art:s4-1',
        name: '报价核算表.csv',
        kind: 'table',
        bytes: 512,
        state: 'ready',
        preflight: { status: 'warning', summary: '建议复核币种汇率', checks: ['preflight-currency'] },
      }],
      preview: { state: 'closed' },
    }
    const readAnchors = vi.fn(async () => ({
      kind: 'read' as const,
      anchors: [{ runSeq: 2, turn: 1, promptPreview: '请核算欧洲仓利润率' }],
    }))
    const locateAnchor = vi.fn(async (runSeq: number) => ({
      kind: 'located' as const,
      runSeq,
      turn: 1,
      promptPreview: '请核算欧洲仓利润率',
    }))
    const onPlansChanged = vi.fn()

    const container = document.createElement('div')
    container.className = 'sage-desktop'
    document.body.append(container)
    const root = createRoot(container)
    mounted.push(() => { act(() => root.unmount()); container.remove() })

    act(() => {
      root.render(createElement(DesktopSessionView, {
        title: '阶段4闭环测试',
        execution: 'idle',
        lastTurnEnd: 'completed',
        paused: false,
        streamBroken: false,
        matterRef: 'matter:s4',
        sessionId: 'sess:s4',
        messages: [
          { role: 'user', text: '请核算欧洲仓利润率' },
          { role: 'assistant', text: '已完成报价核算。' },
        ],
        toolResults: {
          state: 'read',
          results: [{
            resultId: 'tr:1',
            tool: 'margin',
            title: '利润率核算',
            at: '',
            turn: 1,
            state: 'read',
            fields: [{ kind: 'table', columns: ['SKU', '净利率'], rows: [['EU-01', '24%']] }],
          }],
        },
        plans: {
          state: 'read',
          plans: [{
            planId: 'plan:s4',
            title: '三步定价方案',
            state: 'draft',
            steps: [{ stepNo: 1, title: '核对头程运费', readiness: 'ready', readinessNote: '工作区已绑定' }],
          }],
          lastStepRun: null,
        },
        onPlansChanged,
        artifacts,
        acceptance: {
          state: 'read',
          decisions: [{
            decisionId: 'dec:1',
            matterRef: 'matter:s4',
            outcome: 'returned',
            reason: '补充税务条款',
            artifactVersion: 'art:s4-0',
            decidedAt: '2026-12-06T12:00:00Z',
          }],
          locks: [],
        },
        onReadAnchors: readAnchors,
        onLocateAnchor: locateAnchor,
      }))
    })

    // 1. ToolResults rendered in conversation-tail BEFORE data-transcript-end
    const tail = container.querySelector('.conversation-tail')
    expect(tail?.lastElementChild?.hasAttribute('data-transcript-end')).toBe(true)
    expect(container.querySelector('.tool-results-section')?.textContent).toContain('EU-01')

    // 2. DeliveryAcceptanceCard shows preflight deliverableContract & acceptance history
    expect(container.querySelector('.delivery-contract-check')?.textContent).toContain('报价核算表.csv · 建议复核币种汇率')
    expect(container.querySelector('.delivery-history-fold')?.textContent).toContain('补充税务条款')

    // 3. Interactive Plan Card prepare-step opens SessionEstimatePanel honestly + acceptPlan works
    const prepareBtn = container.querySelector<HTMLButtonElement>('button[aria-label="准备确认卡 三步定价方案 第 1 步"]')!
    await act(async () => { prepareBtn.click() })
    expect(container.querySelector('.sage-estimate-panel')?.textContent).toContain('当前无法获取参考估算')

    const acceptBtn = container.querySelector<HTMLButtonElement>('button[aria-label="签收方案 三步定价方案"]')!
    await act(async () => { acceptBtn.click() })
    expect(onPlansChanged).toHaveBeenCalledTimes(1)

    // 4. Right rail archive exposes on-demand 轮次定位 (no 锚点 word) & trajectory export button
    await act(async () => { container.querySelector<HTMLButtonElement>('button[aria-label="侧面板"]')!.click() })
    expect(container.querySelector('.session-page')?.textContent).not.toContain('锚点')
    const readAnchorsBtn = container.querySelector<HTMLButtonElement>('button[aria-label="读取轮次列表"]')!
    await act(async () => { readAnchorsBtn.click() })
    expect(readAnchors).toHaveBeenCalledTimes(1)
    const locateBtn = container.querySelector<HTMLButtonElement>('button[aria-label="定位运行 2"]')!
    await act(async () => { locateBtn.click() })
    expect(locateAnchor).toHaveBeenCalledWith(2)
    expect(container.querySelector('button[aria-label="导出脱敏轨迹"]')).not.toBeNull()
  })

  it('scrubs Bearer tokens, home paths, and contact PII during trajectory export', () => {
    const raw = 'Authorization: Bearer example-tok_1234567890 in /Users/alice/work by alice@example.com'
    const clean = scrubTrajectoryText(raw)
    expect(clean).not.toContain('example-tok_1234567890')
    expect(clean).toContain('Bearer [REDACTED_TOKEN]')
    expect(clean).toContain('~/work')
    expect(clean).toContain('[REDACTED_EMAIL]')
  })
})
