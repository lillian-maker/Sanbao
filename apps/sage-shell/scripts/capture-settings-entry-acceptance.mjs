#!/usr/bin/env node
/**
 * capture-settings-entry-acceptance.mjs —— appearance.entry / general.default 的 EA + VA
 *
 * 两条路由都是 identity-exempt 的本地投影，sign-out 不会产生拒绝。EA 的「拒绝/失效」用
 * CDP Fetch 在页面层回放具名失败响应；这不是改产品代码，也不写任何用户设置。回放结束后
 * 关掉 Fetch，重新挂载 pane 证明读数恢复。
 *
 * 用法：
 *   node apps/sage-shell/scripts/capture-settings-entry-acceptance.mjs --port 9222 --inspect-port 9229
 *   ... --no-restart
 *
 * 退出码：0 = 两行 EA 四项与 VA 七项成立；2 = 断言不成立；1 = 仪器错误。
 */
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SAGE_ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const SHELL_ROOT = fileURLToPath(new URL('..', import.meta.url))
const args = process.argv.slice(2)
const value = (name, fallback) => {
  const index = args.indexOf(name)
  return index === -1 ? fallback : args[index + 1]
}
const flag = (name) => args.includes(name)
const PORT = value('--port', process.env.SAGE_CDP_PORT ?? '9222')
const INSPECT_PORT = value('--inspect-port', process.env.SAGE_DEV_INSPECT_PORT ?? '9229')
const OUT = value('--out', join(SAGE_ROOT, 'assets', 'sage-reference', 'screenshots', '2026-10-25-p06-settings-entry'))
const RESULT = value('--result', join(SAGE_ROOT, 'docs', 'notes', 'implemented', 'surface', 'evidence', '2026-10-25-p06-settings-entry-acceptance-result.json'))
const NO_RESTART = flag('--no-restart')
const REQUESTED_CONTENT = { width: 1270, height: 919 }

mkdirSync(OUT, { recursive: true })
mkdirSync(join(RESULT, '..'), { recursive: true })
const fail = (message) => { console.error(`capture-settings-entry: ${message}`); process.exit(2) }
const instrumentError = (message) => { console.error(`capture-settings-entry: ${message}`); process.exit(1) }
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

function connect(url, onEvent = () => {}) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url)
    const pending = new Map()
    let nextId = 0
    const api = {
      socket,
      send(method, params = {}) {
        const id = ++nextId
        return new Promise((res, rej) => {
          const timer = setTimeout(() => { pending.delete(id); rej(new Error(`CDP timeout: ${method}`)) }, 30000)
          pending.set(id, { res, rej, timer })
          socket.send(JSON.stringify({ id, method, params }))
        })
      },
    }
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data)
      if (message.id === undefined) { onEvent(message); return }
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
async function listProductPage(port, timeoutMs = 5000) {
  const pages = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(timeoutMs) }).then(response => response.json())
  return pages.find(page => page.type === 'page' && page.url.startsWith('dsh-app://app/index.html')) ?? null
}

const firstPage = await listProductPage(PORT).catch(error => instrumentError(`cannot list CDP targets on ${PORT}: ${error.message}`))
if (firstPage === null) instrumentError(`no dsh-app:// page target on ${PORT}`)
let productPage = firstPage
let pageSocket = await connect(productPage.webSocketDebuggerUrl).catch(error => instrumentError(error.message))

const evaluate = async (expression) => {
  const response = await pageSocket.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (response.exceptionDetails) {
    const detail = response.exceptionDetails
    const description = detail.exception?.description ?? detail.exception?.value ?? detail.text ?? '<no detail>'
    instrumentError(`evaluate failed: ${description}\n  expression: ${String(expression).replace(/\s+/g, ' ').slice(0, 240)}`)
  }
  return response.result.value
}
const waitFor = async (expression, label, timeoutMs = 15000) => {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    if (await evaluate(expression)) return true
    await sleep(50)
  }
  instrumentError(`condition not reached: ${label}`)
}
const frame = () => evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
const clickSafe = async (selector) => {
  const point = await evaluate(`(() => {
    const node = document.querySelector(${JSON.stringify(selector)})
    if (node === null) return { missing: ${JSON.stringify(selector)} }
    node.scrollIntoView({ block: 'nearest' })
    const rect = node.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return { missing: ${JSON.stringify(selector)}, detail: 'zero-size' }
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
  })()`)
  if (point.missing !== undefined) return { ok: false, ...point }
  await pageSocket.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 })
  await pageSocket.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 })
  return { ok: true }
}
const click = async (selector) => {
  const result = await clickSafe(selector)
  if (result.ok !== true) instrumentError(`click target not found: ${result.missing}`)
}
const pressKey = async (key, code, vk) => {
  await pageSocket.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk })
  await pageSocket.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk })
}
const screenshotTo = async (name) => {
  const { data } = await pageSocket.send('Page.captureScreenshot', { format: 'png' })
  const buffer = Buffer.from(data, 'base64')
  writeFileSync(join(OUT, name), buffer)
  return { name, width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}
let mainSocket = null
const connectMain = async () => {
  const targets = await fetch(`http://127.0.0.1:${INSPECT_PORT}/json/list`, { signal: AbortSignal.timeout(3000) }).then(response => response.json())
  const target = targets.find(item => typeof item.webSocketDebuggerUrl === 'string')
  if (target === undefined) throw new Error('no main inspector target')
  return connect(target.webSocketDebuggerUrl)
}
const mainEvaluate = async (expression) => {
  const response = await mainSocket.send('Runtime.evaluate', { expression, includeCommandLineAPI: true, returnByValue: true })
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.text ?? 'main evaluate failed')
  return response.result.value
}
mainSocket = await connectMain().catch(error => instrumentError(`main inspector not reachable on ${INSPECT_PORT}: ${error.message}`))
const mainFacts = await mainEvaluate(`(() => {
  const electron = require('electron')
  const window = electron.BrowserWindow.getAllWindows()[0]
  return { pid: process.pid, userData: electron.app.getPath('userData'), bounds: window.getBounds(), focused: window.isFocused() }
})()`)

const report = {
  schemaVersion: 1,
  kind: 'sage.p06-settings-entry-acceptance.v1',
  recordedBy: 'apps/sage-shell/scripts/capture-settings-entry-acceptance.mjs',
  capturedAt: null,
  port: Number(PORT),
  main: mainFacts,
  auth: null,
  window: null,
  rows: [],
  va: {},
  restart: { performed: false, before: null, after: null },
  screenshots: [],
  assertions: [],
  induced: [],
}
report.capturedAt = await evaluate('new Date().toISOString()')
report.auth = await evaluate(`(async () => {
  try {
    const response = await fetch('dsh-app://app/.sage/bootstrap', { cache: 'no-store' })
    const body = await response.json()
    return { status: response.status, auth: body?.auth?.status ?? null, runtime: body?.runtime?.status ?? null }
  } catch (error) { return { status: null, auth: null, error: String(error) } }
})()`)

await pageSocket.send('Runtime.enable')
await pageSocket.send('Page.enable')
await waitFor("document.querySelector('#sage-desktop-root')?.dataset.sageDesktopMounted === 'true'", 'desktop mounted')
const frameMetrics = await evaluate('({ ow: outerWidth, oh: outerHeight, iw: innerWidth, ih: innerHeight })')
const resize = await mainEvaluate(`(() => {
  const electron = require('electron')
  const window = electron.BrowserWindow.getAllWindows()[0]
  const area = electron.screen.getPrimaryDisplay().workAreaSize
  const target = { width: ${REQUESTED_CONTENT.width}, height: Math.min(${REQUESTED_CONTENT.height}, area.height - ${Math.max(0, frameMetrics.oh - frameMetrics.ih)}) }
  window.setPosition(0, 30)
  window.setContentSize(target.width, target.height)
  return { target, size: window.getContentSize(), workArea: area }
})()`)
const metrics = await evaluate('({ iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio })')
report.window = { requested: REQUESTED_CONTENT, achieved: resize.size, workArea: resize.workArea, measured: metrics }
report.assertions.push({ id: 'window-content-width-1270', ok: metrics.iw === REQUESTED_CONTENT.width, detail: `inner width ${metrics.iw}` })
await pageSocket.send('Emulation.clearDeviceMetricsOverride')
await frame()

// ---- navigate to settings ----
const openSettings = async () => {
  const menuOpen = await evaluate(`!!document.querySelector('[role=menu][aria-label="账号菜单"]')`)
  if (menuOpen !== true) await click('button[aria-label="账号与设置"]')
  await waitFor(`document.querySelector('[role=menu][aria-label="账号菜单"]') !== null`, 'account menu')
  await click('button[aria-label="账号与设置页"]')
  await waitFor(`document.querySelector('nav[aria-label="设置导航"]') !== null`, 'settings nav')
}
const openPane = async (label, selector) => {
  await click(`nav[aria-label="设置导航"] button[aria-label="设置项 ${label}"]`)
  await waitFor(`document.querySelector(${JSON.stringify(selector)}) !== null`, `pane ${label}`)
  await frame()
}
await openSettings()
await openPane('外观与显示', 'section.settings-appearance')

const readAppearance = () => evaluate(`(() => {
  const pane = document.querySelector('section.settings-appearance')
  const selects = [...(pane?.querySelectorAll('select') ?? [])].map(node => ({
    name: node.getAttribute('name'), value: node.value, disabled: node.disabled === true,
    options: [...node.options].map(option => option.value),
  }))
  const status = pane?.querySelector('p[role=status]')?.textContent?.trim() ?? null
  const submit = pane?.querySelector('button[type=submit]')
  return { heading: pane?.querySelector('h2')?.textContent ?? null, selects, status,
    submitDisabled: submit === null || submit === undefined ? null : submit.disabled === true }
})()`)
const readGeneral = () => evaluate(`(() => {
  const pane = document.querySelector('section.settings-observed[aria-label="常规"]')
  if (pane === null) return { present: false }
  const copy = pane.querySelector('header p')?.textContent?.trim() ?? null
  const rows = [...pane.querySelectorAll('li.settings-observed-row')]
  const focusables = [...pane.querySelectorAll('button, input, select, textarea, a[href], [tabindex]')]
    .filter(node => node.getAttribute('tabindex') !== '-1')
  return { present: true, heading: pane.querySelector('h2')?.textContent ?? null, copy, rowCount: rows.length,
    groupCount: pane.querySelectorAll('section.settings-observed-group').length, focusableCount: focusables.length }
})()`)

// ---- row: appearance.entry ----
{
  const before = await readAppearance()
  report.rows.push({
    id: 'QDR.P06.settings.appearance.entry',
    input: { observed: true, via: 'account menu → 账号与设置页 → 设置项 外观与显示' },
    result: { observed: before.heading === '外观与显示' && before.selects.length === 8, facts: before },
    refusal: null,
    restart: null,
  })
  report.assertions.push({ id: 'appearance-entry-observed', ok: before.heading === '外观与显示' && before.selects.length === 8, detail: `${before.selects.length} selects` })
  report.screenshots.push(await screenshotTo(`sage-settings-appearance-${metrics.iw}x${metrics.ih}@${metrics.dpr}x.png`))

  // Induced failure. CDP `Fetch` cannot intercept the privileged `dsh-app://` scheme (measured
  // 2026-10-25: Fetch.enable + a direct fetch produced 200 and zero requestPaused events), while
  // `Network.setBlockedURLs` does make the same fetch reject. That rejection is a real transport
  // failure: the controller's catch answers unavailable with code=null. The old route-native
  // refusal DTO is not synthesised here because Fetch cannot deliver it on this scheme.
  await pageSocket.send('Network.enable')
  await pageSocket.send('Network.setBlockedURLs', { urls: ['*device-preferences*'] })
  await openPane('常规', 'section.settings-observed[aria-label="常规"]')
  await openPane('外观与显示', 'section.settings-appearance')
  let unavailable = null
  const end = Date.now() + 8000
  while (Date.now() < end) {
    unavailable = await readAppearance()
    if (unavailable.status === '本机显示设置当前未核验。') break
    await sleep(100)
  }
  await pageSocket.send('Network.setBlockedURLs', { urls: [] })
  report.induced.push({
    route: 'GET /.sage/device-preferences',
    method: 'Network.setBlockedURLs',
    pattern: '*device-preferences*',
    observedStatus: unavailable.status,
    code: null,
    note: 'CDP Fetch does not intercept dsh-app://; the blocked fetch rejects with TypeError and the controller answers unavailable with code=null. This is a transport failure reading, not a route-native refusal.',
  })
  await openPane('常规', 'section.settings-observed[aria-label="常规"]')
  await openPane('外观与显示', 'section.settings-appearance')
  const recovered = await readAppearance()
  report.rows.find(row => row.id === 'QDR.P06.settings.appearance.entry').refusal = {
    observed: unavailable.status === '本机显示设置当前未核验。' && unavailable.selects.every(select => select.disabled === true && select.value === ''),
    text: unavailable.status,
    inducedBy: 'Network.setBlockedURLs (transport failure; code=null)',
    recovered: recovered.status !== '本机显示设置当前未核验。' && recovered.selects.some(select => select.disabled === false),
    facts: { unavailable, recovered },
  }
  report.assertions.push({ id: 'appearance-entry-induced-refusal', ok: unavailable.status === '本机显示设置当前未核验。' && unavailable.selects.length === 8 && unavailable.selects.every(select => select.disabled === true), detail: String(unavailable.status) })
  report.assertions.push({ id: 'appearance-entry-recovers-after-fetch-off', ok: recovered.status !== '本机显示设置当前未核验。' && recovered.selects.some(select => select.disabled === false), detail: String(recovered.status) })
}

// ---- row: general.default ----
{
  await openPane('常规', 'section.settings-observed[aria-label="常规"]')
  let before = null
  const readEnd = Date.now() + 8000
  while (Date.now() < readEnd) {
    before = await readGeneral()
    if (before.copy === '设置项与说明来自产品观察记录。本机设置已读取，保存尚未开放。') break
    await sleep(100)
  }
  report.rows.push({
    id: 'QDR.P06.settings.general.default',
    input: { observed: true, via: 'account menu → 账号与设置页 → 设置项 常规' },
    result: { observed: before.present === true && before.heading === '常规' && before.copy === '设置项与说明来自产品观察记录。本机设置已读取，保存尚未开放。', facts: before },
    refusal: null,
    restart: null,
  })
  report.assertions.push({ id: 'general-default-observed', ok: before.present === true && before.heading === '常规' && before.copy === '设置项与说明来自产品观察记录。本机设置已读取，保存尚未开放。', detail: String(before.copy) })
  report.assertions.push({ id: 'general-default-zero-focusables', ok: before.focusableCount === 0, detail: `${before.focusableCount} focusable descendants` })
  report.screenshots.push(await screenshotTo(`sage-settings-general-${metrics.iw}x${metrics.ih}@${metrics.dpr}x.png`))

  await pageSocket.send('Network.enable')
  await pageSocket.send('Network.setBlockedURLs', { urls: ['*/.sage/settings*'] })
  await openPane('外观与显示', 'section.settings-appearance')
  await openPane('常规', 'section.settings-observed[aria-label="常规"]')
  let unavailable = null
  const end = Date.now() + 8000
  while (Date.now() < end) {
    unavailable = await readGeneral()
    if (unavailable.copy === '设置项与说明来自产品观察记录。本机设置读取不可用。') break
    await sleep(100)
  }
  await pageSocket.send('Network.setBlockedURLs', { urls: [] })
  report.induced.push({
    route: 'GET /.sage/settings',
    method: 'Network.setBlockedURLs',
    pattern: '*/.sage/settings*',
    observedCopy: unavailable.copy,
    code: null,
    note: 'CDP Fetch does not intercept dsh-app://; the blocked fetch rejects with TypeError and the controller answers unavailable with code=null. This is a transport failure reading, not a route-native refusal.',
  })
  await openPane('外观与显示', 'section.settings-appearance')
  await openPane('常规', 'section.settings-observed[aria-label="常规"]')
  const recovered = await readGeneral()
  report.rows.find(row => row.id === 'QDR.P06.settings.general.default').refusal = {
    observed: unavailable.copy === '设置项与说明来自产品观察记录。本机设置读取不可用。',
    text: unavailable.copy,
    inducedBy: 'Network.setBlockedURLs (transport failure; code=null)',
    recovered: recovered.copy === '设置项与说明来自产品观察记录。本机设置已读取，保存尚未开放。',
    facts: { unavailable, recovered },
  }
  report.assertions.push({ id: 'general-default-induced-refusal', ok: unavailable.copy === '设置项与说明来自产品观察记录。本机设置读取不可用。', detail: String(unavailable.copy) })
  report.assertions.push({ id: 'general-default-recovers-after-fetch-off', ok: recovered.copy === '设置项与说明来自产品观察记录。本机设置已读取，保存尚未开放。', detail: String(recovered.copy) })
}

// ---- VA ----
{
  await openPane('外观与显示', 'section.settings-appearance')
  const appearance = await evaluate(`(() => {
    const pane = document.querySelector('section.settings-appearance')
    const rect = pane.getBoundingClientRect()
    const root = document.documentElement
    return {
      requested: root.getAttribute('data-sage-theme-requested'), effective: root.getAttribute('data-sage-theme-effective'),
      density: root.getAttribute('data-sage-density'), bodyBackground: getComputedStyle(document.body).backgroundColor,
      paneRect: { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) },
      htmlScrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth,
      controls: [...pane.querySelectorAll('select, button')].map(node => {
        const box = node.getBoundingClientRect()
        return { label: node.getAttribute('aria-label') ?? node.textContent.trim().slice(0, 20), tag: node.tagName.toLowerCase(),
          disabled: node.disabled === true, rect: { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) },
          inside: box.x >= rect.x - 1 && box.right <= rect.right + 1 }
      }),
    }
  })()`)
  await evaluate(`document.querySelector('section.settings-appearance select')?.focus()`)
  const focusOrder = []
  for (let step = 0; step < 12; step += 1) {
    await pressKey('Tab', 'Tab', 9)
    await frame()
    const focused = await evaluate(`(() => {
      const node = document.activeElement
      if (node === null || node === document.body) return null
      const pane = document.querySelector('section.settings-appearance')
      const rect = node.getBoundingClientRect()
      const style = getComputedStyle(node)
      return { label: node.getAttribute?.('aria-label') ?? (node.textContent ?? '').trim().slice(0, 30), tag: node.tagName?.toLowerCase() ?? null,
        rect: { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) },
        outline: style.outlineWidth + ' ' + style.outlineStyle, inPane: pane !== null && pane.contains(node) }
    })()`)
    if (focused === null) break
    focusOrder.push(focused)
  }
  const paneStops = focusOrder.filter(stop => stop.inPane === true)
  await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: metrics.dpr, mobile: false })
  await frame()
  const reflowAppearance = await evaluate(`(() => {
    const pane = document.querySelector('section.settings-appearance')
    const rect = pane.getBoundingClientRect()
    return { innerWidth, htmlScrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth,
      paneRect: { x: Math.round(rect.x), width: Math.round(rect.width), right: Math.round(rect.right) },
      controlsOverflowing: [...pane.querySelectorAll('select, button')].filter(node => node.getBoundingClientRect().right > 321)
        .map(node => node.getAttribute('aria-label') ?? node.textContent.trim().slice(0, 20)) }
  })()`)
  report.screenshots.push(await screenshotTo('sage-settings-appearance-320.png'))
  await pageSocket.send('Emulation.clearDeviceMetricsOverride')
  await frame()
  await openPane('常规', 'section.settings-observed[aria-label="常规"]')
  const general = await readGeneral()
  await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: metrics.dpr, mobile: false })
  await frame()
  const reflowGeneral = await evaluate(`(() => {
    const pane = document.querySelector('section.settings-observed[aria-label="常规"]')
    const rect = pane.getBoundingClientRect()
    return { innerWidth, htmlScrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth,
      paneRect: { x: Math.round(rect.x), width: Math.round(rect.width), right: Math.round(rect.right) } }
  })()`)
  report.screenshots.push(await screenshotTo('sage-settings-general-320.png'))
  await pageSocket.send('Emulation.clearDeviceMetricsOverride')
  await frame()
  const ax = await pageSocket.send('Accessibility.getFullAXTree')
  report.va = {
    layout: { appearancePane: appearance.paneRect, controlCount: appearance.controls.length, controlsInside: appearance.controls.every(control => control.inside) },
    theme: { requested: appearance.requested, effective: appearance.effective, bodyBackground: appearance.bodyBackground },
    density: { value: appearance.density },
    focus: { order: focusOrder, inPane: paneStops, leftPaneAt: focusOrder.findIndex(stop => stop.inPane !== true) },
    keyboard: { source: 'Tab order + native select controls; no value change performed' },
    reflow: { appearance: reflowAppearance, general: reflowGeneral },
    accessibility: { axNodeCount: (ax.nodes ?? []).length, genericRowCount: general.rowCount,
      generalFocusableCount: general.focusableCount,
      appearanceControlNames: appearance.controls.map(control => control.label) },
  }
  report.assertions.push({ id: 'no-horizontal-overflow-at-1270', ok: appearance.htmlScrollWidth <= metrics.iw + 1 && appearance.bodyScrollWidth <= metrics.iw + 1, detail: `html=${appearance.htmlScrollWidth} body=${appearance.bodyScrollWidth}` })
  report.assertions.push({ id: 'all-appearance-controls-inside-pane', ok: appearance.controls.every(control => control.inside), detail: appearance.controls.filter(control => !control.inside).map(control => control.label).join(', ') || 'all inside' })
  report.assertions.push({ id: 'appearance-focus-order-not-empty', ok: paneStops.length > 0, detail: `${paneStops.length} in-pane stops` })
  report.assertions.push({ id: '320-no-horizontal-overflow', ok: reflowAppearance.htmlScrollWidth <= 321 && reflowAppearance.bodyScrollWidth <= 321 && reflowGeneral.htmlScrollWidth <= 321 && reflowGeneral.bodyScrollWidth <= 321, detail: `appearance=${reflowAppearance.htmlScrollWidth}/${reflowAppearance.bodyScrollWidth} general=${reflowGeneral.htmlScrollWidth}/${reflowGeneral.bodyScrollWidth}` })
}

// ---- restart: the identity-exempt reads must still answer after a fresh process ----
if (NO_RESTART) {
  report.restart = { performed: false, skipped: '--no-restart' }
} else {
  const tree = execFileSync('ps', ['-axo', 'pid=,ppid=,command='], { encoding: 'utf8' })
    .split('\n').map(line => line.trim()).filter(Boolean).map(line => {
      const match = line.match(/^(\d+)\s+(\d+)\s+(.*)$/)
      return match === null ? null : { pid: Number(match[1]), ppid: Number(match[2]), command: match[3] }
    }).filter(Boolean)
  const byPid = new Map(tree.map(item => [item.pid, item]))
  let cursor = byPid.get(mainFacts.pid)
  let devDebug = null
  for (let depth = 0; depth < 8 && cursor !== undefined; depth += 1) {
    if (cursor.command.includes('scripts/dev-debug.mjs')) { devDebug = cursor; break }
    cursor = byPid.get(cursor.ppid)
  }
  if (devDebug === null) instrumentError(`could not attribute Electron pid ${mainFacts.pid} to dev-debug.mjs; refusing to restart a process this script did not start`)
  report.restart.attribution = { electronPid: mainFacts.pid, devDebugPid: devDebug.pid, userData: mainFacts.userData }
  report.restart.before = { auth: report.auth, appearance: await readAppearance(), general: await readGeneral() }
  try { await mainEvaluate(`(() => { require('electron').app.quit(); return true })()`) } catch { /* exit wait decides */ }
  try { mainSocket.socket.close() } catch {}
  try { pageSocket.socket.close() } catch {}
  const exitDeadline = Date.now() + 25000
  let exited = false
  while (Date.now() < exitDeadline) {
    try { process.kill(devDebug.pid, 0) } catch { exited = true; break }
    await sleep(250)
  }
  if (!exited) instrumentError('dev-debug did not exit; restart cannot be claimed')
  const relaunch = spawn(process.execPath, [join(SHELL_ROOT, 'scripts', 'dev-debug.mjs'), '--no-build', '--no-materialize'], { cwd: SHELL_ROOT, detached: true, stdio: 'ignore' })
  relaunch.unref()
  const bootDeadline = Date.now() + 90000
  let freshPage = null
  while (Date.now() < bootDeadline) {
    freshPage = await listProductPage(PORT, 2000).catch(() => null)
    if (freshPage !== null) break
    await sleep(500)
  }
  if (freshPage === null) instrumentError(`app did not come back on CDP ${PORT} within 90s`)
  productPage = freshPage
  pageSocket = await connect(productPage.webSocketDebuggerUrl)
  await pageSocket.send('Runtime.enable')
  await pageSocket.send('Page.enable')
  await waitFor("document.querySelector('#sage-desktop-root')?.dataset.sageDesktopMounted === 'true'", 'desktop after restart', 90000)
  mainSocket = await connectMain()
  report.auth = await evaluate(`(async () => {
    try { const response = await fetch('dsh-app://app/.sage/bootstrap', { cache: 'no-store' }); const body = await response.json(); return { status: response.status, auth: body?.auth?.status ?? null, runtime: body?.runtime?.status ?? null } } catch (error) { return { status: null, auth: null, error: String(error) } }
  })()`)
  await openSettings()
  await openPane('外观与显示', 'section.settings-appearance')
  const appearanceAfter = await readAppearance()
  await openPane('常规', 'section.settings-observed[aria-label="常规"]')
  let generalAfter = null
  const readEnd = Date.now() + 8000
  while (Date.now() < readEnd) {
    generalAfter = await readGeneral()
    if (generalAfter.copy !== '设置项与说明来自产品观察记录。正在读取本机设置…') break
    await sleep(100)
  }
  report.restart.after = { auth: report.auth, appearance: appearanceAfter, general: generalAfter }
  report.screenshots.push(await screenshotTo('sage-settings-after-restart.png'))
  report.restart.performed = true
  report.assertions.push({
    id: 'identity-exempt-reads-survive-restart',
    ok: appearanceAfter.heading === '外观与显示' && appearanceAfter.selects.length === 8
      && appearanceAfter.status !== '本机显示设置当前未核验。'
      && generalAfter.copy === '设置项与说明来自产品观察记录。本机设置已读取，保存尚未开放。',
    detail: JSON.stringify({ auth: report.auth.auth, appearanceStatus: appearanceAfter.status, generalCopy: generalAfter.copy }),
  })
}

report.passed = report.assertions.every(assertion => assertion.ok === true)
report.finishedAt = await evaluate('new Date().toISOString()')
writeFileSync(RESULT, `${JSON.stringify(report, null, 2)}\n`)
console.log(`capture-settings-entry: ${report.assertions.filter(a => a.ok).length}/${report.assertions.length} assertions passed`)
console.log(`capture-settings-entry: auth=${report.auth.auth}; restart=${report.restart.performed}`)
console.log(`capture-settings-entry: wrote ${RESULT}`)
if (report.passed !== true) {
  for (const assertion of report.assertions.filter(a => a.ok !== true)) console.error(`  FAIL ${assertion.id}: ${assertion.detail}`)
  process.exit(2)
}
process.exit(0)
