/**
 * Live Electron visual signoff runner for Wave 2E CUX-11 (ADR-0600).
 *
 * Boots the compiled desktop shell inside an isolated Electron BrowserWindow backed by
 * `serveDesktopDocument` + stateful in-memory `/.sage/*` handlers (no host process, no
 * user data dir, no child process spawn) and verifies reachable Figma audit-04 frames,
 * SessionMainColumn nodes, Action Dock swap/scopes/quota (Frame 761:2), Delivery Acceptance
 * & Playbook flow, Content Review 5-phase flow, SideChatDrawer + 6-Tab ArtifactRail,
 * 12-turn folding + empty templates, five visual styles plus legacy dark compatibility,
 * light/dark, density/content-width/viewport matrices, real 200% page zoom and reduced motion.
 */
import assert from 'node:assert/strict'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, nativeTheme, protocol } from 'electron'

import { SAGE_APP_ORIGIN } from '../lib/product/contracts.js'
import { serveDesktopDocument } from '../lib/main/shell/desktop-document.js'
import { FramePolicy } from '../lib/main/shell/frame-policy.js'
import { createSageWindow, loadTrustedUrl } from '../lib/main/shell/window.js'
import { probePngContent } from '../test/support/png-content-probe.mjs'
import { exitProbe, guardProbeStdio } from '../test/support/probe-exit.mjs'
import { inspectChatPresentation, assertChatPresentation } from '../test/support/chat-presentation-probe.mjs'
import { verifySideChatWindow } from '../test/support/side-chat-window-probe.mjs'

const OUT_DIR = fileURLToPath(new URL('../../../tmp/outputs/cux11-visual', import.meta.url))
const PROFILE_DIR = fileURLToPath(new URL('../../../tmp/outputs/cux11-profile', import.meta.url))
const BASE_MS = Date.parse('2026-12-02T14:35:00.000Z')
const NOW = '2026-12-02T14:40:00.000Z'

guardProbeStdio()
rmSync(PROFILE_DIR, { recursive: true, force: true })
mkdirSync(PROFILE_DIR, { recursive: true })
app.setPath('userData', join(PROFILE_DIR, 'userData'))
app.setPath('sessionData', join(PROFILE_DIR, 'sessionData'))
app.disableHardwareAcceleration()
app.on('window-all-closed', () => {})

const STYLES = ['sage', 'sharp-electric', 'fashion-editorial', 'comfortable-legible', 'minimal-focus', 'dark']
const THEMES = ['light', 'dark']
const VIEWPORTS = [
  { name: '1440x900', width: 1440, height: 900, frameId: '633:2' },
  { name: '1024x900', width: 1024, height: 900, frameId: '709:2' },
  { name: '880x600', width: 880, height: 600, frameId: 'spec-9' },
  { name: '800x900', width: 800, height: 900, frameId: '712:2' },
]

const SESSION_BANNED = [
  /\bbash\b/u, /\bapply_patch\b/u, /\btool\b/u, /\btoken(s)?\b/u, /\bKV\b/u, /\bCache\b/u,
  /\bsessionId\b/u, /\bcallId\b/u, /\brunSeq\b/u, /遥测/u, /KV Cache/u, /缓存命中/u,
  /会话 ?ID/u, /\/dream/u, /\brequestId\b/u, /有效上下文指纹/u, /候选产物/u, /\bunsent\b/u,
  /\btoolCallId\b/u, /\bprovider\b/u, /回执\s+[a-z0-9:-]{6,}/iu, /记录号\s+[a-z0-9:-]{4,}/iu,
]

protocol.registerSchemesAsPrivileged([
  { scheme: 'dsh-app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
])

function makeTurn(index, opts = {}) {
  const userText = opts.userText ?? `第 ${index} 轮：请核对 US 站核心 ASIN 投放与转化表现。`
  const answerText = opts.answerText ?? `第 ${index} 轮已完成归因拆解：主推款点击率提升 14.2%，建议把高曝光长尾词迁入独立精准组。`
  const reasoning = opts.reasoning ?? '已比对最近 14 天搜索词报告与广告活动转化路径。'
  const parts = [
    { kind: 'user', requestId: `req-u-${100 + index}`, text: userText, files: [], seq: index * 10 + 1 },
    { kind: 'reasoning', turn: index, step: 1, text: reasoning, interrupted: false, seq: index * 10 + 2 },
    ...(opts.withSubagent
      ? [{
          kind: 'tool',
          callId: `call-sub-tool-${index}`,
          name: 'invoke_subagent',
          file: null,
          turn: index,
          step: 2,
          state: 'completed' === opts.subagentState ? 'done' : 'done',
          startedAt: BASE_MS + index * 1000 + 100,
          endedAt: BASE_MS + index * 1000 + 900,
          added: null,
          removed: null,
          hunks: [],
          resultType: 'text',
          resultText: '已完成子专家协作分工汇总。',
          seq: index * 10 + 3,
        }]
      : []),
    ...(opts.withTool
      ? [{
          kind: 'tool',
          callId: `call-t-${index}`,
          name: 'read_file',
          file: opts.file ?? '/workspace/amazon-us-q4/reports/search-terms.csv',
          turn: index,
          step: 2,
          state: opts.toolState ?? 'done',
          startedAt: BASE_MS + index * 1000,
          endedAt: BASE_MS + index * 1000 + 420,
          added: 12,
          removed: 3,
          hunks: [{ old: 'broad_match_bid=1.20', new: 'exact_match_bid=0.95' }],
          resultType: 'text',
          resultText: '已完成 search-terms.csv 词根转化归因。',
          seq: index * 10 + 4,
        }]
      : []),
    { kind: 'text', turn: index, step: 3, text: answerText, interrupted: false, seq: index * 10 + 5 },
  ]
  return {
    runSeq: 100 + index,
    turn: index,
    startedAt: BASE_MS + index * 1000,
    endedAt: opts.running ? null : BASE_MS + index * 1000 + 2500,
    endKind: opts.running ? null : 'completed',
    endError: null,
    partsTruncated: false,
    parts,
  }
}

function createScenarioMock() {
  let scenario = 'base-parallel'
  let sideChatPreview = null
  let preferences = {
    theme: 'light',
    language: 'zh',
    density: 'comfortable',
    fontStyle: 'sans',
    contentWidth: 'standard',
    terminalTheme: 'follow',
    fileIcons: 'product',
    iconAppearance: 'system',
    style: 'sage',
  }

  let acceptanceState = { decisions: [], locks: [] }
  let playbookSaved = false
  let reviewState = {
    rewrittenText: null,
    rewrittenAt: null,
    findings: [
      {
        findingId: 'find-1',
        reportId: 'rep-cux11-1',
        category: '广告合规宣传语',
        severity: 'high',
        quote: 'Best #1 Guaranteed Fat Burner in Amazon US',
        suggestion: 'Supports daily metabolic wellness with balanced botanical extracts',
        basis: 'Amazon US Restricted Products Policy §4.2（禁用绝对最高级与医疗疗效宣称）',
        status: 'pending',
        appliedAt: null,
        dismissedAt: null,
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        findingId: 'find-2',
        reportId: 'rep-cux11-1',
        category: '价格对比口径',
        severity: 'medium',
        quote: 'Lowest Price Ever — Save 70% Today Only',
        suggestion: 'Limited-time seasonal offer available for Prime members',
        basis: 'FTC 参考价合规规范 §233.1',
        status: 'pending',
        appliedAt: null,
        dismissedAt: null,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
  }

  const workspaces = [
    {
      workspaceId: 'ws-amz-us',
      path: '/workspace/amazon-us-q4',
      title: 'Amazon US 旺季运营',
      icon: '方格',
      color: '蓝',
      description: '北美站 Q4 备货、广告归因与内容合规工作区',
      sessionCount: 3,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ]

  const matterMeta = {
    'matter-cux11-main': { title: '黑五广告归因与合规交付验收', partition: 'in-progress', updatedAt: NOW },
    'matter-cux11-empty': { title: '新建 US 站选品评估空白任务', partition: 'in-progress', updatedAt: NOW },
    'matter-cux11-long': { title: 'Q4 连续 15 轮经营复盘长会话', partition: 'in-progress', updatedAt: NOW },
  }

  const matterListItems = Object.entries(matterMeta).map(([ref, m], idx) => ({
    itemId: `item-${idx + 1}`,
    matterRef: ref,
    title: m.title,
    workspaceRef: 'ws-amz-us',
    workspaceTitle: workspaces[0].title,
    partition: m.partition,
    triggers: [],
    acceptanceCandidateCount: 0,
    lifecycle: 'active',
    updatedAt: m.updatedAt,
    pinned: true,
    unread: false,
  }))

  let activeMatterId = 'matter-cux11-main'

  const resetAcceptanceAndReview = () => {
    acceptanceState = { decisions: [], locks: [] }
    playbookSaved = false
    reviewState = {
      rewrittenText: null,
      rewrittenAt: null,
      findings: reviewState.findings.map((f) => ({ ...f, status: 'pending', appliedAt: null, dismissedAt: null })),
    }
  }

  const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })

  const buildArtifacts = () => {
    if (scenario === 'empty' || scenario === 'approval-scope' || scenario === 'approval-receipts' || scenario === 'quota-exhausted' || scenario === 'running-edit') {
      return { state: 'read', cards: [], preview: { state: 'closed' } }
    }
    const cards = [
      { artifactId: 'art-rep-1', name: 'US站黑五广告投放复盘.md', kind: 'markdown', bytes: 4280, state: 'ready', preflight: { status: 'passed', summary: '结构与口径校验通过' } },
      { artifactId: 'art-csv-2', name: 'asin-bid-plan.csv', kind: 'spreadsheet', bytes: 1890, state: 'ready' },
    ]
    const previewOpen = sideChatPreview ?? (scenario === 'rail-6-tabs' || scenario === 'side-chat' || scenario === 'narrow-matrix')
    return {
      state: 'read',
      cards,
      preview: previewOpen
        ? { state: 'ready', artifactId: 'art-rep-1', name: 'US站黑五广告投放复盘.md', expanded: false, window: false }
        : { state: 'closed' },
    }
  }

  const buildDesktopState = () => {
    const isEmpty = scenario === 'empty'
    const isLong = scenario === 'long-15'
    const isRunningEdit = scenario === 'running-edit'
    const turns = isEmpty
      ? []
      : isLong
        ? Array.from({ length: 15 }, (_, idx) => makeTurn(idx + 1, { withTool: idx === 14 }))
        : isRunningEdit
          ? [makeTurn(1, { withTool: true }), makeTurn(2, { withTool: true, running: true, toolState: 'running', answerText: '正在对比欧洲五国站 VAT 申报口径并更新合规草稿…' })]
          : [makeTurn(1, { withTool: true, withSubagent: scenario === 'base-parallel', answerText: '已完成第 1 轮归因分析。请点击下方「待您验收的成果」或查看「内容审核报告」，需要补充可随时追问。\n\n```json\n{"acos": "18.4%", "roas": 5.43}\n```' })]
    if (scenario === 'running-long') turns.splice(0, turns.length, makeTurn(1, { withTool: true, running: true, toolState: 'running', file: '/workspace/' + '旺季广告经营分析明细'.repeat(12) + '.csv' }))

    const stateEnd = { 'state-stopped': 'stopped', 'state-failed': 'error', 'state-unknown': null }[scenario]
    if (scenario.startsWith('state-')) {
      turns[0].endKind = stateEnd
      turns[0].endedAt = stateEnd === null ? null : BASE_MS + 3500
      turns[0].endError = stateEnd === 'error' ? { code: 'timeout', message: 'fixture timeout' } : null
    }
    const transcript = turns.flatMap((t) => [
      { role: 'user', text: t.parts.find((p) => p.kind === 'user')?.text ?? '', source: 'history', at: new Date(t.startedAt).toISOString(), attachments: [], messageRef: `req-u-${t.runSeq}` },
      ...(t.endKind === null ? [] : [{ role: 'assistant', text: t.parts.find((p) => p.kind === 'text')?.text ?? '', source: 'history', at: new Date(t.endedAt ?? t.startedAt + 500).toISOString(), attachments: [] }]),
    ])

    const showApprovalScope = scenario === 'approval-scope'
    const showReceipts = scenario === 'approval-receipts'
    const approvals = {
      state: 'read',
      pending: showApprovalScope
        ? [{ requestId: 'appr-cux11-1', toolName: 'mcp__kb_agent_qa__search_docs', callId: 'call-appr-1', reason: '检索广告政策合规知识库以验证 US 站违禁词条款。', withdrawable: true }]
        : [],
      lapsed: [],
      receipts: showApprovalScope ? 'malformed-fixture' : showReceipts
        ? [
            { requestId: 'rec-ok-1', state: 'effective', outcome: 'allowed-once', submittedAt: NOW, code: null, verifyOnly: false },
            { requestId: 'rec-rej-1', state: 'effective', outcome: 'rejected', submittedAt: NOW, code: null, verifyOnly: false },
          ]
        : [],
      code: null,
    }

    const attachments = {
      state: 'read',
      items: scenario === 'rail-6-tabs' || scenario === 'side-chat' || scenario === 'base-parallel'
        ? [{ itemId: 'att-1', name: 'search-terms-q4.csv', bytes: 12480, stage: 'stored', sentBytes: 12480, code: null }]
        : [],
    }

    const reviews = scenario === 'review-flow' || scenario === 'rail-6-tabs' || scenario === 'side-chat'
      ? {
          state: 'read',
          capturedAt: NOW,
          reports: [{
            reportId: 'rep-cux11-1',
            matterId: activeMatterId,
            artifactId: 'art-rep-1',
            verdict: '发现 2 处合规风险',
            expertIds: ['AGT-001', 'AGT-002'],
            createdAt: NOW,
            updatedAt: NOW,
            rewrittenText: reviewState.rewrittenText,
            rewrittenAt: reviewState.rewrittenAt,
          }],
          findings: reviewState.findings,
        }
      : { state: 'read', capturedAt: NOW, reports: [], findings: [] }

    const sessionEdits = isRunningEdit
      ? {
          state: 'read',
          records: [{
            editId: 'edit-1',
            messageRef: 'req-u-101',
            activeVersion: 2,
            versions: [
              { version: 1, text: '第 1 轮：请核对 US 站核心 ASIN 投放。', at: NOW },
              { version: 2, text: '第 1 轮：请核对 US 站核心 ASIN 投放与转化表现（已补充长尾词过滤）。', at: NOW },
            ],
          }],
        }
      : { state: 'read', records: [] }

    return {
      service: {
        status: 'unavailable',
        reason: 'authenticated',
        auth: { status: 'signed-in', displayName: 'Sage 卖家' },
        correlation: 'cux11:1',
        command: null,
      },
      runtime: { status: 'ready', message: 'private-actor', retryable: false },
      onboarding: { state: 'read', completed: true },
      activeContext: {
        state: 'active',
        matterId: activeMatterId,
        revisionId: 'rev-cux11-1',
        workspaceRef: 'ws-amz-us',
        contextGeneration: 1,
        frameGeneration: 1,
      },
      workspaces: {
        source: 'workspace-follow',
        state: 'read',
        reason: null,
        entries: workspaces,
        order: ['ws-amz-us'],
        archivedSessions: 0,
        frames: 1,
        unapplied: 0,
      },
      matterList: {
        state: 'read',
        code: null,
        items: matterListItems,
        counts: { action: 0, inProgress: 3, acceptance: 0 },
      },
      matterLinks: {
        state: 'read',
        links: Object.keys(matterMeta).map((mRef) => ({
          matterRef: mRef,
          workspaceRef: 'ws-amz-us',
          workspacePath: workspaces[0].path,
          linkedAt: NOW,
          isDefault: true,
        })),
        trail: [],
      },
      matter: {
        schemaVersion: 'sage.matter-view.v1',
        projectionSource: 'live',
        matter: {
          matterId: activeMatterId,
          currentRevisionId: 'rev-cux11-1',
          goal: matterMeta[activeMatterId]?.title ?? '黑五广告归因与合规交付验收',
        },
        actionability: 'allowed',
        authorizationState: 'authorized',
        compatibilityOutcome: 'equivalent',
        availabilityState: 'available',
      },
      sessionChannel: {
        state: isEmpty ? 'no-session' : 'read',
        sessionId: isEmpty ? null : `sess-${activeMatterId}`,
        sessionTitle: matterMeta[activeMatterId]?.title ?? '黑五广告归因',
        execution: isRunningEdit || scenario === 'running-long' ? 'executing' : 'idle',
        paused: false,
        streamBroken: scenario === 'stream-broken',
        lastTurnEnd: isEmpty || isRunningEdit || scenario === 'running-long' ? null : scenario.startsWith('state-') ? stateEnd : 'completed',
        transcript,
        turns,
        pending: [],
        queue: { state: 'read', occurrences: [], reason: null },
        commands: [{ name: 'plan', description: '生成分步执行计划' }],
        goal: null,
        lastCommand: null,
        agentPreset: 'AGT-001',
        turnProcess: { turn: turns.length || null, durationMs: 3200, endedAt: BASE_MS + 3200, iterations: 1, retries: 0, fileWrites: [] },
      },
      sessionApprovals: approvals,
      sessionClarifications: { state: 'read', pending: [], deferred: [], receipts: [], code: null },
      modelQueue: { state: 'read', verdict: 'idle', retries: [], verifyOnly: false, reason: null },
      plans: { state: 'read', plans: [] },
      terminal: { state: 'no-session', reason: null, terminals: [] },
      jobs: { state: 'no-session', reason: null, jobs: [] },
      toolResults: { state: 'read', results: [] },
      sideChats: {
        state: 'read',
        code: null,
        items: Array.from({ length: scenario === 'rail-6-tabs' ? 18 : 1 }, (_, index) => ({ sideChatId: `sc-cux11-${index + 1}`, sessionId: `sess-${activeMatterId}`, atSeq: index + 1, createdAt: NOW, execution: 'idle', lastTurnEnd: 'completed' })),
      },
      sessionEdits,
      sessionMessageFlags: { state: 'read', flags: [] },
      capability: { observed: true, agentPresets: [{ id: 'agt-001', state: 'enabled' }, { id: 'agt-002', state: 'enabled' }] },
      runtimeCapabilities: {
        state: 'read',
        sandboxMode: 'workspace-write',
        agentTeamEnabled: true,
        worktreeIsolationEnabled: true,
        sessionSearchEnabled: true,
        commerceOperatorsMcpEnabled: true,
        companionBrowserEnabled: true,
        pairingCode: null,
        pairingExpiresAt: null,
      },
      artifacts: buildArtifacts(),
      acceptance: { state: 'read', decisions: acceptanceState.decisions, locks: acceptanceState.locks },
      attachments,
      reviews,
      readout: {
        diagnostics: {
          appVersion: '0.2.1-visual',
          build: { distribution: 'internal', trialBuild: false, signingMode: 'local-self-signed', notarized: false },
          dataRoot: '/tmp/sage-cux11-root',
          harnessVersion: 'visual-harness',
          protocolVersion: '2026-12',
          profileGeneration: 'gen-cux11',
          manifestSha256Short: 'cux11vis',
          manifestVerified: true,
        },
        knowledge: { state: 'read', bases: [], repoWiki: { projects: [] }, expertKnowledgeBindings: [] },
        collaboration: { state: 'read', projects: [], issues: [], discussions: [] },
        modelConfig: { routeMetrics: null, routing: { state: 'read', rules: [] } },
      },
      usage: scenario === 'quota-exhausted'
        ? { state: 'read', plan: { remaining: 0, total: 100 }, resources: { remaining: 20, total: 100 }, readAt: NOW }
        : { state: 'read', plan: { remaining: 880, total: 1000 }, resources: { remaining: 476, total: 500 }, readAt: NOW },
      usageTokens: { state: 'read', pressureTokens: 18400, contextWindow: 128000, readAt: NOW },
      notifications: { state: 'read', items: [], unread: 0 },
      playbooks: {
        state: 'read',
        playbooks: playbookSaved
          ? [{ playbookId: 'pb-1', name: 'US站黑五广告投放复盘.md 标准流程', steps: [], createdAt: NOW, updatedAt: NOW }]
          : [],
      },
      playbookRuns: [],
    }
  }

  return {
    setScenario(nextScenario, matterRef = 'matter-cux11-main') {
      scenario = nextScenario
      activeMatterId = matterRef
      if (nextScenario === 'delivery-accepted') {
        acceptanceState = { decisions: [{ decisionId: 'dec-tone-success', matterRef, outcome: 'accepted', reason: '', artifactVersion: 'art-rep-1', decidedAt: NOW }], locks: [] }
      }
    },
    setSideChatPreview(value) { sideChatPreview = value },
    resetInteractions: resetAcceptanceAndReview,
    async handleRequest(request) {
      const url = new URL(request.url)
      if (!url.pathname.startsWith('/.sage/')) return null
      const method = request.method.toUpperCase()
      const path = url.pathname
      let body = {}
      if (method === 'POST') {
        try { body = await request.json() } catch { body = {} }
      }

      if (path === '/.sage/bootstrap') {
        const effTheme = preferences.style === 'dark' ? 'dark' : (preferences.theme === 'dark' ? 'dark' : 'light')
        return jsonResponse({ runtime: { status: 'ready' }, auth: { status: 'signed-in' }, display: { theme: effTheme, density: preferences.density }, identityFailure: null })
      }
      if (path === '/.sage/device-preferences') {
        if (method === 'POST' && body && typeof body === 'object') preferences = { ...preferences, ...body }
        const effTheme = preferences.style === 'dark' ? 'dark' : (preferences.theme === 'dark' ? 'dark' : 'light')
        return jsonResponse({ requested: { ...preferences }, savedAt: NOW, effectiveTheme: effTheme })
      }
      if (path === '/.sage/state') return jsonResponse(buildDesktopState())
      if (path === '/.sage/matter/select') {
        if (typeof body.matterRef === 'string') activeMatterId = body.matterRef
        return jsonResponse({ state: 'selected', matterRef: activeMatterId, contextGeneration: 1 })
      }
      if (path === '/.sage/session/history') {
        if (body.action === 'sub-runs') {
          if (scenario === 'base-parallel') {
            return jsonResponse({
              state: 'read',
              parentSessionId: `sess-${activeMatterId}`,
              subRuns: [
                { sessionId: 'sub-1', toolCallId: 'call-sub-1', state: 'completed', excerpt: '已完成北美站竞品促销拆解与主推款 CPC 区间测算。' },
                { sessionId: 'sub-2', toolCallId: 'call-sub-2', state: 'running', excerpt: '正在比对黑五前后 7 天广告 ACOS 波动。' },
              ],
            })
          }
          return jsonResponse({ state: 'read', parentSessionId: `sess-${activeMatterId}`, subRuns: [] })
        }
        return jsonResponse({ state: 'read', runs: [], hasMore: false, nextBeforeSeq: null })
      }
      if (path === '/.sage/session/stream') {
        const encoder = new TextEncoder()
        let closed = false
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text: '正在逐项核对欧洲五国站 VAT 申报口径，' })}\n\n`))
            const timer = setInterval(() => {
              if (closed) clearInterval(timer)
            }, 500)
          },
          cancel() { closed = true },
        })
        return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' } })
      }
      if (path === '/.sage/acceptance/decide') {
        const outcome = body.outcome === 'accepted' ? 'accepted' : 'returned'
        const decision = {
          decisionId: `dec-${acceptanceState.decisions.length + 1}`,
          matterRef: body.matterRef ?? activeMatterId,
          outcome,
          reason: typeof body.reason === 'string' ? body.reason : '',
          artifactVersion: body.artifactVersion ?? 'art-rep-1',
          decidedAt: NOW,
        }
        acceptanceState.decisions.push(decision)
        let lock = null
        if (outcome === 'accepted' && body.lock === true) {
          lock = { matterRef: decision.matterRef, artifactVersion: decision.artifactVersion ?? 'art-rep-1', lockedAt: NOW }
          acceptanceState.locks.push(lock)
        }
        return jsonResponse({ state: 'saved', decision, lock })
      }
      if (path === '/.sage/playbook' && body.action === 'save') {
        playbookSaved = true
        return jsonResponse({ state: 'saved', id: 'pb-1' })
      }
      if (path === '/.sage/reviews') {
        if (body.action === 'report-apply-all') {
          reviewState.findings = reviewState.findings.map((f) => ({ ...f, status: 'applied', appliedAt: NOW, updatedAt: NOW }))
          reviewState.rewrittenText = reviewState.findings.map((f, i) => `${i + 1}. ${f.suggestion}`).join('\n')
          reviewState.rewrittenAt = NOW
          return jsonResponse({ state: 'saved', id: body.reportId ?? 'rep-cux11-1' })
        }
        if (body.action === 'finding-revert' && typeof body.findingId === 'string') {
          reviewState.findings = reviewState.findings.map((f) => f.findingId === body.findingId ? { ...f, status: 'pending', appliedAt: null, updatedAt: NOW } : f)
          return jsonResponse({ state: 'saved', id: body.findingId })
        }
        return jsonResponse({ state: 'saved', id: 'rep-cux11-1' })
      }
      if (path === '/.sage/side-chats') {
        if (body.action === 'read') {
          return jsonResponse({
            state: 'read',
            item: { sideChatId: 'sc-cux11-1', sessionId: `sess-${activeMatterId}`, atSeq: 1, createdAt: NOW, execution: 'idle', lastTurnEnd: 'completed' },
            channel: { execution: 'idle', transcript: [
              { role: 'user', text: '黑五高价长尾词是否建议单列广告组？' },
              { role: 'assistant', text: '建议将 ACOS 高于 28% 的长尾词独立成精准匹配观察组，预算封顶为总预算 15%。' },
            ] },
          })
        }
        if (body.action === 'send') return jsonResponse({ state: 'accepted', requestId: 'req-side-send' })
        if (body.action === 'return') return jsonResponse({ state: 'accepted', mainRequestId: 'req-side-return' })
        return jsonResponse({ state: 'created', item: { sideChatId: 'sc-cux11-1', sessionId: `sess-${activeMatterId}`, atSeq: 1, createdAt: NOW, execution: 'idle', lastTurnEnd: 'completed' } })
      }
      if (path === '/.sage/model-config') return jsonResponse({ state: 'read', routes: [], defaultRouteId: null, capturedAt: NOW })
      if (path === '/.sage/credentials') return jsonResponse({ state: 'read', names: ['DEEPSEEK_API_KEY'], capturedAt: NOW })
      if (path === '/.sage/extensions') return jsonResponse({ state: 'read', capturedAt: NOW, entries: { plugins: { state: 'read', items: [] }, skills: { state: 'read', items: [] }, connectors: { state: 'read', items: [] }, agents: { state: 'read', items: [] } }, runtime: { state: 'read', entries: [] } })
      return jsonResponse({ state: 'read', capturedAt: NOW })
    },
  }
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true })
  const mock = createScenarioMock()

  protocol.handle('dsh-app', async (request) => {
    const handled = await mock.handleRequest(request)
    if (handled !== null) return handled
    const doc = await serveDesktopDocument(request)
    if (doc !== null) return doc
    return new Response('not found', { status: 404 })
  })

  const policy = new FramePolicy(SAGE_APP_ORIGIN)
  const win = createSageWindow(policy)
  win.setMinimumSize(720, 540)

  const watchdog = setTimeout(() => {
    exitProbe({
      writeStdout: () => console.error('capture-cux11-visual watchdog timeout after 150s'),
      destroy: () => { if (!win.isDestroyed()) win.destroy() },
      exit: (c) => app.exit(c),
      code: 1,
    })
  }, 150_000)

  const consoleErrors = []
  const failedLoads = []
  win.webContents.on('console-message', (_event, level, message) => {
    if (level >= 3) consoleErrors.push(message)
  })
  win.webContents.on('did-fail-load', (_e, code, desc, url) => {
    failedLoads.push({ code, desc, url })
  })

  try {
    await loadTrustedUrl(win, policy, `${SAGE_APP_ORIGIN}/index.html`)
    const dbg = win.webContents.debugger
    dbg.attach('1.3')
    await dbg.sendCommand('Page.enable')
    await dbg.sendCommand('Runtime.enable')

    const evalPage = async (expression) => {
      const res = await dbg.sendCommand('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
      if (res.exceptionDetails) {
        throw new Error(`Eval error: ${res.exceptionDetails.text ?? ''} (${JSON.stringify(res.exceptionDetails.exception?.description ?? '')})`)
      }
      return res.result.value
    }

    const waitSettle = () => evalPage('new Promise((r) => { const t = setTimeout(r, 30); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); })')

    const setViewport = async (width, height) => {
      win.setContentSize(width, height)
      await dbg.sendCommand('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
      await waitSettle()
    }

    const applyVisualMode = async ({ style, theme, density = 'comfortable', reducedMotion = false }) => {
      const effTheme = style === 'dark' ? 'dark' : theme
      nativeTheme.themeSource = effTheme
      await dbg.sendCommand('Emulation.setEmulatedMedia', {
        features: [
          { name: 'prefers-color-scheme', value: effTheme },
          { name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' },
        ],
      })
      await evalPage(`(() => {
        const root = document.documentElement;
        root.setAttribute('data-sage-style', ${JSON.stringify(style)});
        root.setAttribute('data-sage-theme-requested', ${JSON.stringify(theme)});
        root.setAttribute('data-sage-theme-effective', ${JSON.stringify(effTheme)});
        root.setAttribute('data-sage-density', ${JSON.stringify(density)});
      })()`)
      await waitSettle()
    }

    const waitForSelector = async (selector, timeoutMs = 4000) => {
      const ok = await evalPage(`(async () => {
        const start = Date.now();
        while (Date.now() - start < ${timeoutMs}) {
          if (document.querySelector(${JSON.stringify(selector)})) return true;
          await new Promise((r) => setTimeout(r, 40));
        }
        return false;
      })()`)
      if (!ok) throw new Error(`Timeout waiting for selector: ${selector}`)
    }

    const waitForCondition = async (condition, label, timeoutMs = 4000) => {
      const ok = await evalPage(`(async () => { const until=Date.now()+${timeoutMs}; while(Date.now()<until) { if (${condition}) return true; await new Promise(r=>setTimeout(r,40)); } return false; })()`)
      assert.ok(ok, `Timeout waiting for ${label}`)
    }
    const switchScenario = async (nextScenario, expectedSelector, matterRef = 'matter-cux11-main') => {
      mock.setScenario(nextScenario, matterRef)
      const label = matterRef === 'matter-cux11-empty'
        ? '新建 US 站选品评估空白任务'
        : matterRef === 'matter-cux11-long'
          ? 'Q4 连续 15 轮经营复盘长会话'
          : '黑五广告归因与合规交付验收'
      await evalPage(`(() => {
        const btn = document.querySelector('button.sidebar-tree-matter[aria-label=' + JSON.stringify(${JSON.stringify(label)}) + ']');
        if (!btn) throw new Error('sidebar matter row missing: ' + ${JSON.stringify(label)});
        btn.click();
      })()`)
      await waitForSelector(expectedSelector)
      await waitSettle()
    }

    const presentationChecks = []
    const checkSessionInvariants = async (contextName, required = []) => {
      const presentation = await inspectChatPresentation(evalPage)
      if (presentation.artifactLabels.length > 0) assert.deepEqual(presentation.artifactLabels, ['文档', '文件'], 'known markdown and unknown spreadsheet kinds use business labels')
      presentationChecks.push({ context: contextName, ...presentation })
      writeFileSync(join(OUT_DIR, 'presentation.json'), JSON.stringify(presentationChecks, null, 2) + '\n')
      if (process.env.SAGE_CHAT_CAPTURE_BASELINE !== '1') assertChatPresentation(presentation, required)
      const diag = await evalPage(`(() => {
        const scrollWidth = document.documentElement.scrollWidth;
        const innerWidth = window.innerWidth;
        const shadowed = [];
        for (const sel of ['.sage-chat-card-l1', '.sage-artifact-card', '.sage-suggestion-chip']) {
          for (const el of document.querySelectorAll(sel)) {
            if (el.offsetParent === null) continue;
            const bs = getComputedStyle(el).boxShadow;
            if (bs !== 'none' && bs !== '') shadowed.push({ sel, bs });
          }
        }
        const root = document.querySelector('.session-page') ?? document.body;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const visibleTexts = [];
        let node;
        while ((node = walker.nextNode())) {
          const parent = node.parentElement;
          if (!parent || parent.closest('[data-tech-detail]')) continue;
          if (parent.closest('[hidden]') || getComputedStyle(parent).display === 'none') continue;
          const t = node.textContent?.trim();
          if (t) visibleTexts.push(t);
        }
        return { scrollWidth, innerWidth, shadowed, visibleText: visibleTexts.join('\\n') };
      })()`)

      if (diag.scrollWidth > diag.innerWidth + 1) {
        throw new Error(`${contextName}: horizontal overflow ${diag.scrollWidth} > ${diag.innerWidth}`)
      }
      if (diag.shadowed.length > 0) {
        throw new Error(`${contextName}: Level-1 cards must not have boxShadow: ${JSON.stringify(diag.shadowed)}`)
      }
      for (const re of SESSION_BANNED) {
        const m = re.exec(diag.visibleText)
        if (m !== null) {
          throw new Error(`${contextName}: banned term matched ${String(re)} -> ${JSON.stringify(m[0])}`)
        }
      }
      return diag
    }

    const captureAndProbe = async (filename, expectedWidth, expectedHeight) => {
      await evalPage('new Promise((r) => setTimeout(r, 120))')
      await waitSettle()
      const { data } = await dbg.sendCommand('Page.captureScreenshot', { format: 'png' })
      const filePath = join(OUT_DIR, filename)
      writeFileSync(filePath, Buffer.from(data, 'base64'))
      const probe = await probePngContent(filePath)
      if (probe.width !== expectedWidth || probe.height !== expectedHeight) {
        throw new Error(`${filename}: expected ${expectedWidth}x${expectedHeight}, got ${probe.width}x${probe.height}`)
      }
      if (probe.nonBlackRatio < 0.05) {
        throw new Error(`${filename}: near-black capture nonBlackRatio=${probe.nonBlackRatio}`)
      }
      return { filename, width: probe.width, height: probe.height, nonBlackRatio: Number(probe.nonBlackRatio.toFixed(4)) }
    }

    await setViewport(1440, 900)
    await applyVisualMode({ style: 'sage', theme: 'light' })
    await waitForSelector('.session-page .sage-node-slot')

    const report = {
      startedAt: new Date().toISOString(),
      scenariosVerified: [],
      captures: [],
      matrixChecks: 0,
    }

    // 1. Base + Parallel subruns (633:2, 680:2, 681:2, 2037:2)
    await waitForSelector('[data-node-kind="parallel-subruns"]')
    await evalPage(`document.querySelector('.sage-turn-status button')?.click()`)
    await waitSettle()
    await checkSessionInvariants('633-680-681-base-parallel-light')
    report.captures.push(await captureAndProbe('cux11-01-base-parallel-633-680-light.png', 1440, 900))
    report.scenariosVerified.push('633:2', '680:2', '681:2', '2037:2')

    // 2. Delivery Acceptance (714:2..2239:548) & Playbook 4-state (687:2..2089:5161)
    mock.resetInteractions()
    await switchScenario('delivery-playbook', '[data-node-kind="delivery-acceptance"]')
    await evalPage(`document.querySelector('button[aria-label^="退回修改 "]')?.click()`)
    await waitForSelector('.delivery-card-reason button[disabled]')
    const reasonBtnDisabledWhenEmpty = await evalPage(`Boolean(document.querySelector('button[aria-label^="确认退回 "]')?.hasAttribute('disabled'))`)
    if (!reasonBtnDisabledWhenEmpty) throw new Error('Expected confirm return disabled when reason empty')
    await evalPage(`(() => {
      const ta = document.querySelector('textarea[aria-label^="退回原因 "]');
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, '请补齐近 7 日广告点击率明细后再提交');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    await waitSettle()
    await evalPage(`document.querySelector('button[aria-label^="确认退回 "]')?.click()`)
    await waitForSelector('[data-acceptance-result="returned"]')
    report.captures.push(await captureAndProbe('cux11-02-delivery-returned-2239.png', 1440, 900))

    await evalPage(`document.querySelector('button[aria-label^="验收通过 "]')?.click()`)
    await waitForSelector('button[aria-label="存为协作流程"]')
    await evalPage(`document.querySelector('button[aria-label="存为协作流程"]')?.click()`)
    await waitForSelector('button[aria-label="确认保存流程模板"]')
    await evalPage(`document.querySelector('button[aria-label="确认保存流程模板"]')?.click()`)
    await waitForSelector('.delivery-playbook-save [role="status"]')
    await checkSessionInvariants('delivery-acceptance-playbook')
    report.captures.push(await captureAndProbe('cux11-03-delivery-accepted-playbook-2089.png', 1440, 900))
    report.scenariosVerified.push('714:2', '2038:2', '2089:2468', '2089:2924', '2089:3380', '2239:2', '2239:548', '687:2', '2039:2', '2089:4591', '2089:5161')

    // 3. Content Review 5-phase flow (679:2, 2294:*, 2297:14)
    await switchScenario('review-flow', '[data-node-kind="review-report"]')
    await evalPage(`document.querySelector('button[aria-label^="应用全部改写 "]')?.click()`)
    await waitForSelector('button[aria-label^="改写版本核对 "]')
    await evalPage(`document.querySelector('button[aria-label^="改写版本核对 "]')?.click()`)
    await waitForSelector('.review-rewrite-inspect')
    await checkSessionInvariants('review-report-inspect')
    report.captures.push(await captureAndProbe('cux11-04-review-rewrite-679-2297.png', 1440, 900))
    report.scenariosVerified.push('679:2', '2294:757', '2294:1361', '2294:1965', '2297:14')

    // 4. Right Rail 6-Tab Cap + SideChatDrawer (683:2, 653:2)
    await switchScenario('rail-6-tabs', '.artifact-rail')
    await waitForSelector('[role="tablist"][aria-label="会话侧栏视图"] [role="tab"]')
    const tabCount = await evalPage(`document.querySelectorAll('[role="tablist"][aria-label="会话侧栏视图"] [role="tab"]').length`)
    if (tabCount !== 6) throw new Error(`Expected exact 6 rail tabs, got ${tabCount}`)
    await evalPage(`document.querySelector('.sage-rail-sidechat-btn')?.click()`)
    await waitForSelector('[data-panel="side-chat"]')
    const tabCountAfterSideChat = await evalPage(`document.querySelectorAll('[role="tablist"][aria-label="会话侧栏视图"] [role="tab"]').length`)
    if (tabCountAfterSideChat !== 6) throw new Error('SideChatDrawer altered rail tab count')
    await checkSessionInvariants('rail-6-tabs-and-sidechat')
    report.captures.push(await captureAndProbe('cux11-05-rail-6tab-sidechat-653-683.png', 1440, 900))
    report.scenariosVerified.push('683:2', '653:2')
    await evalPage(`document.querySelector('[aria-label="关闭侧聊抽屉"]').click()`)
    report.sideChat = await verifySideChatWindow({
      evaluate: evalPage, wait: waitSettle, setViewport,
      setPreview: async value => { mock.setSideChatPreview(value); await switchScenario('rail-6-tabs', '.session-page'); await waitForCondition(`document.querySelector('.session-layout').classList.contains('preview-open') === ${JSON.stringify(value)}`, 'preview projection'); },
      zoom: async (factor) => { await dbg.sendCommand('Emulation.clearDeviceMetricsOverride'); win.setContentSize(1280, 900); win.webContents.setZoomFactor(factor); await waitSettle() },
      key: async (key, code, shift = false) => {
        await dbg.sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: code, modifiers: shift ? 8 : 0 })
        await dbg.sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: code, modifiers: shift ? 8 : 0 })
        await waitSettle()
      },
      capture: async (filename) => writeFileSync(join(OUT_DIR, filename), (await win.webContents.capturePage()).toPNG()),
    })
    mock.setSideChatPreview(null)
    await setViewport(1440, 900)

    // 5. Approval Scope Dock (672:2) & Receipts (2687:43, 2687:531)
    await switchScenario('approval-scope', '.sage-action-dock[data-dock-kind="approval"]')
    await evalPage(`(() => {
      const det = document.querySelector('details.approval-scope-panel');
      if (det && !det.open) det.querySelector('summary')?.click();
    })()`)
    await waitSettle()
    await checkSessionInvariants('approval-scope-dock-672')
    report.captures.push(await captureAndProbe('cux11-06-approval-scope-dock-672.png', 1440, 900))
    await switchScenario('approval-receipts', '[data-node-kind="receipt"]')
    await checkSessionInvariants('approval-receipts-2687')
    report.scenariosVerified.push('672:2', '2687:43', '2687:531')

    // 6. Quota Exhausted Dock (761:2)
    await switchScenario('quota-exhausted', '.sage-action-dock [data-frame="761:2"]')
    await checkSessionInvariants('quota-exhausted-761')
    report.captures.push(await captureAndProbe('cux11-07-quota-exhausted-761.png', 1440, 900))
    report.scenariosVerified.push('761:2')

    // 7. Inline User Edit + Executing Stream + Reduced Motion (684:2)
    await switchScenario('running-edit', '[data-executing="true"]')
    await applyVisualMode({ style: 'sage', theme: 'light', reducedMotion: true })
    await evalPage(`document.querySelector('button[aria-label^="编辑消息"]')?.click()`)
    await waitForSelector('.user-message-edit')
    await checkSessionInvariants('running-edit-reduced-motion-684')
    report.captures.push(await captureAndProbe('cux11-08-running-edit-684.png', 1440, 900))
    await applyVisualMode({ style: 'sage', theme: 'light', reducedMotion: false })
    report.scenariosVerified.push('684:2')

    // 8. 15-turn fold & Empty state templates (CUX-10)
    await switchScenario('long-15', '.sage-collapsed-turn', 'matter-cux11-long')
    const collapsedCount = await evalPage(`document.querySelectorAll('.sage-collapsed-turn').length`)
    if (collapsedCount !== 3) throw new Error(`Expected 3 collapsed turns for 15-turn session, got ${collapsedCount}`)
    await evalPage(`document.querySelector('button.sage-collapsed-turn-btn')?.click()`)
    await waitForSelector('.sage-expanded-older-turn')
    await checkSessionInvariants('long-15-turns-fold')
    report.scenariosVerified.push('CUX-10-fold')

    await switchScenario('empty', '.session-empty .welcome-suggestions', 'matter-cux11-empty')
    await checkSessionInvariants('empty-state-templates')
    report.scenariosVerified.push('CUX-10-empty')

    // 9. Multi-style × Dark/Light × Viewport Matrix (694:2..712:2 + 880×600)
    await switchScenario('narrow-matrix', '.session-page .sage-node-slot', 'matter-cux11-main')
    for (const style of STYLES) {
      for (const theme of THEMES) {
        await setViewport(1440, 900)
        await applyVisualMode({ style, theme })
        await checkSessionInvariants(`matrix-1440-${style}-${theme}`)
        report.matrixChecks += 1
        if (theme === 'light' && style === 'sharp-electric') {
          report.captures.push(await captureAndProbe('cux11-09-style-sharp-electric-694.png', 1440, 900))
        }
        if (style === 'sage' && theme === 'dark') {
          report.captures.push(await captureAndProbe('cux11-10-dark-mode-706.png', 1440, 900))
        }
      }
    }
    for (const vp of VIEWPORTS) {
      await setViewport(vp.width, vp.height)
      await applyVisualMode({ style: 'sage', theme: 'light' })
      await checkSessionInvariants(`viewport-${vp.name}-sage-light`)
      report.matrixChecks += 1
      if (vp.name === '800x900') {
        report.captures.push(await captureAndProbe('cux11-11-narrow-800x900-712.png', 800, 900))
      }
      if (vp.name === '880x600') {
        report.captures.push(await captureAndProbe('cux11-12-narrow-880x600-spec.png', 880, 600))
      }
    }
    report.scenariosVerified.push('694:2', '697:2', '700:2', '703:2', '706:2', '709:2', '712:2')

    // Layered coverage: color recipes on both ordinary cards and the Dock, geometry separately.
    report.presentationMatrix = []
    for (const scenario of ['narrow-matrix', 'approval-scope']) {
      await switchScenario(scenario, scenario === 'approval-scope' ? '.sage-action-dock' : '.sage-chat-card-l1')
      for (const style of STYLES) for (const theme of THEMES) {
        await setViewport(1440, 900)
        await applyVisualMode({ style, theme })
        const context = `recipes-${scenario}-${style}-${theme}`
        await checkSessionInvariants(context, scenario === 'approval-scope' ? ['heads', 'dock', 'turns', 'warnings'] : ['l1', 'l2', 'heads', 'turns'])
        const sample = presentationChecks.at(-1)
        assert.ok(sample.turns.length > 0, `${context}: turn status coverage`)
        assert.ok((scenario === 'approval-scope' ? sample.dock : sample.l1).length > 0, `${context}: card coverage`)
        report.presentationMatrix.push({ context, style, theme, legacyStyle: style === 'dark' })
      }
    }
    await switchScenario('narrow-matrix', '.sage-chat-card-l1')
    for (const width of [800, 1024, 1440, 1920]) for (const density of ['comfortable', 'compact']) for (const contentWidth of ['standard', 'wide']) for (const rail of ['closed', 'open']) {
      await setViewport(width, 900)
      await applyVisualMode({ style: 'sage', theme: 'light', density })
      await evalPage(`document.querySelector('.sage-desktop').setAttribute('data-content-width', ${JSON.stringify(contentWidth)}); if (document.querySelector('.session-page').dataset.rail !== ${JSON.stringify(rail)}) document.querySelector('.side-panel-toggle').click()`)
      await waitSettle()
      assert.equal(await evalPage(`document.querySelector('.session-page').dataset.rail`), rail)
      const context = `geometry-${width}-${density}-${contentWidth}-${rail}`
      await checkSessionInvariants(context, ['l1', 'l2', 'heads', 'turns'])
      const geometry = await evalPage(`(() => { const message=document.querySelector('.message-scroll'); const composer=document.querySelector('.home-composer--session'); const l1=document.querySelector('.sage-chat-card-l1'); return { viewport:innerWidth, messageWidth:message.getBoundingClientRect().width, composerWidth:composer.getBoundingClientRect().width, proseMaxWidth:getComputedStyle(document.querySelector('.reply-body')).maxWidth, l1Padding:getComputedStyle(l1).padding, densityControl:getComputedStyle(document.documentElement).getPropertyValue('--sage-density-control-min-height').trim() }; })()`)
      assert.equal(geometry.viewport, width)
      assert.equal(geometry.proseMaxWidth, contentWidth === 'wide' ? '1080px' : '780px')
      assert.ok(geometry.messageWidth > 0 && geometry.messageWidth <= (contentWidth === 'wide' ? 1080 : 780) + 1)
      assert.equal(geometry.l1Padding, '12px 16px', 'Chat card spacing is independent of density')
      report.presentationMatrix.push({ context, width, density, contentWidth, rail, ...geometry })
    }
    const geometryRow = (width, density, contentWidth, rail) => report.presentationMatrix.find(row => row.width === width && row.density === density && row.contentWidth === contentWidth && row.rail === rail)
    assert.ok(geometryRow(1920, 'comfortable', 'wide', 'closed').composerWidth > geometryRow(1920, 'comfortable', 'standard', 'closed').composerWidth, 'wide layout increases actual composer width')
    assert.ok(geometryRow(1440, 'comfortable', 'wide', 'closed').composerWidth > geometryRow(1440, 'comfortable', 'wide', 'open').composerWidth, 'desktop rail reserves actual composer space')
    assert.notEqual(geometryRow(1920, 'comfortable', 'wide', 'closed').densityControl, geometryRow(1920, 'compact', 'wide', 'closed').densityControl, 'density tokens change while Chat card spacing remains stable')

    report.stateChecks = []
    for (const [scenario, status, headline] of [
      ['base-parallel', 'complete', '已完成'], ['running-edit', 'running', '正在'],
      ['approval-scope', 'requires-action', '需要你确认'], ['state-stopped', 'incomplete', '已停止'],
      ['state-failed', 'incomplete', '这一步'], ['state-unknown', 'incomplete', '结果还没确认'],
    ]) {
      await switchScenario(scenario, `.sage-chat-turn-status[data-status="${status}"]`)
      await waitForCondition(`document.querySelector('.sage-chat-turn-status[data-status="${status}"] .session-turn-headline')?.textContent.includes(${JSON.stringify(headline)})`, `${scenario} headline`)
      await checkSessionInvariants(`state-${scenario}`, ['turns', ...(scenario === 'approval-scope' ? ['dock', 'warnings'] : [])])
      const text = await evalPage(`document.querySelector('.sage-chat-turn-status[data-status="${status}"] .session-turn-headline').textContent`)
      assert.ok(text.includes(headline), `${scenario}: ${text}`)
      report.stateChecks.push({ scenario, status, text })
    }
    await switchScenario('stream-broken', '.sage-chat-answer')
    await waitForSelector('.session-page .sage-chat-answer')
    await waitForCondition(`[...document.querySelectorAll('.sage-chat-turn-status')].filter(el=>el.getClientRects().length>0).length===0 && [...document.querySelectorAll('.sage-chat-answer')].some(el=>el.getClientRects().length>0)`, 'visible durable fallback')
    await checkSessionInvariants('stream-broken-fallback')
    const fallback = await evalPage(`({ turns:[...document.querySelectorAll('.sage-chat-turn-status')].filter(el=>el.getClientRects().length>0).length, answers:[...document.querySelectorAll('.sage-chat-answer')].filter(el=>el.getClientRects().length>0).length })`)
    assert.equal(fallback.turns, 0, 'broken stream uses durable flat transcript')
    assert.ok(fallback.answers > 0)
    report.stateChecks.push({ scenario: 'stream-broken', ...fallback })

    // Real page zoom, not a DPR/device-metrics simulation.
    await dbg.sendCommand('Emulation.clearDeviceMetricsOverride')
    win.setContentSize(1280, 900)
    win.webContents.setZoomFactor(2)
    report.zoomChecks = []
    for (const scenario of ['running-long', 'approval-scope']) {
      await switchScenario(scenario, scenario === 'running-long' ? '.sage-chat-turn-status[data-status="running"]' : '.sage-action-dock')
      await applyVisualMode({ style: 'sage', theme: 'light', reducedMotion: false })
      const activeAnimations = await evalPage(`[...document.querySelectorAll('[data-executing="true"] .sage-status-dot')].filter(el=>el.getClientRects().length>0).map(el=>getComputedStyle(el).animationName)`)
      if (scenario === 'running-long') assert.ok(activeAnimations.length > 0 && activeAnimations.every(name=>name === 'sage-status-pulse'), 'running animation positive control')
      await applyVisualMode({ style: 'sage', theme: 'light', reducedMotion: true })
      await checkSessionInvariants(`zoom2-${scenario}`, scenario === 'running-long' ? ['turns'] : ['dock', 'heads', 'warnings'])
      const geometry = await evalPage(`({ width: innerWidth, height: innerHeight, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, animations: [...document.querySelectorAll('.sage-status-dot')].map(el => getComputedStyle(el).animationName) })`)
      assert.equal(win.webContents.getZoomFactor(), 2)
      assert.ok(geometry.width <= 640 && geometry.reduced, JSON.stringify(geometry))
      if (scenario === 'running-long') assert.ok(geometry.animations.length > 0 && geometry.animations.every(name => name === 'none'), 'running motion suppressed under reduce')
      else assert.equal(geometry.animations.length, 0, 'idle approval has no animated status dots')
      if (scenario === 'running-long') {
        await evalPage(`document.querySelector('.sage-chat-turn-status').scrollIntoView({ block: 'start', behavior: 'instant' })`)
        await waitSettle()
        const longStatus = await evalPage(`(() => { const el=document.querySelector('.sage-chat-turn-status'); const h=el.querySelector('.session-turn-headline'); return { height:el.getBoundingClientRect().height, text:h.textContent, width:h.clientWidth, scrollWidth:h.scrollWidth, contentHeight:h.clientHeight, scrollHeight:h.scrollHeight }; })()`)
        assert.ok(longStatus.text.includes('旺季广告经营分析明细'.repeat(12)), 'long status uses production state text')
        assert.ok(longStatus.height > 32 && longStatus.scrollWidth <= longStatus.width + 1 && longStatus.scrollHeight <= longStatus.contentHeight + 1, JSON.stringify(longStatus))
        writeFileSync(join(OUT_DIR, 'chat-long-status-zoom2.png'), (await win.webContents.capturePage()).toPNG())
      }
      const selector = scenario === 'running-long' ? '.session-turn-steps > summary' : '.sage-action-dock .control-actions > button'
      const beforeKey = await evalPage(`(() => { const el=document.querySelector(${JSON.stringify(selector)}); el.scrollIntoView({block:'center'}); el.focus(); return { focused:document.activeElement===el, open:el.closest('details')?.open ?? null }; })()`)
      assert.equal(beforeKey.focused, true, 'keyboard target owns DOM focus')
      if (scenario === 'running-long') {
        await dbg.sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r', unmodifiedText: '\r' })
        await dbg.sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
        await waitSettle()
        assert.equal(await evalPage(`document.querySelector('.session-turn-steps').open`), !beforeKey.open, 'steps toggle using the keyboard')
      }
      await evalPage(`void (globalThis.__chatProbeTabOrigin = document.activeElement)`)
      await dbg.sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
      await dbg.sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
      await waitSettle()
      const focus = await evalPage(`(() => { const el=document.activeElement; el.scrollIntoView({block:'center'}); const r=el.getBoundingClientRect(); const s=getComputedStyle(el); const dock=document.querySelector('.sage-action-dock') ?? document.querySelector('.home-composer--session'); const d=dock?.getBoundingClientRect(); return { moved:el!==globalThis.__chatProbeTabOrigin, tag:el.tagName, text:el.textContent, visible:r.width>0 && r.height>0 && r.left>=2 && r.right<=innerWidth-2 && r.top>=2 && r.bottom<=innerHeight-2, dockOverlap:!!d && !dock.contains(el) && r.left<d.right && r.right>d.left && r.top<d.bottom && r.bottom>d.top, focusVisible:el.matches(':focus-visible'), outline:s.outlineStyle, shadow:s.boxShadow }; })()`)
      assert.ok(focus.moved && focus.visible && focus.focusVisible && !focus.dockOverlap && (focus.outline !== 'none' || focus.shadow !== 'none'), JSON.stringify(focus))
      if (scenario === 'approval-scope') assert.equal(focus.text, '不允许', 'Tab reaches the next approval choice')
      else assert.ok(focus.tag === 'BUTTON' && focus.text.startsWith('思考过程'), 'Tab reaches the disclosed reasoning control')
      report.zoomChecks.push({ scenario, zoom: 2, ...geometry, focus })
      const image = await win.webContents.capturePage()
      writeFileSync(join(OUT_DIR, `chat-${scenario}-zoom2.png`), image.toPNG())
    }
    win.webContents.setZoomFactor(1)

    await setViewport(1440, 900)
    await applyVisualMode({ style: 'sage', theme: 'light' })
    await switchScenario('delivery-accepted', '.sage-delivery-card [data-acceptance-result="accepted"]')
    await checkSessionInvariants('delivery-accepted-result', ['l2', 'heads', 'turns'])
    await evalPage(`(() => { if (document.querySelector('.session-page').dataset.rail !== 'open') document.querySelector('.side-panel-toggle').click(); })()`)
    await waitForSelector('#artifact-rail-tab-artifacts')
    await evalPage(`document.querySelector('#artifact-rail-tab-artifacts').click()`)
    await waitForCondition(`document.querySelector('#artifact-rail-panel-artifacts')?.hidden === false && [...document.querySelectorAll('.artifact-kind')].some(el=>el.getClientRects().length>0)`, 'visible artifact labels')
    await checkSessionInvariants('visible-artifact-labels', ['artifactLabels'])
    report.headerTones = [...new Set(presentationChecks.flatMap(row => row.heads.map(head => head.tone)))].sort()
    assert.deepEqual(report.headerTones, ['brand', 'danger', 'warning'], 'header tones reachable through the production renderer')

    for (const field of ['l1', 'l2', 'heads', 'dock', 'turns', 'warnings', 'artifactLabels']) {
      if (!presentationChecks.some(row => row[field].length > 0)) throw new Error(`Missing presentation coverage: ${field}`)
    }
    report.presentationChecks = presentationChecks.length
    report.presentationMode = process.env.SAGE_CHAT_CAPTURE_BASELINE === '1' ? 'baseline-not-verification' : 'asserted'
    if (consoleErrors.length > 0 || failedLoads.length > 0) {
      throw new Error(`Console/network errors: console=${JSON.stringify(consoleErrors)} failed=${JSON.stringify(failedLoads)}`)
    }

    report.finishedAt = new Date().toISOString()
    report.consoleErrorCount = 0
    report.failedLoadCount = 0
    const summary = {
      sideChatStatus: report.sideChat.status,
      sideChatBlockers: report.sideChat.blockers.map(item => item.code),
      presentationMode: report.presentationMode,
      presentationChecks: report.presentationChecks,
      scenariosVerified: report.scenariosVerified.length,
      captures: report.captures.length,
      matrixChecks: report.matrixChecks,
      consoleErrorCount: 0,
      failedLoadCount: 0,
    }
    clearTimeout(watchdog)
    exitProbe({
      writeFiles: () => writeFileSync(join(OUT_DIR, 'report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8'),
      writeStdout: () => console.log(JSON.stringify(summary)),
      destroy: () => { if (!win.isDestroyed()) win.destroy() },
      exit: (c) => app.exit(c),
      code: 0,
    })
  } catch (error) {
    clearTimeout(watchdog)
    exitProbe({
      writeStdout: () => console.error(error),
      destroy: () => { if (!win.isDestroyed()) win.destroy() },
      exit: (c) => app.exit(c),
      code: 1,
    })
  }
}

app.whenReady().then(() => {
  void main().catch((error) => {
    console.error(error)
    app.exit(1)
  })
})
