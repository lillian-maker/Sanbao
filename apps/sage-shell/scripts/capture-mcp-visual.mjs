#!/usr/bin/env node
/**
 * capture-mcp-visual.mjs —— P0-2 QDR.O08.mcp.* 11 行真实 Electron 验收（EA）+ 视觉证据包（VA）
 *
 * 规格：opendesign/handoffs/sage-delivery-convergence/README.md 第 5.2 节 +
 *       ADR-0379（EA 定义 / D3 视觉只能 owner 签字）+ ADR-0380（11 行 applicationService=N/A）。
 *
 * 本脚本只做两件事：
 *   1. 用真实默认 BrowserWindow、真实鼠标/键盘事件（CDP Input.dispatchMouseEvent /
 *      Input.dispatchKeyEvent）驱动产品，逐行回答 EA 四项：输入、结果、拒绝/失效、重启。
 *   2. 产出 VA 七项读数与截图。VA 结论一律留在 pending-user-review，脚本不写 verified。
 *
 * 唯一的非 CDP 输入是打开 `<select>` 的原生菜单时：macOS 的选项层是 OS 窗口，不在 DOM、
 * 也不在 Page.captureScreenshot 里。脚本用 `screencapture -R <窗口区域>` 拍下这一层，
 * 并把「截不到」记录成 failed 读数而不是猜一个通过。
 *
 * 退出码：0 = 11 行 EA 四项读数全部取得且断言成立；2 = 读数取得但有行/断言不成立；
 *         1 = 仪器错误（不写证据文件，拒绝用部分结果冒充全量读数）。
 *
 * 用法：
 *   node apps/sage-shell/scripts/capture-mcp-visual.mjs --port 9222 --inspect-port 9229
 *   node apps/sage-shell/scripts/capture-mcp-visual.mjs --no-restart   # 只跑重启前读数
 */
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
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
const OUT = value('--out', join(SAGE_ROOT, 'assets', 'sage-reference', 'screenshots', '2026-10-24-o08-mcp'))
const DEV_ROOT = join(homedir(), 'Library', 'Application Support', 'Sage Dev')
const REQUESTED_CONTENT = { width: 1270, height: 919 }
const NO_RESTART = flag('--no-restart')
mkdirSync(OUT, { recursive: true })

function fail(message) {
  console.error(`capture-mcp-visual: ${message}`)
  process.exit(2)
}
function instrumentError(message) {
  console.error(`capture-mcp-visual: ${message}`)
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
          const timer = setTimeout(() => { pending.delete(id); rej(new Error(`CDP timeout: ${method}`)) }, 20000)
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

async function listProductPage(port, timeoutMs = 8000) {
  return fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(timeoutMs) })
    .then(response => response.json())
    .then(pages => pages.find(page => page.type === 'page' && page.url.startsWith('dsh-app://')) ?? null)
}

let productPage = await listProductPage(PORT).catch(error => instrumentError(`cannot list CDP targets on ${PORT}: ${error.message}`))
if (productPage === null) instrumentError(`no dsh-app:// page target found on ${PORT}`)
let pageSocket = await connect(productPage.webSocketDebuggerUrl).catch(error => instrumentError(error.message))

const evaluate = async (expression) => {
  const response = await pageSocket.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (response.exceptionDetails) {
    const detail = response.exceptionDetails
    const exception = detail.exception ?? {}
    const description = exception.description ?? exception.value ?? detail.text ?? '<no detail>'
    const snippet = String(expression).replace(/\s+/g, ' ').slice(0, 240)
    instrumentError(`evaluate failed: ${description}\n  expression: ${snippet}`)
  }
  return response.result.value
}
const waitFor = async (expression, label, timeoutMs = 15000) => {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    if (await evaluate(expression)) return
    await new Promise(resolve => setTimeout(resolve, 60))
  }
  instrumentError(`condition not reached: ${label}`)
}
const pointOf = async (selector) => evaluate(`(() => {
  const node = document.querySelector(${JSON.stringify(selector)})
  if (node === null) return { missing: ${JSON.stringify(selector)} }
  node.scrollIntoView({ block: 'nearest' })
  const r = node.getBoundingClientRect()
  if (r.width === 0 || r.height === 0) return { missing: ${JSON.stringify(selector)}, detail: 'zero-size element' }
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, width: r.width, height: r.height }
})()`)
const clickSafe = async (selector) => {
  const point = await pointOf(selector)
  if (point.missing !== undefined) return { ok: false, ...point }
  await pageSocket.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 })
  await pageSocket.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 })
  return { ok: true, x: point.x, y: point.y }
}
const click = async (selector) => {
  const result = await clickSafe(selector)
  if (result.ok !== true) instrumentError(`click target not found: ${result.missing}${result.detail === undefined ? '' : ` (${result.detail})`}`)
}
const pressKey = async (key, code, windowsVirtualKeyCode, modifiers = 0) => {
  // Chromium synthesizes a button's Enter/Space activation only when the key event carries its
  // text. Without it, keyDown+keyUp reached a focused 取消 button and nothing happened.
  const text = key === 'Enter' ? '\r' : code === 'Space' ? ' ' : undefined
  const payload = text === undefined ? {} : { text, unmodifiedText: text }
  await pageSocket.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode, modifiers, ...payload })
  await pageSocket.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode, modifiers })
}
const frame = () => evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))
const screenshotTo = async (name, parameters = {}) => {
  // CSS transitions (form open, button states) were still moving when the first empty-form
  // screenshot was taken; the toolbar button looked pale in the image but measured identical.
  // Settle two frames plus a short delay so the capture shows the resting state.
  await frame()
  await sleep(180)
  const { data } = await pageSocket.send('Page.captureScreenshot', { format: 'png', ...parameters })
  const buffer = Buffer.from(data, 'base64')
  writeFileSync(join(OUT, name), buffer)
  return { name, width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), bytes: buffer.length, via: 'Page.captureScreenshot' }
}

// ---- main-process inspector: window geometry + restart attribution ----
let mainSocket = null
const connectMain = async () => {
  const targets = await fetch(`http://127.0.0.1:${INSPECT_PORT}/json/list`, { signal: AbortSignal.timeout(4000) }).then(response => response.json())
  const target = targets.find(item => typeof item.webSocketDebuggerUrl === 'string' && (item.url === 'file://' || String(item.title).includes('browser_init'))) ?? targets[0]
  if (target === undefined) throw new Error('no main inspector target')
  return connect(target.webSocketDebuggerUrl)
}
const mainEvaluate = async (expression) => {
  const response = await mainSocket.send('Runtime.evaluate', { expression, includeCommandLineAPI: true, returnByValue: true, awaitPromise: true })
  if (response.exceptionDetails) throw new Error(`main evaluate failed: ${response.exceptionDetails.text}`)
  return response.result.value
}
mainSocket = await connectMain().catch(error => instrumentError(
  `main inspector not reachable on ${INSPECT_PORT}: ${error.message}. Window geometry and restart attribution are required readings.`,
))

const mainFacts = await mainEvaluate(`(() => {
  const electron = require('electron')
  const window = electron.BrowserWindow.getAllWindows()[0]
  return {
    appName: electron.app.getName(),
    userData: electron.app.getPath('userData'),
    window: { id: window.id, bounds: window.getBounds(), focused: window.isFocused(), visible: window.isVisible() },
    pid: process.pid,
  }
})()`)
if (mainFacts.userData !== join(DEV_ROOT, 'electron', 'user-data')) {
  instrumentError(`the app under CDP is not the Sage Dev instance: userData=${mainFacts.userData}`)
}

// ---- report skeleton ----
const report = {
  schemaVersion: 1,
  kind: 'sage.o08-mcp-electron-acceptance.v1',
  recordedBy: 'apps/sage-shell/scripts/capture-mcp-visual.mjs',
  spec: 'opendesign/handoffs/sage-delivery-convergence/README.md#52-p0-2--o08-mcp-十一行',
  capturedAt: null,
  devRoot: DEV_ROOT,
  packedBuild: false,
  port: Number(PORT),
  target: { url: productPage.url, id: productPage.id },
  main: mainFacts,
  window: {},
  navigation: {},
  environment: {},
  va: { layout: null, theme: null, density: null, focus: null, keyboard: null, reflow320: null, accessibility: null },
  rows: [],
  restart: { performed: false, before: null, after: null },
  screenshots: [],
  assertions: [],
}
report.capturedAt = await evaluate('new Date().toISOString()')

await pageSocket.send('Runtime.enable')
await pageSocket.send('Page.enable')
await waitFor("document.querySelector('#sage-desktop-root')?.dataset.sageDesktopMounted === 'true'", 'desktop mounted')

// The gate's Electron test windows steal OS focus while it runs. Native menus and OS screenshots
// need the product window to be the key window, so take it explicitly and record the outcome.
await mainEvaluate(`(() => {
  const electron = require('electron')
  electron.app.focus({ steal: true })
  const window = electron.BrowserWindow.getAllWindows()[0]
  window.show(); window.focus(); window.moveTop()
  return window.isFocused()
})()`)
await sleep(400)

// ---- 0. window geometry: 1270×919 content, same reading as the P06 package ----
const frameMetrics = await evaluate('({ ow: outerWidth, oh: outerHeight, iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio })')
const frameWidth = Math.max(0, frameMetrics.ow - frameMetrics.iw)
const frameHeight = Math.max(0, frameMetrics.oh - frameMetrics.ih)
const resize = await mainEvaluate(`(() => {
  const electron = require('electron')
  const window = electron.BrowserWindow.getAllWindows()[0]
  const area = electron.screen.getPrimaryDisplay().workAreaSize
  const maxContentHeight = area.height - ${frameHeight}
  const target = { width: ${REQUESTED_CONTENT.width}, height: Math.min(${REQUESTED_CONTENT.height}, maxContentHeight) }
  window.setPosition(0, 30)
  window.setContentSize(target.width, target.height)
  return { target, size: window.getContentSize(), workArea: area, frame: { width: ${frameWidth}, height: ${frameHeight} }, bounds: window.getBounds() }
})()`)
const metrics = await evaluate('({ iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio })')
report.window = { requested: REQUESTED_CONTENT, achieved: resize.size, workArea: resize.workArea, measured: metrics, bounds: resize.bounds }
report.assertions.push({ id: 'window-content-width-1270', ok: metrics.iw === REQUESTED_CONTENT.width, detail: `inner width ${metrics.iw}` })
await pageSocket.send('Emulation.clearDeviceMetricsOverride')
await frame()

// ---- 1. navigation: the matrix trigger path, then the product's actual entry ----
// Matrix source.trigger says Qoder → 设置 → 扩展管理 → 连接器 → 添加. In this Sage build the
// settings pane named 扩展管理 is a registry stub that points at the sidebar 扩展 page, so the
// reachable entry is 侧栏 扩展 → 连接器 → 添加 MCP. Both facts are recorded, not smoothed over.
const stateAt = () => evaluate(`(() => ({
  settingsNav: !!document.querySelector('nav[aria-label="设置导航"]'),
  extensionsPage: !!document.querySelector('section[aria-label="扩展管理"] [role=tablist][aria-label="扩展类型"]'),
  form: !!document.querySelector('.mcp-form'),
}))()`)
let current = await stateAt()
if (current.settingsNav) {
  await click('button[aria-label="返回应用"]')
  await waitFor("!document.querySelector('nav[aria-label=\"设置导航\"]')", 'left settings')
  current = await stateAt()
}
if (!current.settingsNav) {
  await click('button[aria-label="账号与设置"]')
  await waitFor("!!document.querySelector('[role=menu][aria-label=\"账号菜单\"]')", 'account menu open')
  await click('button[aria-label="账号与设置页"]')
  await waitFor("!!document.querySelector('nav[aria-label=\"设置导航\"]')", 'settings nav')
  await click('nav[aria-label="设置导航"] button[aria-label="设置项 扩展管理"]')
  await waitFor("!!document.querySelector('section[aria-label=\"扩展管理\"]')", 'settings extensions pane')
  report.navigation.settingsPane = await evaluate(`(() => {
    const section = [...document.querySelectorAll('section')].find(node => node.getAttribute('aria-label') === '扩展管理')
    return {
      ariaLabel: section?.getAttribute('aria-label') ?? null,
      text: section?.innerText ?? null,
      hasExtensionKindTabs: section?.querySelector('[role=tablist][aria-label="扩展类型"]') !== null,
      hasAddMcp: section?.querySelector('button[aria-label="添加 MCP"]') !== null,
    }
  })()`)
  await click('button[aria-label="返回应用"]')
  await waitFor("!document.querySelector('nav[aria-label=\"设置导航\"]')", 'left settings after stub')
}
await click('button[aria-label="扩展"]')
await waitFor("!!document.querySelector('section[aria-label=\"扩展管理\"] [role=tablist][aria-label=\"扩展类型\"]')", 'extensions page')
await click('section[aria-label="扩展管理"] button[role=tab][aria-label="连接器"]')
await waitFor("!!document.querySelector('button[aria-label=\"添加 MCP\"]')", 'connector tab')
report.navigation.entry = await evaluate(`(() => {
  const page = document.querySelector('section[aria-label="扩展管理"]')
  return {
    pageLabel: page.getAttribute('aria-label'),
    tabs: [...page.querySelectorAll('[role=tablist][aria-label="扩展类型"] [role=tab]')]
      .map(node => ({ label: node.getAttribute('aria-label'), selected: node.getAttribute('aria-selected') })),
    addMcpVisible: page.querySelector('button[aria-label="添加 MCP"]') !== null,
    unavailableText: page.querySelector('.extensions-empty')?.textContent ?? null,
  }
})()`)
report.assertions.push({
  id: 'product-entry-reaches-connectors',
  ok: report.navigation.entry.tabs.some(tab => tab.label === '连接器' && tab.selected === 'true') && report.navigation.entry.addMcpVisible === true,
  detail: JSON.stringify(report.navigation.entry.tabs),
})
report.screenshots.push(await screenshotTo(`sage-o08-extensions-connectors-${metrics.iw}x${metrics.ih}@${metrics.dpr}x.png`))

// ---- 2. form helpers ----
const formOpen = async () => evaluate(`document.querySelector('.mcp-form input[aria-label="名称"]') !== null`)
const openForm = async () => {
  if (await formOpen()) return { alreadyOpen: true }
  await click('button[aria-label="添加 MCP"]')
  await waitFor("!!document.querySelector('.mcp-form input[aria-label=\"名称\"]')", 'mcp form')
  await frame()
  return { alreadyOpen: false }
}
const readForm = async () => evaluate(`(() => {
  const form = document.querySelector('.mcp-form')
  if (form === null) return { open: false }
  const one = (selector) => form.querySelector(selector)
  const valueOf = (selector) => one(selector)?.value ?? null
  const placeholderOf = (selector) => one(selector)?.placeholder ?? null
  const rectOf = (node) => { if (node === null) return null; const r = node.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) } }
  const inputs = (prefix) => [...form.querySelectorAll('input')]
    .filter(node => (node.getAttribute('aria-label') ?? '').startsWith(prefix))
    .map(node => ({ label: node.getAttribute('aria-label'), placeholder: node.placeholder, value: node.value }))
  const select = one('select[aria-label="传输类型"]')
  const notice = one('.mcp-notice')
  const discard = one('[role=alertdialog]')
  const body = one('.mcp-form-body')
  return {
    open: true,
    region: { role: form.getAttribute('role'), label: form.getAttribute('aria-label'), rect: rectOf(form) },
    activeTab: one('[role=tab][aria-selected=true]')?.textContent ?? null,
    name: { value: valueOf('input[aria-label="名称"]'), placeholder: placeholderOf('input[aria-label="名称"]'), focused: document.activeElement === one('input[aria-label="名称"]') },
    preview: one('.mcp-name-preview')?.textContent ?? null,
    transport: {
      value: select?.value ?? null,
      focused: document.activeElement === select,
      options: select === null ? [] : [...select.options].map(option => ({ text: option.textContent, value: option.value, disabled: option.disabled })),
    },
    url: { present: one('input[aria-label="服务地址"]') !== null, value: valueOf('input[aria-label="服务地址"]'), placeholder: placeholderOf('input[aria-label="服务地址"]') },
    command: { present: one('input[aria-label="命令"]') !== null, value: valueOf('input[aria-label="命令"]'), placeholder: placeholderOf('input[aria-label="命令"]') },
    workdir: { present: one('input[aria-label="工作目录"]') !== null, value: valueOf('input[aria-label="工作目录"]'), placeholder: placeholderOf('input[aria-label="工作目录"]') },
    json: { present: one('textarea[aria-label="MCP JSON"]') !== null, value: valueOf('textarea[aria-label="MCP JSON"]') },
    hints: [...form.querySelectorAll('.mcp-hint')].map(node => node.textContent),
    addButtons: ['添加参数', '添加变量', '添加 Header'].map(label => ({ label, present: one('button[aria-label="' + label + '"]') !== null })),
    argumentRows: inputs('参数 '),
    environmentRows: inputs('环境变量 '),
    headerRows: inputs('Header '),
    removeButtons: [...form.querySelectorAll('button')].map(node => node.getAttribute('aria-label')).filter(label => (label ?? '').startsWith('移除')),
    buttons: [...form.querySelectorAll('button')].map(node => ({ label: node.getAttribute('aria-label'), text: (node.textContent ?? '').trim(), disabled: node.disabled === true, className: node.className })),
    addMcpDisabled: one('button[aria-label="添加 MCP"]')?.disabled ?? null,
    previewImportPresent: one('button[aria-label="预览导入"]') !== null,
    notice: notice === null ? null : notice.textContent,
    discard: discard === null ? null : {
      label: discard.getAttribute('aria-label'),
      text: discard.innerText,
      buttons: [...discard.querySelectorAll('button')].map(node => ({ label: node.getAttribute('aria-label'), className: node.className })),
      focused: document.activeElement?.getAttribute?.('aria-label') ?? null,
      hasCloseButton: discard.querySelector('button[aria-label="关闭"]') !== null,
    },
    focused: document.activeElement?.getAttribute?.('aria-label') ?? document.activeElement?.tagName ?? null,
    body: body === null ? null : { scrollTop: body.scrollTop, scrollHeight: body.scrollHeight, clientHeight: body.clientHeight },
  }
})()`)
const closeForm = async () => {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const state = await evaluate(`(() => ({
      form: document.querySelector('.mcp-form') !== null,
      discard: document.querySelector('.mcp-form [role=alertdialog]') !== null,
    }))()`)
    if (!state.form) return
    if (state.discard) {
      await click('.mcp-form [role=alertdialog] button[aria-label="放弃修改"]')
    } else {
      await click('.mcp-form button[aria-label="取消"]')
    }
    await sleep(120)
  }
  if (await formOpen()) instrumentError('form did not close after cancel/discard')
  await frame()
}
const clickAndReadNotice = async (label) => {
  const result = await clickSafe(`.mcp-form button[aria-label="${label}"]`)
  await frame()
  const notice = await evaluate(`document.querySelector('.mcp-form .mcp-notice')?.textContent ?? null`)
  return { clicked: result.ok === true, label, notice, via: 'Input.dispatchMouseEvent' }
}
const typeInto = async (selector, text) => {
  await click(selector)
  for (const character of text) {
    const code = character === '-' ? 'Minus' : /[a-z]/i.test(character) ? `Key${character.toUpperCase()}` : character
    const virtualKey = character === '-' ? 189 : /[a-z]/i.test(character) ? character.toUpperCase().charCodeAt(0) : character.charCodeAt(0)
    await pageSocket.send('Input.dispatchKeyEvent', { type: 'keyDown', key: character, code, text: character, unmodifiedText: character, windowsVirtualKeyCode: virtualKey })
    await pageSocket.send('Input.dispatchKeyEvent', { type: 'keyUp', key: character, code, windowsVirtualKeyCode: virtualKey })
  }
  await frame()
  const actual = await evaluate(`document.querySelector(${JSON.stringify(selector)})?.value ?? null`)
  if (actual !== text) {
    await pageSocket.send('Input.insertText', { text })
    await frame()
  }
  return {
    selector,
    expected: text,
    actual: await evaluate(`document.querySelector(${JSON.stringify(selector)})?.value ?? null`),
    via: actual === text ? 'Input.dispatchKeyEvent' : 'Input.insertText',
  }
}
// Choose a transport without programmatic value assignment. The first attempt is the keyboard
// typeahead a native <select> already implements ('s' cycles STDIO→SSE, 'h' picks HTTP); the
// second is ArrowDown×N + Enter. Both are real CDP key events on a focused select. If neither
// changes the value, the script stops rather than silently assigning `.value`.
const chooseTransport = async (label) => {
  const select = 'select[aria-label="传输类型"]'
  const target = { STDIO: 'stdio', HTTP: 'http', SSE: 'sse' }[label]
  const read = () => evaluate(`document.querySelector('${select}')?.value ?? null`)
  const focus = () => evaluate(`document.querySelector('${select}').focus()`)
  const attempts = []
  // Typeahead buffer is per-select and resets after ~1s; wait it out so a previous selection
  // cannot prefix the next letter sequence.
  await sleep(1300)
  await focus()
  const letter = { STDIO: 's', HTTP: 'h', SSE: 's' }[label]
  // Native select typeahead cycles same-initial options: 's' → STDIO → SSE → STDIO. Loop until
  // the target value appears (max 4), which also covers entering after a different transport.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await pageSocket.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key: letter, code: `Key${letter.toUpperCase()}`, text: letter, unmodifiedText: letter,
      windowsVirtualKeyCode: letter.toUpperCase().charCodeAt(0),
    })
    await pageSocket.send('Input.dispatchKeyEvent', { type: 'keyUp', key: letter, code: `Key${letter.toUpperCase()}`, windowsVirtualKeyCode: letter.toUpperCase().charCodeAt(0) })
    await sleep(260)
    const value = await read()
    attempts.push({ method: `typeahead:${letter}`, attempt, value })
    if (value === target) return { ok: true, value: target, via: `typeahead:${letter}`, attempts }
  }
  // Arrows are recorded as a fallback attempt; on this Electron/macOS build they did not move a
  // focused closed <select>, so a failure here stops the script rather than assigning `.value`.
  await focus()
  const downs = { STDIO: 1, HTTP: 2, SSE: 3 }[label]
  for (let index = 0; index < downs; index += 1) {
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await sleep(60)
  }
  await pressKey('Enter', 'Enter', 13)
  await frame()
  attempts.push({ method: `arrowdown:${downs}+Enter`, value: await read() })
  if ((await read()) === target) return { ok: true, value: target, via: attempts.at(-1).method, attempts }
  return { ok: false, expected: target, attempts }
}
const setTransportStrict = async (label) => {
  const chosen = await chooseTransport(label)
  if (chosen.ok !== true) {
    instrumentError(`could not select transport ${label} with real key events; value stayed ${JSON.stringify(await evaluate(`document.querySelector('select[aria-label="传输类型"]')?.value ?? null`))}. Refusing to assign .value programmatically.`)
  }
  await waitFor(`document.querySelector('select[aria-label="传输类型"]')?.value === ${JSON.stringify(chosen.value)}`, `transport ${label}`)
  return chosen
}

const rows = []
const row = (id, facts) => rows.push({ id, ...facts })
const RESTART_PLACEHOLDER = { observed: false, before: null, after: null, persisted: null }
const eaOf = (entry) => ({
  input: entry.input?.observed === true,
  result: entry.result?.observed === true,
  refusal: entry.refusal?.observed === true,
  restart: entry.restart?.observed === true,
})

// ---- 3. row walks ----
const entryPath = report.navigation.entry
const emptyForm = await (async () => { await openForm(); return readForm() })()
report.assertions.push({
  id: 'empty-form-shape-observed',
  ok: emptyForm.open === true && emptyForm.name.value === '' && emptyForm.name.placeholder === '例如 github-search'
    && emptyForm.transport.value === '' && emptyForm.buttons.some(button => button.label === '取消')
    && emptyForm.buttons.some(button => button.label === '添加 MCP') && emptyForm.buttons.some(button => button.label === '关闭')
    && emptyForm.preview === null,
  detail: JSON.stringify({ name: emptyForm.name, transport: emptyForm.transport.value, buttons: emptyForm.buttons.map(button => button.label) }),
})
report.screenshots.push(await screenshotTo(`sage-o08-mcp-form-empty-${metrics.iw}x${metrics.ih}@${metrics.dpr}x.png`))

// --- row: QDR.O08.mcp.form.empty ---
{
  const reading = await readForm()
  const refusal = await clickAndReadNotice('添加 MCP')
  row('QDR.O08.mcp.form.empty', {
    title: '添加自定义 MCP：空表单',
    definitionScope: {
      triggerDescribesEntry: true,
      needsSubpage: false,
      reason: 'trigger 描述的是进入空表单这一状态；Sage 的默认入口是侧栏「扩展」→ 连接器 → 添加 MCP。设置 → 扩展管理 在 Sage 是登记桩，明说管理面在侧栏「扩展」。本条不需要子页。',
    },
    input: { observed: true, via: 'real navigation clicks + 添加 MCP click', path: entryPath, facts: { activeTab: reading.activeTab, active: reading.focused } },
    result: {
      observed: reading.open === true && reading.name.value === '' && reading.name.placeholder === '例如 github-search'
        && reading.transport.value === '' && reading.buttons.some(button => button.label === '取消')
        && reading.buttons.some(button => button.label === '添加 MCP') && reading.buttons.some(button => button.label === '关闭'),
      facts: {
        activeTab: reading.activeTab,
        name: reading.name,
        transportValue: reading.transport.value,
        options: reading.transport.options,
        preview: reading.preview,
        addMcpDisabled: reading.addMcpDisabled,
        buttons: reading.buttons.map(button => button.label),
      },
      note: '添加 MCP 未标禁用：addMcpDisabled=false。观察记录明说不能从 AX 推断空表单校验，本行只记录按钮可见且未禁用。',
    },
    refusal: { observed: refusal.notice !== null, attempted: '添加 MCP', text: refusal.notice, code: null, via: refusal.via },
    restart: RESTART_PLACEHOLDER,
  })
}

// --- row: QDR.O08.mcp.transport.open ---
// Real coordinate click opens the native option layer. Page.captureScreenshot cannot see an OS
// menu, so the popup is captured with `screencapture -R` over the product window's screen rect.
{
  const select = 'select[aria-label="传输类型"]'
  const clicked = await clickSafe(select)
  await sleep(500)
  const afterClick = await evaluate(`(() => { const node = document.querySelector('${select}'); return { value: node?.value ?? null, focused: document.activeElement === node, active: document.activeElement?.getAttribute?.('aria-label') ?? null } })()`)
  const windowBounds = await mainEvaluate(`(() => { const w = require('electron').BrowserWindow.getAllWindows()[0]; return w.getBounds() })()`)
  let popupShot = null
  try {
    execFileSync('screencapture', ['-x', `-R${windowBounds.x},${windowBounds.y},${windowBounds.width},${windowBounds.height}`, join(OUT, 'sage-o08-mcp-transport-popup-os.png')], { stdio: 'ignore' })
    const size = statSync(join(OUT, 'sage-o08-mcp-transport-popup-os.png'))
    popupShot = { name: 'sage-o08-mcp-transport-popup-os.png', bytes: size.size, via: 'screencapture -R (native OS menu is outside Page.captureScreenshot)' }
    report.screenshots.push(popupShot)
  } catch (error) {
    popupShot = { name: 'sage-o08-mcp-transport-popup-os.png', error: String(error?.message ?? error).slice(0, 300), via: 'screencapture -R' }
  }
  // Close the native menu. CDP keys may be swallowed by the OS menu; the fallbacks are an OS-level
  // Escape and a real click on the name field.
  await pressKey('Escape', 'Escape', 27)
  await sleep(200)
  try { execFileSync('osascript', ['-e', 'tell application "System Events" to key code 53'], { stdio: 'ignore' }) } catch {}
  await sleep(200)
  const responsiveness = await (async () => {
    await click('input[aria-label="名称"]')
    await typeInto('input[aria-label="名称"]', 'probe')
    return evaluate(`document.querySelector('input[aria-label="名称"]')?.value ?? null`)
  })()
  const closedBy = responsiveness === 'probe' ? 'cdp-escape + os-escape + name click (renderer responsive)' : 'unverified'
  const options = await evaluate(`[...document.querySelectorAll('select[aria-label="传输类型"] option')].map(option => ({ text: option.textContent, value: option.value, disabled: option.disabled }))`)
  // The probe text is a draft change; close and reopen so the refusal reading below belongs to a
  // clean empty form (the same state the transport menu opens from), not to the probe draft.
  await closeForm()
  await openForm()
  const reread = await readForm()
  const refusal = await clickAndReadNotice('添加 MCP')
  row('QDR.O08.mcp.transport.open', {
    title: '添加自定义 MCP：传输类型菜单',
    definitionScope: {
      triggerDescribesEntry: true,
      needsSubpage: false,
      reason: 'trigger 是空表单内点击传输类型组合框；Sage 用原生 <select>，选项层是 OS 菜单。行定义就是这层菜单本身，不需要子页。',
    },
    input: { observed: clicked.ok === true && afterClick.focused === true, via: 'Input.dispatchMouseEvent at the select rect', facts: { point: clicked, afterClick } },
    result: {
      observed: popupShot?.bytes > 0 && options.length === 4,
      facts: {
        nativePopupScreenshot: popupShot,
        options,
        optionOrder: options.map(option => option.text),
        closedBy,
        note: '选项层是 macOS 原生 select 菜单：不在 DOM、aria-expanded 不存在、Page.captureScreenshot 拍不到。证据是窗口区域 OS 截图 + options 枚举。',
      },
    },
    refusal: { observed: refusal.notice !== null, attempted: '添加 MCP', text: refusal.notice, code: null, ticket: 'T10', via: refusal.via },
    restart: RESTART_PLACEHOLDER,
  })
  // Re-open state check is the true post-probe state; expose it to the next walk.
  report.navigation.afterTransportProbe = reread
}

// --- row: QDR.O08.mcp.form.stdio (also the base for the two stdio row walks) ---
{
  const chosen = await setTransportStrict('STDIO')
  const reading = await readForm()
  const refusal = await clickAndReadNotice('添加 MCP')
  row('QDR.O08.mcp.form.stdio', {
    title: '添加自定义 MCP：STDIO 字段',
    definitionScope: {
      triggerDescribesEntry: true,
      needsSubpage: false,
      reason: 'trigger 是传输菜单选择 STDIO 后同一表单出现的字段集；不需要子页。',
    },
    input: { observed: chosen.ok === true, via: chosen.via, facts: chosen },
    result: {
      observed: reading.command.present === true && reading.command.placeholder === '例如 npx 或 python'
        && reading.workdir.present === true && reading.workdir.placeholder === '/absolute/path'
        && reading.hints.includes('只接受绝对路径。')
        && reading.argumentRows.length === 0 && reading.environmentRows.length === 0
        && reading.addButtons.find(button => button.label === '添加参数')?.present === true
        && reading.addButtons.find(button => button.label === '添加变量')?.present === true,
      facts: { transport: reading.transport, command: reading.command, workdir: reading.workdir, hints: reading.hints, argumentRows: reading.argumentRows, environmentRows: reading.environmentRows, addButtons: reading.addButtons, name: reading.name },
    },
    refusal: { observed: refusal.notice !== null, attempted: '添加 MCP', text: refusal.notice, code: null, via: refusal.via },
    restart: RESTART_PLACEHOLDER,
  })
  report.screenshots.push(await screenshotTo(`sage-o08-mcp-stdio-${metrics.iw}x${metrics.ih}@${metrics.dpr}x.png`))

  // --- row: QDR.O08.mcp.stdio.argument-row ---
  {
    await click('.mcp-form button[aria-label="添加参数"]')
    await frame()
    const withRow = await readForm()
    const focusKept = await evaluate(`document.activeElement?.getAttribute?.('aria-label') ?? null`)
    const refusal = await clickAndReadNotice('添加 MCP')
    const remove = await clickSafe('.mcp-form button[aria-label="移除参数 1"]')
    await frame()
    const afterRemove = await readForm()
    row('QDR.O08.mcp.stdio.argument-row', {
      title: '添加自定义 MCP：STDIO 参数行',
      definitionScope: {
        triggerDescribesEntry: true,
        needsSubpage: false,
        reason: 'trigger 是 STDIO 表单内点击添加参数；行定义就是这一条本地行，不需要子页。',
      },
      input: { observed: withRow.argumentRows.length === 1, via: 'Input.dispatchMouseEvent on 添加参数', facts: { rowsAfterAdd: withRow.argumentRows } },
      result: {
        observed: withRow.argumentRows.length === 1 && withRow.argumentRows[0].placeholder === '输入一个参数'
          && withRow.removeButtons.includes('移除参数 1') && focusKept === '添加参数' && afterRemove.argumentRows.length === 0,
        facts: {
          argumentRow: withRow.argumentRows[0],
          removeButtonPresent: withRow.removeButtons.includes('移除参数 1'),
          addButtonKeptFocus: focusKept,
          rowsAfterRemove: afterRemove.argumentRows.length,
          removeClicked: remove.ok,
        },
      },
      refusal: { observed: refusal.notice !== null, attempted: '添加 MCP', text: refusal.notice, code: null, ticket: 'T10', via: refusal.via, note: '在新增的参数行存在时点击添加 MCP，读数属于本行状态。' },
      restart: RESTART_PLACEHOLDER,
    })
  }

  // --- row: QDR.O08.mcp.stdio.environment-row ---
  {
    await click('.mcp-form button[aria-label="添加变量"]')
    await frame()
    const withVar = await readForm()
    const focusKept = await evaluate(`document.activeElement?.getAttribute?.('aria-label') ?? null`)
    // The row may sit below the internal fold; scroll the form body as the observation did.
    const scrolled = await evaluate(`(() => {
      const body = document.querySelector('.mcp-form-body')
      const target = document.querySelector('input[aria-label="环境变量 1 名称"]')
      if (body === null || target === null) return null
      const before = body.scrollTop
      target.scrollIntoView({ block: 'nearest' })
      return { before, after: body.scrollTop, rowRect: (() => { const r = target.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) } })() }
    })()`)
    await frame()
    const refusal = await clickAndReadNotice('添加 MCP')
    const remove = await clickSafe('.mcp-form button[aria-label="移除环境变量 1"]')
    await frame()
    const afterRemove = await readForm()
    row('QDR.O08.mcp.stdio.environment-row', {
      title: '添加自定义 MCP：STDIO 环境变量行',
      definitionScope: {
        triggerDescribesEntry: true,
        needsSubpage: false,
        reason: 'trigger 是无参数行的 STDIO 表单点击添加变量并滚动正文；行定义就是这条本地行，不需要子页。',
      },
      input: { observed: withVar.environmentRows.length === 2, via: 'Input.dispatchMouseEvent on 添加变量', facts: { rowsAfterAdd: withVar.environmentRows, scrolled } },
      result: {
        observed: withVar.environmentRows.length === 2 && withVar.environmentRows[0].placeholder === '变量名'
          && withVar.environmentRows[1].placeholder === '变量值'
          && withVar.removeButtons.includes('移除环境变量 1') && focusKept === '添加变量' && afterRemove.environmentRows.length === 0,
        facts: {
          environmentRows: withVar.environmentRows,
          removeButtonPresent: withVar.removeButtons.includes('移除环境变量 1'),
          addButtonKeptFocus: focusKept,
          rowsAfterRemove: afterRemove.environmentRows.length,
          removeClicked: remove.ok,
          scrolled,
        },
        note: '名称/值占位为 变量名/变量值；秘密值显隐未观察，本行不断言。',
      },
      refusal: { observed: refusal.notice !== null, attempted: '添加 MCP', text: refusal.notice, code: null, ticket: 'T10', via: refusal.via, note: '在环境变量行存在时点击添加 MCP，读数属于本行状态。' },
      restart: RESTART_PLACEHOLDER,
    })
  }
  await closeForm()
}

// --- row: QDR.O08.mcp.form.http ---
{
  await openForm()
  const chosen = await setTransportStrict('HTTP')
  const reading = await readForm()
  const refusal = await clickAndReadNotice('添加 MCP')
  row('QDR.O08.mcp.form.http', {
    title: '添加自定义 MCP：HTTP 字段',
    definitionScope: {
      triggerDescribesEntry: true,
      needsSubpage: false,
      reason: 'trigger 是空表单展开传输菜单并选择 HTTP；不需要子页。',
    },
    input: { observed: chosen.ok === true, via: chosen.via, facts: chosen },
    result: {
      observed: reading.url.present === true && reading.url.placeholder === 'https://example.com/mcp'
        && reading.hints.some(hint => hint.includes('不要在 URL 中放入 token 或密码'))
        && reading.headerRows.length === 0
        && reading.addButtons.find(button => button.label === '添加 Header')?.present === true,
      facts: { transport: reading.transport, url: reading.url, hints: reading.hints, headerRows: reading.headerRows, addButtons: reading.addButtons, name: reading.name },
    },
    refusal: { observed: refusal.notice !== null, attempted: '添加 MCP', text: refusal.notice, code: null, via: refusal.via },
    restart: RESTART_PLACEHOLDER,
  })

  // --- row: QDR.O08.mcp.http.header-row ---
  {
    await click('.mcp-form button[aria-label="添加 Header"]')
    await frame()
    const withHeader = await readForm()
    const focusKept = await evaluate(`document.activeElement?.getAttribute?.('aria-label') ?? null`)
    report.screenshots.push(await screenshotTo(`sage-o08-mcp-http-header-row-${metrics.iw}x${metrics.ih}@${metrics.dpr}x.png`))
    const refusal = await clickAndReadNotice('添加 MCP')
    const remove = await clickSafe('.mcp-form button[aria-label="移除 Header 1"]')
    await frame()
    const afterRemove = await readForm()
    row('QDR.O08.mcp.http.header-row', {
      title: '添加自定义 MCP：HTTP Header 行',
      definitionScope: {
        triggerDescribesEntry: true,
        needsSubpage: false,
        reason: 'trigger 是 HTTP 表单点击添加 Header；行定义就是这一条本地行，不需要子页。',
      },
      input: { observed: withHeader.headerRows.length === 2, via: 'Input.dispatchMouseEvent on 添加 Header', facts: { rowsAfterAdd: withHeader.headerRows } },
      result: {
        observed: withHeader.headerRows.length === 2 && withHeader.headerRows[0].placeholder === 'Header 名称' && withHeader.headerRows[1].placeholder === 'Header 值'
          && withHeader.removeButtons.includes('移除 Header 1') && focusKept === '添加 Header' && afterRemove.headerRows.length === 0,
        facts: {
          headerRows: withHeader.headerRows,
          removeButtonPresent: withHeader.removeButtons.includes('移除 Header 1'),
          addButtonKeptFocus: focusKept,
          rowsAfterRemove: afterRemove.headerRows.length,
          removeClicked: remove.ok,
        },
        note: '只验证一条空行；任意数量与凭据遮蔽未断言。',
      },
      refusal: { observed: refusal.notice !== null, attempted: '添加 MCP', text: refusal.notice, code: null, ticket: 'T10', via: refusal.via, note: '在 Header 行存在时点击添加 MCP，读数属于本行状态。' },
      restart: RESTART_PLACEHOLDER,
    })
  }

  // --- row: QDR.O08.mcp.form.sse (trigger: HTTP already selected → choose SSE) ---
  {
    const before = await readForm()
    const chosen = await setTransportStrict('SSE')
    const reading = await readForm()
    const retention = {
      urlRetained: before.url.value === reading.url.value,
      note: '观察未核验跨传输已填数据保留；本行只记录两个值，不断言保留算法。',
    }
    const refusal = await clickAndReadNotice('添加 MCP')
    row('QDR.O08.mcp.form.sse', {
      title: '添加自定义 MCP：SSE 字段',
      definitionScope: {
        triggerDescribesEntry: true,
        needsSubpage: false,
        reason: 'trigger 是 HTTP 已选后再选择 SSE；同一表单内的字段集变化，不需要子页。',
      },
      input: { observed: chosen.ok === true, via: chosen.via, facts: { previousTransport: before.transport.value, chosen } },
      result: {
        observed: reading.url.present === true && reading.url.placeholder === 'https://example.com/mcp'
          && reading.headerRows.length === 0 && reading.name.value === ''
          && reading.addButtons.find(button => button.label === '添加 Header')?.present === false,
        facts: { transport: reading.transport, url: reading.url, headerRows: reading.headerRows, addButtons: reading.addButtons, name: reading.name, crossTransportRetention: retention },
      },
      refusal: { observed: refusal.notice !== null, attempted: '添加 MCP', text: refusal.notice, code: null, via: refusal.via },
      restart: RESTART_PLACEHOLDER,
    })

    // --- row: QDR.O08.mcp.name.preview (trigger: SSE name input sanbao-fixture) ---
    {
      const typed = await typeInto('.mcp-form input[aria-label="名称"]', 'sanbao-fixture')
      const reading = await readForm()
      report.screenshots.push(await screenshotTo(`sage-o08-mcp-sse-name-preview-${metrics.iw}x${metrics.ih}@${metrics.dpr}x.png`))
      const refusal = await clickAndReadNotice('添加 MCP')
      row('QDR.O08.mcp.name.preview', {
        title: '添加自定义 MCP：名称预览',
        definitionScope: {
          triggerDescribesEntry: true,
          needsSubpage: false,
          reason: 'trigger 是 SSE 名称输入 sanbao-fixture；预览是同一表单行，不需要子页。',
        },
        input: { observed: typed.actual === 'sanbao-fixture', via: typed.via, facts: typed },
        result: {
          observed: reading.preview === 'Agent 将看到 serverName：sanbao_fixture' && reading.name.value === 'sanbao-fixture',
          facts: { name: reading.name, preview: reading.preview, transport: reading.transport.value },
          note: '只验证这一组映射；完整标准化算法未观察，不发明。',
        },
        refusal: { observed: refusal.notice !== null, attempted: '添加 MCP', text: refusal.notice, code: null, via: refusal.via },
        restart: RESTART_PLACEHOLDER,
      })

      // --- row: QDR.O08.mcp.discard.open (trigger: dirty SSE draft → 取消) ---
      {
        const refusal = await clickAndReadNotice('添加 MCP')
        const cancel = await clickSafe('.mcp-form button[aria-label="取消"]')
        await waitFor("!!document.querySelector('.mcp-form [role=alertdialog]')", 'discard dialog')
        const withDiscard = await readForm()
        report.screenshots.push(await screenshotTo(`sage-o08-mcp-discard-${metrics.iw}x${metrics.ih}@${metrics.dpr}x.png`))
        await click('.mcp-form [role=alertdialog] button[aria-label="继续编辑"]')
        await frame()
        const afterKeep = await readForm()
        await click('.mcp-form button[aria-label="取消"]')
        await waitFor("!!document.querySelector('.mcp-form [role=alertdialog]')", 'discard dialog second')
        await click('.mcp-form [role=alertdialog] button[aria-label="放弃修改"]')
        await frame()
        const closed = await readForm()
        const reopened = await (async () => { await openForm(); return readForm() })()
        row('QDR.O08.mcp.discard.open', {
          title: '添加自定义 MCP：放弃未保存修改确认',
          definitionScope: {
            triggerDescribesEntry: true,
            needsSubpage: false,
            reason: 'trigger 是含 sanbao-fixture 名称的 SSE 草稿点击取消；确认框就在同一表单，不需要子页。',
          },
          input: { observed: cancel.ok === true, via: 'Input.dispatchMouseEvent on 取消', facts: { formBefore: { name: withDiscard.name, transport: withDiscard.transport.value } } },
          result: {
            observed: withDiscard.discard !== null
              && (withDiscard.discard.label ?? '').includes('放弃未保存的修改')
              && withDiscard.discard.focused === '继续编辑'
              && withDiscard.discard.buttons.some(button => button.label === '放弃修改' && String(button.className).includes('mcp-discard-confirm'))
              && withDiscard.discard.hasCloseButton === false
              && afterKeep.open === true && afterKeep.name.value === 'sanbao-fixture'
              && closed.open === false && reopened.open === true && reopened.name.value === '' && reopened.transport.value === '',
            facts: { dialog: withDiscard.discard, afterKeepEditing: { open: afterKeep.open, name: afterKeep.name.value }, afterDiscard: { open: closed.open }, reopened: { name: reopened.name.value, transport: reopened.transport.value } },
          },
          refusal: { observed: refusal.notice !== null, attempted: '添加 MCP', text: refusal.notice, code: null, ticket: 'T10', via: refusal.via, note: '在同一份含 sanbao-fixture 的 SSE 草稿上先点添加 MCP 取得拒答，再点取消打开放弃确认；确认框内没有提交 CTA。' },
          restart: RESTART_PLACEHOLDER,
        })
      }
    }
  }
}

// --- row: QDR.O08.mcp.json.default ---
{
  const before = await readForm()
  await click('.mcp-form button[role=tab][aria-label="JSON"]')
  await frame()
  const reading = await readForm()
  report.screenshots.push(await screenshotTo(`sage-o08-mcp-json-${metrics.iw}x${metrics.ih}@${metrics.dpr}x.png`))
  const refusal = await clickAndReadNotice('预览导入')
  await click('.mcp-form button[role=tab][aria-label="表单"]')
  await frame()
  const back = await readForm()
  row('QDR.O08.mcp.json.default', {
    title: '添加自定义 MCP：JSON 默认示例',
    definitionScope: {
      triggerDescribesEntry: true,
      needsSubpage: false,
      reason: 'trigger 是空表单点击 JSON 标签；JSON 编辑面是同一表单的标签页，不需要子页。',
    },
    input: { observed: reading.json.present === true && reading.activeTab === 'JSON', via: 'Input.dispatchMouseEvent on JSON tab', facts: { tabBefore: before.activeTab, tabAfter: reading.activeTab } },
    result: {
      observed: reading.json.value?.includes('"mcpServers"') === true && reading.json.value?.includes('"example"') === true
        && reading.json.value?.includes('"type": "streamable-http"') === true && reading.json.value?.includes('"url": "https://example.com/mcp"') === true
        && reading.previewImportPresent === true && reading.buttons.some(button => button.label === '添加 MCP') === false
        && back.activeTab === '表单' && back.name.value === '' && back.transport.value === '',
      facts: { json: reading.json.value, previewImportPresent: reading.previewImportPresent, addMcpPresentInJson: reading.buttons.some(button => button.label === '添加 MCP'), backToForm: { tab: back.activeTab, name: back.name.value, transport: back.transport.value }, confirmDialogAfterTabSwitch: back.discard },
    },
    refusal: { observed: refusal.notice !== null, attempted: '预览导入', text: refusal.notice, code: null, via: refusal.via },
    restart: RESTART_PLACEHOLDER,
  })
  await closeForm()
}

// ---- 4. VA readings (panel + open form) ----
{
  // The panel-level readings are taken on the connector tab before opening the form.
  const panel = await evaluate(`(() => {
    const section = document.querySelector('section[aria-label="扩展管理"]')
    const scroller = document.querySelector('.sage-desktop-scroller, .desktop-main, main') ?? document.documentElement
    const rect = section.getBoundingClientRect()
    return {
      sectionRect: { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) },
      innerWidth,
      htmlScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      scrollerScrollWidth: scroller?.scrollWidth ?? null,
    }
  })()`)
  await openForm()
  const formLayout = await evaluate(`(() => {
    const form = document.querySelector('.mcp-form')
    const rect = form.getBoundingClientRect()
    const toolbarButton = document.querySelector('.extensions-install-tools button[aria-label="添加 MCP"]')
    const toolbarRect = toolbarButton?.getBoundingClientRect() ?? null
    const controls = [...form.querySelectorAll('button, select, input, textarea')].map(node => {
      const box = node.getBoundingClientRect()
      return {
        label: node.getAttribute('aria-label') ?? (node.textContent ?? '').trim().slice(0, 30) ?? null,
        tag: node.tagName.toLowerCase(),
        rect: { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height), right: Math.round(box.right) },
        inside: box.x >= rect.x - 1 && box.right <= rect.right + 1,
        overflowViewportRight: box.right > innerWidth + 1,
      }
    })
    return {
      formRect: { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) },
      toolbarWithFormOpen: toolbarButton === null ? null : {
        rect: { x: Math.round(toolbarRect.x), y: Math.round(toolbarRect.y), width: Math.round(toolbarRect.width), height: Math.round(toolbarRect.height) },
        text: toolbarButton.textContent,
        disabled: toolbarButton.disabled === true,
        lineCount: Math.round(toolbarRect.height / Number.parseFloat(getComputedStyle(toolbarButton).lineHeight || '18')),
      },
      footerButtons: [...form.querySelectorAll('.mcp-form-footer button')].map(node => {
        const box = node.getBoundingClientRect()
        const style = getComputedStyle(node)
        const range = document.createRange()
        range.selectNodeContents(node)
        return {
          label: node.getAttribute('aria-label'),
          className: node.className,
          text: (node.textContent ?? '').trim(),
          rect: { width: Math.round(box.width), height: Math.round(box.height) },
          lineHeight: style.lineHeight,
          textLineCount: [...range.getClientRects()].filter(rect => rect.width > 0 && rect.height > 0).length,
        }
      }),
      controls,
      htmlScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      innerWidth,
    }
  })()`)
  report.va.layout = { panel, form: formLayout, state: 'default 1270×918' }
  report.assertions.push({
    id: 'no-horizontal-overflow-1270',
    ok: panel.htmlScrollWidth <= metrics.iw + 1 && panel.bodyScrollWidth <= metrics.iw + 1
      && formLayout.htmlScrollWidth <= metrics.iw + 1 && formLayout.bodyScrollWidth <= metrics.iw + 1,
    detail: `panel html/body ${panel.htmlScrollWidth}/${panel.bodyScrollWidth}; form html/body ${formLayout.htmlScrollWidth}/${formLayout.bodyScrollWidth}; innerWidth ${metrics.iw}`,
  })
  report.assertions.push({
    id: 'form-controls-inside-form',
    ok: formLayout.controls.every(control => control.inside && control.overflowViewportRight === false),
    detail: formLayout.controls.filter(control => !control.inside || control.overflowViewportRight).map(control => control.label).join(', ') || 'all inside',
  })

  const themeDensity = await evaluate(`(() => {
    const root = document.documentElement
    const form = document.querySelector('.mcp-form')
    const body = form.querySelector('.mcp-form-body')
    const footer = form.querySelector('.mcp-form-footer')
    const input = form.querySelector('input[aria-label="名称"]')
    const styleOf = (node) => {
      if (node === null) return null
      const style = getComputedStyle(node)
      return { color: style.color, backgroundColor: style.backgroundColor, fontFamily: style.fontFamily, fontSize: style.fontSize, lineHeight: style.lineHeight }
    }
    return {
      node: 'documentElement',
      themeRequested: root.getAttribute('data-sage-theme-requested'),
      themeEffective: root.getAttribute('data-sage-theme-effective'),
      density: root.getAttribute('data-sage-density'),
      bodyBackground: getComputedStyle(document.body).backgroundColor,
      form: styleOf(form),
      formBody: styleOf(body),
      footer: styleOf(footer),
      input: styleOf(input),
      inputRect: (() => { const r = input.getBoundingClientRect(); return { width: Math.round(r.width), height: Math.round(r.height) } })(),
      formBodyPadding: body === null ? null : { top: getComputedStyle(body).paddingTop, bottom: getComputedStyle(body).paddingBottom },
      rowGap: body === null ? null : getComputedStyle(body).rowGap,
    }
  })()`)
  report.va.theme = {
    requested: themeDensity.themeRequested,
    effective: themeDensity.themeEffective,
    bodyBackground: themeDensity.bodyBackground,
    formColors: { form: themeDensity.form, body: themeDensity.formBody, footer: themeDensity.footer, input: themeDensity.input },
    state: 'default',
    darkTheme: 'not-exercised — 未切换系统主题；本次只覆盖 system→light。对比度读数见 accessibility.contrast',
  }
  report.va.density = {
    density: themeDensity.density,
    inputHeight: themeDensity.inputRect.height,
    bodyPadding: themeDensity.formBodyPadding,
    rowGap: themeDensity.rowGap,
    state: 'default；rowGap 是表单正文的纵向间距读数（10px）。空表单没有行，因此没有单行行距读数。',
  }
  report.assertions.push({
    id: 'theme-density-attributes-present',
    ok: themeDensity.themeRequested !== null && themeDensity.themeEffective !== null && themeDensity.density !== null,
    detail: `requested=${themeDensity.themeRequested} effective=${themeDensity.themeEffective} density=${themeDensity.density}`,
  })

  // Focus: real Tab events from the form's first control, record stops and outline. Starting at
  // the 表单 tab (the first focusable in DOM order) covers the header controls as well; starting
  // at 名称 skipped them and under-counted the form's own order.
  await click('.mcp-form button[role=tab][aria-label="表单"]')
  const stops = []
  for (let step = 0; step < 24; step += 1) {
    await pressKey('Tab', 'Tab', 9)
    await frame()
    const focused = await evaluate(`(() => {
      const node = document.activeElement
      if (node === null || node === document.body) return null
      const form = document.querySelector('.mcp-form')
      const box = node.getBoundingClientRect()
      const style = getComputedStyle(node)
      return {
        label: node.getAttribute?.('aria-label') ?? (node.textContent ?? '').trim().slice(0, 40) ?? null,
        tag: node.tagName?.toLowerCase() ?? null,
        rect: { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) },
        outline: { width: style.outlineWidth, style: style.outlineStyle, color: style.outlineColor, offset: style.outlineOffset },
        boxShadow: style.boxShadow,
        inForm: form !== null && form.contains(node),
      }
    })()`)
    if (focused === null) break
    stops.push(focused)
    if (focused.inForm === false) break
  }
  report.va.focus = { stops, inFormStops: stops.filter(stop => stop.inForm), leftFormAt: stops.findIndex(stop => stop.inForm === false) }
  report.assertions.push({
    id: 'form-focus-stops-present',
    ok: report.va.focus.inFormStops.length >= 5,
    detail: `${stops.length} stops; ${report.va.focus.inFormStops.length} inside the form; labels=${report.va.focus.inFormStops.map(stop => stop.label).join(' → ')}`,
  })

  const keyboard = {}
  // Transport by keyboard is exercised by setTransportStrict in every field-set walk; record the
  // discard confirmation's keyboard entry here (focus starts on 继续编辑 by product design).
  await click('.mcp-form input[aria-label="名称"]')
  await typeInto('.mcp-form input[aria-label="名称"]', 'keyboard-probe')
  const cancelFocus = await evaluate(`(() => {
    const button = document.querySelector('.mcp-form button[aria-label="取消"]')
    button.focus()
    return document.activeElement === button
  })()`)
  await pressKey('Enter', 'Enter', 13)
  await frame()
  const discardOpen = await evaluate(`!!document.querySelector('.mcp-form [role=alertdialog]')`)
  const discardFocus = await evaluate(`document.activeElement?.getAttribute?.('aria-label') ?? null`)
  await pressKey('Tab', 'Tab', 9)
  await frame()
  const keyboardTabTarget = await evaluate(`document.activeElement?.getAttribute?.('aria-label') ?? null`)
  await pressKey('Enter', 'Enter', 13)
  await frame()
  keyboard.discard = {
    cancelFocus,
    discardOpen,
    initialFocus: discardFocus,
    keyboardTabTarget,
    formClosedByKeyboard: (await readForm()).open === false,
  }
  // Escape has no handler on this form; record that fact instead of claiming a close.
  await openForm()
  await click('.mcp-form input[aria-label="名称"]')
  await typeInto('.mcp-form input[aria-label="名称"]', 'escape-probe')
  await pressKey('Escape', 'Escape', 27)
  await frame()
  keyboard.escape = { formStillOpen: (await readForm()).open === true, note: '本表单没有 Escape 关闭处理器；这是读数，不是缺陷断言。' }
  await closeForm()
  keyboard.transportSelection = rows
    .filter(entry => ['QDR.O08.mcp.form.stdio', 'QDR.O08.mcp.form.http', 'QDR.O08.mcp.form.sse'].includes(entry.id))
    .map(entry => ({ row: entry.id, via: entry.input.via, attempts: entry.input.facts?.chosen?.attempts ?? entry.input.facts?.attempts ?? null }))
  report.assertions.push({
    id: 'keyboard-discard-path',
    ok: keyboard.discard.discardOpen === true && keyboard.discard.initialFocus === '继续编辑'
      && keyboard.discard.keyboardTabTarget === '放弃修改' && keyboard.discard.formClosedByKeyboard === true,
    detail: JSON.stringify(keyboard.discard),
  })
  report.va.keyboard = keyboard

  // Accessibility inventory + negative control: every control inside the form must expose a name.
  await openForm()
  // Trigger the notice so its live-region role is a real reading, not a null from an absent node.
  await clickAndReadNotice('添加 MCP')
  const accessibility = await evaluate(`(() => {
    const form = document.querySelector('.mcp-form')
    const controls = [...form.querySelectorAll('button, select, input, textarea')].map(node => ({
      tag: node.tagName.toLowerCase(),
      ariaLabel: node.getAttribute('aria-label'),
      role: node.getAttribute('role'),
      text: (node.textContent ?? '').trim().slice(0, 30),
      accessibleName: node.getAttribute('aria-label') ?? (node.textContent ?? '').trim() ?? '',
    }))
    const channels = (value) => (value.match(/[\\d.]+/g) ?? []).map(Number).slice(0, 3)
    const luminance = (rgb) => {
      const [r, g, b] = rgb.map(channel => { const v = channel / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const contrast = (foreground, background) => {
      const first = luminance(channels(foreground))
      const second = luminance(channels(background))
      return Math.round(((Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)) * 10) / 10
    }
    const formStyle = getComputedStyle(form)
    const hint = form.querySelector('.mcp-hint')
    const notice = form.querySelector('.mcp-notice')
    return {
      region: { role: form.getAttribute('role'), label: form.getAttribute('aria-label') },
      tablist: form.querySelector('[role=tablist]')?.getAttribute('aria-label') ?? null,
      tabs: [...form.querySelectorAll('[role=tab]')].map(node => ({ label: node.getAttribute('aria-label'), selected: node.getAttribute('aria-selected') })),
      liveStatusRole: notice?.getAttribute('role') ?? null,
      liveStatusText: notice?.textContent ?? null,
      contrast: {
        bodyTextOnForm: contrast(formStyle.color, formStyle.backgroundColor),
        hintOnForm: hint === null ? null : contrast(getComputedStyle(hint).color, formStyle.backgroundColor),
      },
      controls,
      unnamedControls: controls.filter(control => control.accessibleName === '').map(control => control.tag),
    }
  })()`)
  // Open the discard dialog to read its alertdialog semantics as well.
  await click('.mcp-form input[aria-label="名称"]')
  await typeInto('.mcp-form input[aria-label="名称"]', 'a11y-probe')
  await click('.mcp-form button[aria-label="取消"]')
  await waitFor("!!document.querySelector('.mcp-form [role=alertdialog]')", 'discard for a11y')
  accessibility.discard = await evaluate(`(() => {
    const dialog = document.querySelector('.mcp-form [role=alertdialog]')
    return {
      role: dialog.getAttribute('role'),
      label: dialog.getAttribute('aria-label'),
      focused: document.activeElement?.getAttribute?.('aria-label') ?? null,
      buttons: [...dialog.querySelectorAll('button')].map(node => node.getAttribute('aria-label')),
    }
  })()`)
  await click('.mcp-form [role=alertdialog] button[aria-label="放弃修改"]')
  await frame()
  accessibility.contrastNote = accessibility.contrast.hintOnForm === null
    ? 'hint 对比度未取样：a11y 读取发生在空表单，空表单没有 .mcp-hint。hint 只在 HTTP/SSE 字段集或 STDIO 工作目录提示时出现。'
    : null
  report.va.accessibility = accessibility
  report.assertions.push({
    id: 'form-controls-have-accessible-names',
    ok: accessibility.unnamedControls.length === 0 && accessibility.region.label === '添加自定义 MCP'
      && accessibility.discard.role === 'alertdialog' && accessibility.liveStatusRole === 'status'
      && accessibility.contrast.bodyTextOnForm >= 4.5,
    detail: `unnamed=${accessibility.unnamedControls.join(',') || 'none'}; region=${accessibility.region.label}; discard=${accessibility.discard.role}; live=${accessibility.liveStatusRole}; contrast text=${accessibility.contrast.bodyTextOnForm} hint=${accessibility.contrast.hintOnForm}`,
  })

  // 320px reflow with the form open.
  await openForm()
  await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: metrics.dpr, mobile: false })
  await frame()
  // At 320 the form sits below the fold; scroll it into view so the one 320px screenshot shows
  // the MCP form itself rather than only the sidebar and page header.
  await evaluate(`document.querySelector('.mcp-form')?.scrollIntoView({ block: 'center' })`)
  await frame()
  const reflow = await evaluate(`(() => {
    const form = document.querySelector('.mcp-form')
    const rect = form.getBoundingClientRect()
    const overflowing = [...form.querySelectorAll('button, select, input, textarea')]
      .filter(node => node.getBoundingClientRect().right > 321)
      .map(node => node.getAttribute('aria-label') ?? (node.textContent ?? '').trim().slice(0, 30))
    return {
      innerWidth,
      htmlScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      formRect: { x: Math.round(rect.x), width: Math.round(rect.width), right: Math.round(rect.right) },
      overflowingControls: overflowing,
      footerButtons: [...form.querySelectorAll('.mcp-form-footer button')].map(node => {
        const box = node.getBoundingClientRect()
        const style = getComputedStyle(node)
        const range = document.createRange()
        range.selectNodeContents(node)
        return {
          label: node.getAttribute('aria-label'),
          className: node.className,
          rect: { width: Math.round(box.width), height: Math.round(box.height) },
          lineHeight: style.lineHeight,
          textLineCount: [...range.getClientRects()].filter(textRect => textRect.width > 0 && textRect.height > 0).length,
        }
      }),
    }
  })()`)
  report.screenshots.push(await screenshotTo('sage-o08-mcp-form-320.png'))
  await pageSocket.send('Emulation.clearDeviceMetricsOverride')
  await frame()
  report.va.reflow320 = { ...reflow, state: 'open form' }
  report.assertions.push({
    id: '320-no-horizontal-overflow',
    ok: reflow.htmlScrollWidth <= 321 && reflow.bodyScrollWidth <= 321 && reflow.overflowingControls.length === 0,
    detail: `html ${reflow.htmlScrollWidth}, body ${reflow.bodyScrollWidth}, overflowing=${reflow.overflowingControls.join(',') || 'none'}`,
  })
  await closeForm()
}

// Observed differences the owner must judge. These are readings, not sign-offs: ADR-0379 D3 keeps
// visualAcceptance pending until the owner reviews them row by row.
report.va.visualDifferences = [
  {
    item: 'discard overlay background',
    reading: 'mcp-discard 是 inset:0 的绝对覆盖层，背景 72% surface + blur(18px)（styles.ts:432）；确认框后面的 SSE 名称示例不可读。',
    qoderBaseline: 'Qoder 观察记录「背景保留 SSE 名称示例」。',
    judgment: 'pending-user-review',
  },
  {
    item: 'form open initial focus',
    reading: '空表单打开后 activeTab=表单，但焦点留在触发按钮「添加 MCP」上，名称输入未获焦。',
    qoderBaseline: 'Qoder 观察记录「表单标签选中并获焦」。',
    judgment: 'pending-user-review',
  },
  {
    item: 'settings entry vs product entry',
    reading: '设置 → 扩展管理 是登记桩（hasAddMcp=false，文案写明管理面在侧栏「扩展」）；实际入口是侧栏「扩展」→ 连接器 → 添加 MCP。',
    qoderBaseline: 'Qoder trigger 写的是 设置 → 扩展管理 → 连接器 → 添加。',
    judgment: 'navigation variance — EA 走的是 Sage 真实默认入口，记录差异，不冒充原路径。',
  },
  {
    item: '添加 MCP footer button geometry',
    reading: '表单页脚的「添加 MCP」带 .send-button 类（styles.ts:95，29×29 图标尺寸），文本在按钮内换行为两行；1270 与 320 读数一致。工具栏里的「添加 MCP」是正常宽度。',
    qoderBaseline: 'Qoder 观察记录底部按钮可见；未记录按钮尺寸。',
    judgment: 'pending-user-review — 可能是图标按钮类误用于文字按钮，需 owner 判断是否修。',
  },
]

// ---- 5. restart: unsaved draft must not persist ----
if (!NO_RESTART) {
  // Leave a real dirty draft on screen before the restart.
  await openForm()
  await typeInto('.mcp-form input[aria-label="名称"]', 'p0-2-restart-draft')
  const before = await readForm()
  const storageBefore = await evaluate(`({ local: localStorage.length, session: sessionStorage.length })`)
  report.restart.before = { form: { name: before.name, transport: before.transport.value, open: before.open }, storage: storageBefore }
  report.screenshots.push(await screenshotTo('sage-o08-mcp-before-restart.png'))

  // A real quit through the app's own main process, not a kill of an unattributed pid. The
  // dev-debug parent is identified by walking up from the Electron main PID and is verified by
  // the Sage Dev userData path recorded above.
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
  if (devDebug === null) instrumentError(`could not attribute the Electron pid ${mainFacts.pid} to a dev-debug.mjs parent; refusing to restart a process this script did not start`)
  report.restart.attribution = { electronPid: mainFacts.pid, devDebugPid: devDebug.pid, devDebugCommand: devDebug.command, userData: mainFacts.userData }

  try {
    await mainEvaluate(`(() => { require('electron').app.quit(); return true })()`)
  } catch (error) {
    // A quit that tears the inspector down mid-reply is not a failure; the exit wait decides.
  }
  // The inspector client blocks Electron's shutdown ("Waiting for the debugger to disconnect").
  // Closing both sockets is part of the quit, not cleanup theatre.
  try { mainSocket.socket.close() } catch {}
  try { pageSocket.socket.close() } catch {}
  const exitDeadline = Date.now() + 25000
  let exited = false
  while (Date.now() < exitDeadline) {
    try { process.kill(devDebug.pid, 0) } catch { exited = true; break }
    await sleep(250)
  }
  if (!exited) {
    try { process.kill(devDebug.pid, 'SIGTERM') } catch {}
    const killDeadline = Date.now() + 10000
    while (Date.now() < killDeadline) {
      try { process.kill(devDebug.pid, 0) } catch { exited = true; break }
      await sleep(250)
    }
  }
  if (!exited) instrumentError('dev-debug did not exit; restart cannot be claimed')

  const relaunch = spawn(process.execPath, [join(SHELL_ROOT, 'scripts', 'dev-debug.mjs'), '--no-build', '--no-materialize'], {
    cwd: SHELL_ROOT, detached: true, stdio: 'ignore',
  })
  relaunch.unref()
  report.restart.relaunch = { pid: relaunch.pid, command: `node ${join(SHELL_ROOT, 'scripts', 'dev-debug.mjs')} --no-build --no-materialize`, via: 'spawn detached' }

  // Wait for a fresh dsh-app page, then reconnect every socket.
  const bootDeadline = Date.now() + 90000
  let freshPage = null
  while (Date.now() < bootDeadline) {
    freshPage = await listProductPage(PORT, 3000).catch(() => null)
    if (freshPage !== null) break
    await sleep(500)
  }
  if (freshPage === null) instrumentError(`app did not come back on CDP ${PORT} within 90s`)
  productPage = freshPage
  pageSocket = await connect(productPage.webSocketDebuggerUrl)
  await pageSocket.send('Runtime.enable')
  await pageSocket.send('Page.enable')
  await waitFor("document.querySelector('#sage-desktop-root')?.dataset.sageDesktopMounted === 'true'", 'desktop mounted after restart', 90000)
  mainSocket = await connectMain().catch(error => instrumentError(`main inspector after restart: ${error.message}`))
  const afterWindow = await mainEvaluate(`(() => {
    const electron = require('electron')
    const window = electron.BrowserWindow.getAllWindows()[0]
    return { userData: electron.app.getPath('userData'), pid: process.pid, bounds: window.getBounds(), focused: window.isFocused() }
  })()`)
  // Navigate the fresh process to the same entry.
  await click('button[aria-label="扩展"]')
  await waitFor("!!document.querySelector('section[aria-label=\"扩展管理\"] [role=tablist][aria-label=\"扩展类型\"]')", 'extensions page after restart')
  await click('section[aria-label="扩展管理"] button[role=tab][aria-label="连接器"]')
  await waitFor("!!document.querySelector('button[aria-label=\"添加 MCP\"]')", 'connector tab after restart')
  await openForm()
  const after = await readForm()
  const afterMetrics = await evaluate('({ iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio })')
  const storageAfter = await evaluate(`({ local: localStorage.length, session: sessionStorage.length })`)
  report.restart.after = {
    form: { name: after.name, transport: after.transport.value, open: after.open, preview: after.preview },
    storage: storageAfter,
    window: { ...afterWindow, measured: afterMetrics },
  }
  report.screenshots.push(await screenshotTo(`sage-o08-mcp-form-after-restart-${afterMetrics.iw}x${afterMetrics.ih}@${afterMetrics.dpr}x.png`))
  report.restart.performed = true
  report.restart.persistedDraft = after.name.value !== '' || after.transport.value !== ''
  report.assertions.push({
    id: 'unsaved-draft-not-persisted-after-restart',
    ok: report.restart.persistedDraft === false && after.open === true,
    detail: `before name=${JSON.stringify(before.name.value)} transport=${JSON.stringify(before.transport.value)}; after name=${JSON.stringify(after.name.value)} transport=${JSON.stringify(after.transport.value)}`,
  })
} else {
  report.restart.performed = false
  report.restart.skipped = '--no-restart'
}

// ---- 6. rows summary + report ----
// Every row's source.exit is a same-form transition (tab switch, transport switch, row removal,
// cancel/discard). None of the eleven exits requires a subpage; record that per row rather than
// letting one generic sentence stand in for eleven definitions.
const EXIT_SCOPE = {
  'QDR.O08.mcp.form.empty': 'exit 是切 JSON 或传输菜单，均在当前表单内；最终取消未可靠确认，不作断言。',
  'QDR.O08.mcp.json.default': 'exit 是点表单标签回到空表单且无确认弹窗；本次已实测。',
  'QDR.O08.mcp.transport.open': 'exit 是选择 STDIO 后菜单收起、值变为 STDIO。本行记录菜单开；STDIO 选择结果由 form.stdio 行实测，不在本行重复背书。',
  'QDR.O08.mcp.form.stdio': 'exit 是再次展开菜单或取消；均在当前表单内。',
  'QDR.O08.mcp.form.http': 'exit 是添加 Header 或选择 SSE；均在当前表单内。',
  'QDR.O08.mcp.http.header-row': 'exit 是移除 Header 行；本次已实测行消失。',
  'QDR.O08.mcp.form.sse': 'exit 是输入名称或取消；均在当前表单内。',
  'QDR.O08.mcp.name.preview': 'exit 是取消并出现确认。本行只记录预览；确认由 discard.open 行实测，不在本行重复背书。',
  'QDR.O08.mcp.discard.open': 'exit 是继续编辑或放弃修改；本次两者都已实测。',
  'QDR.O08.mcp.stdio.argument-row': 'exit 是移除参数行；本次已实测行消失。',
  'QDR.O08.mcp.stdio.environment-row': 'exit 是移除环境变量行后取消；本次已实测移除，取消/放弃由 discard 行覆盖。',
}
for (const entry of rows) {
  entry.definitionScope = {
    ...entry.definitionScope,
    exitDescribesEntry: true,
    exitReason: EXIT_SCOPE[entry.id] ?? 'exit 描述的是同一表单内的状态转换，不需要子页。',
  }
  entry.refusal.ticket = entry.refusal.ticket ?? 'T10'
  entry.restart = report.restart.performed === true
    ? { observed: report.restart.persistedDraft === false, before: report.restart.before, after: report.restart.after, persisted: report.restart.persistedDraft }
    : RESTART_PLACEHOLDER
  entry.ea = eaOf(entry)
  entry.closable = Object.values(entry.ea).every(Boolean)
}
report.rows = rows
report.refusalPolicy = {
  ticket: 'T10',
  machineReadableCode: null,
  note: '产品当前只给一句拒答文案，不给机器可读 code（mcp-form.tsx:65-67）。本证据记录原文并显式写 code=null，不发明 code。',
}
report.vaSignoff = 'pending-user-review — ADR-0379 D3: AI 不签 visualAcceptance；本文件只给读数与截图。'
report.va.status = 'pending-user-review'
const passed = report.rows.length === 11 && report.rows.every(entry => entry.closable === true)
report.passed = passed
const failed = report.assertions.filter(assertion => assertion.ok !== true)
report.failedAssertions = failed.map(assertion => ({ id: assertion.id, detail: assertion.detail }))
writeFileSync(join(OUT, 'o08-mcp-acceptance-result.json'), `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 })
console.log(`capture-mcp-visual: ${report.assertions.length - failed.length}/${report.assertions.length} assertions passed`)
console.log(`capture-mcp-visual: rows closable ${report.rows.filter(entry => entry.closable).length}/${report.rows.length}`)
console.log(`capture-mcp-visual: restart performed=${report.restart.performed}`)
console.log(`capture-mcp-visual: wrote ${join(OUT, 'o08-mcp-acceptance-result.json')}`)
for (const entry of report.rows.filter(item => item.closable !== true)) {
  console.error(`  ROW NOT CLOSABLE ${entry.id}: ea=${JSON.stringify(entry.ea)}`)
}
if (failed.length > 0 || passed !== true) {
  for (const assertion of failed) console.error(`  FAIL ${assertion.id}: ${assertion.detail}`)
  process.exit(2)
}
process.exit(0)
