#!/usr/bin/env node
/**
 * capture-voice-visual.mjs —— 语音页视觉验收取证
 *
 * 与 capture-visual-acceptance.mjs（P06 外观）同一形态，对象换成语音页：
 * 语音页没有下拉控件，硬形状是「四组十三行 + 一行可写草稿 + 一个未接线弹窗」，
 * 所以取证项也换：行级布局/可见性、Tab 顺序、焦点环、AX 行、320px reflow、
 * 以及「添加词汇」按钮的 disabled→enabled 动力学。
 *
 * 用法：
 *   node apps/sage-shell/scripts/capture-voice-visual.mjs [--port 9463] [--inspect-port 9229] [--out <dir>]
 *
 * 退出码：0 = 全部读数取得；2 = 读数取得但断言不成立；1 = 仪器错误。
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
const OUT = value('--out', join(SAGE_ROOT, 'assets', 'sage-reference', 'screenshots', '2026-10-21-voice-pane'))
const REQUESTED_CONTENT = { width: 1270, height: 919 }
const PANE = 'section.settings-observed[aria-label="语音"]'
const EXPECTED_GROUPS = ['通用', '语音输入', '实时语音', '录音纪要']
const EXPECTED_ROWS = 13

mkdirSync(OUT, { recursive: true })

function fail(message) {
  console.error(`capture-voice-visual: ${message}`)
  process.exit(2)
}
function instrumentError(message) {
  console.error(`capture-voice-visual: ${message}`)
  process.exit(1)
}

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
const pageSocket = await connect(productPage.webSocketDebuggerUrl).catch(error => instrumentError(error.message))

const evaluate = async (expression) => {
  const response = await pageSocket.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (response.exceptionDetails) {
    // `text` is only "Uncaught"; the description carries the real message and stack.
    const detail = response.exceptionDetails.exception?.description ?? response.exceptionDetails.text
    instrumentError(`evaluate failed: ${detail}\n--- expression ---\n${expression.slice(0, 600)}`)
  }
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
  return { name, width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

const report = {
  capturedAt: null,
  port: Number(PORT),
  target: { url: productPage.url, id: productPage.id },
  window: {},
  pane: {},
  rows: [],
  focusOrder: [],
  keyboard: {},
  ax: [],
  reflow: {},
  screenshots: [],
  assertions: [],
}
report.capturedAt = await evaluate('new Date().toISOString()')

// ---- 1. navigate to the voice pane with real clicks ----
await pageSocket.send('Runtime.enable')
await pageSocket.send('Page.enable')
await waitFor("document.querySelector('#sage-desktop-root')?.dataset.sageDesktopMounted === 'true'", 'desktop mounted')
// The shared prefix in the live-check proved this: `[data-desktop-read]` only renders on the
// composer surfaces, so navigate straight from the account menu instead of waiting on it.
await click('button[aria-label="账号与设置"]')
await waitFor("!!document.querySelector('[role=menu][aria-label=\"账号菜单\"]')", 'account menu open')
await click('button[aria-label="账号与设置页"]')
await waitFor("!!document.querySelector('input[aria-label=\"搜索设置\"]')", 'settings nav')
await click('button[aria-label="设置项 语音"]')
await waitFor(`!!document.querySelector(${JSON.stringify(PANE)})`, 'voice pane')

// ---- 2. real-window alignment via the main inspector ----
let mainSocket = null
try {
  const mainTargets = await fetch(`http://127.0.0.1:${INSPECT_PORT}/json/list`, { signal: AbortSignal.timeout(3000) }).then(r => r.json())
  const mainTarget = mainTargets.find(t => typeof t.webSocketDebuggerUrl === 'string') ?? mainTargets[0]
  mainSocket = await connect(mainTarget.webSocketDebuggerUrl)
} catch {
  mainSocket = null
}
if (mainSocket === null) instrumentError(`main inspector not reachable on ${INSPECT_PORT}`)
const frameMetrics = await evaluate('({ ow: outerWidth, oh: outerHeight, iw: innerWidth, ih: innerHeight })')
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
    return { target, size: window.getContentSize(), workArea: area }
  })()`,
  includeCommandLineAPI: true,
  returnByValue: true,
})
if (resize.exceptionDetails) instrumentError(`main-process resize failed: ${resize.exceptionDetails.text}`)
const requested = resize.result.value
const finalMetrics = await evaluate('({ iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio })')
report.window = { requested: REQUESTED_CONTENT, requestedByMain: requested.target, workArea: requested.workArea, achieved: requested.size, measured: finalMetrics }
report.assertions.push({
  id: 'window-content-width-1270',
  ok: finalMetrics.iw === REQUESTED_CONTENT.width,
  detail: `inner width ${finalMetrics.iw} (dpr ${finalMetrics.dpr})`,
})
report.assertions.push({
  id: 'window-content-height',
  ok: true,
  detail: `inner height ${finalMetrics.ih}; work area ${requested.workArea.height}, frame ${frameHeight}, max content ${requested.workArea.height - frameHeight}`,
})

// Pristine default capture before any focus walk: no leftover device-metrics override (a stale
// one draws a Chromium size badge), and focus dropped so the image carries no focus ring.
await pageSocket.send('Emulation.clearDeviceMetricsOverride')
await click(`${PANE} h2`)
await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
report.screenshots.push(await screenshotTo(`sage-settings-voice-default-${finalMetrics.iw}x${finalMetrics.ih}@${finalMetrics.dpr}x.png`))

// ---- 3. DOM facts + AX ----
report.pane = await evaluate(`(() => {
  const pane = document.querySelector(${JSON.stringify(PANE)})
  return {
    heading: pane.querySelector('h2')?.textContent ?? null,
    copy: pane.querySelector('header p')?.textContent ?? null,
    groups: [...pane.querySelectorAll('section.settings-observed-group')].map(g => g.getAttribute('aria-label')),
    rowCount: pane.querySelectorAll('li.settings-observed-row').length,
    addInput: (() => { const n = pane.querySelector('input[aria-label="添加词汇"]'); return n === null ? null : { disabled: n.disabled, value: n.value, rect: rect(n) } })(),
    addButton: (() => { const n = pane.querySelector('button[aria-label="添加词汇按钮"]'); return n === null ? null : { disabled: n.disabled, label: n.textContent } })(),
    shortcutButton: (() => { const n = pane.querySelector('button[aria-label="修改 实时语音快捷键 快捷键"]'); return n === null ? null : { disabled: n.disabled, label: n.textContent } })(),
    status: (() => { const n = pane.querySelector('[role="status"]'); return n === null ? null : n.textContent })(),
  }
  function rect(node) { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right } }
})()`)
report.assertions.push({ id: 'pane-heading', ok: report.pane.heading === '语音', detail: String(report.pane.heading) })
report.assertions.push({ id: 'pane-four-groups', ok: JSON.stringify(report.pane.groups) === JSON.stringify(EXPECTED_GROUPS), detail: JSON.stringify(report.pane.groups) })
report.assertions.push({ id: 'pane-thirteen-rows', ok: report.pane.rowCount === EXPECTED_ROWS, detail: String(report.pane.rowCount) })

report.rows = await evaluate(`[...document.querySelectorAll(${JSON.stringify(PANE)} + ' li.settings-observed-row')].map(row => {
  const r = row.getBoundingClientRect()
  const state = row.querySelector('.settings-observed-state')
  return {
    label: row.querySelector('strong')?.textContent ?? null,
    note: row.querySelector('small')?.textContent ?? null,
    state: state?.textContent ?? null,
    visible: row.getClientRects().length > 0,
    rect: { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right },
    hasControl: row.querySelector('input,button,select') !== null,
  }
})`)

await pageSocket.send('Accessibility.enable')
const axTree = await pageSocket.send('Accessibility.getFullAXTree', {})
report.axAll = { roles: {}, nodes: axTree.nodes.length }
for (const node of axTree.nodes) {
  const role = node.role?.value ?? 'unknown'
  report.axAll.roles[role] = (report.axAll.roles[role] ?? 0) + 1
}
report.ax = axTree.nodes
  .filter(node => ['textbox', 'button', 'heading', 'listitem'].includes(node.role?.value))
  .map(node => ({
    role: node.role?.value ?? null,
    name: node.name?.value ?? null,
    disabled: node.properties?.find(p => p.name === 'disabled')?.value?.value ?? null,
  }))
  .filter(node => node.name !== null && node.name !== '')
report.assertions.push({
  id: 'ax-add-input-present',
  ok: report.ax.some(node => node.role === 'textbox' && String(node.name).includes('添加词汇')),
  detail: JSON.stringify(report.ax.filter(node => node.role === 'textbox')),
})

// ---- 4. Tab order with real keyboard events ----
// `h2` is not focusable, so the walk starts from document.body and follows DOM order from the
// top of the page. That is deliberate: it records the real, unmodified tab order.
await evaluate('document.body.focus()')
report.focusOrder = []
for (let step = 0; step < 60; step += 1) {
  await pressKey('Tab', 'Tab', 9)
  const active = await evaluate(`(() => {
    const node = document.activeElement
    if (node === null || node === document.body) return null
    const style = getComputedStyle(node)
    return {
      tag: node.tagName,
      aria: node.getAttribute('aria-label') || null,
      outline: style.outlineStyle + ' ' + style.outlineWidth + ' ' + style.outlineColor,
    }
  })()`)
  if (active === null) continue
  report.focusOrder.push(active)
  // Stop once the walk has passed the voice pane entirely.
  if (active.aria === '设置项 语音') { break }
}
const reachedAdd = report.focusOrder.findIndex(step => step.aria === '添加词汇')
const reachedAddButtonWhileEmpty = report.focusOrder.some(step => step.aria === '添加词汇按钮')
report.assertions.push({
  id: 'tab-reaches-draft-input',
  ok: reachedAdd !== -1,
  detail: `order ${report.focusOrder.map(s => s.aria ?? s.tag).join(' > ')}`,
})
// A disabled button is not focusable, so skipping it is the correct behaviour — the negative
// control for this is section 5's "after typing it IS reachable" check.
report.assertions.push({
  id: 'tab-skips-disabled-add-button',
  ok: reachedAddButtonWhileEmpty === false,
  detail: `button in tab order while draft empty: ${reachedAddButtonWhileEmpty}`,
})

// ---- 5. keyboard behaviour on the real draft input ----
// Real typing must enable the Add button (QB19-03 dynamics). This is the row's only control with
// live state, so the disabled→enabled transition is the observable fact worth pinning.
const beforeType = await evaluate(`document.querySelector('button[aria-label="添加词汇按钮"]').disabled`)
await click('input[aria-label="添加词汇"]')
await pageSocket.send('Input.insertText', { text: 'visual-check' })
await waitFor(`document.querySelector('input[aria-label="添加词汇"]').value === 'visual-check'`, 'draft typed')
const afterType = await evaluate(`document.querySelector('button[aria-label="添加词汇按钮"]').disabled`)
report.keyboard = { addDisabledBeforeTyping: beforeType, addDisabledAfterTyping: afterType }
report.assertions.push({
  id: 'add-button-enables-on-input',
  ok: beforeType === true && afterType === false,
  detail: `before ${beforeType}, after ${afterType}`,
})
report.screenshots.push(await screenshotTo(`sage-settings-voice-draft-typed-${finalMetrics.iw}x${finalMetrics.ih}@${finalMetrics.dpr}x.png`))
// Backspace-to-empty must disable it again — the negative control for the transition above.
for (let i = 0; i < 'visual-check'.length; i += 1) await pressKey('Backspace', 'Backspace', 8)
await waitFor(`document.querySelector('input[aria-label="添加词汇"]').value === ''`, 'draft cleared')
const afterClear = await evaluate(`document.querySelector('button[aria-label="添加词汇按钮"]').disabled`)
report.assertions.push({
  id: 'add-button-disables-when-empty',
  ok: afterClear === true,
  detail: `after clearing: disabled ${afterClear}`,
})

// ---- 6. 320 CSS px reflow (supplementary synthetic viewport; labeled as such) ----
await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
report.reflow = await evaluate(`(() => {
  const pane = document.querySelector(${JSON.stringify(PANE)})
  const rect = node => { const r = node?.getBoundingClientRect(); return r === undefined ? null : { x: r.x, right: r.right, width: r.width } }
  return {
    width: innerWidth,
    htmlScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    pane: rect(pane),
    rows: [...pane.querySelectorAll('li.settings-observed-row')].map(r => ({ label: r.querySelector('strong')?.textContent ?? null, visible: r.getClientRects().length > 0, rect: rect(r) })),
    addInput: rect(pane.querySelector('input[aria-label="添加词汇"]')),
    addButton: (() => { const n = pane.querySelector('button[aria-label="添加词汇按钮"]'); return n === null ? null : { visible: n.getClientRects().length > 0, rect: rect(n) } })(),
  }
})()`)
report.reflow.screenshot = (await screenshotTo('sage-settings-voice-reflow-320x900@1x.png')).name
report.assertions.push({
  id: '320px-no-horizontal-overflow',
  ok: report.reflow.htmlScrollWidth <= 321 && report.reflow.bodyScrollWidth <= 321,
  detail: `html ${report.reflow.htmlScrollWidth}, body ${report.reflow.bodyScrollWidth}`,
})
report.assertions.push({
  id: '320px-all-rows-visible-inside-viewport',
  ok: report.reflow.rows.length === EXPECTED_ROWS && report.reflow.rows.every(r => r.visible && r.rect.x >= -1 && r.rect.right <= 321),
  detail: report.reflow.rows.filter(r => !(r.visible && r.rect.right <= 321)).map(r => `${r.label}:${Math.round(r.rect.right)}`).join(' ') || 'all inside',
})
await pageSocket.send('Emulation.clearDeviceMetricsOverride')
await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')

report.passed = report.assertions.every(a => a.ok)
writeFileSync(join(OUT, 'sage-settings-voice-capture-readings-20261021.json'), JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify({
  passed: report.passed,
  assertions: report.assertions.map(a => `${a.ok ? 'ok' : 'FAIL'} ${a.id}: ${a.detail}`),
  screenshots: report.screenshots.map(s => s.name),
}, null, 2))
process.exit(report.passed ? 0 : 2)
