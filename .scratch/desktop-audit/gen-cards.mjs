// 从代码枚举卡片类型：根 className 含 card（去掉 -actions/-title/-meta/-head/-reason 等子部件）+ *Card 组件。每类一行。
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseCsv } from './gen-inventory.mjs'
const HERE = dirname(fileURLToPath(import.meta.url)); const REPO = join(HERE, '..', '..')
const DIR = 'apps/sage-shell/src/product/app/desktop'
const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`
const found = new Map()
for (const f of readdirSync(join(REPO, DIR)).filter((f) => f.endsWith('.tsx')).sort()) {
  readFileSync(join(REPO, DIR, f), 'utf8').split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/className=\{?["'`]([^"'`]*)["'`]/g)) {
      for (const cls of m[1].split(/\s+/)) {
        if (!/card/.test(cls) || /-(actions|title|meta|head|reason|body|footer|label|row|grid|list|wrap)$/.test(cls)) continue
        if (!found.has(cls)) found.set(cls, { id: `CARD-${cls}`, type: cls, kind: 'className', source: `${DIR}/${f}:${i + 1}`, origin: '代码枚举' })
      }
    }
    const c = line.match(/function ([A-Z][A-Za-z]*Card[A-Za-z]*)\(/)
    if (c && !found.has(c[1])) found.set(c[1], { id: `CARD-${c[1]}`, type: c[1], kind: 'component', source: `${DIR}/${f}:${i + 1}`, origin: '代码枚举' })
  })
}
const STATES = ['默认', '悬停', '聚焦', '按下', '处理中', '成功', '失败', '禁用', '已处理', '已过期']
const VARIANTS = ['缺失', '超长', '超多条目', '图片加载失败', '多语言和emoji', '极端数字']
const cols = ['id', 'type', 'kind', 'source', 'origin', 'render', 'page', 'has_actions', ...STATES, ...VARIANTS, 'screenshots', 'status', 'note']
const path = join(HERE, 'cards.csv')
const old = existsSync(path) ? parseCsv(readFileSync(path, 'utf8')) : []
const rows = [...found.values()].map((r) => { const o = old.find((x) => x.id === r.id) ?? {}; return Object.fromEntries(cols.map((c) => [c, r[c] ?? o[c] ?? ''])) })
for (const o of old) if (o.origin === '实测发现' && !rows.some((r) => r.id === o.id)) rows.push(o)  // 实测发现行不删
writeFileSync(path, [cols.join(','), ...rows.map((r) => cols.map((c) => q(r[c])).join(','))].join('\n') + '\n')
console.log(JSON.stringify({ card_types: rows.length, className: rows.filter((r) => r.kind === 'className').length, component: rows.filter((r) => r.kind === 'component').length }))
