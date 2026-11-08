import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cancelDesktopAttachment, pickDesktopAttachments, uploadDesktopAttachment, type DesktopAttachmentItem, type DesktopAttachmentStatus } from './attachments.js'
import type { DesktopInputPlugin, DesktopInputSelections, DesktopInputSkill, DesktopSessionPlanMode, DesktopSiteTemplates } from './client.js'
import { ComposerExpertChip, ComposerModeChip, ComposerPluginChip, ComposerSiteChip, ComposerSkillChip, SiteTemplatesPanel } from './composer-context-extras.js'
import { ContextMenu } from './desktop-context-menu.js'
import type { Page } from './desktop-home-content.js'
import type { ExpertRecord } from './expert-registry.generated.js'
import { EXPERT_PRESET_BUNDLES } from './expert-skill-bundles.js'
import { createDesktopFileReference, listDesktopFileCandidates, useDesktopFileReference } from './files.js'
import { Icon } from './icons.js'
import { ModelSelector } from './model-selector.js'
import type { ModelRoutesController } from './model-routes.js'
import { ALL_CROSS_BORDER_RELAY_STORIES, buildCrossBorderGoalConvergence, buildCrossBorderLoopSchedule, buildCrossBorderSpecContract, buildCrossBorderWakerFlow, buildWorkspaceRulesGuardrailBlock, CROSS_BORDER_RELAY_STORIES, computeCrossBorderMargin, computeVolumetricShipping, deriveExpertDeliverableWorkflow, distillCrossBorderMemoryDream, evaluateBetterHarnessAudit, evaluateCrossBorderTeamInsights, evaluateMatterOutcomeRubric, evaluateUltraReviewTriad, filterWorkspaceRuleCandidates, formatSlashCommandHelpMarkdown, generateTieredQuotationCsv, optimizeCrossBorderPrompt, scanListingCompliance, SLASH_COMMAND_REGISTRY, type ExtendedRelayStoryId } from './overseas-commerce-engine.js'
import { switchDesktopPlanMode } from './plan-mode.js'
import { createDesktopPlan } from './plans.js'
import { estimateSessionUsageLedger, evaluateModelRoutingMatrix } from './relay-hub-engine.js'
import { clearDesktopInput, selectDesktopInput } from './session-family.js'
import { SUBMIT_GATE_LABEL, type DesktopSubmitGate } from './session.js'
import { readPreferredSendShortcut } from './settings-view.js'

const DRAFT_BYTE_NOTICE_AT = 3000

export function receiptCode(value: unknown): string | null {
  return value !== null && typeof value === 'object' && typeof (value as { readonly code?: unknown }).code === 'string'
    ? (value as { readonly code: string }).code
    : null
}


export function Composer({ draft, changeDraft, notice, setNotice, navigate, busy, uncertain, hasSession, executing, paused, contextUsage, workspaceRoot, workspaceTitle, runMode, onAction, modelRoutesController, catalogDefault, onConfigureModels, matterRef, canSubmit, submitBlocked, inputSelections, siteTemplates, sessionPlanMode, attachments, activeExpert, onClearExpert, onRefreshState, observedArtifactCount = 0, acceptedPlanStepCount = 0, credentialUnconfigured = false }: {
  readonly draft: string; readonly changeDraft: (text: string) => void
  readonly notice: string; readonly setNotice: (text: string) => void; readonly navigate: (page: Page) => void
  readonly busy: boolean; readonly uncertain: boolean; readonly hasSession: boolean
  readonly executing: boolean; readonly paused: boolean
  readonly contextUsage: { readonly pressureTokens: number | null, readonly contextWindow: number | null } | null
  readonly workspaceRoot: string | undefined
  /** P7-O3: real workspace title from the active context link; undefined = not yet bound. */
  readonly workspaceTitle: string | undefined
  /** P7-O3: real run-mode label from the active context; undefined = not yet read. */
  readonly runMode: string | undefined
  readonly onAction: (kind: 'send' | 'stop' | 'resume') => Promise<void>
  /** ADR-0340: the composer model selector's catalog/default port. */
  readonly modelRoutesController: ModelRoutesController
  /** P7-O4: the default model name read at mount for the first-screen label. */
  readonly catalogDefault?: string
  /** Deep link: opens Settings on the 模型 pane from the selector's 前往模型设置 entry. */
  readonly onConfigureModels?: () => void
  /** The active matter: main binds a file reference to it, so the renderer cannot invent one. */
  readonly matterRef?: string
  /** The session's own submit gate (session.ts). Absent = no session slot; the click reaches the
   *  controller, which answers '发送尚未接通'. `false` disables the button and names the reason. */
  readonly canSubmit?: boolean
  readonly submitBlocked?: DesktopSubmitGate | null
  /** W5 O02: the input-area projections the context submenus render (GET /.sage/state slots). */
  readonly inputSelections?: DesktopInputSelections
  readonly siteTemplates?: DesktopSiteTemplates
  readonly sessionPlanMode?: DesktopSessionPlanMode
  readonly attachments?: DesktopAttachmentStatus
  readonly activeExpert?: ExpertRecord | null
  readonly onClearExpert?: () => void
  readonly onRefreshState?: () => void
  readonly observedArtifactCount?: number
  readonly acceptedPlanStepCount?: number
  readonly credentialUnconfigured?: boolean
}): ReactNode {
  const composing = useRef(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const focusInput = () => inputRef.current?.focus({ preventScroll: true })
  // W5 O02 composer-local modes (QB5-01..03): goal/plan are mutually exclusive and purely local;
  // the site chip + template panel survive until the user removes or collapses them. None of
  // these post anything — the exits are local restores, never a task send.
  const [mode, setMode] = useState<'goal' | 'plan' | null>(null)
  const [site, setSite] = useState(false)
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [slashActive, setSlashActive] = useState(0)
  const [skill, setSkill] = useState<DesktopInputSkill | null>(null)
  const [plugin, setPlugin] = useState<DesktopInputPlugin | null>(null)
  const prevSelectedCount = useRef<number>(inputSelections?.state === 'read' ? inputSelections.selected.length : 0)
  useEffect(() => {
    if (inputSelections?.state !== 'read') return
    const selSkill = inputSelections.selected.find((s) => s.kind === 'skill')
    const selPlugin = inputSelections.selected.find((s) => s.kind === 'plugin')
    if (selSkill !== undefined && skill === null) {
      const matched = inputSelections.skills.find((k) => k.name === selSkill.ref)
      setSkill(matched ?? { name: selSkill.ref, description: null, source: 'user', provider: 'local', userInvocable: true, modelInvocable: true })
    } else if (selSkill === undefined && prevSelectedCount.current > 0 && inputSelections.selected.length === 0) {
      setSkill(null)
    }
    if (selPlugin !== undefined && plugin === null) {
      const matched = inputSelections.plugins.find((p) => p.identity === selPlugin.ref)
      setPlugin(matched ?? { identity: selPlugin.ref, version: null, digestShort: null })
    } else if (selPlugin === undefined && prevSelectedCount.current > 0 && inputSelections.selected.length === 0) {
      setPlugin(null)
    }
    prevSelectedCount.current = inputSelections.selected.length
  }, [inputSelections])
  useEffect(() => {
    if (sessionPlanMode?.state === 'read' && sessionPlanMode.active && mode === null) {
      setMode('plan')
    }
  }, [sessionPlanMode])
  useEffect(() => {
    setLocalAttachments([])
    setPickNote('')
  }, [matterRef])
  const pickMode = (picked: 'goal' | 'plan') => {
    setMode(picked)
    focusInput()
    if (picked === 'plan' && hasSession) {
      void switchDesktopPlanMode(true).then((outcome) => {
        if (outcome.kind === 'settled') {
          onRefreshState?.()
        }
      })
    } else if (picked === 'goal' && mode === 'plan' && hasSession) {
      void switchDesktopPlanMode(false).then((outcome) => {
        if (outcome.kind === 'settled') {
          onRefreshState?.()
        }
      })
    }
  }
  const closeMode = () => {
    const previous = mode
    setMode(null)
    focusInput()
    if (previous === 'plan' && hasSession) {
      void switchDesktopPlanMode(false).then((outcome) => {
        if (outcome.kind === 'settled') {
          onRefreshState?.()
        }
      })
    }
  }
  const draftBytes = new TextEncoder().encode(draft).length
  // Attachment pick. The route opens the OS dialog, so it gets its own long budget and its own
  // honesty rule: `cancelled` is a user decision (not a failure), and a timeout is `unknown`
  // because the dialog cannot be aborted from here — main may still seal candidates afterwards.
  const [pickBusy, setPickBusy] = useState(false)
  const [pickNote, setPickNote] = useState('')
  const [localAttachments, setLocalAttachments] = useState<readonly DesktopAttachmentItem[]>([])
  const [attBusyId, setAttBusyId] = useState<string | null>(null)
  const visibleAttachments: readonly DesktopAttachmentItem[] = (() => {
    const byId = new Map<string, DesktopAttachmentItem>()
    for (const item of localAttachments) byId.set(item.itemId, item)
    if (attachments?.state === 'read') {
      for (const item of attachments.items) byId.set(item.itemId, item)
    }
    return [...byId.values()].filter((item) => item.stage !== 'cancelled' && item.stage !== 'sent')
  })()
  const pickFiles = async (workspaceRoot: string, matterRef: string) => {
    if (pickBusy) return
    setPickBusy(true)
    setPickNote('picking')
    try {
      const outcome = await pickDesktopAttachments(workspaceRoot, matterRef)
      if (outcome.kind === 'picked') {
        setLocalAttachments((prev) => {
          const map = new Map(prev.map((x) => [x.itemId, x]))
          for (const item of outcome.items) map.set(item.itemId, item)
          return [...map.values()]
        })
        const refused = outcome.refused.length
        setPickNote(outcome.items.length === 0 && refused === 0
          ? '没有选中任何文件；草稿已保留。'
          : `已选择 ${String(outcome.items.length)} 个文件${refused === 0 ? '' : `，${String(refused)} 个被拒绝`}；这些只是候选，尚未上传。`)
        onRefreshState?.()
      } else if (outcome.kind === 'cancelled') {
        setPickNote('已取消选择；没有附加任何内容，草稿已保留。')
      } else if (outcome.kind === 'unknown') {
        setPickNote('选择未完成（网络或超时）——候选未核验，请重新读取状态。')
      } else {
        setPickNote(`选择被拒绝（${outcome.code}）；没有附加任何内容。`)
      }
    } finally {
      setPickBusy(false)
    }
  }
  const uploadAttachmentItem = async (itemId: string) => {
    if (attBusyId !== null || matterRef === undefined || workspaceRoot === undefined) return
    setAttBusyId(itemId)
    try {
      const outcome = await uploadDesktopAttachment(itemId, matterRef, workspaceRoot)
      if (outcome.kind === 'stored') {
        setLocalAttachments((prev) => {
          const map = new Map(prev.map((x) => [x.itemId, x]))
          map.set(itemId, outcome.item)
          return [...map.values()]
        })
        setNotice(`附件「${outcome.item.name}」已上传就绪，将随下一条非空消息一同发送。`)
        onRefreshState?.()
      } else if (outcome.kind === 'unknown') {
        setNotice('附件上传结果未知（网络或超时）——请刷新状态核对。')
      } else {
        setNotice(`附件上传被拒绝（${outcome.code}）。`)
      }
    } finally {
      setAttBusyId(null)
    }
  }
  const cancelAttachmentItem = async (itemId: string, name: string) => {
    if (attBusyId !== null) return
    setAttBusyId(itemId)
    try {
      const outcome = await cancelDesktopAttachment(itemId)
      if (outcome.kind === 'cancelled') {
        setLocalAttachments((prev) => {
          const existing = prev.find((x) => x.itemId === itemId) ?? attachments?.items.find((x) => x.itemId === itemId)
          if (existing === undefined) return prev
          const map = new Map(prev.map((x) => [x.itemId, x]))
          map.set(itemId, { ...existing, stage: 'cancelled' as const })
          return [...map.values()]
        })
        setNotice(`已取消附件「${name}」。`)
        onRefreshState?.()
      } else if (outcome.kind === 'unknown') {
        setNotice('取消附件结果未知（网络或超时）。')
      } else {
        setNotice(`取消附件被拒绝（${outcome.code}）。`)
      }
    } finally {
      setAttBusyId(null)
    }
  }
  const probeAndInjectWorkspaceRules = async () => {
    if (workspaceRoot === undefined || workspaceRoot === '') {
      const fallbackBlock = buildWorkspaceRulesGuardrailBlock()
      changeDraft(draft.trim() === '' ? fallbackBlock : `${draft}\n\n${fallbackBlock}`)
      setNotice('已注入内置《跨境电商四层红线规则（cross-border-guardrails.md）》。')
      return
    }
    const listing = await listDesktopFileCandidates(workspaceRoot, '')
    if (listing.state !== 'read') {
      const fallbackBlock = buildWorkspaceRulesGuardrailBlock({ workspaceRoot })
      changeDraft(draft.trim() === '' ? fallbackBlock : `${draft}\n\n${fallbackBlock}`)
      setNotice(`工作区候选文件未就绪（${listing.code}），已注入内置跨境四层红线规则。`)
      return
    }
    const ruleCandidates = filterWorkspaceRuleCandidates(listing.entries)
    const matchedFiles: { path: string; version?: string; excerpt?: string }[] = []
    if (ruleCandidates.length > 0 && matterRef !== undefined) {
      const primary = ruleCandidates[0]!
      const refOut = await createDesktopFileReference(workspaceRoot, primary.path)
      if (refOut.kind === 'created') {
        const useOut = await useDesktopFileReference(refOut.reference.referenceId)
        if (useOut.kind === 'live') {
          matchedFiles.push({
            path: primary.path,
            version: useOut.reference.version,
            ...(useOut.text !== null ? { excerpt: useOut.text } : {}),
          })
        } else {
          matchedFiles.push({ path: primary.path, version: refOut.reference.version })
        }
      }
      for (const extra of ruleCandidates.slice(1, 4)) {
        matchedFiles.push({ path: extra.path })
      }
    }
    const block = buildWorkspaceRulesGuardrailBlock({ workspaceRoot, matchedFiles })
    changeDraft(draft.trim() === '' ? block : `${draft}\n\n${block}`)
    setNotice(matchedFiles.length > 0
      ? `已探测并注入工作区规则文件（${matchedFiles.map((f) => f.path).join(', ')}）。`
      : '已扫描工作区并注入内置《跨境电商四层红线规则》。')
  }
  const expandSlashCommand = (raw: string): boolean => {
    const trimmed = raw.trim()
    if (trimmed === '/help') {
      changeDraft(formatSlashCommandHelpMarkdown())
      return true
    }
    if (trimmed === '/plan') {
      pickMode('plan')
      changeDraft('')
      return true
    }
    if (trimmed.startsWith('/spec')) {
      const topic = trimmed.slice('/spec'.length).trim()
      const spec = buildCrossBorderSpecContract(topic, activeExpert?.title)
      changeDraft(spec.specMarkdown)
      if (matterRef !== undefined) {
        void createDesktopPlan({ matterRef, title: spec.specTitle, steps: [...spec.planSteps] }).then((res) => {
          if (res.kind === 'ok') {
            setNotice(`已创建 Spec 规格驱动计划「${spec.specTitle}」（${res.planId}）。`)
            onRefreshState?.()
          } else {
            setNotice(`已生成 Spec 规格契约草稿（计划写入状态：${res.kind === 'refused' ? res.code : 'unknown'}）。`)
          }
        })
      }
      return true
    }
    if (trimmed.startsWith('/harness')) {
      const payload = trimmed.slice('/harness'.length).trim() || '（当前未提供任务与核算参数，请补充后再执行五维自检）'
      const realArtifactCount = observedArtifactCount > 0 ? observedArtifactCount : visibleAttachments.length
      const realPlanSteps = acceptedPlanStepCount > 0 ? acceptedPlanStepCount : (mode !== null || (sessionPlanMode?.state === 'read' && sessionPlanMode.active) ? 3 : 0)
      const h = evaluateBetterHarnessAudit({ text: payload, hasWorkspace: Boolean(workspaceRoot), artifactCount: realArtifactCount, planStepCount: realPlanSteps })
      changeDraft(`【Better Harness 五维可靠性自检】总分 ${String(h.score)}/100（等级：${h.grade}）。\n${payload}`)
      return true
    }
    if (trimmed.startsWith('/margin')) {
      const nums = trimmed.slice('/margin'.length).match(/\d+(?:\.\d+)?/gu)?.map(Number) ?? []
      const hasCustom = (nums[0] ?? 0) > 0
      const priceUsd = hasCustom ? nums[0]! : 29.99
      const sourcingCny = (nums[1] ?? -1) >= 0 ? nums[1]! : 45
      const shipCny = (nums[2] ?? -1) >= 0 ? nums[2]! : 18
      const sampleMark = hasCustom ? '' : '（示例基准）'
      const r = computeCrossBorderMargin({ priceUsd, sourcingCostCny: sourcingCny, firstLegShippingCny: shipCny })
      changeDraft(`【/margin 跨境毛利与保本 ROAS 测算${sampleMark}】售价 ${String(r.revenueUsd)} / 采购 ¥${String(sourcingCny)} / 头程 ¥${String(shipCny)} -> 毛利率 ${String(r.grossMarginRate)}%，保本 ROAS = ${String(r.breakEvenRoas)}x。`)
      return true
    }
    if (trimmed.startsWith('/shipping')) {
      const tail = trimmed.slice('/shipping'.length).trim()
      const dm = tail.match(/(\d+(?:\.\d+)?)\s*[*x×]\s*(\d+(?:\.\d+)?)\s*[*x×]\s*(\d+(?:\.\d+)?)/u)
      const l = dm !== null ? Number(dm[1]) : 35
      const w = dm !== null ? Number(dm[2]) : 25
      const h = dm !== null ? Number(dm[3]) : 15
      const afterDim = dm !== null && dm.index !== undefined ? tail.slice(dm.index + dm[0].length) : tail
      const wm = afterDim.match(/(\d+(?:\.\d+)?)\s*(?:kg)?/iu)
      const actualWeightKg = wm !== null && Number(wm[1]) > 0 ? Number(wm[1]) : 1.2
      const s = computeVolumetricShipping({ lengthCm: l, widthCm: w, heightCm: h, actualWeightKg })
      changeDraft(`【/shipping 头程材积重测算】${String(l)}×${String(w)}×${String(h)}cm（实重 ${String(actualWeightKg)}kg${dm === null ? ' · 示例值' : ''}） -> 材积重 ${String(s.volumetricWeightKg)}kg，计费重 ${String(s.chargeableWeightKg)}kg，运费 ¥${String(s.shippingCostCny)}。`)
      return true
    }
    if (trimmed.startsWith('/compliance')) {
      const sample = trimmed.slice('/compliance'.length).trim() || "Best Seller 100% organic antibacterial baby romper FDA approved"
      const c = scanListingCompliance(sample)
      changeDraft(`【欧美站点 Listing 合规扫描】${c.summary}${c.hits.length > 0 ? ` 命中项：${c.hits.map((h) => `${h.term} -> 建议改为 ${h.replacement}`).join('；')}。` : ''}`)
      return true
    }
    if (trimmed.startsWith('/quote')) {
      const tail = trimmed.slice('/quote'.length).trim()
      const costMatch = tail.match(/(\d+(?:\.\d+)?)\s*$/u)
      const hasCustomCost = costMatch !== null && Number(costMatch[1]) > 0
      const baseCost = hasCustomCost ? Number(costMatch[1]) : 55
      const namePart = costMatch !== null && costMatch.index !== undefined ? tail.slice(0, costMatch.index).trim() : tail
      const prodName = namePart !== '' ? namePart : '跨境主推商品'
      const q = generateTieredQuotationCsv(prodName, baseCost)
      changeDraft(`【/quote 1688 阶梯 FOB 报价单 CSV${hasCustomCost ? '' : '（示例基准）'}】\n${q.csvText}`)
      return true
    }
    if (trimmed.startsWith('/relay')) {
      const digit = trimmed.slice('/relay'.length).match(/[1-6]/u)?.[0] ?? '1'
      const storyKey = `story-0${digit}` as ExtendedRelayStoryId
      const story = ALL_CROSS_BORDER_RELAY_STORIES[storyKey] ?? CROSS_BORDER_RELAY_STORIES['story-01']
      changeDraft(story.handoffPrompt)
      if (matterRef !== undefined) {
        void createDesktopPlan({ matterRef, title: story.title, steps: [...story.planSteps] }).then((res) => {
          if (res.kind === 'ok') {
            setNotice(`已启动多专家接力「${story.title}」（${res.planId}，接力链：${story.expertChain.join(' -> ')}）。`)
            onRefreshState?.()
          } else {
            setNotice(`已加载接力模板「${story.title}」（计划写入状态：${res.kind === 'refused' ? res.code : 'unknown'}）。`)
          }
        })
      }
      return true
    }
    if (trimmed.startsWith('/outcome')) {
      const payload = trimmed.slice('/outcome'.length).trim() || '（当前未提供交付物与核算参数，请补充后再执行五类验收）'
      const realArtifactCount = observedArtifactCount > 0 ? observedArtifactCount : visibleAttachments.length
      const realPlanSteps = acceptedPlanStepCount > 0 ? acceptedPlanStepCount : (mode !== null || (sessionPlanMode?.state === 'read' && sessionPlanMode.active) ? 3 : 0)
      const rub = evaluateMatterOutcomeRubric({ text: payload, artifactCount: realArtifactCount, planStepCount: realPlanSteps })
      changeDraft(`【Outcome 5 类确定性交付验收】通过 ${String(rub.passedCount)}/5 项（状态：${rub.overallStatus}）。\n${payload}`)
      return true
    }
    if (trimmed.startsWith('/optimize')) {
      const payload = trimmed.slice('/optimize'.length).trim()
      changeDraft(optimizeCrossBorderPrompt(payload, activeExpert?.title))
      return true
    }
    if (trimmed.startsWith('/rules')) {
      void probeAndInjectWorkspaceRules()
      return true
    }
    if (trimmed.startsWith('/review')) {
      const payload = trimmed.slice('/review'.length).trim() || '（当前未提供待评审 Listing 或业务方案文本，请补充后再评审）'
      const rev = evaluateUltraReviewTriad({ text: payload })
      changeDraft(`【Ultra Review 三视角跨境评审】当前裁决：${rev.verdict}（通过 ${String(rev.passedLenses)}/3 视角）。\n${payload}`)
      return true
    }
    if (trimmed.startsWith('/dream')) {
      const payload = trimmed.slice('/dream'.length).trim() || '售价 $29.99 / 采购 ¥45 / 头程 ¥18'
      const dream = distillCrossBorderMemoryDream({ text: payload })
      changeDraft(dream.dreamSummaryMarkdown)
      return true
    }
    if (trimmed.startsWith('/goal')) {
      const payload = trimmed.slice('/goal'.length).trim()
      const g = buildCrossBorderGoalConvergence(payload)
      pickMode('goal')
      changeDraft(g.goalMarkdown)
      if (matterRef !== undefined) {
        void createDesktopPlan({ matterRef, title: g.goalTitle, steps: [...g.planSteps] }).then((res) => {
          if (res.kind === 'ok') {
            setNotice(`已启动 Goal 目标收敛计划「${g.goalTitle}」（${res.planId}，maxRounds=${String(g.maxRounds)}）。`)
            onRefreshState?.()
          }
        })
      }
      return true
    }
    if (trimmed.startsWith('/loop')) {
      const l = buildCrossBorderLoopSchedule(trimmed)
      changeDraft(l.loopMarkdown)
      return true
    }
    if (trimmed.startsWith('/flow')) {
      const wf = buildCrossBorderWakerFlow(trimmed)
      changeDraft(wf.flowMarkdown)
      if (matterRef !== undefined) {
        void createDesktopPlan({ matterRef, title: wf.flowTitle, steps: [...wf.planSteps] }).then((res) => {
          if (res.kind === 'ok') {
            setNotice(`已创建 WakerFlow 七要素业务流计划「${wf.flowTitle}」（${res.planId}）。`)
            onRefreshState?.()
          }
        })
      }
      return true
    }
    if (trimmed.startsWith('/insights')) {
      const ins = evaluateCrossBorderTeamInsights({ text: trimmed.slice('/insights'.length).trim() })
      changeDraft(ins.insightsMarkdown)
      return true
    }
    if (trimmed.startsWith('/usage')) {
      const u = estimateSessionUsageLedger({ text: trimmed.slice('/usage'.length).trim() })
      changeDraft(u.usageMarkdown)
      return true
    }
    if (trimmed.startsWith('/model')) {
      const mr = evaluateModelRoutingMatrix(trimmed)
      changeDraft(mr.routingMarkdown)
      return true
    }
    return false
  }
  const submit = () => {
    if (!draft.trim() || busy || uncertain || executing) return
    if (draft.trim() === '/') {
      const firstCmd = SLASH_COMMAND_REGISTRY[0]?.command
      if (firstCmd !== undefined && expandSlashCommand(firstCmd)) {
        setTemplatesOpen(false)
        focusInput()
      }
      return
    }
    if (expandSlashCommand(draft)) { setTemplatesOpen(false); return }
    if (activeExpert !== undefined && activeExpert !== null && activeExpert.roleKind === 'AGT') {
      const pid = EXPERT_PRESET_BUNDLES[activeExpert.id]?.presetId
      if (pid !== undefined && !/(?:推荐挂载专属技能包 \[|\[\s*@(?:preset|expert):)([a-z0-9-]+)\]/iu.test(draft)) {
        changeDraft(`[@preset:${pid}] ${draft}`)
      }
    }
    setTemplatesOpen(false)
    void onAction('send')
  }
  // P7-O2: named send readiness — the reason the send button is blocked, for honest UX.
  // `null` = sendable. The order is the precedence when several hold at once. A `false` submit
  // gate is the session's own fact (capability roster unverified / runtime not ready / matter not
  // ready / stream broken) and comes last so an in-flight turn still reads as 执行中.
  const sendBlocked: string | null =
    executing ? '执行中' :
    uncertain ? '结果未知' :
    !hasSession ? '先接入工作区并创建事项' :
    !draft.trim() ? null :
    busy ? '正在处理' :
    canSubmit === false ? SUBMIT_GATE_LABEL[submitBlocked ?? 'matter-not-ready'] :
    null
  const slashPrefix = draft.trimStart().startsWith('/') && !draft.includes('\n') ? draft.trimStart().split(/\s+/u)[0]!.toLowerCase() : null
  const slashSuggestions = slashPrefix !== null
    ? SLASH_COMMAND_REGISTRY.filter((item) => item.command.startsWith(slashPrefix))
    : []
  const activeSlashIndex = slashSuggestions.length > 0
    ? Math.min(slashActive, slashSuggestions.length - 1)
    : 0
  const activeSlash = slashSuggestions[activeSlashIndex]
  return <div className="home-composer" data-send-readiness={sendBlocked !== null ? sendBlocked : undefined}>
    <div className="composer composer-with-context">
      {!templatesOpen && slashSuggestions.length > 0 && <div className="composer-chips composer-slash-menu" role="listbox" aria-label="斜杠指令候选列表">
        {slashSuggestions.map((item, idx) => <button key={item.command} id={`slash-opt-${item.command.slice(1)}`} type="button" role="option" aria-selected={idx === activeSlashIndex} className="text-button" aria-label={`选用斜杠指令 ${item.command}`}
          onClick={() => { const cur = draft.trimStart(); expandSlashCommand(cur.startsWith(item.command + ' ') ? cur : item.command); focusInput() }}>{item.command} · {item.category}</button>)}
      </div>}
      {templatesOpen && <SiteTemplatesPanel draftText={draft} {...(siteTemplates === undefined ? {} : { catalog: siteTemplates })} onCollapse={() => { setTemplatesOpen(false); focusInput() }} onCreateRelayPlan={(story) => {
        if (matterRef !== undefined) {
          void createDesktopPlan({ matterRef, title: story.title, steps: [...story.planSteps] }).then((res) => {
            if (res.kind === 'ok') {
              setNotice(`已启动多专家接力「${story.title}」（${res.planId}，接力链：${story.expertChain.join(' -> ')}）。`)
              onRefreshState?.()
            }
          })
        }
      }} onProbeWorkspaceRules={() => { void probeAndInjectWorkspaceRules(); setTemplatesOpen(false); focusInput() }} onPickTemplate={(tplPrompt) => { changeDraft(draft.trim() === '' ? tplPrompt : `${draft}\n${tplPrompt}`); setTemplatesOpen(false); focusInput() }} />}
      {(mode !== null || site || skill !== null || plugin !== null || (activeExpert !== undefined && activeExpert !== null) || visibleAttachments.length > 0) && <div className="composer-chips">
        {activeExpert !== undefined && activeExpert !== null && <ComposerExpertChip expert={activeExpert} {...(activeExpert.roleKind !== 'AGT' || EXPERT_PRESET_BUNDLES[activeExpert.id] === undefined ? {} : { presetId: EXPERT_PRESET_BUNDLES[activeExpert.id]!.presetId })} onRemove={() => { onClearExpert?.(); focusInput() }} onCreatePlan={() => {
          const wf = deriveExpertDeliverableWorkflow(activeExpert)
          const tplBlock = `【${wf.planTitle} · 交付物模板 ${wf.deliverableName}】\n${wf.deliverableTemplate}`
          changeDraft(draft.trim() === '' ? tplBlock : `${draft}\n\n${tplBlock}`)
          if (matterRef !== undefined) {
            void createDesktopPlan({ matterRef, title: wf.planTitle, steps: [...wf.planSteps] }).then((res) => {
              if (res.kind === 'ok') {
                setNotice(`已为当前事项创建「${wf.planTitle}」（${res.planId}），并填入交付物模板「${wf.deliverableName}」。`)
                onRefreshState?.()
              } else {
                setNotice(`已将「${wf.deliverableName}」模板填入草稿（计划创建状态：${res.kind === 'refused' ? res.code : 'unknown'}）。`)
              }
            })
          } else {
            setNotice(`已将「${wf.planTitle}」与交付物模板「${wf.deliverableName}」填入草稿。`)
          }
          focusInput()
        }} />}
        {mode !== null && <ComposerModeChip mode={mode} {...(sessionPlanMode === undefined ? {} : { planMode: sessionPlanMode })} onClose={closeMode} />}
        {skill !== null && <ComposerSkillChip skill={skill} onRemove={() => { const removed = skill.name; setSkill(null); focusInput(); if (hasSession) { void clearDesktopInput('skill', removed).then(() => onRefreshState?.()) } }} />}
        {inputSelections?.state === 'read'
          ? inputSelections.selected
            .filter((s) => s.kind === 'skill' && s.ref !== skill?.name)
            .map((s) => <ComposerSkillChip key={`sel-sk:${s.ref}`} skill={{ name: s.ref, description: null, source: 'user', provider: 'local', userInvocable: true, modelInvocable: true }} onRemove={() => { focusInput(); void clearDesktopInput('skill', s.ref).then(() => onRefreshState?.()) }} />)
          : null}
        {plugin !== null && <ComposerPluginChip plugin={plugin} onRemove={() => { const removed = plugin.identity; setPlugin(null); focusInput(); if (hasSession) { void clearDesktopInput('plugin', removed).then(() => onRefreshState?.()) } }} />}
        {inputSelections?.state === 'read'
          ? inputSelections.selected
            .filter((s) => s.kind === 'plugin' && s.ref !== plugin?.identity)
            .map((s) => <ComposerPluginChip key={`sel-pl:${s.ref}`} plugin={{ identity: s.ref, version: null, digestShort: null }} onRemove={() => { focusInput(); void clearDesktopInput('plugin', s.ref).then(() => onRefreshState?.()) }} />)
          : null}
        {site && <ComposerSiteChip templatesOpen={templatesOpen} onToggle={() => setTemplatesOpen(value => !value)}
          onRemove={() => { setSite(false); setTemplatesOpen(false); focusInput() }} />}
        {visibleAttachments.map((att) => <span key={att.itemId} className="composer-mode-chip" aria-label={`附件 ${att.name}`} data-attachment-stage={att.stage}>
          <Icon name="file" size={12} />{att.name}
          <small className="composer-site-tag">
            {att.stage === 'candidate' ? '待上传'
              : att.stage === 'uploading' ? `上传中${att.sentBytes === null ? '' : ` ${String(att.sentBytes)}B`}`
              : att.stage === 'stored' ? '已就绪（随下条消息发送）'
              : att.stage === 'source-changed' ? `源文件已变更（${att.code ?? 'attachment-source-changed'}）`
              : `失败（${att.code ?? 'failed'}）`}
          </small>
          {(att.stage === 'candidate' || att.stage === 'failed') && matterRef !== undefined && workspaceRoot !== undefined
            ? <button type="button" className="text-button" aria-label={`上传附件 ${att.name}`} disabled={attBusyId !== null} onClick={() => { void uploadAttachmentItem(att.itemId) }}>上传</button>
            : null}
          <button type="button" aria-label={`取消附件 ${att.name}`} disabled={attBusyId !== null} onClick={() => { void cancelAttachmentItem(att.itemId, att.name) }}>×</button>
        </span>)}
      </div>}
      <textarea ref={inputRef} aria-label="任务输入" placeholder="描述你想完成的任务…" value={draft}
        aria-activedescendant={!templatesOpen && activeSlash !== undefined ? `slash-opt-${activeSlash.command.slice(1)}` : undefined}
        onChange={event => { setSlashActive(0); changeDraft(event.target.value) }}
        onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }}
        onKeyDown={event => {
          if (!templatesOpen && slashSuggestions.length > 0 && !event.nativeEvent.isComposing && !composing.current) {
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setSlashActive((prev) => (prev + 1) % slashSuggestions.length)
              return
            }
            if (event.key === 'ArrowUp') {
              event.preventDefault()
              setSlashActive((prev) => (prev - 1 + slashSuggestions.length) % slashSuggestions.length)
              return
            }
            if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey && !event.shiftKey && activeSlash !== undefined) {
              const cur = draft.trimStart()
              if (!cur.includes(' ')) {
                event.preventDefault()
                if (expandSlashCommand(activeSlash.command)) {
                  setTemplatesOpen(false)
                  focusInput()
                }
                return
              }
            }
          }
          if (event.key === 'Enter' && !event.nativeEvent.isComposing && !composing.current && event.keyCode !== 229) {
            const sendShortcut = readPreferredSendShortcut()
            const shouldSubmit = sendShortcut === '⌘ Enter'
              ? (event.metaKey || event.ctrlKey)
              : !event.shiftKey
            if (shouldSubmit) {
              event.preventDefault(); submit()
            }
          }
        }} />
      <div className="composer-toolbar"><div className="composer-tools">
        <ContextMenu notice={setNotice} navigate={navigate} {...(onRefreshState === undefined ? {} : { onRefreshState })} {...(workspaceRoot === undefined ? {} : { workspaceRoot })}
          {...(matterRef === undefined ? {} : { matterRef })}
          {...(inputSelections === undefined ? {} : { inputSelections })}
          onPickMode={pickMode}
          onPickSite={() => { setSite(true); setTemplatesOpen(true); focusInput() }}
          onPickSkill={(picked) => { setSkill(picked); focusInput(); if (hasSession) { void selectDesktopInput({ kind: 'skill', ref: picked.name }).then((res) => { if (res.kind === 'refused' && res.code === 'input-selections-limit-reached') { setSkill(null); setNotice(`技能挂载未生效（${res.code}）。`) } onRefreshState?.() }) } }}
          onPickPlugin={(picked) => { setPlugin(picked); focusInput(); if (hasSession) { void selectDesktopInput({ kind: 'plugin', ref: picked.identity }).then((res) => { if (res.kind === 'refused' && res.code === 'input-selections-limit-reached') { setPlugin(null); setNotice(`插件挂载未生效（${res.code}）。`) } onRefreshState?.() }) } }}
          onInsertFileText={(fileName, fileText) => {
            const snippet = fileText.slice(0, 1200)
            const block = `【引用工作区文件 ${fileName}】\n${snippet}`
            changeDraft(draft.trim() === '' ? block : `${draft}\n\n${block}`)
          }} />
        {workspaceRoot === undefined || matterRef === undefined
          ? null
          : <button type="button" className="text-button" aria-label="附加文件"
            disabled={pickBusy || pickNote === 'picking'}
            onClick={() => { void pickFiles(workspaceRoot, matterRef) }}>
            {pickNote === 'picking' ? '选择中…' : '选择文件'}
          </button>}
        <ModelSelector controller={modelRoutesController} {...(catalogDefault !== undefined ? { initialDefault: catalogDefault } : {})}
          {...(onConfigureModels === undefined ? {} : { onConfigureModels })} />
      </div>
        {executing && draft.trim() !== '' && <button type="button" className="text-button" aria-label="追加到队列" disabled={busy || uncertain} onClick={() => { void onAction('send') }}>追加到队列</button>}
        {executing && <button className="text-button composer-stop-button" aria-label="停止生成" disabled={busy || uncertain} onClick={() => { void onAction('stop') }}>停止生成</button>}
        {paused && <button className="text-button" aria-label="继续会话" disabled={busy || uncertain} onClick={() => { void onAction('resume') }}>继续会话</button>}
        {/* P7-O2: show named readiness on the send button's data attribute so tests and tools can see the reason without changing the accessible label. `disabled` consumes the same conditions `submit` refuses on, plus the session's submit gate (`canSubmit === false`) — previously it omitted `executing`, so a running turn left the button enabled and the click round-tripped to a backend `session-send-not-idle` refusal. */}
        <button className="send-button" aria-label="发送任务" title={sendBlocked ?? '发送任务'} data-send-readiness={sendBlocked !== null ? sendBlocked : undefined} disabled={!hasSession || !draft.trim() || busy || uncertain || executing || canSubmit === false} onClick={submit}><Icon name="arrow" size={18} /></button>
      </div>
      {draftBytes > DRAFT_BYTE_NOTICE_AT && <p className="composer-byte-note" role="note" title="发送请求总上限含事项与工作区字段">
        草稿当前 {draftBytes} 字节；单次发送上限 4096 字节，超出会被本地拒绝，草稿保留。
      </p>}
      {pickNote !== '' && pickNote !== 'picking' && !notice && <p className="composer-local-note" role="status">{pickNote}</p>}
      {notice && <p className="composer-local-note" role="status">{notice}</p>}
    </div>
    {/* P7-O3: workspace and run-mode chips bound to real state */}
    <div className="composer-context">
      <button onClick={() => navigate('工作区')}><Icon name="folder" size={13} />{workspaceTitle !== undefined ? workspaceTitle : '工作区待接入'} <Icon name="down" size={11} /></button>
      <button aria-label="运行模式" onClick={() => navigate('运行模式')}><Icon name="monitor" size={13} />{runMode !== undefined ? runMode : '运行模式未知'}</button>
      {credentialUnconfigured && onConfigureModels !== undefined
        ? <button type="button" aria-label="配置模型凭据" onClick={onConfigureModels}>模型凭据未配置 · 去设置</button>
        : null}
    </div>
    <p role="status">
      {contextUsage !== null && contextUsage.pressureTokens !== null && contextUsage.contextWindow !== null
        ? <span className="context-usage" title={`${contextUsage.pressureTokens} / ${contextUsage.contextWindow} tokens`}>上下文 {Math.round((contextUsage.pressureTokens / contextUsage.contextWindow) * 100)}%</span>
        : null}
      {uncertain ? '结果未知 · 重新读取不代表允许重发' : hasSession ? '操作结果以服务回执和会话记录为准' : '工作区未接入：先接入工作区并创建事项，才能发送任务。'}
    </p>
  </div>
}

