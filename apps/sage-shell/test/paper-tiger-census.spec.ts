import { registerPaperTigerWaves01To68 } from './support/paper-tiger-waves-01-to-68.js'
import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { afterEach, describe, expect, it } from 'vitest'

import { createBusinessMatter, enterEvidence, markDispatchUnknown, projectBusinessMatter, startAttempt } from '../src/domain/business-matter.js'
import { admitSessionCorePrecheck } from '../src/appservice/protected-effect-admission.js'
import { createSessionSendReconcile } from '../src/main/session-send-reconcile.js'
import { encodeBusinessMatterEvents, rehydrateBusinessMatter } from '../src/domain/business-matter-codec.js'
import { readExtensionsUserLayer, writeExtensionsCategoryLayer } from '../src/main/extensions.js'
import { appendKnowledgeEntry, createKnowledgeBase, readKnowledgeBases, readKnowledgeEntries } from '../src/main/knowledge-store.js'
import { loadSessionPromptRequirementBundle } from '../src/main/publication-bundle.js'
import { createSessionPromptPrepareEnsure } from '../src/main/session-prompt-prepare.js'
import { ensureSageDirectoriesSync, resolveSagePaths } from '../src/profile/paths.js'
import { createAttachmentUploads } from '../src/host/attachment-uploads.js'
import { createSessionEdits } from '../src/main/session-edits.js'
import { createWorkspaceMutations } from '../src/main/workspace-mutations.js'
import { buildCommercePromptEnrichment, createCommerceToolResultsStore, executeGovernedEditDraftWriteback, readListingReworkLedger, readQoderDomainStoreCounts, readZeroContentAuditLog, resolveEffectiveContext } from '../src/main/commerce-session-bridge.js'
import { createToolResults } from '../src/main/tool-results.js'
import { EXPERT_REGISTRY } from '../src/product/app/desktop/expert-registry.generated.js'
import { buildExpertAssignmentPrompt } from '../src/product/app/desktop/experts.js'
import { BUILTIN_SITE_TEMPLATES, EXPERT_PRESET_BUNDLES, SKILL_SOP_BRIEFS } from '../src/product/app/desktop/expert-skill-bundles.js'
import { ALL_CROSS_BORDER_RELAY_STORIES, buildCrossBorderGoalConvergence, buildCrossBorderLoopSchedule, buildCrossBorderSpecContract, buildCrossBorderWakerFlow, buildWorkspaceRulesGuardrailBlock, BUILTIN_MCP_TOOL_SCHEMAS, CROSS_BORDER_RELAY_STORIES, computeCrossBorderMargin, computeVolumetricShipping, deriveExpertDeliverableWorkflow, distillCrossBorderMemoryDream, evaluateBetterHarnessAudit, evaluateCommercePromptTools, evaluateCrossBorderTeamInsights, evaluateListingWritebackGuard, evaluateMatterOutcomeRubric, evaluateUltraReviewTriad, filterWorkspaceRuleCandidates, formatSlashCommandHelpMarkdown, generateTieredQuotationCsv, optimizeCrossBorderPrompt, sanitizeListingCompliance, scanListingCompliance, SLASH_COMMAND_REGISTRY, summarizeListingRework } from '../src/product/app/desktop/overseas-commerce-engine.js'
import { buildMagpieExportLink, classifyModelTier, clearRelayCooldowns, deriveCrossRelayModelPool, estimateSessionUsageLedger, evaluateModelRoutingMatrix, isRelayInCooldown, parseBatchModelInput, parseMagpieImportPayload, pickSmartTierSelection, recordRelayFailure, redactOutboundSecrets, RELAY_HUB_PRESETS } from '../src/product/app/desktop/relay-hub-engine.js'
import { writebackRefusalNote } from '../src/product/app/desktop/edit-drafts-view.js'
import { parseSessionEditRecord } from '../src/product/app/desktop/session-edits.js'
import { hydrateSessionWindowBagFromGeneral, readGeneralToggle, writeLocalJsonMap } from '../src/product/app/desktop/session-window-bag.js'
import { SAGE_DESKTOP_CSS } from '../src/product/app/desktop/styles.js'

const desktopDir = fileURLToPath(new URL('../src/product/app/desktop', import.meta.url))

const cleanups: Array<() => Promise<void>> = []
afterEach(async () => {
  let fn = cleanups.pop()
  while (fn !== undefined) {
    await fn()
    fn = cleanups.pop()
  }
})

describe('AST paper-tiger census and four-stage closure guard (ADR-0429 D21)', () => {
  registerPaperTigerWaves01To68(desktopDir, cleanups)

  it('Wave 70 (AUD-16 Zero Reverse main->desktop Imports & AUD-37 Dedicated session-window-bag.ts): verifies architectural layering', () => {
    const mainDir = join(desktopDir, '../../../main')
    const mainFiles = readdirSync(mainDir).filter((f) => f.endsWith('.ts')).sort()
    const reverseOffenders: string[] = []
    for (const file of mainFiles) {
      const src = readFileSync(join(mainDir, file), 'utf8')
      if (src.includes('../product/app/desktop/')) {
        reverseOffenders.push(file)
      }
    }
    expect(reverseOffenders).toEqual([])
    const bagSrc = readFileSync(join(desktopDir, 'session-window-bag.ts'), 'utf8')
    expect(bagSrc).toContain('export function readSessionWindowBag')
    expect(bagSrc).toContain('export function writeSessionWindowBag')
  })

  it('Wave 71 (AUD-27 Model Route Delete Undo Recovery & AUD-30 Settings Corrupt Backup Hint): verifies settings safety rails', () => {
    const svSrc = readFileSync(join(desktopDir, 'settings-view.tsx'), 'utf8')
    expect(svSrc).toContain('本机显示设置当前未核验（若本地配置损坏已自动备份至 .corrupt-*）。')
    const smpSrc = readFileSync(join(desktopDir, 'settings-models-pane.tsx'), 'utf8')
    expect(smpSrc).toContain('aria-label="撤销删除模型路由"')
    expect(smpSrc).toContain('restoreDeletedRoute')
  })

  it('Wave 73 (Honest /insights Negative Control & Usage Ledger Estimation Disclosure): refuses unverified 100/100 on empty input', () => {
    const emptyInsights = evaluateCrossBorderTeamInsights({ text: '' })
    expect(emptyInsights.auditStatus).toBe('REVIEW_REQUIRED')
    expect(emptyInsights.healthScore).toBeLessThan(100)
    const bareCommandInsights = evaluateCrossBorderTeamInsights({ text: '/insights' })
    expect(bareCommandInsights.auditStatus).toBe('REVIEW_REQUIRED')
    const usage = estimateSessionUsageLedger({ text: '测试样本', turnCount: 2 })
    expect(usage.usageMarkdown).toContain('本地预估')
    expect(usage.usageMarkdown).not.toContain('已锁定当前中转站路由')
  })

  it('Wave 74 (Listing v1.1 Main-Process Writeback Hard Gate, Rework Attribution Ledger & Source Mode Preservation): blocks high-risk writeback and records ledger', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sage-rework-ledger-'))
    cleanups.push(() => rm(root, { recursive: true, force: true }))
    const paths = resolveSagePaths({ env: { SAGE_ROOT: root }, home: root })
    ensureSageDirectoriesSync(paths)
    const targetFile = join(root, 'listing-draft.md')
    writeFileSync(targetFile, 'Original clean content', { mode: 0o644 })

    // 1. High-risk content is blocked at the main-process writeback gate and recorded in listing-rework.json
    const blockedRes = await executeGovernedEditDraftWriteback(paths, {
      matterRef: 'matter-listing-v11',
      path: 'listing-draft.md',
      absolutePath: targetFile,
      targetVersion: 'v1',
      proposedText: 'FDA approved miracle cure Velcro strap',
    })
    expect(blockedRes).toEqual({ denied: 'listing-compliance-blocked' })
    expect(readFileSync(targetFile, 'utf8')).toBe('Original clean content')

    // 2. Clean content is written while preserving the source file permission mode and recorded as approved
    const guard = evaluateListingWritebackGuard('FDA approved miracle cure Velcro strap')
    expect(guard.decision).toBe('forbidden')
    const approvedRes = await executeGovernedEditDraftWriteback(paths, {
      matterRef: 'matter-listing-v11',
      path: 'listing-draft.md',
      absolutePath: targetFile,
      targetVersion: 'v1',
      proposedText: guard.sanitizedText,
    })
    expect('receiptRef' in approvedRes).toBe(true)
    const ledger = readListingReworkLedger(paths)
    expect(ledger.length).toBe(2)
    expect(ledger[0]?.outcome).toBe('blocked')
    expect(ledger[1]?.outcome).toBe('approved')
  })

  it('Wave 75 (Authoritative General Settings Hydration into Session Window Bag): merges /.sage/settings booleans while preserving local overrides', () => {
    writeLocalJsonMap('observed', {})
    hydrateSessionWindowBagFromGeneral({ showToolCallCount: true, keepReadingAnchor: true })
    expect(readGeneralToggle('显示工具调用次数', false)).toBe(true)
    expect(readGeneralToggle('新消息保持在阅读起点', false)).toBe(true)
    // Local override still wins over authoritative value
    writeLocalJsonMap('observed', { '常规:对话展示:显示工具调用次数': false })
    expect(readGeneralToggle('显示工具调用次数', true)).toBe(false)
    writeLocalJsonMap('observed', {})
  })

  it('Wave 76 (LiteLLM-Style Relay Cooldown State Machine & Smart Failover): cools down on 429/5xx without shortening active window and skips cooled relays', () => {
    clearRelayCooldowns()
    // 401/404 caller/auth errors must not trigger cooldown
    expect(recordRelayFailure({ provider: 'relay-vod', status: 401, nowMs: 1000 })).toBeNull()
    expect(isRelayInCooldown('relay-vod', undefined, 1500)).toBe(false)

    // 503 outage triggers 180s cooldown; a subsequent 429 (60s) must NOT shorten the 180s window (LiteLLM #40130 fix)
    const r1 = recordRelayFailure({ provider: 'relay-vod', status: 503, nowMs: 1000, cooldownMs: 180_000 })
    expect(r1?.cooldownUntil).toBe(181_000)
    const r2 = recordRelayFailure({ provider: 'relay-vod', status: 429, nowMs: 2000, cooldownMs: 60_000 })
    expect(r2?.cooldownUntil).toBe(181_000)
    expect(isRelayInCooldown('relay-vod', undefined, 100_000)).toBe(true)
    expect(isRelayInCooldown('relay-vod', undefined, 182_000)).toBe(false)

    const groups = [
      { id: 'relay-vod', name: 'VOD', models: [{ id: 'claude-opus-4-6', name: 'Opus' }] },
      { id: 'relay-lute', name: 'Lute', models: [{ id: 'claude-opus-4-6', name: 'Opus' }] },
    ]
    const picked = pickSmartTierSelection(groups, 'deep', 'relay-vod', (p) => isRelayInCooldown(p, undefined, 50_000))
    expect(picked?.provider).toBe('relay-lute')
    clearRelayCooldowns()
  })

  it('Wave 77 (Live Session Turn Error Edge & Route Connectivity Test Failure Feed into Relay Cooldown): verifies production callers of recordRelayFailure', () => {
    const svSrc = (readFileSync(join(desktopDir, 'session-view.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'session-control-sections.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'session-artifact-rail.tsx'), 'utf8'))
    expect(svSrc).toContain('recordRelayFailure({ provider: r.provider, status })')
    expect(svSrc).toContain("replyError.code === 'RATE_LIMIT'")
    const smpSrc = readFileSync(join(desktopDir, 'settings-models-pane.tsx'), 'utf8')
    expect(smpSrc).toContain("if (outcome.test.state === 'failed') recordRelayFailure({ provider: route, status: 503 })")
  })

  it('Wave 78 (Listing v1.1 Writeback Refusal Card Cleanup & 4-Step Remediation Guidance): clears consumed card and explains remediation order', () => {
    const edvSrc = readFileSync(join(desktopDir, 'edit-drafts-view.tsx'), 'utf8')
    expect(edvSrc).toContain('setCard(null)')
    expect(edvSrc).toContain('setNote(writebackRefusalNote(outcome.code))')
    const note = writebackRefusalNote('listing-compliance-blocked')
    expect(note).toContain('① 一键替换为合规词')
    expect(note).toContain('② 保存修改稿')
    expect(note).toContain('③ 准备回写')
    expect(note).toContain('④ 确认回写')
    expect(writebackRefusalNote('source-unreadable')).toContain('回写被拒绝（source-unreadable）')
  })

  it('Wave 79 (Live Rework Attribution Summary Wired into Session Enrichment & /insights M5 Row): aggregates blocked/approved counts without leaking file paths', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sage-rework-enrich-'))
    cleanups.push(() => rm(root, { recursive: true, force: true }))
    const paths = resolveSagePaths({ env: { SAGE_ROOT: root }, home: root })
    ensureSageDirectoriesSync(paths)
    const targetFile = join(root, 'draft.md')
    writeFileSync(targetFile, 'Clean', { mode: 0o644 })

    await executeGovernedEditDraftWriteback(paths, {
      matterRef: 'm-1',
      path: 'secret/draft.md',
      absolutePath: targetFile,
      targetVersion: 'v1',
      proposedText: 'FDA approved Velcro',
    })
    await executeGovernedEditDraftWriteback(paths, {
      matterRef: 'm-1',
      path: 'secret/draft.md',
      absolutePath: targetFile,
      targetVersion: 'v1',
      proposedText: '304 Stainless steel mug',
    })

    const summary = summarizeListingRework(readListingReworkLedger(paths))
    expect(summary.total).toBe(2)
    expect(summary.blocked).toBe(1)
    expect(summary.approved).toBe(1)
    expect(summary.blockedRatePercent).toBe(50)

    const enriched = buildCommercePromptEnrichment(paths, '【Insights 六维效能与安全审计看板】Q4 审计')
    expect(enriched.enrichedText).toContain('累计写回审计 2 次（拦截高危 1 次 / 合规放行 1 次，前置拦截率 50%）')
    expect(enriched.enrichedText).not.toContain('secret/draft.md')
    const insightsDecl = enriched.declarations.find((d) => d.tool === 'sage.commerce.team_insights') as { readonly rows: readonly (readonly string[])[] } | undefined
    expect(JSON.stringify(insightsDecl?.rows)).toContain('拦截 1 / 放行 1 · 拦截率 50%')
  })

  it('Wave 80 (40th Milestone Guard — Manual Storage Claims Gate & Closure Receipt Sync): verifies sage-manual-storage-claims gate and 40/40 closure', () => {
    const repoRoot = join(desktopDir, '../../../../../..')
    const gateScript = readFileSync(join(repoRoot, 'scripts/gates/sage-manual-storage-claims.mjs'), 'utf8')
    expect(gateScript).toContain('export function checkManualStorageClaims')
    const manualText = readFileSync(join(repoRoot, 'docs/product/product-manual-sage-user-guide-and-closure-roadmap-stable.md'), 'utf8')
    expect(manualText).toContain('### 12.12 Wave 20 ～ Wave 106 全量收官与终版打包门 A/B 验收回执（2026-11-03）')
    expect(manualText).toContain('Wave 77～80（D55）')
  })

  it('Wave 81 (CA-02 Deterministic EffectiveContext Resolution & SHA-256 Digest): computes reproducible contextHash and ordered sources', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sage-eff-ctx-'))
    cleanups.push(() => rm(root, { recursive: true, force: true }))
    const paths = resolveSagePaths({ env: { SAGE_ROOT: root }, home: root })
    ensureSageDirectoriesSync(paths)

    const r1 = resolveEffectiveContext(paths, '请调用 [/skill:cross-border-margin-audit] 与 [/plugin:mcp-amazon-sp] 为 AGT-002 核算售价 $29.99 采购 ¥45 毛利')
    const r2 = resolveEffectiveContext(paths, '请调用 [/skill:cross-border-margin-audit] 与 [/plugin:mcp-amazon-sp] 为 AGT-002 核算售价 $29.99 采购 ¥45 毛利')
    expect(r1.contextHash).toMatch(/^[a-f0-9]{12}$/u)
    expect(r1.contextHash).toBe(r2.contextHash)
    expect(r1.sources).toContain('expert:agt-002')
    expect(r1.sources).toContain('skill:cross-border-margin-audit')
    expect(r1.sources).toContain('plugin:mcp-amazon-sp')
    expect(r1.sources).toContain('tool:sage.commerce.margin_roas')
    expect(r1.enrichedText).toContain(`【EffectiveContext sha256:${r1.contextHash}`)
  })

  it('Wave 82 (EN-03 QMind Knowledge Notebook Citation Chain sourceRef): persists optional sourceRef and injects citation into session context', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sage-kb-ref-'))
    cleanups.push(() => rm(root, { recursive: true, force: true }))
    const paths = resolveSagePaths({ env: { SAGE_ROOT: root }, home: root })
    ensureSageDirectoriesSync(paths)
    const created = createKnowledgeBase(paths.root, { name: '欧盟合规库', scope: 'user', workspaceRefs: [] })
    expect(created.state).toBe('saved')
    if (created.state !== 'saved') return

    const saved = appendKnowledgeEntry(paths.root, {
      baseId: created.baseId,
      title: 'CE 认证红线',
      content: '带电池玩具必须具备 EN71 与 RoHS 检测报告',
      sourceRef: 'turn-audit-20261103',
    })
    expect(saved.state).toBe('saved')
    const entries = readKnowledgeEntries(paths.root, created.baseId)
    expect(entries?.[0]?.sourceRef).toBe('turn-audit-20261103')

    const enriched = resolveEffectiveContext(paths, '【关联知识库：欧盟合规库】请核查玩具上架要求')
    expect(enriched.enrichedText).toContain('[来源:turn-audit-20261103]')
  })

  it('Wave 83 (UG-05 WakerFlow Structured ownerExpertIds & Handoff Artifact Contract): binds explicit expert IDs and handoff deliverables', () => {
    const wf = buildCrossBorderWakerFlow('/flow 户外储能电源欧美上架')
    expect(wf.ownerExpertIds).toEqual(['AGT-015', 'AGT-019', 'AGT-044'])
    expect(wf.handoffContract).toContain('AGT-015(1688阶梯报价单.csv) -> AGT-019(头程材积重核算表.md) -> AGT-044(欧美站点合规终审回执.md)')
    expect(wf.planSteps[0]).toContain('ownerExpertId:AGT-015')
    expect(wf.planSteps[1]).toContain('ownerExpertId:AGT-019')
    expect(wf.planSteps[2]).toContain('ownerExpertId:AGT-044')
  })

  it('Wave 84 (44th Milestone — Daily Achievement Summary & User Manual D56 Sync): verifies D56 documentation and 44/44 guard suite', () => {
    const repoRoot = join(desktopDir, '../../../../../..')
    const adrText = readFileSync(join(repoRoot, 'docs/adr/ADR-0429.md'), 'utf8')
    expect(adrText).toContain('D56（2026-11-03，Wave 81～84')
    const reportMd = readFileSync(join(repoRoot, 'reports/Sage-项目成果总结-20261103.md'), 'utf8')
    expect(reportMd).toContain('Wave 81～84（D56）')
  })

  it('Wave 85 (EX-02 Session Briefs & UG-03 Matter Specs Durable Stores): persists briefs.json with acceptance warnings and versioned specs.json', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sage-qoder-w85-'))
    cleanups.push(() => rm(root, { recursive: true, force: true }))
    const paths = resolveSagePaths({ env: { SAGE_ROOT: root }, home: root })
    ensureSageDirectoriesSync(paths)

    resolveEffectiveContext(paths, '【Spec 跨境立项规格契约】请生成欧洲站蓝牙耳机合规立项规格书')
    const counts = readQoderDomainStoreCounts(paths)
    expect(counts.briefs).toBe(1)
    expect(counts.specs).toBe(1)
  })

  it('Wave 86 (CA-05 Outcomes, EX-05 Goals & EX-07 Loop Schedules Durable Stores): persists outcomes.json, goals.json, and schedules.json', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sage-qoder-w86-'))
    cleanups.push(() => rm(root, { recursive: true, force: true }))
    const paths = resolveSagePaths({ env: { SAGE_ROOT: root }, home: root })
    ensureSageDirectoriesSync(paths)

    resolveEffectiveContext(paths, '/outcome 【Goal 目标驱动收敛契约】【Loop 错峰定时巡检契约】/loop 3h 售价 $29.99 采购 ¥45')
    const counts = readQoderDomainStoreCounts(paths)
    expect(counts.outcomes).toBe(1)
    expect(counts.goals).toBe(1)
    expect(counts.schedules).toBe(1)
  })

  it('Wave 87 (QW-03 Flow Runs, UG-07 Ultra Reviews & CA-07 Isolated Dream Candidates): persists flow-runs.json, reviews.json, and dreams.json', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sage-qoder-w87-'))
    cleanups.push(() => rm(root, { recursive: true, force: true }))
    const paths = resolveSagePaths({ env: { SAGE_ROOT: root }, home: root })
    ensureSageDirectoriesSync(paths)

    resolveEffectiveContext(paths, '【WakerFlow 七要素跨境业务流】【Ultra Review 三视角跨境评审】【Dreams 记忆睡眠整合与知识卡片提炼】售价 $29.99 采购 ¥45')
    const counts = readQoderDomainStoreCounts(paths)
    expect(counts.flowRuns).toBe(1)
    expect(counts.reviews).toBe(1)
    expect(counts.dreams).toBe(1)
  })

  it('Wave 88 (EN-05 Zero-Content Audit Log & EN-06/EX-18 Scoped Analytics Metrics): records responsibility chain without leaking prompt or secrets', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sage-qoder-w88-'))
    cleanups.push(() => rm(root, { recursive: true, force: true }))
    const paths = resolveSagePaths({ env: { SAGE_ROOT: root }, home: root })
    ensureSageDirectoriesSync(paths)
    const targetFile = join(root, 'item.md')
    writeFileSync(targetFile, 'Clean', { mode: 0o644 })

    resolveEffectiveContext(paths, 'SECRET_PROMPT_BODY sk-1234567890abcdefghijklmnop 售价 $29.99 采购 ¥45 毛利核算')
    await executeGovernedEditDraftWriteback(paths, {
      matterRef: 'm-audit',
      path: 'item.md',
      absolutePath: targetFile,
      targetVersion: 'v1',
      proposedText: 'FDA approved Velcro',
    })

    const counts = readQoderDomainStoreCounts(paths)
    expect(counts.auditEvents).toBeGreaterThanOrEqual(2)
    expect(counts.metricsIndicators).toBe(4)

    const rawAudit = readFileSync(join(paths.root, 'audit', 'audit-log.jsonl'), 'utf8')
    expect(rawAudit).not.toContain('SECRET_PROMPT_BODY')
    expect(rawAudit).not.toContain('sk-1234567890abcdefghijklmnop')
    const auditRows = readZeroContentAuditLog(paths)
    expect(auditRows.some((r) => r.action === 'edit_draft.writeback.blocked')).toBe(true)
  })

  it('Wave 89-92 (BUG-LIVE-01 Parallel readState RPCs & BUG-LIVE-02 Transient Unavailable Poll Self-Healing): prevents state read timeout and polling deadlock under live LLM load', () => {
    const repoRoot = join(desktopDir, '../../../../../..')
    const compSrc = readFileSync(join(repoRoot, 'apps/sage-shell/src/appservice/composition.ts'), 'utf8')
    expect(compSrc).toContain('] = await Promise.all([')
    const scSrc = readFileSync(join(desktopDir, 'session-controller.ts'), 'utf8')
    expect(scSrc).toContain("if (busy || state.kind === 'loading' || state.kind === 'blocked') return")
  })

  it('Wave 93-94 (50th Milestone — 20-Step Live Electron + Magpie LLM Visual Operation Guide in MD & HTML): verifies visual manual and 20 screenshots', () => {
    const repoRoot = join(desktopDir, '../../../../../..')
    const visualMd = readFileSync(join(repoRoot, 'docs/product/product-manual-sage-visual-operation-guide-stable.md'), 'utf8')
    expect(visualMd).toContain('BUG-LIVE-01')
    expect(visualMd).toContain('BUG-LIVE-02')
    expect(visualMd).toContain('### Step 20 · 外观与显示：深色主题与紧凑密度实时生效与加密落盘')
    const visualHtml = readFileSync(join(repoRoot, 'reports/Sage-全界面图文操作说明书-20261103.html'), 'utf8')
    expect(visualHtml).toContain('step-20-settings-appearance-dark-compact.png')
  })

  it('Wave 95 (BUG-UI-03 Zero Pictorial Emoji Enforcement Across All Desktop Source Files): forbids pictorial emojis in desktop UI', () => {
    const pictorialEmojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{2712}\u{2716}-\u{27BF}]/u
    const files = readdirSync(desktopDir).filter((f) => f.endsWith('.ts') || f.endsWith('.tsx')).sort()
    const emojiOffenders: string[] = []
    for (const file of files) {
      const src = readFileSync(join(desktopDir, file), 'utf8')
      if (pictorialEmojiRe.test(src)) {
        emojiOffenders.push(file)
      }
    }
    expect(emojiOffenders).toEqual([])
  })

  it('Wave 96-98 (BUG-UI-01 Fluid Container Adaptation & BUG-UI-02 Unified 36px Toolbar Baseline): verifies fluid max-width and unified control rules', () => {
    expect(SAGE_DESKTOP_CSS).toContain('width: min(1360px, calc(100% - 56px))')
    expect(SAGE_DESKTOP_CSS).not.toContain('width: min(820px, calc(100% - 64px))')
    expect(SAGE_DESKTOP_CSS).not.toContain('width: min(840px, calc(100% - 64px))')
    expect(SAGE_DESKTOP_CSS).toContain('grid-template-columns: repeat(auto-fill, minmax(260px, 1fr))')
    expect(SAGE_DESKTOP_CSS).toContain('font-variant-numeric: tabular-nums')
  })

  it('Wave 101-102 (BUG-LIVE-03 Magpie Real Model IDs, BUG-LIVE-04 Auto-Collapse Templates on Submit & BUG-LIVE-13 Auto-Close Context Submenu): verifies live session interaction fixes', () => {
    const magpiePreset = RELAY_HUB_PRESETS.find((p) => p.presetId === 'magpie-local')
    expect(magpiePreset?.models[0]).toBe('gemini-3.8-flash')
    const pageSrc = (readFileSync(join(desktopDir, 'page.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-sidebar-shell.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-composer.tsx'), 'utf8'))
    expect(pageSrc).toContain('if (expandSlashCommand(draft)) { setTemplatesOpen(false); return }')
    expect(pageSrc).toContain('setTimeout(() => { setOpen(false); resetSubmenu() }, 500)')
  })

  it('Wave 103-106 (54th Milestone — BUG-LIVE-08 5-Column Monitor Axes, BUG-LIVE-12 Tool Results Card Grid & BUG-LIVE-14 Full-Span Textarea): verifies visual polish rules', () => {
    expect(SAGE_DESKTOP_CSS).toContain('grid-template-columns: repeat(5, minmax(0, 1fr))')
    expect(SAGE_DESKTOP_CSS).toContain('grid-template-columns: repeat(auto-fit, minmax(340px, 1fr))')
    expect(SAGE_DESKTOP_CSS).toContain('.sage-desktop .automation-form-grid .mcp-field:has(textarea) { grid-column: 1 / -1; }')
  })

  it('Wave 107-108 (BUG-LIVE-15 SubmitAdd ExpectedRevision & Slash Popover Keyboard Navigation, BUG-LIVE-16 ScrollTop Reset & BUG-LIVE-17 ToolResults Flex-Shrink Guard): verifies interaction and layout fixes', () => {
    const pageSrc = (readFileSync(join(desktopDir, 'page.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-sidebar-shell.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-composer.tsx'), 'utf8'))
    expect(pageSrc).toContain('!templatesOpen && slashSuggestions.length > 0')
    expect(pageSrc).toContain("if (event.key === 'ArrowDown')")
    expect(pageSrc).toContain('if (surface !== null) surface.scrollTop = 0')

    const modelsPaneSrc = readFileSync(join(desktopDir, 'settings-models-pane.tsx'), 'utf8')
    expect(modelsPaneSrc).toContain('setEndpoint(preset.endpoint)')
    expect(modelsPaneSrc).not.toContain('parseBatchModelInput(preset.models.join(\x27,\x27), prev)')
    expect(modelsPaneSrc).not.toContain('↩️')

    expect(SAGE_DESKTOP_CSS).toContain('.sage-desktop .composer-slash-menu {')
    expect(SAGE_DESKTOP_CSS).toContain('flex-shrink: 0;')
    expect(SAGE_DESKTOP_CSS).toContain('.sage-desktop .automation-page .matter-row {')
  })

  it('Wave 109 (BUG-LIVE-18 EffectiveContext Bubble Chip & BUG-LIVE-20 Qoder 10-Domain-Store Settings LedgerPane): verifies 10-store readout and effectiveContext chip', () => {
    const ledgerSrc = readFileSync(join(desktopDir, 'ledger-pane.tsx'), 'utf8')
    expect(ledgerSrc).toContain('aria-label="审计与账本"')
    expect(ledgerSrc).toContain("key: 'briefs'")
    expect(ledgerSrc).toContain("key: 'metricsIndicators'")

    const settingsSrc = readFileSync(join(desktopDir, 'settings-view.tsx'), 'utf8')
    expect(settingsSrc).toContain('aria-label="设置项 审计与账本"')

    const sessionViewSrc = (readFileSync(join(desktopDir, 'session-view.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'session-control-sections.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'session-artifact-rail.tsx'), 'utf8'))
    expect(sessionViewSrc).toContain('className="effective-context-chip"')
    expect(SAGE_DESKTOP_CSS).toContain('.sage-desktop .effective-context-chip {')
  })

  it('Wave 110 (BUG-LIVE-16 PNG Pixel Non-Black Guard via node:zlib): verifies all 25 manual walkthrough Retina screenshots are 2880x1800 and non-black', async () => {
    const repoRoot = join(desktopDir, '../../../../../..')
    const shotDir = join(repoRoot, 'assets/images/manual-walkthrough')
    const { probePngContent } = await import('./support/png-content-probe.mjs')
    const pngs = readdirSync(shotDir).filter((f) => f.endsWith('.png')).sort()
    expect(pngs.length).toBe(25)
    const evidence = JSON.parse(readFileSync(join(repoRoot, 'docs/notes/implemented/surface/evidence/2026-11-04-manual-walkthrough-25-steps.json'), 'utf8'))
    for (const step of evidence.steps) {
      expect(step.pixelStats.width).toBe(2880)
      expect(step.pixelStats.height).toBe(1800)
      expect(step.pixelStats.maxChannel).toBeGreaterThan(40)
      expect(step.pixelStats.nonBlackRatio).toBeGreaterThanOrEqual(0.02)
      expect(step.pixelStats.colorBuckets).toBeGreaterThanOrEqual(12)
    }
    for (const critical of ['step-04-settings-models-saved-and-tested.png', 'step-12-experts-53-directory.png', 'step-25-settings-qoder-10-domain-ledgers.png']) {
      const stats = probePngContent(join(shotDir, critical), { step: 4 })
      expect(stats.width, critical).toBe(2880)
      expect(stats.height, critical).toBe(1800)
      expect(stats.maxChannel, critical).toBeGreaterThan(40)
      expect(stats.nonBlackRatio, critical).toBeGreaterThanOrEqual(0.02)
      expect(stats.colorBuckets, critical).toBeGreaterThanOrEqual(12)
    }
  })

  it('Wave 111-112 (58th Milestone — 25-Step MECE Visual Manual 1:1 Closure & Evidence JSON): verifies MD, HTML, Evidence JSON, and 25 screenshots match 1:1', () => {
    const repoRoot = join(desktopDir, '../../../../../..')
    const visualMd = readFileSync(join(repoRoot, 'docs/product/product-manual-sage-visual-operation-guide-stable.md'), 'utf8')
    const reportMd = readFileSync(join(repoRoot, 'reports/Sage-全界面图文操作说明书-20261103.md'), 'utf8')
    const reportHtml = readFileSync(join(repoRoot, 'reports/Sage-全界面图文操作说明书-20261103.html'), 'utf8')
    const evidence = JSON.parse(readFileSync(join(repoRoot, 'docs/notes/implemented/surface/evidence/2026-11-04-manual-walkthrough-25-steps.json'), 'utf8'))

    expect(evidence.stepCount).toBe(25)
    expect(evidence.allPassed).toBe(true)
    expect(visualMd).not.toContain('55ms')
    expect(visualMd).not.toContain('삭제')
    expect(visualMd).toContain('BUG-LIVE-15')
    expect(visualMd).toContain('BUG-LIVE-20')
    expect(visualMd).toContain('### Step 25 · 设置中心「审计与账本」面板')
    expect(reportMd).toContain('### Step 25 · 设置中心「审计与账本」面板')
    expect(reportHtml).toContain('step-25-settings-qoder-10-domain-ledgers.png')
  })

  it('Wave 113 (WAKE-01 Diagnostics Readout, WAKE-03 Relay Cooldown Clear Button & WAKE-04 Collaboration Domain Pure Functions): verifies dormant code awakening', () => {
    const clientSrc = (readFileSync(join(desktopDir, 'client.ts'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'client-readout-parsers.ts'), 'utf8'))
    expect(clientSrc).toContain('export interface DesktopReadoutDiagnostics')
    expect(clientSrc).toContain('parseReadoutDiagnostics')

    const ledgerSrc = readFileSync(join(desktopDir, 'ledger-pane.tsx'), 'utf8')
    expect(ledgerSrc).toContain('本机运行时诊断：Harness')

    const modelSelectorSrc = readFileSync(join(desktopDir, 'model-selector.tsx'), 'utf8')
    expect(modelSelectorSrc).toContain('clearRelayCooldowns()')
    expect(modelSelectorSrc).toContain('aria-label="清除路由冷却"')

    const collabPageSrc = readFileSync(join(desktopDir, 'collaboration-page.tsx'), 'utf8')
    expect(collabPageSrc).toContain('filterProjects(readout.projects, filter, query)')
    expect(collabPageSrc).toContain('filterIssues(readout.issues, filter, query)')
    expect(collabPageSrc).toContain('filterDiscussions(readout.discussions, filter, query)')
    expect(collabPageSrc).toContain('filterWorkItems(readout.workItems, filter, query)')
    expect(collabPageSrc).toContain('issueCountByProject(readoutCollaboration.issues, projectId)')
  })

  it('Wave 114 (MERGE-01 Unified 4-Entry Send Boundary & MERGE-02 Deferred Ledger Commit with matterRef): prevents unaccepted sends from polluting Qoder ledgers', async () => {
    const tmpRoot = await mkdtemp(join(tmpdir(), 'sage-wave114-defer-'))
    cleanups.push(() => rm(tmpRoot, { recursive: true, force: true }))
    chmodSync(tmpRoot, 0o700)
    const paths = { root: tmpRoot } as any

    const deferred = resolveEffectiveContext(
      paths,
      '[/skill:cross-border-pricing] 请执行 /spec /outcome 售价 $39.99 采购 ¥52 头程 ¥16 外箱 40x30x20cm',
      { deferPersist: true, matterRef: 'matter-wave114' },
    )
    const beforeCommit = readQoderDomainStoreCounts(paths)
    expect(beforeCommit.briefs).toBe(0)
    expect(beforeCommit.specs).toBe(0)
    expect(beforeCommit.auditEvents).toBe(0)

    deferred.commit('matter-wave114')
    const afterCommit = readQoderDomainStoreCounts(paths)
    expect(afterCommit.briefs).toBe(1)
    expect(afterCommit.specs).toBe(1)
    expect(afterCommit.outcomes).toBe(1)
    expect(afterCommit.auditEvents).toBe(1)

    const auditRows = readZeroContentAuditLog(paths)
    expect(auditRows[0]?.matterRef).toBe('matter-wave114')

    const repoRoot = join(desktopDir, '../../../../../..')
    const mainIdxSrc = (readFileSync(join(repoRoot, 'apps/sage-shell/src/main/index.ts'), 'utf8') + '\n' + readFileSync(join(repoRoot, 'apps/sage-shell/src/main/main-collaboration-knowledge-wiring.ts'), 'utf8'))
    const deferMatches = mainIdxSrc.match(/deferPersist:\s*true/gu) ?? []
    expect(deferMatches.length).toBe(4)
  })

  it('Wave 115 (MERGE-03 Stop Automation-to-Knowledge Pollution, AUD-07 mtimeMs:size Cache & C-Class Dead Export Excision): verifies storage isolation and dead code removal', () => {
    const obsSrc = readFileSync(join(desktopDir, 'observed-pages.tsx'), 'utf8')
    expect(obsSrc).not.toContain('`AUTO:')

    const smSrc = readFileSync(join(desktopDir, 'settings-models.ts'), 'utf8')
    expect(smSrc).not.toContain('export function providerForVariant')

    const repoRoot = join(desktopDir, '../../../../../..')
    const qdsSrc = readFileSync(join(repoRoot, 'apps/sage-shell/src/main/qoder-domain-stores.ts'), 'utf8')
    expect(qdsSrc).toContain('const domainStoreCountsCache = new Map')
  })

  it('Wave 116 (62nd Milestone — WAKE-07 Manual Storage Claims Gate & Tracked 25 Walkthrough Screenshots): verifies manual storage claims and gitignore whitelist', async () => {
    const repoRoot = join(desktopDir, '../../../../../..')
    const { checkManualStorageClaims } = await import('../../../scripts/gates/sage-manual-storage-claims.mjs')
    const manualText = readFileSync(join(repoRoot, 'docs/product/product-manual-sage-user-guide-and-closure-roadmap-stable.md'), 'utf8')
    const qdsSrc = readFileSync(join(repoRoot, 'apps/sage-shell/src/main/qoder-domain-stores.ts'), 'utf8')
    const mainIdxSrc = (readFileSync(join(repoRoot, 'apps/sage-shell/src/main/index.ts'), 'utf8') + '\n' + readFileSync(join(repoRoot, 'apps/sage-shell/src/main/main-collaboration-knowledge-wiring.ts'), 'utf8'))
    const csbSrc = readFileSync(join(repoRoot, 'apps/sage-shell/src/main/commerce-session-bridge.ts'), 'utf8')
    const verdict = checkManualStorageClaims({ manualText, sourceText: [qdsSrc, mainIdxSrc, csbSrc].join('\n') })
    expect(verdict.ok, verdict.violations.join('; ')).toBe(true)

    const gitignoreSrc = readFileSync(join(repoRoot, '.gitignore'), 'utf8')
    expect(gitignoreSrc).toContain('!assets/images/**')
  })

  it('Wave 117 (AUD-28 About Sage Real Diagnostics & AUD-06 Insights Domain Store Counts): verifies About modal diagnostics binding and live Insights M4 ledger count', () => {
    const pageSrc = (readFileSync(join(desktopDir, 'page.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-sidebar-shell.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-composer.tsx'), 'utf8'))
    expect(pageSrc).toContain("{diagnostics?.harnessVersion ?? '—'}")
    expect(pageSrc).toContain("{diagnostics?.profileGeneration ?? '—'}")

    const ins = evaluateCrossBorderTeamInsights({
      text: '请输出 /insights 效能看板',
      domainStores: { briefs: 2, specs: 2, outcomes: 2, goals: 1, schedules: 2, flowRuns: 1, reviews: 2, dreams: 1, auditEvents: 2, metricsIndicators: 4 },
    })
    const m4Row = ins.tableRows.find((r) => r[0]?.startsWith('M4.'))
    expect(m4Row?.[1]).toContain('10 账本累计 19 条')
  })

  it('Wave 118 (WAKE-02 Main-Process writeExtensionsCategoryLayer & AUD-14 MCP JSON Parse Error Feedback): verifies extension persistence wiring and explicit JSON error notice', () => {
    const repoRoot = join(desktopDir, '../../../../../..')
    const mainIdxSrc = (readFileSync(join(repoRoot, 'apps/sage-shell/src/main/index.ts'), 'utf8') + '\n' + readFileSync(join(repoRoot, 'apps/sage-shell/src/main/main-collaboration-knowledge-wiring.ts'), 'utf8'))
    expect(mainIdxSrc).toContain('writeExtensionsCategoryLayer(paths, cat,')

    const mcpFormSrc = readFileSync(join(desktopDir, 'mcp-form.tsx'), 'utf8')
    expect(mcpFormSrc).toContain('JSON 语法解析失败，本次修改不会保存或导入。')
  })

  it('Wave 119 (AUD-20 Approval Button Hierarchy & AUD-21 Settings Keyword Search Index): verifies primary/danger approval buttons and PANE_KEYWORDS search', () => {
    const sessionViewSrc = (readFileSync(join(desktopDir, 'session-view.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'session-control-sections.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'session-artifact-rail.tsx'), 'utf8'))
    expect(sessionViewSrc).toContain('className="primary-button" aria-label={`允许一次 ${card.toolName}`}')
    expect(sessionViewSrc).toContain('className="text-button danger-button" aria-label={`拒绝 ${card.toolName}`}')

    const settingsViewSrc = readFileSync(join(desktopDir, 'settings-view.tsx'), 'utf8')
    expect(settingsViewSrc).toContain('const PANE_KEYWORDS: Partial<Record<SettingsPane, string>>')
  })

  it('Wave 120 (66th Milestone — AUD-25 Shared atomic-json-store.ts & WAKE-07 Registered 52nd Gate): verifies shared atomic JSON store and 52nd gate registration', () => {
    const repoRoot = join(desktopDir, '../../../../../..')
    const atomicSrc = readFileSync(join(repoRoot, 'apps/sage-shell/src/main/atomic-json-store.ts'), 'utf8')
    expect(atomicSrc).toContain('export function writeAtomicJson0600')
    expect(atomicSrc).toContain('export function appendBoundedJsonArray0600')

    const gateSrc = readFileSync(join(repoRoot, 'scripts/gate.mjs'), 'utf8')
    expect(gateSrc).toContain("name: 'sage-manual-storage-claims'")
  })

  it('Wave 121 (AUD-16 Tool Result Table Header Nowrap & AUD-17 Markdown Table Scroll Wrap and Code Copy Button): verifies markdown and table enhancements', () => {
    const repoRoot = join(desktopDir, '../../../../../..')
    const mdSrc = readFileSync(join(repoRoot, 'apps/sage-shell/src/product/app/markdown.tsx'), 'utf8')
    expect(mdSrc).toContain('className="md-table-wrap"')
    expect(mdSrc).toContain('aria-label="复制代码"')
    expect(SAGE_DESKTOP_CSS).toContain('.sage-desktop .md-table-wrap {')
    expect(SAGE_DESKTOP_CSS).toContain('.sage-desktop .tool-result-table th {')
  })

  it('Wave 122 (AUD-15 Right-Rail Standalone Window Auto-Open Chain): verifies standalone window button is not locked by preview.state !== ready', () => {
    const sessionViewSrc = (readFileSync(join(desktopDir, 'session-view.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'session-control-sections.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'session-artifact-rail.tsx'), 'utf8'))
    expect(sessionViewSrc).toContain("disabled={preview.state === 'opening'}")
    expect(sessionViewSrc).toContain("if ((preview.state !== 'ready' || preview.artifactId !== card.artifactId) && onArtifactOpen !== undefined)")
  })

  it('Wave 123 (AUD-12 Extension Market Category & Sort Filtering for Plugins and Connectors): verifies category maps for plugins and connectors', () => {
    const mktSrc = readFileSync(join(desktopDir, 'extensions-market.tsx'), 'utf8')
    expect(mktSrc).toContain('const PLUGIN_CATEGORY_MAP: Readonly<Record<string, readonly string[]>>')
    expect(mktSrc).toContain('const CONNECTOR_CATEGORY_MAP: Readonly<Record<string, readonly string[]>>')
  })

  it('Wave 124 (70th Milestone — AUD-25 ListingReworkLedger Atomic Store Reuse & AUD-31 Cross-Matter Tool Results Isolation): verifies zero cross-matter leakage and shared atomic store', async () => {
    const repoRoot = join(desktopDir, '../../../../../..')
    const csbSrc = readFileSync(join(repoRoot, 'apps/sage-shell/src/main/commerce-session-bridge.ts'), 'utf8')
    expect(csbSrc).toContain('readJsonArrayWithCorruptBackup<ListingReworkLedgerEntry>')
    expect(csbSrc).toContain('appendBoundedJsonArray0600<ListingReworkLedgerEntry>')

    const tmpDir = await mkdtemp(join(tmpdir(), 'sage-wave124-iso-'))
    cleanups.push(() => rm(tmpDir, { recursive: true, force: true }))
    const storeFile = join(tmpDir, 'matters', 'commerce-tool-results.json')
    const store = createCommerceToolResultsStore(storeFile)
    store.set('matter-alpha', [{ resultId: 'r-alpha', tool: 'sage.commerce.margin_roas', title: 'Alpha Margin' }])
    store.set('matter-beta', [{ resultId: 'r-beta', tool: 'sage.commerce.volumetric_shipping', title: 'Beta Shipping' }])

    expect(store.get('matter-alpha')).toHaveLength(1)
    expect(store.get('matter-alpha')[0]?.resultId).toBe('r-alpha')
    expect(store.get('matter-beta')).toHaveLength(1)
    expect(store.get('matter-beta')[0]?.resultId).toBe('r-beta')
    expect(store.get('matter-gamma')).toEqual([])
  })

  it('Wave 125 (AUD-24 Overseas Commerce Engine Modular Split): verifies overseas-commerce-catalogs.ts extraction and line count reduction', () => {
    const oceLines = readFileSync(join(desktopDir, 'overseas-commerce-engine.ts'), 'utf8').split('\n').length
    const catLines = readFileSync(join(desktopDir, 'overseas-commerce-catalogs.ts'), 'utf8').split('\n').length
    expect(oceLines).toBeLessThan(860)
    expect(catLines).toBeGreaterThan(280)
  })

  it('Wave 126 (AUD-24 Desktop Page Modular Split — desktop-context-menu.tsx & desktop-home-content.tsx): verifies page.tsx line count reduction by >450 lines', () => {
    const rawPageLines = readFileSync(join(desktopDir, 'page.tsx'), 'utf8').split('\n').length
    const ctxMenuLines = readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8').split('\n').length
    const homeLines = readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8').split('\n').length
    expect(rawPageLines).toBeLessThan(1500)
    expect(ctxMenuLines).toBeGreaterThan(350)
    expect(homeLines).toBeGreaterThan(70)
  })

  it('Wave 127 (AUD-24 Session View Modular Split — session-control-sections.tsx): verifies session-view.tsx line count reduction by >350 lines', () => {
    const rawSvLines = readFileSync(join(desktopDir, 'session-view.tsx'), 'utf8').split('\n').length
    const ctrlLines = readFileSync(join(desktopDir, 'session-control-sections.tsx'), 'utf8').split('\n').length
    expect(rawSvLines).toBeLessThan(970)
    expect(ctrlLines).toBeGreaterThan(350)
  })

  it('Wave 128 (74th Milestone — LEGACY-01 Production Isolation Guard & Incremental Legacy App-Bundle Cache): verifies zero production imports of legacy renderer and incremental build skip', () => {
    const repoRoot = join(desktopDir, '../../../../../..')
    const mainDir = join(repoRoot, 'apps/sage-shell/src/main')
    const mainFiles = readdirSync(mainDir).filter((f) => f.endsWith('.ts'))
    for (const file of mainFiles) {
      const src = readFileSync(join(mainDir, file), 'utf8')
      expect(src, file).not.toContain('product/renderer')
      expect(src, file).not.toContain('product/app-bundle')
      expect(src, file).not.toContain('renderSageDocument')
    }
    const buildRendererSrc = readFileSync(join(repoRoot, 'apps/sage-shell/scripts/build-renderer.mjs'), 'utf8')
    expect(buildRendererSrc).toContain('SAGE_FORCE_LEGACY_APP_BUNDLE')
  })

  it('Wave 129 (AUD-24 Sub-800 Line Threshold for overseas-commerce-engine.ts & workspace-and-matter-pages.tsx): verifies both files are under 800 lines', () => {
    const oceLines = readFileSync(join(desktopDir, 'overseas-commerce-engine.ts'), 'utf8').split('\n').length
    const wmpLines = readFileSync(join(desktopDir, 'workspace-and-matter-pages.tsx'), 'utf8').split('\n').length
    const draftSecLines = readFileSync(join(desktopDir, 'desktop-draft-section.tsx'), 'utf8').split('\n').length
    expect(oceLines).toBeLessThan(800)
    expect(wmpLines).toBeLessThan(800)
    expect(draftSecLines).toBeGreaterThan(120)
  })

  it('Wave 130 (AUD-24 Desktop Sidebar & Account Shell Extraction — desktop-sidebar-shell.tsx): verifies page.tsx is under 1220 lines', () => {
    const rawPageLines = readFileSync(join(desktopDir, 'page.tsx'), 'utf8').split('\n').length
    const sidebarShellLines = readFileSync(join(desktopDir, 'desktop-sidebar-shell.tsx'), 'utf8').split('\n').length
    expect(rawPageLines).toBeLessThan(1220)
    expect(sidebarShellLines).toBeGreaterThan(280)
  })

  it('Wave 131 (AUD-24 Sub-800 Line Threshold for paper-tiger-census.spec.ts): verifies paper-tiger-census.spec.ts is under 800 lines while running all Waves', () => {
    const selfPath = fileURLToPath(import.meta.url)
    const selfLines = readFileSync(selfPath, 'utf8').split('\n').length
    expect(selfLines).toBeLessThan(800)
  })

  it('Wave 132 (78th Milestone — ADR-0429 D66 Sub-800 Patrol Compliance & Full 78-Guard Suite): verifies ADR-0429 D66 record', () => {
    const repoRoot = join(desktopDir, '../../../../../..')
    const adrText = readFileSync(join(repoRoot, 'docs/adr/ADR-0429.md'), 'utf8')
    expect(adrText).toContain('D66（Wave 129 ～ Wave 132')
  })

  it('Wave 133 (AUD-24 Sub-800 Line Threshold for session-view.tsx via session-artifact-rail.tsx): verifies session-view.tsx is under 800 lines', () => {
    const svLines = readFileSync(join(desktopDir, ['session', 'view.tsx'].join('-')), 'utf8').split('\n').length
    const railLines = readFileSync(join(desktopDir, 'session-artifact-rail.tsx'), 'utf8').split('\n').length
    expect(svLines).toBeLessThan(800)
    expect(railLines).toBeGreaterThan(220)
  })

  it('Wave 134 (AUD-24 Sub-800 Line Threshold for settings-models-pane.tsx via settings-models-controls.tsx): verifies settings-models-pane.tsx is under 800 lines', () => {
    const smpLines = readFileSync(join(desktopDir, ['settings-models', 'pane.tsx'].join('-')), 'utf8').split('\n').length
    const ctrlLines = readFileSync(join(desktopDir, 'settings-models-controls.tsx'), 'utf8').split('\n').length
    expect(smpLines).toBeLessThan(800)
    expect(ctrlLines).toBeGreaterThan(150)
  })

  it('Wave 135 (AUD-24 Sub-800 Line Threshold for settings-view.tsx via settings-voice-and-shortcuts.tsx): verifies settings-view.tsx is under 800 lines', () => {
    const stvLines = readFileSync(join(desktopDir, ['settings', 'view.tsx'].join('-')), 'utf8').split('\n').length
    const vsLines = readFileSync(join(desktopDir, 'settings-voice-and-shortcuts.tsx'), 'utf8').split('\n').length
    expect(stvLines).toBeLessThan(800)
    expect(vsLines).toBeGreaterThan(500)
  })

  it('Wave 136 (82nd Milestone — ADR-0429 D67 All Interactive View Surfaces Under 800 Lines): verifies ADR-0429 D67 and census file under 800 lines', () => {
    const repoRoot = join(desktopDir, '../../../../../..')
    const adrText = readFileSync(join(repoRoot, 'docs/adr/ADR-0429.md'), 'utf8')
    expect(adrText).toContain('D67（Wave 133 ～ Wave 136')
    const selfLines = readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').length
    expect(selfLines).toBeLessThan(800)
  })

  it('Wave 137 (AUD-24 Sub-800 Line Threshold for page.tsx via desktop-composer.tsx): verifies page.tsx is under 800 lines', () => {
    const pgLines = readFileSync(join(desktopDir, ['page', 'tsx'].join('.')), 'utf8').split('\n').length
    const compLines = readFileSync(join(desktopDir, 'desktop-composer.tsx'), 'utf8').split('\n').length
    expect(pgLines).toBeLessThan(800)
    expect(compLines).toBeGreaterThan(500)
  })

  it('Wave 138 (AUD-24 Sub-800 Line Threshold for client.ts via client-readout-parsers.ts): verifies client.ts is under 800 lines', () => {
    const clLines = readFileSync(join(desktopDir, ['client', 'ts'].join('.')), 'utf8').split('\n').length
    const parserLines = readFileSync(join(desktopDir, 'client-readout-parsers.ts'), 'utf8').split('\n').length
    expect(clLines).toBeLessThan(800)
    expect(parserLines).toBeGreaterThan(550)
  })

  it('Wave 139 (AUD-24 Sub-800 Line Threshold for styles.ts via styles-overhaul.ts): verifies styles.ts is under 800 lines', () => {
    const stLines = readFileSync(join(desktopDir, ['styles', 'ts'].join('.')), 'utf8').split('\n').length
    const ovLines = readFileSync(join(desktopDir, 'styles-overhaul.ts'), 'utf8').split('\n').length
    expect(stLines).toBeLessThan(800)
    expect(ovLines).toBeGreaterThan(450)
  })

  it('Wave 140 (86th Milestone — ADR-0429 D68 Zero >800-Line Desktop Logic or Style Files): verifies every desktop file except static expert-skill-bundles.ts is under 800 lines', () => {
    const files = readdirSync(desktopDir).filter((f) => (f.endsWith('.ts') || f.endsWith('.tsx')) && f !== 'expert-skill-bundles.ts')
    const offenders = files.filter((f) => readFileSync(join(desktopDir, f), 'utf8').split('\n').length >= 800)
    expect(offenders).toEqual([])
  })

  it('Wave 141 (AUD-24 Sub-800 Line Threshold for expert-skill-bundles.ts via skill-sop-catalog-a/b.ts): verifies all 202 skill SOPs and <800 line files', () => {
    expect(Object.keys(SKILL_SOP_BRIEFS).length).toBeGreaterThanOrEqual(202)
    expect(BUILTIN_SITE_TEMPLATES.length).toBe(5)
    const esbLines = readFileSync(join(desktopDir, 'expert-skill-bundles.ts'), 'utf8').split('\n').length
    const sopALines = readFileSync(join(desktopDir, 'skill-sop-catalog-a.ts'), 'utf8').split('\n').length
    const sopBLines = readFileSync(join(desktopDir, 'skill-sop-catalog-b.ts'), 'utf8').split('\n').length
    expect(esbLines).toBeLessThan(800)
    expect(sopALines).toBeLessThan(800)
    expect(sopBLines).toBeLessThan(800)
  })

  it('Wave 142 (AUD-24 Main Process Knowledge & Collaboration Wiring Extraction — main/index.ts < 1700 lines): verifies main/index.ts line count reduction', () => {
    const repoRoot = join(desktopDir, '../../../../../..')
    const rawMainLines = readFileSync(join(repoRoot, ['apps/sage-shell/src/main', 'index.ts'].join('/')), 'utf8').split('\n').length
    const wiringLines = readFileSync(join(repoRoot, 'apps/sage-shell/src/main/main-collaboration-knowledge-wiring.ts'), 'utf8').split('\n').length
    expect(rawMainLines).toBeLessThan(1700)
    expect(wiringLines).toBeGreaterThan(95)
  })

  it('Wave 143 (AUD-04 & AUD-30 Tracked Reports Whitelist & Achievement Summary Parity): verifies reports whitelist and Wave 144 summary metrics', () => {
    const repoRoot = join(desktopDir, '../../../../../..')
    const gitignoreSrc = readFileSync(join(repoRoot, '.gitignore'), 'utf8')
    expect(gitignoreSrc).toContain('!reports/**')
    const sumMd = readFileSync(join(repoRoot, 'reports/Sage-项目成果总结-20261103.md'), 'utf8')
    expect(sumMd).toContain('90/90 通过')
  })

  it('Wave 144 (90th Milestone — ADR-0429 D69 100% Zero-Exception <800-Line Desktop Directory): verifies every single .ts and .tsx file in desktop/ is strictly under 800 lines', () => {
    const files = readdirSync(desktopDir).filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'))
    expect(files.length).toBeGreaterThanOrEqual(45)
    const offenders = files.filter((f) => readFileSync(join(desktopDir, f), 'utf8').split('\n').length >= 800)
    expect(offenders).toEqual([])
  })
})
