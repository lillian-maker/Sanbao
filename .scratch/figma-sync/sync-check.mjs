#!/usr/bin/env node
// sync-check.mjs — Figma 同步完成判据（第 6 步）
// 任一检查失败 -> 退出码 1。用法：node sync-check.mjs [--ledger-dir <dir>] [--with-tests]
// 台账行不得删除；缺行/未决/未批准一律判负。
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'

const args = process.argv.slice(2)
const ledgerDir = args.includes('--ledger-dir') ? path.resolve(args[args.indexOf('--ledger-dir') + 1]) : path.dirname(new URL(import.meta.url).pathname)
const WITH_TESTS = args.includes('--with-tests')
const failures = []
const notes = []
const fail = (check, detail) => failures.push({ check, detail })
const pass = (check, detail = '') => notes.push({ check, detail })

const readCsv = (name) => {
  const p = path.join(ledgerDir, name)
  if (!fs.existsSync(p)) { fail(`ledger:${name}`, '文件缺失'); return [null, []] }
  const text = fs.readFileSync(p, 'utf8')
  const rows = []
  let row = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += ch }
    else if (ch === '"') q = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else if (ch !== '\r') cell += ch
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  const data = rows.filter((r) => r.length > 1 || r[0] !== '')
  return [data[0] ?? [], data.slice(1)]
}

// ---------- 1. 台账完整性 ----------
const EXPECTED = {
  'screens.csv': 104, 'texts.csv': 8787, 'assets.csv': 343, 'components.csv': 232,
  'styles.csv': 482, 'interactions.csv': 500, 'data.csv': 909,
  // diff.csv/extra.csv 设行数下限：终裁后行数只增不减，删行判负（此前为 null 不设防）。
  'diff.csv': 12069, 'extra.csv': 15,
}
for (const [name, min] of Object.entries(EXPECTED)) {
  const [h, rows] = readCsv(name)
  if (!h) continue
  if (min !== null && rows.length < min) fail(`ledger:${name}`, `行数 ${rows.length} < 基线 ${min}（台账行不得删除）`)
  else pass(`ledger:${name}`, `${rows.length} 行`)
}

// ---------- 2. screens.csv 映射完整 ----------
{
  const [h, rows] = readCsv('screens.csv')
  const bad = rows.filter((r) => !r[10] || !r[11] || !r[12] || !r[13])
  if (bad.length) fail('screens.mapping', `${bad.length} 行缺 page_key/code_entry/category/mapping_status`)
  else pass('screens.mapping', `${rows.length} 行全部映射`)
  const cats = {}
  for (const r of rows) cats[r[12]] = (cats[r[12]] ?? 0) + 1
  notes.push({ check: 'screens.category', detail: JSON.stringify(cats) })
}

// ---------- 3. diff.csv 状态合法性 ----------
{
  const [h, rows] = readCsv('diff.csv')
  if (!h) { /* 已在 ledger 检查报过 */ }
  else {
    const ALLOWED = new Set(['一致', '排除', '问我', '有差异', '缺失'])
    const badStatus = rows.filter((r) => !ALLOWED.has(r[7]))
    if (badStatus.length) fail('diff.status', `${badStatus.length} 行状态非法`)
    const unresolved = rows.filter((r) => r[7] === '有差异' || r[7] === '缺失')
    if (unresolved.length) fail('diff.resolved', `${unresolved.length} 行仍为 有差异/缺失（须修复为一致或标 排除/问我 并写理由）`)
    const noReason = rows.filter((r) => (r[7] === '排除' || r[7] === '问我') && !r[8])
    if (noReason.length) fail('diff.reason', `${noReason.length} 行 排除/问我 缺理由`)
    if (!unresolved.length && !noReason.length && !badStatus.length) pass('diff.status', `${rows.length} 行状态合法`)
    const stat = {}
    for (const r of rows) stat[r[7]] = (stat[r[7]] ?? 0) + 1
    notes.push({ check: 'diff.summary', detail: JSON.stringify(stat) })
  }
}

// ---------- 4. extra.csv 每行有决定 ----------
{
  const [h, rows] = readCsv('extra.csv')
  const bad = rows.filter((r) => !['保留', '已被替代'].includes(r[5]))
  if (bad.length) fail('extra.decision', `${bad.length} 行无最终决定（问我项须经 approval.json 裁决）`)
  else pass('extra.decision', `${rows.length} 行均有决定`)
}

// ---------- 5. 部分/新增屏 -> plan 覆盖 + 批准 ----------
{
  const [sh, screens] = readCsv('screens.csv')
  const planPath = path.join(ledgerDir, 'backend-plan.md')
  const plan = fs.existsSync(planPath) ? fs.readFileSync(planPath, 'utf8') : ''
  const pending = screens.filter((r) => r[12] === '部分' || r[12] === '新增')
  const uncovered = pending.filter((r) => {
    const sid = r[0]
    const name = (r[4] ?? '').replace(/^\d+\s*/, '')
    return !plan.includes(sid) && !plan.includes(name)
  })
  if (uncovered.length) fail('plan.coverage', `${uncovered.length} 个部分/新增屏未在 backend-plan.md 出现：${uncovered.slice(0, 5).map((r) => r[0]).join(',')}`)
  else pass('plan.coverage', `${pending.length} 屏全部有 plan 条目`)

  const approvalPath = path.join(ledgerDir, 'approval.json')
  const approval = fs.existsSync(approvalPath) ? JSON.parse(fs.readFileSync(approvalPath, 'utf8')) : null
  if (!approval?.approved) fail('plan.approved', 'backend-plan/questions/db 变更未获用户批准（缺 approval.json）')
  else pass('plan.approved', `批准于 ${approval.approvedAt ?? '?'}`)
}

// ---------- 6. 部分/新增屏开发证据 ----------
{
  const [sh, screens] = readCsv('screens.csv')
  const pending = screens.filter((r) => r[12] === '部分' || r[12] === '新增')
  const evDir = path.join(ledgerDir, 'evidence')
  const repoRoot = path.join(ledgerDir, '..', '..')
  const missing = []
  const badDetail = []
  // detail 里引用的仓内文件（spec/src 路径）必须真实存在——只验布尔等于不验内容。
  const refPattern = /(?:apps\/sage-shell\/)?(?:test|src)\/[\w./@-]+\.[tj]sx?/g
  for (const r of pending) {
    const evPath = path.join(evDir, `${r[0]}.json`)
    if (!fs.existsSync(evPath)) { missing.push(`${r[0]}:无证据文件`); continue }
    const ev = JSON.parse(fs.readFileSync(evPath, 'utf8'))
    for (const k of ['interface', 'contractTest', 'migrationUpDown', 'e2e']) {
      if (ev[k] !== true) missing.push(`${r[0]}:${k}`)
    }
    for (const k of ['interface_detail', 'contractTest_detail', 'migrationUpDown_detail', 'e2e_detail']) {
      const detail = ev[k]
      if (typeof detail !== 'string' || detail.trim() === '') { badDetail.push(`${r[0]}:${k}空`); continue }
      for (const ref of detail.match(refPattern) ?? []) {
        const rel = ref.startsWith('apps/') ? ref : `apps/sage-shell/${ref}`
        if (!fs.existsSync(path.join(repoRoot, rel))) badDetail.push(`${r[0]}:${k}引用不存在 ${ref}`)
      }
    }
  }
  if (missing.length) fail('dev.evidence', `${missing.length} 项缺失：${missing.slice(0, 8).join('; ')}`)
  else if (badDetail.length) fail('dev.evidence.detail', `${badDetail.length} 处证据细节无效：${badDetail.slice(0, 8).join('; ')}`)
  else pass('dev.evidence', `${pending.length} 屏接口/契约/迁移/E2E 证据齐全（detail 引用文件均存在）`)
}

// ---------- 7. 组件唯一实现 + 图标渲染 ----------
{
  const [ch, comps] = readCsv('components.csv')
  const unmapped = comps.filter((r) => r[11] !== '已映射')
  if (unmapped.length > comps.length * 0.5) fail('components.mapped', `${unmapped.length}/${comps.length} 簇未映射代码组件`)
  else pass('components.mapped', `未映射 ${unmapped.length}/${comps.length}（长尾允许待第3步定性）`)
  const [ah, assets] = readCsv('assets.csv')
  const iconUnmapped = assets.filter((r) => r[1] === 'icon' && !r[11])
  if (iconUnmapped.length) fail('assets.icons', `${iconUnmapped.length} 图标未映射代码组件`)
  else pass('assets.icons', '图标簇均有映射')
}

// ---------- 8. 文本可定位性（diff texts/一致 行抽样复核 shots 存在） ----------
{
  const [dh, diff] = readCsv('diff.csv')
  const textOk = diff.filter((r) => r[2] === 'texts' && r[7] === '一致')
  const shotsDir = path.join(ledgerDir, 'shots')
  const shotScreens = new Set(fs.existsSync(shotsDir) ? fs.readdirSync(shotsDir).filter((f) => f.endsWith('.json')).map((f) => f.replace('.json', '')) : [])
  const covered = new Set()
  for (const f of shotScreens) {
    try {
      const map = JSON.parse(fs.readFileSync(path.join(shotsDir, `${f}.json`), 'utf8'))
      if (map.text) covered.add(f)
    } catch { /* ignore */ }
  }
  // 一致行的屏幕必须有对应 shot 或其属已捕获映射
  const SHOT_SCREENS = JSON.parse(fs.readFileSync(path.join(ledgerDir, 'shot-screens.json'), 'utf8'))
  const shotCoveredScreens = new Set(Object.values(SHOT_SCREENS).flat())
  const unverifiable = textOk.filter((r) => !shotCoveredScreens.has(r[1]))
  if (unverifiable.length) fail('texts.locatable', `${unverifiable.length} 条「一致」文本所在屏无渲染证据`)
  else {
    // shot-screens.json 是自证映射（shot 名 → 屏 id 列表）：每个 shot 文件必须真实存在于 shots/。
    const missingShots = Object.keys(SHOT_SCREENS).filter((name) => !fs.existsSync(path.join(shotsDir, `${name}.json`)))
    if (missingShots.length) fail('texts.locatable.shots', `${missingShots.length} 个 shot 文件缺失：${missingShots.slice(0, 8).join(',')}`)
    else pass('texts.locatable', `${textOk.length} 条一致文本均有渲染证据（shot 文件逐一存在）`)
  }
}

// ---------- 9. 项目测试与类型检查（可选 --with-tests） ----------
if (WITH_TESTS) {
  const sageShell = path.join(ledgerDir, '..', '..', 'apps', 'sage-shell')
  try {
    execSync('pnpm run typecheck', { cwd: sageShell, stdio: 'pipe', timeout: 300000 })
    pass('project.typecheck', 'sage-shell tsc 通过')
  } catch (e) { fail('project.typecheck', String(e).slice(0, 300)) }
  try {
    // 旗标名为 with-tests 就必须真跑测试：vitest 经 Electron-as-node（scripts/test.mjs），
    // 全量套件耗时数分钟，超时放宽到 15 分钟。
    execSync('pnpm run test', { cwd: sageShell, stdio: 'pipe', timeout: 900000 })
    pass('project.tests', 'sage-shell vitest 全量通过')
  } catch (e) { fail('project.tests', String(e).slice(0, 300)) }
} else {
  notes.push({ check: 'project.typecheck', detail: '未运行（加 --with-tests 启用）' })
  notes.push({ check: 'project.tests', detail: '未运行（加 --with-tests 启用）' })
}

// ---------- 输出 ----------
for (const n of notes) console.log(`NOTE ${n.check}${n.detail ? ' — ' + n.detail : ''}`)
for (const f of failures) console.log(`FAIL ${f.check} — ${f.detail}`)
console.log(`\nsync-check: ${failures.length === 0 ? 'PASS' : 'FAIL'} (${notes.length} checks noted, ${failures.length} failures)`)
process.exit(failures.length === 0 ? 0 : 1)
