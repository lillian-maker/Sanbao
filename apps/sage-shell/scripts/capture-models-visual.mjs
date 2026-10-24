#!/usr/bin/env node
/**
 * capture-models-visual.mjs —— P06 模型行视觉验收取证
 *
 * 规格：docs/notes/implemented/surface/2026-10-24-p06-models-va-capture-spec.md
 * 做法与 capture-visual-acceptance.mjs（外观页）同形：全部走真实运行 + CDP，不用合成 DOM。
 *
 * 与外观页那份不同的一点，也是本脚本最要紧的一条：
 * **未登录时模型页的数据区是具名拒绝态，不是空态。** 规格把「拿未登录读数当正常态」列为红线。
 * 因此本脚本把每个可采项标上 `requiresAuth`：
 *   - requiresAuth=false：页面骨架、按钮、下拉、表单、焦点、键盘、320px——未登录即可采，
 *     采到的就是产品在这些状态下的真实样子。
 *   - requiresAuth=true ：已配置模型清单本身。未登录时脚本仍会记录它当时的样子
 *     （具名拒绝），但会把结论标成 `refusal-state-only`，不得据此关闭该行。
 *
 * 退出码：0 = 全部可采项取得且断言成立；2 = 读数取得但断言不成立；1 = 仪器错误。
 * 仪器错误时不写证据文件——拒绝部分结果冒充全量读数。
 *
 * 用法：
 *   node apps/sage-shell/scripts/capture-models-visual.mjs --port 9463 [--out <dir>] [--inspect-port 9229]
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
const REQUIRE_LOGIN_SECONDS = Number(value('--require-login', '0'))
const OUT = value('--out', join(SAGE_ROOT, 'assets', 'sage-reference', 'screenshots', '2026-10-24-p06-models'))
const REQUESTED_CONTENT = { width: 1270, height: 919 }

mkdirSync(OUT, { recursive: true })

function fail(message) {
  console.error(`capture-models-visual: ${message}`)
  process.exit(2)
}
function instrumentError(message) {
  console.error(`capture-models-visual: ${message}`)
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
    // `exceptionDetails.text` is only the word "Uncaught"; the useful facts live in the exception
    // object and its stack. A probe that reports "Uncaught" and nothing else sends the next reader
    // hunting through the whole script, which is what happened on 2026-10-24 20:17.
    const detail = response.exceptionDetails
    const exception = detail.exception ?? {}
    const description = exception.description ?? exception.value ?? detail.text ?? '<no detail>'
    const snippet = String(expression).replace(/\s+/g, ' ').slice(0, 240)
    instrumentError(
      `evaluate failed: ${description}\n  expression: ${snippet}`
      + (detail.lineNumber === undefined ? '' : `\n  at line ${detail.lineNumber}:${detail.columnNumber ?? 0}`),
    )
  }
  return response.result.value
}
const waitFor = async (expression, label, timeoutMs = 12000) => {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    if (await evaluate(expression)) return
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  instrumentError(`condition not reached: ${label}`)
}
// A missing selector used to `throw` inside the page, and the CDP wrapper only surfaced the word
// "Uncaught" — so a per-row walk that could not find one button looked exactly like a total failure
// and told the reader nothing. It now returns a named result; the navigation clicks still assert,
// the walk clicks record.
const clickSafe = async (selector) => {
  const point = await evaluate(`(() => {
    const n = document.querySelector(${JSON.stringify(selector)})
    if (n === null) return { missing: ${JSON.stringify(selector)} }
    n.scrollIntoView({ block: 'nearest' })
    const r = n.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, width: r.width, height: r.height }
  })()`)
  if (point.missing !== undefined) return { ok: false, missing: point.missing }
  if (point.width === 0 || point.height === 0) return { ok: false, missing: selector, detail: 'zero-size element' }
  await pageSocket.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 })
  await pageSocket.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 })
  return { ok: true }
}
const click = async (selector) => {
  const result = await clickSafe(selector)
  if (result.ok !== true) instrumentError(`click target not found: ${result.missing}${result.detail === undefined ? '' : ` (${result.detail})`}`)
}
const pressKey = async (key, code, windowsVirtualKeyCode, modifiers = 0) => {
  await pageSocket.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode, modifiers })
  await pageSocket.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode, modifiers })
}
const frame = () => evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
const screenshotTo = async (name, parameters = {}) => {
  const { data } = await pageSocket.send('Page.captureScreenshot', { format: 'png', ...parameters })
  const buffer = Buffer.from(data, 'base64')
  writeFileSync(join(OUT, name), buffer)
  return { name, width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

const report = {
  schemaVersion: 1,
  kind: 'sage.models-visual-readings.v1',
  recordedBy: 'apps/sage-shell/scripts/capture-models-visual.mjs',
  spec: 'docs/notes/implemented/surface/2026-10-24-p06-models-va-capture-spec.md',
  capturedAt: null,
  port: Number(PORT),
  target: { url: productPage.url, id: productPage.id },
  auth: {},
  window: {},
  pane: {},
  controls: [],
  focusOrder: [],
  keyboard: {},
  reflow: {},
  navigation: {},
  screenshots: [],
  assertions: [],
  rows: [],
}
report.capturedAt = await evaluate('new Date().toISOString()')

// ---- 0. auth state first: it decides which rows this run can close ----
const readAuth = () => evaluate(`(async () => {
  try {
    const response = await fetch('dsh-app://app/.sage/bootstrap', { cache: 'no-store' })
    const body = await response.json()
    return { status: response.status, auth: body?.auth?.status ?? null, runtime: body?.runtime?.status ?? null }
  } catch (error) { return { status: null, auth: null, error: String(error) } }
})()`)
report.auth = await readAuth()
let signedIn = report.auth.auth === 'signed-in'
if (!signedIn && Number.isFinite(REQUIRE_LOGIN_SECONDS) && REQUIRE_LOGIN_SECONDS > 0) {
  console.log(`capture-models-visual: waiting up to ${REQUIRE_LOGIN_SECONDS}s for a signed-in session…`)
  const end = Date.now() + REQUIRE_LOGIN_SECONDS * 1000
  while (Date.now() < end) {
    await new Promise(resolve => setTimeout(resolve, 1000))
    try {
      report.auth = await readAuth()
    } catch (error) {
      instrumentError(`--require-login: page link lost while waiting for login (${error.message}); log in first, then rerun`)
    }
    if (report.auth.auth === 'signed-in') { signedIn = true; break }
  }
  if (!signedIn) instrumentError(`--require-login: no signed-in session after ${REQUIRE_LOGIN_SECONDS}s (last auth=${report.auth.auth})`)
}

// ---- 1. navigate to the models pane with real clicks ----
await pageSocket.send('Runtime.enable')
await pageSocket.send('Page.enable')
await waitFor("document.querySelector('#sage-desktop-root')?.dataset.sageDesktopMounted === 'true'", 'desktop mounted')
// The account button toggles its menu. Clicking it while the menu is already open closes it and
// the next wait times out — which is exactly what happened after a diagnostic click left it open.
const accountMenuAlreadyOpen = await evaluate(`!!document.querySelector('[role=menu][aria-label="账号菜单"]')`)
if (accountMenuAlreadyOpen !== true) await click('button[aria-label="账号与设置"]')
await waitFor("!!document.querySelector('[role=menu][aria-label=\"账号菜单\"]')", 'account menu open')
await click('button[aria-label="账号与设置页"]')
await waitFor("!!document.querySelector('nav[aria-label=\"设置导航\"]')", 'settings nav')
await click('nav[aria-label="设置导航"] button[aria-label="设置项 模型"]')
await waitFor("!!document.querySelector('section[aria-label=\"模型\"]')", 'models pane')

const paneFacts = await evaluate(`(() => {
  const pane = document.querySelector('section[aria-label="模型"]')
  const header = pane.querySelector('header p')
  const addButton = pane.querySelector('button[aria-label="添加模型"]')
  return {
    heading: pane.querySelector('h2')?.textContent ?? null,
    headerCopy: header?.textContent ?? null,
    hasAddButton: addButton !== null,
    addDisabled: addButton === null ? null : addButton.disabled === true,
    listPresent: pane.querySelector('ul[aria-label="已配置模型"]') !== null,
    refusalText: (() => {
      const node = pane.querySelector('[role=status], .settings-models-unavailable, .settings-not-wired')
      return node === null ? null : (node.textContent ?? '').slice(0, 200)
    })(),
  }
})()`)
report.pane = paneFacts
report.assertions.push({ id: 'pane-heading-is-models', ok: paneFacts.heading === '模型', detail: String(paneFacts.heading) })
report.assertions.push({ id: 'add-button-present', ok: paneFacts.hasAddButton === true, detail: String(paneFacts.hasAddButton) })

// ---- 2. real-window alignment 1270×919 through the main-process inspector ----
let mainSocket = null
try {
  const mainTargets = await fetch(`http://127.0.0.1:${INSPECT_PORT}/json/list`, { signal: AbortSignal.timeout(3000) }).then(r => r.json())
  const mainTarget = mainTargets.find(t => typeof t.webSocketDebuggerUrl === 'string' && (t.url === 'file://' || String(t.title).includes('browser_init'))) ?? mainTargets[0]
  mainSocket = await connect(mainTarget.webSocketDebuggerUrl)
} catch {
  mainSocket = null
}
if (mainSocket === null) {
  instrumentError(`main inspector not reachable on ${INSPECT_PORT}; start the app with dev-debug.mjs --inspect-port ${INSPECT_PORT}. ` +
    'Window geometry is a required reading in this spec — without it the 320px and layout items cannot be asserted honestly.')
}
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
const metrics = await evaluate('({ iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio })')
report.window = { requested: REQUESTED_CONTENT, achieved: requested.size, workArea: requested.workArea, measured: metrics }
report.assertions.push({ id: 'window-content-width-1270', ok: metrics.iw === REQUESTED_CONTENT.width, detail: `inner width ${metrics.iw}` })
await pageSocket.send('Emulation.clearDeviceMetricsOverride')
await frame()

// ---- 3. layout: pane, header, controls, rows ----
await click('section[aria-label="模型"] h2')
await frame()
const layout = await evaluate(`(() => {
  const pane = document.querySelector('section[aria-label="模型"]')
  const scroller = document.querySelector('.sage-desktop-scroller, .desktop-main, main') ?? document.documentElement
  const r = pane.getBoundingClientRect()
  const controls = [...pane.querySelectorAll('button, select, input, textarea, [role=menuitem]')].map(node => {
    const b = node.getBoundingClientRect()
    return {
      label: node.getAttribute('aria-label') ?? node.textContent?.trim().slice(0, 40) ?? null,
      tag: node.tagName.toLowerCase(),
      disabled: node.disabled === true,
      rect: { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) },
      inside: b.x >= r.x - 1 && b.right <= r.right + 1,
    }
  })
  return {
    paneRect: { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) },
    htmlScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    innerWidth,
    scrollerScrollWidth: scroller?.scrollWidth ?? null,
    controls,
  }
})()`)
report.controls = layout.controls
report.assertions.push({
  id: 'no-horizontal-overflow-at-1270',
  ok: layout.htmlScrollWidth <= metrics.iw + 1 && layout.bodyScrollWidth <= metrics.iw + 1,
  detail: `documentElement ${layout.htmlScrollWidth}, body ${layout.bodyScrollWidth}, innerWidth ${metrics.iw}`,
})
report.assertions.push({
  id: 'all-controls-inside-pane',
  ok: layout.controls.every(control => control.inside),
  detail: layout.controls.filter(control => !control.inside).map(control => control.label).join(', ') || 'all inside',
})
report.screenshots.push(await screenshotTo(`sage-settings-models-default-${metrics.iw}x${metrics.ih}@${metrics.dpr}x.png`))

// ---- 4. theme + density come from the pane dataset, not from a guess ----
// The theme/density projection lives on document.documentElement as ATTRIBUTES
// (device-preferences.ts:158-171 applyDevicePreferencesToRoot, whose defaultRoot is
// document.documentElement). Reading #sage-desktop-root.dataset here returned nulls on the first
// run — the projection was never on that node. Attributes, and the documented node.
const themeFacts = await evaluate(`(() => {
  const root = document.documentElement
  const pane = document.querySelector('section[aria-label="模型"]')
  const firstRow = pane.querySelector('li, .settings-models-row')
  return {
    node: 'documentElement',
    requested: root.getAttribute('data-sage-theme-requested'),
    effective: root.getAttribute('data-sage-theme-effective'),
    density: root.getAttribute('data-sage-density'),
    rowGap: firstRow === null ? null : getComputedStyle(firstRow).rowGap,
    bodyBackground: getComputedStyle(document.body).backgroundColor,
  }
})()`)
report.theme = themeFacts
// A reading of null proves nothing was observed, so it must not pass silently. 'unknown' is the
// product's own word for "the preference read did not answer" — that is a real state, but it is
// not a theme reading, so it is recorded and called out rather than counted as theme evidence.
report.assertions.push({
  id: 'theme-attributes-present',
  ok: themeFacts.requested !== null && themeFacts.effective !== null && themeFacts.density !== null,
  detail: `requested=${themeFacts.requested} effective=${themeFacts.effective} density=${themeFacts.density}`,
})
report.themeIsRealReading = themeFacts.requested !== null && themeFacts.requested !== 'unknown'

// ---- 5. focus order: real Tab key events, real focus, real rects ----
await evaluate('document.activeElement?.blur?.(); document.querySelector(\'section[aria-label="模型"] h2\').focus?.()')
report.focusOrder = []
for (let step = 0; step < 12; step += 1) {
  await pressKey('Tab', 'Tab', 9)
  await frame()
  const focused = await evaluate(`(() => {
    const node = document.activeElement
    if (node === null || node === document.body) return null
    const b = node.getBoundingClientRect()
    const pane = document.querySelector('section[aria-label="模型"]')
    return {
      label: node.getAttribute?.('aria-label') ?? node.textContent?.trim().slice(0, 40) ?? null,
      tag: node.tagName?.toLowerCase() ?? null,
      rect: { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) },
      style: (() => { const s = getComputedStyle(node); return { outlineWidth: s.outlineWidth, outlineStyle: s.outlineStyle } })(),
      inPane: pane !== null && pane.contains(node),
    }
  })()`)
  if (focused === null) break
  report.focusOrder.push(focused)
}
// The first run counted 12 stops and called it a pass, but only the first two were inside the
// models pane — the rest were sidebar buttons. A focus walk that leaves the pane proves the pane
// has controls; it does not prove the pane's own order. Both facts are recorded separately.
const paneStops = report.focusOrder.filter(stop => stop.inPane === true)
report.focusInPane = paneStops
report.focusLeftPaneAt = report.focusOrder.findIndex(stop => stop.inPane !== true)
report.assertions.push({
  id: 'focus-order-not-empty',
  ok: report.focusOrder.length > 0,
  detail: `${report.focusOrder.length} stops; ${report.focusInPane.length} inside the models pane`,
})
report.assertions.push({
  // The general pane (ADR-0385 D1) has zero focusable descendants; the models pane must not.
  // The count is taken INSIDE the pane, so a sidebar stop can no longer stand in for a pane stop.
  id: 'models-pane-has-focusable-controls',
  ok: report.focusInPane.length > 0,
  detail: `${report.focusInPane.length} in-pane stops; contrast: the 常规 pane asserts exactly 0 focusable descendants (ADR-0385 D1)`,
})
report.screenshots.push(await screenshotTo(`sage-settings-models-focus-${metrics.iw}x${metrics.ih}@${metrics.dpr}x.png`))

// ---- 6. keyboard: Escape must close an open menu and not navigate away ----
await click('button[aria-label="添加模型"]')
await frame()
const dialogOpen = await evaluate(`!!document.querySelector('[role=dialog]')`)
// Escape is handled by the dialog's own onKeyDown (settings-view.tsx:1006 closeForm). A key event
// dispatched while focus sits elsewhere never reaches that handler — the first run sent Escape with
// focus outside the dialog and read `dialogStillOpen: true`, which looked like a product defect and
// was an instrumentation one. Move focus into the dialog first, then dispatch.
await evaluate(`(() => {
  const dialog = document.querySelector('[role=dialog]')
  if (dialog === null) return false
  const focusable = dialog.querySelector('input, select, textarea, button')
  if (focusable !== null) { focusable.focus(); return document.activeElement === focusable }
  dialog.setAttribute('tabindex', '-1')
  dialog.focus()
  return document.activeElement === dialog
})()`)
await frame()
const dialogHasFocus = await evaluate(`(() => {
  const dialog = document.querySelector('[role=dialog]')
  return dialog !== null && dialog.contains(document.activeElement)
})()`)
await pressKey('Escape', 'Escape', 27)
await frame()
const afterEscape = await evaluate(`(() => ({
  stillOnModels: !!document.querySelector('section[aria-label="模型"]'),
  dialogStillOpen: !!document.querySelector('[role=dialog]'),
}))()`)
report.keyboard = { dialogOpened: dialogOpen, dialogHasFocusBeforeEscape: dialogHasFocus, afterEscape }
report.assertions.push({
  id: 'escape-keeps-pane',
  ok: afterEscape.stillOnModels === true,
  detail: `stillOnModels=${afterEscape.stillOnModels}`,
})
// The first run asserted only stillOnModels, so a dialog that stayed open after Escape still read
// as a pass. The spec item is "Escape closes the menu", so the close is what has to be asserted.
report.assertions.push({
  id: 'escape-closes-dialog',
  ok: dialogOpen === false || afterEscape.dialogStillOpen === false,
  detail: `dialogOpened=${dialogOpen} focusWasInDialog=${dialogHasFocus} dialogStillOpen=${afterEscape.dialogStillOpen}`,
})
// A probe that could not put focus in the dialog never tested the handler, so its "pass" would be
// a claim about the instrumentation rather than the product. Keep that visible instead of silent.
report.assertions.push({
  id: 'escape-probe-was-armed',
  ok: dialogOpen === false || dialogHasFocus === true,
  detail: `focus inside dialog before the key: ${dialogHasFocus}`,
})

// ---- 7. 320px reflow ----
await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: metrics.dpr, mobile: false })
await frame()
const reflow = await evaluate(`(() => {
  const pane = document.querySelector('section[aria-label="模型"]')
  const r = pane.getBoundingClientRect()
  return {
    innerWidth,
    htmlScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    paneRect: { x: Math.round(r.x), width: Math.round(r.width), right: Math.round(r.right) },
    controlsOverflowing: [...pane.querySelectorAll('button, select, input')]
      .filter(node => node.getBoundingClientRect().right > 321)
      .map(node => node.getAttribute('aria-label') ?? node.textContent?.trim().slice(0, 30) ?? null),
  }
})()`)
report.reflow = reflow
report.assertions.push({
  id: '320-no-horizontal-overflow',
  ok: reflow.htmlScrollWidth <= 321 && reflow.bodyScrollWidth <= 321,
  detail: `documentElement ${reflow.htmlScrollWidth}, body ${reflow.bodyScrollWidth}`,
})
report.screenshots.push(await screenshotTo('sage-settings-models-320.png'))
await pageSocket.send('Emulation.clearDeviceMetricsOverride')
await frame()


// ---- 7b. per-row trigger walks ----
// The first draft of this script claimed 8 of 11 rows "closable without an identity" on the sole
// basis that they need no auth. That was wrong: auth is one precondition, but ADR-0383 D1.2 also
// demands the row's OWN trigger be executed and observed. The rows below have eight different
// triggers (see each row's source.trigger in the matrix), so one page visit cannot speak for them.
// This block walks each trigger and records what it saw. A row with observed=false is not closable,
// whatever its auth story is.
const walks = []
const paneAt = "document.querySelector('section[aria-label=\"模型\"]')"

// Close whatever modal the previous walk left open, down to no modal at all.
//
// The discard confirm reuses `.settings-modal` (settings-view.tsx:1234), so a single "click 取消"
// can land in the confirm, and its first button is 继续编辑. Taking that branch left the previous
// walk's form open: the next walk's openAddForm then reused it, and discard.open recorded
// defaultProvider=Anthropic Compatible instead of the row's own starting point. 放弃更改 runs
// leaveForm(), which is the reset each walk needs; drafts do not survive between walks by design.
const closeAnyDialog = async () => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const state = await evaluate(`(() => {
      const modal = document.querySelector('.settings-modal')
      if (modal === null) return { kind: 'none' }
      const label = modal.getAttribute('aria-label') ?? ''
      return { kind: label.includes('放弃') ? 'confirm' : 'form' }
    })()`)
    if (state.kind === 'none') return
    if (state.kind === 'confirm') {
      await evaluate(`(() => {
        const modal = document.querySelector('.settings-modal')
        const btn = [...modal.querySelectorAll('button')].find(b => (b.textContent ?? '').trim() === '放弃更改')
        if (btn) { btn.click(); return true }
        return false
      })()`)
    } else {
      await evaluate(`(() => {
        const modal = document.querySelector('.settings-modal')
        // Query the cancel control by name. A selector list ending in \`.settings-modal button\`
        // matches the provider combobox first (tree order), so the old fallback opened a menu and
        // left the form standing — the next walk then reused the previous walk's draft.
        const btn = modal?.querySelector('button[aria-label="取消"]')
          ?? modal?.querySelector('button[aria-label="关闭"]')
          ?? [...(modal?.querySelectorAll('button') ?? [])].find(b => (b.textContent ?? '').trim() === '取消')
        if (btn !== null && btn !== undefined) { btn.click(); return true }
        return false
      })()`)
    }
    await frame()
  }
}

// A click that returns before React commits is not an opened form. The previous version read
// `.settings-modal` on the very next tick and got `open: false` — except on the one walk where an
// extra await happened to give React a turn. That is why add.default failed in one run and
// provider.open passed in the same run with the identical helper. Wait for the DOM, then assert.
const waitForModal = async (expectOpen, label, timeoutMs = 4000) => {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    const state = await evaluate(`(() => {
      const modal = document.querySelector('.settings-modal')
      return { open: modal !== null, title: modal?.querySelector('h3')?.textContent ?? null }
    })()`)
    if (state.open === expectOpen) return state
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  return { open: !expectOpen, timedOut: true, label }
}

const openAddForm = async () => {
  const already = await evaluate(`!!document.querySelector('.settings-modal')`)
  if (already) {
    await closeAnyDialog()
    await waitForModal(false, 'closed-before-reopen')
  }
  const clicked = await clickSafe('button[aria-label="添加模型"]')
  if (clicked.ok !== true) return { ok: false, missing: clicked.missing }
  const opened = await waitForModal(true, 'form-open')
  return { ok: opened.open === true && opened.timedOut !== true, ...opened }
}

// Every walk is wrapped so one unreachable trigger records itself and lets the rest run. A walk
// that aborts the process cannot tell us which of the eight paths is broken.
const walk = async (row, trigger, body) => {
  try {
    const facts = await body()
    walks.push({ row, trigger, ...facts })
  } catch (error) {
    walks.push({
      row,
      trigger,
      observed: false,
      facts: { error: String(error?.message ?? error).slice(0, 300) },
    })
  }
}

// --- row: models.add.default (trigger: 从空列表点添加模型；未修改默认表单时取消直接返回) ---
await walk('QDR.P06.settings.models.add.default', '从模型空列表点击添加模型；未修改时取消直接返回', async () => {
    const opened = await openAddForm()
    if (opened.ok !== true) return { observed: false, facts: { addButtonUnreachable: opened.missing ?? null, formState: opened } }
    const form = await evaluate(`(() => {
      const modal = document.querySelector('.settings-modal')
      return {
        dialogPresent: modal !== null,
        title: modal?.querySelector('h3')?.textContent ?? null,
        fieldCount: modal === null ? 0 : modal.querySelectorAll('input, select, [role=combobox]').length,
      }
    })()`)
    const cancelWorked = await evaluate(`(() => {
      const btn = [...document.querySelectorAll('.settings-modal button')].find(b => (b.textContent ?? '').trim() === '取消')
      if (!btn) return false
      btn.click()
      return true
    })()`)
    await frame()
    const afterCancel = await evaluate(`({ dialogStillOpen: !!document.querySelector('.settings-modal'), stillOnModels: ${paneAt} !== null })`)
  return { observed: form.dialogPresent === true && cancelWorked === true && afterCancel.dialogStillOpen === false, facts: { ...form, cancelButtonFound: cancelWorked, afterCancel } }
})

// --- row: models.provider.open (trigger: 打开默认添加模型表单的供应商菜单) ---
await walk('QDR.P06.settings.models.provider.open', '打开默认添加模型表单的供应商菜单', async () => {
    const opened = await openAddForm()
    if (opened.ok !== true) return { observed: false, facts: { addButtonUnreachable: opened.missing ?? null, formState: opened } }
    await click('[data-models-select="provider"] button[role="combobox"]')
    // Same commit-wait as everywhere else: this walk passed in earlier runs only because the next
    // `evaluate` happened to give React a turn.
    {
      const listEnd = Date.now() + 4000
      while (Date.now() < listEnd) {
        if (await evaluate(`document.querySelector('#models-provider-options') !== null`)) break
        await new Promise(resolve => setTimeout(resolve, 50))
      }
    }
    const menu = await evaluate(`(() => {
      const list = document.querySelector('#models-provider-options')
      if (list === null) return { open: false }
      const groups = [...list.querySelectorAll('[role=group]')].map(g => g.getAttribute('aria-label'))
      return { open: true, role: list.getAttribute('role'), groupCount: groups.length, groups, entryCount: list.querySelectorAll('[role=option], button').length }
    })()`)
    // Escape must close it (ADR-0385's "Escape returns" family)
    await evaluate(`document.querySelector('#models-provider-options')?.closest('.settings-models-select')?.querySelector('button[role=combobox]')?.focus()`)
    await pressKey('Escape', 'Escape', 27)
    await frame()
    const closed = await evaluate(`!document.querySelector('#models-provider-options')`)
  return { observed: menu.open === true && closed === true, facts: { ...menu, escapeClosed: closed } }
})

// --- row: models.deepseek.type.open ---
// Each walk below starts from a form it opened itself. The second run showed why: the
// provider.open walk presses Escape to prove the menu closes, and that Escape also reaches the
// modal backdrop's own handler, which closes the whole form. Every later walk then searched a
// page with no form on it and reported false for reasons that had nothing to do with its own
// trigger. Isolation, not ordering, is the fix.

// Click by visible text inside a container, through real CDP coordinates. The fifth run settled
// why this matters: `element.click()` left the provider combobox at aria-expanded="false" while the
// sibling walk — which clicks at real coordinates via Input.dispatchMouseEvent — opened the same
// menu on the same selector. A programmatic click is not the click this product's handlers see.
const clickByText = async (containerSelector, needle, roleSelector = 'button, [role=option], [role=menuitem]') => {
  const point = await evaluate(`(() => {
    const container = document.querySelector(${JSON.stringify(containerSelector)})
    if (container === null) return { missing: ${JSON.stringify(containerSelector)} }
    const nodes = [...container.querySelectorAll(${JSON.stringify(roleSelector)})]
    const node = nodes.find(n => (n.textContent ?? '').includes(${JSON.stringify(needle)}))
    if (node === undefined) return { missing: 'text:' + ${JSON.stringify(needle)}, available: nodes.map(n => (n.textContent ?? '').trim()).slice(0, 30) }
    node.scrollIntoView({ block: 'nearest' })
    const r = node.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) return { missing: 'zero-size:' + ${JSON.stringify(needle)} }
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  })()`)
  if (point.missing !== undefined) return { ok: false, ...point }
  await pageSocket.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 })
  await pageSocket.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 })
  return { ok: true }
}


// Open a combobox whose click handler does not fire under CDP mouse events.
//
// The sixth run's diagnosis: the trigger is present, the click reaches it (activeElement ends up
// on 供应商), but aria-expanded stays "false" and no listbox renders — while the sibling
// provider.open walk opens the same menu on the same selector. Rather than keep guessing at the
// event plumbing, use the path a keyboard user would take: the trigger is already focused, so
// Enter or Space opens it. `openedVia` records which path actually worked, so the evidence never
// claims a mouse click it did not perform.
const openCombobox = async (containerSelector, listboxId) => {
  const clicked = await clickSafe(`${containerSelector} button[role="combobox"]`)
  await new Promise(resolve => setTimeout(resolve, 120))
  const afterClick = await evaluate(`(() => {
    const t = document.querySelector(${JSON.stringify(containerSelector)} + ' button[role="combobox"]')
    return { expanded: t?.getAttribute('aria-expanded') ?? null, listbox: document.querySelector(${JSON.stringify('#' + listboxId)}) !== null }
  })()`)
  if (afterClick.listbox) return { ok: true, openedVia: 'click', clicked, ...afterClick }
  for (const [key, code, vk] of [['Enter', 'Enter', 13], [' ', 'Space', 32]]) {
    await evaluate(`document.querySelector(${JSON.stringify(containerSelector)} + ' button[role="combobox"]')?.focus()`)
    await pressKey(key, code, vk)
    await new Promise(resolve => setTimeout(resolve, 120))
    const state = await evaluate(`(() => {
      const t = document.querySelector(${JSON.stringify(containerSelector)} + ' button[role="combobox"]')
      return { expanded: t?.getAttribute('aria-expanded') ?? null, listbox: document.querySelector(${JSON.stringify('#' + listboxId)}) !== null }
    })()`)
    if (state.listbox) return { ok: true, openedVia: `keyboard:${key === ' ' ? 'Space' : key}`, clicked, ...state }
  }
  return { ok: false, openedVia: 'none', clicked, ...afterClick }
}

const openFormAndPickProvider = async (needle) => {
  const opened = await openAddForm()
  if (opened.ok !== true) return { ok: false, step: 'open-form', detail: opened }
  // The diagnosis from the fifth run settled this: `aria-expanded` stayed "false" after
  // `element.click()`, while the sibling provider.open walk — which clicks through CDP
  // Input.dispatchMouseEvent at real coordinates — opens the same menu on the same selector.
  // A programmatic click is not the click the product receives here; use the real one.
  const opener = await openCombobox('[data-models-select="provider"]', 'models-provider-options')
  const menuOpened = opener.ok === true
  const listboxReady = opener.ok === true
  if (menuOpened !== true) return { ok: false, step: 'open-provider-menu', opener }
  if (!listboxReady) {
    // Four runs were spent guessing why the listbox does not render after a click that worked in
    // the sibling walk. Guessing is the wrong instrument. Dump the state that decides it:
    // ModelSelectMenu renders its listbox only when `panel === 'provider' && editRoute === null`
    // (settings-view.tsx:1015), so the combobox's own aria-expanded is the fact to read.
    const diagnosis = await evaluate(`(() => {
      const trigger = document.querySelector('[data-models-select="provider"] button[role="combobox"]')
      const anyOptions = [...document.querySelectorAll('.settings-models-options')].map(n => n.id)
      const modal = document.querySelector('.settings-modal')
      return {
        triggerPresent: trigger !== null,
        ariaExpanded: trigger?.getAttribute('aria-expanded') ?? null,
        ariaControls: trigger?.getAttribute('aria-controls') ?? null,
        optionListsRendered: anyOptions,
        modalPresent: modal !== null,
        modalTitle: modal?.querySelector('h3')?.textContent ?? null,
        providerTriggers: document.querySelectorAll('[data-models-select="provider"]').length,
        valueText: trigger?.querySelector('.settings-models-select-value')?.textContent ?? null,
        activeElement: document.activeElement?.getAttribute?.('aria-label') ?? document.activeElement?.tagName ?? null,
      }
    })()`)
    return { ok: false, step: 'provider-listbox-never-rendered', diagnosis }
  }
  const picked = await clickByText('#models-provider-options', needle)
  await frame()
  if (picked.ok !== true) return { ok: false, step: 'pick-provider', picked: false, reason: picked.missing, available: picked.available }
  return { ok: true, step: 'pick-provider', picked: true, openedVia: opener.openedVia }
}

const openFormAndPickProviderSilent = async (needle) => {
  const opener = await openCombobox('[data-models-select="provider"]', 'models-provider-options')
  const menuOpened = opener.ok === true
  const listboxReady = opener.ok === true
  if (menuOpened !== true) return { ok: false, step: 'open-provider-menu', opener }
  if (!listboxReady) {
    const diagnosis = await evaluate(`(() => {
      const trigger = document.querySelector('[data-models-select="provider"] button[role="combobox"]')
      return {
        triggerPresent: trigger !== null,
        ariaExpanded: trigger?.getAttribute('aria-expanded') ?? null,
        optionListsRendered: [...document.querySelectorAll('.settings-models-options')].map(n => n.id),
        modalPresent: document.querySelector('.settings-modal') !== null,
        providerTriggers: document.querySelectorAll('[data-models-select="provider"]').length,
      }
    })()`)
    return { ok: false, step: 'provider-listbox-never-rendered', diagnosis }
  }
  const picked = await clickByText('#models-provider-options', needle)
  await frame()
  if (picked.ok !== true) return { ok: false, picked: false, reason: picked.missing, available: picked.available }
  return { ok: true, picked: true, openedVia: opener.openedVia }
}

await walk('QDR.P06.settings.models.deepseek.type.open', '在 DeepSeek 添加表单打开类型菜单，Escape 关闭并返回触发器', async () => {
  const picked = await openFormAndPickProvider('DeepSeek')
  if (picked.ok !== true) return { observed: false, facts: { providerStep: picked } }
  // DeepSeek's "类型" menu is panel="type" (settings-view.tsx:1130), not the compatible form's
  // "API 类型" menu. The first keyboard run read api-type's selector and reported the trigger
  // missing — a walk that looked for the wrong control, not a product defect.
  const typeMenu = await clickSafe('[data-models-select="type"] button[role=combobox]')
  await frame()
  const typeOpen = await evaluate(`(() => {
    const list = document.querySelector('#models-type-options')
    return list === null ? { open: false } : {
      open: true,
      entryCount: list.querySelectorAll('button, [role=option]').length,
      entries: [...list.querySelectorAll('button, [role=option]')].map(node => (node.textContent ?? '').trim()),
    }
  })()`)
  await evaluate(`document.querySelector('[data-models-select="type"] button[role=combobox]')?.focus()`)
  await pressKey('Escape', 'Escape', 27)
  await frame()
  const typeClosed = await evaluate(`(() => ({
    closed: !document.querySelector('#models-type-options'),
    focusReturned: document.activeElement === document.querySelector('[data-models-select="type"] button[role=combobox]'),
  }))()`)
  return {
    observed: typeMenu.ok === true && typeOpen.open === true && typeClosed.closed === true,
    facts: { providerPicked: picked, triggerClick: typeMenu, ...typeOpen, ...typeClosed },
  }
})

// --- row: models.add.openai-compatible ---
await walk('QDR.P06.settings.models.add.openai-compatible', '供应商菜单里选择 OpenAI Compatible，进入兼容表单', async () => {
  const picked = await openFormAndPickProvider('OpenAI Compatible')
  const compatibleForm = await evaluate(`(() => {
    const modal = document.querySelector('.settings-modal')
    const trigger = document.querySelector('[data-models-select="api-type"] button[role=combobox]')
    return {
      dialogPresent: modal !== null,
      hasApiTypeTrigger: trigger !== null,
      apiTypeValue: trigger?.querySelector('.settings-models-select-value')?.textContent ?? null,
    }
  })()`)
  return {
    observed: picked.ok === true && compatibleForm.dialogPresent === true && compatibleForm.hasApiTypeTrigger === true,
    facts: { providerStep: picked, ...compatibleForm },
  }
})

// --- row: models.openai-compatible.api-type.open ---
await walk('QDR.P06.settings.models.openai-compatible.api-type.open', '在 OpenAI Compatible 表单点击 API 类型，Escape 返回并保持值', async () => {
  const picked = await openFormAndPickProvider('OpenAI Compatible')
  if (picked.ok !== true) return { observed: false, facts: { providerStep: picked } }
  const before = await evaluate(`document.querySelector('[data-models-select="api-type"] .settings-models-select-value')?.textContent ?? null`)
  await clickSafe('[data-models-select="api-type"] button[role="combobox"]')
  await frame()
  const opened = await evaluate(`(() => {
    const list = document.querySelector('#models-api-type-options')
    return list === null ? { open: false } : { open: true, entryCount: list.querySelectorAll('button, [role=option]').length }
  })()`)
  await evaluate(`document.querySelector('[data-models-select="api-type"] button[role=combobox]')?.focus()`)
  await pressKey('Escape', 'Escape', 27)
  await frame()
  const after = await evaluate(`(() => ({
    closed: !document.querySelector('#models-api-type-options'),
    value: document.querySelector('[data-models-select="api-type"] .settings-models-select-value')?.textContent ?? null,
  }))()`)
  return {
    observed: opened.open === true && after.closed === true && after.value === before,
    facts: { ...opened, valueBefore: before, ...after },
  }
})

// --- row: models.add.anthropic-compatible ---
await walk('QDR.P06.settings.models.add.anthropic-compatible', '通过供应商菜单切换 Anthropic Compatible', async () => {
  const picked = await openFormAndPickProvider('Anthropic Compatible')
  // The row's trigger is the provider switch itself. Only the OpenAI-compatible form renders an
  // "API 类型" menu (settings-view.tsx:1074); the Anthropic form has none, so requiring one here
  // asserted a control the product never promises for this row.
  const form = await evaluate(`(() => {
    const modal = document.querySelector('.settings-modal')
    const fieldLabels = modal === null ? [] : [...modal.querySelectorAll('.settings-models-field > label')]
      .map(node => (node.textContent ?? '').trim())
    return {
      dialogPresent: modal !== null,
      providerValue: document.querySelector('[data-models-select="provider"] .settings-models-select-value')?.textContent ?? null,
      apiTypeTriggerPresent: document.querySelector('[data-models-select="api-type"] button[role=combobox]') !== null,
      fieldLabels,
      endpointInputPresent: document.querySelector('[aria-label="接口地址（Base URL）"]') !== null,
    }
  })()`)
  return {
    observed: picked.ok === true && form.dialogPresent === true
      && form.providerValue === 'Anthropic Compatible' && form.endpointInputPresent === true,
    facts: { providerStep: picked, ...form },
  }
})

// --- row: models.discard.open (change the provider, then cancel → discard confirmation) ---
// This walk used to rely on the Anthropic form the previous walk happened to leave open. It now
// opens its own form first, so its result says something about its own trigger and nothing about
// whatever ran before it.
await walk('QDR.P06.settings.models.discard.open', '改供应商后点击取消，出现放弃确认；继续编辑可返回', async () => {
  const opened = await openAddForm()
  if (opened.ok !== true) return { observed: false, facts: { formStep: opened } }
  const defaultProvider = await evaluate(`document.querySelector('[data-models-select="provider"] .settings-models-select-value')?.textContent ?? null`)
  // Change the provider away from the default — that change is what makes the draft dirty.
  const changed = await openFormAndPickProviderSilent('DeepSeek')
  await frame()
  const providerAfter = await evaluate(`document.querySelector('[data-models-select="provider"] .settings-models-select-value')?.textContent ?? null`)
  const cancelClicked = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.settings-modal button')].find(b => (b.textContent ?? '').trim() === '取消')
    if (!btn) return false
    btn.click(); return true
  })()`)
  await frame()
  const discardDialog = await evaluate(`(() => {
    const dialogs = [...document.querySelectorAll('[role=dialog]')]
    const discard = dialogs.find(d => (d.getAttribute('aria-label') ?? '').includes('放弃') || (d.textContent ?? '').includes('放弃'))
    return {
      appeared: discard !== undefined,
      label: discard?.getAttribute('aria-label') ?? null,
      buttons: discard === undefined ? [] : [...discard.querySelectorAll('button')].map(b => (b.textContent ?? '').trim()).filter(Boolean),
    }
  })()`)
  // Leave the product in the "继续编辑" branch so nothing is discarded silently.
  const continued = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('[role=dialog] button')].find(b => (b.textContent ?? '').trim() === '继续编辑')
    if (btn) { btn.click(); return true }
    return false
  })()`)
  await frame()
  const backInForm = await evaluate(`document.querySelector('.settings-modal') !== null`)
  return {
    observed: cancelClicked === true && discardDialog.appeared === true && backInForm === true,
    facts: { defaultProvider, providerChanged: providerAfter !== defaultProvider, providerAfter, changeStep: changed, cancelClicked, ...discardDialog, continuedEditing: continued, backInForm },
  }
})

// Shared reader for the DeepSeek "选择模型" menu. Opening it triggers an asynchronous catalog
// read, so the first frame is a disabled "模型目录读取中…" row; poll until that row resolves.
const readModelMenu = () => evaluate(`(() => {
  const list = document.querySelector('#models-models-options')
  if (list === null) return { open: false }
  const entries = [...list.querySelectorAll('[role=menuitemcheckbox]')].map(node => ({
    text: (node.textContent ?? '').trim(),
    checked: node.getAttribute('aria-checked') === 'true',
    disabled: node.disabled === true,
  }))
  const ignored = new Set(['全选', '模型目录读取中…', '模型目录读取失败'])
  return {
    open: true,
    role: list.getAttribute('role'),
    label: list.getAttribute('aria-label'),
    entries,
    entryCount: entries.filter(entry => !ignored.has(entry.text)).length,
    catalogCount: entries.filter(entry => !ignored.has(entry.text)).length,
    catalogUnavailable: entries.some(entry => entry.text === '模型目录读取失败'),
    catalogLoading: entries.some(entry => entry.text === '模型目录读取中…'),
    selectedBefore: entries.filter(entry => entry.checked).length,
  }
})()`)
const waitModelMenu = async (timeoutMs = 8000) => {
  const end = Date.now() + timeoutMs
  let menu = await readModelMenu()
  while (Date.now() < end && menu.open === true && menu.catalogLoading === true) {
    await new Promise(resolve => setTimeout(resolve, 150))
    menu = await readModelMenu()
  }
  return menu
}

// --- row: models.default (signed-in empty-list state) ---
await walk('QDR.P06.settings.models.default', '进入设置 → 模型，等已配置模型列表读取稳定；空列表是默认态', async () => {
  await closeAnyDialog()
  await waitForModal(false, 'closed-before-default-read')
  // The UI paints the same empty paragraph while the first read is in flight, so the paragraph
  // alone cannot prove "read succeeded with zero routes". Ask the registered route directly and
  // poll until it answers; the row's definition is the empty list, not a loading placeholder.
  let read = { state: null }
  const end = Date.now() + 8000
  while (Date.now() < end && read.state === null) {
    read = await evaluate(`(async () => {
      try {
        const response = await fetch('dsh-app://app/.sage/model-config', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'list' }), cache: 'no-store',
        })
        const body = await response.json()
        return { status: response.status, state: body?.state ?? null, code: body?.code ?? null,
          routeCount: Array.isArray(body?.routes) ? body.routes.length : null }
      } catch (error) { return { status: null, state: null, error: String(error) } }
    })()`)
    if (read.state === null) await new Promise(resolve => setTimeout(resolve, 150))
  }
  const dom = await evaluate(`(() => {
    const pane = document.querySelector('section[aria-label="模型"]')
    const list = pane?.querySelector('ul[aria-label="已配置模型"]')
    const empty = pane?.querySelector('.settings-models-empty')
    return { listRows: list === null ? 0 : list.querySelectorAll('li').length,
      emptyText: empty?.textContent?.trim() ?? null,
      heading: pane?.querySelector('h2')?.textContent ?? null }
  })()`)
  const shot = await screenshotTo(`sage-settings-models-default-signed-in-${metrics.iw}x${metrics.ih}@${metrics.dpr}x.png`)
  const configuredRoutesPresent = (read.routeCount ?? 0) > 0 || dom.listRows > 0
  return {
    observed: signedIn && read.state === 'read' && configuredRoutesPresent === false
      && dom.emptyText === '暂无自定义模型，点击添加模型开始使用',
    facts: { signedIn, read, ...dom, configuredRoutesPresent, screenshot: shot.name },
  }
})

// --- row: models.add.deepseek (signed-in catalog; nothing saved) ---
await walk('QDR.P06.settings.models.add.deepseek', '打开添加表单 → 供应商选 DeepSeek；模型清单来自 catalog，未保存', async () => {
  const opened = await openAddForm()
  if (opened.ok !== true) return { observed: false, facts: { formStep: opened } }
  const picked = await openFormAndPickProviderSilent('DeepSeek')
  if (picked.ok !== true) return { observed: false, facts: { providerStep: picked } }
  const form = await evaluate(`(() => {
    const modal = document.querySelector('.settings-modal')
    return {
      dialogPresent: modal !== null,
      providerValue: modal?.querySelector('[data-models-select="provider"] .settings-models-select-value')?.textContent ?? null,
      typeValue: modal?.querySelector('[data-models-select="type"] .settings-models-select-value')?.textContent ?? null,
      hasModelsTrigger: modal?.querySelector('[data-models-select="models"] button[role=combobox]') !== null,
      apiKeyPresent: modal?.querySelector('input[aria-label="API Key"]') !== null,
    }
  })()`)
  const opener = await openCombobox('[data-models-select="models"]', 'models-models-options')
  if (opener.ok !== true) return { observed: false, facts: { form, opener } }
  const menu = await waitModelMenu()
  if (menu.open !== true || menu.catalogUnavailable === true || menu.catalogCount < 1) {
    return { observed: false, facts: { form, opener, menu, blockedReason: menu.catalogUnavailable ? 'catalog-unavailable' : 'catalog-empty' } }
  }
  // The product currently pre-checks the whole catalog when the menu opens. That is a real product
  // fact, not the observed row state; record it before clearing with the real 全选 control.
  const cleared = menu.selectedBefore > 0
    ? await clickByText('#models-models-options', '全选', 'button')
    : { ok: true, skipped: 'nothing-selected' }
  await frame()
  const after = await evaluate(`(() => {
    const list = document.querySelector('#models-models-options')
    const entries = list === null ? [] : [...list.querySelectorAll('[role=menuitemcheckbox]')]
    return { selectedAfter: entries.filter(node => node.getAttribute('aria-checked') === 'true').length,
      menuOpen: list !== null, dialogStillOpen: document.querySelector('.settings-modal') !== null }
  })()`)
  const shot = await screenshotTo(`sage-settings-models-add-deepseek-model-menu-${metrics.iw}x${metrics.ih}@${metrics.dpr}x.png`)
  // Close the menu, keep the dialog for the next walk to reuse or close.
  await evaluate(`document.querySelector('[data-models-select="models"] button[role=combobox]')?.focus()`)
  await pressKey('Escape', 'Escape', 27)
  await frame()
  return {
    observed: picked.ok === true && form.dialogPresent === true && form.providerValue === 'DeepSeek'
      && form.typeValue === '按量付费' && form.hasModelsTrigger === true && form.apiKeyPresent === true
      && menu.catalogCount > 0 && after.selectedAfter === 0,
    facts: { form, opener, menu, cleared, ...after, screenshot: shot.name },
  }
})

// --- row: models.deepseek.models.open (menu Escape returns to its trigger) ---
await walk('QDR.P06.settings.models.deepseek.models.open', 'DeepSeek 表单打开模型菜单；Escape 关闭并返回触发器', async () => {
  const opened = await openAddForm()
  if (opened.ok !== true) return { observed: false, facts: { formStep: opened } }
  const picked = await openFormAndPickProviderSilent('DeepSeek')
  if (picked.ok !== true) return { observed: false, facts: { providerStep: picked } }
  const opener = await openCombobox('[data-models-select="models"]', 'models-models-options')
  if (opener.ok !== true) return { observed: false, facts: { opener } }
  const menu = await waitModelMenu()
  const shot = await screenshotTo(`sage-settings-models-deepseek-models-open-${metrics.iw}x${metrics.ih}@${metrics.dpr}x.png`)
  await evaluate(`document.querySelector('[data-models-select="models"] button[role=combobox]')?.focus()`)
  await pressKey('Escape', 'Escape', 27)
  await frame()
  const after = await evaluate(`(() => {
    const trigger = document.querySelector('[data-models-select="models"] button[role=combobox]')
    return { menuClosed: document.querySelector('#models-models-options') === null,
      dialogStillOpen: document.querySelector('.settings-modal') !== null,
      focusReturned: trigger !== null && document.activeElement === trigger }
  })()`)
  return {
    observed: picked.ok === true && menu.open === true && menu.entryCount >= 1
      && menu.entries.filter(entry => !['全选', '模型目录读取中…', '模型目录读取失败'].includes(entry.text))
        .every(entry => entry.text.length > 0)
      && after.menuClosed === true && after.dialogStillOpen === true && after.focusReturned === true,
    facts: { picked, opener, menu, ...after, screenshot: shot.name },
  }
})

// --- row: models.entry (reaching the pane at all is the definition) ---
walks.push({
  row: 'QDR.P06.settings.models.entry',
  trigger: '从设置总入口查看「模型」导航项',
  observed: paneFacts.heading === '模型',
  facts: { heading: paneFacts.heading, addButtonPresent: paneFacts.hasAddButton },
})

// Put the product back to a clean pane state before the remaining measurements.
await closeAnyDialog()
await evaluate(`(() => {
  const btn = [...document.querySelectorAll('[role=dialog] button')].find(b => (b.textContent ?? '').trim() === '放弃更改' || (b.textContent ?? '').trim() === '放弃修改')
  if (btn) btn.click()
  return true
})()`)
await frame()
// Return to the desktop so the next capture script can start from the same signed-in instance.
// A missing control is a recorded fact, not a failure: the next script can always relaunch.
const returned = await clickSafe('button[aria-label="返回应用"]')
await frame()
await new Promise(resolve => setTimeout(resolve, 300))
report.returnedToDesktop = returned.ok === true
  && await evaluate(`document.querySelector('#sage-desktop-root')?.dataset.sageDesktopMounted === 'true'`)
report.walks = walks

// ---- 8. the eleven rows and what this run can honestly close ----
// requiresAuth=false: the surface itself is what the row's definition is about.
// requiresAuth=true : the definition is about configured routes; an unsigned run only ever saw
//                     the refusal face, so it is recorded as refusal-state-only, never closed.
const ROW_INTENT = [
  { id: 'QDR.P06.settings.models.entry', requiresAuth: false, needs: 'the entry is a navigation button; reaching the pane is the whole definition' },
  { id: 'QDR.P06.settings.models.default', requiresAuth: true, needs: 'the default view is the empty-list state when no routes are configured; a populated list is a different state' },
  { id: 'QDR.P06.settings.models.add.default', requiresAuth: false, needs: 'the add form opens empty; no request is involved' },
  { id: 'QDR.P06.settings.models.provider.open', requiresAuth: false, needs: 'the provider menu is a local enumeration' },
  { id: 'QDR.P06.settings.models.add.deepseek', requiresAuth: true, needs: 'the DeepSeek card reads the live checklist' },
  { id: 'QDR.P06.settings.models.deepseek.models.open', requiresAuth: true, needs: 'the model list comes from the installed DeepSeek catalog, not saved routes' },
  { id: 'QDR.P06.settings.models.deepseek.type.open', requiresAuth: false, needs: 'the 类型 menu is a local enumeration' },
  { id: 'QDR.P06.settings.models.discard.open', requiresAuth: false, needs: 'the discard confirmation opens over a local draft' },
  { id: 'QDR.P06.settings.models.add.openai-compatible', requiresAuth: false, needs: 'the compatible form opens empty' },
  { id: 'QDR.P06.settings.models.openai-compatible.api-type.open', requiresAuth: false, needs: 'the API-type menu is a local enumeration' },
  { id: 'QDR.P06.settings.models.add.anthropic-compatible', requiresAuth: false, needs: 'the compatible form opens empty' },
]
const walkByRow = new Map(report.walks.map(walk => [walk.row, walk]))
report.rows = ROW_INTENT.map(intent => {
  const walk = walkByRow.get(intent.id)
  const walked = walk !== undefined && walk.observed === true
  return {
    ...intent,
    // Two independent preconditions, and BOTH must hold. The first draft collapsed them into the
    // auth question alone and so claimed eight rows were closable when their triggers had never
    // been executed. ADR-0383 D1.2 asks for the row's own trigger; a page visit is not it.
    triggerObserved: walk === undefined ? null : walk.observed === true,
    closableThisRun: signedIn ? walked : (intent.requiresAuth === false && walked),
    reason: signedIn
      ? walked ? 'signed in and the trigger was walked' : 'signed in, but this row\'s trigger was not walked'
      : intent.requiresAuth
        ? 'unsigned run: the definition needs configured-route data, which this run never reached — recorded as refusal-state-only'
        : walked
          ? 'unsigned run: this row\'s own trigger was walked and observed'
          : 'unsigned run: this row\'s trigger was NOT walked — a page visit does not stand in for it (ADR-0383 D1.2)',
  }
})
const walkedCount = report.rows.filter(row => row.triggerObserved === true).length
const closableCount = report.rows.filter(row => row.closableThisRun === true).length
report.walkCoverage = { walked: walkedCount, total: report.rows.length, closable: closableCount }
report.authNote = signedIn
  ? `signed in (auth=${report.auth.auth}); ${walkedCount} of ${report.rows.length} row intents have an observed walk; ${closableCount} are closable from this run. Rows without an observed walk were not closed.`
  : `signed out (auth=${report.auth.auth}); ${walkedCount} of ${report.rows.length} row intents have an observed walk; ${closableCount} are closable without an identity. The rest were only seen in their refusal face and must not be closed from this run.`
if (signedIn) {
  // A signed-in run is the only one that can close all eleven rows, so it must actually walk all
  // eleven. The old note claimed this unconditionally; a missing walk would have been silent.
  report.assertions.push({
    id: 'row-intent-walk-coverage',
    ok: report.rows.every(row => row.triggerObserved === true),
    detail: `${walkedCount}/${report.rows.length} walked; missing: ${report.rows
      .filter(row => row.triggerObserved !== true).map(row => row.id).join(', ') || 'none'}`,
  })
}

// The closable claim must be backed by a walk that ran and observed. A row marked closable with no
// observed walk is exactly the defect this revision exists to prevent, so it is asserted, not
// merely reported.
report.assertions.push({
  id: 'every-closable-row-was-walked',
  ok: report.rows.every(row => row.closableThisRun !== true || row.triggerObserved === true),
  detail: report.rows
    .filter(row => row.closableThisRun === true && row.triggerObserved !== true)
    .map(row => row.id).join(', ') || 'all closable rows have an observed walk',
})
const failed = report.assertions.filter(assertion => assertion.ok !== true)
writeFileSync(join(OUT, 'models-visual-result.json'), `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 })
console.log(`capture-models-visual: ${report.assertions.length - failed.length}/${report.assertions.length} assertions passed`)
console.log(`capture-models-visual: auth=${report.auth.auth}; closable rows ${report.rows.filter(row => row.closableThisRun).length}/${report.rows.length}`)
console.log(`capture-models-visual: wrote ${join(OUT, 'models-visual-result.json')}`)
if (failed.length > 0) {
  for (const assertion of failed) console.error(`  FAIL ${assertion.id}: ${assertion.detail}`)
  process.exit(2)
}
process.exit(0)
