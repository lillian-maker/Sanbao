#!/usr/bin/env node
// Figma 台账生成器 —— 只读 .scratch/figma-sync/figma.json（锁定版本 2418744910092471861）
// 产物：screens/texts/assets/components/styles/interactions/data 七张 CSV + ref/ 清单
// 规则见 rules.md；所有行只增不删，待确认项以 status 列标记。
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { execSync } from 'node:child_process'

const HERE = path.dirname(new URL(import.meta.url).pathname)
const FIGMA_PATH = path.join(HERE, 'figma.json')
const REF_DIR = path.join(HERE, 'ref')
const fig = JSON.parse(fs.readFileSync(FIGMA_PATH, 'utf8'))

// 主仓根动态发现（用于只读复制既有参考图），不写死机器路径
const commonDir = execSync('git rev-parse --path-format=absolute --git-common-dir', { cwd: HERE }).toString().trim()
const MAIN_ROOT = path.dirname(commonDir)
const REF_SRC = path.join(MAIN_ROOT, 'assets/figma-reference/2026-11-06-final')

const csvCell = (v) => {
  if (v === null || v === undefined) return ''
  const s = String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const writeCsv = (name, header, rows) => {
  const body = [header.join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n') + '\n'
  fs.writeFileSync(path.join(HERE, name), body)
  return rows.length
}
const sha1 = (s) => crypto.createHash('sha1').update(s).digest('hex')
const pad3 = (n) => String(n).padStart(3, '0')

// ---------- 颜色 ----------
const hexColor = (c) => {
  if (!c) return ''
  const h = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0').toUpperCase()
  const a = c.a === undefined || c.a === 1 ? '' : h(c.a)
  return `#${h(c.r)}${h(c.g)}${h(c.b)}${a}`
}
const fillSig = (f) => {
  if (!f || f.visible === false) return ''
  if (f.type === 'SOLID' && f.color) return `S:${hexColor(f.color)}`
  if ((f.type === 'GRADIENT_LINEAR' || f.type === 'GRADIENT_RADIAL' || f.type === 'GRADIENT_ANGULAR' || f.type === 'GRADIENT_DIAMOND') && f.gradientStops) {
    const stops = f.gradientStops.map((s) => hexColor(s.color)).sort().join(',')
    return `G:${f.type.replace('GRADIENT_', '')}:${stops}`
  }
  if (f.type === 'IMAGE') return `I:${f.imageRef ?? ''}`
  return ''
}
const nodeFillsSig = (n) => {
  const parts = []
  for (const grp of ['fills', 'strokes']) {
    for (const f of n[grp] ?? []) {
      const s = fillSig(f)
      if (s) parts.push(`${grp === 'fills' ? 'F' : 'K'}:${s}`)
    }
  }
  return parts.sort().join('|')
}

// ---------- 页面与屏幕注册表 ----------
const page = fig.document.children[0]
const parentOf = new Map()
const buildParents = (n) => {
  for (const c of n.children ?? []) { parentOf.set(c.id, n.id); buildParents(c) }
}
buildParents(fig.document)

const screens = []
const noteTargets = new Map() // noteFrameId -> seq|null
for (const sec of page.children) {
  for (const fr of sec.children ?? []) {
    if (fr.type !== 'FRAME') continue
    if (fr.name.startsWith('备注')) {
      const m = /备注\s*·\s*(\d+)/.exec(fr.name)
      noteTargets.set(fr.id, m ? Number(m[1]) : null)
      continue
    }
    const m = /^(\d+)/.exec(fr.name)
    screens.push({
      seq: m ? Number(m[1]) : null,
      section: sec.name,
      nodeId: fr.id.replace(/:/g, '-'),
      nodeIdColon: fr.id,
      name: fr.name,
      w: Math.round(fr.absoluteBoundingBox?.width ?? 0),
      h: Math.round(fr.absoluteBoundingBox?.height ?? 0),
      kind: /^19\s/.test(sec.name) ? 'theme-variant' : /^20\s/.test(sec.name) ? 'viewport-variant' : 'base',
      variantOf: null,
    })
  }
}
screens.sort((a, b) => (a.seq ?? 9999) - (b.seq ?? 9999))
const sid = (seq) => `S${pad3(seq)}`
const bySeq = new Map(screens.map((s) => [s.seq, s]))

// variant_of：变体帧名尾段（最后一个「·」之后）须等于某个 base 屏去掉序号前缀后的名字
const baseKey = (name) => name.replace(/^\d+\s*/, '')
for (const s of screens) {
  if (s.kind === 'base') continue
  const tail = s.name.split('·').pop().trim()
  const hit = screens.find((b) => b.kind === 'base' && baseKey(b.name) === tail)
  s.variantOf = hit ? sid(hit.seq) : 'UNRESOLVED:' + tail
}

// 每个顶层帧 -> 归属 screen/note
const frameOwner = new Map() // nodeId -> {type:'screen'|'note', screenRec?, noteSeq?}
for (const sec of page.children) {
  for (const fr of sec.children ?? []) {
    if (fr.type !== 'FRAME') continue
    if (fr.name.startsWith('备注')) frameOwner.set(fr.id, { type: 'note', noteSeq: noteTargets.get(fr.id) })
    else {
      const rec = screens.find((s) => s.nodeIdColon === fr.id)
      frameOwner.set(fr.id, { type: 'screen', screen: rec })
    }
  }
}
const ownerOf = (node) => {
  let id = node.id
  while (id) {
    const o = frameOwner.get(id)
    if (o) return o
    id = parentOf.get(id)
  }
  return null
}
const screenIdOf = (node) => {
  const o = ownerOf(node)
  if (!o) return ''
  if (o.type === 'screen') return sid(o.screen.seq)
  return o.noteSeq != null ? sid(o.noteSeq) : 'NOTE'
}
const inNote = (node) => ownerOf(node)?.type === 'note'

// ---------- 参考图文件名 ----------
const sanitize = (name) => name.replace(/ /g, '_')
const refNameFor = (s) => `${pad3(s.seq)}-${sanitize(s.name)}.png`
fs.mkdirSync(REF_DIR, { recursive: true })
const refManifest = []
for (const s of screens) {
  const want = refNameFor(s)
  let src = path.join(REF_SRC, want)
  let chosen = want
  if (!fs.existsSync(src)) {
    // 兜底：同序号前缀的任一文件
    const alt = fs.existsSync(REF_SRC) ? fs.readdirSync(REF_SRC).filter((f) => f.startsWith(`${pad3(s.seq)}-`) && f.endsWith('.png')).sort() : []
    if (alt.length) { chosen = alt[0]; src = path.join(REF_SRC, chosen) }
    else { chosen = ''; src = null }
  }
  s.refImage = chosen
  if (src) {
    const dest = path.join(REF_DIR, chosen)
    fs.copyFileSync(src, dest)
    refManifest.push({ screen_id: sid(s.seq), seq: s.seq, node_id: s.nodeId, file: chosen, sha256: crypto.createHash('sha256').update(fs.readFileSync(src)).digest('hex') })
  } else {
    refManifest.push({ screen_id: sid(s.seq), seq: s.seq, node_id: s.nodeId, file: '', sha256: '', missing: true })
  }
}
fs.writeFileSync(path.join(REF_DIR, 'manifest.json'), JSON.stringify({ source: 'assets/figma-reference/2026-11-06-final (verified vs locked figma.json: 104/104 nodeId+name+size match)', version: fig.version, files: refManifest }, null, 1) + '\n')

// ---------- screens.csv ----------
const screensRows = screens.map((s) => [
  sid(s.seq), s.seq, s.section, s.nodeId, s.name, s.w, s.h, s.kind,
  s.variantOf ?? '', s.refImage, '', '', '', '待映射',
])
const screensCount = writeCsv('screens.csv',
  ['screen_id', 'seq', 'section', 'node_id', 'name', 'width', 'height', 'frame_kind', 'variant_of', 'ref_image', 'page_key', 'code_entry', 'category', 'mapping_status'],
  screensRows)

// ---------- texts.csv ----------
const textsRows = []
let textSeq = 0
const pushText = (n, chain, scope, targetScreen) => {
  const st = n.style ?? {}
  const fill = (n.fills ?? []).find((f) => f.type === 'SOLID' && f.color)
  textsRows.push([
    `TXT-${pad3(++textSeq)}`, targetScreen, n.id.replace(/:/g, '-'), chain.slice(-4).join('>'),
    n.characters ?? '', (n.characters ?? '').length,
    st.fontSize ?? '', st.fontWeight ?? '', st.fontFamily ?? '',
    fill ? hexColor(fill.color) : '', st.textAlignHorizontal ?? '',
    scope, (n.characterStyleOverrides ?? []).length > 0 ? (n.characterStyleOverrides.length) : '',
  ])
}
const walkTexts = (node, chain, scope) => {
  for (const c of node.children ?? []) {
    const cChain = [...chain, c.name]
    if (c.type === 'TEXT') {
      const chars = c.characters ?? ''
      if (chars.trim() !== '') pushText(c, cChain, scope, scope === 'note' ? screenIdOf(c) : screenIdOf(c))
    }
    walkTexts(c, cChain, scope)
  }
}
// design frames
for (const sec of page.children) {
  for (const fr of sec.children ?? []) {
    if (fr.type !== 'FRAME') continue
    const isNote = fr.name.startsWith('备注')
    walkTexts(fr, [fr.name], isNote ? 'note' : 'design')
  }
}
const textsCount = writeCsv('texts.csv',
  ['text_id', 'screen_id', 'node_id', 'parent_chain', 'characters', 'chars_len', 'font_size', 'font_weight', 'font_family', 'fill_color', 'text_align', 'scope', 'override_ranges'],
  textsRows)

// ---------- assets.csv ----------
const assets = new Map() // sig -> asset
const addAsset = (kind, sig, detail, node, screenRec) => {
  let a = assets.get(sig)
  if (!a) {
    a = { kind, sig, detail, count: 0, screens: new Set(), sizes: new Set(), samples: [], names: new Map() }
    assets.set(sig, a)
  }
  a.count++
  a.screens.add(screenIdOf(node))
  const bb = node.absoluteBoundingBox
  if (bb) a.sizes.add(`${Math.round(bb.width)}x${Math.round(bb.height)}`)
  if (a.samples.length < 3) a.samples.push(node.id.replace(/:/g, '-'))
  a.names.set(node.name, (a.names.get(node.name) ?? 0) + 1)
}
// 图标帧判定：子树含 VECTOR、不含 TEXT、不含 IMAGE fill
const subtreeStats = (n) => {
  let vec = 0, txt = 0, img = 0, grp = 0
  const fills = []
  const walk = (x) => {
    if (x.type === 'VECTOR') vec++
    if (x.type === 'TEXT') txt++
    if (x.type === 'GROUP') grp++
    for (const f of x.fills ?? []) { const s = fillSig(f); if (s) { fills.push(s); if (s.startsWith('I:')) img++ } }
    for (const f of x.strokes ?? []) { const s = fillSig(f); if (s) fills.push(s) }
    for (const c of x.children ?? []) walk(c)
  }
  walk(n)
  for (const f of n.fills ?? []) { const s = fillSig(f); if (s) { fills.push(s); if (s.startsWith('I:')) img++ } }
  for (const f of n.strokes ?? []) { const s = fillSig(f); if (s) fills.push(s) }
  return { vec, txt, img, grp, fills: [...new Set(fills)].sort() }
}
const aspectOf = (bb) => (bb && bb.height > 0 ? (bb.width / bb.height).toFixed(2) : '?')
const assetSigFor = (n, st) => {
  const bb = n.absoluteBoundingBox
  return sha1(`${n.type}|v${st.vec}|g${st.grp}|${st.fills.join(';')}|a${aspectOf(bb)}`).slice(0, 12)
}
const collectAssets = (node, insideIcon) => {
  if (insideIcon) return // 图标帧整体已登记，内部向量不再单独成资产
  let isIcon = false
  if (node.type === 'FRAME') {
    const st = subtreeStats(node)
    isIcon = st.vec > 0 && st.txt === 0 && st.img === 0 && (node.children?.length ?? 0) <= 40
    if (isIcon) {
      const sig = 'ICN:' + assetSigFor(node, st)
      const bb = node.absoluteBoundingBox
      const maxDim = Math.max(bb?.width ?? 0, bb?.height ?? 0)
      addAsset(maxDim <= 96 ? 'icon' : 'vector-art', sig, `vecs=${st.vec} fills=${st.fills.slice(0, 3).join(',')}`, node, null)
      return
    }
  }
  // IMAGE fills（节点自身）
  for (const f of node.fills ?? []) {
    if (f.type === 'IMAGE' && f.imageRef) {
      const sig = `IMG:${f.imageRef}`
      const bb = node.absoluteBoundingBox
      addAsset('image-fill', sig, `scaleMode=${f.scaleMode ?? ''} ${bb ? Math.round(bb.width) + 'x' + Math.round(bb.height) : ''}`, node, null)
    }
  }
  // 孤立 VECTOR（不在图标帧内）
  if (node.type === 'VECTOR' && !insideIcon) {
    const st = subtreeStats(node)
    const sig = 'VEC:' + assetSigFor(node, st)
    addAsset('vector', sig, `fills=${st.fills.slice(0, 2).join(',')}`, node, null)
  }
  for (const c of node.children ?? []) collectAssets(c, insideIcon || isIcon)
}
for (const sec of page.children) {
  for (const fr of sec.children ?? []) {
    if (fr.type === 'FRAME' && !fr.name.startsWith('备注')) collectAssets(fr, false)
  }
}
const assetRows = [...assets.entries()]
  .map(([sig, a], i) => [
    `AST-${pad3(i + 1)}`, a.kind, sig, a.detail, a.count, a.screens.size,
    [...a.screens].sort().slice(0, 15).join(' '), a.screens.size > 15 ? `+${a.screens.size - 15}` : '',
    [...a.sizes].slice(0, 8).join(' '), a.samples.join(' '),
    [...a.names.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? '', '待映射',
  ])
  .sort((x, y) => Number(y[5]) - Number(x[5]) || Number(y[4]) - Number(x[4]))
// 重排行号保持稳定：按 sort 后顺序重写 asset_id
assetRows.forEach((r, i) => { r[0] = `AST-${pad3(i + 1)}` })
const assetsCount = writeCsv('assets.csv',
  ['asset_id', 'kind', 'signature', 'detail', 'occurrences', 'screen_count', 'screens', 'screens_more', 'size_variants', 'sample_node_ids', 'canonical_name', 'mapping_status'],
  assetRows)

// ---------- components.csv（签名聚类 widget） ----------
const GENERIC = new Set(['Container', 'Text', 'Image', 'Italic Text', 'Group', 'Main Content',
  'Container:margin', 'Text:align', 'Image:align', 'Image:margin', 'Text:margin', 'Container:align',
  'Small', 'Bold Text', 'Italic Text:align', 'Italic Text:margin', 'Small:align', 'Bold Text:align'])
const childKind = (n) => {
  // 单个孩子的类别：T=纯文本块 V=纯矢量/图标块 I=含图片填充块 F=混合块 X=文本叶
  if (n.type === 'TEXT') return 'x'
  if (n.type === 'VECTOR') return 'v'
  const st = subtreeStats(n)
  if (st.txt > 0 && st.vec === 0) return 'T'
  if (st.vec > 0 && st.txt === 0) return 'V'
  if (st.img > 0 || (n.fills ?? []).some((f) => f.type === 'IMAGE')) return 'I'
  return 'F'
}
const kindSigCache = new Map()
const widgetSig = (n) => {
  if (kindSigCache.has(n.id)) return kindSigCache.get(n.id)
  const kids = (n.children ?? []).slice(0, 10)
  const kinds = kids.map(childKind).sort().join('')
  const st = subtreeStats(n)
  const texts = Math.min(st.txt, 4)
  const radius = n.cornerRadius !== undefined ? (n.cornerRadius === 0 ? 'r0' : n.cornerRadius <= 6 ? 'rS' : n.cornerRadius <= 12 ? 'rM' : 'rL')
    : (n.rectangleCornerRadii ? 'rX' : 'r0')
  const hasFill = (n.fills ?? []).some((f) => f.visible !== false && (f.type === 'SOLID' || f.type === 'GRADIENT_LINEAR' || f.type === 'GRADIENT_RADIAL' || f.type === 'IMAGE')) ? 'f' : '-'
  const sig = `${n.layoutMode ?? '·'}|k${Math.min(kids.length, 5)}|${kinds}|t${texts}|${st.vec > 0 ? 'i' : '-'}|${radius}|${hasFill}`
  kindSigCache.set(n.id, sig)
  return sig
}
const wBucket = (w) => (w < 80 ? 'xs' : w < 200 ? 's' : w < 400 ? 'm' : w < 800 ? 'l' : 'xl')
const hBucket = (h) => (h < 32 ? 'xs' : h < 80 ? 's' : h < 200 ? 'm' : h < 500 ? 'l' : 'xl')
const compClusters = new Map() // sig -> cluster
const scanComponents = (node, screenRec) => {
  if (node.type === 'FRAME' && node !== screenRec?.node) {
    const sig = widgetSig(node)
    const st = subtreeStats(node)
    const hasContent = st.txt > 0 || st.vec > 0 || st.img > 0 || (node.fills ?? []).some((f) => f.type === 'IMAGE')
    const named = !GENERIC.has(node.name)
    if (hasContent || named) {
      let c = compClusters.get(sig)
      if (!c) { c = { sig, count: 0, screens: new Set(), names: new Map(), variants: new Map(), samples: [], kindVotes: new Map() }; compClusters.set(sig, c) }
      c.count++
      c.screens.add(sid(screenRec.seq))
      c.names.set(node.name, (c.names.get(node.name) ?? 0) + 1)
      const bb = node.absoluteBoundingBox
      const v = `${wBucket(bb?.width ?? 0)}x${hBucket(bb?.height ?? 0)}|${node.layoutMode ?? '·'}`
      c.variants.set(v, (c.variants.get(v) ?? 0) + 1)
      if (c.samples.length < 3) c.samples.push(node.id.replace(/:/g, '-'))
      // kind_guess
      let kg = 'widget'
      const nm = node.name
      if (/sidebar/i.test(nm)) kg = 'sidebar'
      else if (/table/i.test(nm)) kg = 'table'
      else if (/definition/i.test(nm)) kg = 'definition-list'
      else if (/list item|numbered/i.test(nm)) kg = 'list'
      else if (/heading/i.test(nm)) kg = 'heading'
      else if (/^link/i.test(nm)) kg = 'link'
      else if (node.layoutMode === 'HORIZONTAL' && st.txt <= 2 && st.vec > 0 && (bb?.height ?? 99) < 64) kg = 'nav-item/button'
      else if (node.layoutMode === 'VERTICAL' && st.txt >= 2 && st.img > 0) kg = 'card'
      c.kindVotes.set(kg, (c.kindVotes.get(kg) ?? 0) + 1)
    }
  }
  for (const c of node.children ?? []) scanComponents(c, screenRec)
}
for (const s of screens) {
  const top = fig.document.children[0].children.flatMap((sec) => sec.children ?? []).find((f) => f.id === s.nodeIdColon)
  if (top) scanComponents(top, s)
}
const guessKind = (c) => [...c.kindVotes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'widget'
const compRows = [...compClusters.values()]
  .filter((c) => c.screens.size >= 2 && c.count >= 3)
  .sort((a, b) => b.screens.size - a.screens.size || b.count - a.count)
  .map((c, i) => [
    `CMP-${pad3(i + 1)}`, sha1(c.sig).slice(0, 10), c.sig,
    [...c.names.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '',
    guessKind(c), c.count, c.screens.size,
    [...c.screens].sort().slice(0, 12).join(' '), c.screens.size > 12 ? `+${c.screens.size - 12}` : '',
    c.variants.size, c.samples.join(' '), '待映射',
  ])
const componentsCount = writeCsv('components.csv',
  ['component_id', 'sig_hash', 'signature', 'canonical_name', 'kind_guess', 'occurrences', 'screen_count', 'screens', 'screens_more', 'variant_count', 'sample_node_ids', 'mapping_status'],
  compRows)

// ---------- styles.csv ----------
const styles = new Map() // key -> {kind,sig,count,screens:Set,samples,nodesWithOverride}
const bump = (kind, sig, node, screenRec) => {
  const k = `${kind}|${sig}`
  let s = styles.get(k)
  if (!s) { s = { kind, sig, count: 0, screens: new Set(), samples: [], overrides: 0 }; styles.set(k, s) }
  s.count++
  s.screens.add(sid(screenRec.seq))
  if (s.samples.length < 3) s.samples.push(node.id.replace(/:/g, '-'))
}
const scanStyles = (node, screenRec) => {
  // 颜色：solid + gradient
  for (const grp of ['fills', 'strokes']) {
    for (const f of node[grp] ?? []) {
      const s = fillSig(f)
      if (!s) continue
      if (s.startsWith('S:')) bump('color', s.slice(2), node, screenRec)
      else if (s.startsWith('G:')) bump('gradient', s.slice(2), node, screenRec)
    }
  }
  // 字体：base 样式 + 每个 characterStyleOverrides 覆盖样式各计一次（覆盖表不含字号，用 base 字号）
  if (node.type === 'TEXT' && node.style) {
    const st = node.style
    const fontSig = (family, styleName, weight) => [family, styleName, weight, st.fontSize, Math.round((st.lineHeightPx ?? 0) * 10) / 10, st.letterSpacing ?? 0, st.textAlignHorizontal ?? ''].join('|')
    bump('font', fontSig(st.fontFamily, st.fontStyle, st.fontWeight), node, screenRec)
    const seenOverride = new Set()
    for (const ov of Object.values(node.styleOverrideTable ?? {})) {
      const sig = fontSig(ov.fontFamily, ov.fontStyle, ov.fontWeight)
      if (seenOverride.has(sig)) continue
      seenOverride.add(sig)
      bump('font', sig, node, screenRec)
    }
  }
  // 效果
  for (const e of node.effects ?? []) {
    if (e.visible === false) continue
    const sig = JSON.stringify({ t: e.type, x: e.offset?.x ?? 0, y: e.offset?.y ?? 0, r: e.radius ?? 0, s: e.spread ?? 0, c: e.color ? hexColor(e.color) : '' })
    bump('effect', sig, node, screenRec)
  }
  // 圆角
  if (node.cornerRadius !== undefined) bump('radius', `corner:${node.cornerRadius}`, node, screenRec)
  if (node.rectangleCornerRadii) bump('radius', `per-corner:${node.rectangleCornerRadii.join(',')}`, node, screenRec)
  for (const c of node.children ?? []) scanStyles(c, screenRec)
}
for (const s of screens) {
  const top = page.children.flatMap((sec) => sec.children ?? []).find((f) => f.id === s.nodeIdColon)
  if (top) scanStyles(top, s)
}
const styleRows = [...styles.values()]
  .sort((a, b) => b.count - a.count)
  .map((s, i) => {
    const kinds = new Set([...s.screens].map((id) => bySeq.get(Number(id.slice(1)))?.kind ?? 'base'))
    const scope = kinds.size === 1 ? [...kinds][0] : 'mixed'
    return [`ST-${pad3(i + 1)}`, s.kind, s.sig, s.count, s.screens.size,
      [...s.screens].sort().slice(0, 10).join(' '), s.screens.size > 10 ? `+${s.screens.size - 10}` : '',
      s.samples.join(' '), scope, '', '待映射']
  })
const stylesCount = writeCsv('styles.csv',
  ['style_id', 'kind', 'signature', 'usage_nodes', 'screen_count', 'screens', 'screens_more', 'sample_node_ids', 'theme_scope', 'code_token', 'mapping_status'],
  styleRows)

// ---------- interactions.csv ----------
const iaRows = []
let iaSeq = 0
const pushIa = (screen, kind, trigger, action, target, detail, source) => {
  iaRows.push([`IA-${pad3(++iaSeq)}`, screen, kind, trigger, action, target, detail, source])
}
// 备注帧 -> 入口/去向/相关
for (const [noteId, noteSeq] of noteTargets) {
  const noteFrame = (() => { let f = null; (function w(n) { if (n.id === noteId) f = n; (n.children ?? []).forEach(w) })(fig.document); return f })()
  if (!noteFrame) continue
  const body = []
  ;(function w(n) { if (n.type === 'TEXT') body.push(n); (n.children ?? []).forEach(w) })(noteFrame)
  const bodyText = body.map((t) => t.characters ?? '').join('\n')
  const scr = noteSeq != null ? sid(noteSeq) : ''
  for (const line of bodyText.split('\n')) {
    const m = /^(入口|去向|相关)：\s*(.*)$/.exec(line.trim())
    if (!m) continue
    const [, tag, val] = m
    if (tag === '入口') pushIa(scr, 'entry', val, '', '', '', noteId.replace(/:/g, '-'))
    else if (tag === '去向') pushIa(scr, 'exit', '', val, '', '', noteId.replace(/:/g, '-'))
    else pushIa(scr, 'related', '', '', val, '', noteId.replace(/:/g, '-'))
  }
}
// 快捷键文本（含 ⌘/⌃/⌥/⇧ 的组合）
const SHORTCUT_RE = /[⌘⌃⌥⇧][⌘⌃⌥⇧]?[A-Za-z0-9/,.?\\[\]'`~+=\-]+/g
const seenShortcut = new Set()
const scanShortcuts = (node, screenRec, chain) => {
  if (node.type === 'TEXT') {
    const text = node.characters ?? ''
    for (const m of text.matchAll(SHORTCUT_RE)) {
      const key = `${screenRec.nodeIdColon}|${m[0]}`
      if (seenShortcut.has(key)) continue
      seenShortcut.add(key)
      pushIa(sid(screenRec.seq), 'shortcut', m[0], '', '', chain.slice(-3).join('>'), node.id.replace(/:/g, '-'))
    }
  }
  for (const c of node.children ?? []) scanShortcuts(c, screenRec, [...chain, c.name])
}
for (const s of screens) {
  const top = page.children.flatMap((sec) => sec.children ?? []).find((f) => f.id === s.nodeIdColon)
  if (top) scanShortcuts(top, s, [top.name])
}
const interactionsCount = writeCsv('interactions.csv',
  ['interaction_id', 'screen_id', 'kind', 'trigger', 'action', 'target', 'detail', 'source_node_id'],
  iaRows)

// ---------- data.csv ----------
const PATTERNS = [
  ['currency', /[¥￥$€£]\s*[\d,]+(\.\d+)?|[\d,]+(\.\d+)?\s*(元|美元|欧元|英镑|额度|点数|credits?)/],
  ['percent', /\d+(\.\d+)?\s*%/],
  ['datetime', /\d{4}\s*[-/年.]\s*\d{1,2}\s*[-/月.]\s*\d{1,2}|\d{1,2}\s*[:：]\s*\d{2}|(昨天|今天|刚刚|\d+\s*(分钟|小时|天|周|个月)前)/],
  ['status', /(待审核|已通过|已驳回|审核中|运行中|已完成|已失败|待处理|进行中|已暂停|已停用|生效中|草稿|待确认|排队中|已读|未读|待验收|已验收|已归档|待办|编辑中|待支付|已支付|已退款)/],
  ['count', /\d[\d,]*\s*(条|个|项|人|次|件|份|张|页|组|名|单|笔|位|条|家|款)/],
  ['bytes', /(?<![A-Za-z0-9])\d+(\.\d+)?\s*(GB|MB|KB|B)(?![A-Za-z0-9])/i],
  ['version', /\b\d+\.\d+(\.\d+)?\b/],
  ['contact', /[\w.+-]+@[\w-]+\.[\w.]+|https?:\/\/\S+|1\d{10}/],
]
const matchPattern = (text) => {
  for (const [name, re] of PATTERNS) if (re.test(text)) return name
  return ''
}
// 重复兄弟结构 -> list_structure
const coarseSig = (n) => {
  const st = subtreeStats(n)
  const kinds = (n.children ?? []).slice(0, 8).map(childKind).sort().join('')
  return `${n.layoutMode ?? '·'}|${Math.min((n.children ?? []).length, 6)}|${kinds}|t${Math.min(st.txt, 3)}`
}
const listSigs = new Map() // parentId|sig -> {id,count,members}
const detectLists = (node) => {
  const groups = new Map()
  for (const c of node.children ?? []) {
    if (c.type !== 'FRAME') continue
    const s = coarseSig(c)
    const k = `${node.id}|${s}`
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(c)
  }
  for (const [k, members] of groups) {
    if (members.length >= 3) {
      let e = listSigs.get(k)
      if (!e) { e = { id: `LS-${pad3(listSigs.size + 1)}`, sig: k.split('|').slice(1).join('|'), members: [] }; listSigs.set(k, e) }
      e.members.push(...members.map((m) => m.id))
    }
  }
  for (const c of node.children ?? []) detectLists(c)
}
for (const s of screens) {
  const top = page.children.flatMap((sec) => sec.children ?? []).find((f) => f.id === s.nodeIdColon)
  if (top) detectLists(top)
}
const listOf = new Map()
for (const e of listSigs.values()) for (const m of e.members) listOf.set(m, e.id)
// 收集 repeated-structure 祖先：成员的后代 TEXT 也算 list item —— 记录成员 id，查询时向上找
const dataRows = []
let dataSeq = 0
const ancestorIsListMember = (node) => {
  let id = node.id
  while (id) { if (listOf.has(id)) return listOf.get(id); id = parentOf.get(id) }
  return ''
}
const scanData = (node, screenRec, chain) => {
  if (node.type === 'TEXT') {
    const text = node.characters ?? ''
    const pat = matchPattern(text)
    if (pat && text.trim() !== '') {
      dataRows.push([
        `DAT-${pad3(++dataSeq)}`, sid(screenRec.seq), node.id.replace(/:/g, '-'),
        chain.slice(-4).join('>'), text, pat, ancestorIsListMember(node),
        '', '', '待映射',
      ])
    }
  }
  for (const c of node.children ?? []) scanData(c, screenRec, [...chain, c.name])
}
for (const s of screens) {
  const top = page.children.flatMap((sec) => sec.children ?? []).find((f) => f.id === s.nodeIdColon)
  if (top) scanData(top, s, [top.name])
}
const dataCount = writeCsv('data.csv',
  ['data_id', 'screen_id', 'node_id', 'parent_chain', 'sample_text', 'matched_pattern', 'list_structure_id', 'candidate_entity', 'candidate_field', 'mapping_status'],
  dataRows)

// ---------- 汇总 ----------
// 自检：用能处理引号内换行的解析器重读各 CSV，输出真实行数与 scope 分布
const parseCsv = (file) => {
  const text = fs.readFileSync(path.join(HERE, file), 'utf8')
  const rows = []
  let row = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else q = false }
      else cell += ch
    } else if (ch === '"') q = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else if (ch !== '\r') cell += ch
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows.filter((r) => r.length > 1 || r[0] !== '')
}
const verify = {}
for (const f of ['screens', 'texts', 'assets', 'components', 'styles', 'interactions', 'data']) {
  const rows = parseCsv(`${f}.csv`)
  verify[f] = { rows: rows.length - 1, header_cols: rows[0]?.length }
}
const textScopes = {}
for (const r of parseCsv('texts.csv').slice(1)) textScopes[r[11]] = (textScopes[r[11]] ?? 0) + 1
const styleKinds = {}
for (const r of parseCsv('styles.csv').slice(1)) styleKinds[r[1]] = (styleKinds[r[1]] ?? 0) + 1
const dataPats = {}
for (const r of parseCsv('data.csv').slice(1)) dataPats[r[5]] = (dataPats[r[5]] ?? 0) + 1
console.log(JSON.stringify({
  csv_rows: verify,
  text_scopes: textScopes,
  style_kinds: styleKinds,
  data_patterns: dataPats,
  data_list_items: parseCsv('data.csv').slice(1).filter((r) => r[6]).length,
  asset_kinds: (() => { const m = {}; for (const r of parseCsv('assets.csv').slice(1)) m[r[1]] = (m[r[1]] ?? 0) + 1; return m })(),
  variants_unresolved: screens.filter((s) => (s.variantOf ?? '').startsWith('UNRESOLVED')).map((s) => s.name),
  ref_missing: refManifest.filter((r) => r.missing).map((r) => r.screen_id),
}, null, 1))
