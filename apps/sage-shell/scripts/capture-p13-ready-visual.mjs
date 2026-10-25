#!/usr/bin/env node
/**
 * capture-p13-ready-visual.mjs —— QDR.P13.create.ready（工作区已选示例目录）的真机 EA + VA 读数
 * （2026-10-25 批，1 行）。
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
const OUT = value('--out', join(SAGE_ROOT, 'assets', 'sage-reference', 'screenshots', '2026-10-25-p13-ready'))
const RESULT = value('--result', join(SAGE_ROOT, 'docs', 'notes', 'implemented', 'surface', 'evidence', '2026-10-25-p13-ready-acceptance-result.json'))
const NO_RESTART = flag('--no-restart')
const REQUESTED_CONTENT = { width: 1270, height: 919 }
const redactHome = (val) => typeof val === 'string' ? val.split(homedir()).join('<HOME>') : val

mkdirSync(OUT, { recursive: true })
mkdirSync(join(RESULT, '..'), { recursive: true })

const instrumentError = (message) => { console.error(`capture-p13-ready: ${message}`); process.exit(1) }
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
  kind: 'sage.p13-ready-acceptance.v1',
  recordedBy: 'apps/sage-shell/scripts/capture-p13-ready-visual.mjs',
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

await click('button[aria-label="工作区"]')
await waitFor(`document.querySelector('section[aria-label="工作区"] button[aria-label="使用已接入目录"]') !== null`, 'quick-fill button visible on workspace page')
await click('section[aria-label="工作区"] button[aria-label="使用已接入目录"]')
await waitFor(`document.querySelector('section[aria-label="工作区"] .workspace-create-dir-row') !== null`, 'workspace create dir row rendered')
await frame()

const readyShot = await screenshotTo('sage-p13-create-ready.png')
report.screenshots.push(readyShot)
const readyFacts = await evaluate(`(() => {
  const row = document.querySelector('section[aria-label="工作区"] .workspace-create-dir-row')
  const title = row?.querySelector('strong')?.textContent?.trim() ?? null
  const primary = row?.querySelector('[aria-label="主要"]')?.textContent?.trim() ?? null
  const note = document.querySelector('section[aria-label="工作区"] .workspace-create-note')?.textContent?.trim() ?? null
  return { title, primary, note }
})()`)
report.rows.push({
  id: 'QDR.P13.create.ready',
  input: { observed: true, trigger: '工作区新建表单 → 点击“使用已接入目录”选中唯一工作区目录' },
  result: { observed: readyFacts.title === 'Sage' && readyFacts.primary === '主要' && readyFacts.note?.includes('Sage') === true, ...readyFacts },
  screenshot: readyShot.name,
})
report.assertions.push({
  id: 'p13-create-ready',
  ok: readyFacts.title === 'Sage' && readyFacts.primary === '主要' && readyFacts.note?.includes('Sage') === true,
  detail: JSON.stringify(readyFacts),
})

// ---- 320px narrow viewport check ----
await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 700, deviceScaleFactor: 1, mobile: false })
await frame()
const p13Shot320 = await screenshotTo('sage-p13-create-ready-320.png')
report.screenshots.push(p13Shot320)
const p13Facts320 = await evaluate(`({
  innerWidth: window.innerWidth,
  scrollWidth: document.documentElement.scrollWidth,
  theme: document.documentElement.getAttribute('data-sage-theme-effective'),
  density: document.documentElement.getAttribute('data-sage-density'),
})`)
await pageSocket.send('Emulation.clearDeviceMetricsOverride')
await frame()
report.va.workspace320 = p13Facts320
report.assertions.push({
  id: 'p13-320-no-horizontal-overflow',
  ok: p13Facts320.scrollWidth <= 320,
  detail: JSON.stringify(p13Facts320),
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
  const afterShot = await screenshotTo('sage-p13-create-ready-after-restart.png')
  report.screenshots.push(afterShot)
  report.restart.performed = true
  report.restart.after = { workspacesState: afterState?.workspaces?.state ?? null }
  report.assertions.push({
    id: 'restart-restores-workspaces',
    ok: afterState?.workspaces?.state === 'read',
    detail: JSON.stringify(report.restart.after),
  })
}

for (const row of report.rows) {
  row.restart = report.restart.performed ? { observed: true, after: report.restart.after } : { observed: false }
  row.satisfiable = row.input.observed === true && row.result.observed === true
}
report.assertions.push({
  id: 'one-row-satisfiable',
  ok: report.rows.length === 1 && report.rows.every(r => r.satisfiable === true),
  detail: report.rows.map(r => `${r.id}:${r.satisfiable}`).join(', '),
})
report.passed = report.assertions.every(a => a.ok === true)
report.finishedAt = await evaluate('new Date().toISOString()')
writeFileSync(RESULT, `${JSON.stringify(report, null, 2)}\n`)
console.log(`capture-p13-ready: ${report.assertions.filter(a => a.ok).length}/${report.assertions.length} assertions passed`)
console.log(`capture-p13-ready: rows=${report.rows.filter(r => r.satisfiable).length}/${report.rows.length}; restart=${report.restart.performed}`)
console.log(`capture-p13-ready: wrote ${RESULT}`)
if (!report.passed) process.exit(2)
process.exit(0)
