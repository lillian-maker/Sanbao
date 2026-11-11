// 从代码生成审计台账骨架。只读源码；不改既有台账里已填写的列。
// 用法：node .scratch/desktop-audit/gen-inventory.mjs [--check]
//   --check：只重新枚举并打印计数，不写文件（供 audit-check 对账）。
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, relative, basename, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, '..', '..')
const UI_DIRS = ['apps/sage-shell/src/product/app/desktop', 'apps/sage-shell/src/product/app']
const CHECK = process.argv.includes('--check')

export const STANDARD_STATES = ['初始', '加载', '空', '部分数据', '成功', '错误', '重试', '禁用', '离线', '权限不足', '超时', '取消']
export const EVENTS = [
  // 通用
  '重复触发', '取消或返回', '请求失败', '超时', '纯键盘操作',
  // 窗口
  '缩放到最小尺寸', '全屏', '最小化后恢复', '切换窗口', '红绿灯按钮',
  // 命令
  '菜单栏菜单项', '⌘W', '⌘Q', '⌘,', '⌘Z', 'Esc', '右键菜单', '拖放',
  // 生命周期
  '关闭后重开', '⌘Q后重开', '睡眠唤醒', '断网恢复',
]

function listTsx(dir) {
  const abs = join(REPO, dir)
  return readdirSync(abs).filter((f) => f.endsWith('.tsx') && statSync(join(abs, f)).isFile()).map((f) => join(dir, f))
}

export function enumerate() {
  const files = [...new Set(UI_DIRS.flatMap(listTsx))].sort()
  const vars = []
  const fileRows = []
  for (const file of files) {
    const src = readFileSync(join(REPO, file), 'utf8')
    const lines = src.split('\n')
    let component = basename(file, '.tsx')
    let count = 0
    lines.forEach((line, i) => {
      const fn = line.match(/^(?:export\s+)?(?:default\s+)?function\s+([A-Z][A-Za-z0-9_]*)\s*[<(]/) ||
        line.match(/^(?:export\s+)?const\s+([A-Z][A-Za-z0-9_]*)\s*(?::[^=]+)?=\s*(?:React\.)?(?:memo\()?(?:forwardRef[^(]*\()?\(?\s*(?:\{|[a-z_]|\))/)
      if (fn) component = fn[1]
      const inner = line.match(/^\s+(?:function\s+|const\s+)(use[A-Z][A-Za-z0-9_]*)\b/)
      if (inner) component = inner[1]
      const m = line.match(/(?:const|let)\s+\[\s*([A-Za-z0-9_]+)\s*(?:,\s*([A-Za-z0-9_]+)?\s*)?\]\s*=\s*(useState|useReducer)(?:<([^>]*(?:<[^>]*>[^>]*)*)>)?\s*\(?/)
      if (m) {
        count++
        vars.push({
          id: `SV-${String(vars.length + 1).padStart(3, '0')}`,
          file, line: i + 1, component, var: m[1], setter: m[2] ?? '', hook: m[3],
          type_hint: (m[4] ?? '').replace(/\s+/g, ' ').slice(0, 60),
          init: line.slice(line.indexOf('(', line.indexOf(m[3])) + 1).replace(/\)\s*$/, '').slice(0, 50),
        })
      }
    })
    fileRows.push({ file, lines: lines.length, state_vars: count })
  }
  const machines = [...new Set(vars.map((v) => `${v.file}::${v.component}`))].sort()
  return { files: fileRows, vars, machines }
}

const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`
const csv = (rows, cols) => [cols.join(','), ...rows.map((r) => cols.map((c) => q(r[c])).join(','))].join('\n') + '\n'
export function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let inQ = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQ) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else inQ = false } else cell += ch }
    else if (ch === '"') inQ = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else if (ch !== '\r') cell += ch
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  const [hdr, ...body] = rows
  return body.filter((r) => r.length > 1 || r[0] !== '').map((r) => Object.fromEntries(hdr.map((h, i) => [h, r[i] ?? ''])))
}
// 合并：以生成的键为准，保留旧台账同键行里的人工列。
function merge(path, generated, key, manualCols) {
  const old = existsSync(path) ? parseCsv(readFileSync(path, 'utf8')) : []
  const byKey = new Map(old.map((r) => [key(r), r]))
  return generated.map((g) => {
    const o = byKey.get(key(g)) ?? {}
    for (const c of manualCols) g[c] = o[c] ?? ''
    return g
  })
}

const IS_MAIN = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (IS_MAIN && CHECK) {
  const e = enumerate()
  console.log(JSON.stringify({ files: e.files.length, state_vars: e.vars.length, machines: e.machines.length, events: EVENTS.length, standard_states: STANDARD_STATES.length }))
} else if (IS_MAIN) {
  const e = enumerate()
  const svCols = ['id', 'file', 'line', 'component', 'var', 'setter', 'hook', 'type_hint', 'init', 'machine', 'role', 'status', 'note']
  const sv = merge(join(HERE, 'state-vars.csv'), e.vars, (r) => `${r.file}:${r.var}:${r.component}`, ['machine', 'role', 'status', 'note'])
  for (const r of sv) if (!r.machine) r.machine = `${basename(r.file, '.tsx')}::${r.component}`
  writeFileSync(join(HERE, 'state-vars.csv'), csv(sv, svCols))

  const machineIds = [...new Set(sv.map((r) => r.machine))].sort()
  const mCols = ['machine', 'file', 'vars', ...STANDARD_STATES, 'status', 'evidence', 'note']
  const mRows = machineIds.map((m) => ({ machine: m, file: sv.find((r) => r.machine === m).file, vars: sv.filter((r) => r.machine === m).map((r) => r.var).join(' ') }))
  writeFileSync(join(HERE, 'machines.csv'), csv(merge(join(HERE, 'machines.csv'), mRows, (r) => r.machine, [...STANDARD_STATES, 'status', 'evidence', 'note']), mCols))

  const xRows = machineIds.flatMap((m) => EVENTS.map((ev) => ({ machine: m, event: ev })))
  writeFileSync(join(HERE, 'matrix.csv'), csv(merge(join(HERE, 'matrix.csv'), xRows, (r) => `${r.machine}|${r.event}`, ['cell', 'status', 'evidence', 'note']), ['machine', 'event', 'cell', 'status', 'evidence', 'note']))

  writeFileSync(join(HERE, 'ui-files.csv'), csv(e.files, ['file', 'lines', 'state_vars']))
  console.log(JSON.stringify({ files: e.files.length, state_vars: sv.length, machines: machineIds.length, matrix_rows: xRows.length }))
}
