#!/usr/bin/env node
// diff.csv 终裁层：只处理 status ∈ {缺失, 有差异} 的行，按规则表改写 status/reason。
// diff-gen.mjs 负责测量；本脚本负责裁决。重跑 diff-gen 后必须重跑本脚本。
// 台账行不删；已终态行（一致/排除/问我/未渲染）不被本脚本触碰。
// 注意：字段可含引号包裹的换行，必须按记录解析而非按行切分。
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)))
const CSV = join(root, 'diff.csv')
const DATA = join(root, 'adjudication-data')
const loadSet = (name) => new Set(JSON.parse(readFileSync(join(DATA, `${name}.json`), 'utf8')))
const IN_CODE = loadSet('missing-text-in-code')
const NOT_IN_CODE = loadSet('missing-text-not-in-code')

// —— 规则表：按序匹配，首个命中生效 ——
// match(row) 中 row = [diff_id, screen_id, ledger, item, figma_value, code_value, diff_type, status, reason]
const RULES = [
  {
    name: 'theme-matrix-preview',
    desc: 'S068/S080/S081 主题风格矩阵与图标风格预览内容',
    match: (r) => (r[1] === 'S068' || r[1] === 'S080' || r[1] === 'S081') && (r[7] === '缺失' || r[7] === '有差异'),
    status: '排除',
    reason: '主题矩阵预览内容（色板/字体/圆角/示例文案/图标风格联动）；ADR-0440 已落地 6 个命名风格（style 偏好+token 注入），但 Figma v2 完整矩阵（配色×字体×头像联动、共 10 套）超出本轮范围仅作设计参考，预览内容无运行时数据源',
  },
  {
    name: 'figma-demo-dataset',
    desc: 'Figma 演示数据集文本（示例任务名/演示用户/日期分组）',
    texts: new Set([
      '德国市场进入', '德国站竞品格局调研', '德国 EPR 与 WEEE 合规清单',
      'Amazon.de 关键词与类目机会', '品牌官网改版', '首页文案 A/B 方案',
      '官网 SEO 关键词梳理', '团队页头像替换', '黑五大促',
      '黑五库存预警规则', '促销组合与定价测算', '整理本周 Amazon 差评',
      'Lillian Li', 'Chen Yu', '昨天',
    ]),
    match: (r) => r[2] === 'texts' && (r[7] === '缺失' || r[7] === '有差异') && RULES_TEXTS.has(r[4]),
    status: '问我',
    reason: 'Figma 演示数据集文本；界面结构已实现，本地种子数据与演示数据不同——是否对齐演示种子待用户决定',
  },
  {
    name: 'sample-data-text',
    desc: 'diff-gen 已标注的数据样本文案行',
    match: (r) => (r[7] === '缺失' || r[7] === '有差异') && r[2] === 'texts' && r[8] === '数据样本文案，待真实数据核对',
    status: '问我',
    reason: 'Figma 数据样本文案；属演示数据而非静态 UI 文案，本地真实数据口径不同——是否对齐演示种子待用户决定',
  },
  {
    name: 'missing-text-in-code',
    desc: '缺失文案已在产品代码中（交互态/数据态未呈现）',
    match: (r) => r[2] === 'texts' && r[7] === '缺失' && IN_CODE.has(r[4]),
    status: '问我',
    reason: '文案已在产品代码中，静态采集态未呈现（需交互操作或特定数据态）；采集覆盖限制，待交互态补采或确认为有意隐藏',
  },
  {
    name: 'missing-text-not-in-code',
    desc: '缺失文案未在产品代码中检出（演示数据或未实现文案）',
    match: (r) => r[2] === 'texts' && r[7] === '缺失' && NOT_IN_CODE.has(r[4]),
    status: '问我',
    reason: 'Figma 文案未在产品代码中检出；属演示数据内容或未实现文案/功能面，待逐屏核对（演示种子对齐、功能实现或确认为有意差异）',
  },
  {
    name: 'style-radius',
    desc: '单屏奇数/非常规圆角未在渲染出现',
    match: (r) => r[2] === 'styles' && r[6] === '圆角' && (r[7] === '缺失' || r[7] === '有差异'),
    status: '问我',
    reason: 'Figma 单屏圆角值未在渲染样式出现；产品使用语义圆角 token，奇数/一次性值属逐屏设计细节——采纳原值或取整待裁决',
  },
  {
    name: 'style-color',
    desc: '单屏颜色未在渲染 computed styles 出现',
    match: (r) => r[2] === 'styles' && r[6] === '颜色' && (r[7] === '缺失' || r[7] === '有差异'),
    status: '问我',
    reason: 'Figma 颜色未在该屏渲染 computed styles 出现；内容色/状态色/一次性值，待逐屏核对是否应提升为 token 或属演示内容',
  },
  {
    name: 'style-font',
    desc: '字号/字重组合未在渲染出现',
    match: (r) => r[2] === 'styles' && r[6] === '字体' && (r[7] === '缺失' || r[7] === '有差异'),
    status: '问我',
    reason: '字号/字重/行高组合未在渲染出现；可能为内容字、未实现层级或采集覆盖限制，待逐屏核对',
  },
  {
    name: 'visual-pixel',
    desc: '整屏像素差汇总行',
    match: (r) => r[2] === 'visual' && (r[7] === '缺失' || r[7] === '有差异'),
    status: '问我',
    reason: '整屏像素差为聚合指标；主体由演示数据集差异、未决文案/样式行与交互态内容贡献，待内容终裁与演示种子决定后复核',
  },
  {
    name: 'not-rendered',
    desc: '未纳入静态采集的屏（无 shot 覆盖）',
    match: (r) => r[7] === '未渲染',
    status: '问我',
    reason: '该屏未纳入静态采集，无渲染证据；需交互态补采、状态准备或确认为有意不渲染——采集覆盖待补齐',
  },
]
const RULES_TEXTS = RULES[1].texts

// —— 记录级 CSV 解析/序列化 ——
function parseCsv(src) {
  const records = []
  let cur = [], field = '', q = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (q) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++ } else q = false
      } else field += ch
    } else if (ch === '"') q = true
    else if (ch === ',') { cur.push(field); field = '' }
    else if (ch === '\n') { cur.push(field); records.push(cur); cur = []; field = '' }
    else field += ch
  }
  if (field !== '' || cur.length > 0) { cur.push(field); records.push(cur) }
  return records
}
function escapeField(v) {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

const records = parseCsv(readFileSync(CSV, 'utf8'))
const header = records[0]
const body = records.slice(1).filter((r) => r.length === 9 && r[0] !== '')

let changed = 0
const byRule = {}
const out = body.map((cols) => {
  for (const rule of RULES) {
    if (!rule.match(cols)) continue
    if (cols[7] === rule.status && cols[8] === rule.reason) return cols
    cols[7] = rule.status
    cols[8] = rule.reason
    changed++
    byRule[rule.name] = (byRule[rule.name] || 0) + 1
    return cols
  }
  return cols
})

writeFileSync(CSV, [header, ...out].map((r) => r.map(escapeField).join(',')).join('\n') + '\n')
console.log(`adjudicate: ${changed} rows rewritten`)
for (const [k, v] of Object.entries(byRule)) console.log(`  ${k}: ${v}`)

const unres = out.filter((r) => r[7] === '缺失' || r[7] === '有差异')
console.log(`remaining unresolved: ${unres.length}`)
