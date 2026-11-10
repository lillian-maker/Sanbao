// matrix.csv 的「状态 × 事件」格子：代码派生判定 已定义 / 有意忽略 / 缺失，附 文件:行 证据到 note。
// 只填 cell 为空的格；status/evidence 由实测阶段填写。也生成 diagrams/*.mmd 与 transitions.csv 骨架。
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseCsv, STANDARD_STATES, EVENTS } from './gen-inventory.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, '..', '..')
const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`
const write = (name, rows, cols) => writeFileSync(join(HERE, name), [cols.join(','), ...rows.map((r) => cols.map((c) => q(r[c])).join(','))].join('\n') + '\n')

function span(file, comp) {
  const lines = readFileSync(join(REPO, file), 'utf8').split('\n')
  const starts = []
  lines.forEach((line, i) => {
    const fn = line.match(/^(?:export\s+)?(?:default\s+)?function\s+([A-Z][A-Za-z0-9_]*)\s*[<(]/) ||
      line.match(/^(?:export\s+)?const\s+([A-Z][A-Za-z0-9_]*)\s*(?::[^=]+)?=\s*(?:React\.)?(?:memo\()?(?:forwardRef[^(]*\()?\(?\s*(?:\{|[a-z_]|\))/) ||
      line.match(/^\s+(?:function\s+|const\s+)(use[A-Z][A-Za-z0-9_]*)\b/)
    if (fn) starts.push({ name: fn[1], line: i })
  })
  const i = starts.findIndex((s) => s.name === comp)
  if (i < 0) return null
  const end = i + 1 < starts.length ? starts[i + 1].line : lines.length
  return { from: starts[i].line, body: lines.slice(starts[i].line, end) }
}
const main = readFileSync(join(REPO, 'apps/sage-shell/src/main/index.ts'), 'utf8').split('\n')
const mainHas = (re) => { const i = main.findIndex((l) => re.test(l)); return i >= 0 ? `main/index.ts:${i + 1}` : '' }
const SHELL = {
  '缩放到最小尺寸': mainHas(/minWidth|minHeight/), '全屏': mainHas(/fullscreen|setFullScreen|enter-full-screen/i), '最小化后恢复': mainHas(/minimize|restore/i),
  '切换窗口': mainHas(/activate|browser-window-focus/), '红绿灯按钮': mainHas(/titleBarStyle|trafficLight|close.*window|window-all-closed/i),
  '菜单栏菜单项': mainHas(/Menu\.(buildFromTemplate|setApplicationMenu)/), '⌘W': mainHas(/'close'|CmdOrCtrl\+W|role: 'close'/), '⌘Q': mainHas(/before-quit|will-quit|role: 'quit'/),
  '⌘,': mainHas(/CmdOrCtrl\+,|preferences|settings.*accelerator/i), '关闭后重开': mainHas(/'activate'|app\.on\('activate'/), '⌘Q后重开': mainHas(/before-quit|will-quit/),
  '睡眠唤醒': mainHas(/powerMonitor|resume|suspend/), '断网恢复': mainHas(/online|offline|net\.isOnline/),
}
const COMP = {
  '重复触发': [/\b(busy|pending|submitting|inFlight|disabled=\{|if \((busy|loading|pending|submitting))|disabled:/],
  '取消或返回': [/\b(cancel|onCancel|onClose|onDismiss|back|返回|取消|关闭)\b|取消|返回|关闭/],
  '请求失败': [/\bcatch\b|\.ok === false|state === 'refused'|state === 'error'|error|失败/],
  '超时': [/timeout|AbortSignal\.timeout|超时/i],
  '纯键盘操作': [/onKeyDown|onKeyUp|tabIndex|autoFocus|\.focus\(\)|role="(menu|listbox|option|tab)"|aria-/],
  '⌘Z': [/\b(undo|撤销|history)\b|撤销|metaKey.*'z'/i],
  'Esc': [/Escape|'Esc'|onKeyDown/],
  '右键菜单': [/onContextMenu|contextmenu|context-menu|DesktopContextMenu/i],
  '拖放': [/onDrop|onDragOver|onDragStart|draggable|dataTransfer/],
}
const INPUT_VARS = /^(draft|text|name|title|goal|note|input|query|value|body|description|content|command|url|key|token|prompt)$|Draft$|Text$|Input$/

const machines = parseCsv(readFileSync(join(HERE, 'machines.csv'), 'utf8'))
const matrix = parseCsv(readFileSync(join(HERE, 'matrix.csv'), 'utf8'))
const byM = Object.fromEntries(machines.map((m) => [m.machine, m]))
let filled = 0
for (const r of matrix) {
  if (r.cell) continue
  const m = byM[r.machine]; const [, comp] = r.machine.split('::')
  const sp = span(m.file, comp)
  const fileName = m.file.split('/').pop()
  const hasInput = m.vars.split(' ').some((v) => INPUT_VARS.test(v))
  const isAsync = sp && sp.body.some((l) => /\b(await|fetch\(|request\(|\.then\()/.test(l))
  if (COMP[r.event]) {
    const hits = []
    sp?.body.forEach((l, i) => { if (COMP[r.event].some((p) => p.test(l))) hits.push(sp.from + i + 1) })
    if (hits.length) { r.cell = '已定义'; r.note = `${fileName}:${hits.slice(0, 3).join(',')}` }
    else if (['请求失败', '超时'].includes(r.event)) { r.cell = isAsync ? '缺失' : '有意忽略'; r.note = isAsync ? '有异步请求但无处理' : '无异步请求' }
    else if (r.event === '重复触发') { r.cell = isAsync ? '缺失' : '有意忽略'; r.note = isAsync ? '异步动作无防重入' : '同步 UI，重复触发幂等' }
    else if (r.event === '⌘Z') { r.cell = hasInput ? '有意忽略' : '有意忽略'; r.note = hasInput ? '依赖原生输入框撤销' : '无可撤销内容' }
    else if (['Esc', '取消或返回'].includes(r.event)) { r.cell = /dialog|menu|popover|sheet|modal|Dialog|Menu|Selector/i.test(comp) ? '缺失' : '有意忽略'; r.note = r.cell === '缺失' ? '弹层/选择器无 Esc 或取消处理' : '非弹层' }
    else { r.cell = '有意忽略'; r.note = '组件无此交互' }
  } else if (['关闭后重开', '⌘Q后重开'].includes(r.event)) {
    r.cell = hasInput ? '缺失' : '有意忽略'; r.note = hasInput ? `持有输入态 ${m.vars.split(' ').filter((v) => INPUT_VARS.test(v)).join(' ')}，重开后是否保留待实测` : '无输入态需保留'
  } else if (['断网恢复', '睡眠唤醒'].includes(r.event)) {
    r.cell = isAsync ? '缺失' : '有意忽略'; r.note = isAsync ? '异步数据无恢复逻辑' : '无异步数据'
  } else { r.cell = SHELL[r.event] ? '已定义' : '缺失'; r.note = SHELL[r.event] ? `壳层 ${SHELL[r.event]}` : '壳层未找到处理' }
  filled++
}
write('matrix.csv', matrix, ['machine', 'event', 'cell', 'status', 'evidence', 'note'])

// Mermaid 状态图：按存在状态裁剪标准模板
mkdirSync(join(HERE, 'diagrams'), { recursive: true })
const T = [['初始', '加载'], ['加载', '成功'], ['加载', '错误'], ['加载', '超时'], ['加载', '取消'], ['加载', '空'], ['加载', '部分数据'], ['部分数据', '成功'], ['错误', '重试'], ['超时', '重试'], ['重试', '加载'], ['初始', '禁用'], ['禁用', '初始'], ['加载', '离线'], ['离线', '重试'], ['加载', '权限不足'], ['成功', '初始'], ['取消', '初始'], ['初始', '成功'], ['初始', '错误'], ['初始', '空']]
for (const m of machines) {
  const present = STANDARD_STATES.filter((s) => /^存在/.test(m[s]))
  const lines = ['stateDiagram-v2', `  %% ${m.machine} — 变量: ${m.vars}`, `  %% 节点=代码判定「存在」的标准状态；边=标准模板按存在节点裁剪；缺失状态见 machines.csv`, '  [*] --> 初始']
  for (const [a, b] of T) if (present.includes(a) && present.includes(b)) lines.push(`  ${a} --> ${b}`)
  for (const s of STANDARD_STATES) if (!present.includes(s) && /^缺失/.test(m[s])) lines.push(`  %% 缺失: ${s}`)
  writeFileSync(join(HERE, 'diagrams', `${m.machine.replace(/[^A-Za-z0-9_.-]/g, '_')}.mmd`), lines.join('\n') + '\n')
}

// transitions.csv 骨架：每个「存在」状态一行
const trPath = join(HERE, 'transitions.csv')
const old = existsSync(trPath) ? new Map(parseCsv(readFileSync(trPath, 'utf8')).map((r) => [r.id, r])) : new Map()
const trCols = ['id', 'machine', 'file', 'state', 'code_evidence', 'page', 'plan', 'snapshot_from', 'action', 'snapshot_to', 'screenshot', '信息架构', '用户流程', '操作效率', '反馈机制', '视觉层级', '组件一致性', 'macos', 'a11y', 'finding', 'status', 'evidence', 'note']
const trRows = []
for (const m of machines) for (const s of STANDARD_STATES) if (/^存在/.test(m[s])) {
  const id = `TR-${m.machine}-${s}`
  const o = old.get(id) ?? {}
  trRows.push({ ...Object.fromEntries(trCols.map((c) => [c, o[c] ?? ''])), id, machine: m.machine, file: m.file, state: s, code_evidence: m[s] })
}
write('transitions.csv', trRows, trCols)
console.log(JSON.stringify({ matrix_filled: filled, matrix_cells: { 已定义: matrix.filter((r) => r.cell === '已定义').length, 有意忽略: matrix.filter((r) => r.cell === '有意忽略').length, 缺失: matrix.filter((r) => r.cell === '缺失').length }, diagrams: machines.length, transitions_rows: trRows.length }))
