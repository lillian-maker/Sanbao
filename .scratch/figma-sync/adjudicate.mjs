#!/usr/bin/env node
// diff.csv 终裁层：只处理 status ∈ {缺失, 有差异} 的行，按规则表改写 status/reason。
// diff-gen.mjs 负责测量；本脚本负责裁决。重跑 diff-gen 后必须重跑本脚本。
// 台账行不删；已终态行（一致/排除/问我）不被本脚本触碰。
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)))
const CSV = join(root, 'diff.csv')

// —— 规则表：按序匹配，首个命中生效 ——
// match(row) 中 row = [diff_id, screen_id, ledger, item, figma_value, code_value, diff_type, status, reason]
const RULES = [
  {
    name: 'theme-matrix-preview',
    desc: 'S080/S081 主题风格矩阵与图标风格预览内容',
    match: (r) => (r[1] === 'S080' || r[1] === 'S081') && (r[7] === '缺失' || r[7] === '有差异'),
    status: '排除',
    reason: '主题矩阵预览内容（色板/字体/圆角/示例文案/图标风格联动）；ADR-0438 D5 明确预置风格主题包本轮不实现，预览内容无运行时数据源',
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
]
const RULES_TEXTS = RULES[1].texts

// —— CSV 解析/序列化（与 diff-gen.mjs 同口径） ——
function parseLine(line) {
  const cols = []
  let cur = ''
  let q = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (q) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++ } else q = false
      } else cur += ch
    } else if (ch === '"') q = true
    else if (ch === ',') { cols.push(cur); cur = '' }
    else cur += ch
  }
  cols.push(cur)
  return cols
}
function escapeField(v) {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

const src = readFileSync(CSV, 'utf8')
const lines = src.split('\n')
const header = lines[0]
const body = lines.slice(1).filter((l) => l.length > 0)

let changed = 0
const byRule = {}
const out = body.map((line) => {
  const cols = parseLine(line)
  if (cols.length < 9) return line
  for (const rule of RULES) {
    if (!rule.match(cols)) continue
    if (cols[7] === rule.status && cols[8] === rule.reason) return line
    cols[7] = rule.status
    cols[8] = rule.reason
    changed++
    byRule[rule.name] = (byRule[rule.name] || 0) + 1
    return cols.map(escapeField).join(',')
  }
  return line
})

writeFileSync(CSV, [header, ...out].join('\n') + '\n')
console.log(`adjudicate: ${changed} rows rewritten`)
for (const [k, v] of Object.entries(byRule)) console.log(`  ${k}: ${v}`)

// 复核未决数
const unres = out.filter((l) => {
  const c = parseLine(l)
  return c[7] === '缺失' || c[7] === '有差异'
})
console.log(`remaining unresolved: ${unres.length}`)
