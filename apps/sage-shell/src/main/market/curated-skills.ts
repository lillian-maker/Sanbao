/**
 * PM05 (ADR-0532): Main-owned built-in curated skills catalog (keeps zero `main -> desktop`
 * reverse dependency while providing offline-ready SKILL.md payloads for `sage-curated-skills`).
 */
export interface CuratedMarketSkillRecord {
  readonly id: string
  readonly displayName: string
  readonly summary: string
  readonly category: string
  readonly author: string
  readonly version: string
  readonly files: readonly { readonly path: string; readonly content: string }[]
}

function skillMd(id: string, title: string, summary: string, steps: readonly string[]): readonly { readonly path: string; readonly content: string }[] {
  return [{
    path: 'SKILL.md',
    content: `---\nname: ${id}\ndisplayName: ${title}\ndescription: ${summary}\n---\n\n# ${title}\n\n${summary}\n\n## 执行步骤\n${steps.map((s, i) => `${String(i + 1)}. ${s}`).join('\n')}\n`,
  }]
}

export const CURATED_MARKET_SKILLS: readonly CuratedMarketSkillRecord[] = Object.freeze([
  {
    id: 'deep-research',
    displayName: '深入研究',
    summary: '围绕业务与竞品主题多源取证、交叉验证并输出带引用的结构化研究报告。',
    category: '知识研究',
    author: 'Sage 精选',
    version: '1.0.0',
    files: skillMd('deep-research', '深入研究', '多源取证与带引用研究报告。', ['界定研究范围与关键假设', '收集并交叉核对权威来源', '输出带引用的结论与行动建议']),
  },
  {
    id: 'data-analyst-q',
    displayName: '数据分析师',
    summary: '把店铺销量、广告 ACOS、退货与利润明细整理为可核对指标与帕累托归因表。',
    category: '数据分析',
    author: 'Sage 精选',
    version: '1.0.0',
    files: skillMd('data-analyst-q', '数据分析师', '经营指标与归因分析。', ['校验口径与缺失字段', '计算核心转化、毛利与异常波动', '输出杠杆整改优先级']),
  },
  {
    id: 'image-to-excel',
    displayName: '图片转表格',
    summary: '将报价单、装箱单与竞品参数截图抽取为列对齐的 CSV/表格结构。',
    category: '效率提升',
    author: 'Sage 精选',
    version: '1.0.0',
    files: skillMd('image-to-excel', '图片转表格', '截图表格结构化抽取。', ['识别表头与单位口径', '逐行核对数值列对齐', '输出标准 CSV 与不确定项标记']),
  },
  {
    id: 'doc-ocr-parse',
    displayName: '文档 OCR 解析',
    summary: '从合规证书、报关单与供应商合同扫描件中抽取关键实体、有效期与风险条款。',
    category: '效率提升',
    author: 'Sage 精选',
    version: '1.0.0',
    files: skillMd('doc-ocr-parse', '文档 OCR 解析', '扫描件实体与风险抽取。', ['按段落抽取主体、编号与到期日', '标注模糊或缺失印章字段', '生成可归档结构化摘要']),
  },
  {
    id: 'create-plan',
    displayName: '制定执行计划',
    summary: '把新品上线、大促备货或整改目标拆解为带里程碑、负责人与验收标准的任务树。',
    category: '效率提升',
    author: 'Sage 精选',
    version: '1.0.0',
    files: skillMd('create-plan', '制定执行计划', '可验收里程碑拆解。', ['明确交付边界与硬约束', '拆解依赖顺序与关键路径', '逐项附带可验证退出条件']),
  },
  {
    id: 'skill-audit',
    displayName: '技能安全审计',
    summary: '审查外部 SKILL.md 与插件说明中的提示注入、越权命令与数据外发风险。',
    category: '安全治理',
    author: 'Sage 精选',
    version: '1.0.0',
    files: skillMd('skill-audit', '技能安全审计', '技能提示注入与权限审计。', ['扫描隐藏指令与伪围栏标签', '核对文件/网络/凭据访问范围', '输出放行/修订/阻断结论']),
  },
  {
    id: 'tech-diagram',
    displayName: '结构图绘制',
    summary: '将供应链流程、系统架构与运营漏斗绘制为清晰的 Mermaid 或结构化图表。',
    category: '内容创作',
    author: 'Sage 精选',
    version: '1.0.0',
    files: skillMd('tech-diagram', '结构图绘制', '架构与业务流程图生成。', ['梳理节点角色与流向', '控制层级密度避免杂乱', '输出可渲染 Mermaid 代码块']),
  },
  {
    id: 'amazon-listing-compliance',
    displayName: '欧美日 Listing 合规审校',
    summary: '按美欧日站点规范审查标题、五点描述与 A+ 文案中的绝对化与医疗违禁宣称并给出改写建议。',
    category: '电商运营',
    author: 'Sage 跨境',
    version: '1.0.0',
    files: skillMd('amazon-listing-compliance', '欧美日 Listing 合规审校', '跨境多站点违禁词审校与改写。', ['核对目标站点与类目强制认证', '定位高危宣称词并给出合规替代表达', '保留核心卖点并输出逐条对照表']),
  },
  {
    id: 'ecommerce-quarterly-strategy',
    displayName: '电商季度战略复盘',
    summary: '围绕季度经营趋势、指标完成度与增长驱动做战略复盘，预测全年目标达成并输出季度路线图。',
    category: '电商运营',
    author: 'Sage 跨境',
    version: '1.0.0',
    files: skillMd('ecommerce-quarterly-strategy', '电商季度战略复盘', '季度经营复盘、增长归因与下季度规划。', ['核对订单数据、上季基线与年度目标口径', '拆解核心品类销量、毛利与渠道增长驱动', '预测全年达成率并输出下季度优先级行动表']),
  },
  {
    id: 'product-attribute-analyzer',
    displayName: '产品属性组合分析',
    summary: '按销量加权拆解品类中真正贡献成交的结构、材质与设计属性组合，甄别真需求机会与伪空白。',
    category: '数据分析',
    author: 'Sage 跨境',
    version: '1.0.0',
    files: skillMd('product-attribute-analyzer', '产品属性组合分析', '销量加权属性组合画像与结构机会识别。', ['采集类目销量与 ASIN 属性清单', '按结构形态、材质工艺、设计元素三维标准化打标', '计算销量份额与竞争密度并输出高潜组合建议']),
  },
  {
    id: 'ab-test-setup',
    displayName: '转化率 A/B 实验设计',
    summary: '针对落地页、主图与价格调整制定可验证假设、最小样本量、核心指标与护栏指标实验方案。',
    category: '数据分析',
    author: 'Sage 精选',
    version: '1.0.0',
    files: skillMd('ab-test-setup', '转化率 A/B 实验设计', '统计显著的分组实验设计与结果解读。', ['界定优化目标、基线转化率与流量约束', '构建单一变量可验证假设并计算最小样本量', '锁定主指标与护栏指标并输出上线核对单']),
  },
  {
    id: 'conflict-of-interest-check',
    displayName: '独立复核利益冲突检查',
    summary: '在供应商准入、重大采买或独立复核前校验提议人与复核人汇报线及利益关联，输出分级回避结论。',
    category: '安全治理',
    author: 'Sage 精选',
    version: '1.0.0',
    files: skillMd('conflict-of-interest-check', '独立复核利益冲突检查', '独立复核前置资质与回避判定。', ['核对提议人、复核人、参与方与汇报受益线', '逐项排查自审、参与制作与财务关联冲突', '输出无冲突放行、披露缓解或强制回避结论']),
  },
])
