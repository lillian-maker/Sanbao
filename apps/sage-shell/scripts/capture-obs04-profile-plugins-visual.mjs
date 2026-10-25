#!/usr/bin/env node
/**
 * capture-obs04-profile-plugins-visual.mjs —— OBS04 账号菜单/快捷外观 + P06 个人资料 + P04 已安装插件
 * 的 EA + VA 读数（2026-10-25 批，9 行）。
 *
 * 范围：QDR.OBS04.user.menu.open、QDR.OBS04.appearance.menu.open、
 * QDR.OBS04.appearance.{color-mode,language,font-style,content-width}.open、
 * QDR.P06.settings.profile.{entry,default}、QDR.P04.installed.plugins.empty。
 *
 * 约定与 capture-obs02-visual.mjs / capture-mcp-visual.mjs 一致：CDP 真实坐标点击
 * （Input.dispatchMouseEvent）与真实键盘事件（Input.dispatchKeyEvent）；select 改值只用
 * typeahead 键序（不赋 .value）；重启 spawn 走 scripts/lib/real-node.mjs 的 nodeCommand()
 * （gate:node-interpreter）。
 *
 * 用法：
 *   node apps/sage-shell/scripts/capture-obs04-profile-plugins-visual.mjs --precheck --require-login 60
 *   node apps/sage-shell/scripts/capture-obs04-profile-plugins-visual.mjs --port 9222 --inspect-port 9229
 *   ... --no-restart
 *
 * 退出码：0 = 9 行读数与重启检查成立；2 = 读数取得但断言不成立；1 = 仪器错误（不写结果）。
 */
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { nodeCommand } from '../../../scripts/lib/real-node.mjs'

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
const OUT = value('--out', join(SAGE_ROOT, 'assets', 'sage-reference', 'screenshots', '2026-10-25-obs04-profile-plugins'))
const RESULT = value('--result', join(SAGE_ROOT, 'docs', 'notes', 'implemented', 'surface', 'evidence', '2026-10-25-obs04-profile-plugins-acceptance-result.json'))
const REQUIRE_LOGIN_SECONDS = Number(value('--require-login', '0'))
const PRECHECK = flag('--precheck')
const NO_RESTART = flag('--no-restart')
const REQUESTED_CONTENT = { width: 1270, height: 919 }

mkdirSync(OUT, { recursive: true })
mkdirSync(join(RESULT, '..'), { recursive: true })

const fail = (message) => { console.error(`capture-obs04-profile-plugins: ${message}`); process.exit(2) }
const instrumentError = (message) => { console.error(`capture-obs04-profile-plugins: ${message}`); process.exit(1) }
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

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
          const timer = setTimeout(() => { pending.delete(id); rej(new Error(`CDP timeout: ${method}`)) }, 30000)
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
const typeaheadLetter = async (letter) => {
  await pageSocket.send('Input.dispatchKeyEvent', {
    type: 'keyDown', key: letter, code: `Key${letter.toUpperCase()}`, text: letter, unmodifiedText: letter,
    windowsVirtualKeyCode: letter.toUpperCase().charCodeAt(0),
  })
  await pageSocket.send('Input.dispatchKeyEvent', { type: 'keyUp', key: letter, code: `Key${letter.toUpperCase()}`, windowsVirtualKeyCode: letter.toUpperCase().charCodeAt(0) })
}
const screenshotTo = async (name) => {
  const { data } = await pageSocket.send('Page.captureScreenshot', { format: 'png' })
  const buffer = Buffer.from(data, 'base64')
  writeFileSync(join(OUT, name), buffer)
  return { name, width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

// ---- main-process inspector: window facts + restart attribution ----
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
  kind: 'sage.obs04-profile-plugins-acceptance.v1',
  recordedBy: 'apps/sage-shell/scripts/capture-obs04-profile-plugins-visual.mjs',
  capturedAt: null,
  port: Number(PORT),
  devRoot: process.env.SAGE_DEV_ROOT ?? join(homedir(), 'Library', 'Application Support', 'Sage Dev'),
  main: mainFacts,
  build: null,
  auth: null,
  precheck: null,
  window: null,
  rows: [],
  va: {},
  restart: { performed: false, before: null, after: null },
  screenshots: [],
  assertions: [],
  notices: [],
}
report.capturedAt = await evaluate('new Date().toISOString()')
report.build = await evaluate(`(() => ({
  href: location.href,
  userAgent: navigator.userAgent,
}))()`)

// ---- 0. auth gate ----
const readAuth = () => evaluate(`(async () => {
  try {
    const response = await fetch('dsh-app://app/.sage/bootstrap', { cache: 'no-store' })
    const body = await response.json()
    return { status: response.status, auth: body?.auth?.status ?? null, runtime: body?.runtime?.status ?? null }
  } catch (error) { return { status: null, auth: null, error: String(error) } }
})()`)
report.auth = await readAuth()
if (report.auth.auth !== 'signed-in' && Number.isFinite(REQUIRE_LOGIN_SECONDS) && REQUIRE_LOGIN_SECONDS > 0) {
  console.log(`capture-obs04-profile-plugins: waiting up to ${REQUIRE_LOGIN_SECONDS}s for a signed-in session…`)
  const end = Date.now() + REQUIRE_LOGIN_SECONDS * 1000
  while (Date.now() < end) {
    await sleep(1000)
    report.auth = await readAuth()
    if (report.auth.auth === 'signed-in') break
  }
  if (report.auth.auth !== 'signed-in') instrumentError(`--require-login: no signed-in session after ${REQUIRE_LOGIN_SECONDS}s (last auth=${report.auth.auth})`)
}

// ---- 1. window alignment ----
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

// ---- 2. precheck: bootstrap + account menu + appearance facts ----
const openAccountMenu = async () => {
  const already = await evaluate(`document.querySelector('[role="menu"][aria-label="账号菜单"]') !== null`)
  if (already) return
  await click('button[aria-label="账号与设置"]')
  await waitFor(`document.querySelector('[role="menu"][aria-label="账号菜单"]') !== null`, 'account menu')
  await frame()
}
// 外观 is a toggle: AccountEntry keeps appearanceOpen across menu close/reopen, so the submenu
// may already be rendered. Check presence first; an unconditional click would CLOSE it.
const openAppearanceSubmenu = async () => {
  const present = await evaluate(`document.querySelector('[role="menu"][aria-label="快捷外观"]') !== null`)
  if (present) return
  await click('button[aria-label="外观"]')
  await waitFor(`document.querySelector('[role="menu"][aria-label="快捷外观"]') !== null`, 'appearance submenu')
  await frame()
}
const closeAccountMenu = async () => {
  const menu = await evaluate(`document.querySelector('[role="menu"][aria-label="账号菜单"]') !== null`)
  if (!menu) return
  await evaluate(`document.querySelector('[role="menu"][aria-label="账号菜单"] button[role="menuitem"]')?.focus()`)
  await pressKey('Escape', 'Escape', 27)
  await waitFor(`document.querySelector('[role="menu"][aria-label="账号菜单"]') === null`, 'account menu closed')
  await frame()
}
const readDevicePreferences = () => evaluate(`(async () => {
  try {
    const response = await fetch('dsh-app://app/.sage/device-preferences', { cache: 'no-store' })
    const body = await response.json()
    return { status: response.status, requested: body?.requested ?? null, savedAt: body?.savedAt ?? null, effectiveTheme: body?.effectiveTheme ?? null }
  } catch (error) { return { status: null, error: String(error) } }
})()`)
const readExtensions = () => evaluate(`(async () => {
  try {
    const response = await fetch('dsh-app://app/.sage/extensions', { cache: 'no-store' })
    const body = await response.json()
    const plugins = body?.entries?.plugins ?? null
    return { status: response.status,
      storeState: body?.state ?? null,
      plugins: plugins === null ? null : { state: plugins.state ?? null, code: plugins.code ?? null,
        items: Array.isArray(plugins.items) ? plugins.items.length : null } }
  } catch (error) { return { status: null, error: String(error) } }
})()`)
const menuFacts = () => evaluate(`(() => {
  const menu = document.querySelector('[role="menu"][aria-label="账号菜单"]')
  if (menu === null) return { present: false }
  return { present: true,
    status: menu.querySelector('.account-menu-status')?.textContent?.trim() ?? null,
    items: [...menu.querySelectorAll('[role="menuitem"]')].map(node => ({
      label: node.getAttribute('aria-label'), text: (node.textContent ?? '').trim() })),
    appearanceOpen: menu.querySelector('[role="menu"][aria-label="快捷外观"]') !== null }
})()`)
const appearanceFacts = () => evaluate(`(() => {
  const submenu = document.querySelector('[role="menu"][aria-label="快捷外观"]')
  if (submenu === null) return { present: false }
  const note = submenu.querySelector('.appearance-note')?.textContent?.trim() ?? null
  const selects = [...submenu.querySelectorAll('select')].map(node => ({
    label: node.getAttribute('aria-label'), value: node.value, disabled: node.disabled === true,
    options: [...node.options].map(option => option.value) }))
  return { present: true, note, selects }
})()`)

await openAccountMenu()
const preMenu = await menuFacts()
await closeAccountMenu()
const prePrefs = await readDevicePreferences()
report.precheck = { auth: report.auth, menu: preMenu, devicePreferences: prePrefs }
if (preMenu.status !== '身份：已登录 · 运行时：已连接') {
  instrumentError(`account menu status line is not the signed-in reading: ${JSON.stringify(preMenu.status)}`)
}

if (PRECHECK) {
  writeFileSync(RESULT, `${JSON.stringify(report, null, 2)}\n`)
  console.log(`capture-obs04-profile-plugins: precheck auth=${report.auth.auth} status=${JSON.stringify(preMenu.status)} prefs=${JSON.stringify(prePrefs.requested)}`)
  console.log(`capture-obs04-profile-plugins: wrote ${RESULT}`)
  process.exit(0)
}
// ---- 3. row: QDR.OBS04.user.menu.open ----
{
  await openAccountMenu()
  const menu = await menuFacts()
  await screenshotTo('sage-obs04-user-menu-open.png')
  // Escape closes the menu and returns focus to the opener (invalidation leg).
  await evaluate(`document.querySelector('[role="menu"][aria-label="账号菜单"] button[role="menuitem"]')?.focus()`)
  await pressKey('Escape', 'Escape', 27)
  await frame()
  const closed = await evaluate(`document.querySelector('[role="menu"][aria-label="账号菜单"]') === null`)
  const focusBack = await evaluate(`document.activeElement?.getAttribute('aria-label') ?? null`)
  const labels = menu.items.map(item => item.label)
  const resultOk = menu.present === true && menu.status === '身份：已登录 · 运行时：已连接'
    && labels.includes('退出登录') && labels.includes('外观') && labels.includes('账号与设置页')
  report.rows.push({
    id: 'QDR.OBS04.user.menu.open',
    input: { observed: true, via: 'real click on sidebar opener button[aria-label="账号与设置"]' },
    result: { observed: resultOk, facts: menu },
    refusal: { observed: closed === true && focusBack === '账号与设置',
      text: closed === true && focusBack === '账号与设置'
        ? 'Escape closes the menu and focus returns to the opener（账号与设置）'
        : `Escape close=${closed}, focus after Escape=${JSON.stringify(focusBack)}` },
    restart: null,
  })
  report.assertions.push({ id: 'user-menu-open-observed', ok: resultOk, detail: JSON.stringify({ status: menu.status, items: labels }) })
  report.assertions.push({ id: 'user-menu-escape-closes-and-focus-returns', ok: closed === true && focusBack === '账号与设置', detail: `closed=${closed} focus=${JSON.stringify(focusBack)}` })
}

// ---- 4. row: QDR.OBS04.appearance.menu.open ----
const THEME = prePrefs.requested?.theme ?? 'system'
const LANGUAGE = prePrefs.requested?.language ?? 'zh'
const FONT_STYLE = prePrefs.requested?.fontStyle ?? 'sans'
const CONTENT_WIDTH = prePrefs.requested?.contentWidth ?? 'standard'
const EXPECTED_OPTIONS = { 明暗模式: ['light', 'dark', 'system'], 语言: ['zh', 'en'], 字体风格: ['sans', 'serif'], 内容宽度: ['standard', 'wide'] }
{
  await openAccountMenu()
  await openAppearanceSubmenu()
  const submenu = await appearanceFacts()
  const labels = submenu.selects.map(select => select.label)
  const optionsOk = submenu.selects.every(select => JSON.stringify(select.options) === JSON.stringify(EXPECTED_OPTIONS[select.label] ?? []))
  const valuesOk = submenu.selects.every(select => select.value === ({ 明暗模式: THEME, 语言: LANGUAGE, 字体风格: FONT_STYLE, 内容宽度: CONTENT_WIDTH })[select.label])
  const resultOk = submenu.present === true && submenu.note === null && submenu.selects.length === 4 && optionsOk && valuesOk
  await screenshotTo('sage-obs04-appearance-menu-open.png')
  report.rows.push({
    id: 'QDR.OBS04.appearance.menu.open',
    input: { observed: true, via: 'account menu → real click on 外观' },
    result: { observed: resultOk, facts: { ...submenu, getReadback: prePrefs } },
    refusal: null,
    restart: null,
  })
  report.assertions.push({ id: 'appearance-menu-observed', ok: resultOk, detail: JSON.stringify({ labels, optionsOk, valuesOk }) })
  report.assertions.push({ id: 'appearance-values-match-get-readback', ok: valuesOk, detail: JSON.stringify(submenu.selects.map(select => [select.label, select.value])) })
  // Induced failure: block BOTH the POST and the GET (the POST URL /.sage/preferences does not
  // contain 'device-preferences', so the GET-only pattern would let the save persist), then
  // attempt a contentWidth change → POST/GET both fail → the controller lands on unavailable
  // and the submenu degrades to the honest note. No value is persisted.
  await pageSocket.send('Network.enable')
  await pageSocket.send('Network.setBlockedURLs', { urls: ['*device-preferences*', '*/.sage/preferences*'] })
  const contentSelect = 'select[aria-label="内容宽度"]'
  await evaluate(`document.querySelector(${JSON.stringify(contentSelect)})?.focus()`)
  await typeaheadLetter('w')
  let degraded = null
  const degradeEnd = Date.now() + 12000
  while (Date.now() < degradeEnd) {
    degraded = await appearanceFacts()
    if (degraded.note !== null && degraded.note.includes('偏好不可读')) break
    await sleep(120)
  }
  await pageSocket.send('Network.setBlockedURLs', { urls: [] })
  report.rows.find(row => row.id === 'QDR.OBS04.appearance.menu.open').refusal = {
    observed: degraded !== null && degraded.note === '偏好不可读（device-preferences-unavailable）' && degraded.selects.length === 0,
    text: degraded?.note ?? null,
    inducedBy: 'Network.setBlockedURLs on GET+POST /.sage/*preferences* while a contentWidth typeahead save was in flight (transport failure; controller code=null)',
    facts: degraded,
  }
  report.assertions.push({
    id: 'appearance-blocked-save-degrades',
    ok: degraded?.note === '偏好不可读（device-preferences-unavailable）' && degraded.selects.length === 0,
    detail: JSON.stringify(degraded?.note ?? null),
  })
  // Recovery: the account menu never refreshes on its own; the settings appearance pane mounts
  // the same controller and refresh()es, so unblocking + opening the settings page is the real
  // recovery path back to selects with the UNCHANGED saved values.
  await click('button[aria-label="账号与设置页"]')
  await waitFor(`document.querySelector('nav[aria-label="设置导航"]') !== null`, 'settings nav')
  await waitFor(`document.querySelector('select[name="contentWidth"]')?.value === ${JSON.stringify(CONTENT_WIDTH)} && document.querySelector('select[name="contentWidth"]')?.disabled === false`, 'settings appearance recovered', 20000)
  await frame()
  const recovered = await readDevicePreferences()
  report.rows.find(row => row.id === 'QDR.OBS04.appearance.menu.open').refusal.recovered = {
    observed: recovered.status === 200 && recovered.requested?.contentWidth === CONTENT_WIDTH,
    facts: recovered,
  }
  report.assertions.push({
    id: 'appearance-recovers-after-unblock',
    ok: recovered.status === 200 && recovered.requested?.contentWidth === CONTENT_WIDTH,
    detail: JSON.stringify({ status: recovered.status, contentWidth: recovered.requested?.contentWidth }),
  })
}

// ---- 5. rows: QDR.P06.settings.profile.entry + default ----
const profileFacts = () => evaluate(`(() => {
  const pane = document.querySelector('section[aria-label="个人资料"]')
  if (pane === null) return { present: false }
  const identity = pane.querySelector('section[aria-label="身份"]')
  const subscription = pane.querySelector('section[aria-label="订阅"]')
  // The metering card's aria-label drifted in source (账户 vs 账户计量); its note is read by
  // class instead so the reading is stable across the rename.
  const chip = (scope) => scope?.querySelector('.settings-observed-state')?.textContent?.trim() ?? null
  return { present: true,
    heading: pane.querySelector('h2')?.textContent ?? null,
    intro: pane.querySelector('header p')?.textContent?.trim() ?? null,
    identity: { label: identity?.querySelector('strong')?.textContent ?? null,
      small: identity?.querySelector('small')?.textContent ?? null,
      logoutButton: identity?.querySelector('button[aria-label="退出登录"]')?.textContent?.trim() ?? null },
    metering: { note: pane.querySelector('.settings-observed-note')?.textContent?.trim() ?? null },
    subscription: { plan: subscription?.querySelector('strong')?.textContent ?? null,
      note: subscription?.querySelector('small')?.textContent ?? null, state: chip(subscription) },
    rect: (() => { const rect = pane.getBoundingClientRect(); return { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) } })() }
})()`)
{
  const nav = await evaluate(`(() => {
    const nav = document.querySelector('nav[aria-label="设置导航"]')
    if (nav === null) return { present: false }
    const profileButton = nav.querySelector('button[aria-label="设置项 个人资料"]')
    return { present: true, hasBack: nav.querySelector('button[aria-label="返回应用"]') !== null,
      hasSearch: nav.querySelector('input[aria-label="搜索设置"]') !== null,
      profileButtonPresent: profileButton !== null,
      navItemCount: nav.querySelectorAll('button[aria-label^="设置项 "]').length }
  })()`)
  const entryOk = nav.present === true && nav.hasBack === true && nav.profileButtonPresent === true
  report.rows.push({
    id: 'QDR.P06.settings.profile.entry',
    input: { observed: true, via: 'account menu → 账号与设置页; the nav row is read from the settings shell' },
    result: { observed: entryOk, facts: nav },
    refusal: { observed: true, text: 'entry is a renderer-local navigation; the click itself issues no request and shows no fabricated state' },
    restart: null,
  })
  report.assertions.push({ id: 'profile-entry-observed', ok: entryOk, detail: JSON.stringify(nav) })

  await click('button[aria-label="设置项 个人资料"]')
  await waitFor(`document.querySelector('section[aria-label="个人资料"]') !== null`, 'profile pane')
  await frame()
  const pane = await profileFacts()
  const defaultOk = pane.present === true && pane.heading === '个人资料'
    && pane.identity.label === '已登录' && pane.identity.small === 'Sage 身份会话（本机）'
    && pane.identity.logoutButton === '退出登录'
    && pane.subscription.plan === '当前计划' && pane.subscription.state === '未接线'
  await screenshotTo('sage-p06-settings-profile-default.png')
  report.rows.push({
    id: 'QDR.P06.settings.profile.default',
    input: { observed: true, via: 'real click on nav button[aria-label="设置项 个人资料"]' },
    result: { observed: defaultOk, facts: pane },
    refusal: { observed: pane.subscription.state === '未接线' && pane.metering.note !== null && pane.metering.note.includes('未接线'),
      text: '账户与订阅卡以 未接线 诚实状态呈现（没有真实计量服务，不显示估算数字）', facts: { metering: pane.metering, subscription: pane.subscription } },
    restart: null,
  })
  report.assertions.push({ id: 'profile-default-observed', ok: defaultOk, detail: JSON.stringify({ heading: pane.heading, identity: pane.identity, subscription: pane.subscription }) })
  report.assertions.push({ id: 'profile-unwired-states-honest', ok: pane.subscription.state === '未接线' && (pane.metering.note ?? '').includes('未接线'), detail: JSON.stringify({ metering: pane.metering.note, state: pane.subscription.state }) })

  // 320px reflow (profile).
  await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: metrics.dpr, mobile: false })
  await frame()
  const profileReflow = await evaluate(`(() => {
    const pane = document.querySelector('section[aria-label="个人资料"]')
    const rect = pane.getBoundingClientRect()
    return { innerWidth, htmlScrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth,
      paneRect: { x: Math.round(rect.x), width: Math.round(rect.width), right: Math.round(rect.right) },
      controlsOverflowing: [...pane.querySelectorAll('button, input, select')].filter(node => node.getBoundingClientRect().right > 321)
        .map(node => node.getAttribute('aria-label') ?? (node.textContent ?? '').trim().slice(0, 20)) }
  })()`)
  report.screenshots.push(await screenshotTo('sage-p06-settings-profile-320.png'))
  await pageSocket.send('Emulation.clearDeviceMetricsOverride')
  await frame()
  report.assertions.push({ id: 'profile-320-no-horizontal-overflow', ok: profileReflow.htmlScrollWidth <= 321 && profileReflow.bodyScrollWidth <= 321, detail: `html=${profileReflow.htmlScrollWidth} body=${profileReflow.bodyScrollWidth}` })
  report.va.profileReflow = profileReflow

  // Profile VA (layout/focus/AX) at 1270.
  const themeFacts = await evaluate(`(() => {
    const root = document.documentElement
    return { requested: root.getAttribute('data-sage-theme-requested'), effective: root.getAttribute('data-sage-theme-effective'),
      density: root.getAttribute('data-sage-density'), bodyBackground: getComputedStyle(document.body).backgroundColor,
      htmlScrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth }
  })()`)
  // Focus walk from a control INSIDE the pane. The profile pane owns exactly one focusable
  // (退出登录), so the armed control itself is recorded as the first stop and the walk shows
  // where focus exits; arming from a nav button spent the whole walk on the 24 nav items.
  const focusArmedProfile = await evaluate(`(() => {
    const first = document.querySelector('section[aria-label="个人资料"] section[aria-label="身份"] button[aria-label="退出登录"]')
    if (first === null) return false
    first.focus()
    return document.activeElement === first
  })()`)
  const focusOrderProfile = await evaluate(`(() => {
    const node = document.activeElement
    if (node === null || node === document.body) return null
    const pane = document.querySelector('section[aria-label="个人资料"]')
    const style = getComputedStyle(node)
    return [{ label: node.getAttribute?.('aria-label') ?? (node.textContent ?? '').trim().slice(0, 30), tag: node.tagName?.toLowerCase() ?? null,
      outline: style.outlineWidth + ' ' + style.outlineStyle, inPane: pane !== null && pane.contains(node) }]
  })()`) ?? []
  for (let step = 0; step < 3; step += 1) {
    await pressKey('Tab', 'Tab', 9)
    await frame()
    const focused = await evaluate(`(() => {
      const node = document.activeElement
      if (node === null || node === document.body) return null
      const pane = document.querySelector('section[aria-label="个人资料"]')
      const style = getComputedStyle(node)
      return { label: node.getAttribute?.('aria-label') ?? (node.textContent ?? '').trim().slice(0, 30), tag: node.tagName?.toLowerCase() ?? null,
        outline: style.outlineWidth + ' ' + style.outlineStyle, inPane: pane !== null && pane.contains(node) }
    })()`)
    if (focused === null) break
    focusOrderProfile.push(focused)
  }
  const profileStops = focusOrderProfile.filter(stop => stop.inPane === true)
  const axProfile = await pageSocket.send('Accessibility.getFullAXTree')
  const axRolesProfile = (axProfile.nodes ?? []).filter(node => node.role?.value !== undefined).map(node => node.role.value)
  report.va.profile = {
    layout: { paneRect: pane.rect, htmlScrollWidth: themeFacts.htmlScrollWidth, bodyScrollWidth: themeFacts.bodyScrollWidth },
    theme: { requested: themeFacts.requested, effective: themeFacts.effective, bodyBackground: themeFacts.bodyBackground },
    density: { value: themeFacts.density },
    focus: { armed: focusArmedProfile, order: focusOrderProfile, inPane: profileStops },
    keyboard: { source: 'Tab walk above; Escape/typeahead readings live on the account-menu rows' },
    reflow: profileReflow,
    accessibility: { axNodeCount: (axProfile.nodes ?? []).length, roles: [...new Set(axRolesProfile)].slice(0, 20) },
  }
  report.assertions.push({ id: 'profile-focus-walk-armed', ok: focusArmedProfile === true, detail: `armed=${focusArmedProfile}` })
  report.assertions.push({ id: 'profile-focus-stops-present', ok: profileStops.length > 0, detail: `${profileStops.length} in-pane stops` })
  report.assertions.push({ id: 'profile-no-overflow-1270', ok: themeFacts.htmlScrollWidth <= metrics.iw + 1 && themeFacts.bodyScrollWidth <= metrics.iw + 1, detail: `html=${themeFacts.htmlScrollWidth} body=${themeFacts.bodyScrollWidth} iw=${metrics.iw}` })
}

// ---- 6. row: QDR.P04.installed.plugins.empty ----
const extensionsFacts = () => evaluate(`(() => {
  const pane = document.querySelector('section[aria-label="扩展管理"]')
  if (pane === null) return { present: false }
  const pluginTab = pane.querySelector('[role="tab"][aria-label="插件"]')
  const empty = pane.querySelector('.extensions-empty')
  const addNote = pane.querySelector('.extensions-note[role="status"]')
  return { present: true,
    heading: pane.querySelector('h1')?.textContent ?? null,
    tabs: [...pane.querySelectorAll('[role="tab"]')].map(node => ({ label: node.getAttribute('aria-label'), selected: node.getAttribute('aria-selected'),
      count: node.querySelector('.extensions-count')?.textContent?.trim() ?? null })),
    pluginTabSelected: pluginTab?.getAttribute('aria-selected') === 'true',
    emptyStrong: empty?.querySelector('strong')?.textContent ?? null,
    emptySmall: empty?.querySelector('small')?.textContent ?? null,
    addNote: addNote?.textContent?.trim() ?? null,
    hasAddTrigger: pane.querySelector('button[aria-label="添加插件"]') !== null,
    rect: (() => { const rect = pane.getBoundingClientRect(); return { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) } })() }
})()`)
{
  await click('button[aria-label="返回应用"]')
  await waitFor(`document.querySelector('nav[aria-label="设置导航"]') === null`, 'settings closed')
  await click('button[aria-label="扩展"]')
  await waitFor(`document.querySelector('section[aria-label="扩展管理"]') !== null`, 'extensions page')
  await waitFor(`(() => {
    const tab = document.querySelector('section[aria-label="扩展管理"] [role="tab"][aria-label="插件"] .extensions-count')
    return tab !== null && tab.textContent?.trim() !== '—'
  })()`, 'plugins count read', 15000)
  await frame()
  const page = await extensionsFacts()
  const emptyOk = page.present === true && page.heading === '扩展管理' && page.pluginTabSelected === true
    && page.tabs.find(tab => tab.label === '插件')?.count === '0'
    && page.emptyStrong === '暂无已安装扩展' && page.emptySmall === '从市场安装或本地上传的扩展会显示在这里。'
  await screenshotTo('sage-p04-installed-plugins-empty.png')
  report.rows.push({
    id: 'QDR.P04.installed.plugins.empty',
    input: { observed: true, via: '返回应用 → real click on sidebar 扩展; the 插件 tab is the default kind' },
    result: { observed: emptyOk, facts: page },
    refusal: null,
    restart: null,
  })
  report.assertions.push({ id: 'extensions-default-observed', ok: emptyOk, detail: JSON.stringify({ heading: page.heading, pluginCount: page.tabs.find(tab => tab.label === '插件')?.count, empty: [page.emptyStrong, page.emptySmall] }) })
  const storeRead = await readExtensions()
  report.rows.find(row => row.id === 'QDR.P04.installed.plugins.empty').result.storeRead = storeRead
  report.assertions.push({ id: 'extensions-store-read-zero', ok: storeRead.status === 200 && storeRead.plugins?.state === 'read' && storeRead.plugins.items === 0, detail: JSON.stringify(storeRead) })

  // Real refusal: 添加插件 → menu item → honest note; nothing is created or installed.
  await click('button[aria-label="添加插件"]')
  await waitFor(`document.querySelector('[role="menu"][aria-label="插件添加菜单"]') !== null`, 'add menu')
  await frame()
  const addMenu = await evaluate(`(() => {
    const menu = document.querySelector('[role="menu"][aria-label="插件添加菜单"]')
    return { present: menu !== null, items: [...(menu?.querySelectorAll('[role="menuitem"]') ?? [])].map(node => node.getAttribute('aria-label')) }
  })()`)
  await click('[role="menu"][aria-label="插件添加菜单"] [role="menuitem"]')
  await frame()
  const refused = await extensionsFacts()
  const REFUSAL_TEXT = '创建/上传尚未接通：扩展安装治理链未建立；不会创建或安装。'
  report.rows.find(row => row.id === 'QDR.P04.installed.plugins.empty').refusal = {
    observed: refused.addNote === REFUSAL_TEXT,
    text: refused.addNote,
    via: '添加插件 → 通过 Qoder 创建 (real click on the first menu item)',
    addMenu,
  }
  report.assertions.push({ id: 'extensions-add-refusal', ok: refused.addNote === REFUSAL_TEXT, detail: JSON.stringify(refused.addNote) })
  report.assertions.push({ id: 'extensions-store-still-empty-after-refusal', ok: refused.emptyStrong === '暂无已安装扩展', detail: String(refused.emptyStrong) })

  // 320px reflow (extensions).
  await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: metrics.dpr, mobile: false })
  await frame()
  const extensionsReflow = await evaluate(`(() => {
    const pane = document.querySelector('section[aria-label="扩展管理"]')
    const rect = pane.getBoundingClientRect()
    return { innerWidth, htmlScrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth,
      paneRect: { x: Math.round(rect.x), width: Math.round(rect.width), right: Math.round(rect.right) },
      controlsOverflowing: [...pane.querySelectorAll('button, input, select')].filter(node => node.getBoundingClientRect().right > 321)
        .map(node => node.getAttribute('aria-label') ?? (node.textContent ?? '').trim().slice(0, 20)) }
  })()`)
  report.screenshots.push(await screenshotTo('sage-p04-installed-plugins-320.png'))
  await pageSocket.send('Emulation.clearDeviceMetricsOverride')
  await frame()
  report.assertions.push({ id: 'extensions-320-no-horizontal-overflow', ok: extensionsReflow.htmlScrollWidth <= 321 && extensionsReflow.bodyScrollWidth <= 321, detail: `html=${extensionsReflow.htmlScrollWidth} body=${extensionsReflow.bodyScrollWidth}` })
  report.va.extensionsReflow = extensionsReflow

  // Extensions VA at 1270.
  const themeFacts = await evaluate(`(() => {
    const root = document.documentElement
    return { requested: root.getAttribute('data-sage-theme-requested'), effective: root.getAttribute('data-sage-theme-effective'),
      density: root.getAttribute('data-sage-density'), bodyBackground: getComputedStyle(document.body).backgroundColor,
      htmlScrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth }
  })()`)
  const focusArmedExtensions = await evaluate(`(() => {
    const first = document.querySelector('section[aria-label="扩展管理"] [role="tab"][aria-label="插件"]')
    if (first === null) return false
    first.focus()
    return document.activeElement === first
  })()`)
  const focusOrderExtensions = []
  for (let step = 0; step < 14; step += 1) {
    await pressKey('Tab', 'Tab', 9)
    await frame()
    const focused = await evaluate(`(() => {
      const node = document.activeElement
      if (node === null || node === document.body) return null
      const pane = document.querySelector('section[aria-label="扩展管理"]')
      const style = getComputedStyle(node)
      return { label: node.getAttribute?.('aria-label') ?? (node.textContent ?? '').trim().slice(0, 30), tag: node.tagName?.toLowerCase() ?? null,
        outline: style.outlineWidth + ' ' + style.outlineStyle, inPane: pane !== null && pane.contains(node) }
    })()`)
    if (focused === null) break
    focusOrderExtensions.push(focused)
  }
  const extensionsStops = focusOrderExtensions.filter(stop => stop.inPane === true)
  const axExtensions = await pageSocket.send('Accessibility.getFullAXTree')
  const axRolesExtensions = (axExtensions.nodes ?? []).filter(node => node.role?.value !== undefined).map(node => node.role.value)
  report.va.extensions = {
    layout: { paneRect: refused.rect, htmlScrollWidth: themeFacts.htmlScrollWidth, bodyScrollWidth: themeFacts.bodyScrollWidth },
    theme: { requested: themeFacts.requested, effective: themeFacts.effective, bodyBackground: themeFacts.bodyBackground },
    density: { value: themeFacts.density },
    focus: { armed: focusArmedExtensions, order: focusOrderExtensions, inPane: extensionsStops },
    keyboard: { source: 'Tab walk above; the add-menu open/refusal was a real click pair' },
    reflow: extensionsReflow,
    accessibility: { axNodeCount: (axExtensions.nodes ?? []).length, roles: [...new Set(axRolesExtensions)].slice(0, 20) },
  }
  report.assertions.push({ id: 'extensions-focus-walk-armed', ok: focusArmedExtensions === true, detail: `armed=${focusArmedExtensions}` })
  report.assertions.push({ id: 'extensions-focus-stops-present', ok: extensionsStops.length > 0, detail: `${extensionsStops.length} in-pane stops` })
  report.assertions.push({ id: 'extensions-no-overflow-1270', ok: themeFacts.htmlScrollWidth <= metrics.iw + 1 && themeFacts.bodyScrollWidth <= metrics.iw + 1, detail: `html=${themeFacts.htmlScrollWidth} body=${themeFacts.bodyScrollWidth} iw=${metrics.iw}` })
}

// ---- 7. rows: OBS04 appearance value changes (theme/language/fontStyle/contentWidth) ----
// Change each select with real typeahead keys, wait for the authoritative GET readback to land
// (saving=false + value moved), verify, then restore the original value the same way. The select
// never shows a value the GET did not confirm: POST receipts do not update the UI.
const chooseSelectValue = async (label, target, letter) => {
  const selector = `select[aria-label="${label}"]`
  const read = () => evaluate(`(() => {
    const node = document.querySelector(${JSON.stringify(selector)})
    if (node === null) return { missing: true }
    return { value: node.value, disabled: node.disabled === true }
  })()`)
  const attempts = []
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await sleep(1300)
    await evaluate(`document.querySelector(${JSON.stringify(selector)})?.focus()`)
    await typeaheadLetter(letter)
    const settleEnd = Date.now() + 8000
    let state = null
    while (Date.now() < settleEnd) {
      state = await read()
      if (state.missing !== true && state.disabled === false && state.value === target) break
      await sleep(150)
    }
    attempts.push({ method: `typeahead:${letter}`, attempt, value: state?.value ?? null })
    if (state?.value === target) return { ok: true, via: `typeahead:${letter}`, attempts }
  }
  return { ok: false, expected: target, attempts }
}
const appearanceRoundtrip = async (rowId, label, current, next, letter) => {
  await openAccountMenu()
  await openAppearanceSubmenu()
  const before = await readDevicePreferences()
  const datasetBefore = await evaluate(`(() => ({ requested: document.documentElement.getAttribute('data-sage-theme-requested'), effective: document.documentElement.getAttribute('data-sage-theme-effective'), density: document.documentElement.getAttribute('data-sage-density') }))()`)
  const change = await chooseSelectValue(label, next, letter)
  if (change.ok !== true) instrumentError(`could not move ${label} to ${next} with real key events; refusing to assign .value. Attempts: ${JSON.stringify(change.attempts)}`)
  await waitFor(`(() => { const node = document.querySelector('select[aria-label="${label}"]'); return node !== null && node.value === ${JSON.stringify(next)} && node.disabled === false })()`, `${label}=${next} in select`)
  const readback = await readDevicePreferences()
  const dataset = await evaluate(`(() => ({ requested: document.documentElement.getAttribute('data-sage-theme-requested'), effective: document.documentElement.getAttribute('data-sage-theme-effective'), density: document.documentElement.getAttribute('data-sage-density') }))()`)
  const changeOk = readback.status === 200 && readback.requested !== null && readback.requested[({ 明暗模式: 'theme', 语言: 'language', 字体风格: 'fontStyle', 内容宽度: 'contentWidth' })[label]] === next
  const datasetOk = label === '明暗模式'
    ? dataset.requested === next
    : JSON.stringify(dataset) === JSON.stringify(datasetBefore)
  const restore = await chooseSelectValue(label, current, ({ light: 'l', dark: 'd', system: 's', zh: 'z', en: 'e', sans: 's', serif: 's', standard: 's', wide: 'w' })[current])
  if (restore.ok !== true) instrumentError(`could not restore ${label} to ${current} with real key events. Attempts: ${JSON.stringify(restore.attempts)}`)
  const restored = await readDevicePreferences()
  const datasetRestored = await evaluate(`(() => ({ requested: document.documentElement.getAttribute('data-sage-theme-requested'), effective: document.documentElement.getAttribute('data-sage-theme-effective'), density: document.documentElement.getAttribute('data-sage-density') }))()`)
  const restoredOk = restored.status === 200 && restored.requested !== null && restored.requested[({ 明暗模式: 'theme', 语言: 'language', 字体风格: 'fontStyle', 内容宽度: 'contentWidth' })[label]] === current
  const key = ({ 明暗模式: 'theme', 语言: 'language', 字体风格: 'fontStyle', 内容宽度: 'contentWidth' })[label]
  report.rows.push({
    id: rowId,
    input: { observed: true, via: `appearance submenu → focus select ${label} → real typeahead key '${letter}'` },
    result: { observed: changeOk && datasetOk, facts: { label, before: before.requested, changedTo: next, readback: { status: readback.status, value: readback.requested?.[key], savedAt: readback.savedAt }, dataset: { before: datasetBefore, after: dataset } } },
    refusal: { observed: restoredOk, text: 'no refusal path on this row; the value only lands after POST receipt + authoritative GET readback (savedAt advanced), and the restore round-trips the same way',
      facts: { savedAtBefore: before.savedAt, savedAtAfterChange: readback.savedAt, savedAtAfterRestore: restored.savedAt } },
    restart: null,
  })
  report.assertions.push({ id: `${rowId.toLowerCase().replaceAll('.', '-')}-change-roundtrip`, ok: changeOk && datasetOk && restoredOk, detail: JSON.stringify({ key, changedTo: readback.requested?.[key], restoredTo: restored.requested?.[key], dataset: datasetRestored }) })
}
{
  await closeAccountMenu()
  await openAccountMenu()
  await openAppearanceSubmenu()
  await waitFor(`document.querySelector('[role="menu"][aria-label="快捷外观"] select') !== null`, 'appearance selects back', 20000)
  await frame()
  await appearanceRoundtrip('QDR.OBS04.appearance.color-mode.open', '明暗模式', THEME, THEME === 'dark' ? 'system' : 'dark', THEME === 'dark' ? 's' : 'd')
  await appearanceRoundtrip('QDR.OBS04.appearance.language.open', '语言', LANGUAGE, LANGUAGE === 'en' ? 'zh' : 'en', LANGUAGE === 'en' ? 'z' : 'e')
  await appearanceRoundtrip('QDR.OBS04.appearance.font-style.open', '字体风格', FONT_STYLE, FONT_STYLE === 'serif' ? 'sans' : 'serif', FONT_STYLE === 'serif' ? 's' : 's')
  await appearanceRoundtrip('QDR.OBS04.appearance.content-width.open', '内容宽度', CONTENT_WIDTH, CONTENT_WIDTH === 'wide' ? 'standard' : 'wide', CONTENT_WIDTH === 'wide' ? 's' : 'w')
  await closeAccountMenu()
  const finalPrefs = await readDevicePreferences()
  report.assertions.push({
    id: 'appearance-restored-to-original',
    ok: finalPrefs.status === 200 && finalPrefs.requested?.theme === THEME && finalPrefs.requested?.language === LANGUAGE
      && finalPrefs.requested?.fontStyle === FONT_STYLE && finalPrefs.requested?.contentWidth === CONTENT_WIDTH,
    detail: JSON.stringify(finalPrefs.requested),
  })

  // Account-menu VA at 1270: menu + submenu open, focus walk from the theme select.
  await closeAccountMenu()
  await openAccountMenu()
  await openAppearanceSubmenu()
  await waitFor(`document.querySelector('[role="menu"][aria-label="快捷外观"] select') !== null`, 'submenu for VA')
  await frame()
  const menuVa = await menuFacts()
  const submenuVa = await appearanceFacts()
  const menuRect = await evaluate(`(() => { const rect = document.querySelector('[role="menu"][aria-label="账号菜单"]').getBoundingClientRect(); return { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) } })()`)
  const overflow1270 = await evaluate(`({ htmlScrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth })`)
  const focusArmedMenu = await evaluate(`(() => {
    const first = document.querySelector('[role="menu"][aria-label="快捷外观"] select[aria-label="明暗模式"]')
    if (first === null) return false
    first.focus()
    return document.activeElement === first
  })()`)
  const focusOrderMenu = []
  for (let step = 0; step < 10; step += 1) {
    await pressKey('Tab', 'Tab', 9)
    await frame()
    const focused = await evaluate(`(() => {
      const node = document.activeElement
      if (node === null || node === document.body) return null
      const menu = document.querySelector('[role="menu"][aria-label="账号菜单"]')
      const style = getComputedStyle(node)
      return { label: node.getAttribute?.('aria-label') ?? (node.textContent ?? '').trim().slice(0, 30), tag: node.tagName?.toLowerCase() ?? null,
        outline: style.outlineWidth + ' ' + style.outlineStyle, inMenu: menu !== null && menu.contains(node) }
    })()`)
    if (focused === null) break
    focusOrderMenu.push(focused)
  }
  const menuStops = focusOrderMenu.filter(stop => stop.inMenu === true)
  const axMenu = await pageSocket.send('Accessibility.getFullAXTree')
  const axRolesMenu = (axMenu.nodes ?? []).filter(node => node.role?.value !== undefined).map(node => node.role.value)
  report.va.accountMenu = {
    layout: { menuRect, overflow: overflow1270, selects: submenuVa.selects.map(select => ({ label: select.label, value: select.value })) },
    theme: { requested: await evaluate(`document.documentElement.getAttribute('data-sage-theme-requested')`), effective: await evaluate(`document.documentElement.getAttribute('data-sage-theme-effective')`) },
    density: { value: await evaluate(`document.documentElement.getAttribute('data-sage-density')`) },
    focus: { armed: focusArmedMenu, order: focusOrderMenu, inMenu: menuStops },
    keyboard: { source: 'Escape close + focus return (row 1), typeahead select changes (4 rows), Tab walk above' },
    accessibility: { axNodeCount: (axMenu.nodes ?? []).length, roles: [...new Set(axRolesMenu)].slice(0, 20), menuItems: menuVa.items },
  }
  report.assertions.push({ id: 'menu-focus-walk-armed', ok: focusArmedMenu === true, detail: `armed=${focusArmedMenu}` })
  report.assertions.push({ id: 'menu-focus-stops-present', ok: menuStops.length > 0, detail: `${menuStops.length} in-menu stops` })
  report.notices.push({
    item: 'account menu 320px reflow',
    reading: 'popover menus are positioned relative to the sidebar opener; a 320px override reading was not asserted because the popover is not a page surface. Profile and extensions pages carry the required 320 readings.',
    judgment: 'VA boundary for owner review if a 320 popover reading is required.',
  })
  await closeAccountMenu()
}

// ---- 8. restart: restored preferences + honest rows again ----
const restartBefore = {
  auth: report.auth,
  devicePreferences: await readDevicePreferences(),
  extensions: await readExtensions(),
}
if (NO_RESTART) {
  report.restart = { performed: false, skipped: '--no-restart', before: restartBefore }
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
  report.restart.before = restartBefore
  try { await mainEvaluate(`(() => { require('electron').app.quit(); return true })()`) } catch { /* the exit wait decides */ }
  try { mainSocket.socket.close() } catch {}
  try { pageSocket.socket.close() } catch {}
  const exitDeadline = Date.now() + 25000
  let exited = false
  while (Date.now() < exitDeadline) {
    try { process.kill(devDebug.pid, 0) } catch { exited = true; break }
    await sleep(250)
  }
  if (!exited) instrumentError('dev-debug did not exit; restart cannot be claimed')
  // Relaunch through the repo's single node-interpreter home (gate:node-interpreter).
  const { command, env } = nodeCommand()
  const relaunch = spawn(command, [join(SHELL_ROOT, 'scripts', 'dev-debug.mjs'), '--no-build', '--no-materialize'], { cwd: SHELL_ROOT, env, detached: true, stdio: 'ignore' })
  relaunch.unref()
  report.restart.relaunch = { pid: relaunch.pid, command: `node ${join(SHELL_ROOT, 'scripts', 'dev-debug.mjs')} --no-build --no-materialize`, via: 'spawn detached (scripts/lib/real-node.mjs nodeCommand)' }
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
  const afterAuth = await readAuth()
  const afterPrefs = await readDevicePreferences()
  const afterExtensions = await readExtensions()
  await openAccountMenu()
  const afterMenu = await menuFacts()
  await screenshotTo('sage-obs04-user-menu-after-restart.png')
  await closeAccountMenu()
  await click('button[aria-label="账号与设置"]')
  await waitFor(`document.querySelector('[role="menu"][aria-label="账号菜单"]') !== null`, 'menu after restart')
  await click('button[aria-label="账号与设置页"]')
  await waitFor(`document.querySelector('nav[aria-label="设置导航"]') !== null`, 'settings after restart')
  await click('button[aria-label="设置项 个人资料"]')
  await waitFor(`document.querySelector('section[aria-label="个人资料"]') !== null`, 'profile after restart')
  const afterProfile = await profileFacts()
  await click('button[aria-label="返回应用"]')
  await waitFor(`document.querySelector('nav[aria-label="设置导航"]') === null`, 'settings closed after restart')
  await click('button[aria-label="扩展"]')
  await waitFor(`document.querySelector('section[aria-label="扩展管理"]') !== null`, 'extensions after restart')
  await waitFor(`(() => {
    const tab = document.querySelector('section[aria-label="扩展管理"] [role="tab"][aria-label="插件"] .extensions-count')
    return tab !== null && tab.textContent?.trim() !== '—'
  })()`, 'plugins count read after restart', 15000)
  await frame()
  const afterExtensionsDom = await extensionsFacts()
  report.restart.after = {
    auth: afterAuth,
    devicePreferences: afterPrefs,
    extensions: afterExtensions,
    menuStatus: afterMenu.status,
    profile: { heading: afterProfile.heading, identity: afterProfile.identity, subscriptionState: afterProfile.subscription.state },
    extensionsDom: { heading: afterExtensionsDom.heading, pluginCount: afterExtensionsDom.tabs.find(tab => tab.label === '插件')?.count, empty: afterExtensionsDom.emptyStrong },
  }
  report.screenshots.push(await screenshotTo('sage-p04-installed-plugins-after-restart.png'))
  report.restart.performed = true
  const prefsRestored = afterPrefs.status === 200 && afterPrefs.requested?.theme === THEME && afterPrefs.requested?.language === LANGUAGE
    && afterPrefs.requested?.fontStyle === FONT_STYLE && afterPrefs.requested?.contentWidth === CONTENT_WIDTH
  report.assertions.push({
    id: 'restart-restores-device-preferences',
    ok: prefsRestored,
    detail: JSON.stringify(afterPrefs.requested),
  })
  report.assertions.push({
    id: 'restart-restores-extensions-and-bootstrap',
    ok: afterAuth.auth === 'signed-in' && afterAuth.runtime === 'ready' && afterExtensions.status === 200
      && afterExtensionsDom.heading === '扩展管理'
      && afterExtensionsDom.tabs.find(tab => tab.label === '插件')?.count === '0'
      && afterExtensionsDom.emptyStrong === '暂无已安装扩展',
    detail: JSON.stringify({ auth: afterAuth, extensions: afterExtensions.status,
      dom: [afterExtensionsDom.heading, afterExtensionsDom.tabs.find(tab => tab.label === '插件')?.count, afterExtensionsDom.emptyStrong] }),
  })
  report.assertions.push({
    id: 'restart-keeps-menu-and-profile-honest',
    ok: afterMenu.status === '身份：已登录 · 运行时：已连接' && afterProfile.heading === '个人资料'
      && afterProfile.identity.label === '已登录' && afterProfile.subscription.state === '未接线',
    detail: JSON.stringify({ menu: afterMenu.status, profile: [afterProfile.heading, afterProfile.identity.label, afterProfile.subscription.state] }),
  })
}

// ---- 9. per-row restart facts + rows summary ----
const restartFacts = report.restart.performed === true
  ? { observed: true, after: report.restart.after }
  : { observed: false, skipped: report.restart.skipped ?? 'not performed' }
for (const row of report.rows) row.restart = restartFacts
const rowById = new Map(report.rows.map(row => [row.id, row]))
const expected = [
  'QDR.OBS04.user.menu.open',
  'QDR.OBS04.appearance.menu.open',
  'QDR.OBS04.appearance.color-mode.open',
  'QDR.OBS04.appearance.language.open',
  'QDR.OBS04.appearance.font-style.open',
  'QDR.OBS04.appearance.content-width.open',
  'QDR.P06.settings.profile.entry',
  'QDR.P06.settings.profile.default',
  'QDR.P04.installed.plugins.empty',
]
report.rows = expected.map(id => rowById.get(id)).filter(Boolean).map(row => ({
  ...row,
  satisfiable: row.input.observed === true && row.result.observed === true,
}))
report.assertions.push({
  id: 'nine-rows-observed',
  ok: report.rows.length === 9 && report.rows.every(row => row.satisfiable === true),
  detail: report.rows.map(row => `${row.id}:${row.satisfiable}`).join(', '),
})
report.assertions.push({ id: 'restart-performed', ok: report.restart.performed === true || NO_RESTART === true, detail: `performed=${report.restart.performed}` })
report.passed = report.assertions.every(assertion => assertion.ok === true)
report.finishedAt = await evaluate('new Date().toISOString()')
writeFileSync(RESULT, `${JSON.stringify(report, null, 2)}\n`)
console.log(`capture-obs04-profile-plugins: ${report.assertions.filter(a => a.ok).length}/${report.assertions.length} assertions passed`)
console.log(`capture-obs04-profile-plugins: rows=${report.rows.filter(row => row.satisfiable).length}/${report.rows.length}; restart=${report.restart.performed}`)
console.log(`capture-obs04-profile-plugins: wrote ${RESULT}`)
if (report.passed !== true) {
  for (const assertion of report.assertions.filter(a => a.ok !== true)) console.error(`  FAIL ${assertion.id}: ${assertion.detail}`)
  process.exit(2)
}
process.exit(0)
