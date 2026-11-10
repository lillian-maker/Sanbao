// 对 machines.csv 的 12 个标准状态做代码派生判定（存在/缺失/不适用），每格附 文件:行 证据。
// 人工复核可在 note 列覆盖；本脚本只填空格，不覆盖已填的格。
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseCsv, STANDARD_STATES } from './gen-inventory.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, '..', '..')
const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`

function spans(file) {
  const lines = readFileSync(join(REPO, file), 'utf8').split('\n')
  const starts = []
  lines.forEach((line, i) => {
    const fn = line.match(/^(?:export\s+)?(?:default\s+)?function\s+([A-Z][A-Za-z0-9_]*)\s*[<(]/) ||
      line.match(/^(?:export\s+)?const\s+([A-Z][A-Za-z0-9_]*)\s*(?::[^=]+)?=\s*(?:React\.)?(?:memo\()?(?:forwardRef[^(]*\()?\(?\s*(?:\{|[a-z_]|\))/) ||
      line.match(/^\s+(?:function\s+|const\s+)(use[A-Z][A-Za-z0-9_]*)\b/)
    if (fn) starts.push({ name: fn[1], line: i })
  })
  const out = {}
  starts.forEach((s, idx) => {
    const end = idx + 1 < starts.length ? starts[idx + 1].line : lines.length
    out[s.name] = { from: s.line, body: lines.slice(s.line, end) }
  })
  return out
}

// 每个标准状态：匹配到 → 存在（证据=行号）；组件有异步请求/外部数据 → 缺失；否则 不适用。
const PATTERNS = {
  '初始': [/useState\(|useState<|initial|default/i],
  '加载': [/\b(loading|isLoading|busy|pending|submitting|refreshing|inFlight|working|fetching|reading|state === 'reading'|'loading'|'pending')\b/],
  '空': [/\b(empty|length === 0|\.length\s*===\s*0|isEmpty|暂无|没有|尚未|无记录|EmptyState|empty-state)\b|暂无|尚无|没有/],
  '部分数据': [/\b(partial|truncat|MAX_|slice\(0|hasMore|loadMore|更多|\.slice\(|limit)\b|更多|截断/],
  '成功': [/\b(success|succeeded|done|complete|completed|saved|ok\b|'ready'|state === 'read'|已保存|已完成|已发送)\b|已保存|已完成|成功/],
  '错误': [/\b(error|failure|failed|reject|refused|catch\s*\(|Error\b|失败|错误)\b|失败|错误/],
  '重试': [/\b(retry|retries|重试|reload|refresh|重新读取|重新加载|again)\b|重试|重新/],
  '禁用': [/\b(disabled|readOnly|aria-disabled|canSubmit|locked|不可用)\b|禁用|不可用/],
  '离线': [/\b(offline|online|navigator\.onLine|网络|断网|unreachable|ECONNREFUSED)\b|离线|网络/],
  '权限不足': [/\b(forbidden|permission|denied|unauthori[sz]ed|policy|grant|权限|签出|signed-out|blocked)\b|权限|未登录/],
  '超时': [/\b(timeout|timed out|AbortSignal\.timeout|deadline|超时)\b|超时/],
  '取消': [/\b(cancel|cancelled|canceled|abort|AbortController|dismiss|取消|Esc|Escape|onClose)\b|取消|关闭/],
}
const ASYNC = /\b(await|fetch\(|request\(|\.then\(|useEffect\(|controller\.|service\.|invoke\(|post\(|read\()/

const rows = parseCsv(readFileSync(join(HERE, 'machines.csv'), 'utf8'))
const cache = {}
for (const r of rows) {
  const [fileStem, comp] = r.machine.split('::')
  cache[r.file] ??= spans(r.file)
  const span = cache[r.file][comp]
  if (!span) { r.note ||= `无法定位组件 ${comp} 的源码范围`; continue }
  const isAsync = span.body.some((l) => ASYNC.test(l))
  for (const st of STANDARD_STATES) {
    if (r[st]) continue
    const hits = []
    span.body.forEach((l, i) => { if (PATTERNS[st].some((p) => p.test(l))) hits.push(span.from + i + 1) })
    if (hits.length) r[st] = `存在 ${r.file.split('/').pop()}:${hits.slice(0, 3).join(',')}${hits.length > 3 ? `+${hits.length - 3}` : ''}`
    else if (st === '初始') r[st] = `存在 ${r.file.split('/').pop()}:${span.from + 1}`
    else if (['加载', '错误', '重试', '超时', '离线', '取消'].includes(st)) r[st] = isAsync ? '缺失' : '不适用 无异步请求'
    else if (st === '权限不足') r[st] = isAsync ? '缺失' : '不适用 无受保护调用'
    else if (st === '部分数据' || st === '空') r[st] = /\.map\(|\.length/.test(span.body.join('\n')) ? '缺失' : '不适用 无集合渲染'
    else r[st] = '缺失'
  }
  r.evidence ||= `${r.file}:${span.from + 1}-${span.from + span.body.length}`
  r.status ||= '代码判定'
}
const cols = ['machine', 'file', 'vars', ...STANDARD_STATES, 'status', 'evidence', 'note']
writeFileSync(join(HERE, 'machines.csv'), [cols.join(','), ...rows.map((r) => cols.map((c) => q(r[c])).join(','))].join('\n') + '\n')
const tally = Object.fromEntries(STANDARD_STATES.map((s) => [s, { 存在: 0, 缺失: 0, 不适用: 0 }]))
for (const r of rows) for (const s of STANDARD_STATES) tally[s][r[s].split(' ')[0]]++
console.log(JSON.stringify({ machines: rows.length, tally }))
