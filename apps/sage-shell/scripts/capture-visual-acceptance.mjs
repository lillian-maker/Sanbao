#!/usr/bin/env node
/**
 * capture-visual-acceptance.mjs —— P06 外观行视觉验收取证（T03）
 *
 * 做法（全部走真实运行 + CDP，不走合成 DOM）：
 *   1. 连接已开启的 renderer CDP（`preview.mjs` 默认 9463），挑选 `dsh-app://` 产品页 target。
 *   2. 用真实点击导航到「外观与显示」面板（账号菜单 → 账号与设置页）。
 *   3. 用 browser target 的 `Browser.setWindowBounds` 把**真实窗口**内容区调到 1270×919，
 *      再以原生 dSF 截图（2540×1838），不用 Emulation 顶替窗口条件。
 *   4. 逐项取证：8 个控件的 DOM 事实、Tab 焦点顺序（真实键盘事件）、焦点态截图、
 *      关闭态键盘行为、AX 树（Accessibility domain）、320px reflow（Emulation，仅作附加证据）。
 *
 * 退出码：0 = 全部读数取得；2 = 读数取得但断言不成立；1 = 仪器错误（连接/协议/落盘失败）。
 * 仪器错误时不写证据文件，拒绝部分结果冒充全量读数。
 *
 * 用法：
 *   node apps/sage-shell/scripts/capture-visual-acceptance.mjs [--port 9463] [--out <dir>]
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SAGE_ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const args = process.argv.slice(2)
const value = (name, fallback) => {
  const index = args.indexOf(name)
  return index === -1 ? fallback : args[index + 1]
}
const PORT = value('--port', process.env.SAGE_CDP_PORT ?? '9463')
const INSPECT_PORT = value('--inspect-port', process.env.SAGE_DEV_INSPECT_PORT ?? '9229')
const OUT = value('--out', join(SAGE_ROOT, 'assets', 'sage-reference', 'screenshots', '2026-10-21-p06-appearance'))
const REQUESTED_CONTENT = { width: 1270, height: 919 }
const CONTROL_KEYS = ['theme', 'language', 'density', 'fontStyle', 'contentWidth', 'terminalTheme', 'fileIcons', 'iconAppearance']

mkdirSync(OUT, { recursive: true })

function fail(message) {
  console.error(`capture-visual-acceptance: ${message}`)
  process.exit(2)
}
function instrumentError(message) {
  console.error(`capture-visual-acceptance: ${message}`)
  process.exit(1)
}

// ---- CDP plumbing (Node ≥22 built-ins; same shape as crawl-sanbao-in-sage.mjs) ----
function connect(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url)
    const pending = new Map()
    let nextId = 0
    const api = {
      socket,
      send(method, params = {}) {
        const id = ++nextId
        return new Promise((res, rej) => {
          const timer = setTimeout(() => { pending.delete(id); rej(new Error(`CDP timeout: ${method}`)) }, 15000)
          pending.set(id, { res, rej, timer })
          socket.send(JSON.stringify({ id, method, params }))
        })
      },
    }
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data)
      const waiter = pending.get(message.id)
      if (!waiter) return
      pending.delete(message.id)
      clearTimeout(waiter.timer)
      if (message.error) waiter.rej(new Error(message.error.message))
      else waiter.res(message.result)
    })
    socket.addEventListener('open', () => resolve(api), { once: true })
    socket.addEventListener('error', () => reject(new Error(`CDP connect failed: ${url}`)), { once: true })
  })
}

const pages = await fetch(`http://127.0.0.1:${PORT}/json/list`, { signal: AbortSignal.timeout(5000) })
  .then(response => response.json())
  .catch(error => instrumentError(`cannot list CDP targets on ${PORT}: ${error.message}`))
const productPage = pages.find(page => page.type === 'page' && page.url.startsWith('dsh-app://'))
if (!productPage) instrumentError('no dsh-app:// page target found')
const version = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(5000) }).then(r => r.json())
const pageSocket = await connect(productPage.webSocketDebuggerUrl).catch(error => instrumentError(error.message))
const browserSocket = await connect(version.webSocketDebuggerUrl).catch(error => instrumentError(error.message))

const evaluate = async (expression) => {
  const response = await pageSocket.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (response.exceptionDetails) instrumentError(`evaluate failed: ${response.exceptionDetails.text}`)
  return response.result.value
}
const waitFor = async (expression, label, timeoutMs = 10000) => {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    if (await evaluate(expression)) return
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  instrumentError(`condition not reached: ${label}`)
}
const click = async (selector) => {
  const point = await evaluate(`(() => { const n = document.querySelector(${JSON.stringify(selector)}); if (!n) throw new Error('missing ${selector}'); n.scrollIntoView({block:'nearest'}); const r = n.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
  await pageSocket.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 })
  await pageSocket.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 })
}
const pressKey = async (key, code, windowsVirtualKeyCode, modifiers = 0) => {
  await pageSocket.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode, modifiers })
  await pageSocket.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode, modifiers })
}
const screenshotTo = async (name, parameters = {}) => {
  const { data } = await pageSocket.send('Page.captureScreenshot', { format: 'png', ...parameters })
  const buffer = Buffer.from(data, 'base64')
  writeFileSync(join(OUT, name), buffer)
  const width = buffer.readUInt32BE(16)
  const height = buffer.readUInt32BE(20)
  return { name, width, height }
}

const report = {
  capturedAt: null,
  port: Number(PORT),
  target: { url: productPage.url, id: productPage.id },
  window: {},
  settings: {},
  controls: [],
  focusOrder: [],
  focusStates: [],
  keyboard: {},
  ax: [],
  reflow: {},
  screenshots: [],
  assertions: [],
}
report.capturedAt = await evaluate('new Date().toISOString()')

// ---- 1. navigate to the appearance pane with real clicks ----
await pageSocket.send('Runtime.enable')
await pageSocket.send('Page.enable')
await waitFor("document.querySelector('#sage-desktop-root')?.dataset.sageDesktopMounted === 'true'", 'desktop mounted')
await click('button[aria-label="账号与设置"]')
await waitFor("!!document.querySelector('[role=menu][aria-label=\"账号菜单\"]')", 'account menu open')
await click('button[aria-label="账号与设置页"]')
await waitFor("document.querySelectorAll('.settings-appearance select').length === 8", 'eight appearance controls')

// ---- 2. real-window alignment: content area 1270×919 via the main-process inspector ----
// Electron's CDP does not implement Browser.getWindowForTarget / setWindowBounds (probed
// 2026-10-21: "'Browser.getWindowForTarget' wasn't found"). The main-process inspector
// (`dev-debug.mjs --inspect-port`) can size the real window with BrowserWindow.setContentSize.
// The display's visible work area may cap the height; the achievement is recorded, not assumed.
let mainSocket = null
try {
  const mainTargets = await fetch(`http://127.0.0.1:${INSPECT_PORT}/json/list`, { signal: AbortSignal.timeout(3000) }).then(r => r.json())
  const mainTarget = mainTargets.find(t => typeof t.webSocketDebuggerUrl === 'string' && (t.url === 'file://' || String(t.title).includes('browser_init'))) ?? mainTargets[0]
  mainSocket = await connect(mainTarget.webSocketDebuggerUrl)
} catch {
  mainSocket = null
}
if (mainSocket === null) instrumentError(`main inspector not reachable on ${INSPECT_PORT}; start the app with dev-debug.mjs --inspect-port ${INSPECT_PORT}`)
const frameMetrics = await evaluate('({ ow: outerWidth, oh: outerHeight, iw: innerWidth, ih: innerHeight })')
const frameWidth = Math.max(0, frameMetrics.ow - frameMetrics.iw)
const frameHeight = Math.max(0, frameMetrics.oh - frameMetrics.ih)
const resize = await mainSocket.send('Runtime.evaluate', {
  expression: `(() => {
    const electron = require('electron')
    const window = electron.BrowserWindow.getAllWindows()[0]
    const area = electron.screen.getPrimaryDisplay().workAreaSize
    const maxContentHeight = area.height - ${frameHeight}
    const target = { width: ${REQUESTED_CONTENT.width}, height: Math.min(${REQUESTED_CONTENT.height}, maxContentHeight) }
    window.setPosition(0, 30)
    window.setContentSize(target.width, target.height)
    return { target, size: window.getContentSize(), workArea: area, frame: { width: ${frameWidth}, height: ${frameHeight} } }
  })()`,
  includeCommandLineAPI: true,
  returnByValue: true,
})
if (resize.exceptionDetails) instrumentError(`main-process resize failed: ${resize.exceptionDetails.text}`)
const requested = resize.result.value
const finalMetrics = await evaluate('({ iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio })')
report.window = { requested: REQUESTED_CONTENT, requestedByMain: requested.target, workArea: requested.workArea, frame: requested.frame, achieved: requested.size, measured: finalMetrics }
report.assertions.push({
  id: 'window-content-width-1270',
  ok: finalMetrics.iw === REQUESTED_CONTENT.width,
  detail: `inner width ${finalMetrics.iw} (dpr ${finalMetrics.dpr})`,
})
report.assertions.push({
  id: 'window-content-height-919',
  ok: finalMetrics.ih === REQUESTED_CONTENT.height,
  detail: `inner height ${finalMetrics.ih}; work area ${requested.workArea.height}, frame ${frameHeight}, max content ${requested.workArea.height - frameHeight}`,
})
await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')

// Pristine default capture BEFORE any focus walk: the saved-state image must not carry a focus
// ring, and no leftover device-metrics override may draw the Chromium size badge (observed once
// when a stale override survived a previous session — clear it explicitly and drop focus).
await pageSocket.send('Emulation.clearDeviceMetricsOverride')
await click('.settings-appearance h2')
await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
const defaultShot = await screenshotTo(`sage-settings-appearance-default-${finalMetrics.iw}x${finalMetrics.ih}@${finalMetrics.dpr}x.png`)
report.screenshots.push(defaultShot)
report.assertions.push({
  id: 'default-screenshot-native-scale',
  ok: defaultShot.width === finalMetrics.iw * finalMetrics.dpr && defaultShot.height === finalMetrics.ih * finalMetrics.dpr,
  detail: `${defaultShot.width}×${defaultShot.height} (content ${finalMetrics.iw}×${finalMetrics.ih} @${finalMetrics.dpr}x)`,
})

// ---- 3. DOM facts + AX ----
report.settings = await evaluate(`(() => ({
  heading: document.querySelector('.settings-appearance h2')?.textContent ?? null,
  copy: document.querySelector('.settings-appearance header p')?.textContent ?? null,
  selectCount: document.querySelectorAll('.settings-appearance select').length,
  saveButton: (() => { const b = document.querySelector('.settings-appearance button[type="submit"]'); return b === null ? null : { label: b.textContent, disabled: b.disabled } })(),
  status: document.querySelector('.settings-appearance [role="status"]')?.textContent ?? null,
}))()`)
report.controls = await evaluate(`[...document.querySelectorAll('.settings-appearance select')].map(control => ({
  id: control.id,
  name: control.name,
  value: control.value,
  disabled: control.disabled,
  options: [...control.options].map(option => ({ value: option.value, label: option.textContent })),
  rect: (() => { const r = control.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } })(),
}))`)

await pageSocket.send('Accessibility.enable')
const axTree = await pageSocket.send('Accessibility.getFullAXTree', {})
const AX_LABELS = ['颜色模式', '语言', '界面密度', '字体风格', '内容宽度', '终端主题', '文件图标', '图标外观', '保存到本设备', '外观与显示']
report.axAll = { roles: {}, nodes: axTree.nodes.length }
for (const node of axTree.nodes) {
  const role = node.role?.value ?? 'unknown'
  report.axAll.roles[role] = (report.axAll.roles[role] ?? 0) + 1
}
report.ax = axTree.nodes
  .filter(node => ['combobox', 'popUpButton', 'menuButton', 'button'].includes(node.role?.value))
  .map(node => ({
    role: node.role?.value ?? null,
    name: node.name?.value ?? null,
    value: node.value?.value ?? null,
    disabled: node.properties?.find(property => property.name === 'disabled')?.value?.value ?? null,
    focused: node.properties?.find(property => property.name === 'focused')?.value?.value ?? null,
  }))
  .filter(node => node.name !== null && AX_LABELS.some(label => String(node.name).includes(label)))
report.assertions.push({
  id: 'ax-controls-present',
  ok: report.ax.filter(node => ['combobox', 'popUpButton'].includes(node.role)).length >= 8,
  detail: `ax combobox/popUpButton matched ${report.ax.filter(node => ['combobox', 'popUpButton'].includes(node.role)).length}/8; total AX nodes ${axTree.nodes.length}`,
})

// ---- 4. Tab focus order with real keyboard events ----
// Start point = the click on the pane heading above (deterministic pane-local order).
await evaluate('document.body.focus()')
report.focusOrder = []
for (let step = 0; step < 90; step += 1) {
  await pressKey('Tab', 'Tab', 9)
  const active = await evaluate(`(() => {
    const node = document.activeElement
    if (node === null || node === document.body) return null
    const style = getComputedStyle(node)
    return {
      tag: node.tagName,
      id: node.id || null,
      name: node.getAttribute('name') || null,
      aria: node.getAttribute('aria-label') || null,
      value: node.value ?? null,
      outline: style.outlineStyle + ' ' + style.outlineWidth + ' ' + style.outlineColor,
      boxShadow: style.boxShadow,
    }
  })()`)
  if (active === null) continue
  report.focusOrder.push(active)
  if (CONTROL_KEYS.every(key => report.focusOrder.some(step2 => step2.name === key))) break
}
const reached = CONTROL_KEYS.filter(key => report.focusOrder.some(step2 => step2.name === key))
report.assertions.push({
  id: 'tab-order-reaches-all-controls',
  ok: reached.length === CONTROL_KEYS.length,
  detail: `reached ${reached.length}/8: ${reached.join(',')}`,
})
const selectSteps = report.focusOrder.filter(step2 => step2.name !== null && CONTROL_KEYS.includes(step2.name))
report.assertions.push({
  id: 'tab-order-follows-dom-order',
  ok: selectSteps.map(step2 => step2.name).join(',') === report.controls.map(control => control.name).join(','),
  detail: selectSteps.map(step2 => step2.name).join(','),
})

// ---- 5. focus-state screenshots (real focus via Tab) + closed-state keyboard behavior ----
// The walk above ends on the last select. Walk BACKWARDS with real Shift+Tab so every control
// gets a screenshot under genuine keyboard focus (a forward-only walk cannot wrap back).
for (const key of [...CONTROL_KEYS].reverse()) {
  for (let attempts = 0; attempts < 3; attempts += 1) {
    const current = await evaluate('document.activeElement?.getAttribute("name") || null')
    if (current === key) break
    await pressKey('Tab', 'Tab', 9, 8)
  }
  const focused = await evaluate('document.activeElement?.getAttribute("name") || null')
  if (focused !== key) continue
  const before = await evaluate(`document.querySelector('select[name="${key}"]').value`)
  const liveFocus = await evaluate(`(() => {
    const node = document.activeElement
    if (node === null || node.getAttribute('name') !== ${JSON.stringify(key)}) return null
    const style = getComputedStyle(node)
    return { activeElementId: node.id, outline: style.outlineStyle + ' ' + style.outlineWidth + ' ' + style.outlineColor, boxShadow: style.boxShadow }
  })()`)
  await pressKey('ArrowDown', 'ArrowDown', 40)
  const afterArrow = await evaluate(`document.querySelector('select[name="${key}"]').value`)
  const shot = await screenshotTo(`sage-settings-appearance-focus-${key}-${finalMetrics.iw}x${finalMetrics.ih}@${finalMetrics.dpr}x.png`)
  report.screenshots.push(shot)
  report.focusStates.push({
    key,
    focused: true,
    screenshot: shot.name,
    valueBefore: before,
    valueAfterArrowDown: afterArrow,
    arrowChangedValue: before !== afterArrow,
    liveFocus,
    computed: report.focusOrder.find(step2 => step2.name === key) ?? null,
  })
  if (before !== afterArrow) {
    // Restore the authoritative value so later readings stay comparable.
    await evaluate(`(() => { const c = document.querySelector('select[name="${key}"]'); const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(c), 'value').set; setter.call(c, ${JSON.stringify(before)}); c.dispatchEvent(new Event('input', { bubbles: true })); c.dispatchEvent(new Event('change', { bubbles: true })) })()`)
  }
}

// Escape on a closed native select: record the fact; the OS popup itself is not CDP-reachable.
const escapeBefore = await evaluate(`document.querySelector('select[name="theme"]').value`)
await pressKey('Escape', 'Escape', 27)
const escapeAfter = await evaluate(`document.querySelector('select[name="theme"]').value`)
report.keyboard = {
  escapeOnClosedSelectKeptValue: escapeBefore === escapeAfter,
  escapeBefore,
  escapeAfter,
  nativePopupNote: 'macOS 原生 select 弹出层是 OS 窗口：CDP 既不能驱动选项，也不能把它收进 Page.captureScreenshot。',
}

// ---- 7. 320 CSS px reflow (supplementary synthetic viewport; labeled as such) ----
await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
report.reflow = await evaluate(`(() => {
  const section = document.querySelector('.settings-appearance')
  const rect = node => { const r = node?.getBoundingClientRect(); return r === undefined ? null : { x: r.x, right: r.right, width: r.width } }
  return {
    width: innerWidth,
    htmlScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    section: rect(section),
    controls: [...document.querySelectorAll('.settings-appearance select')].map(c => ({ name: c.name, visible: c.getClientRects().length > 0, disabled: c.disabled, rect: rect(c) })),
    saveButton: (() => { const b = document.querySelector('.settings-appearance button[type="submit"]'); return b === null ? null : { visible: b.getClientRects().length > 0, disabled: b.disabled, rect: rect(b) } })(),
  }
})()`)
report.reflow.screenshot = (await screenshotTo('sage-settings-appearance-reflow-320x900@1x.png')).name
report.assertions.push({
  id: '320px-no-horizontal-overflow',
  ok: report.reflow.htmlScrollWidth <= 321 && report.reflow.bodyScrollWidth <= 321,
  detail: `html ${report.reflow.htmlScrollWidth}, body ${report.reflow.bodyScrollWidth}`,
})
report.assertions.push({
  id: '320px-controls-visible',
  ok: report.reflow.controls.length === 8 && report.reflow.controls.every(c => c.visible && c.rect.width > 80 && c.rect.x >= -1 && c.rect.right <= 321),
  detail: report.reflow.controls.map(c => `${c.name}:${c.visible ? Math.round(c.rect.width) : 'hidden'}`).join(' '),
})
await pageSocket.send('Emulation.clearDeviceMetricsOverride')
await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
report.screenshots.push(await screenshotTo(`sage-settings-appearance-after-reflow-restore-${finalMetrics.iw}x${finalMetrics.ih}@${finalMetrics.dpr}x.png`))

const failed = report.assertions.filter(assertion => !assertion.ok)
writeFileSync(join(OUT, 'sage-appearance-capture-readings-20261021.json'), `${JSON.stringify(report, null, 1)}\n`)
console.log(`capture-visual-acceptance: readings → ${join(OUT, 'sage-appearance-capture-readings-20261021.json')}`)
for (const assertion of report.assertions) console.log(`  [${assertion.ok ? 'ok' : 'FAIL'}] ${assertion.id}: ${assertion.detail}`)
process.exit(failed.length === 0 ? 0 : 2)