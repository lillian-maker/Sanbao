#!/usr/bin/env node
// 第 3 步比对器：shots/*.json|png vs 台账 -> diff.csv
// 文本：Figma characters 逐字（去空白）在 DOM innerText 中定位
// 样式：Figma signature vs 渲染页 styleSet（computed styles 集合）
// 视觉：ref PNG vs 截图 PNG 像素差（sips 转 BMP 后逐像素比较）
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'

const HERE = path.dirname(new URL(import.meta.url).pathname)
const SHOTS = path.join(HERE, 'shots')
const REF = path.join(HERE, 'ref')

const parseCsv = (file) => {
  const text = fs.readFileSync(path.join(HERE, file), 'utf8')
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
  return rows.filter((r) => r.length > 1 || r[0] !== '')
}
const csvCell = (v) => {
  if (v === null || v === undefined) return ''
  const s = String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// shot -> Figma screen ids
const SHOT_SCREENS = {
  S003: ['S003'], S015: ['S015'], S016: ['S016'], S020: ['S020'], S021: ['S021'],
  S026: ['S026'], S027: ['S027'], S029: ['S029'], S030: ['S030'], S032: ['S032'],
  S039: ['S039'], S043: ['S043'], S047: ['S047'], S054: ['S054'], S057: ['S057'],
  S061: ['S061'], S063: ['S063'],
  'settings-profile': ['S067'], 'settings-appearance': ['S068', 'S080', 'S081'],
  'settings-shortcuts': ['S071'], 'settings-models': ['S072'], 'settings-extensions': ['S073'],
  'settings-security': ['S074'], 'settings-diagnostics': ['S079'],
  'settings-enterprise-members': ['S075'], 'settings-enterprise-quota': ['S076'],
  'settings-enterprise-policy': ['S077'], 'settings-enterprise-offboarding': ['S078'],
}
const shotFiles = fs.readdirSync(SHOTS).filter((f) => f.endsWith('.json')).map((f) => f.replace('.json', ''))
const capturedScreens = new Set(Object.values(SHOT_SCREENS).flat())
const VARIANT_SCREENS = new Set([...Array(15).keys()].map((i) => `S${String(84 + i).padStart(3, '0')}`).concat([...Array(6).keys()].map((i) => `S${String(99 + i).padStart(3, '0')}`)))

const shots = {}
for (const name of shotFiles) shots[name] = JSON.parse(fs.readFileSync(path.join(SHOTS, `${name}.json`), 'utf8'))

const stripWs = (s) => (s ?? '').replace(/\s+/g, '')
const screenText = new Map() // shotName -> normalized dom text
const screenStyleSet = new Map()
for (const [name, screens] of Object.entries(SHOT_SCREENS)) {
  const d = shots[name]
  if (!d) continue
  for (const sid of screens) {
    if (!screenText.has(sid)) {
      screenText.set(sid, stripWs(d.text ?? ''))
      screenStyleSet.set(sid, new Set(d.styleSet ?? []))
    }
  }
}

// data.csv 样本文案集合（区分 缺失-文案 vs 缺失-数据）
const dataSamples = new Set()
for (const r of parseCsv('data.csv').slice(1)) if (r[9] !== '排除-静态文案') dataSamples.add(stripWs(r[4]))

const diffRows = []
let n = 0
const push = (screen, ledger, item, figma, code, type, status, reason = '') => {
  diffRows.push([`D${String(++n).padStart(5, '0')}`, screen, ledger, item, figma, code, type, status, reason])
}

// ---------- 1. texts ----------
const texts = parseCsv('texts.csv')
const tHead = texts[0]
for (const r of texts.slice(1)) {
  const [tid, sid, , , chars, , , , , , , scope] = r
  const item = `${tid}:${(chars ?? '').slice(0, 40)}`
  if (scope === 'note') { push(sid, 'texts', item, chars, '', '文案', '排除', '备注帧内容，已入 interactions/texts scope=note'); continue }
  if (VARIANT_SCREENS.has(sid)) { push(sid, 'texts', item, chars, '', '文案', '排除', '变体帧与基础帧同页，文本由基础帧比对覆盖'); continue }
  const dom = screenText.get(sid)
  if (dom === undefined) { push(sid, 'texts', item, chars, '', '文案', '问我', '该屏未能静态渲染（子状态需交互或无代码入口）'); continue }
  const needle = stripWs(chars)
  if (needle === '') { push(sid, 'texts', item, chars, '', '文案', '排除', '空白文本节点'); continue }
  if (dom.includes(needle)) push(sid, 'texts', item, chars, 'DOM已含', '文案', '一致')
  else if (dataSamples.has(needle)) push(sid, 'texts', item, chars, '', '文案', '缺失', '数据样本文案，待真实数据核对')
  else push(sid, 'texts', item, chars, '', '文案', '缺失', 'Figma 文案未出现在渲染页面')
}

// ---------- 2. styles ----------
const styles = parseCsv('styles.csv')
const rgbToHex = (v) => {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(v ?? '')
  if (!m) return null
  if (m[4] !== undefined && Number(m[4]) < 0.95) return null
  return `#${[m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
}
const cssColorSet = (sid) => {
  const set = new Set()
  for (const entry of screenStyleSet.get(sid) ?? []) {
    const parts = entry.split('|')
    for (const v of [parts[0], parts[1]]) { const h = rgbToHex(v); if (h) set.add(h) }
  }
  return set
}
const fontSet = (sid) => {
  const set = new Set()
  for (const entry of screenStyleSet.get(sid) ?? []) {
    const p = entry.split('|')
    set.add(`${p[2]}|${p[3]}|${p[4]}`)
  }
  return set
}
const radiusSet = (sid) => {
  const set = new Set()
  for (const entry of screenStyleSet.get(sid) ?? []) {
    const p = entry.split('|')
    const m = /(\d+(?:\.\d+)?)px/.exec(p[5] ?? '')
    if (m) set.add(Number(m[1]))
  }
  return set
}
const styleColorCache = new Map(), styleFontCache = new Map(), styleRadiusCache = new Map()
for (const r of styles.slice(1)) {
  const [sid, kind, sig, , , screensCol] = r
  const screens = (screensCol ?? '').split(/\s+/).filter(Boolean)
  const targets = screens.filter((s) => !VARIANT_SCREENS.has(s))
  if (targets.length === 0) { push('-', 'styles', `${sid}:${sig.slice(0, 30)}`, sig, '', '样式', '排除', '仅出现在变体帧'); continue }
  for (const s of targets) {
    if (!capturedScreens.has(s)) { push(s, 'styles', `${sid}:${sig.slice(0, 30)}`, sig, '', '样式', '问我', '该屏未渲染'); continue }
    if (!styleColorCache.has(s)) { styleColorCache.set(s, cssColorSet(s)); styleFontCache.set(s, fontSet(s)); styleRadiusCache.set(s, radiusSet(s)) }
    if (kind === 'color') {
      const hex = sig.startsWith('#') ? sig.toUpperCase() : null
      const hit = hex && styleColorCache.get(s).has(hex)
      push(s, 'styles', `${sid}`, sig, hit ? '页面 computed colors 含此值' : '', '颜色', hit ? '一致' : '缺失', hit ? '' : '该屏 Figma 颜色未出现在渲染 computed styles')
    } else if (kind === 'font') {
      const [fam, , weight, size] = sig.split('|')
      const famHit = [...styleFontCache.get(s)].some((f) => f.split('|')[0].includes(fam))
      const sizeHit = [...styleFontCache.get(s)].some((f) => Number.parseFloat(f.split('|')[1]) === Number(size) && f.split('|')[2] === weight)
      const status = famHit ? (sizeHit ? '一致' : '有差异') : '缺失'
      push(s, 'styles', `${sid}`, sig, famHit ? (sizeHit ? '字体族/字号/字重均命中' : '字体族命中但字号或字重缺失') : '字体族未出现', '字体', status, famHit ? '' : `Figma 字体 ${fam} 未加载`)
    } else if (kind === 'radius') {
      const px = Number((/corner:(\d+)/.exec(sig) ?? [])[1])
      const hit = px !== undefined && styleRadiusCache.get(s).has(px)
      push(s, 'styles', `${sid}`, sig, hit ? `圆角 ${px}px 存在` : '', '圆角', hit ? '一致' : '缺失', hit ? '' : `圆角 ${px}px 未出现在渲染样式`)
    } else {
      push(s, 'styles', `${sid}`, sig.slice(0, 60), '', '样式', '问我', `${kind} 需视觉/效果核对`)
    }
  }
}

// ---------- 3. 视觉像素差（BMP） ----------
const bmp = (pngPath) => {
  const tmp = pngPath + '.bmp'
  execSync(`sips -s format bmp "${pngPath}" --out "${tmp}" >/dev/null 2>&1`)
  const b = fs.readFileSync(tmp)
  fs.unlinkSync(tmp)
  const off = b.readUInt32LE(10), w = b.readInt32LE(18), h = Math.abs(b.readInt32LE(22)), bpp = b.readUInt16LE(28)
  const stride = Math.ceil((w * bpp) / 8 / 4) * 4
  const px = (x, y) => {
    const row = h - 1 - y // BMP 底向上
    const i = off + row * stride + x * (bpp / 8)
    return [b[i + 2], b[i + 1], b[i], bpp === 32 ? b[i + 3] : 255]
  }
  return { w, h, px }
}
const refManifest = JSON.parse(fs.readFileSync(path.join(HERE, 'ref/manifest.json'), 'utf8')).files
// Q-X3：参考图是 1600×1060 mockup 合成稿，内嵌 1440×900 应用区（chrome 模板一致：标题栏+底栏+页边）。
// 内容含大面积深色时亮度检测会失效，故 1600×1060 一律用固定内嵌区 (80,112,1440,900)；其他尺寸回退轮廓检测。
const detectAppRegion = (img) => {
  if (img.w === 1600 && img.h === 1060) return { x: 80, y: 112, w: 1440, h: 900 }
  const { w, h, px } = img
  const light = (x, y) => { const c = px(x, y); return c[0] > 200 && c[1] > 200 && c[2] > 200 }
  const colFrac = [], rowFrac = []
  for (let x = 0; x < w; x += 2) { let n = 0; for (let y = 0; y < h; y += 4) if (light(x, y)) n++; colFrac.push(n / (h / 4)) }
  for (let y = 0; y < h; y += 2) { let n = 0; for (let x = 0; x < w; x += 4) if (light(x, y)) n++; rowFrac.push(n / (w / 4)) }
  const span = (frac, step) => {
    let best = null, lo = -1
    for (let i = 0; i <= frac.length; i++) {
      const ok = i < frac.length && frac[i] > 0.55
      if (ok && lo < 0) lo = i
      if (!ok && lo >= 0) {
        const len = i - lo
        if (!best || len > best.hi - best.lo) best = { lo: lo * step, hi: i * step }
        lo = -1
      }
    }
    return best
  }
  const cx = span(colFrac, 2), cy = span(rowFrac, 2)
  if (!cx || !cy) return null
  return { x: cx.lo, y: cy.lo, w: cx.hi - cx.lo, h: cy.hi - cy.lo }
}
const visualRow = (s, shotName) => {
  const entry = refManifest.find((m) => m.screen_id === s)
  const refPng = entry?.file ? path.join(REF, entry.file) : null
  if (!refPng || !fs.existsSync(refPng)) return push(s, 'visual', shotName, 'ref PNG', '', '视觉', '问我', '参考图缺失')
  try {
    const a = bmp(refPng), b = bmp(path.join(SHOTS, `${shotName}.png`))
    const region = detectAppRegion(a)
    if (!region) return push(s, 'visual', shotName, `${a.w}x${a.h}`, `${b.w}x${b.h}`, '视觉', '问我', 'mockup 内嵌区检测失败')
    if (region.w !== b.w || region.h !== b.h) return push(s, 'visual', shotName, `${region.w}x${region.h}@${region.x},${region.y}`, `${b.w}x${b.h}`, '视觉', '有差异', `内嵌区 ${region.w}x${region.h} 与截图 ${b.w}x${b.h} 尺寸不一致`)
    const step = 4, total = Math.ceil(b.w / step) * Math.ceil(b.h / step)
    let diff = 0
    for (let y = 0; y < b.h; y += step) for (let x = 0; x < b.w; x += step) {
      const pa = a.px(region.x + x, region.y + y), pb = b.px(x, y)
      if (Math.abs(pa[0] - pb[0]) + Math.abs(pa[1] - pb[1]) + Math.abs(pa[2] - pb[2]) > 30) diff++
    }
    const pct = (diff / total) * 100
    push(s, 'visual', shotName, `内嵌区 ${region.w}x${region.h}@${region.x},${region.y}`, `${pct.toFixed(1)}% 像素差`, '视觉', pct <= 2 ? '一致' : '有差异', pct <= 2 ? '' : `像素差 ${pct.toFixed(1)}% > 2%`)
  } catch (e) { push(s, 'visual', shotName, 'ref PNG', '', '视觉', '问我', `像素比对失败: ${String(e).slice(0, 80)}`) }
}
for (const [shotName, screens] of Object.entries(SHOT_SCREENS)) {
  for (const s of screens) visualRow(s, shotName)
}

// ---------- 4. assets / interactions / data（诚实标注） ----------
for (const r of parseCsv('assets.csv').slice(1)) {
  const [aid, kind, , , , , screensCol] = r
  const screens = (screensCol ?? '').split(/\s+/).filter(Boolean).filter((s) => !VARIANT_SCREENS.has(s))
  if (screens.length === 0) { push('-', 'assets', aid, kind, '', '资产', '排除', '仅变体帧'); continue }
  const cap = screens.some((s) => capturedScreens.has(s))
  push(screens[0], 'assets', `${aid}:${kind}`, '', '', '资产', cap ? '问我' : '未渲染', cap ? '图标/图片需逐屏视觉核对（第7步复核）' : '该屏未渲染')
}
for (const r of parseCsv('interactions.csv').slice(1)) {
  const [iid, sid, kind, trigger, action, target] = r
  if (kind === 'note' || (trigger ?? '').startsWith('备注')) { push(sid, 'interactions', iid, `${trigger}->${action}`, '', '交互', '排除', '备注帧导航/关联说明'); continue }
  if (VARIANT_SCREENS.has(sid)) { push(sid, 'interactions', iid, trigger, '', '交互', '排除', '变体帧'); continue }
  push(sid, 'interactions', iid, `${trigger}->${action}`, '', '交互', capturedScreens.has(sid) ? '问我' : '未渲染', capturedScreens.has(sid) ? '交互需 E2E 验证（第5步）' : '该屏未渲染')
}
for (const r of parseCsv('data.csv').slice(1)) {
  const [did, sid, , , sample, , , , , mstatus] = r
  if (mstatus === '排除-静态文案') { push(sid, 'data', did, sample, '', '数据', '排除', '静态文案（R8）'); continue }
  if (VARIANT_SCREENS.has(sid)) { push(sid, 'data', did, sample, '', '数据', '排除', '变体帧'); continue }
  push(sid, 'data', did, sample, '', '数据', capturedScreens.has(sid) ? '问我' : '未渲染', capturedScreens.has(sid) ? '字段级接口映射在 backend-plan 阶段完成' : '该屏未渲染')
}

fs.writeFileSync(path.join(HERE, 'diff.csv'),
  ['diff_id,screen_id,ledger,item,figma_value,code_value,diff_type,status,reason', ...diffRows.map((r) => r.map(csvCell).join(','))].join('\n') + '\n')

const stat = {}
for (const r of diffRows) { const k = `${r[2]}/${r[7]}`; stat[k] = (stat[k] ?? 0) + 1 }
console.log(JSON.stringify({ rows: diffRows.length, byLedgerStatus: stat }, null, 1))
