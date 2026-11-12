#!/usr/bin/env node
// Extract the effective color palette of the locked Figma file, split by usage kind
// (text fill / shape fill / stroke) and by screen theme scope. Read-only over figma.json.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const dir = dirname(fileURLToPath(import.meta.url))
const figma = JSON.parse(readFileSync(join(dir, 'figma.json'), 'utf8'))
const screens = readFileSync(join(dir, 'screens.csv'), 'utf8').split('\n').slice(1)
  .map(l => l.split(',')).filter(c => c[0])
  .map(c => ({ id: c[0], kind: c[7], node: c[3].replace(/(\d+)-(\d+)/, '$1:$2'), name: c[4] }))

const baseFrames = new Set(screens.filter(s => s.kind === 'base').map(s => s.node))
const darkFrames = new Set(screens.filter(s => /深色/.test(s.name)).map(s => s.node))
const styleFrames = new Set(screens.filter(s => s.kind === 'theme-variant' && !/深色/.test(s.name)).map(s => s.node))

function hex(c) {
  const col = c.color
  if (!col) return null
  const h = n => Math.round(n * 255).toString(16).padStart(2, '0')
  const a = col.a === undefined ? 1 : col.a
  return '#' + h(col.r) + h(col.g) + h(col.b) + (a < 1 ? Math.round(a * 255).toString(16).padStart(2, '0') : '')
}

// buckets: { scope: { text: Map color->{n, sizes}, fill: Map, stroke: Map color->{n,weights} } }
const scopes = { light: blank(), dark: blank(), style: blank() }
function blank() { return { text: new Map(), fill: new Map(), stroke: new Map() } }
function bump(map, key, sub) {
  if (!map.has(key)) map.set(key, { n: 0, ...(sub ? { [sub.k]: {} } : {}) })
  const e = map.get(key); e.n++
  if (sub) { const k = sub.k; e[k] ??= {}; e[k][sub.v] = (e[k][sub.v] || 0) + 1 }
}

function walk(n, scope) {
  if (!n || typeof n !== 'object') return
  let sc = scope
  if (n.type === 'FRAME' && baseFrames.has(n.id)) sc = 'light'
  else if (n.type === 'FRAME' && darkFrames.has(n.id)) sc = 'dark'
  else if (n.type === 'FRAME' && styleFrames.has(n.id)) sc = 'style'
  const inScope = sc !== null
  if (inScope && sc !== 'style') {
    const b = scopes[sc]
    if (n.type === 'TEXT' && Array.isArray(n.fills)) {
      for (const f of n.fills) if (f.type === 'SOLID' && f.visible !== false) {
        const c = hex(f); if (!c) continue
        bump(b.text, c, { k: 'sizes', v: n.style?.fontSize ?? '?' })
      }
    } else if (n.type !== 'CANVAS' && n.type !== 'SECTION') {
      if (Array.isArray(n.fills)) for (const f of n.fills) if (f.type === 'SOLID' && f.visible !== false) {
        const c = hex(f); if (c) bump(b.fill, c)
      }
      if (Array.isArray(n.strokes)) for (const f of n.strokes) if (f.type === 'SOLID' && f.visible !== false) {
        const c = hex(f); if (!c) continue
        bump(b.stroke, c, { k: 'weights', v: n.strokeWeight ?? '?' })
        if (f.opacity !== undefined && f.opacity < 1) bump(b.stroke, c + '@o' + f.opacity.toFixed(2))
      }
    }
  }
  const ch = n.children
  if (Array.isArray(ch)) for (const c of ch) walk(c, sc === null ? null : sc)
}
// need scope to propagate INSIDE base frames but stop at their boundary:
// walk() sets sc when entering a base frame; children inherit; siblings outside unaffected.
walk(figma.document, null)

const out = {}
for (const [scope, b] of Object.entries(scopes)) {
  out[scope] = {
    text: [...b.text.entries()].map(([c, e]) => ({ c, n: e.n, sizes: e.sizes })).sort((a, b) => b.n - a.n),
    fill: [...b.fill.entries()].map(([c, e]) => ({ c, n: e.n })).sort((a, b) => b.n - a.n),
    stroke: [...b.stroke.entries()].map(([c, e]) => ({ c, n: e.n, weights: e.weights ?? {} })).sort((a, b) => b.n - a.n),
  }
}
writeFileSync(join(dir, 'palette-extract.json'), JSON.stringify(out, null, 2))
for (const scope of ['light', 'dark']) {
  console.log('===', scope)
  console.log('TEXT:', out[scope].text.slice(0, 18).map(t => `${t.c}:${t.n}`).join(' '))
  console.log('FILL:', out[scope].fill.slice(0, 18).map(t => `${t.c}:${t.n}`).join(' '))
  console.log('STROKE:', out[scope].stroke.slice(0, 14).map(t => `${t.c}:${t.n}`).join(' '))
}
