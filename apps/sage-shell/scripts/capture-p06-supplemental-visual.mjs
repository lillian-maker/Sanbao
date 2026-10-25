#!/usr/bin/env node
/**
 * capture-p06-supplemental-visual.mjs —— P06 设置补充项 17 行的真机 EA + VA 读数
 * （2026-10-25 批，17 行）。
 *
 * 范围：
 *   1. QDR.P06.settings.pet.entry
 *   2. QDR.P06.settings.memory.entry
 *   3. QDR.P06.settings.import.entry
 *   4. QDR.P06.settings.extensions.entry
 *   5. QDR.P06.settings.hooks.entry
 *   6. QDR.P06.settings.computer-control.entry
 *   7. QDR.P06.settings.mobile.entry
 *   8. QDR.P06.settings.mobile.partial
 *   9. QDR.P06.settings.git.entry
 *  10. QDR.P06.settings.worktrees.entry
 *  11. QDR.P06.settings.workspace-index.entry
 *  12. QDR.P06.settings.connections.entry
 *  13. QDR.P06.settings.security.entry
 *  14. QDR.P06.settings.archived-tasks.entry
 *  15. QDR.P06.settings.experiments.entry
 *  16. QDR.P06.settings.network.entry
 *  17. QDR.P06.settings.playground.entry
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
const OUT = value('--out', join(SAGE_ROOT, 'assets', 'sage-reference', 'screenshots', '2026-10-25-p06-supplemental'))
const RESULT = value('--result', join(SAGE_ROOT, 'docs', 'notes', 'implemented', 'surface', 'evidence', '2026-10-25-p06-supplemental-acceptance-result.json'))
const NO_RESTART = flag('--no-restart')
const REQUESTED_CONTENT = { width: 1270, height: 919 }
const redactHome = (val) => typeof val === 'string' ? val.split(homedir()).join('<HOME>') : val

mkdirSync(OUT, { recursive: true })
mkdirSync(join(RESULT, '..'), { recursive: true })

const instrumentError = (message) => { console.error(`capture-p06-supplemental: ${message}`); process.exit(1) }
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
  kind: 'sage.p06-supplemental-acceptance.v1',
  recordedBy: 'apps/sage-shell/scripts/capture-p06-supplemental-visual.mjs',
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
if (!onSettings) {
  await click('button[aria-label="账号与设置"]')
  await waitFor(`document.querySelector('[role="menu"][aria-label="账号菜单"]') !== null`, 'account menu open')
  await click('button[aria-label="账号与设置页"]')
  await waitFor(`document.querySelector('nav[aria-label="设置导航"]') !== null`, 'settings shell open')
}
await frame()

const observedSupplemental = [
  ['QDR.P06.settings.pet.entry', '桌面宠物', 'sage-p06-settings-pet-entry.png'],
  ['QDR.P06.settings.memory.entry', '记忆', 'sage-p06-settings-memory-entry.png'],
  ['QDR.P06.settings.import.entry', '数据导入', 'sage-p06-settings-import-entry.png'],
  ['QDR.P06.settings.extensions.entry', '扩展管理', 'sage-p06-settings-extensions-entry.png'],
  ['QDR.P06.settings.hooks.entry', '钩子', 'sage-p06-settings-hooks-entry.png'],
  ['QDR.P06.settings.computer-control.entry', '电脑操控', 'sage-p06-settings-computer-control-entry.png'],
  ['QDR.P06.settings.git.entry', 'Git', 'sage-p06-settings-git-entry.png'],
  ['QDR.P06.settings.worktrees.entry', 'Worktrees', 'sage-p06-settings-worktrees-entry.png'],
  ['QDR.P06.settings.workspace-index.entry', '工作区索引', 'sage-p06-settings-workspace-index-entry.png'],
  ['QDR.P06.settings.connections.entry', '连接', 'sage-p06-settings-connections-entry.png'],
  ['QDR.P06.settings.security.entry', '安全', 'sage-p06-settings-security-entry.png'],
  ['QDR.P06.settings.archived-tasks.entry', '已归档', 'sage-p06-settings-archived-tasks-entry.png'],
  ['QDR.P06.settings.experiments.entry', '实验功能', 'sage-p06-settings-experiments-entry.png'],
  ['QDR.P06.settings.network.entry', '网络', 'sage-p06-settings-network-entry.png'],
  ['QDR.P06.settings.playground.entry', 'QQQ 游乐场', 'sage-p06-settings-playground-entry.png'],
]

for (const [id, label, shotName] of observedSupplemental) {
  await click(`button[aria-label="设置项 ${label}"]`)
  await waitFor(`document.querySelector('section[aria-label="${label}"] header p')?.textContent?.includes('本机设置已读取') === true`, `${label} pane read`)
  await frame()
  const shot = await screenshotTo(shotName)
  report.screenshots.push(shot)
  const facts = await evaluate(`(() => {
    const navBtn = document.querySelector('button[aria-label="设置项 ${label}"]')
    const pane = document.querySelector('section[aria-label="${label}"]')
    const headerP = pane?.querySelector('header p')?.textContent?.trim() ?? null
    const rowCount = pane?.querySelectorAll('.settings-observed-row').length ?? 0
    return { current: navBtn?.getAttribute('aria-current'), headerP, rowCount }
  })()`)
  report.rows.push({
    id,
    input: { observed: true, trigger: `设置导航点击“${label}”` },
    result: {
      observed: facts.current === 'page' && facts.headerP?.includes('本机设置已读取') === true && facts.rowCount >= 1,
      ...facts,
    },
    screenshot: shot.name,
  })
  report.assertions.push({
    id,
    ok: facts.current === 'page' && facts.headerP?.includes('本机设置已读取') === true && facts.rowCount >= 1,
    detail: JSON.stringify(facts),
  })
}

// Mobile entry & mobile.partial
await click('button[aria-label="设置项 移动端"]')
await waitFor(`document.querySelector('section[aria-label="移动端"]')?.textContent?.includes('本机设置已读取') === true`, 'mobile pane read')
await frame()
const mobileShot = await screenshotTo('sage-p06-settings-mobile-partial.png')
report.screenshots.push(mobileShot)
const mobileFacts = await evaluate(`(() => {
  const navBtn = document.querySelector('button[aria-label="设置项 移动端"]')
  const pane = document.querySelector('section[aria-label="移动端"]')
  const text = pane?.textContent ?? ''
  const switches = Array.from(pane?.querySelectorAll('[role="switch"]') ?? []).map(s => ({ label: s.getAttribute('aria-label'), disabled: s.disabled }))
  return {
    current: navBtn?.getAttribute('aria-current'),
    hasSettingsRead: text.includes('本机设置已读取'),
    hasDownloadCard: text.includes('下载移动端'),
    switches,
  }
})()`)
for (const id of ['QDR.P06.settings.mobile.entry', 'QDR.P06.settings.mobile.partial']) {
  report.rows.push({
    id,
    input: { observed: true, trigger: '设置导航点击“移动端”' },
    result: {
      observed: mobileFacts.current === 'page' && mobileFacts.hasSettingsRead === true && mobileFacts.switches.length === 2,
      ...mobileFacts,
    },
    screenshot: mobileShot.name,
  })
}
report.assertions.push({
  id: 'p06-settings-mobile-entry-and-partial',
  ok: mobileFacts.current === 'page' && mobileFacts.hasSettingsRead === true && mobileFacts.switches.length === 2,
  detail: JSON.stringify(mobileFacts),
})

// ---- 320px narrow viewport check on Mobile settings ----
await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 700, deviceScaleFactor: 1, mobile: false })
await frame()
const mobile320Shot = await screenshotTo('sage-p06-settings-mobile-320.png')
report.screenshots.push(mobile320Shot)
const mobile320Facts = await evaluate(`({
  innerWidth: window.innerWidth,
  scrollWidth: document.documentElement.scrollWidth,
  theme: document.documentElement.getAttribute('data-sage-theme-effective'),
  density: document.documentElement.getAttribute('data-sage-density'),
})`)
await pageSocket.send('Emulation.clearDeviceMetricsOverride')
await frame()
report.va.mobile320 = mobile320Facts
report.assertions.push({
  id: 'mobile-320-no-horizontal-overflow',
  ok: mobile320Facts.scrollWidth <= 320,
  detail: JSON.stringify(mobile320Facts),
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
  const afterSettings = await evaluate(`fetch('/.sage/settings', { cache: 'no-store' }).then(r => r.json())`)
  const afterShot = await screenshotTo('sage-p06-supplemental-after-restart.png')
  report.screenshots.push(afterShot)
  report.restart.performed = true
  report.restart.after = { settingsState: afterSettings?.state ?? null }
  report.assertions.push({
    id: 'restart-restores-settings',
    ok: afterSettings?.state === 'read',
    detail: JSON.stringify(report.restart.after),
  })
}

for (const row of report.rows) {
  row.restart = report.restart.performed ? { observed: true, after: report.restart.after } : { observed: false }
  row.satisfiable = row.input.observed === true && row.result.observed === true
}
report.assertions.push({
  id: 'seventeen-rows-satisfiable',
  ok: report.rows.length === 17 && report.rows.every(r => r.satisfiable === true),
  detail: report.rows.map(r => `${r.id}:${r.satisfiable}`).join(', '),
})
report.passed = report.assertions.every(a => a.ok === true)
report.finishedAt = await evaluate('new Date().toISOString()')
writeFileSync(RESULT, `${JSON.stringify(report, null, 2)}\n`)
console.log(`capture-p06-supplemental: ${report.assertions.filter(a => a.ok).length}/${report.assertions.length} assertions passed`)
console.log(`capture-p06-supplemental: rows=${report.rows.filter(r => r.satisfiable).length}/${report.rows.length}; restart=${report.restart.performed}`)
console.log(`capture-p06-supplemental: wrote ${RESULT}`)
if (!report.passed) process.exit(2)
process.exit(0)
