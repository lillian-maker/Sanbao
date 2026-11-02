import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { buildCrossBorderGoalConvergence, buildCrossBorderSpecContract, buildCrossBorderWakerFlow, buildWorkspaceRulesGuardrailBlock, CROSS_BORDER_RELAY_STORIES, computeCrossBorderMargin, computeVolumetricShipping, distillCrossBorderMemoryDream, evaluateBetterHarnessAudit, evaluateCrossBorderTeamInsights, evaluateMatterOutcomeRubric, evaluateUltraReviewTriad, generateTieredQuotationCsv, optimizeCrossBorderPrompt, scanListingCompliance, type CrossBorderRelayStory } from './overseas-commerce-engine.js'
import { estimateSessionUsageLedger } from './relay-hub-engine.js'

import { Icon } from './icons.js'
import type { DesktopInputPlugin, DesktopInputSkill, DesktopSessionPlanMode, DesktopSiteTemplates } from './client.js'

/**
 * W5 O02 composer context extras (QDR.O02.goal.mode.active / plan.mode.active /
 * sites.templates.open): the chips and the 站点起步模板 panel live here so `page.tsx` keeps
 * owning only the wiring. Anatomy follows the observed product (batch05 QB5-01..03) and the
 * prototype's ComposerContextExtras.tsx; every state the service does not answer is named, never
 * fabricated.
 */

/** The observed 落地页 catalog (sanbao ComposerContextExtras.tsx:4-9): names only, original
 *  placeholders — the other five categories were never observed, so they say so. */
const LANDING_TEMPLATES: readonly (readonly [name: string, description: string])[] = [
  ['数字粒子', '企业官网'], ['Orbit', 'SaaS 产品官网'], ['山间来信', '咖啡馆'],
  ['Lattice', 'AI 产品官网'], ['Meridian', 'AI 研究官网'], ['Korva', '电商产品详情'],
  ['Popcorn', '产品营销卡片'], ['Signal Conference', '活动大会'],
  ['Maison Aubel', '餐厅预约'], ['Wander', '旅行目的地'],
]
const TEMPLATE_CATEGORIES = ['落地页', '作品集', '博客与内容', '数据看板', '内部工具', '其他'] as const

export function SiteTemplatesPanel({ catalog, onCollapse, onPickTemplate, onCreateRelayPlan, onProbeWorkspaceRules, draftText }: {
  /** The `siteTemplates` slot of `GET /.sage/state`; absent = the projection was not carried. */
  readonly catalog?: DesktopSiteTemplates
  readonly onCollapse: () => void
  readonly onPickTemplate?: (prompt: string) => void
  readonly onCreateRelayPlan?: (story: CrossBorderRelayStory) => void
  readonly onProbeWorkspaceRules?: () => void
  readonly draftText?: string
}): ReactNode {
  const [category, setCategory] = useState<string>('落地页')
  const [customPriceUsd, setCustomPriceUsd] = useState('29.99')
  const [customCostCny, setCustomCostCny] = useState('45')
  const [customShipCny, setCustomShipCny] = useState('18')
  const [customDimCm, setCustomDimCm] = useState('35x25x15')
  const tabsRef = useRef<HTMLDivElement>(null)
  const selectCategory = (value: string) => setCategory(value)
  const tabKeys = (event: ReactKeyboardEvent) => {
    if (event.nativeEvent.isComposing || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const current = TEMPLATE_CATEGORIES.indexOf(category as (typeof TEMPLATE_CATEGORIES)[number])
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? TEMPLATE_CATEGORIES.length - 1
      : (current + (event.key === 'ArrowRight' ? 1 : -1) + TEMPLATE_CATEGORIES.length) % TEMPLATE_CATEGORIES.length
    const nextCategory = TEMPLATE_CATEGORIES[next]
    if (nextCategory === undefined) return
    selectCategory(nextCategory)
    tabsRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }
  return <section className="composer-site-templates" aria-label="站点起步模板" onKeyDown={(event) => {
    if (event.key === 'Escape' && !event.nativeEvent.isComposing) { event.preventDefault(); event.stopPropagation(); onCollapse() }
  }}>
    <header><strong>站点起步模板</strong><button type="button" aria-label="收起模板" onClick={onCollapse}>收起模板</button></header>
    {onPickTemplate !== undefined
      ? <div className="composer-chips" aria-label="跨境电商确定性核算工具箱">
        <label className="composer-mode-chip">售价$<input type="text" aria-label="核算售价USD" value={customPriceUsd} onChange={(e) => setCustomPriceUsd(e.target.value)} size={5} /></label>
        <label className="composer-mode-chip">采购¥<input type="text" aria-label="核算采购价CNY" value={customCostCny} onChange={(e) => setCustomCostCny(e.target.value)} size={4} /></label>
        <label className="composer-mode-chip">头程¥<input type="text" aria-label="核算头程运费CNY" value={customShipCny} onChange={(e) => setCustomShipCny(e.target.value)} size={4} /></label>
        <label className="composer-mode-chip">箱规cm<input type="text" aria-label="核算箱规CM" value={customDimCm} onChange={(e) => setCustomDimCm(e.target.value)} size={8} /></label>
        <button type="button" className="text-button" aria-label="核算跨境毛利与保本ROAS"
          onClick={() => {
            const raw = draftText ?? ''
            const pm = /(?:\$|售价\s*[:=]?\s*\$?)(\d+(?:\.\d+)?)/iu.exec(raw)
            const cm = /(?:采购(?:价|成本)?\s*[:=]?\s*¥?|成本\s*[:=]?\s*¥?|¥)(\d+(?:\.\d+)?)/iu.exec(raw)
            const priceUsd = pm !== null ? Number(pm[1]) : (Number(customPriceUsd) > 0 ? Number(customPriceUsd) : 29.99)
            const sourcingCny = cm !== null ? Number(cm[1]) : (Number(customCostCny) >= 0 ? Number(customCostCny) : 45)
            const shipCny = Number(customShipCny) >= 0 ? Number(customShipCny) : 18
            const r = computeCrossBorderMargin({ priceUsd, sourcingCostCny: sourcingCny, firstLegShippingCny: shipCny })
            onPickTemplate(`【跨境毛利与保本 ROAS 确定性测算】售价 ${String(r.revenueUsd)} / 采购 ¥${String(sourcingCny)} / 头程 ¥${String(shipCny)} -> 广告前毛利 ${String(r.grossProfitBeforeAdsUsd)}（${String(r.grossMarginRate)}%），保本 ROAS = ${String(r.breakEvenRoas)}x，保本 ACOS = ${String(r.breakEvenAcosRate)}%。请基于此测算给出广告出价与利润优化方案。`)
          }}>📊 毛利/ROAS 核算</button>
        <button type="button" className="text-button" aria-label="核算FBA头程材积重"
          onClick={() => {
            const raw = `${draftText ?? ''} ${customDimCm}`
            const dm = /(\d+(?:\.\d+)?)\s*[*x×]\s*(\d+(?:\.\d+)?)\s*[*x×]\s*(\d+(?:\.\d+)?)/u.exec(raw)
            const l = dm !== null ? Number(dm[1]) : 35
            const w = dm !== null ? Number(dm[2]) : 25
            const h = dm !== null ? Number(dm[3]) : 15
            const s = computeVolumetricShipping({ lengthCm: l, widthCm: w, heightCm: h, actualWeightKg: 1.2 })
            onPickTemplate(`【头程材积重确定性测算】外箱 ${String(l)}×${String(w)}×${String(h)}cm，实重 1.2kg -> 材积重 ${String(s.volumetricWeightKg)}kg，计费重 ${String(s.chargeableWeightKg)}kg，运费 ¥${String(s.shippingCostCny)}。${s.recommendation}`)
          }}>📦 头程材积重核算</button>
        <button type="button" className="text-button" aria-label="扫描欧美站点Listing违禁词"
          onClick={() => {
            const raw = (draftText ?? '').trim()
            const targetText = raw !== '' ? raw : "Best Seller 100% organic antibacterial baby romper FDA approved"
            const c = scanListingCompliance(targetText)
            onPickTemplate(`【欧美站点 Listing 合规扫描】${c.summary}${c.hits.length > 0 ? ` 命中项：${c.hits.map((h) => `${h.term} -> 建议改为 ${h.replacement}`).join('；')}。` : ''}请帮我优化为合规高转化的亚马逊五点描述。`)
          }}>🛡️ Listing 合规扫描</button>
        <button type="button" className="text-button" aria-label="生成1688阶梯FOB报价CSV"
          onClick={() => {
            const q = generateTieredQuotationCsv("跨境爆款便携咖啡机", Number(customCostCny) > 0 ? Number(customCostCny) : 68)
            onPickTemplate(`【1688 阶梯 MOQ 与 FOB 美元报价单 CSV】\n${q.csvText}\n请基于以上阶梯报价生成中英文供应商议价与客户报价方案。`)
          }}>📑 阶梯报价单 CSV</button>
        <button type="button" className="text-button" aria-label="启动多专家跨境接力计划"
          onClick={() => {
            const story = CROSS_BORDER_RELAY_STORIES['story-01']
            onCreateRelayPlan?.(story)
            onPickTemplate(story.handoffPrompt)
          }}>🤝 多专家接力计划</button>
        <button type="button" className="text-button" aria-label="执行Outcome五类交付验收"
          onClick={() => {
            const raw = (draftText ?? '').trim() || '售价 $29.99 / 采购 ¥45 / 头程 ¥18 -> 第 1 步产出 agt-006-voc-product-spec.md（人工闸口 1）'
            const rub = evaluateMatterOutcomeRubric({ text: raw })
            onPickTemplate(`【Outcome 5 类确定性交付验收】当前状态：${rub.overallStatus}（通过 ${String(rub.passedCount)}/5 项）。请对照 Exists/Content/Evidence/Failure/Exclusion 五项标准逐条核验交付物。`)
          }}>✅ Outcome 5类验收</button>
        <button type="button" className="text-button" aria-label="一键优化跨境提示词"
          onClick={() => {
            onPickTemplate(optimizeCrossBorderPrompt(draftText ?? ''))
          }}>✨ 一键优化提示词</button>
        <button type="button" className="text-button" aria-label="探测并注入工作区规则"
          onClick={() => {
            if (onProbeWorkspaceRules !== undefined) {
              onProbeWorkspaceRules()
            } else {
              onPickTemplate(buildWorkspaceRulesGuardrailBlock())
            }
          }}>📏 工作区规则注入</button>
        <button type="button" className="text-button" aria-label="生成Spec规格驱动契约"
          onClick={() => {
            const spec = buildCrossBorderSpecContract(draftText ?? '')
            onPickTemplate(spec.specMarkdown)
          }}>📋 Spec 规格契约</button>
        <button type="button" className="text-button" aria-label="执行Better Harness五维自检"
          onClick={() => {
            const raw = (draftText ?? '').trim() || '工作区 AGENTS.md 规则下，售价 $29.99 / 采购 ¥45 -> 第 1 步产出 spec.md（人工闸口 1）'
            const h = evaluateBetterHarnessAudit({ text: raw, hasWorkspace: true })
            onPickTemplate(`【Better Harness 五维可靠性自检】当前得分 ${String(h.score)}/100（等级：${h.grade}）。\n${raw}`)
          }}>🔍 Harness 五维自检</button>
        <button type="button" className="text-button" aria-label="启动Ultra Review三视角跨境评审"
          onClick={() => {
            const raw = (draftText ?? '').trim() || '售价 $29.99 / 采购 ¥45，针对买家夜间冲奶痛点设计的恒温便携调奶器五点描述'
            const rev = evaluateUltraReviewTriad({ text: raw })
            onPickTemplate(`【Ultra Review 三视角跨境评审】当前裁决：${rev.verdict}（通过 ${String(rev.passedLenses)}/3 视角）。\n${raw}`)
          }}>⚖️ Ultra Review 评审</button>
        <button type="button" className="text-button" aria-label="执行Dreams记忆整合与知识卡片提炼"
          onClick={() => {
            const raw = (draftText ?? '').trim() || '售价 $29.99 / 采购 ¥45 / 头程 ¥18，严禁使用 FDA approved 与 Best Seller'
            const dream = distillCrossBorderMemoryDream({ text: raw })
            onPickTemplate(dream.dreamSummaryMarkdown)
          }}>💤 Dreams 知识卡提炼</button>
        <button type="button" className="text-button" aria-label="启动Goal目标收敛模式"
          onClick={() => {
            const g = buildCrossBorderGoalConvergence(draftText ?? '')
            onPickTemplate(g.goalMarkdown)
          }}>🎯 Goal 目标收敛</button>
        <button type="button" className="text-button" aria-label="生成WakerFlow七要素业务流"
          onClick={() => {
            const wf = buildCrossBorderWakerFlow(draftText ?? '')
            onPickTemplate(wf.flowMarkdown)
          }}>🔄 WakerFlow 编排</button>
        <button type="button" className="text-button" aria-label="查看Insights六维效能与审计看板"
          onClick={() => {
            const ins = evaluateCrossBorderTeamInsights({ text: draftText ?? '' })
            onPickTemplate(ins.insightsMarkdown)
          }}>📈 Insights 效能看板</button>
        <button type="button" className="text-button" aria-label="核算Magpie本地用量与缓存账单"
          onClick={() => {
            const u = estimateSessionUsageLedger({ text: draftText ?? '' })
            onPickTemplate(u.usageMarkdown)
          }}>💰 用量与缓存账单</button>
      </div>
      : null}
    <div className="composer-site-category-row">
      <div className="composer-site-tabs" ref={tabsRef} role="tablist" aria-label="站点模板分类" onKeyDown={tabKeys}>
        {TEMPLATE_CATEGORIES.map((item) => <button type="button" key={item} role="tab" aria-selected={category === item}
          tabIndex={category === item ? 0 : -1} onClick={() => selectCategory(item)}>{item}</button>)}
      </div>
    </div>
    <div role="tabpanel" aria-label={`站点模板 ${category}`}>
      {category === '落地页'
        ? <ul className="composer-site-entries">
          {LANDING_TEMPLATES.map(([name, description]) => <li key={name} className="composer-site-entry">
            <span>{name}</span><small>· {description}</small><small className="composer-site-tag">原创占位</small>
            {onPickTemplate !== undefined
              ? <button type="button" className="text-button" aria-label={`使用模板 ${name}`}
                onClick={() => onPickTemplate(`请使用「${name}（${description}）」起步模板，为我设计并实现对应的完整网页。`)}>使用模板</button>
              : null}
          </li>)}
        </ul>
        : <p className="composer-site-note" role="status">「{category}」分类的模板内容尚未采集。</p>}
    </div>
    {catalog === undefined
      ? null
      : catalog.state === 'read'
        ? (catalog.entries.length === 0
          ? <p className="composer-site-note" role="status">起步模板目录为空。</p>
          : <div className="composer-site-catalog" aria-label="起步模板目录">
            {catalog.entries.map((entry) => <p key={entry.templateId} className="composer-site-entry">
              <span>{entry.name}</span><small>· {entry.source} · {entry.version}</small>
              {entry.prompt === null
                ? <small className="composer-site-tag">未携带提示词</small>
                : onPickTemplate !== undefined
                  ? <button type="button" className="text-button" aria-label={`选用目录模板 ${entry.name}`}
                    onClick={() => onPickTemplate(entry.prompt!)}>选用模板</button>
                  : null}
            </p>)}
          </div>)
        : <p className="composer-site-note" role="status">起步模板目录未接通（{catalog.reason}）。</p>}
  </section>
}

/** The goal/plan mode chip (QB5-01/02): the observed exit control is 关闭目标模式 / 关闭计划模式;
 *  goal and plan are mutually exclusive — activating one clears the other. When the
 *  `sessionPlanMode` slot of `GET /.sage/state` is present, its read/unavailable status is
 *  carried on the chip so the consumer reflects the authoritative projection. */
export function ComposerModeChip({ mode, planMode, onClose }: {
  readonly mode: 'goal' | 'plan'
  readonly planMode?: DesktopSessionPlanMode
  readonly onClose: () => void
}): ReactNode {
  const label = mode === 'goal' ? '目标' : '计划'
  const icon = mode === 'goal' ? 'bolt' : 'file'
  const statusNote = planMode === undefined ? null
    : planMode.state === 'read' ? (planMode.active ? '已同步' : planMode.pending ? '待同步' : '本地')
    : planMode.state === 'no-session' ? '无会话'
    : planMode.reason
  return <span className="composer-mode-chip" aria-label={`${label}模式已开启`}
    data-plan-mode-state={planMode?.state}>
    <Icon name={icon} size={12} />{label}
    {statusNote !== null ? <small className="composer-site-tag">{statusNote}</small> : null}
    <button type="button" aria-label={mode === 'goal' ? '关闭目标模式' : '关闭计划模式'} onClick={onClose}>×</button>
  </span>
}

/** The selected-skill chip: a local composer fact — nothing was posted, so the chip never
 *  claims the skill is attached to a request. */
export function ComposerSkillChip({ skill, onRemove }: {
  readonly skill: DesktopInputSkill
  readonly onRemove: () => void
}): ReactNode {
  return <span className="composer-mode-chip" aria-label={`已选技能 ${skill.name}`}>
    <Icon name="bolt" size={12} />{skill.name}
    <button type="button" aria-label={`移除技能 ${skill.name}`} onClick={onRemove}>×</button>
  </span>
}

export function ComposerPluginChip({ plugin, onRemove }: {
  readonly plugin: DesktopInputPlugin
  readonly onRemove: () => void
}): ReactNode {
  return <span className="composer-mode-chip" aria-label={`已选插件 ${plugin.identity}`}>
    <Icon name="grid" size={12} />{plugin.identity}
    <button type="button" aria-label={`移除插件 ${plugin.identity}`} onClick={onRemove}>×</button>
  </span>
}

/** The site chip (QB5-03): 展开站点模板 reopens the panel, 移除站点 removes the chip and the
 *  panel together — collapsing the panel alone always keeps the chip. */
export function ComposerSiteChip({ templatesOpen, onToggle, onRemove }: {
  readonly templatesOpen: boolean
  readonly onToggle: () => void
  readonly onRemove: () => void
}): ReactNode {
  return <span className="composer-context-chip site">
    <button type="button" aria-label="展开站点模板" aria-expanded={templatesOpen} onClick={onToggle}>
      <Icon name="globe" size={12} />站点
    </button>
    <button type="button" aria-label="移除站点" onClick={onRemove}>×</button>
  </span>
}

export function ComposerExpertChip({ expert, presetId, onRemove, onCreatePlan }: {
  readonly expert: { readonly id: string; readonly alias: string; readonly title: string }
  readonly presetId?: string
  readonly onRemove: () => void
  readonly onCreatePlan?: () => void
}): ReactNode {
  return <span className="composer-mode-chip" aria-label={`已选专家 ${expert.alias}`}>
    <Icon name="bolt" size={12} />{expert.alias} · {expert.title}
    {presetId !== undefined ? <small className="composer-site-tag">{presetId}</small> : null}
    {onCreatePlan !== undefined
      ? <button type="button" className="text-button" aria-label={`生成 ${expert.alias} 三步计划`} onClick={onCreatePlan}>+三步计划</button>
      : null}
    <button type="button" aria-label={`移除专家 ${expert.alias}`} onClick={onRemove}>×</button>
  </span>
}
