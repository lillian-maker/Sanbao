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

  if (/毛利|roas|acos|定价|利润|核价|cost|margin/iu.test(text)) {
    const priceMatch = /(?:\$|售价|price\s*[:=]?\s*)(\d+(?:\.\d+)?)/iu.exec(text)
    const costMatch = /(?:采购|成本|拿货|cost\s*[:=]?\s*)¥?(\d+(?:\.\d+)?)/iu.exec(text)
    const priceUsd = priceMatch !== null ? Number(priceMatch[1]) : 29.99
    const sourcingCny = costMatch !== null ? Number(costMatch[1]) : 45
    const margin = computeCrossBorderMargin({ priceUsd, sourcingCostCny: sourcingCny, firstLegShippingCny: 18 })
    blocks.push(`【Sage 跨境确定性财务核算引擎结果】售价 $${String(margin.revenueUsd)}、采购 ¥${String(sourcingCny)}、头程 ¥18 时：广告前单件毛利 $${String(margin.grossProfitBeforeAdsUsd)}（¥${String(margin.grossProfitBeforeAdsCny)}），广告前毛利率 ${String(margin.grossMarginRate)}%，保本 ROAS = ${String(margin.breakEvenRoas)}x，保本 ACOS = ${String(margin.breakEvenAcosRate)}%，保留 15% 净利的最大允许 CPA = $${String(margin.maxCpaAt15NetMarginUsd)}。`)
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

  if (/材积|抛货|头程|运费|体积重|volumetric|fba/iu.test(text)) {
    const dimMatch = /(\d+(?:\.\d+)?)\s*[*x×]\s*(\d+(?:\.\d+)?)\s*[*x×]\s*(\d+(?:\.\d+)?)/u.exec(text)
    const l = dimMatch !== null ? Number(dimMatch[1]) : 35
    const w = dimMatch !== null ? Number(dimMatch[2]) : 25
    const h = dimMatch !== null ? Number(dimMatch[3]) : 15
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

  return {
    promptBlock: blocks.join('\n'),
    declarations,
  }
}
