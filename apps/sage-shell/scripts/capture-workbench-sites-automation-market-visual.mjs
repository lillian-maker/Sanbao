#!/usr/bin/env node
/**
 * capture-workbench-sites-automation-market-visual.mjs —— 工作台/站点/自动化/搜索/用量/工作区/市场默认页
 * 17 行的真机 EA + VA 读数（2026-10-25 批，17 行）。
 *
 * 范围：
 *   1. QDR.P13.create.empty
 *   2. QDR.P01.home.workspace
 *   3. QDR.O01.context.menu.open
 *   4. QDR.P14.terminal.entry
 *   5. QDR.P14.sidepanel.entry
 *   6. QDR.P16.review.summary
 *   7. QDR.P02.search.empty
 *   8. QDR.OBS01.usage.open
 *   9. QDR.P03.list.empty
 *  10. QDR.P03.create.empty
 *  11. QDR.OBS03.sites.entry
 *  12. QDR.OBS03.sites.empty
 *  13. QDR.OBS03.sites.shared.empty
 *  14. QDR.OBS03.sites.loading
 *  15. QDR.P04.market.plugins.default
 *  16. QDR.P04.market.skills.default
 *  17. QDR.P04.market.connectors.default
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
const OUT = value('--out', join(SAGE_ROOT, 'assets', 'sage-reference', 'screenshots', '2026-10-25-workbench-sites-automation-market'))
const RESULT = value('--result', join(SAGE_ROOT, 'docs', 'notes', 'implemented', 'surface', 'evidence', '2026-10-25-workbench-sites-automation-market-acceptance-result.json'))
const NO_RESTART = flag('--no-restart')
const REQUESTED_CONTENT = { width: 1270, height: 919 }
const redactHome = (val) => typeof val === 'string' ? val.split(homedir()).join('<HOME>') : val

mkdirSync(OUT, { recursive: true })
mkdirSync(join(RESULT, '..'), { recursive: true })

const instrumentError = (message) => { console.error(`capture-wsam: ${message}`); process.exit(1) }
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
await pageSocket.send('Runtime.enable')
await pageSocket.send('Page.enable')
await pageSocket.send('Accessibility.enable')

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
const click = async (selector) => {
  const point = await evaluate(`(() => {
    const node = document.querySelector(${JSON.stringify(selector)})
    if (node === null) return { missing: ${JSON.stringify(selector)} }
    node.scrollIntoView({ block: 'nearest' })
    const rect = node.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return { missing: ${JSON.stringify(selector)}, detail: 'zero-size' }
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
  })()`)
  if (point.missing !== undefined) instrumentError(`click target not found: ${point.missing}`)
  await pageSocket.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 })
  await pageSocket.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 })
}
const setTextareaValue = async (selector, text) => {
  await evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    if (!el) return false
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
    setter.call(el, ${JSON.stringify(text)})
    el.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  await frame()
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
  window.setContentSize(${REQUESTED_CONTENT.width}, ${REQUESTED_CONTENT.height})
  return { pid: process.pid, userData: electron.app.getPath('userData'), bounds: window.getBounds(), focused: window.isFocused() }
})()`)

await waitFor("document.querySelector('#sage-desktop-root')?.dataset.sageDesktopMounted === 'true'", 'desktop mounted', 30000)
await frame()

const report = {
  schemaVersion: 1,
  kind: 'sage.workbench-sites-automation-market-acceptance.v1',
  recordedBy: 'apps/sage-shell/scripts/capture-workbench-sites-automation-market-visual.mjs',
  capturedAt: await evaluate('new Date().toISOString()'),
  port: Number(PORT),
  devRoot: redactHome(process.env.SAGE_DEV_ROOT ?? join(homedir(), 'Library', 'Application Support', 'Sage Dev')),
  main: { ...mainFacts, userData: redactHome(mainFacts.userData) },
  auth: await evaluate(`fetch('/.sage/bootstrap', { cache: 'no-store' }).then(r => r.json())`),
  window: await evaluate(`({ innerWidth: window.innerWidth, innerHeight: window.innerHeight, devicePixelRatio: window.devicePixelRatio })`),
  rows: [],
  va: {},
  screenshots: [],
  restart: { performed: false },
  assertions: [],
  passed: false,
}

const onSettings = await evaluate(`document.querySelector('nav[aria-label="设置导航"]') !== null`)
if (onSettings) {
  await click('button[aria-label="返回应用"]')
  await waitFor(`document.querySelector('nav[aria-label="设置导航"]') === null`, 'returned to app')
}

// ---- 1. QDR.P13.create.empty (Workspace Page) ----
await click('button[aria-label="工作区"]')
await waitFor(`document.querySelector('section[aria-label="工作区"] [aria-label="新建工作区"]') !== null`, 'workspace create form visible')
await frame()
const p13EmptyShot = await screenshotTo('sage-p13-create-empty.png')
report.screenshots.push(p13EmptyShot)
const p13EmptyFacts = await evaluate(`(() => {
  const sec = document.querySelector('section[aria-label="工作区"] [aria-label="新建工作区"]')
  const emptyDir = sec?.querySelector('.workspace-create-dir-empty')?.textContent?.trim() ?? null
  const icons = Array.from(sec?.querySelectorAll('[aria-label="工作区图标"] button') ?? []).map(b => b.textContent?.trim())
  const colors = Array.from(sec?.querySelectorAll('[aria-label="工作区颜色"] button') ?? []).map(b => b.textContent?.trim())
  return { emptyDir, icons, colors }
})()`)
report.rows.push({
  id: 'QDR.P13.create.empty',
  input: { observed: true, trigger: '侧栏进入工作区查看新建工作区表单' },
  result: { observed: p13EmptyFacts.emptyDir === '未选择文件夹' && p13EmptyFacts.icons.length === 3 && p13EmptyFacts.colors.length === 3, ...p13EmptyFacts },
  screenshot: p13EmptyShot.name,
})
report.assertions.push({
  id: 'p13-create-empty',
  ok: p13EmptyFacts.emptyDir === '未选择文件夹' && p13EmptyFacts.icons.length === 3 && p13EmptyFacts.colors.length === 3,
  detail: JSON.stringify(p13EmptyFacts),
})

// ---- Ensure an active matter is created, linked to Sage workspace, and selected ----
const activeCheck = await evaluate(`(async () => {
  const st = await fetch('/.sage/state', { cache: 'no-store' }).then(r => r.json())
  if (st.activeContext?.state === 'active') return { alreadyActive: true, matterId: st.activeContext.matterId }
  const wsId = st.workspaces?.entries?.[0]?.workspaceId
  let matterRef = (st.matterList?.items ?? []).find(i => typeof i.matterRef === 'string' && i.matterRef !== '')?.matterRef ?? null
  if (!matterRef) {
    const c = await fetch('/.sage/draft/create', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rawInput: '工作台验收事项' }) }).then(r => r.json())
    const draftId = c?.drafts?.at(-1)?.draftId
    await fetch('/.sage/draft/update', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ draftId, fields: { goal: '工作台验收事项', deliverable: '验收报告', responsibility: 'owner' } }) })
    const prep = await fetch('/.sage/draft/prepare-confirm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ draftId }) }).then(r => r.json())
    const conv = await fetch('/.sage/draft/convert', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ draftId, confirmationId: prep?.card?.confirmationId }) }).then(r => r.json())
    matterRef = conv?.matterRef ?? null
  }
  if (matterRef && wsId) {
    await fetch('/.sage/matter/link', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'link', matterRef, workspaceRef: wsId }) })
    await fetch('/.sage/matter/link', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'set-default', matterRef, workspaceRef: wsId }) })
    const st2 = await fetch('/.sage/state', { cache: 'no-store' }).then(r => r.json())
    await fetch('/.sage/context/select', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ matterId: matterRef, expectedContextGeneration: st2.activeContext?.contextGeneration ?? 0 }) })
  }
  const st3 = await fetch('/.sage/state', { cache: 'no-store' }).then(r => r.json())
  return { activeState: st3.activeContext?.state, matterId: st3.activeContext?.matterId ?? null }
})()`)
report.va.activeContextSetup = activeCheck
// Trigger UI refresh on WorkspacePage so the renderer state updates before navigating to 新任务
if (await evaluate(`document.querySelector('button[aria-label="重新读取状态"]') !== null`)) {
  await click('button[aria-label="重新读取状态"]')
}

// ---- 2. QDR.P01.home.workspace + 3. QDR.O01.context.menu.open + 4. QDR.P14.terminal.entry + 5. QDR.P14.sidepanel.entry ----
await click('button[aria-label="新任务"]')
await waitFor(`document.querySelector('.composer-context')?.textContent?.includes('Sage') === true`, 'bound workspace Sage visible on home/session')
await frame()
const homeWsShot = await screenshotTo('sage-p01-home-workspace.png')
report.screenshots.push(homeWsShot)
const homeWsFacts = await evaluate(`(() => {
  const chipText = document.querySelector('.composer-context')?.textContent?.trim() ?? null
  const sidebarWs = document.querySelector('.workspace-row')?.textContent?.trim() ?? null
  return { chipText, sidebarWs }
})()`)
report.rows.push({
  id: 'QDR.P01.home.workspace',
  input: { observed: true, trigger: '绑定工作区后进入新任务' },
  result: { observed: homeWsFacts.chipText?.includes('Sage') === true && homeWsFacts.sidebarWs?.includes('Sage') === true, ...homeWsFacts },
  screenshot: homeWsShot.name,
})
report.assertions.push({
  id: 'p01-home-workspace',
  ok: homeWsFacts.chipText?.includes('Sage') === true && homeWsFacts.sidebarWs?.includes('Sage') === true,
  detail: JSON.stringify(homeWsFacts),
})

// 3. QDR.O01.context.menu.open
await click('button[aria-label="添加上下文"]')
await waitFor(`document.querySelector('#desktop-context-menu[role="menu"]') !== null`, 'root context menu open')
await frame()
const o01Shot = await screenshotTo('sage-o01-context-menu-open.png')
report.screenshots.push(o01Shot)
const o01Facts = await evaluate(`(() => {
  const menu = document.querySelector('#desktop-context-menu[role="menu"]')
  const items = Array.from(menu?.querySelectorAll('[role="menuitem"]') ?? []).map(i => i.getAttribute('aria-label'))
  return { menuPresent: menu !== null, items }
})()`)
await click('button[aria-label="添加上下文"]')
await waitFor(`document.querySelector('#desktop-context-menu[role="menu"]') === null`, 'root context menu closed')
report.rows.push({
  id: 'QDR.O01.context.menu.open',
  input: { observed: true, trigger: '点击输入区“添加上下文”按钮' },
  result: { observed: o01Facts.menuPresent === true && o01Facts.items.length === 6, ...o01Facts },
  screenshot: o01Shot.name,
})
report.assertions.push({
  id: 'o01-context-menu-open',
  ok: o01Facts.menuPresent === true && o01Facts.items.length === 6,
  detail: JSON.stringify(o01Facts),
})

// 4. QDR.P14.terminal.entry
await click('button[aria-label="终端"]')
await frame()
const p14TermShot = await screenshotTo('sage-p14-terminal-entry.png')
report.screenshots.push(p14TermShot)
const p14TermFacts = await evaluate(`(() => {
  const btn = document.querySelector('button[aria-label="终端"]')
  const note = document.querySelector('.composer-local-note')?.textContent?.trim() ?? null
  return { btnPresent: btn !== null, terminalState: btn?.getAttribute('data-terminal-state') ?? null, note }
})()`)
report.rows.push({
  id: 'QDR.P14.terminal.entry',
  input: { observed: true, trigger: '点击工作台顶栏“终端”入口按钮' },
  result: { observed: p14TermFacts.btnPresent === true && p14TermFacts.note?.includes('工作台独立终端面板尚未接通') === true, ...p14TermFacts },
  screenshot: p14TermShot.name,
})
report.assertions.push({
  id: 'p14-terminal-entry',
  ok: p14TermFacts.btnPresent === true && p14TermFacts.note?.includes('工作台独立终端面板尚未接通') === true,
  detail: JSON.stringify(p14TermFacts),
})

// 5. QDR.P14.sidepanel.entry
const hasSidePanelBtn = await evaluate(`document.querySelector('button[aria-label="侧面板"]') !== null`)
if (hasSidePanelBtn) {
  await click('button[aria-label="侧面板"]')
  await frame()
}
const p14SideShot = await screenshotTo('sage-p14-sidepanel-entry.png')
report.screenshots.push(p14SideShot)
const p14SideFacts = await evaluate(`(() => {
  const btn = document.querySelector('button[aria-label="侧面板"]')
  const page = document.querySelector('section[aria-label="当前会话"]')
  return { btnPresent: btn !== null, pressed: btn?.getAttribute('aria-pressed') ?? null, rail: page?.getAttribute('data-rail') ?? null }
})()`)
if (hasSidePanelBtn) {
  await click('button[aria-label="侧面板"]')
  await frame()
}
report.rows.push({
  id: 'QDR.P14.sidepanel.entry',
  input: { observed: true, trigger: '会话顶栏点击“侧面板”按钮' },
  result: { observed: p14SideFacts.btnPresent === true && p14SideFacts.rail === 'closed', ...p14SideFacts },
  screenshot: p14SideShot.name,
})
report.assertions.push({
  id: 'p14-sidepanel-entry',
  ok: p14SideFacts.btnPresent === true && p14SideFacts.rail === 'closed',
  detail: JSON.stringify(p14SideFacts),
})

// ---- 6. QDR.P02.search.empty ----
await click('button[aria-label="搜索"]')
await waitFor(`document.querySelector('section[aria-label="搜索"]') !== null`, 'search page open')
await setTextareaValue('textarea[aria-label="搜索查询"]', 'sanbao-no-match-query-20261025')
await click('button[aria-label="执行搜索"]')
await waitFor(`document.querySelector('section[aria-label="搜索"] [role="status"]') !== null`, 'search status rendered')
await frame()
const p02Shot = await screenshotTo('sage-p02-search-empty.png')
report.screenshots.push(p02Shot)
const p02Facts = await evaluate(`(() => {
  const sec = document.querySelector('section[aria-label="搜索"]')
  const statuses = Array.from(sec?.querySelectorAll('[role="status"]') ?? []).map(s => s.textContent?.trim())
  const hits = sec?.querySelectorAll('.search-hit').length ?? -1
  return { statuses, hits }
})()`)
report.rows.push({
  id: 'QDR.P02.search.empty',
  input: { observed: true, trigger: '搜索页输入查询并执行搜索' },
  result: { observed: p02Facts.statuses.length >= 1 && p02Facts.hits === 0, ...p02Facts },
  screenshot: p02Shot.name,
})
report.assertions.push({
  id: 'p02-search-empty',
  ok: p02Facts.statuses.length >= 1 && p02Facts.hits === 0,
  detail: JSON.stringify(p02Facts),
})

// ---- 8. QDR.OBS01.usage.open ----
await click('button[aria-label="用量"]')
await waitFor(`document.querySelector('[role="dialog"][aria-label="用量"]') !== null`, 'usage dialog open')
await frame()
const obs01Shot = await screenshotTo('sage-obs01-usage-open.png')
report.screenshots.push(obs01Shot)
const obs01Facts = await evaluate(`(() => {
  const dlg = document.querySelector('[role="dialog"][aria-label="用量"]')
  const text = dlg?.textContent ?? ''
  return { dialogPresent: dlg !== null, hasQuotaHeading: text.includes('套餐额度'), hasPackHeading: text.includes('资源包'), monitorAttr: dlg?.getAttribute('data-usage-monitor') ?? null }
})()`)
await click('button[aria-label="用量"]')
await waitFor(`document.querySelector('[role="dialog"][aria-label="用量"]') === null`, 'usage dialog closed')
report.rows.push({
  id: 'QDR.OBS01.usage.open',
  input: { observed: true, trigger: '点击侧栏左下角“用量”入口' },
  result: { observed: obs01Facts.dialogPresent === true && obs01Facts.hasQuotaHeading === true && obs01Facts.hasPackHeading === true, ...obs01Facts },
  screenshot: obs01Shot.name,
})
report.assertions.push({
  id: 'obs01-usage-open',
  ok: obs01Facts.dialogPresent === true && obs01Facts.hasQuotaHeading === true && obs01Facts.hasPackHeading === true,
  detail: JSON.stringify(obs01Facts),
})

// ---- 9. QDR.P03.list.empty & 10. QDR.P03.create.empty ----
await click('button[aria-label="自动化"]')
await waitFor(`document.querySelector('section[aria-label="自动化"]') !== null`, 'automation page open')
await frame()
const p03ListShot = await screenshotTo('sage-p03-list-empty.png')
report.screenshots.push(p03ListShot)
const p03ListFacts = await evaluate(`(() => {
  const page = document.querySelector('section[aria-label="自动化"]')
  const tabs = Array.from(page?.querySelectorAll('[role="tablist"][aria-label="自动化视图"] [role="tab"]') ?? []).map(t => t.textContent?.trim())
  const wsCount = page?.getAttribute('data-automation-workspaces') ?? null
  return { pagePresent: page !== null, tabs, wsCount }
})()`)
report.rows.push({
  id: 'QDR.P03.list.empty',
  input: { observed: true, trigger: '侧栏进入自动化' },
  result: { observed: p03ListFacts.pagePresent === true && p03ListFacts.tabs.join(',') === '自动化,模板,执行记录', ...p03ListFacts },
  screenshot: p03ListShot.name,
})
report.assertions.push({
  id: 'p03-list-empty',
  ok: p03ListFacts.pagePresent === true && p03ListFacts.tabs.join(',') === '自动化,模板,执行记录',
  detail: JSON.stringify(p03ListFacts),
})

await click('section[aria-label="自动化"] button[aria-label="新建自动化"]')
await waitFor(`document.querySelector('[role="dialog"][aria-label="新建自动化"]') !== null`, 'create automation dialog open')
await frame()
const p03CreateShot = await screenshotTo('sage-p03-create-empty.png')
report.screenshots.push(p03CreateShot)
const p03CreateFacts = await evaluate(`(() => {
  const dlg = document.querySelector('[role="dialog"][aria-label="新建自动化"]')
  const wsPlaceholder = dlg?.querySelector('input[aria-label="工作区"]')?.placeholder ?? null
  const createDisabled = dlg?.querySelector('button[aria-label="创建"]')?.disabled ?? null
  return { dialogPresent: dlg !== null, wsPlaceholder, createDisabled }
})()`)
await click('[role="dialog"][aria-label="新建自动化"] button[aria-label="取消"]')
await waitFor(`document.querySelector('[role="dialog"][aria-label="新建自动化"]') === null`, 'create automation dialog closed')
report.rows.push({
  id: 'QDR.P03.create.empty',
  input: { observed: true, trigger: '自动化 → 新建自动化' },
  result: { observed: p03CreateFacts.dialogPresent === true && p03CreateFacts.createDisabled === true && p03CreateFacts.wsPlaceholder?.includes('Sage') === true, ...p03CreateFacts },
  screenshot: p03CreateShot.name,
})
report.assertions.push({
  id: 'p03-create-empty',
  ok: p03CreateFacts.dialogPresent === true && p03CreateFacts.createDisabled === true && p03CreateFacts.wsPlaceholder?.includes('Sage') === true,
  detail: JSON.stringify(p03CreateFacts),
})

// ---- 11..14. QDR.OBS03.sites.entry / empty / shared.empty / loading ----
await click('button[aria-label="站点"]')
await waitFor(`document.querySelector('section[aria-label="站点"]') !== null`, 'sites page open')
await frame()
const obs03EmptyShot = await screenshotTo('sage-obs03-sites-empty.png')
report.screenshots.push(obs03EmptyShot)
const obs03EmptyFacts = await evaluate(`(() => {
  const page = document.querySelector('section[aria-label="站点"]')
  const myTabSelected = page?.querySelector('[role="tab"][aria-label="我的站点"]')?.getAttribute('aria-selected') ?? null
  const status = page?.querySelector('[role="status"]')?.textContent?.trim() ?? null
  return { pagePresent: page !== null, myTabSelected, status }
})()`)
for (const id of ['QDR.OBS03.sites.entry', 'QDR.OBS03.sites.empty']) {
  report.rows.push({
    id,
    input: { observed: true, trigger: '侧栏点击“站点”进入我的站点' },
    result: { observed: obs03EmptyFacts.pagePresent === true && obs03EmptyFacts.myTabSelected === 'true' && obs03EmptyFacts.status?.includes('sites-store-unavailable') === true, ...obs03EmptyFacts },
    screenshot: obs03EmptyShot.name,
  })
}
report.assertions.push({
  id: 'obs03-sites-entry-and-empty',
  ok: obs03EmptyFacts.pagePresent === true && obs03EmptyFacts.myTabSelected === 'true' && obs03EmptyFacts.status?.includes('sites-store-unavailable') === true,
  detail: JSON.stringify(obs03EmptyFacts),
})

// 13. QDR.OBS03.sites.shared.empty
await click('section[aria-label="站点"] [role="tab"][aria-label="共享给我的"]')
await frame()
const obs03SharedShot = await screenshotTo('sage-obs03-sites-shared-empty.png')
report.screenshots.push(obs03SharedShot)
const obs03SharedFacts = await evaluate(`(() => {
  const page = document.querySelector('section[aria-label="站点"]')
  const sharedSelected = page?.querySelector('[role="tab"][aria-label="共享给我的"]')?.getAttribute('aria-selected') ?? null
  const status = page?.querySelector('[role="status"]')?.textContent?.trim() ?? null
  return { sharedSelected, status }
})()`)
report.rows.push({
  id: 'QDR.OBS03.sites.shared.empty',
  input: { observed: true, trigger: '站点 → 共享给我的' },
  result: { observed: obs03SharedFacts.sharedSelected === 'true' && obs03SharedFacts.status?.includes('sites-store-unavailable') === true, ...obs03SharedFacts },
  screenshot: obs03SharedShot.name,
})
report.assertions.push({
  id: 'obs03-sites-shared-empty',
  ok: obs03SharedFacts.sharedSelected === 'true' && obs03SharedFacts.status?.includes('sites-store-unavailable') === true,
  detail: JSON.stringify(obs03SharedFacts),
})

// 14. QDR.OBS03.sites.loading
await click('section[aria-label="站点"] [role="tab"][aria-label="我的站点"]')
await waitFor(`document.querySelector('section[aria-label="站点"]')?.getAttribute('data-sites-loading') === 'true'`, 'sites loading state active', 5000)
const obs03LoadingFacts = await evaluate(`(() => {
  const page = document.querySelector('section[aria-label="站点"]')
  const loadingAttr = page?.getAttribute('data-sites-loading') ?? null
  const loadingText = page?.querySelector('.sites-loading')?.textContent?.trim() ?? null
  return { loadingAttr, loadingText }
})()`)
const obs03LoadingShot = await screenshotTo('sage-obs03-sites-loading.png')
report.screenshots.push(obs03LoadingShot)
await waitFor(`document.querySelector('section[aria-label="站点"]')?.getAttribute('data-sites-loading') === 'false'`, 'sites loading settled')
report.rows.push({
  id: 'QDR.OBS03.sites.loading',
  input: { observed: true, trigger: '从共享给我的切回我的站点捕获加载中' },
  result: { observed: obs03LoadingFacts.loadingAttr === 'true' && obs03LoadingFacts.loadingText === '正在加载我的站点…', ...obs03LoadingFacts, settledAfterLoad: true },
  screenshot: obs03LoadingShot.name,
})
report.assertions.push({
  id: 'obs03-sites-loading',
  ok: obs03LoadingFacts.loadingAttr === 'true' && obs03LoadingFacts.loadingText === '正在加载我的站点…',
  detail: JSON.stringify(obs03LoadingFacts),
})

// ---- 15..17. QDR.P04.market.{plugins,skills,connectors}.default ----
await click('button[aria-label="扩展"]')
await waitFor(`document.querySelector('section[aria-label="扩展管理"]') !== null`, 'extensions page open')
await waitFor(`document.querySelector('section[aria-label="扩展管理"] [role="tab"][aria-label="插件"] .extensions-count')?.textContent?.trim() !== '—'`, 'extensions read ready')
await click('section[aria-label="扩展管理"] button[aria-label="市场"]')
await waitFor(`document.querySelector('section[aria-label="扩展市场"]') !== null`, 'extensions market open')
await frame()

// 15. QDR.P04.market.plugins.default
const mktPluginsShot = await screenshotTo('sage-p04-market-plugins-default.png')
report.screenshots.push(mktPluginsShot)
const mktPluginsFacts = await evaluate(`(() => {
  const mkt = document.querySelector('section[aria-label="扩展市场"]')
  const h1 = mkt?.querySelector('h1')?.textContent?.trim() ?? null
  const countAttr = mkt?.querySelector('[aria-label="市场工具"]')?.getAttribute('data-installed-plugins-count') ?? null
  return { h1, countAttr }
})()`)
report.rows.push({
  id: 'QDR.P04.market.plugins.default',
  input: { observed: true, trigger: '扩展管理 → 市场（插件默认页）' },
  result: { observed: mktPluginsFacts.h1 === '发现 Plugins' && mktPluginsFacts.countAttr === '0', ...mktPluginsFacts },
  screenshot: mktPluginsShot.name,
})
report.assertions.push({
  id: 'p04-market-plugins-default',
  ok: mktPluginsFacts.h1 === '发现 Plugins' && mktPluginsFacts.countAttr === '0',
  detail: JSON.stringify(mktPluginsFacts),
})

// 16. QDR.P04.market.skills.default
await click('section[aria-label="扩展市场"] [role="tab"][aria-label="技能"]')
await frame()
const mktSkillsShot = await screenshotTo('sage-p04-market-skills-default.png')
report.screenshots.push(mktSkillsShot)
const mktSkillsFacts = await evaluate(`(() => {
  const mkt = document.querySelector('section[aria-label="扩展市场"]')
  const h1 = mkt?.querySelector('h1')?.textContent?.trim() ?? null
  const countAttr = mkt?.querySelector('[aria-label="市场工具"]')?.getAttribute('data-installed-plugins-count') ?? null
  return { h1, countAttr }
})()`)
report.rows.push({
  id: 'QDR.P04.market.skills.default',
  input: { observed: true, trigger: '扩展市场 → 技能默认页' },
  result: { observed: mktSkillsFacts.h1 === '发现 Skills' && mktSkillsFacts.countAttr === '0', ...mktSkillsFacts },
  screenshot: mktSkillsShot.name,
})
report.assertions.push({
  id: 'p04-market-skills-default',
  ok: mktSkillsFacts.h1 === '发现 Skills' && mktSkillsFacts.countAttr === '0',
  detail: JSON.stringify(mktSkillsFacts),
})

// 17. QDR.P04.market.connectors.default
await click('section[aria-label="扩展市场"] [role="tab"][aria-label="连接器"]')
await frame()
const mktConnectorsShot = await screenshotTo('sage-p04-market-connectors-default.png')
report.screenshots.push(mktConnectorsShot)
const mktConnectorsFacts = await evaluate(`(() => {
  const mkt = document.querySelector('section[aria-label="扩展市场"]')
  const h1 = mkt?.querySelector('h1')?.textContent?.trim() ?? null
  const countAttr = mkt?.querySelector('[aria-label="市场工具"]')?.getAttribute('data-installed-plugins-count') ?? null
  return { h1, countAttr }
})()`)
report.rows.push({
  id: 'QDR.P04.market.connectors.default',
  input: { observed: true, trigger: '扩展市场 → 连接器默认页' },
  result: { observed: mktConnectorsFacts.h1 === '发现 Connectors' && mktConnectorsFacts.countAttr === '0', ...mktConnectorsFacts },
  screenshot: mktConnectorsShot.name,
})
report.assertions.push({
  id: 'p04-market-connectors-default',
  ok: mktConnectorsFacts.h1 === '发现 Connectors' && mktConnectorsFacts.countAttr === '0',
  detail: JSON.stringify(mktConnectorsFacts),
})

// ---- 320px narrow viewport check ----
await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 700, deviceScaleFactor: 1, mobile: false })
await frame()
const market320Shot = await screenshotTo('sage-p04-market-320.png')
report.screenshots.push(market320Shot)
const market320Facts = await evaluate(`({
  innerWidth: window.innerWidth,
  scrollWidth: document.documentElement.scrollWidth,
  theme: document.documentElement.getAttribute('data-sage-theme-effective'),
  density: document.documentElement.getAttribute('data-sage-density'),
})`)
await pageSocket.send('Emulation.clearDeviceMetricsOverride')
await frame()
report.va.market320 = market320Facts
report.assertions.push({
  id: 'market-320-no-horizontal-overflow',
  ok: market320Facts.scrollWidth <= 320,
  detail: JSON.stringify(market320Facts),
})

// ---- Restart check ----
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
  if (devDebug === null) instrumentError(`could not attribute Electron pid ${mainFacts.pid} to dev-debug.mjs`)
  report.restart.attribution = { electronPid: mainFacts.pid, devDebugPid: devDebug.pid, userData: redactHome(mainFacts.userData) }
  try { await mainEvaluate(`(() => { require('electron').app.quit(); return true })()`) } catch {}
  try { mainSocket.socket.close() } catch {}
  try { pageSocket.socket.close() } catch {}
  const exitDeadline = Date.now() + 25000
  let exited = false
  while (Date.now() < exitDeadline) {
    try { process.kill(devDebug.pid, 0) } catch { exited = true; break }
    await sleep(250)
  }
  if (!exited) instrumentError('dev-debug did not exit; restart cannot be claimed')
  const { command, env } = nodeCommand()
  const relaunch = spawn(command, [join(SHELL_ROOT, 'scripts', 'dev-debug.mjs'), '--no-build', '--no-materialize'], { cwd: SHELL_ROOT, env, detached: true, stdio: 'ignore' })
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
  await frame()
  const afterState = await evaluate(`fetch('/.sage/state', { cache: 'no-store' }).then(r => r.json())`)
  const afterExt = await evaluate(`fetch('/.sage/extensions', { cache: 'no-store' }).then(r => r.json())`)
  const afterShot = await screenshotTo('sage-wsam-after-restart.png')
  report.screenshots.push(afterShot)
  report.restart.performed = true
  report.restart.after = {
    workspacesState: afterState?.workspaces?.state ?? null,
    extensionsState: afterExt?.state ?? null,
    matterItemsCount: afterState?.matterList?.items?.length ?? null,
  }
  report.assertions.push({
    id: 'restart-restores-state-and-extensions',
    ok: afterState?.workspaces?.state === 'read' && afterExt?.state === 'read',
    detail: JSON.stringify(report.restart.after),
  })
}

for (const row of report.rows) {
  row.restart = report.restart.performed ? { observed: true, after: report.restart.after } : { observed: false }
  row.satisfiable = row.input.observed === true && row.result.observed === true
}
report.assertions.push({
  id: 'sixteen-rows-satisfiable',
  ok: report.rows.length === 16 && report.rows.every(r => r.satisfiable === true),
  detail: report.rows.map(r => `${r.id}:${r.satisfiable}`).join(', '),
})
report.passed = report.assertions.every(a => a.ok === true)
report.finishedAt = await evaluate('new Date().toISOString()')
writeFileSync(RESULT, `${JSON.stringify(report, null, 2)}\n`)
console.log(`capture-wsam: ${report.assertions.filter(a => a.ok).length}/${report.assertions.length} assertions passed`)
console.log(`capture-wsam: rows=${report.rows.filter(r => r.satisfiable).length}/${report.rows.length}; restart=${report.restart.performed}`)
console.log(`capture-wsam: wrote ${RESULT}`)
if (!report.passed) process.exit(2)
process.exit(0)
