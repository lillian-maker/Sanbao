// 审计完成度判定。退出码 0 = 全部台账全量且每行有证据；否则非零。报告中的数字只能引用本脚本输出。
// 用法：node audit-check.mjs [--dir <台账目录>] [--json]
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { parseCsv, STANDARD_STATES, EVENTS } from './gen-inventory.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const argv = process.argv.slice(2)
const DIR = argv.includes('--dir') ? argv[argv.indexOf('--dir') + 1] : HERE
const problems = []
const counts = {}
const fail = (ledger, msg) => problems.push(`[${ledger}] ${msg}`)
const load = (name) => {
  const p = join(DIR, name)
  if (!existsSync(p)) { fail(name, '台账文件不存在'); return [] }
  return parseCsv(readFileSync(p, 'utf8'))
}
const nonEmpty = (v) => String(v ?? '').trim() !== ''
const TERMINAL = new Set(['已测', '排除', '阻塞', '待确认'])
const needReason = (ledger, r, key) => {
  if ((r.status === '排除' || r.status === '阻塞') && !nonEmpty(r.note) && !nonEmpty(r.evidence)) fail(ledger, `${key}: 状态「${r.status}」缺少依据`)
}
const fileExists = (rel) => nonEmpty(rel) && existsSync(join(DIR, rel.trim()))

// 0. 从代码重新枚举，作为「全量」的分母
const gen = JSON.parse(execFileSync('node', [join(HERE, 'gen-inventory.mjs'), '--check'], { encoding: 'utf8' }).trim().split('\n').pop())

// 1. state-vars.csv
const sv = load('state-vars.csv')
counts.state_vars = sv.length
if (sv.length !== gen.state_vars) fail('state-vars.csv', `行数 ${sv.length} ≠ 代码枚举 ${gen.state_vars}`)
const machines = load('machines.csv')
const machineIds = new Set(machines.map((m) => m.machine))
for (const r of sv) {
  if (!nonEmpty(r.machine)) fail('state-vars.csv', `${r.id} 未归入状态机`)
  else if (!machineIds.has(r.machine)) fail('state-vars.csv', `${r.id} 归入了不存在的状态机 ${r.machine}`)
}

// 2. machines.csv
counts.machines = machines.length
const expectMachines = new Set(sv.map((r) => r.machine))
if (machines.length !== expectMachines.size) fail('machines.csv', `行数 ${machines.length} ≠ 变量归属的状态机数 ${expectMachines.size}`)
for (const m of machines) for (const st of STANDARD_STATES) {
  const v = String(m[st] ?? '').trim()
  if (!/^(存在|缺失|不适用)/.test(v)) fail('machines.csv', `${m.machine} 的「${st}」未判定（当前「${v}」）`)
  if (/^不适用/.test(v) && v.length <= 3) fail('machines.csv', `${m.machine} 的「${st}」标不适用但无依据`)
}
for (const m of machines) if (!nonEmpty(m.evidence)) fail('machines.csv', `${m.machine} 缺少证据`)
counts.machine_state_cells = machines.length * STANDARD_STATES.length
counts.machine_states_present = machines.reduce((n, m) => n + STANDARD_STATES.filter((s) => /^存在/.test(m[s])).length, 0)
counts.machine_states_missing = machines.reduce((n, m) => n + STANDARD_STATES.filter((s) => /^缺失/.test(m[s])).length, 0)

// 3. matrix.csv
const matrix = load('matrix.csv')
counts.matrix_rows = matrix.length
if (matrix.length !== machines.length * EVENTS.length) fail('matrix.csv', `行数 ${matrix.length} ≠ 状态机 ${machines.length} × 事件 ${EVENTS.length}`)
for (const r of matrix) {
  const key = `${r.machine}|${r.event}`
  if (!['已定义', '有意忽略', '缺失'].includes(r.cell)) fail('matrix.csv', `${key} 格子未标（已定义/有意忽略/缺失）`)
  if (!TERMINAL.has(r.status)) fail('matrix.csv', `${key} 状态未终结（当前「${r.status}」）`)
  if (r.status === '已测' && !nonEmpty(r.evidence)) fail('matrix.csv', `${key} 已测但无证据`)
  needReason('matrix.csv', r, key)
}
counts.matrix_tested = matrix.filter((r) => r.status === '已测').length
counts.matrix_excluded = matrix.filter((r) => r.status === '排除').length
counts.matrix_blocked = matrix.filter((r) => r.status === '阻塞').length
counts.matrix_missing_cells = matrix.filter((r) => r.cell === '缺失').length

// 4. combos.csv
const combos = load('combos.csv')
counts.combos = combos.length
counts.combos_illegal = combos.filter((r) => nonEmpty(r.illegal)).length
for (const r of combos) {
  if (nonEmpty(r.illegal)) {
    if (!TERMINAL.has(r.status)) fail('combos.csv', `${r.id} 非法组合未尝试触发（状态「${r.status}」）`)
    if (r.status === '已测' && !nonEmpty(r.evidence)) fail('combos.csv', `${r.id} 已测但无证据`)
    needReason('combos.csv', r, r.id)
  } else if (!nonEmpty(r.status) || !nonEmpty(r.evidence)) fail('combos.csv', `${r.id} 合法组合缺少状态或推导依据`)
}

// 5. transitions.csv（实测：状态到达与跳转）
const SIX = ['信息架构', '用户流程', '操作效率', '反馈机制', '视觉层级', '组件一致性']
const tr = load('transitions.csv')
counts.transitions = tr.length
const expectTr = machines.reduce((n, m) => n + STANDARD_STATES.filter((s) => /^存在/.test(m[s])).length, 0)
if (tr.length < expectTr) fail('transitions.csv', `行数 ${tr.length} < 应覆盖的「存在」状态数 ${expectTr}`)
for (const r of tr) {
  if (!TERMINAL.has(r.status)) fail('transitions.csv', `${r.id} 状态未终结（「${r.status}」）`)
  if (r.status === '已测') {
    if (!nonEmpty(r.snapshot_from) || !nonEmpty(r.snapshot_to)) fail('transitions.csv', `${r.id} 缺 snapshot_id`)
    if (!fileExists(r.screenshot)) fail('transitions.csv', `${r.id} 截图不存在：${r.screenshot}`)
    for (const d of SIX) if (!nonEmpty(r[d])) fail('transitions.csv', `${r.id} 缺「${d}」结论`)
    if (!nonEmpty(r.macos) || !nonEmpty(r.a11y)) fail('transitions.csv', `${r.id} 缺 macOS 习惯 / 无障碍结论`)
  }
  needReason('transitions.csv', r, r.id)
}
counts.transitions_tested = tr.filter((r) => r.status === '已测').length
counts.transitions_blocked = tr.filter((r) => r.status === '阻塞').length
counts.transitions_excluded = tr.filter((r) => r.status === '排除').length

// 6. cards.csv + visual.csv
const cards = load('cards.csv')
counts.card_types = cards.length
const CARD_STATES = ['默认', '悬停', '聚焦', '按下', '处理中', '成功', '失败', '禁用', '已处理', '已过期']
const CARD_VARIANTS = ['缺失', '超长', '超多条目', '图片加载失败', '多语言和emoji', '极端数字']
for (const c of cards) {
  if (c.origin === '实测发现' && !nonEmpty(c.source)) fail('cards.csv', `${c.id} 实测发现的卡片未写代码来源或「外部渲染」`)
  for (const s of [...CARD_STATES, ...CARD_VARIANTS]) if (!nonEmpty(c[s])) fail('cards.csv', `${c.id} 「${s}」为空`)
}
counts.card_state_cells = cards.length * CARD_STATES.length
counts.card_variant_cells = cards.length * CARD_VARIANTS.length
const visual = load('visual.csv')
counts.visual_rows = visual.length
const VIS = ['截断有省略号且可见全文', '无重叠不越界', '对齐与间距一致', '单一主操作且顺序一致', '图片不变形且有占位', '空字段无孤立标签', '对比度≥4.5:1', '控件尺寸符合HIG', '数字日期单位格式统一']
const visualShots = new Set(visual.map((v) => v.screenshot))
for (const v of visual) {
  if (!fileExists(v.screenshot)) fail('visual.csv', `${v.screenshot} 不存在`)
  for (const k of VIS) {
    if (!['通过', '不通过', '不适用'].includes(v[k])) fail('visual.csv', `${v.screenshot} 「${k}」未判定`)
    if (v[k] === '不通过' && !fileExists(v.crop)) fail('visual.csv', `${v.screenshot} 「${k}」不通过但无裁剪图`)
  }
  if (!nonEmpty(v.card_id)) fail('visual.csv', `${v.screenshot} 未对上 cards.csv 行`)
}
// 每张卡片截图（shots/cards/ 下）都要有 visual 行
const cardShotDir = join(DIR, 'shots', 'cards')
if (existsSync(cardShotDir)) {
  const { readdirSync } = await import('node:fs')
  for (const f of readdirSync(cardShotDir).filter((f) => f.endsWith('.png') && !f.includes('-crop'))) if (!visualShots.has(`shots/cards/${f}`)) fail('visual.csv', `卡片截图 shots/cards/${f} 没有 visual 行`)
  counts.card_screenshots = readdirSync(cardShotDir).filter((f) => f.endsWith('.png') && !f.includes('-crop')).length
} else counts.card_screenshots = 0
counts.visual_fail_cells = visual.reduce((n, v) => n + VIS.filter((k) => v[k] === '不通过').length, 0)

// 7. issues.csv
const issues = load('issues.csv')
counts.issues = issues.length
for (const sev of ['P0', 'P1', 'P2', 'P3']) counts[`issues_${sev}`] = issues.filter((i) => i.severity === sev).length
counts.issues_pending = issues.filter((i) => i.status === '待确认').length
for (const i of issues) {
  if (!['P0', 'P1', 'P2', 'P3'].includes(i.severity)) fail('issues.csv', `${i.id} 严重度无效`)
  if (!/\S+:\d+/.test(i.root_cause) && i.root_cause !== '外部渲染') fail('issues.csv', `${i.id} 根因缺 文件:行`)
  if (!nonEmpty(i.repro)) fail('issues.csv', `${i.id} 缺复现命令`)
  if (!fileExists(i.screenshot)) fail('issues.csv', `${i.id} 截图不存在：${i.screenshot}`)
  if (!nonEmpty(i.snapshot_ids)) fail('issues.csv', `${i.id} 缺 snapshot_id`)
  if (['P0', 'P1'].includes(i.severity) && !['已修复并复验', '待确认', '阻塞'].includes(i.status)) fail('issues.csv', `${i.id} ${i.severity} 未修复复验（「${i.status}」）`)
}
counts.screenshots_total = (() => { try { return Number(execFileSync('bash', ['-c', `fd -e png . '${join(DIR, 'shots')}' | wc -l`], { encoding: 'utf8' }).trim()) } catch { return 0 } })()

const out = { ok: problems.length === 0, problems: problems.length, counts }
if (argv.includes('--json')) console.log(JSON.stringify(out))
else {
  console.log(JSON.stringify(counts, null, 0))
  for (const p of problems.slice(0, 40)) console.log('FAIL', p)
  if (problems.length > 40) console.log(`... 共 ${problems.length} 条问题（只显示前 40）`)
  console.log(problems.length ? `audit-check: FAIL (${problems.length})` : 'audit-check: PASS')
}
process.exit(problems.length ? 1 : 0)
