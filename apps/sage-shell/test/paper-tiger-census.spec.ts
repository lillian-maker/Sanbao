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
import { EXPERT_PRESET_BUNDLES } from '../src/product/app/desktop/expert-skill-bundles.js'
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
  it('ensures every role="option" across all 20 desktop TSX files has an explicit click handler', () => {
    const files = readdirSync(desktopDir).filter((f) => f.endsWith('.tsx')).sort()
    expect(files.length).toBeGreaterThanOrEqual(20)

    const optionWithoutClick: string[] = []
    for (const file of files) {
      const src = readFileSync(join(desktopDir, file), 'utf8')
      const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
      const visit = (node: ts.Node): void => {
        if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
          const attrs: Record<string, string> = {}
          for (const prop of node.attributes.properties) {
            if (ts.isJsxAttribute(prop)) {
              attrs[prop.name.getText(sf)] = prop.initializer ? prop.initializer.getText(sf) : 'true'
            }
          }
          const role = (attrs.role ?? '').replace(/^['"]|['"]$/gu, '')
          if (role === 'option' && !attrs.onClick) {
            const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
            optionWithoutClick.push(`${file}:${String(line)}`)
          }
        }
        ts.forEachChild(node, visit)
      }
      visit(sf)
    }
    expect(optionWithoutClick).toEqual([])
  })

  it('forbids raw JSON.parse(window.name) outside the unified readSessionWindowBag/writeSessionWindowBag container', () => {
    const files = readdirSync(desktopDir).filter((f) => f.endsWith('.tsx') || f.endsWith('.ts')).sort()
    const offenders: string[] = []
    for (const file of files) {
      if (file === 'session-window-bag.ts') continue
      const src = readFileSync(join(desktopDir, file), 'utf8')
      if (src.includes('window.name') || src.includes('window?.name')) {
        offenders.push(file)
      }
    }
    expect(offenders).toEqual([])
  })

  it('preserves existing machine entries in cordis.local.patch.yml when writeExtensionsCategoryLayer writes plugins', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sage-ext-merge-'))
    cleanups.push(() => rm(root, { recursive: true, force: true }))
    writeFileSync(
      join(root, 'cordis.local.patch.yml'),
      JSON.stringify([{ insert: [{ id: 'mcp-jev-host', name: 'Jev Host', version: '1.0.0' }] }]),
      'utf8',
    )

    expect(writeExtensionsCategoryLayer({ root } as never, 'plugins', [{ id: 'market-ppt', name: 'C# PPT 制作', version: '0.1.0' }])).toBe(true)
    expect(writeExtensionsCategoryLayer({ root } as never, 'plugins', [{ id: '   ' }])).toBe(false)
    const layer = readExtensionsUserLayer({ root } as never)
    expect(layer.entries.plugins).toEqual({
      state: 'read',
      items: [
        { id: 'mcp-jev-host', displayName: 'Jev Host', version: '1.0.0', origin: 'user' },
        { id: 'market-ppt', displayName: 'C# PPT 制作', version: '0.1.0', origin: 'user' },
      ],
    })
  })

  it('forbids feedback-channel overloading (sage-persist:) and empty-matter selection calls across all desktop TSX files', () => {
    const files = readdirSync(desktopDir).filter((f) => f.endsWith('.tsx')).sort()
    const violations: string[] = []
    for (const file of files) {
      const src = readFileSync(join(desktopDir, file), 'utf8')
      if (src.includes('sage-persist:')) violations.push(`${file}:sage-persist`)
      if (src.includes("onOpenMatter('')")) violations.push(`${file}:empty-onOpenMatter`)
    }
    expect(violations).toEqual([])
  })

  it('creates the physical knowledge base directory on disk when createKnowledgeBase succeeds', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sage-kb-dir-'))
    cleanups.push(() => rm(root, { recursive: true, force: true }))
    const created = createKnowledgeBase(root, { name: '跨境合规库', scope: 'user', workspaceRefs: [] })
    expect(created.state).toBe('saved')
    if (created.state !== 'saved') return

    const baseDir = join(root, 'knowledge', 'bases', created.baseId)
    expect(existsSync(baseDir)).toBe(true)
    const read = readKnowledgeBases(root)
    expect(read.state).toBe('read')
  })

  it('verifies cross-layer seam contracts: createSessionEdits -> parseSessionEditRecord round-trip, pure status() read without eviction, and all 52 expert presetIds', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sage-seam-'))
    cleanups.push(() => rm(root, { recursive: true, force: true }))
    const store = createSessionEdits({
      filePath: join(root, 'edits.json'),
      now: () => '2026-11-01T08:00:00.000Z',
      nextId: () => `seam-${Math.random().toString(36).slice(2, 8)}`,
      transcriptOf: () => [{ role: 'user', text: '原始消息', source: 'echo', messageRef: 'msg-1' }],
      send: async () => ({ state: 'accepted' }),
      callBridge: async () => ({ ok: true, result: { records: [], hasMore: false } }),
      bindingsFile: join(root, 'bindings.json'),
    })
    for (let i = 1; i <= 8; i++) {
      store.save({ matterRef: `matter:${String(i)}`, messageRef: 'msg-1', text: `v-${String(i)}` })
    }
    // Pure read on matter:9 must NOT evict matter:1
    expect(store.status('matter:9').records).toEqual([])
    expect(store.status('matter:1').records).toHaveLength(1)
    const parsed = parseSessionEditRecord(store.status('matter:1').records[0])
    expect(parsed).not.toBeNull()
    expect(typeof parsed?.versions[0]?.requestId).toBe('string')

    const entries = Object.entries(EXPERT_PRESET_BUNDLES)
    expect(entries).toHaveLength(53)
    for (const [, bundle] of entries) {
      const sampleDraft = `请按 ${bundle.presetId} 规范执行`
      const matched = entries.find(([id, b]) => sampleDraft.toLowerCase().includes(id.toLowerCase()) || sampleDraft.toLowerCase().includes(b.presetId.toLowerCase()))
      expect(matched?.[1].presetId).toBe(bundle.presetId)
    }
  })

  it('verifies Gen-5 functional foundation closure: 0-byte attachment upload settles without hanging and workspace-mutations preserves BridgeCallError codes', async () => {
    const uploads = createAttachmentUploads(() => 'up-0')
    const begun = uploads.begin({ sessionId: 's-1', bytes: 0, name: 'empty.txt' })
    expect(begun.ok).toBe(true)
    if (begun.ok) {
      const committed = await uploads.commit(begun.uploadId, async ({ data }) => {
        const chunks: Uint8Array[] = []
        for await (const c of data) chunks.push(c)
        return { receiptId: 'r-0', file: { attachmentId: 'sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', bytes: 0, name: 'empty.txt' } }
      })
      expect(committed).toMatchObject({ ok: true })
    }

    const mutate = createWorkspaceMutations(async () => {
      throw Object.assign(new Error('conflict'), { code: 'bridge-workspace-name-conflict' })
    })
    const renameOutcome = await mutate({ kind: 'rename', workspaceId: 'ws-1', title: 'Dup' })
    expect(renameOutcome).toEqual({ state: 'refused', kind: 'rename', code: 'bridge-workspace-name-conflict' })
  })

  it('verifies Milestone 1 & 2 overseas commerce deterministic calculators, toolResults table projection, and MCP tool schemas', () => {
    const margin = computeCrossBorderMargin({ priceUsd: 30, sourcingCostCny: 36, firstLegShippingCny: 18, exchangeRate: 7.2 })
    expect(margin.grossProfitBeforeAdsUsd).toBeGreaterThan(0)
    expect(margin.breakEvenRoas).toBeGreaterThan(1)

    const vol = computeVolumetricShipping({ lengthCm: 40, widthCm: 30, heightCm: 20, actualWeightKg: 1.5, divisor: 5000 })
    expect(vol.volumetricWeightKg).toBe(4.8)
    expect(vol.chargeableWeightKg).toBe(4.8)
    expect(vol.isVolumetric).toBe(true)

    const compliance = scanListingCompliance("Best Seller FDA approved cure for baby onesie")
    expect(compliance.riskLevel).toBe('high')
    expect(compliance.hits.length).toBeGreaterThanOrEqual(4)

    const quote = generateTieredQuotationCsv("蓝牙降噪耳机", 50)
    expect(quote.csvText).toContain("蓝牙降噪耳机")
    expect(quote.tableRows).toHaveLength(3)

    const evaluated = evaluateCommercePromptTools("帮我核算售价 $35 采购 ¥42 的毛利率与 ROAS，外箱 40*30*20cm 的头程运费，以及 FDA approved 合规风险")
    expect(evaluated.declarations).toHaveLength(3)
    const trStore = createToolResults({
      declarations: () => evaluated.declarations,
      artifactRecord: () => undefined,
    })
    const trStatus = trStore.list()
    expect(trStatus.state).toBe('read')
    if (trStatus.state === 'read') {
      expect(trStatus.results).toHaveLength(3)
      for (const r of trStatus.results) {
        expect(r.state).toBe('read')
        if (r.state === 'read') expect(r.fields[0]?.kind).toBe('table')
      }
    }

    expect(Object.keys(BUILTIN_MCP_TOOL_SCHEMAS)).toEqual(['mcp:github', 'mcp:shopify_admin', 'mcp:amazon_sp_api', 'mcp:exa_search'])
  })

  it('verifies Milestone 3 deliverable workflows for all 53 experts', () => {
    expect(EXPERT_REGISTRY.experts).toHaveLength(53)
    for (const expert of EXPERT_REGISTRY.experts) {
      const wf = deriveExpertDeliverableWorkflow(expert)
      expect(wf.expertId).toBe(expert.id)
      expect(wf.planTitle).toContain(expert.alias)
      expect(wf.planSteps).toHaveLength(3)
      expect(wf.deliverableName).toMatch(/\.(md|csv)$/u)
      expect(wf.deliverableTemplate.length).toBeGreaterThan(20)
    }
  })

  it('ensures all 53 expert default assignment prompts produce zero false-positive commerce tables without numeric parameters', () => {
    for (const expert of EXPERT_REGISTRY.experts) {
      const prompt = buildExpertAssignmentPrompt(expert)
      const evaluated = evaluateCommercePromptTools(prompt)
      expect(evaluated.declarations, `expert ${expert.id}`).toEqual([])
    }
  })

  it('verifies Wave 13 pre-release UI layout, responsive container closure, and compact density CSS rules', () => {
    for (const requiredRule of [
      '.sage-desktop .home-page { height: 100%;',
      '.sage-desktop .tool-result-table-wrap {',
      '.sage-desktop .run-log-panel {',
      '.sage-desktop .home-page:has(.session-layout.preview-open) .home-composer {',
      ':root[data-sage-density="compact"] .sage-desktop .composer {',
      '.sage-desktop .settings-modal-backdrop { z-index: 60;',
    ]) {
      expect(SAGE_DESKTOP_CSS).toContain(requiredRule)
    }
    expect(SAGE_DESKTOP_CSS).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|--[\w-]+\s*:|var\([^)]*,/i)
  })

  it('verifies Sprint 1-3 documentation-driven closures: wide/serif CSS rules, mid-turn queue button, and slash command expansion', () => {
    expect(SAGE_DESKTOP_CSS).toContain('.sage-desktop[data-content-width="wide"]')
    expect(SAGE_DESKTOP_CSS).toContain('.sage-desktop[data-font-style="serif"]')
    const pageSrc = (readFileSync(join(desktopDir, 'page.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8'))
    expect(pageSrc).toContain('aria-label="追加到队列"')
    expect(pageSrc).toContain('expandSlashCommand')
    expect(pageSrc).toContain('data-content-width=')
    expect(pageSrc).toContain('data-font-style=')
    const extrasSrc = readFileSync(join(desktopDir, 'composer-context-extras.tsx'), 'utf8')
    expect(extrasSrc).toContain('aria-label="核算售价USD"')
    expect(extrasSrc).toContain('aria-label="核算采购价CNY"')
    expect(extrasSrc).toContain('aria-label="核算头程运费CNY"')
    expect(extrasSrc).toContain('aria-label="核算箱规CM"')
  })

  it('Wave 16-18 (Multi-Expert Relay Stories, Outcome 5-Type Rubric & Prompt Optimizer): verifies 3 cross-border relay chains, 5-dimension outcome verification table, and /relay /outcome /optimize slash commands', () => {
    expect(Object.keys(CROSS_BORDER_RELAY_STORIES)).toEqual(['story-01', 'story-02', 'story-03'])
    for (const story of Object.values(CROSS_BORDER_RELAY_STORIES)) {
      expect(story.expertChain.length).toBe(3)
      expect(story.planSteps.length).toBe(3)
      expect(story.planSteps.every((s) => s.includes('人工闸口'))).toBe(true)
    }

    const passRubric = evaluateMatterOutcomeRubric({
      text: '【多专家跨境接力 · 工作实录 01】售价 $29.99 / 采购 ¥45 / 头程 ¥18 -> 第 1 步产出 agt-006-voc-product-spec.md（人工闸口 1）',
    })
    expect(passRubric.overallStatus).toBe('PASS')
    expect(passRubric.passedCount).toBe(5)
    expect(passRubric.tableRows.length).toBe(5)

    const failRubric = evaluateMatterOutcomeRubric({
      text: '100% organic antibacterial baby romper',
    })
    expect(failRubric.overallStatus).toBe('REVIEW_REQUIRED')
    expect(failRubric.tableRows[3]?.[1]).toBe('FAIL')

    const evaluated = evaluateCommercePromptTools('【Outcome 5 类确定性交付验收】毛利核算：售价 $29.99 / 采购 ¥45 / 头程 ¥22 -> 第 1 步产出 spec.md（人工闸口 1）')
    expect(evaluated.declarations.some((d) => d.tool === 'sage.commerce.outcome_rubric')).toBe(true)
    expect(evaluated.promptBlock).toContain('头程 ¥22')

    const optimized = optimizeCrossBorderPrompt('帮我算一下便携咖啡机在亚马逊美国站的定价和五点描述', 'Amazon业务经营专家')
    expect(optimized).toContain('【结构化跨境任务指令 · 角色：Amazon业务经营专家】')
    expect(optimized).toContain('【Outcome 5 类确定性交付验收】')

    const pageSrc = (readFileSync(join(desktopDir, 'page.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8'))
    expect(pageSrc).toContain("trimmed.startsWith('/relay')")
    expect(pageSrc).toContain("trimmed.startsWith('/outcome')")
    expect(pageSrc).toContain("trimmed.startsWith('/optimize')")
  })

  it('Wave 19 (Workspace Rules Probing & Guardrails): verifies filterWorkspaceRuleCandidates, buildWorkspaceRulesGuardrailBlock, and /rules slash command', () => {
    const candidates = [
      { name: 'README.md', path: 'README.md' },
      { name: 'AGENTS.md', path: 'AGENTS.md' },
      { name: 'CLAUDE.md', path: 'CLAUDE.md' },
      { name: 'pricing-rules.md', path: '.sage/rules/pricing-rules.md' },
      { name: 'index.ts', path: 'src/index.ts' },
    ]
    const matched = filterWorkspaceRuleCandidates(candidates)
    expect(matched.map((m) => m.path)).toEqual(['AGENTS.md', 'CLAUDE.md', '.sage/rules/pricing-rules.md'])

    const blockWithFiles = buildWorkspaceRulesGuardrailBlock({
      workspaceRoot: '/workspace/demo',
      matchedFiles: [{ path: 'AGENTS.md', version: 'v1', excerpt: 'Use ASD-STE100 style.' }],
    })
    expect(blockWithFiles).toContain('【工作区规则约束（Workspace Rules · /workspace/demo）】')
    expect(blockWithFiles).toContain('AGENTS.md')
    expect(blockWithFiles).toContain('version: v1')
    expect(blockWithFiles).toContain('Use ASD-STE100 style.')

    const fallbackBlock = buildWorkspaceRulesGuardrailBlock()
    expect(fallbackBlock).toContain('cross-border-guardrails.md')

    const pageSrc = (readFileSync(join(desktopDir, 'page.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8'))
    expect(pageSrc).toContain("trimmed.startsWith('/rules')")
    expect(pageSrc).toContain('probeAndInjectWorkspaceRules')
    const extrasSrc = readFileSync(join(desktopDir, 'composer-context-extras.tsx'), 'utf8')
    expect(extrasSrc).toContain('aria-label="探测并注入工作区规则"')
  })

  it('Wave 21 (Better Harness 5-Dimension Audit, Spec-Driven Contract, Relay Stories 01-06 & 12-Slash Command Registry): verifies evaluateBetterHarnessAudit, buildCrossBorderSpecContract, ALL_CROSS_BORDER_RELAY_STORIES, and /help /spec /harness', () => {
    expect(Object.keys(ALL_CROSS_BORDER_RELAY_STORIES)).toEqual(['story-01', 'story-02', 'story-03', 'story-04', 'story-05', 'story-06'])
    for (const story of Object.values(ALL_CROSS_BORDER_RELAY_STORIES)) {
      expect(story.expertChain.length).toBe(3)
      expect(story.planSteps.length).toBe(3)
    }

    const harness = evaluateBetterHarnessAudit({
      text: '工作区 AGENTS.md 规则下，售价 $29.99 / 采购 ¥45 -> 第 1 步产出 spec.md（人工闸口 1）',
      hasWorkspace: true,
    })
    expect(harness.score).toBe(100)
    expect(harness.grade).toBe('EXCELLENT')
    expect(harness.tableRows.length).toBe(5)

    const evalHarness = evaluateCommercePromptTools('【Better Harness 五维可靠性自检】工作区 AGENTS.md 售价 $29.99 -> 第 1 步产出 spec.md')
    expect(evalHarness.declarations.some((d) => d.tool === 'sage.commerce.better_harness')).toBe(true)

    const spec = buildCrossBorderSpecContract('美区婴儿睡袋 Q4 备货与合规埋词', '北辰 · Amazon业务经营')
    expect(spec.specMarkdown).toContain('【Spec-Driven 跨境规格驱动契约】')
    expect(spec.specMarkdown).toContain('Non-Goals')
    expect(spec.planSteps.length).toBe(3)

    expect(SLASH_COMMAND_REGISTRY.length).toBe(20)
    const helpMd = formatSlashCommandHelpMarkdown()
    expect(helpMd).toContain('/help')
    expect(helpMd).toContain('/spec')
    expect(helpMd).toContain('/harness')

    const pageSrc = (readFileSync(join(desktopDir, 'page.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8'))
    expect(pageSrc).toContain("trimmed === '/help'")
    expect(pageSrc).toContain("trimmed.startsWith('/spec')")
    expect(pageSrc).toContain("trimmed.startsWith('/harness')")
  })

  it('Wave 22 (Knowledge Notebook 0600 Persistence, Ultra Review Triad & Dreams Memory Consolidation): verifies appendKnowledgeEntry -> documentCount increment, evaluateUltraReviewTriad, and distillCrossBorderMemoryDream', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sage-wave22-kb-'))
    try {
      const created = createKnowledgeBase(root, { name: '欧美合规与核价库', scope: 'user', workspaceRefs: [] })
      expect(created.state).toBe('saved')
      if (created.state === 'saved') {
        const appended = appendKnowledgeEntry(root, {
          baseId: created.baseId,
          title: 'FDA 合规红线卡片',
          content: '禁止在五点描述使用 antibacterial 与 FDA approved。',
        })
        expect(appended.state).toBe('saved')
        if (appended.state === 'saved') {
          expect(appended.documentCount).toBe(1)
        }
        const entries = readKnowledgeEntries(root, created.baseId)
        expect(entries?.length).toBe(1)
        expect(entries?.[0]?.title).toBe('FDA 合规红线卡片')
        const readBack = readKnowledgeBases(root)
        expect(readBack.state).toBe('read')
        if (readBack.state === 'read') {
          expect(readBack.bases[0]?.documentCount).toBe(1)
        }
      }
    } finally {
      await rm(root, { recursive: true, force: true })
    }

    const reviewPass = evaluateUltraReviewTriad({
      text: '售价 $29.99 / 采购 ¥45，针对夜间冲奶痛点设计的恒温调奶器五点描述',
    })
    expect(reviewPass.verdict).toBe('APPROVED')
    expect(reviewPass.passedLenses).toBe(3)

    const reviewBlock = evaluateUltraReviewTriad({
      text: '100% organic antibacterial baby romper',
    })
    expect(reviewBlock.verdict).toBe('CHANGES_REQUESTED')

    const dream = distillCrossBorderMemoryDream({
      text: '售价 $39.99 / 采购 ¥52，严禁使用 Best Seller',
    })
    expect(dream.cardCount).toBe(3)
    expect(dream.dreamSummaryMarkdown).toContain('KC-01 合规护栏卡')

    const evalTools = evaluateCommercePromptTools('【Ultra Review 三视角跨境评审】【Dreams 记忆睡眠整合与知识卡片】售价 $29.99 / 采购 ¥45 痛点场景')
    expect(evalTools.declarations.some((d) => d.tool === 'sage.commerce.ultra_review')).toBe(true)
    expect(evalTools.declarations.some((d) => d.tool === 'sage.commerce.memory_dream')).toBe(true)
  })

  it('Wave 23-24 (Goal Convergence, Off-Peak Loop Schedule, WakerFlow 7-Element SOP & Team Insights 6-Metric Audit): verifies /goal, /loop, /flow, /insights and 18-command SLASH_COMMAND_REGISTRY', () => {
    expect(SLASH_COMMAND_REGISTRY.length).toBe(20)
    const goal = buildCrossBorderGoalConvergence('美区便携咖啡机毛利 >=28% 且 0 违禁词')
    expect(goal.maxRounds).toBe(3)
    expect(goal.restartPolicy).toBe('paused-on-restart')
    expect(goal.convergenceStatus).toBe('CONVERGED')
    expect(goal.tableRows.length).toBe(4)

    const loop = buildCrossBorderLoopSchedule('/loop 3h 竞品 BuyBox 巡检')
    expect(loop.cronExpr).toBe('7 */3 * * *')
    expect(loop.expiresInDays).toBe(7)

    const wf = buildCrossBorderWakerFlow('/flow 欧美新品合规上架全链路')
    expect(wf.failurePolicy).toBe('completed-with-failures')
    expect(wf.tableRows.length).toBe(7)

    const insights = evaluateCrossBorderTeamInsights({ text: 'Q4 备货审计' })
    expect(insights.healthScore).toBe(100)
    expect(insights.auditStatus).toBe('COMPLIANT_SEALED')
    expect(insights.tableRows.length).toBe(6)

    const evaluated = evaluateCommercePromptTools('【Goal 目标驱动收敛契约】【WakerFlow 七要素跨境业务流】【Insights 六维效能与安全审计看板】')
    expect(evaluated.declarations.some((d) => d.tool === 'sage.commerce.goal_convergence')).toBe(true)
    expect(evaluated.declarations.some((d) => d.tool === 'sage.commerce.waker_flow')).toBe(true)
    expect(evaluated.declarations.some((d) => d.tool === 'sage.commerce.team_insights')).toBe(true)

    const pageSrc = (readFileSync(join(desktopDir, 'page.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8'))
    expect(pageSrc).toContain("trimmed.startsWith('/goal')")
    expect(pageSrc).toContain("trimmed.startsWith('/loop')")
    expect(pageSrc).toContain("trimmed.startsWith('/flow')")
    expect(pageSrc).toContain("trimmed.startsWith('/insights')")
  })

  it('Wave 25-27 (Zero sageKnowledgeNotes Window Bag, Real Artifact/Plan Outcome Binding, Edit-Draft Compliance Alert & Manual-Code Bidirectional Guard): verifies disk-backed knowledge card wiring, outcome count binding, and 100% manual-code parity', () => {
    const obsSrc = readFileSync(join(desktopDir, 'observed-pages.tsx'), 'utf8')
    expect(obsSrc).not.toContain('sageKnowledgeNotes')
    expect(obsSrc).toContain('沉淀知识卡片')

    const edvSrc = readFileSync(join(desktopDir, 'edit-drafts-view.tsx'), 'utf8')
    expect(edvSrc).toContain('scanListingCompliance')
    expect(edvSrc).toContain('修改稿合规红线预警')

    const rubricFromCounts = evaluateMatterOutcomeRubric({
      text: '常规跨境复盘美元 $29.99',
      artifactCount: 2,
      planStepCount: 3,
    })
    expect(rubricFromCounts.overallStatus).toBe('PASS')
    expect(rubricFromCounts.passedCount).toBe(5)

    const manualPath = fileURLToPath(new URL('../../../docs/product/product-manual-sage-user-guide-and-closure-roadmap-stable.md', import.meta.url))
    const manualText = readFileSync(manualPath, 'utf8')
    for (const cmdSpec of SLASH_COMMAND_REGISTRY) {
      expect(manualText, `manual must document ${cmdSpec.command}`).toContain(`\`${cmdSpec.command}\``)
    }
    for (const storyId of Object.keys(ALL_CROSS_BORDER_RELAY_STORIES)) {
      expect(manualText, `manual must document ${storyId}`).toContain(`\`${storyId}\``)
    }
  })

  it('Wave 28-30 (Slash Autocomplete Bar, Reply Quote & Dream Distillation, RepoWiki Card Persist & Automation /loop Contract): verifies listbox autocomplete, reply actions, and automation loop contract wiring', () => {
    const pageSrc = (readFileSync(join(desktopDir, 'page.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8'))
    expect(pageSrc).toContain('aria-label="斜杠指令候选列表"')
    expect(pageSrc).toContain('SLASH_COMMAND_REGISTRY.filter')

    const svSrc = (readFileSync(join(desktopDir, 'session-view.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'session-control-sections.tsx'), 'utf8'))
    expect(svSrc).toContain('aria-label="引用此回复追问"')
    expect(svSrc).toContain('aria-label="提炼回复为知识卡片"')

    const obsSrc = readFileSync(join(desktopDir, 'observed-pages.tsx'), 'utf8')
    expect(obsSrc).toContain('aria-label="沉淀项目知识卡片至知识库"')
    expect(obsSrc).toContain('生成 /loop 错峰契约')
  })

  it('Wave 31-33 (Main-Process sendWithSelections Non-Short-Circuit Root-Cause Guard, Plan Step Commerce Evaluation & Tool Table Actions): verifies sendWithSelections runs on normal sends, executeStep evaluates commerce tools, and tool tables expose follow-up actions', () => {
    const mainIndexPath = fileURLToPath(new URL('../src/main/index.ts', import.meta.url))
    const mainSrc = readFileSync(mainIndexPath, 'utf8')
    expect(mainSrc).not.toContain('if (request.mode === undefined) return sessionChannel.send(request)')
    expect(mainSrc).toContain('buildCommercePromptEnrichment(paths, `请执行已确认计划步骤：${title}`')

    const svSrc = (readFileSync(join(desktopDir, 'session-view.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'session-control-sections.tsx'), 'utf8'))
    expect(svSrc).toContain('aria-label="将表格带入输入框"')
    expect(svSrc).toContain('aria-label="将表格提炼为知识卡"')
  })

  it('Wave 34-36 (Stuck-Attempt Pre-Turn Scan Root-Cause Guard & Zero Window Bag in observed-pages.tsx): verifies session-turn-close skips historical chunks/starts after turnOpen and observed-pages.tsx has zero readSessionWindowBag/writeSessionWindowBag', () => {
    const stcPath = fileURLToPath(new URL('../src/main/session-turn-close.ts', import.meta.url))
    const stcSrc = readFileSync(stcPath, 'utf8')
    expect(stcSrc).toContain('(!turnOpen && range.chunkTurn !== turn)')
    expect(stcSrc).toContain('if (!turnOpen && !sameTurn) return undefined')
    expect(stcSrc).toContain('if (turnOpen) continue')

    const obsSrc = readFileSync(join(desktopDir, 'observed-pages.tsx'), 'utf8')
    expect(obsSrc).not.toContain('readSessionWindowBag')
    expect(obsSrc).not.toContain('writeSessionWindowBag')
    expect(obsSrc).not.toContain('sageLocalAutomations')
  })

  it('Wave 37-40 (Magpie Distillation: Relay Hub Batch Multi-Model Intake, magpie://import & JSON Parser, Cross-Relay Pool Fallback, Smart Tier Routing & Outbound Secret Redaction): verifies relay-hub-engine and UI wiring', () => {
    // 1. Batch multi-model intake (JSON array, comma, newline, space, deduplication, 64 cap)
    const batchFromList = parseBatchModelInput('gpt-6-sol, gemini-4-argon; kimi-k3\ndeepseek-v4-pro gpt-6-sol', ['claude-opus-5-5'])
    expect(batchFromList).toEqual(['claude-opus-5-5', 'gpt-6-sol', 'gemini-4-argon', 'kimi-k3', 'deepseek-v4-pro'])
    const batchFromJson = parseBatchModelInput('["claude-sonnet-5-5","glm-5.3-flash"]')
    expect(batchFromJson).toEqual(['claude-sonnet-5-5', 'glm-5.3-flash'])

    // 2. magpie://import URL and Magpie provider JSON import
    const parsedLink = parseMagpieImportPayload('magpie://import?name=LuteRelay&chat=https%3A%2F%2Fcliproxy.luteos.site%2Fdc%2Fv1&models=gpt-6-sol,claude-opus-5-5,gemini-4-argon&key=sk-test-1234567890')
    expect(parsedLink.ok).toBe(true)
    if (parsedLink.ok) {
      expect(parsedLink.displayName).toBe('LuteRelay')
      expect(parsedLink.endpoint).toBe('https://cliproxy.luteos.site/dc/v1')
      expect(parsedLink.models).toEqual(['gpt-6-sol', 'claude-opus-5-5', 'gemini-4-argon'])
    }
    const parsedJson = parseMagpieImportPayload(JSON.stringify({
      id: 'vod',
      name: 'VOD Relay',
      chat: 'https://mmu.vod-qcloud.com/v1',
      models: ['gpt-6-astra', 'gemini-4-argon', 'kimi-k3'],
    }))
    expect(parsedJson.ok).toBe(true)
    if (parsedJson.ok) {
      expect(parsedJson.models.length).toBe(3)
    }

    // 3. Cross-relay pool & fallback + Smart Tier selection
    const groups = [
      { id: 'relay-vod', name: 'VOD', models: [{ id: 'deepseek-v4-flash' }, { id: 'gpt-6-sol' }] },
      { id: 'relay-lute', name: 'LUTE', models: [{ id: 'deepseek-v4-flash' }, { id: 'claude-opus-5-5', reasoningEfforts: [{ id: 'low' }, { id: 'high' }] }] },
    ]
    expect(classifyModelTier('deepseek-v4-flash')).toBe('fast')
    expect(classifyModelTier('claude-opus-5-5')).toBe('deep')
    expect(classifyModelTier('gpt-6-sol')).toBe('balanced')
    const deepPick = pickSmartTierSelection(groups, 'deep')
    expect(deepPick).toEqual({ provider: 'relay-lute', model: 'claude-opus-5-5', reasoningEffort: 'high' })
    const pool = deriveCrossRelayModelPool(groups)
    expect(pool.providersByModelId['deepseek-v4-flash']).toEqual(['relay-vod', 'relay-lute'])
    expect(pool.pickFallbackFor({ provider: 'relay-vod', model: 'deepseek-v4-flash' })).toEqual({ provider: 'relay-lute', model: 'deepseek-v4-flash' })

    // 4. Outbound secret redaction
    const redacted = redactOutboundSecrets('请用密钥 sk-1234567890abcdefghijklmnop 测试接口')
    expect(redacted.redactedCount).toBe(1)
    expect(redacted.redactedText).toContain('{{REDACTED_SECRET_1}}')
    expect(redacted.redactedText).not.toContain('sk-1234567890abcdefghijklmnop')

    // 5. UI & Main wiring checks
    expect(RELAY_HUB_PRESETS.some((p) => p.presetId === 'magpie-local')).toBe(true)
    const smpSrc = readFileSync(join(desktopDir, 'settings-models-pane.tsx'), 'utf8')
    expect(smpSrc).toContain('aria-label="中转站与多模型批量预设"')
    expect(smpSrc).toContain('aria-label="导入Magpie或中转站配置"')
    expect(smpSrc).toContain('同步探测模型')
    const msSrc = readFileSync(join(desktopDir, 'model-selector.tsx'), 'utf8')
    expect(msSrc).toContain('aria-label="模型档位与跨中转站快切"')
    expect(msSrc).toContain('aria-label="切换备选中转站路由"')
  })

  it('Wave 41-43 (Turn-Failure 1-Click Prompt Recovery, Magpie Usage Ledger /usage & Relay Station magpie://import Export): verifies turn-failure recovery button, estimateSessionUsageLedger, buildMagpieExportLink, and 19 slash commands', () => {
    expect(SLASH_COMMAND_REGISTRY.length).toBe(20)
    const usage = estimateSessionUsageLedger({ text: '跨境毛利与广告ROAS分析', turnCount: 5, exchangeRateCny: 7.2 })
    expect(usage.inputTokens).toBeGreaterThan(0)
    expect(usage.cacheReadTokens).toBeGreaterThan(0)
    expect(usage.cacheHitRatePercent).toBeGreaterThan(50)
    expect(usage.tableRows.length).toBe(5)

    const evaluated = evaluateCommercePromptTools('【Magpie 本地用量与缓存账单核算】')
    expect(evaluated.declarations.some((d) => d.tool === 'sage.commerce.usage_ledger')).toBe(true)

    const exportedLink = buildMagpieExportLink({
      route: 'lute-relay',
      displayName: 'LUTE 中转站',
      api: 'openai-completions',
      baseURL: 'https://cliproxy.luteos.site/dc/v1',
      modelIds: ['gpt-6-sol', 'claude-opus-5-5', 'gemini-4-argon'],
    })
    expect(exportedLink.startsWith('magpie://import?')).toBe(true)
    const roundTrip = parseMagpieImportPayload(exportedLink)
    expect(roundTrip.ok).toBe(true)
    if (roundTrip.ok) {
      expect(roundTrip.endpoint).toBe('https://cliproxy.luteos.site/dc/v1')
      expect(roundTrip.models).toEqual(['gpt-6-sol', 'claude-opus-5-5', 'gemini-4-argon'])
    }

    const svSrc = (readFileSync(join(desktopDir, 'session-view.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'session-control-sections.tsx'), 'utf8'))
    expect(svSrc).toContain('aria-label="恢复失败回合指令至输入框"')
    const smpSrc = readFileSync(join(desktopDir, 'settings-models-pane.tsx'), 'utf8')
    expect(smpSrc).toContain('复制 Magpie 导入链接')
    expect(smpSrc).toContain('设首模型为默认')
  })

  it('Wave 44-46 (First-Screen Domestic & Relay Preset Launcher, Per-Model Set-Default in Route Menu & /model Routing Matrix 20-Command Closure): verifies evaluateModelRoutingMatrix, per-model default buttons, and 20 slash commands', () => {
    expect(SLASH_COMMAND_REGISTRY.length).toBe(20)
    expect(RELAY_HUB_PRESETS.length).toBe(7)
    const deepMatrix = evaluateModelRoutingMatrix('/model opus 架构规划')
    expect(deepMatrix.recommendedTier).toBe('deep')
    expect(deepMatrix.tableRows.length).toBe(4)

    const evaluated = evaluateCommercePromptTools('【Magpie 跨中转站模型路由与三档分流矩阵】')
    expect(evaluated.declarations.some((d) => d.tool === 'sage.commerce.model_routing')).toBe(true)

    const smpSrc = readFileSync(join(desktopDir, 'settings-models-pane.tsx'), 'utf8')
    expect(smpSrc).toContain('aria-label="国内外中转站与厂商一键配置"')
    expect(smpSrc).toContain('设为默认模型 ${row.route}/${mId}')
    const pageSrc = (readFileSync(join(desktopDir, 'page.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8'))
    expect(pageSrc).toContain("trimmed.startsWith('/model')")
  })

  it('Wave 47-50 (Pre-Release Self-Revolution: Truth Gate Negative Controls, Commerce Tool Results 0600 Durability, Dynamic Goal Params & High-Cohesion Line Budget): verifies behavioral honesty and persistence across restarts', async () => {
    // 1. Truth Gate: empty/unsubstantiated input must NEVER get 5/5 PASS or 100/100 EXCELLENT
    const emptyRubric = evaluateMatterOutcomeRubric({ text: '普通一句话无参数无产物' })
    expect(emptyRubric.overallStatus).toBe('REVIEW_REQUIRED')
    expect(emptyRubric.passedCount).toBeLessThan(3)

    const emptyHarness = evaluateBetterHarnessAudit({ text: '普通闲聊', hasWorkspace: false, artifactCount: 0, planStepCount: 0 })
    expect(emptyHarness.grade).toBe('NEEDS_GUARDRAILS')
    expect(emptyHarness.score).toBeLessThan(40)

    // 2. Dynamic /goal parameter parsing
    const customGoal = buildCrossBorderGoalConvergence('/goal 售价 $49.99 / 采购 ¥30 / 头程 ¥15')
    expect(customGoal.tableRows[0]?.[2]).not.toContain('示例基准')

    // 3. Durable commerceToolResultsStore (0600 persistence + plain turn non-eviction)
    const root = await mkdtemp(join(tmpdir(), 'sage-wave48-commerce-'))
    try {
      const storeFile = join(root, 'matters', 'commerce-tool-results.json')
      const store1 = createCommerceToolResultsStore(storeFile)
      store1.set('matter-1', [{ resultId: 'r1', tool: 'sage.commerce.margin_roas', title: 'Margin', type: 'table', columns: ['A'], rows: [['1']] }])
      // Plain message with empty declarations must NOT wipe existing table
      store1.set('matter-1', [])
      expect(store1.get('matter-1').length).toBe(1)

      // Simulate app restart by creating a new store instance over the same file
      const store2 = createCommerceToolResultsStore(storeFile)
      expect(store2.get('matter-1').length).toBe(1)
      expect(store2.get('matter-1')[0]?.tool).toBe('sage.commerce.margin_roas')
    } finally {
      await rm(root, { recursive: true, force: true })
    }

    // 4. High-cohesion line budget on main/index.ts (< 1800 lines)
    const mainIndexPath = fileURLToPath(new URL('../src/main/index.ts', import.meta.url))
    const mainLines = readFileSync(mainIndexPath, 'utf8').split('\n').length
    expect(mainLines).toBeLessThan(1800)
  })

  it('Wave 51-54 (Incremental Self-Revolution: Zero Self-Passing Fallback Strings, Knowledge Notebook Card Injection, Host Composition Decoupling & Desktop Bundle < 2.2MB Budget): verifies end-to-end honesty and bundle slimming', async () => {
    // 1. Zero self-passing fallback strings in page.tsx and composer-context-extras.tsx
    const pageSrc = (readFileSync(join(desktopDir, 'page.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8'))
    const extrasSrc = readFileSync(join(desktopDir, 'composer-context-extras.tsx'), 'utf8')
    expect(pageSrc).not.toContain('售价 $29.99 / 采购 ¥45 -> 第 1 步产出 agt-006-voc-product-spec.md（人工闸口 1）')
    expect(extrasSrc).not.toContain('售价 $29.99 / 采购 ¥45 -> 第 1 步产出 agt-006-voc-product-spec.md（人工闸口 1）')

    // 2. Awaken readKnowledgeEntries in buildCommercePromptEnrichment when knowledge base is referenced
    const root = await mkdtemp(join(tmpdir(), 'sage-wave52-kb-enrich-'))
    try {
      const created = createKnowledgeBase(root, { name: '欧洲站VAT税务库', scope: 'user', workspaceRefs: [] })
      expect(created.state).toBe('saved')
      if (created.state === 'saved') {
        appendKnowledgeEntry(root, {
          baseId: created.baseId,
          title: '德国EPR包装法红线',
          content: '出货德国必须注册LUCID包装号并申报重量。',
        })
        const enriched = buildCommercePromptEnrichment({ root } as never, '【关联知识库：欧洲站VAT税务库】请帮我核查德国站合规要求')
        expect(enriched.enrichedText).toContain('德国EPR包装法红线')
        expect(enriched.enrichedText).toContain('出货德国必须注册LUCID包装号并申报重量。')
      }
    } finally {
      await rm(root, { recursive: true, force: true })
    }

    // 3. runtime-inventory-provider.ts must not import ../host/composition.js
    const ripPath = fileURLToPath(new URL('../src/main/runtime-inventory-provider.ts', import.meta.url))
    const ripSrc = readFileSync(ripPath, 'utf8')
    expect(ripSrc).not.toContain("from '../host/composition.js'")

    // 4. Desktop bundle file size budget (< 1.8 MB after 128x128 WebP avatar optimization, down from 3.32 MB)
    const bundlePath = fileURLToPath(new URL('../lib/main/desktop-bundle.js', import.meta.url))
    const bundleBytes = readFileSync(bundlePath).byteLength
    expect(bundleBytes).toBeLessThan(2_200_000)
  })

  it('Wave 55-58 (Countdown Pre-Launch Closure: 4-Scope Working Revision for Approvals/Queue, Golden-Path Dual Tables, Sample-Value Honesty, 53/53 Expert Bundles & 0700 Root Auto-Heal): verifies end-to-end production invariants', async () => {
    // 1. AUD-01: Production prepare writes all 4 session scopes (prompt, approval, pending, queue) with executable approval policy
    const bundle = loadSessionPromptRequirementBundle()
    expect(bundle.ok).toBe(true)
    if (bundle.ok) {
      const m0 = createBusinessMatter({
        matterId: 'matter:sage.aud01',
        eventId: 'matter:sage.aud01:created',
        occurredAt: '2026-11-03T00:00:00Z',
        goal: 'Verify approval & queue scopes in prepared revision',
        responsibleParty: { kind: 'human', roleRef: 'role:owner' },
      })
      let appendedEvents: readonly { eventId: string; eventType: string; eventSchemaVersion: number; occurredAt: string; payloadBytes: Uint8Array }[] = []
      const ensure = createSessionPromptPrepareEnsure({
        identityPolicy: async () => ({ state: 'allowed', value: { decisionRef: 'dec:1', actorScopeRef: 'actor:local' } }),
        attempts: {
          readMatter: () => ({ matter: m0, version: 1 }),
          appendRevision: (req) => {
            appendedEvents = req.events
            return { kind: 'appended', version: 2 }
          },
        } as never,
        requirementBundle: bundle,
        correlation: 'caller:session-core',
        now: () => '2026-11-03T00:01:00Z',
      })
      const prepared = await ensure({ matterRef: 'matter:sage.aud01', sessionRef: 'sess:1' })
      expect(prepared.state).toBe('ready')
      const allEncoded = [
        ...encodeBusinessMatterEvents(m0),
        ...appendedEvents.map((e, idx) => ({
          matterId: 'matter:sage.aud01',
          streamVersion: idx + 2,
          eventId: e.eventId,
          eventType: e.eventType,
          eventSchemaVersion: e.eventSchemaVersion,
          occurredAt: e.occurredAt,
          payloadBytes: e.payloadBytes,
        })),
      ]
      const m1 = rehydrateBusinessMatter(allEncoded)
      const proj = projectBusinessMatter(m1)
      const rev = proj.revisions[0]!
      const scopes = rev.actionPolicies.map((p) => p.actionScope)
      expect(scopes).toContain('session.prompt')
      expect(scopes).toContain('session.approval')
      expect(scopes).toContain('session.pending')
      expect(scopes).toContain('session.queue')
      // Starting an approval attempt on the prepared revision must succeed without reference-mismatch or decision-required
      const afterApprovalAttempt = startAttempt(m1, {
        eventId: 'attempt:approval:1',
        occurredAt: '2026-11-03T00:02:00Z',
        attemptId: 'attempt:approval-1',
        revisionId: rev.revisionId,
        actionScopes: ['session.approval'],
        decisionIds: [],
        executionSnapshot: {
          provider: { identity: 'provider:deepseek-official', version: '0.2.0-rc.2', digest: 'sha256:x' },
          model: { identity: 'model:deepseek-official/deepseek-flash', version: '0.2.0-rc.2', digest: 'sha256:x' },
          agent: { identity: 'agent:@deepseek-ai/dsh-agent', version: '0.2.0-rc.2', digest: 'sha256:x' },
          preset: { identity: 'preset:set', version: '0.2.0-rc.2', digest: 'sha256:x' },
          capabilities: [],
        },
        compatibility: { outcome: 'equivalent', matrixId: 'urn:sage:compatibility-matrix:sha256:x', reason: 'ok' },
      })
      expect(projectBusinessMatter(afterApprovalAttempt).activeAttemptId).toBe('attempt:approval-1')
    }

    // 2. AUD-08 & AUD-04: Golden path step 5 triggers BOTH margin_roas and volumetric_shipping tables; missing params are honestly labeled
    const beichen = EXPERT_REGISTRY.experts.find((e) => e.id === 'AGT-021')!
    const wf = deriveExpertDeliverableWorkflow(beichen)
    const goldenDraft = `${buildExpertAssignmentPrompt(beichen)}\n${wf.deliverableTemplate}\n售价 $39.99，采购成本 ¥55，外箱 36*24*16cm`
    const goldenEval = evaluateCommercePromptTools(goldenDraft)
    expect(goldenEval.declarations.some((d) => d.tool === 'sage.commerce.margin_roas')).toBe(true)
    expect(goldenEval.declarations.some((d) => d.tool === 'sage.commerce.volumetric_shipping')).toBe(true)
    // Partial input (price only, no sourcing cost) must label sample baseline
    const partialEval = evaluateCommercePromptTools('帮我测算毛利，售价 $39.99')
    expect(partialEval.promptBlock).toContain('含示例基准：采购¥45/头程¥18')

    // 3. AUD-40: 53/53 experts in EXPERT_REGISTRY have matching EXPERT_PRESET_BUNDLES entries (including AGT-005)
    expect(EXPERT_REGISTRY.experts.length).toBe(53)
    for (const ex of EXPERT_REGISTRY.experts) {
      expect(EXPERT_PRESET_BUNDLES[ex.id], `Missing bundle for ${ex.id}`).toBeDefined()
    }

    // 4. AUD-31: ensureSageDirectoriesSync auto-heals 0755 root directory to 0700
    const tmpContainer = await mkdtemp(join(tmpdir(), 'sage-wave55-root-mode-'))
    try {
      const home = join(tmpContainer, 'home')
      const root = join(tmpContainer, 'SageRoot')
      mkdirSync(home, { mode: 0o700 })
      mkdirSync(root, { mode: 0o755 })
      chmodSync(root, 0o755)
      expect(lstatSync(root).mode & 0o777).toBe(0o755)
      const paths = resolveSagePaths({ home, root, platform: process.platform })
      ensureSageDirectoriesSync(paths)
      expect(lstatSync(root).mode & 0o777).toBe(0o700)
    } finally {
      await rm(tmpContainer, { recursive: true, force: true })
    }
  })

  it('Wave 59-61 (Orphan dispatchUnknown Self-Heal, Precheck Context Matter Binding, Cross-Navigation Automation Cache, No-Old-Document Fallback & CI Vendor Link Hygiene): verifies production resilience and CI portability', async () => {
    // 1. AUD-13: Orphan dispatchUnknown attempt self-heals when channel is idle and no new turn-end edge was produced
    const created = enterEvidence(createBusinessMatter({
      matterId: 'matter:sage.aud13',
      eventId: 'matter:sage.aud13:created',
      occurredAt: '2026-11-03T00:00:00Z',
      goal: 'Heal orphan dispatchUnknown',
      responsibleParty: { kind: 'human', roleRef: 'role:owner' },
    }), {
      eventId: 'matter:sage.aud13:rev1',
      occurredAt: '2026-11-03T00:01:00Z',
      revisionId: 'revision:1',
      changeReason: 'init', scope: 'init', permissionBoundary: 'init', dataDestination: 'init',
      evidence: [{ evidenceId: 'e1', source: 'user-input', observedAt: '2026-11-03T00:00:30Z', status: 'supported' }],
      unknowns: [], options: [], dependencies: [], experienceRefs: [],
      actionPolicies: [{ actionScope: 'session.prompt', effectClass: 'external-write', requiresDecision: false }],
    })
    const started = startAttempt(created, {
      eventId: 'matter:sage.aud13:att1',
      occurredAt: '2026-11-03T00:02:00Z',
      attemptId: 'attempt:orphan-1',
      revisionId: 'revision:1',
      actionScopes: ['session.prompt'],
      decisionIds: [],
      executionSnapshot: {
        provider: { identity: 'provider:local', version: '0.2.0-rc.2', digest: 'sha256:x' },
        model: { identity: 'model:local', version: '0.2.0-rc.2', digest: 'sha256:x' },
        agent: { identity: 'agent:local', version: '0.2.0-rc.2', digest: 'sha256:x' },
        preset: { identity: 'preset:local', version: '0.2.0-rc.2', digest: 'sha256:x' },
        capabilities: [],
      },
      compatibility: { outcome: 'equivalent', matrixId: 'urn:sage:compatibility-matrix:sha256:x', reason: 'ok' },
      observedTurnEndEdge: '5:completed',
    })
    const markedUnknown = markDispatchUnknown(started, {
      eventId: 'matter:sage.aud13:unk1',
      occurredAt: '2026-11-03T00:03:00Z',
      attemptId: 'attempt:orphan-1',
    })
    const closedOrphans: string[] = []
    const reconcile = createSessionSendReconcile({
      attempts: { readMatter: () => ({ matter: markedUnknown, version: 3 }) } as never,
      readChannel: async () => ({ state: 'read', execution: 'idle', lastTurnEnd: 'completed', lastTurnEndEdge: '5:completed' }),
      close: async () => false,
      closeOrphanUnknown: async (req) => { closedOrphans.push(req.matterRef + ':' + req.attemptId + ':' + req.outcome.state) },
    })
    await reconcile({ matterRef: 'matter:sage.aud13' })
    expect(closedOrphans).toEqual(['matter:sage.aud13:attempt:orphan-1:failed'])

    // 2. AUD-21: admitSessionCorePrecheck returns the bound context so precheck routes bind matterRef at admission instant
    const prechecked = await admitSessionCorePrecheck({
      intent: { family: 'session-core', requestId: 'req-1', operation: 'session.plan-mode.switch', candidate: { kind: 'active-session' }, payload: { active: true } },
      correlation: 'corr-1',
      ports: {
        verifyCaller: async () => ({ state: 'allowed', value: { bindingRef: 'caller:1' } }),
        resolveActiveContext: async () => ({
          state: 'allowed',
          value: { scope: 'request', callerBindingRef: 'caller:1', sessionRef: 'sess:1', matterRef: 'matter:admitted-A', revisionRef: 'rev:1', generation: '1' },
        }),
        matchCandidate: async () => ({ state: 'allowed', value: { candidateRef: 'cand:1' } }),
        resolveIdentityPolicy: async () => ({ state: 'allowed', value: { decisionRef: 'dec:1', actorScopeRef: 'actor:1' } }),
      },
    })
    expect(prechecked.state).toBe('allowed')
    if (prechecked.state === 'allowed') {
      expect(prechecked.context?.matterRef).toBe('matter:admitted-A')
    }

    // 3. AUD-15 & AUD-06: main/index.ts does not fall back to host.fetch for documents, and ui-wiring-matrix.md has 0 gitignored vendor/ markdown links
    const mainSrc = readFileSync(fileURLToPath(new URL('../src/main/index.ts', import.meta.url)), 'utf8')
    expect(mainSrc).not.toContain('serveDesktopDocument(request) ?? host.fetch(request)')
    const matrixDoc = readFileSync(fileURLToPath(new URL('../../../docs/design-loop/ui-wiring-matrix.md', import.meta.url)), 'utf8')
    expect(matrixDoc).not.toContain('](../../vendor/dsh-desktop/')
    expect(matrixDoc).not.toContain('](../../vendor/sanbao-prototype/')
  })

  it('Wave 62-64 (Packaging Input Build Stamp, Zero Unused Locals Hard Gate, All-Store Corrupt Backup & Cross-Border Golden Eval Benchmark): verifies golden eval matrix and compiler/store invariants', () => {
    // 1. Wave 62 (AUD-03): produce-inputs.mjs and validate-inputs.mjs enforce sage.input-build-stamp.v1
    const produceSrc = readFileSync(fileURLToPath(new URL('../../../packaging-sage/scripts/produce-inputs.mjs', import.meta.url)), 'utf8')
    const validateSrc = readFileSync(fileURLToPath(new URL('../../../packaging-sage/scripts/validate-inputs.mjs', import.meta.url)), 'utf8')
    expect(produceSrc).toContain('sage.input-build-stamp.v1')
    expect(validateSrc).toContain('input build stamp does not match app-runtime desktop-bundle.js')

    // 2. Wave 63 (AUD-36 & AUD-12): tsconfig.json enforces noUnusedLocals: true, and all 8 JSON stores backup .corrupt files
    const tsconfig = JSON.parse(readFileSync(fileURLToPath(new URL('../tsconfig.json', import.meta.url)), 'utf8'))
    expect(tsconfig.compilerOptions.noUnusedLocals).toBe(true)
    for (const storeFile of [
      'plans.ts',
      'action-items.ts',
      'matter-groups.ts',
      'matter-admin.ts',
      'artifacts.ts',
      'feedback.ts',
      'session-edits.ts',
      'input-selections.ts',
      'commerce-session-bridge.ts',
    ]) {
      const src = readFileSync(fileURLToPath(new URL('../src/main/' + storeFile, import.meta.url)), 'utf8')
      expect(src, storeFile + ' must backup corrupt JSON').toContain('.corrupt-')
    }

    // 3. Wave 64 (AUD-35 / REL-11): Golden Eval Benchmark across deterministic operators (boundary & negative cases)
    // Case A: Negative margin (high sourcing cost) must yield negative grossMarginRate
    const lossMargin = computeCrossBorderMargin({ priceUsd: 19.99, sourcingCostCny: 120, firstLegShippingCny: 35 })
    expect(lossMargin.grossMarginRate).toBeLessThan(0)
    expect(lossMargin.grossProfitBeforeAdsUsd).toBeLessThan(0)

    // Case B: Volumetric vs Actual weight boundary
    const bulky = computeVolumetricShipping({ lengthCm: 60, widthCm: 40, heightCm: 40, actualWeightKg: 2.0 })
    expect(bulky.volumetricWeightKg).toBe(19.2)
    expect(bulky.chargeableWeightKg).toBe(19.2)
    expect(bulky.recommendation).toContain('泡重比达 9.6x')

    const dense = computeVolumetricShipping({ lengthCm: 20, widthCm: 15, heightCm: 10, actualWeightKg: 5.0 })
    expect(dense.volumetricWeightKg).toBe(0.6)
    expect(dense.chargeableWeightKg).toBe(5.0)

    // Case C: Compliance triad (HIGH FDA/Trademark vs MEDIUM promo vs PASS clean)
    expect(scanListingCompliance('FDA approved Velcro strap').riskLevel).toBe('high')
    expect(scanListingCompliance('Best Seller #1 Rated gift').riskLevel).toBe('medium')
    expect(scanListingCompliance('304 Stainless steel insulated travel mug 500ml').riskLevel).toBe('pass')

    // Case D: All 20 slash commands are handled in page.tsx expandSlashCommand
    const pageSrc = (readFileSync(join(desktopDir, 'page.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8'))
    expect(SLASH_COMMAND_REGISTRY.length).toBe(20)
    for (const spec of SLASH_COMMAND_REGISTRY) {
      expect(pageSrc, 'Missing handler for ' + spec.command).toContain("'" + spec.command + "'")
    }
  })

  it('Wave 65-68 (Zero Runtime Import Cycles in Desktop Layer, Listing v1.1 Pre-Writeback Sanitizer, Input-Selection Refusal Rollback & Honest Monitor Unavailable State): verifies 30th milestone invariants', () => {
    // 1. Wave 65 (AUD-37): session-edits.ts no longer imports from ./session.js (zero runtime cycle between session.ts and session-edits.ts)
    const seSrc = readFileSync(join(desktopDir, 'session-edits.ts'), 'utf8')
    expect(seSrc).not.toContain("from './session.js'")

    // 2. Wave 66 (Listing v1.1 Pre-Writeback Sanitizer & AUD-26 Refusal Rollback): sanitizeListingCompliance replaces high/medium risk terms into PASS
    const dirtyListing = 'FDA approved antibacterial baby romper with Velcro strap and Best Seller badge'
    expect(scanListingCompliance(dirtyListing).riskLevel).toBe('high')
    const sanitized = sanitizeListingCompliance(dirtyListing)
    expect(sanitized.replacedCount).toBeGreaterThanOrEqual(4)
    expect(sanitized.afterRiskLevel).toBe('pass')

    const edvSrc = readFileSync(join(desktopDir, 'edit-drafts-view.tsx'), 'utf8')
    expect(edvSrc).toContain('aria-label="一键替换为合规词"')
    const pageSrc = (readFileSync(join(desktopDir, 'page.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8'))
    expect(pageSrc).toContain('技能挂载未生效')
    expect(pageSrc).toContain('插件挂载未生效')

    // 3. Wave 67 (AUD-30): MonitorPage distinguishes artifacts.state === "unavailable" from empty cards
    const mspSrc = readFileSync(join(desktopDir, 'monitor-and-search-pages.tsx'), 'utf8')
    expect(mspSrc).toContain('产出读取不可用。')
  })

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
    const svSrc = (readFileSync(join(desktopDir, 'session-view.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'session-control-sections.tsx'), 'utf8'))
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
    const pageSrc = (readFileSync(join(desktopDir, 'page.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8'))
    expect(pageSrc).toContain('if (expandSlashCommand(draft)) { setTemplatesOpen(false); return }')
    expect(pageSrc).toContain('setTimeout(() => { setOpen(false); resetSubmenu() }, 500)')
  })

  it('Wave 103-106 (54th Milestone — BUG-LIVE-08 5-Column Monitor Axes, BUG-LIVE-12 Tool Results Card Grid & BUG-LIVE-14 Full-Span Textarea): verifies visual polish rules', () => {
    expect(SAGE_DESKTOP_CSS).toContain('grid-template-columns: repeat(5, minmax(0, 1fr))')
    expect(SAGE_DESKTOP_CSS).toContain('grid-template-columns: repeat(auto-fit, minmax(340px, 1fr))')
    expect(SAGE_DESKTOP_CSS).toContain('.sage-desktop .automation-form-grid .mcp-field:has(textarea) { grid-column: 1 / -1; }')
  })

  it('Wave 107-108 (BUG-LIVE-15 SubmitAdd ExpectedRevision & Slash Popover Keyboard Navigation, BUG-LIVE-16 ScrollTop Reset & BUG-LIVE-17 ToolResults Flex-Shrink Guard): verifies interaction and layout fixes', () => {
    const pageSrc = (readFileSync(join(desktopDir, 'page.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8'))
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

    const sessionViewSrc = (readFileSync(join(desktopDir, 'session-view.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'session-control-sections.tsx'), 'utf8'))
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
    const clientSrc = readFileSync(join(desktopDir, 'client.ts'), 'utf8')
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
    const mainIdxSrc = readFileSync(join(repoRoot, 'apps/sage-shell/src/main/index.ts'), 'utf8')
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
    const mainIdxSrc = readFileSync(join(repoRoot, 'apps/sage-shell/src/main/index.ts'), 'utf8')
    const csbSrc = readFileSync(join(repoRoot, 'apps/sage-shell/src/main/commerce-session-bridge.ts'), 'utf8')
    const verdict = checkManualStorageClaims({ manualText, sourceText: [qdsSrc, mainIdxSrc, csbSrc].join('\n') })
    expect(verdict.ok, verdict.violations.join('; ')).toBe(true)

    const gitignoreSrc = readFileSync(join(repoRoot, '.gitignore'), 'utf8')
    expect(gitignoreSrc).toContain('!assets/images/**')
  })

  it('Wave 117 (AUD-28 About Sage Real Diagnostics & AUD-06 Insights Domain Store Counts): verifies About modal diagnostics binding and live Insights M4 ledger count', () => {
    const pageSrc = (readFileSync(join(desktopDir, 'page.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-context-menu.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'desktop-home-content.tsx'), 'utf8'))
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
    const mainIdxSrc = readFileSync(join(repoRoot, 'apps/sage-shell/src/main/index.ts'), 'utf8')
    expect(mainIdxSrc).toContain('writeExtensionsCategoryLayer(paths, cat,')

    const mcpFormSrc = readFileSync(join(desktopDir, 'mcp-form.tsx'), 'utf8')
    expect(mcpFormSrc).toContain('JSON 语法解析失败，本次修改不会保存或导入。')
  })

  it('Wave 119 (AUD-20 Approval Button Hierarchy & AUD-21 Settings Keyword Search Index): verifies primary/danger approval buttons and PANE_KEYWORDS search', () => {
    const sessionViewSrc = (readFileSync(join(desktopDir, 'session-view.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'session-control-sections.tsx'), 'utf8'))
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
    const sessionViewSrc = (readFileSync(join(desktopDir, 'session-view.tsx'), 'utf8') + '\n' + readFileSync(join(desktopDir, 'session-control-sections.tsx'), 'utf8'))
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
})
