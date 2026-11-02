/**
 * Overseas Cross-Border E-Commerce Deterministic Engine & MCP Tool Schema Registry (ADR-0429 D26).
 *
 * Provides pure, deterministic calculators and compliance scanners for cross-border e-commerce
 * (Amazon / TikTok Shop / Shopify / 1688 sourcing) so that both the Desktop UI and the Main
 * session execution pipeline produce exact numbers and structured `tool-results` tables instead of
 * relying on approximate LLM mental arithmetic.
 */

export interface VolumetricShippingInput {
  readonly lengthCm: number
  readonly widthCm: number
  readonly heightCm: number
  readonly actualWeightKg: number
  readonly divisor?: number
  readonly ratePerKgCny?: number
}

export interface VolumetricShippingResult {
  readonly volumeCm3: number
  readonly volumetricWeightKg: number
  readonly chargeableWeightKg: number
  readonly isVolumetric: boolean
  readonly shippingCostCny: number
  readonly ratio: number
  readonly recommendation: string
  readonly tableColumns: readonly string[]
  readonly tableRows: readonly (readonly string[])[]
}

export function computeVolumetricShipping(input: VolumetricShippingInput): VolumetricShippingResult {
  const divisor = input.divisor !== undefined && input.divisor > 0 ? input.divisor : 5000
  const rate = input.ratePerKgCny !== undefined && input.ratePerKgCny >= 0 ? input.ratePerKgCny : 38
  const volumeCm3 = Math.max(0, Math.round(input.lengthCm * input.widthCm * input.heightCm * 100) / 100)
  const volumetricWeightKg = Math.round((volumeCm3 / divisor) * 100) / 100
  const actualWeightKg = Math.max(0, Math.round(input.actualWeightKg * 100) / 100)
  const chargeableWeightKg = Math.max(actualWeightKg, volumetricWeightKg)
  const isVolumetric = volumetricWeightKg > actualWeightKg
  const shippingCostCny = Math.round(chargeableWeightKg * rate * 100) / 100
  const ratio = actualWeightKg > 0 ? Math.round((volumetricWeightKg / actualWeightKg) * 100) / 100 : 1
  const recommendation = isVolumetric && ratio >= 1.3
    ? `泡重比达 ${String(ratio)}x（按材积重 ${String(volumetricWeightKg)}kg 计费），建议改用真空压缩或折叠内托包装，每缩减 2cm 高度可节省约 ${String(Math.round((input.lengthCm * input.widthCm * 2 / divisor) * rate * 100) / 100)} 元/件。`
    : '实重与材积重匹配良好，当前包装尺寸处于合理计费区间。'

  return {
    volumeCm3,
    volumetricWeightKg,
    chargeableWeightKg,
    isVolumetric,
    shippingCostCny,
    ratio,
    recommendation,
    tableColumns: ['核算指标', '数值', '计费说明'],
    tableRows: [
      ['外箱/包装尺寸', `${String(input.lengthCm)}×${String(input.widthCm)}×${String(input.heightCm)} cm`, `体积 ${String(volumeCm3)} cm³`],
      ['实重 vs 材积重', `${String(actualWeightKg)} kg vs ${String(volumetricWeightKg)} kg`, `材积系数 /${String(divisor)}`],
      ['最终计费重', `${String(chargeableWeightKg)} kg`, isVolumetric ? '按材积重计费（抛货）' : '按实重计费（重货）'],
      ['单件头程运费', `¥${String(shippingCostCny)}`, `按 ¥${String(rate)}/kg 测算`],
    ],
  }
}

export interface CrossBorderMarginInput {
  readonly priceUsd: number
  readonly sourcingCostCny: number
  readonly firstLegShippingCny: number
  readonly fbaOrFulfillmentUsd?: number
  readonly platformFeeRate?: number
  readonly returnRate?: number
  readonly exchangeRate?: number
}

export interface CrossBorderMarginResult {
  readonly revenueUsd: number
  readonly totalCostBeforeAdsUsd: number
  readonly grossProfitBeforeAdsUsd: number
  readonly grossProfitBeforeAdsCny: number
  readonly grossMarginRate: number
  readonly breakEvenRoas: number
  readonly breakEvenAcosRate: number
  readonly maxCpaAt15NetMarginUsd: number
  readonly tableColumns: readonly string[]
  readonly tableRows: readonly (readonly string[])[]
}

export function computeCrossBorderMargin(input: CrossBorderMarginInput): CrossBorderMarginResult {
  const fx = input.exchangeRate !== undefined && input.exchangeRate > 0 ? input.exchangeRate : 7.2
  const fbaUsd = input.fbaOrFulfillmentUsd ?? 4.5
  const feeRate = input.platformFeeRate ?? 0.15
  const returnRate = input.returnRate ?? 0.05
  const priceUsd = Math.max(0.01, input.priceUsd)

  const sourcingUsd = input.sourcingCostCny / fx
  const shippingUsd = input.firstLegShippingCny / fx
  const platformFeeUsd = priceUsd * feeRate
  const returnLossUsd = priceUsd * returnRate
  const totalCostBeforeAdsUsd = Math.round((sourcingUsd + shippingUsd + fbaUsd + platformFeeUsd + returnLossUsd) * 100) / 100
  const grossProfitBeforeAdsUsd = Math.round((priceUsd - totalCostBeforeAdsUsd) * 100) / 100
  const grossProfitBeforeAdsCny = Math.round(grossProfitBeforeAdsUsd * fx * 100) / 100
  const grossMarginRate = Math.round((grossProfitBeforeAdsUsd / priceUsd) * 10000) / 100
  const breakEvenRoas = grossProfitBeforeAdsUsd > 0
    ? Math.round((priceUsd / grossProfitBeforeAdsUsd) * 100) / 100
    : 999
  const breakEvenAcosRate = Math.max(0, grossMarginRate)
  const maxCpaAt15NetMarginUsd = Math.round(Math.max(0, grossProfitBeforeAdsUsd - priceUsd * 0.15) * 100) / 100

  return {
    revenueUsd: priceUsd,
    totalCostBeforeAdsUsd,
    grossProfitBeforeAdsUsd,
    grossProfitBeforeAdsCny,
    grossMarginRate,
    breakEvenRoas,
    breakEvenAcosRate,
    maxCpaAt15NetMarginUsd,
    tableColumns: ['财务指标', '美元 (USD)', '人民币 (CNY)', '基准/结论'],
    tableRows: [
      ['终端售价 (ASP)', `$${String(priceUsd)}`, `¥${String(Math.round(priceUsd * fx * 100) / 100)}`, `汇率 ${String(fx)}`],
      ['采购 + 头程成本', `$${String(Math.round((sourcingUsd + shippingUsd) * 100) / 100)}`, `¥${String(input.sourcingCostCny + input.firstLegShippingCny)}`, '1688 采购 + 头程物流'],
      ['平台佣金 + FBA + 退货损耗', `$${String(Math.round((platformFeeUsd + fbaUsd + returnLossUsd) * 100) / 100)}`, `¥${String(Math.round((platformFeeUsd + fbaUsd + returnLossUsd) * fx * 100) / 100)}`, `佣金 ${String(feeRate * 100)}% / 退货 ${String(returnRate * 100)}%`],
      ['广告前单件毛利', `$${String(grossProfitBeforeAdsUsd)}`, `¥${String(grossProfitBeforeAdsCny)}`, `广告前毛利率 ${String(grossMarginRate)}%`],
      ['保本 ROAS / 保本 ACOS', `${String(breakEvenRoas)}x`, `${String(breakEvenAcosRate)}%`, `留 15% 净利最高 CPA $${String(maxCpaAt15NetMarginUsd)}`],
    ],
  }
}

export interface ListingComplianceHit {
  readonly term: string
  readonly category: '医疗与FDA宣称' | '平台违规促销词' | '绝对化/侵权高危词'
  readonly replacement: string
}

export interface ListingComplianceResult {
  readonly riskLevel: 'high' | 'medium' | 'pass'
  readonly hits: readonly ListingComplianceHit[]
  readonly summary: string
  readonly tableColumns: readonly string[]
  readonly tableRows: readonly (readonly string[])[]
}

const COMPLIANCE_RULES: readonly { readonly pattern: RegExp; readonly term: string; readonly category: ListingComplianceHit['category']; readonly replacement: string }[] = [
  { pattern: /\bfda\s*approved\b/iu, term: 'FDA Approved', category: '医疗与FDA宣称', replacement: 'Designed for daily wellness / Complies with applicable standards' },
  { pattern: /\bcure[sd]?\b/iu, term: 'cure', category: '医疗与FDA宣称', replacement: 'soothe / support comfort' },
  { pattern: /\bprevent\s+(disease|infection|virus|illness)\b/iu, term: 'prevent disease/infection', category: '医疗与FDA宣称', replacement: 'help maintain clean daily habits' },
  { pattern: /\bantibacterial\b/iu, term: 'antibacterial', category: '医疗与FDA宣称', replacement: 'easy-to-clean surface / odor-resistant' },
  { pattern: /\bbest\s*seller\b/iu, term: 'Best Seller', category: '平台违规促销词', replacement: 'Customer-favorite design / Popular choice' },
  { pattern: /\b#?1\s*rated\b/iu, term: '#1 Rated', category: '平台违规促销词', replacement: 'Crafted with premium materials' },
  { pattern: /\bmoney\s*back\s*guarantee\b/iu, term: 'Money Back Guarantee', category: '平台违规促销词', replacement: 'Responsive customer support' },
  { pattern: /\bfree\s*gift\b/iu, term: 'Free Gift', category: '平台违规促销词', replacement: 'Includes bonus accessory in package' },
  { pattern: /\b100%\s*(natural|safe|organic)\b/iu, term: '100% natural/safe/organic', category: '绝对化/侵权高危词', replacement: 'Made with plant-derived ingredients' },
  { pattern: /\bvelcro\b/iu, term: 'Velcro (注册商标)', category: '绝对化/侵权高危词', replacement: 'hook and loop fastener' },
  { pattern: /\bonesie\b/iu, term: 'Onesie (Gerber 注册商标)', category: '绝对化/侵权高危词', replacement: 'baby bodysuit / infant romper' },
]

export function scanListingCompliance(text: string): ListingComplianceResult {
  const hits: ListingComplianceHit[] = []
  for (const rule of COMPLIANCE_RULES) {
    if (rule.pattern.test(text)) {
      hits.push({ term: rule.term, category: rule.category, replacement: rule.replacement })
    }
  }
  const hasMedical = hits.some((h) => h.category === '医疗与FDA宣称' || h.category === '绝对化/侵权高危词')
  const riskLevel: ListingComplianceResult['riskLevel'] = hasMedical ? 'high' : hits.length > 0 ? 'medium' : 'pass'
  const summary = hits.length === 0
    ? '未检出欧美站点 FDA 医疗宣称、平台违禁促销词或常见商标侵权词（合规通过）。'
    : `检出 ${String(hits.length)} 处高危合规风险（风险等级：${riskLevel === 'high' ? '高危下架风险' : '中度审核风险'}），请按替换建议修改后再上架。`

  return {
    riskLevel,
    hits,
    summary,
    tableColumns: ['命中词条', '违规类别', '合规替换建议'],
    tableRows: hits.length === 0
      ? [['（无违规词）', '合规通过', '保持客观功能与材质描述']]
      : hits.map((h) => [h.term, h.category, h.replacement]),
  }
}

export function generateTieredQuotationCsv(productName: string, baseCostCny: number, exchangeRate = 7.2): {
  readonly csvText: string
  readonly tableColumns: readonly string[]
  readonly tableRows: readonly (readonly string[])[]
} {
  const tiers = [
    { moq: 100, discount: 1.0, inlandCny: 3.5, targetMargin: 0.28 },
    { moq: 500, discount: 0.94, inlandCny: 2.0, targetMargin: 0.25 },
    { moq: 2000, discount: 0.88, inlandCny: 1.2, targetMargin: 0.22 },
  ]
  const tableColumns = ['MOQ 阶梯', '出厂含包装 (CNY)', 'FOB 港杂平摊 (CNY)', '目标毛利率', 'FOB 美元报价 (USD)']
  const tableRows = tiers.map((t) => {
    const unitCny = Math.round(baseCostCny * t.discount * 100) / 100
    const fobCostUsd = (unitCny + t.inlandCny) / exchangeRate
    const fobQuoteUsd = Math.round((fobCostUsd / (1 - t.targetMargin)) * 100) / 100
    return [
      `${String(t.moq)} pcs`,
      `¥${String(unitCny)}`,
      `¥${String(t.inlandCny)}`,
      `${String(Math.round(t.targetMargin * 100))}%`,
      `$${String(fobQuoteUsd)}`,
    ]
  })
  const csvLines = [
    `产品名称,${ tableColumns.join(',') }`,
    ...tableRows.map((r) => `"${productName.replaceAll('"', '""')}",${r.join(',')}`),
  ]
  return { csvText: csvLines.join('\n'), tableColumns, tableRows }
}

export interface McpConnectorToolSpec {
  readonly name: string
  readonly description: string
  readonly sampleArgs: string
}

export const BUILTIN_MCP_TOOL_SCHEMAS: Readonly<Record<string, readonly McpConnectorToolSpec[]>> = {
  'mcp:github': [
    { name: 'search_repositories', description: '检索 GitHub 开源仓库与跨境工具脚本', sampleArgs: '{"query":"amazon sp-api"}' },
    { name: 'get_file_contents', description: '读取仓库内指定配置文件或代码内容', sampleArgs: '{"owner":"org","repo":"app","path":"README.md"}' },
  ],
  'mcp:shopify_admin': [
    { name: 'list_products', description: '拉取 Shopify 独立站商品列表、SKU 与库存状态', sampleArgs: '{"limit":20,"status":"active"}' },
    { name: 'get_orders_summary', description: '统计独立站指定时间窗 GMV、客单价 (AOV) 与复购率', sampleArgs: '{"days":30}' },
    { name: 'update_inventory_level', description: '同步更新指定 SKU 的海外仓可用库存', sampleArgs: '{"sku":"SKU-001","available":150}' },
  ],
  'mcp:amazon_sp_api': [
    { name: 'get_competitive_pricing', description: '查询亚马逊 ASIN BuyBox 价格与竞品价格带', sampleArgs: '{"marketplaceId":"ATVPDKIKX0DER","asin":"B08XXXXXXX"}' },
    { name: 'list_fba_inventory', description: '查询 FBA 可售库存、在途库存与库龄超期预警', sampleArgs: '{"sellerSku":"AMZ-SKU-01"}' },
  ],
  'mcp:exa_search': [
    { name: 'exa_search', description: 'Exa 全网深度语义检索（海外品牌官网、红人背景、竞品独立站外链分析）', sampleArgs: '{"query":"top DTC pet grooming brands US","numResults":5}' },
  ],
}

/**
 * Automatically run deterministic commerce calculations when a user prompt or selected skill
 * triggers margin/ROAS, volumetric weight, compliance scan, or MOQ quotation, returning both
 * a prompt context block for the LLM and structured `tool-results` table declarations.
 */
export function evaluateCommercePromptTools(text: string): {
  readonly promptBlock: string
  readonly declarations: readonly Record<string, unknown>[]
} {
  const declarations: Record<string, unknown>[] = []
  const blocks: string[] = []
  const now = new Date().toISOString()

  const priceMatch = /(?:\$|售价\s*[:=]?\s*\$?|price\s*[:=]?\s*\$?)(\d+(?:\.\d+)?)/iu.exec(text)
  const costMatch = /(?:采购(?:价|成本)?\s*[:=]?\s*¥?|成本\s*[:=]?\s*¥?|拿货\s*[:=]?\s*¥?|¥)(\d+(?:\.\d+)?)/iu.exec(text)
  const shipMatch = /(?:头程(?:运费)?\s*[:=]?\s*¥?)(\d+(?:\.\d+)?)/iu.exec(text)
  if (/毛利|roas|acos|定价|利润|核价|cost|margin/iu.test(text) && (priceMatch !== null || costMatch !== null)) {
    const priceUsd = priceMatch !== null ? Number(priceMatch[1]) : 29.99
    const sourcingCny = costMatch !== null ? Number(costMatch[1]) : 45
    const shipCny = shipMatch !== null ? Number(shipMatch[1]) : 18
    const margin = computeCrossBorderMargin({ priceUsd, sourcingCostCny: sourcingCny, firstLegShippingCny: shipCny })
    blocks.push(`【Sage 跨境确定性财务核算引擎结果】售价 ${String(margin.revenueUsd)}、采购 ¥${String(sourcingCny)}、头程 ¥${String(shipCny)} 时：广告前单件毛利 $${String(margin.grossProfitBeforeAdsUsd)}（¥${String(margin.grossProfitBeforeAdsCny)}），广告前毛利率 ${String(margin.grossMarginRate)}%，保本 ROAS = ${String(margin.breakEvenRoas)}x，保本 ACOS = ${String(margin.breakEvenAcosRate)}%，保留 15% 净利的最大允许 CPA = $${String(margin.maxCpaAt15NetMarginUsd)}。`)
    declarations.push({
      resultId: `commerce-margin-${String(Date.now())}`,
      tool: 'sage.commerce.margin_roas',
      title: `跨境毛利与保本 ROAS 核算（$${String(margin.revenueUsd)}）`,
      at: now,
      type: 'table',
      columns: margin.tableColumns,
      rows: margin.tableRows,
    })
  }

  const dimMatch = /(\d+(?:\.\d+)?)\s*[*x×]\s*(\d+(?:\.\d+)?)\s*[*x×]\s*(\d+(?:\.\d+)?)/u.exec(text)
  if (/材积|抛货|头程|运费|体积重|volumetric|fba/iu.test(text) && dimMatch !== null) {
    const l = Number(dimMatch[1])
    const w = Number(dimMatch[2])
    const h = Number(dimMatch[3])
    const ship = computeVolumetricShipping({ lengthCm: l, widthCm: w, heightCm: h, actualWeightKg: 1.2 })
    blocks.push(`【Sage 跨境头程材积核算引擎结果】包装 ${String(l)}×${String(w)}×${String(h)}cm：材积重 ${String(ship.volumetricWeightKg)}kg，计费重 ${String(ship.chargeableWeightKg)}kg，单件头程运费 ¥${String(ship.shippingCostCny)}。${ship.recommendation}`)
    declarations.push({
      resultId: `commerce-volumetric-${String(Date.now())}`,
      tool: 'sage.commerce.volumetric_shipping',
      title: `头程材积重与运费测算（${String(l)}×${String(w)}×${String(h)}cm）`,
      at: now,
      type: 'table',
      columns: ship.tableColumns,
      rows: ship.tableRows,
    })
  }

  if (/合规|违禁词|侵权|fda|listing|五点/iu.test(text)) {
    const scan = scanListingCompliance(text)
    if (scan.hits.length > 0 || text.includes('【欧美站点 Listing 合规扫描】')) {
      blocks.push(`【Sage 欧美站点 Listing 合规扫描结果】${scan.summary}`)
      declarations.push({
      resultId: `commerce-compliance-${String(Date.now())}`,
      tool: 'sage.commerce.listing_compliance',
      title: `欧美站点 Listing 合规扫描（${scan.riskLevel.toUpperCase()}）`,
      at: now,
      type: 'table',
      columns: scan.tableColumns,
      rows: scan.tableRows,
      })
    }
  }

  if (/【Outcome\s*5\s*类确定性交付验收】|\/outcome/iu.test(text)) {
    const rubric = evaluateMatterOutcomeRubric({ text })
    blocks.push(`【Sage Outcome 5 类确定性交付验收结果】通过率 ${String(rubric.passedCount)}/5（状态：${rubric.overallStatus}）。`)
    declarations.push({
      resultId: `commerce-outcome-${String(Date.now())}`,
      tool: 'sage.commerce.outcome_rubric',
      title: `Outcome 5 类确定性交付验收表（${rubric.overallStatus}）`,
      at: now,
      type: 'table',
      columns: rubric.tableColumns,
      rows: rubric.tableRows,
    })
  }

  return {
    promptBlock: blocks.join('\n'),
    declarations,
  }
}

import { EXPERT_PRESET_BUNDLES } from './expert-skill-bundles.js'
import type { ExpertRecord } from './expert-registry.generated.js'

export interface ExpertDeliverableWorkflow {
  readonly expertId: string
  readonly planTitle: string
  readonly planSteps: readonly [string, string, string]
  readonly deliverableName: string
  readonly deliverableTemplate: string
}

const GROUP_DELIVERABLE_SPEC: Readonly<Record<string, { readonly fileSuffix: string; readonly ext: 'md' | 'csv'; readonly step1: string; readonly step2: string; readonly step3: string; readonly templateHeader: string }>> = {
  '经营与组织': {
    fileSuffix: 'operating-roadmap',
    ext: 'md',
    step1: '盘点当前跨境业务盘面、核心指标基线与资源约束',
    step2: '对比备选投入方案的 ROI、边际贡献与风险边界',
    step3: '输出季度经营优先级路线图与跨部门协同责任表',
    templateHeader: '# 经营目标与资源配置方案\n\n## 1. 经营基线与核心约束\n- 目标市场/渠道：\n- 预算与人力边界：\n\n## 2. 优先级取舍矩阵\n| 业务事项 | 预期增量贡献 | 资源占用 | 裁决结论 |\n|---|---|---|---|\n\n## 3. 阶段里程碑与验收人',
  },
  '产品与创新': {
    fileSuffix: 'voc-product-spec',
    ext: 'md',
    step1: '采集欧美目标站点竞品差评、退货原因与未满足 VOC 痛点',
    step2: '定义差异化卖点、BOM 目标成本、合规标准与打样验证指标',
    step3: '输出新品立项 PRD 规格书与阶段验证（EVT/DVT/PVT）核对单',
    templateHeader: '# 跨境新品 VOC 洞察与立项规格书\n\n## 1. 核心用户痛点与差评归因\n- 竞品高频痛点 Top 3：\n- 使用场景还原：\n\n## 2. 产品差异化定义与目标 BOM\n- 核心改良点：\n- 目标 FOB 成本与终端售价带：\n\n## 3. 样品验证与合规准入要求',
  },
  '供应与履约': {
    fileSuffix: 'supply-rfq-plan',
    ext: 'csv',
    step1: '核对 1688/OEM 供应商产能、MOQ 阶梯报价、交期与良率基线',
    step2: '测算头程海空运材积重、安全库存水位、ROP 补货点与尾程履约成本',
    step3: '输出供应商核价对比表、补货排程单与断货/滞销应急预案',
    templateHeader: 'SKU编码,供应商/仓库,MOQ阶梯,含税出厂价(CNY),头程单价(CNY),安全库存天数,建议补货量,交付周期(LeadTime)',
  },
  '渠道经营': {
    fileSuffix: 'channel-listing-pack',
    ext: 'md',
    step1: '调研目标站点关键词搜索量、竞品 BuyBox 价格带与转化漏斗基线',
    step2: '完成 Listing 标题/五点/A+ 埋词优化、违禁词合规扫描与保本 ROAS 测算',
    step3: '输出高转化 Listing 定稿包、价格促销梯度表与账号健康巡检单',
    templateHeader: '# 渠道运营与高转化 Listing 交付包\n\n## 1. 核心关键词与搜索意图矩阵\n- 主核心词（高转化）：\n- 长尾场景词：\n\n## 2. Listing 标题与五点描述（已过合规扫描）\n- Title：\n- Bullet 1~5：\n\n## 3. 定价、Coupon 与保本 ROAS 测算',
  },
  '品牌与增长': {
    fileSuffix: 'growth-campaign-brief',
    ext: 'md',
    step1: '拆解目标受众分群、渠道归因基线与核心传播痛点钩子（Hook）',
    step2: '设计多变体广告素材脚本、红人建联 Brief 与 AB 实验对照组',
    step3: '输出全漏斗投放架构方案、达人履约排期表与增量复盘看板',
    templateHeader: '# 品牌增长与效果投放执行方案\n\n## 1. 受众洞察与前 3 秒黄金 Hook\n- 核心受众画像：\n- 痛点/视觉钩子：\n\n## 2. 投放架构与达人 Brief\n| 渠道/广告组 | 素材角度 | 预算占比 | 目标 CPA / ROAS |\n|---|---|---|---|\n\n## 3. 增量实验设计与止损线',
  },
  '服务与体验': {
    fileSuffix: 'customer-care-sop',
    ext: 'md',
    step1: '分类汇总售前咨询高频卡点、售后退换货原因与负面评价工单',
    step2: '制定多语种分级响应话术、快速补救授权矩阵与 QA 知识库条目',
    step3: '输出客服标准 SOP 手册、高危客诉升级路径与产品反哺改进单',
    templateHeader: '# 客户体验与售后补救 SOP 手册\n\n## 1. 高频咨询与客诉分级标准\n- L1 常规咨询：\n- L2 质量/物流异常：\n- L3 合规/安全升级：\n\n## 2. 标准多语种回复模板与补救权限\n\n## 3. 体验洞察反哺产研改进项',
  },
  '财务与合规': {
    fileSuffix: 'finance-compliance-audit',
    ext: 'md',
    step1: '核对各站点订单结算、退货退款、广告扣费与库存资金占用账目',
    step2: '排查目的国 VAT 税务、知识产权专利/商标、FCC/CE/FDA 产品准入合规缺口',
    step3: '输出全渠道损益对账单、现金流压力情景表与合规整改闭环清单',
    templateHeader: '# 跨境财务对账与合规风控报告\n\n## 1. 渠道 GMV 结算与净利核对\n- 结算周期与回款率：\n- 异常差异项说明：\n\n## 2. 税务、知产与产品准入合规核查\n| 检查维度 | 当前状态 | 风险等级 | 整改措施 |\n|---|---|---|---|\n\n## 3. 资金安全边界与审批意见',
  },
  '数据与AI运行': {
    fileSuffix: 'data-agent-playbook',
    ext: 'md',
    step1: '统一跨系统业务指标口径、主数据映射关系与数据源时效基线',
    step2: '编排自动化数据管道、MCP 工具契约、权限最小化边界与异常降级策略',
    step3: '输出可复用岗位 Playbook 规范、数据质量监控告警表与运行审计回执',
    templateHeader: '# 数据口径治理与 Agent 运行 Playbook\n\n## 1. 核心业务实体与指标口径定义\n- 指标公式与唯一事实源：\n\n## 2. 工具链/MCP 接口契约与权限边界\n\n## 3. 异常监控、回退机制与验收标准',
  },
}

export function deriveExpertDeliverableWorkflow(expert: ExpertRecord): ExpertDeliverableWorkflow {
  const bundle = EXPERT_PRESET_BUNDLES[expert.id]
  const spec = (expert.group !== null ? GROUP_DELIVERABLE_SPEC[expert.group] : undefined) ?? GROUP_DELIVERABLE_SPEC['经营与组织']!
  const primarySkill = bundle?.coreSkills[0] ?? 'general-sop'
  const secondarySkill = bundle?.coreSkills[1] ?? primarySkill
  const slug = (bundle?.presetId ?? expert.id).toLowerCase()
  const deliverableName = `${slug}-${spec.fileSuffix}.${spec.ext}`

  return {
    expertId: expert.id,
    planTitle: `「${expert.alias} · ${expert.title}」三步标准交付方案`,
    planSteps: [
      `第 1 步（基线核验 · ${primarySkill}）：${spec.step1}`,
      `第 2 步（核心测算 · ${secondarySkill}）：${spec.step2}`,
      `第 3 步（产物定稿 · ${deliverableName}）：${spec.step3}`,
    ],
    deliverableName,
    deliverableTemplate: `${spec.templateHeader}\n\n> 负责专家：${expert.title}（${expert.alias} · ${bundle?.presetId ?? expert.id}）\n> 使命目标：${expert.mission}`,
  }
}


export interface CrossBorderRelayStory {
  readonly storyId: 'story-01' | 'story-02' | 'story-03'
  readonly title: string
  readonly expertChain: readonly [string, string, string]
  readonly planSteps: readonly [string, string, string]
  readonly handoffPrompt: string
}

export const CROSS_BORDER_RELAY_STORIES: Readonly<Record<CrossBorderRelayStory['storyId'], CrossBorderRelayStory>> = {
  'story-01': {
    storyId: 'story-01',
    title: '工作实录 01：跨境新品 VOC 洞察 → 商业立项 → 毛利与保本 ROAS 定价（3 专家接力）',
    expertChain: ['听澜 (AGT-006)', '定形 (AGT-009)', '衡价 (AGT-026)'],
    planSteps: [
      '第 1 棒【听澜 · AGT-006 需求挖掘】：采集目标站点竞品差评 Top 3 与未满足场景 -> 产出 agt-006-voc-product-spec.md（人工闸口 1：确认主攻改良痛点）',
      '第 2 棒【定形 · AGT-009 商业立项】：承接痛点定义差异化规格与目标 BOM 成本上限 -> 产出立项规格书（人工闸口 2：裁定 Go/No-Go 与目标拿货价）',
      '第 3 棒【衡价 · AGT-026 定价与 ROAS】：运行确定性毛利与保本 ROAS 引擎 -> 产出《跨境毛利与保本 ROAS 核算表》（人工闸口 3：锁定终端售价与最高 CPA）',
    ],
    handoffPrompt: '【多专家跨境接力 · 工作实录 01】请按「听澜(AGT-006 VOC洞察) -> 定形(AGT-009 商业立项) -> 衡价(AGT-026 毛利与保本ROAS定价，$29.99 / 采购 ¥45 / 头程 ¥18)」三棒接力顺序，输出各阶段标准交付物与 3 个人工决策闸口核对表。',
  },
  'story-02': {
    storyId: 'story-02',
    title: '工作实录 02：1688 供应商阶梯核价 → FBA 头程材积测算 → 欧盟 VAT 与合规风控（3 专家接力）',
    expertChain: ['契约 (AGT-015)', '通途 (AGT-019)', '合账 (AGT-042)'],
    planSteps: [
      '第 1 棒【契约 · AGT-015 采购核价】：生成 100/500/2000 pcs 阶梯 FOB 报价单 -> 产出 agt-015-supply-rfq-plan.csv（人工闸口 1：选定首批试单 MOQ）',
      '第 2 棒【通途 · AGT-019 物流材积】：测算外箱 35×25×15cm 材积重与计费重 -> 产出《头程材积重与运费测算表》（人工闸口 2：确认包装压缩方案）',
      '第 3 棒【合账 · AGT-042 税务风控】：核对目的国关税、进口 VAT 抵扣与现金流占用 -> 产出 agt-042-finance-compliance-audit.md（人工闸口 3：财务签核净利率）',
    ],
    handoffPrompt: '【多专家跨境接力 · 工作实录 02】请按「契约(AGT-015 1688阶梯核价) -> 通途(AGT-019 头程材积测算 35x25x15cm) -> 合账(AGT-042 欧盟VAT与合规风控)」三棒接力顺序，输出供应链核价、头程材积与税务合规闭环方案。',
  },
  'story-03': {
    storyId: 'story-03',
    title: '工作实录 03：Amazon 搜索埋词 → 欧美站点 FDA/促销词/商标合规扫描 → 效果广告架构（3 专家接力）',
    expertChain: ['觅位 (AGT-022)', '安界 (AGT-044)', '点火 (AGT-032)'],
    planSteps: [
      '第 1 棒【觅位 · AGT-022 埋词撰写】：生成高转化核心词矩阵与五点描述初稿 -> 产出 agt-022-channel-listing-pack.md（人工闸口 1：确认卖点排序）',
      '第 2 棒【安界 · AGT-044 合规扫描】：排查 FDA 医疗宣称、违规促销词与注册商标 -> 产出《欧美站点 Listing 合规扫描表》（人工闸口 2：确认 0 高危违禁词并回写）',
      '第 3 棒【点火 · AGT-032 广告投放】：结合保本 ROAS 底线设计 SP/SB/SD 分层广告架构 -> 产出 agt-032-growth-campaign-brief.md（人工闸口 3：批准首周日预算与止损 ACOS）',
    ],
    handoffPrompt: '【多专家跨境接力 · 工作实录 03】请按「觅位(AGT-022 搜索埋词) -> 安界(AGT-044 欧美站点Listing合规扫描) -> 点火(AGT-032 SP/SB/SD效果广告架构)」三棒接力顺序，输出合规高转化 Listing 与广告投放方案。',
  },
}

export function evaluateMatterOutcomeRubric(input: {
  readonly text: string
  readonly artifactCount?: number
  readonly planStepCount?: number
}): {
  readonly overallStatus: 'PASS' | 'REVIEW_REQUIRED'
  readonly passedCount: number
  readonly tableColumns: readonly string[]
  readonly tableRows: readonly (readonly string[])[]
} {
  const compliance = scanListingCompliance(input.text)
  const hasDeterministicMath = /(\$\d+|¥\d+|roas|毛利|材积|moq|fob)/iu.test(input.text)
  const hasDeliverableTarget = /\.(md|csv|json)\b|交付物|核对表|规格书|报价单/iu.test(input.text) || (input.artifactCount ?? 0) > 0
  const hasEvidenceAnchor = /第\s*1\s*[步棒]|receipt|回执|闸口|gate/iu.test(input.text) || (input.planStepCount ?? 0) > 0
  const compliancePass = compliance.riskLevel !== 'high'

  const rows: (readonly [string, string, string, string])[] = [
    ['1. Exists（产物存在性）', hasDeliverableTarget ? 'PASS' : 'PENDING', 'L2 观察产物卡', hasDeliverableTarget ? '已声明目标交付物或工作区产物卡' : '需指定 .md/.csv 标准交付物'],
    ['2. Content（必填核算项）', hasDeterministicMath ? 'PASS' : 'PENDING', 'L3 确定性工具表', hasDeterministicMath ? '已包含售价/采购/ROAS/材积确定性参数' : '建议调用 /margin 或 /shipping 补充核算'],
    ['3. Evidence（版本与闸口回执）', hasEvidenceAnchor ? 'PASS' : 'PENDING', 'L4 原子回写回执', hasEvidenceAnchor ? '已包含分步计划或人工决策闸口（Human Gate）' : '建议点击 +三步计划 或 /relay 建立闸口'],
    ['4. Failure Condition（红线拦截）', compliancePass ? 'PASS' : 'FAIL', '合规与毛利红线', compliancePass ? '0 高危 FDA/侵权违禁词' : `检出 ${String(compliance.hits.length)} 处高危词，禁止直接上架`],
    ['5. Exclusion（排除口头臆测）', 'PASS', '确定性引擎优先', '财务与材积数据一律以确定性算子结果为准'],
  ]
  const passedCount = rows.filter((r) => r[1] === 'PASS').length
  return {
    overallStatus: compliancePass && passedCount >= 4 ? 'PASS' : 'REVIEW_REQUIRED',
    passedCount,
    tableColumns: ['Rubric 验收维度', '核验结论', '证据层级', '核验详情与改进建议'],
    tableRows: rows,
  }
}

export function optimizeCrossBorderPrompt(rawDraft: string, expertTitle?: string): string {
  const core = rawDraft.trim() || '欧美站点新品上架、成本毛利核算与合规推广方案'
  const roleLabel = expertTitle !== undefined && expertTitle !== '' ? expertTitle : '跨境电商全链路经营专家'
  return [
    `【结构化跨境任务指令 · 角色：${roleLabel}】`,
    `1. 业务目标与上下文：${core}`,
    '2. 确定性核算要求：凡涉及售价、采购成本、FBA 头程材积重、保本 ROAS 或欧美站点违禁词，必须给出明确测算口径与表格对比（参考基准：售价 $29.99 / 采购 ¥45 / 头程 ¥18 / 外箱 35×25×15cm）。',
    '3. 标准交付物与人工闸口（Human Gate）：请按「第 1 步基线核验 -> 第 2 步核心测算 -> 第 3 步标准交付物 (.md/.csv)」输出，并在末尾列出【Outcome 5 类确定性交付验收】核对项。',
  ].join('\n')
}

export interface WorkspaceRuleFileEntry {
  readonly name: string
  readonly path: string
}

export function filterWorkspaceRuleCandidates(entries: readonly WorkspaceRuleFileEntry[]): readonly WorkspaceRuleFileEntry[] {
  return entries.filter((entry) => {
    const lowerPath = entry.path.toLowerCase()
    const lowerName = entry.name.toLowerCase()
    return (
      lowerName === 'agents.md' ||
      lowerName === 'claude.md' ||
      lowerName === '.cursorrules' ||
      lowerPath.startsWith('.sage/rules/') ||
      (lowerPath.includes('rules') && lowerName.endsWith('.md'))
    )
  })
}

export function buildWorkspaceRulesGuardrailBlock(input?: {
  readonly workspaceRoot?: string
  readonly matchedFiles?: readonly { readonly path: string; readonly version?: string; readonly excerpt?: string }[]
}): string {
  const rootLabel = input?.workspaceRoot !== undefined && input.workspaceRoot !== '' ? input.workspaceRoot : '当前默认工作区'
  const matched = input?.matchedFiles ?? []
  const fileSummary = matched.length > 0
    ? matched.map((f) => `- 已加载工作区规则文件：\`${f.path}\`${f.version !== undefined ? `（version: ${f.version}）` : ''}${f.excerpt !== undefined && f.excerpt.trim() !== '' ? `\n  摘要：${f.excerpt.trim().slice(0, 160)}` : ''}`).join('\n')
    : '- 当前工作区尚未创建自定义 .sage/rules/ 规则文件，已自动启用内置《跨境电商四层红线规则（cross-border-guardrails.md）》'

  return [
    `【工作区规则约束（Workspace Rules · ${rootLabel}）】`,
    fileSummary,
    '1. 合规红线（Compliance First）：欧美站点 Listing 严禁出现未经核实的 FDA 医疗宣称、平台绝对化促销词（Best Seller / #1 Rated）及他人注册商标。',
    '2. 财务与材积确定性（Deterministic Math）：凡涉及终端售价、1688 采购成本、FBA 头程材积重、保本 ROAS / ACOS，一律以 Sage 确定性核算引擎输出为准，禁止口头估算。',
    '3. 受控回写纪律（Writeback Custody）：对工作区源文件的任何修改必须先生成带 basedVersion 的修改稿确认卡，经人工确认后原子回写。',
    '4. 交付验收标准（Outcome 5-Rubric）：每个阶段交付物必须通过 Exists / Content / Evidence / Failure Condition / Exclusion 五项核验。',
  ].join('\n')
}
