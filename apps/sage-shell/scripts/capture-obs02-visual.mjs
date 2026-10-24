#!/usr/bin/env node
/**
 * capture-obs02-visual.mjs —— OBS02 知识中心/Repo Wiki 的 EA + VA 读数
 *
 * 范围（2026-10-25 降级批）：knowledge.entry / knowledge.empty / knowledge.create.open。
 * 其余 9 行依赖至少一个工作区。dev 实例的 POST /.sage/workspace/adopt 返回
 * workspace-authority-unavailable，所以本脚本只记录它们的依赖事实，不伪造工作区。
 *
 * 用法：
 *   node apps/sage-shell/scripts/capture-obs02-visual.mjs --precheck --require-login 60
 *   node apps/sage-shell/scripts/capture-obs02-visual.mjs --port 9222 --inspect-port 9229 --require-login 60
 *   ... --no-restart
 *
 * 退出码：0 = 3 行读数与重启检查成立；2 = 读数取得但断言不成立；1 = 仪器错误（不写结果）。
 */
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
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
const OUT = value('--out', join(SAGE_ROOT, 'assets', 'sage-reference', 'screenshots', '2026-10-25-obs02'))
const RESULT = value('--result', join(SAGE_ROOT, 'docs', 'notes', 'implemented', 'surface', 'evidence', '2026-10-25-obs02-acceptance-result.json'))
const REQUIRE_LOGIN_SECONDS = Number(value('--require-login', '0'))
const PRECHECK = flag('--precheck')
const NO_RESTART = flag('--no-restart')
const REQUESTED_CONTENT = { width: 1270, height: 919 }

mkdirSync(OUT, { recursive: true })
mkdirSync(join(RESULT, '..'), { recursive: true })

const fail = (message) => { console.error(`capture-obs02-visual: ${message}`); process.exit(2) }
const instrumentError = (message) => { console.error(`capture-obs02-visual: ${message}`); process.exit(1) }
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
  kind: 'sage.obs02-acceptance.v1',
  recordedBy: 'apps/sage-shell/scripts/capture-obs02-visual.mjs',
  capturedAt: null,
  port: Number(PORT),
  devRoot: join(homedir(), 'Library', 'Application Support', 'Sage Dev'),
  main: mainFacts,
  build: null,
  auth: null,
  precheck: null,
  window: null,
  rows: [],
  va: {},
  workspaceDependent: null,
  restart: { performed: false, before: null, after: null },
  screenshots: [],
  assertions: [],
  notices: [],
}
report.capturedAt = await evaluate('new Date().toISOString()')
report.build = await evaluate(`(() => ({
  href: location.href,
  userAgent: navigator.userAgent,
  scripts: performance.getEntriesByType('resource')
    .filter(entry => /\\.js(\\?|$)/.test(entry.name)).map(entry => entry.name).slice(0, 8),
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
let signedIn = report.auth.auth === 'signed-in'
if (!signedIn && Number.isFinite(REQUIRE_LOGIN_SECONDS) && REQUIRE_LOGIN_SECONDS > 0) {
  console.log(`capture-obs02-visual: waiting up to ${REQUIRE_LOGIN_SECONDS}s for a signed-in session…`)
  const end = Date.now() + REQUIRE_LOGIN_SECONDS * 1000
  while (Date.now() < end) {
    await sleep(1000)
    report.auth = await readAuth()
    if (report.auth.auth === 'signed-in') { signedIn = true; break }
  }
  if (!signedIn) instrumentError(`--require-login: no signed-in session after ${REQUIRE_LOGIN_SECONDS}s (last auth=${report.auth.auth})`)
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

// ---- 2. knowledge page ----
const readState = () => evaluate(`(async () => {
  try {
    const response = await fetch('dsh-app://app/.sage/state', { cache: 'no-store' })
    return await response.json()
  } catch (error) { return { error: String(error) } }
})()`)
const readKnowledge = async () => {
  const state = await readState()
  const knowledge = state?.readout?.knowledge ?? null
  const workspaces = state?.workspaces ?? null
  return {
    knowledge: knowledge === null ? null : {
      state: knowledge.state ?? null,
      bases: Array.isArray(knowledge.bases) ? knowledge.bases.length : null,
      projects: Array.isArray(knowledge.repoWiki?.projects) ? knowledge.repoWiki.projects.length : null,
    },
    workspaces: workspaces === null ? null : {
      state: workspaces.state ?? null,
      entries: Array.isArray(workspaces.entries) ? workspaces.entries.length : null,
    },
  }
}
const openKnowledge = async () => {
  const already = await evaluate(`document.querySelector('section[aria-label="知识中心"]') !== null`)
  if (!already) await click('button[aria-label="知识中心"]')
  await waitFor(`document.querySelector('section[aria-label="知识中心"]') !== null`, 'knowledge page')
  await frame()
}
await openKnowledge()
const precheck = await readKnowledge()
const domBase = await evaluate(`(() => {
  const pane = document.querySelector('section[aria-label="知识中心"]')
  return {
    heading: pane?.querySelector('h1')?.textContent ?? null,
    tabs: [...(pane?.querySelectorAll('[role=tab]') ?? [])].map(node => ({ label: node.getAttribute('aria-label'), selected: node.getAttribute('aria-selected') })),
    hasRefresh: pane?.querySelector('button[aria-label="刷新"]') !== null,
    hasFeedback: pane?.querySelector('button[aria-label="问题反馈"]') !== null,
    hasSearch: pane?.querySelector('input[aria-label="搜索知识库"]') !== null,
    hasFilter: pane?.querySelector('button[aria-label="全部工作区"]') !== null,
    hasCreate: pane?.querySelector('button[aria-label="创建知识库"]') !== null,
    emptyText: [...(pane?.querySelectorAll('.page-note') ?? [])].map(node => (node.textContent ?? '').trim()).find(text => text.includes('暂无知识库')) ?? null,
    unavailableText: [...(pane?.querySelectorAll('.page-note') ?? [])].map(node => (node.textContent ?? '').trim()).find(text => text.includes('知识库服务未接通')) ?? null,
  }
})()`)
report.precheck = { ...precheck, dom: domBase }
report.workspaceDependent = {
  workspaces: precheck.workspaces?.entries ?? null,
  repoWikiProjects: precheck.knowledge?.projects ?? null,
  blockedRows: precheck.workspaces?.entries === 0 ? [
    'QDR.OBS02.knowledge.workspace-filter.open',
    'QDR.OBS02.repo-wiki.default', 'QDR.OBS02.repo-wiki.list', 'QDR.OBS02.repo-wiki.setup',
    'QDR.OBS02.repo-wiki.search.empty', 'QDR.OBS02.knowledge.create.workspace',
    'QDR.OBS02.knowledge.create.ready', 'QDR.OBS02.repo-wiki.knowledge-cards',
    'QDR.OBS02.repo-wiki.knowledge-cards.wide',
  ] : [],
  reason: precheck.workspaces?.entries === 0
    ? 'dev workspace store is empty and POST /.sage/workspace/adopt answers workspace-authority-unavailable; workspace-dependent rows were not observed'
    : null,
}
await screenshotTo(`sage-obs02-knowledge-empty-${metrics.iw}x${metrics.ih}@${metrics.dpr}x.png`)

if (PRECHECK) {
  writeFileSync(RESULT, `${JSON.stringify(report, null, 2)}\n`)
  console.log(`capture-obs02-visual: precheck auth=${report.auth.auth} bases=${precheck.knowledge?.bases} workspaces=${precheck.workspaces?.entries}`)
  console.log(`capture-obs02-visual: wrote ${RESULT}`)
  process.exit(0)
}

// ---- 3. row: knowledge.entry ----
{
  const entryFacts = await evaluate(`(() => {
    const pane = document.querySelector('section[aria-label="知识中心"]')
    const rect = pane.getBoundingClientRect()
    return { heading: pane.querySelector('h1')?.textContent ?? null,
      rect: { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) },
      tabs: [...pane.querySelectorAll('[role=tab]')].map(node => node.getAttribute('aria-label')),
      hasRefresh: pane.querySelector('button[aria-label="刷新"]') !== null,
      hasCreate: pane.querySelector('button[aria-label="创建知识库"]') !== null }
  })()`)
  await click('button[aria-label="刷新"]')
  await frame()
  const refusal = await evaluate(`(() => {
    const notes = [...document.querySelectorAll('section[aria-label="知识中心"] .page-note[role=status]')]
    return notes.map(node => (node.textContent ?? '').trim()).find(text => text.includes('知识库刷新尚未接通')) ?? null
  })()`)
  report.rows.push({
    id: 'QDR.OBS02.knowledge.entry',
    input: { observed: true, via: 'real click on sidebar 知识中心' },
    result: { observed: entryFacts.heading === '知识中心' && entryFacts.tabs.length === 2, facts: entryFacts },
    refusal: { observed: refusal !== null, text: refusal },
    restart: null,
  })
  report.assertions.push({ id: 'knowledge-entry-observed', ok: entryFacts.heading === '知识中心' && entryFacts.tabs.includes('知识库') && entryFacts.tabs.includes('Repo Wiki'), detail: JSON.stringify(entryFacts.tabs) })
  report.assertions.push({ id: 'knowledge-entry-refresh-refusal', ok: refusal !== null && refusal.includes('knowledge-store-unavailable'), detail: String(refusal) })
}

// ---- 4. row: knowledge.empty ----
{
  const slot = await readKnowledge()
  const empty = await evaluate(`(() => {
    const pane = document.querySelector('section[aria-label="知识中心"]')
    const notes = [...pane.querySelectorAll('.page-note')].map(node => (node.textContent ?? '').trim())
    return { emptyText: notes.find(text => text.includes('暂无知识库')) ?? null,
      unavailableText: notes.find(text => text.includes('知识库服务未接通')) ?? null }
  })()`)
  report.rows.push({
    id: 'QDR.OBS02.knowledge.empty',
    input: { observed: true, via: 'enter 知识中心 and wait for the state read' },
    result: { observed: slot.knowledge?.state === 'read' && slot.knowledge?.bases === 0 && empty.emptyText === '暂无知识库', facts: { slot, ...empty } },
    refusal: { observed: empty.unavailableText === null, text: 'empty phrase is distinct from the unavailable note' },
    restart: null,
  })
  report.assertions.push({ id: 'knowledge-empty-is-read-zero', ok: slot.knowledge?.state === 'read' && slot.knowledge?.bases === 0, detail: JSON.stringify(slot.knowledge) })
  report.assertions.push({ id: 'knowledge-empty-text-distinct', ok: empty.emptyText === '暂无知识库' && empty.unavailableText === null, detail: JSON.stringify(empty) })
}

// ---- 5. row: knowledge.create.open ----
{
  await click('button[aria-label="创建知识库"]')
  await waitFor(`document.querySelector('[role=dialog][aria-label="创建知识库"]') !== null`, 'create dialog')
  await frame()
  const dialog = await evaluate(`(() => {
    const node = document.querySelector('[role=dialog][aria-label="创建知识库"]')
    const input = node?.querySelector('input[aria-label="知识库名称"]')
    const create = node?.querySelector('button[aria-label="创建"]')
    return {
      present: node !== null,
      placeholder: input?.getAttribute('placeholder') ?? null,
      counter: [...(node?.querySelectorAll('.page-note') ?? [])].map(item => (item.textContent ?? '').trim()).find(text => /^\\d+\\/50$/.test(text)) ?? null,
      radios: [...(node?.querySelectorAll('input[type=radio]') ?? [])].map(item => item.getAttribute('aria-label')),
      createDisabled: create === null ? null : create.disabled === true,
      hasCancel: node?.querySelector('button[aria-label="取消"]') !== null,
      hasClose: node?.querySelector('button[aria-label="关闭"]') !== null,
    }
  })()`)
  await screenshotTo(`sage-obs02-create-dialog-${metrics.iw}x${metrics.ih}@${metrics.dpr}x.png`)
  // Escape is not wired on this dialog (no onKeyDown). Record that fact before closing with 取消.
  await evaluate(`document.querySelector('input[aria-label="知识库名称"]')?.focus()`)
  await pressKey('Escape', 'Escape', 27)
  await frame()
  const escapeCloses = await evaluate(`document.querySelector('[role=dialog][aria-label="创建知识库"]') === null`)
  await click('button[aria-label="取消"]')
  await frame()
  const closed = await evaluate(`document.querySelector('[role=dialog][aria-label="创建知识库"]') === null`)
  report.rows.push({
    id: 'QDR.OBS02.knowledge.create.open',
    input: { observed: true, via: 'real click on 创建知识库' },
    result: { observed: dialog.present && dialog.placeholder === '例如：工程手册' && dialog.createDisabled === true, facts: dialog },
    refusal: { observed: dialog.createDisabled === true, text: 'empty name keeps 创建 disabled' },
    restart: null,
    uiGaps: { escapeCloses, cancelCloses: closed },
  })
  report.assertions.push({ id: 'knowledge-create-dialog-observed', ok: dialog.present && dialog.placeholder === '例如：工程手册' && dialog.createDisabled === true, detail: JSON.stringify(dialog) })
  report.assertions.push({ id: 'knowledge-create-cancel-closes', ok: closed === true, detail: `closed=${closed}` })
  report.notices.push({ item: 'create dialog Escape', reading: `escapeCloses=${escapeCloses}; the dialog has no Escape handler (observed source: no onKeyDown on the dialog).`, judgment: 'VA keyboard boundary for owner review; cancel and close remain operable.' })
  report.notices.push({ item: 'create dialog focus return', reading: 'after 取消 the dialog unmounts; no explicit focus-return to the 创建知识库 trigger was observed.', judgment: 'VA focus boundary for owner review.' })
}

// ---- 6. VA: layout / theme / density / focus / keyboard / 320 / AX ----
{
  const theme = await evaluate(`(() => {
    const root = document.documentElement
    const pane = document.querySelector('section[aria-label="知识中心"]')
    const rect = pane.getBoundingClientRect()
    return {
      requested: root.getAttribute('data-sage-theme-requested'),
      effective: root.getAttribute('data-sage-theme-effective'),
      density: root.getAttribute('data-sage-density'),
      bodyBackground: getComputedStyle(document.body).backgroundColor,
      paneRect: { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) },
      htmlScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      controls: [...pane.querySelectorAll('button, input, select, [role=tab]')].map(node => {
        const box = node.getBoundingClientRect()
        return { label: node.getAttribute('aria-label') ?? (node.textContent ?? '').trim().slice(0, 20), tag: node.tagName.toLowerCase(),
          rect: { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) },
          inside: box.x >= rect.x - 1 && box.right <= rect.right + 1 }
      }),
    }
  })()`)
  // Focus walk from a control INSIDE the pane. Starting from the heading (or the document body)
  // spent the whole walk in the sidebar before reaching the page, which measured the sidebar's
  // order and reported zero in-pane stops while the pane itself was fine.
  const focusArmed = await evaluate(`(() => {
    const first = document.querySelector('section[aria-label="知识中心"] button[aria-label="刷新"]')
    if (first === null) return false
    first.focus()
    return document.activeElement === first
  })()`)
  const focusOrder = []
  for (let step = 0; step < 16; step += 1) {
    await pressKey('Tab', 'Tab', 9)
    await frame()
    const focused = await evaluate(`(() => {
      const node = document.activeElement
      if (node === null || node === document.body) return null
      const pane = document.querySelector('section[aria-label="知识中心"]')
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
  // 320px reflow.
  await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: metrics.dpr, mobile: false })
  await frame()
  const reflow = await evaluate(`(() => {
    const pane = document.querySelector('section[aria-label="知识中心"]')
    const rect = pane.getBoundingClientRect()
    return { innerWidth, htmlScrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth,
      paneRect: { x: Math.round(rect.x), width: Math.round(rect.width), right: Math.round(rect.right) },
      controlsOverflowing: [...pane.querySelectorAll('button, input, select')].filter(node => node.getBoundingClientRect().right > 321)
        .map(node => node.getAttribute('aria-label') ?? (node.textContent ?? '').trim().slice(0, 20)) }
  })()`)
  report.screenshots.push(await screenshotTo('sage-obs02-knowledge-320.png'))
  await pageSocket.send('Emulation.clearDeviceMetricsOverride')
  await frame()
  // AX tree roles.
  const ax = await pageSocket.send('Accessibility.getFullAXTree')
  const axRoles = (ax.nodes ?? []).filter(node => node.role?.value !== undefined).map(node => node.role.value)
  report.va = {
    layout: { paneRect: theme.paneRect, htmlScrollWidth: theme.htmlScrollWidth, bodyScrollWidth: theme.bodyScrollWidth, controlCount: theme.controls.length,
      controlsInside: theme.controls.every(control => control.inside) },
    theme: { requested: theme.requested, effective: theme.effective, bodyBackground: theme.bodyBackground },
    density: { value: theme.density },
    focus: { armed: focusArmed, order: focusOrder, inPane: paneStops, leftPaneAt: focusOrder.findIndex(stop => stop.inPane !== true) },
    keyboard: { source: 'Tab walk + create dialog Escape/cancel readings above' },
    reflow,
    accessibility: { axNodeCount: (ax.nodes ?? []).length, roles: [...new Set(axRoles)].slice(0, 20), paneControls: theme.controls.map(control => control.label) },
  }
  report.assertions.push({ id: 'no-horizontal-overflow-at-1270', ok: theme.htmlScrollWidth <= metrics.iw + 1 && theme.bodyScrollWidth <= metrics.iw + 1, detail: `html=${theme.htmlScrollWidth} body=${theme.bodyScrollWidth} iw=${metrics.iw}` })
  report.assertions.push({ id: 'all-controls-inside-pane', ok: theme.controls.every(control => control.inside), detail: theme.controls.filter(control => !control.inside).map(control => control.label).join(', ') || 'all inside' })
  report.assertions.push({ id: 'focus-probe-was-armed', ok: focusArmed === true, detail: `refresh control focused before the walk: ${focusArmed}` })
  report.assertions.push({ id: 'focus-order-not-empty', ok: paneStops.length > 0, detail: `${paneStops.length} in-pane stops` })
  report.assertions.push({ id: '320-no-horizontal-overflow', ok: reflow.htmlScrollWidth <= 321 && reflow.bodyScrollWidth <= 321, detail: `html=${reflow.htmlScrollWidth} body=${reflow.bodyScrollWidth}` })
}

// ---- 7. restart: the fresh process must not paint a stale knowledge state ----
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
  report.restart.before = { auth: report.auth, knowledge: precheck.knowledge, workspaces: precheck.workspaces }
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
  report.auth = await readAuth()
  await openKnowledge()
  const afterState = await readKnowledge()
  const afterDom = await evaluate(`(() => {
    const pane = document.querySelector('section[aria-label="知识中心"]')
    const notes = [...(pane?.querySelectorAll('.page-note') ?? [])].map(node => (node.textContent ?? '').trim())
    return { heading: pane?.querySelector('h1')?.textContent ?? null,
      emptyText: notes.find(text => text.includes('暂无知识库')) ?? null,
      unavailableText: notes.find(text => text.includes('知识库服务未接通')) ?? null,
      globalNotice: (document.querySelector('[role=status]')?.textContent ?? '').trim().slice(0, 200) }
  })()`)
  report.restart.after = { auth: report.auth, knowledge: afterState.knowledge, workspaces: afterState.workspaces, dom: afterDom }
  report.screenshots.push(await screenshotTo('sage-obs02-knowledge-after-restart.png'))
  report.restart.performed = true
  report.assertions.push({
    id: 'restart-keeps-knowledge-page-honest',
    ok: afterDom.heading === '知识中心'
      && (afterState.knowledge?.state === 'read' ? afterDom.emptyText === '暂无知识库' : afterDom.unavailableText !== null),
    detail: JSON.stringify({ auth: report.auth.auth, knowledge: afterState.knowledge, dom: afterDom }),
  })
}

// ---- 8. rows summary ----
const rowById = new Map(report.rows.map(row => [row.id, row]))
const expected = ['QDR.OBS02.knowledge.entry', 'QDR.OBS02.knowledge.empty', 'QDR.OBS02.knowledge.create.open']
report.rows = expected.map(id => rowById.get(id)).filter(Boolean).map(row => ({
  ...row,
  satisfiable: row.input.observed === true && row.result.observed === true,
}))
report.assertions.push({
  id: 'three-rows-observed',
  ok: report.rows.length === 3 && report.rows.every(row => row.satisfiable === true),
  detail: report.rows.map(row => `${row.id}:${row.satisfiable}`).join(', '),
})
report.passed = report.assertions.every(assertion => assertion.ok === true)
report.finishedAt = await evaluate('new Date().toISOString()')
writeFileSync(RESULT, `${JSON.stringify(report, null, 2)}\n`)
console.log(`capture-obs02-visual: ${report.assertions.filter(a => a.ok).length}/${report.assertions.length} assertions passed`)
console.log(`capture-obs02-visual: auth=${report.auth.auth}; rows=${report.rows.filter(row => row.satisfiable).length}/${report.rows.length}; restart=${report.restart.performed}`)
console.log(`capture-obs02-visual: wrote ${RESULT}`)
if (report.passed !== true) {
  for (const assertion of report.assertions.filter(a => a.ok !== true)) console.error(`  FAIL ${assertion.id}: ${assertion.detail}`)
  process.exit(2)
}
process.exit(0)
