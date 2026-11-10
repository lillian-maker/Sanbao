// 状态变量组合台账：每个状态机 ≤6 变量列全部组合，>6 变量列全部两两组合；自动标非法组合。
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseCsv } from './gen-inventory.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`
const vars = parseCsv(readFileSync(join(HERE, 'state-vars.csv'), 'utf8'))

function domain(v) {
  const init = v.init.trim(); const th = v.type_hint
  if (/^(true|false)$/.test(init) || /^boolean$/.test(th)) return ['true', 'false']
  const lits = [...th.matchAll(/'([^']+)'/g)].map((m) => m[1])
  if (lits.length >= 2 && lits.length <= 6) return lits
  if (/\|\s*null/.test(th) || init === 'null' || init === 'undefined') return ['null', '非null']
  if (/^\[\]$/.test(init) || /readonly .*\[\]|\[\]$/.test(th)) return ['空数组', '非空']
  if (/^''$/.test(init) || /^string$/.test(th)) return ['空串', '非空']
  return ['未设', '已设']
}
const ACTIVITY = /^(busy|loading|isLoading|pending|submitting|saving|refreshing|working|running|sending|deleting|creating|starting|probing|testing|reading|checking)$|Busy$|Loading$|Pending$/
const RESULT = /^(error|err|failure|record|result|response|message|notice|status|feedback)$|Error$|Record$|Result$|Message$/
function illegal(assign) {
  const act = assign.filter(([v, val]) => ACTIVITY.test(v) && val === 'true')
  if (act.length >= 2) return `两个进行中标志同时为真（${act.map((a) => a[0]).join('+')}）`
  const res = assign.filter(([v, val]) => RESULT.test(v) && val !== 'null' && val !== '空串' && val !== '未设' && val !== 'false' && val !== '空数组')
  if (act.length === 1 && res.length >= 1) return `进行中与结果同时存在（${act[0][0]}+${res[0][0]}）`
  return ''
}
const byMachine = new Map()
for (const v of vars) { if (!byMachine.has(v.machine)) byMachine.set(v.machine, []); byMachine.get(v.machine).push(v) }
const rows = []
for (const [machine, vs] of [...byMachine].sort()) {
  const doms = vs.map((v) => [v.var, domain(v)])
  if (vs.length <= 6) {
    let combos = [[]]
    for (const [name, d] of doms) combos = combos.flatMap((c) => d.map((val) => [...c, [name, val]]))
    combos.forEach((c, i) => rows.push({ id: `CB-${machine}-${i + 1}`, machine, mode: '全组合', vars: c.map((p) => p[0]).join(' '), combo: c.map((p) => `${p[0]}=${p[1]}`).join(' '), illegal: illegal(c) }))
  } else {
    let n = 0
    for (let i = 0; i < doms.length; i++) for (let j = i + 1; j < doms.length; j++)
      for (const a of doms[i][1]) for (const b of doms[j][1]) {
        const c = [[doms[i][0], a], [doms[j][0], b]]
        rows.push({ id: `CB-${machine}-${++n}`, machine, mode: '两两组合', vars: `${doms[i][0]} ${doms[j][0]}`, combo: c.map((p) => `${p[0]}=${p[1]}`).join(' '), illegal: illegal(c) })
      }
  }
}
const path = join(HERE, 'combos.csv')
const old = existsSync(path) ? new Map(parseCsv(readFileSync(path, 'utf8')).map((r) => [r.id, r])) : new Map()
const cols = ['id', 'machine', 'mode', 'vars', 'combo', 'illegal', 'status', 'evidence', 'note']
for (const r of rows) { const o = old.get(r.id) ?? {}; r.status = o.status ?? ''; r.evidence = o.evidence ?? ''; r.note = o.note ?? '' }
writeFileSync(path, [cols.join(','), ...rows.map((r) => cols.map((c) => q(r[c])).join(','))].join('\n') + '\n')
console.log(JSON.stringify({ combos: rows.length, illegal: rows.filter((r) => r.illegal).length, machines: byMachine.size, full: rows.filter((r) => r.mode === '全组合').length, pairwise: rows.filter((r) => r.mode === '两两组合').length }))
