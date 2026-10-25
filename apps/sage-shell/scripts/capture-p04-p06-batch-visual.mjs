#!/usr/bin/env node
/**
 * capture-p04-p06-batch-visual.mjs —— P04 扩展管理已安装 5 行 + P06 设置页 12 行的真机 EA + VA 读数
 * （2026-10-25 批，17 行）。
 *
 * 范围：
 *   1. QDR.P04.installed.skills.empty
 *   2. QDR.P04.installed.connectors.empty
 *   3. QDR.P04.installed.agents.empty
 *   4. QDR.P04.installed.plugins.add.open
 *   5. QDR.P04.installed.skills.add.open
 *   6. QDR.P06.settings.general.entry
 *   7. QDR.P06.settings.mode.entry
 *   8. QDR.P06.settings.mode.default
 *   9. QDR.P06.settings.task-monitor.entry
 *  10. QDR.P06.settings.task-monitor.default
 *  11. QDR.P06.settings.shortcuts.entry
 *  12. QDR.P06.settings.shortcuts.default
 *  13. QDR.P06.settings.shortcuts.search.voice
 *  14. QDR.P06.settings.shortcuts.search.empty
 *  15. QDR.P06.settings.shortcuts.send-menu.open
 *  16. QDR.P06.settings.shortcuts.edit.settings
 *  17. QDR.P06.settings.voice.shortcut.edit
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
const OUT = value('--out', join(SAGE_ROOT, 'assets', 'sage-reference', 'screenshots', '2026-10-25-p04-p06-batch'))
const RESULT = value('--result', join(SAGE_ROOT, 'docs', 'notes', 'implemented', 'surface', 'evidence', '2026-10-25-p04-p06-batch-acceptance-result.json'))
const NO_RESTART = flag('--no-restart')
const REQUESTED_CONTENT = { width: 1270, height: 919 }
const redactHome = (val) => typeof val === 'string' ? val.split(homedir()).join('<HOME>') : val

mkdirSync(OUT, { recursive: true })
mkdirSync(join(RESULT, '..'), { recursive: true })

const instrumentError = (message) => { console.error(`capture-p04-p06-batch: ${message}`); process.exit(1) }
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
const pressKey = async (key, code, vk) => {
  await pageSocket.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk })
  await pageSocket.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk })
}
const setInputValue = async (selector, text) => {
  await evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(selector)})
    if (!input) return false
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, ${JSON.stringify(text)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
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
  kind: 'sage.p04-p06-batch-acceptance.v1',
  recordedBy: 'apps/sage-shell/scripts/capture-p04-p06-batch-visual.mjs',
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

// ---- Section A: P04 installed extensions 5 rows ----
await click('button[aria-label="扩展"]')
await waitFor(`document.querySelector('section[aria-label="扩展管理"]') !== null`, 'extensions page open')
await waitFor(`(() => {
  const tab = document.querySelector('section[aria-label="扩展管理"] [role="tab"][aria-label="插件"] .extensions-count')
  return tab !== null && tab.textContent?.trim() !== '—'
})()`, 'extensions controller read finished', 15000)
await frame()

// 1. QDR.P04.installed.plugins.add.open
await click('section[aria-label="扩展管理"] button[aria-label="添加插件"]')
await waitFor(`document.querySelector('[role="menu"][aria-label="插件添加菜单"]') !== null`, 'plugin add menu open')
await frame()
const p04PluginAddShot = await screenshotTo('sage-p04-installed-plugins-add-open.png')
report.screenshots.push(p04PluginAddShot)
const p04PluginAddFacts = await evaluate(`(() => {
  const menu = document.querySelector('[role="menu"][aria-label="插件添加菜单"]')
  const items = Array.from(menu?.querySelectorAll('[role="menuitem"] strong') ?? []).map(s => s.textContent?.trim())
  return { menuPresent: menu !== null, items }
})()`)
await click('section[aria-label="扩展管理"] button[aria-label="添加插件"]')
report.rows.push({
  id: 'QDR.P04.installed.plugins.add.open',
  input: { observed: true, trigger: '扩展管理 → 插件 → 添加插件' },
  result: { observed: p04PluginAddFacts.menuPresent === true && p04PluginAddFacts.items.length === 2, ...p04PluginAddFacts },
  screenshot: p04PluginAddShot.name,
})
report.assertions.push({
  id: 'p04-installed-plugins-add-open',
  ok: p04PluginAddFacts.menuPresent === true && p04PluginAddFacts.items.join(',') === '通过 Qoder 创建,上传 Plugin',
  detail: JSON.stringify(p04PluginAddFacts),
})

// 2. QDR.P04.installed.skills.empty
await click('section[aria-label="扩展管理"] [role="tab"][aria-label="技能"]')
await frame()
const p04SkillsEmptyShot = await screenshotTo('sage-p04-installed-skills-empty.png')
report.screenshots.push(p04SkillsEmptyShot)
const p04SkillsEmptyFacts = await evaluate(`(() => {
  const tab = document.querySelector('section[aria-label="扩展管理"] [role="tab"][aria-label="技能"]')
  const status = document.querySelector('section[aria-label="扩展管理"] [role="status"]')?.textContent?.trim() ?? null
  return { selected: tab?.getAttribute('aria-selected'), count: tab?.querySelector('.extensions-count')?.textContent?.trim() ?? null, status }
})()`)
report.rows.push({
  id: 'QDR.P04.installed.skills.empty',
  input: { observed: true, trigger: '扩展管理 → 技能标签' },
  result: {
    observed: p04SkillsEmptyFacts.selected === 'true' && p04SkillsEmptyFacts.count === '—' && p04SkillsEmptyFacts.status?.includes('extensions-home-absent') === true,
    ...p04SkillsEmptyFacts,
  },
  screenshot: p04SkillsEmptyShot.name,
})
report.assertions.push({
  id: 'p04-installed-skills-empty',
  ok: p04SkillsEmptyFacts.selected === 'true' && p04SkillsEmptyFacts.count === '—' && p04SkillsEmptyFacts.status?.includes('extensions-home-absent') === true,
  detail: JSON.stringify(p04SkillsEmptyFacts),
})

// 3. QDR.P04.installed.skills.add.open
await click('section[aria-label="扩展管理"] button[aria-label="添加技能"]')
await waitFor(`document.querySelector('[role="menu"][aria-label="技能添加菜单"]') !== null`, 'skill add menu open')
await frame()
const p04SkillAddShot = await screenshotTo('sage-p04-installed-skills-add-open.png')
report.screenshots.push(p04SkillAddShot)
const p04SkillAddFacts = await evaluate(`(() => {
  const menu = document.querySelector('[role="menu"][aria-label="技能添加菜单"]')
  const items = Array.from(menu?.querySelectorAll('[role="menuitem"] strong') ?? []).map(s => s.textContent?.trim())
  return { menuPresent: menu !== null, items }
})()`)
await click('section[aria-label="扩展管理"] button[aria-label="添加技能"]')
report.rows.push({
  id: 'QDR.P04.installed.skills.add.open',
  input: { observed: true, trigger: '扩展管理 → 技能 → 添加技能' },
  result: { observed: p04SkillAddFacts.menuPresent === true && p04SkillAddFacts.items.length === 2, ...p04SkillAddFacts },
  screenshot: p04SkillAddShot.name,
})
report.assertions.push({
  id: 'p04-installed-skills-add-open',
  ok: p04SkillAddFacts.menuPresent === true && p04SkillAddFacts.items.join(',') === '通过 Qoder 创建,上传 Skill',
  detail: JSON.stringify(p04SkillAddFacts),
})

// 4. QDR.P04.installed.connectors.empty
await click('section[aria-label="扩展管理"] [role="tab"][aria-label="连接器"]')
await frame()
const p04ConnectorsEmptyShot = await screenshotTo('sage-p04-installed-connectors-empty.png')
report.screenshots.push(p04ConnectorsEmptyShot)
const p04ConnectorsEmptyFacts = await evaluate(`(() => {
  const tab = document.querySelector('section[aria-label="扩展管理"] [role="tab"][aria-label="连接器"]')
  const status = document.querySelector('section[aria-label="扩展管理"] [role="status"]')?.textContent?.trim() ?? null
  const addMcp = document.querySelector('section[aria-label="扩展管理"] button[aria-label="添加 MCP"]') !== null
  return { selected: tab?.getAttribute('aria-selected'), count: tab?.querySelector('.extensions-count')?.textContent?.trim() ?? null, status, addMcp }
})()`)
report.rows.push({
  id: 'QDR.P04.installed.connectors.empty',
  input: { observed: true, trigger: '扩展管理 → 连接器标签' },
  result: {
    observed: p04ConnectorsEmptyFacts.selected === 'true' && p04ConnectorsEmptyFacts.count === '—' && p04ConnectorsEmptyFacts.status?.includes('extensions-home-absent') === true && p04ConnectorsEmptyFacts.addMcp === true,
    ...p04ConnectorsEmptyFacts,
  },
  screenshot: p04ConnectorsEmptyShot.name,
})
report.assertions.push({
  id: 'p04-installed-connectors-empty',
  ok: p04ConnectorsEmptyFacts.selected === 'true' && p04ConnectorsEmptyFacts.count === '—' && p04ConnectorsEmptyFacts.status?.includes('extensions-home-absent') === true && p04ConnectorsEmptyFacts.addMcp === true,
  detail: JSON.stringify(p04ConnectorsEmptyFacts),
})

// 5. QDR.P04.installed.agents.empty
await click('section[aria-label="扩展管理"] [role="tab"][aria-label="智能体"]')
await frame()
const p04AgentsEmptyShot = await screenshotTo('sage-p04-installed-agents-empty.png')
report.screenshots.push(p04AgentsEmptyShot)
const p04AgentsEmptyFacts = await evaluate(`(() => {
  const tab = document.querySelector('section[aria-label="扩展管理"] [role="tab"][aria-label="智能体"]')
  const status = document.querySelector('section[aria-label="扩展管理"] [role="status"]')?.textContent?.trim() ?? null
  const anyAdd = document.querySelector('section[aria-label="扩展管理"] button[aria-label^="添加"]') !== null
  return { selected: tab?.getAttribute('aria-selected'), count: tab?.querySelector('.extensions-count')?.textContent?.trim() ?? null, status, anyAdd }
})()`)
report.rows.push({
  id: 'QDR.P04.installed.agents.empty',
  input: { observed: true, trigger: '扩展管理 → 智能体标签' },
  result: {
    observed: p04AgentsEmptyFacts.selected === 'true' && p04AgentsEmptyFacts.count === '—' && p04AgentsEmptyFacts.status?.includes('extensions-home-absent') === true && p04AgentsEmptyFacts.anyAdd === false,
    ...p04AgentsEmptyFacts,
  },
  screenshot: p04AgentsEmptyShot.name,
})
report.assertions.push({
  id: 'p04-installed-agents-empty',
  ok: p04AgentsEmptyFacts.selected === 'true' && p04AgentsEmptyFacts.count === '—' && p04AgentsEmptyFacts.status?.includes('extensions-home-absent') === true && p04AgentsEmptyFacts.anyAdd === false,
  detail: JSON.stringify(p04AgentsEmptyFacts),
})

// ---- Section B: P06 settings 12 rows ----
await click('button[aria-label="账号与设置"]')
await waitFor(`document.querySelector('[role="menu"][aria-label="账号菜单"]') !== null`, 'account menu open')
await click('button[aria-label="账号与设置页"]')
await waitFor(`document.querySelector('nav[aria-label="设置导航"]') !== null`, 'settings shell open')
await frame()

// 6. QDR.P06.settings.general.entry
await click('button[aria-label="设置项 常规"]')
await waitFor(`document.querySelector('section[aria-label="常规"] header p')?.textContent?.includes('本机设置已读取') === true`, 'general pane read')
await frame()
const generalEntryShot = await screenshotTo('sage-p06-settings-general-entry.png')
report.screenshots.push(generalEntryShot)
const generalEntryFacts = await evaluate(`(() => {
  const navBtn = document.querySelector('button[aria-label="设置项 常规"]')
  const headerP = document.querySelector('section[aria-label="常规"] header p')?.textContent?.trim() ?? null
  const rowCount = document.querySelectorAll('section[aria-label="常规"] .settings-observed-row').length
  return { current: navBtn?.getAttribute('aria-current'), headerP, rowCount }
})()`)
report.rows.push({
  id: 'QDR.P06.settings.general.entry',
  input: { observed: true, trigger: '设置导航点击“常规”' },
  result: {
    observed: generalEntryFacts.current === 'page' && generalEntryFacts.headerP?.includes('本机设置已读取') === true && generalEntryFacts.rowCount === 19,
    ...generalEntryFacts,
  },
  screenshot: generalEntryShot.name,
})
report.assertions.push({
  id: 'p06-settings-general-entry',
  ok: generalEntryFacts.current === 'page' && generalEntryFacts.headerP?.includes('本机设置已读取') === true && generalEntryFacts.rowCount === 19,
  detail: JSON.stringify(generalEntryFacts),
})

// 7 & 8. QDR.P06.settings.mode.entry + QDR.P06.settings.mode.default
await click('button[aria-label="设置项 模式配置"]')
await waitFor(`document.querySelector('section[aria-label="模式配置"] header p')?.textContent?.includes('本机设置已读取') === true`, 'mode pane read')
await frame()
const modeShot = await screenshotTo('sage-p06-settings-mode-default.png')
report.screenshots.push(modeShot)
const modeFacts = await evaluate(`(() => {
  const navBtn = document.querySelector('button[aria-label="设置项 模式配置"]')
  const pane = document.querySelector('section[aria-label="模式配置"]')
  const headerP = pane?.querySelector('header p')?.textContent?.trim() ?? null
  const groups = Array.from(pane?.querySelectorAll('.settings-observed-group h3') ?? []).map(h => h.textContent?.trim())
  const rowCount = pane?.querySelectorAll('.settings-observed-row').length ?? 0
  return { current: navBtn?.getAttribute('aria-current'), headerP, groups, rowCount }
})()`)
for (const id of ['QDR.P06.settings.mode.entry', 'QDR.P06.settings.mode.default']) {
  report.rows.push({
    id,
    input: { observed: true, trigger: '设置导航点击“模式配置”' },
    result: {
      observed: modeFacts.current === 'page' && modeFacts.headerP?.includes('本机设置已读取') === true && modeFacts.groups.join(',') === '编程,通用' && modeFacts.rowCount === 12,
      ...modeFacts,
    },
    screenshot: modeShot.name,
  })
}
report.assertions.push({
  id: 'p06-settings-mode-entry-and-default',
  ok: modeFacts.current === 'page' && modeFacts.headerP?.includes('本机设置已读取') === true && modeFacts.groups.join(',') === '编程,通用' && modeFacts.rowCount === 12,
  detail: JSON.stringify(modeFacts),
})

// 9 & 10. QDR.P06.settings.task-monitor.entry + QDR.P06.settings.task-monitor.default
await click('button[aria-label="设置项 任务监控"]')
await waitFor(`document.querySelector('section[aria-label="任务监控"] header p')?.textContent?.includes('本机设置已读取') === true`, 'task-monitor pane read')
await frame()
const monitorShot = await screenshotTo('sage-p06-settings-task-monitor-default.png')
report.screenshots.push(monitorShot)
const monitorFacts = await evaluate(`(() => {
  const navBtn = document.querySelector('button[aria-label="设置项 任务监控"]')
  const pane = document.querySelector('section[aria-label="任务监控"]')
  const headerP = pane?.querySelector('header p')?.textContent?.trim() ?? null
  const groups = Array.from(pane?.querySelectorAll('.settings-observed-group h3') ?? []).map(h => h.textContent?.trim())
  const rowCount = pane?.querySelectorAll('.settings-observed-row').length ?? 0
  const reviewBtnDisabled = pane?.querySelector('button[aria-label="设置任务回顾"]')?.disabled ?? null
  return { current: navBtn?.getAttribute('aria-current'), headerP, groups, rowCount, reviewBtnDisabled }
})()`)
for (const id of ['QDR.P06.settings.task-monitor.entry', 'QDR.P06.settings.task-monitor.default']) {
  report.rows.push({
    id,
    input: { observed: true, trigger: '设置导航点击“任务监控”' },
    result: {
      observed: monitorFacts.current === 'page' && monitorFacts.headerP?.includes('本机设置已读取') === true && monitorFacts.groups.length === 5 && monitorFacts.rowCount === 14 && monitorFacts.reviewBtnDisabled === true,
      ...monitorFacts,
    },
    screenshot: monitorShot.name,
  })
}
report.assertions.push({
  id: 'p06-settings-task-monitor-entry-and-default',
  ok: monitorFacts.current === 'page' && monitorFacts.headerP?.includes('本机设置已读取') === true && monitorFacts.groups.length === 5 && monitorFacts.rowCount === 14 && monitorFacts.reviewBtnDisabled === true,
  detail: JSON.stringify(monitorFacts),
})

// 11 & 12. QDR.P06.settings.shortcuts.entry + QDR.P06.settings.shortcuts.default
await click('button[aria-label="设置项 快捷键"]')
await waitFor(`document.querySelector('section[aria-label="快捷键"] header p')?.textContent?.includes('本机设置已读取') === true`, 'shortcuts pane read')
await frame()
const shortcutsDefaultShot = await screenshotTo('sage-p06-settings-shortcuts-default.png')
report.screenshots.push(shortcutsDefaultShot)
const shortcutsDefaultFacts = await evaluate(`(() => {
  const navBtn = document.querySelector('button[aria-label="设置项 快捷键"]')
  const pane = document.querySelector('section[aria-label="快捷键"]')
  const headerP = pane?.querySelector('header p')?.textContent?.trim() ?? null
  const rowCount = pane?.querySelectorAll('.settings-observed-row').length ?? 0
  return { current: navBtn?.getAttribute('aria-current'), headerP, rowCount }
})()`)
for (const id of ['QDR.P06.settings.shortcuts.entry', 'QDR.P06.settings.shortcuts.default']) {
  report.rows.push({
    id,
    input: { observed: true, trigger: '设置导航点击“快捷键”' },
    result: {
      observed: shortcutsDefaultFacts.current === 'page' && shortcutsDefaultFacts.headerP?.includes('本机设置已读取') === true && shortcutsDefaultFacts.rowCount === 16,
      ...shortcutsDefaultFacts,
    },
    screenshot: shortcutsDefaultShot.name,
  })
}
report.assertions.push({
  id: 'p06-settings-shortcuts-entry-and-default',
  ok: shortcutsDefaultFacts.current === 'page' && shortcutsDefaultFacts.headerP?.includes('本机设置已读取') === true && shortcutsDefaultFacts.rowCount === 16,
  detail: JSON.stringify(shortcutsDefaultFacts),
})

// 13. QDR.P06.settings.shortcuts.search.voice
await setInputValue('section[aria-label="快捷键"] input[aria-label="搜索快捷键"]', '语音')
const shortcutsVoiceShot = await screenshotTo('sage-p06-settings-shortcuts-search-voice.png')
report.screenshots.push(shortcutsVoiceShot)
const shortcutsVoiceFacts = await evaluate(`(() => {
  const pane = document.querySelector('section[aria-label="快捷键"]')
  const rows = Array.from(pane?.querySelectorAll('.settings-observed-row strong') ?? []).map(s => s.textContent?.trim())
  return { rowCount: rows.length, rows }
})()`)
report.rows.push({
  id: 'QDR.P06.settings.shortcuts.search.voice',
  input: { observed: true, trigger: '快捷键搜索输入“语音”' },
  result: { observed: shortcutsVoiceFacts.rowCount === 4, ...shortcutsVoiceFacts },
  screenshot: shortcutsVoiceShot.name,
})
report.assertions.push({
  id: 'p06-settings-shortcuts-search-voice',
  ok: shortcutsVoiceFacts.rowCount === 4,
  detail: JSON.stringify(shortcutsVoiceFacts),
})

// 14. QDR.P06.settings.shortcuts.search.empty
await setInputValue('section[aria-label="快捷键"] input[aria-label="搜索快捷键"]', 'sanbao-fixture-no-match-20260921')
const shortcutsEmptyShot = await screenshotTo('sage-p06-settings-shortcuts-search-empty.png')
report.screenshots.push(shortcutsEmptyShot)
const shortcutsEmptyFacts = await evaluate(`(() => {
  const pane = document.querySelector('section[aria-label="快捷键"]')
  const emptyText = pane?.querySelector('.settings-nav-empty')?.textContent?.trim() ?? null
  const rowCount = pane?.querySelectorAll('.settings-observed-row').length ?? -1
  return { emptyText, rowCount }
})()`)
await click('section[aria-label="快捷键"] button[aria-label="清空搜索"]')
await waitFor(`document.querySelectorAll('section[aria-label="快捷键"] .settings-observed-row').length === 16`, 'shortcuts restored after clear')
report.rows.push({
  id: 'QDR.P06.settings.shortcuts.search.empty',
  input: { observed: true, trigger: '快捷键搜索输入专用无匹配查询' },
  result: {
    observed: shortcutsEmptyFacts.rowCount === 0 && shortcutsEmptyFacts.emptyText?.includes('sanbao-fixture-no-match-20260921') === true,
    ...shortcutsEmptyFacts,
    clearedRestored: true,
  },
  screenshot: shortcutsEmptyShot.name,
})
report.assertions.push({
  id: 'p06-settings-shortcuts-search-empty',
  ok: shortcutsEmptyFacts.rowCount === 0 && shortcutsEmptyFacts.emptyText?.includes('sanbao-fixture-no-match-20260921') === true,
  detail: JSON.stringify(shortcutsEmptyFacts),
})

// 15. QDR.P06.settings.shortcuts.send-menu.open
await click('#settings-shortcuts-send-trigger')
await waitFor(`document.querySelector('#settings-shortcuts-send-options[role="listbox"]') !== null`, 'send shortcut menu open')
await frame()
const shortcutsSendShot = await screenshotTo('sage-p06-settings-shortcuts-send-menu-open.png')
report.screenshots.push(shortcutsSendShot)
const shortcutsSendFacts = await evaluate(`(() => {
  const trigger = document.querySelector('#settings-shortcuts-send-trigger')
  const listbox = document.querySelector('#settings-shortcuts-send-options[role="listbox"]')
  const options = Array.from(listbox?.querySelectorAll('[role="option"] > span:first-child') ?? []).map(n => n.textContent?.trim())
  const selected = listbox?.querySelector('[role="option"][aria-selected="true"] > span:first-child')?.textContent?.trim() ?? null
  return { expanded: trigger?.getAttribute('aria-expanded'), options, selected }
})()`)
await pressKey('Escape', 'Escape', 27)
await waitFor(`document.querySelector('#settings-shortcuts-send-options') === null`, 'send shortcut menu closed on Escape')
report.rows.push({
  id: 'QDR.P06.settings.shortcuts.send-menu.open',
  input: { observed: true, trigger: '快捷键 → 打开发送消息组合框' },
  result: {
    observed: shortcutsSendFacts.expanded === 'true' && shortcutsSendFacts.options.join(',') === 'Enter,⌘ Enter' && shortcutsSendFacts.selected === 'Enter',
    ...shortcutsSendFacts,
    exitRestored: true,
  },
  screenshot: shortcutsSendShot.name,
})
report.assertions.push({
  id: 'p06-settings-shortcuts-send-menu-open',
  ok: shortcutsSendFacts.expanded === 'true' && shortcutsSendFacts.options.join(',') === 'Enter,⌘ Enter' && shortcutsSendFacts.selected === 'Enter',
  detail: JSON.stringify(shortcutsSendFacts),
})

// 16. QDR.P06.settings.shortcuts.edit.settings
await click('section[aria-label="快捷键"] button[aria-label="修改 设置 快捷键"]')
await waitFor(`document.querySelector('[role="dialog"][aria-label="修改“设置”快捷键"]') !== null`, 'edit settings shortcut modal open')
await frame()
const shortcutsEditShot = await screenshotTo('sage-p06-settings-shortcuts-edit-settings.png')
report.screenshots.push(shortcutsEditShot)
const shortcutsEditFacts = await evaluate(`(() => {
  const modal = document.querySelector('[role="dialog"][aria-label="修改“设置”快捷键"]')
  const recordDisabled = modal?.querySelector('button[aria-label="按下新快捷键"]')?.disabled ?? null
  const saveDisabled = modal?.querySelector('button[aria-label="保存快捷键"]')?.disabled ?? null
  return { modalPresent: modal !== null, recordDisabled, saveDisabled }
})()`)
await click('[role="dialog"][aria-label="修改“设置”快捷键"] button[aria-label="取消修改"]')
await waitFor(`document.querySelector('[role="dialog"][aria-label="修改“设置”快捷键"]') === null`, 'edit settings shortcut modal closed')
report.rows.push({
  id: 'QDR.P06.settings.shortcuts.edit.settings',
  input: { observed: true, trigger: '点击“修改 设置 快捷键”' },
  result: {
    observed: shortcutsEditFacts.modalPresent === true && shortcutsEditFacts.recordDisabled === true && shortcutsEditFacts.saveDisabled === true,
    ...shortcutsEditFacts,
    exitRestored: true,
  },
  screenshot: shortcutsEditShot.name,
})
report.assertions.push({
  id: 'p06-settings-shortcuts-edit-settings',
  ok: shortcutsEditFacts.modalPresent === true && shortcutsEditFacts.recordDisabled === true && shortcutsEditFacts.saveDisabled === true,
  detail: JSON.stringify(shortcutsEditFacts),
})

// 17. QDR.P06.settings.voice.shortcut.edit
await click('button[aria-label="设置项 语音"]')
await waitFor(`document.querySelector('section[aria-label="语音"]') !== null`, 'voice pane open')
await click('section[aria-label="语音"] button[aria-label="修改 实时语音快捷键 快捷键"]')
await waitFor(`document.querySelector('[role="dialog"][aria-label="修改“实时语音快捷键”快捷键"]') !== null`, 'voice shortcut edit modal open')
await frame()
const voiceShortcutShot = await screenshotTo('sage-p06-settings-voice-shortcut-edit.png')
report.screenshots.push(voiceShortcutShot)
const voiceShortcutFacts = await evaluate(`(() => {
  const modal = document.querySelector('[role="dialog"][aria-label="修改“实时语音快捷键”快捷键"]')
  const recordDisabled = modal?.querySelector('button[aria-label="按下新快捷键"]')?.disabled ?? null
  const saveDisabled = modal?.querySelector('button[aria-label="保存快捷键"]')?.disabled ?? null
  return { modalPresent: modal !== null, recordDisabled, saveDisabled }
})()`)
await click('[role="dialog"][aria-label="修改“实时语音快捷键”快捷键"] button[aria-label="取消修改"]')
await waitFor(`document.querySelector('[role="dialog"][aria-label="修改“实时语音快捷键”快捷键"]') === null`, 'voice shortcut modal closed')
report.rows.push({
  id: 'QDR.P06.settings.voice.shortcut.edit',
  input: { observed: true, trigger: '语音设置 → 点击“修改 实时语音快捷键 快捷键”' },
  result: {
    observed: voiceShortcutFacts.modalPresent === true && voiceShortcutFacts.recordDisabled === true && voiceShortcutFacts.saveDisabled === true,
    ...voiceShortcutFacts,
    exitRestored: true,
  },
  screenshot: voiceShortcutShot.name,
})
report.assertions.push({
  id: 'p06-settings-voice-shortcut-edit',
  ok: voiceShortcutFacts.modalPresent === true && voiceShortcutFacts.recordDisabled === true && voiceShortcutFacts.saveDisabled === true,
  detail: JSON.stringify(voiceShortcutFacts),
})

// ---- 320px narrow viewport check on Shortcuts settings ----
await click('button[aria-label="设置项 快捷键"]')
await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 700, deviceScaleFactor: 1, mobile: false })
await frame()
const shortcuts320Shot = await screenshotTo('sage-p06-settings-shortcuts-320.png')
report.screenshots.push(shortcuts320Shot)
const shortcuts320Facts = await evaluate(`({
  innerWidth: window.innerWidth,
  scrollWidth: document.documentElement.scrollWidth,
  theme: document.documentElement.getAttribute('data-sage-theme-effective'),
  density: document.documentElement.getAttribute('data-sage-density'),
})`)
await pageSocket.send('Emulation.clearDeviceMetricsOverride')
await frame()
report.va.shortcuts320 = shortcuts320Facts
report.assertions.push({
  id: 'shortcuts-320-no-horizontal-overflow',
  ok: shortcuts320Facts.scrollWidth <= 320,
  detail: JSON.stringify(shortcuts320Facts),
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
  const afterExt = await evaluate(`fetch('/.sage/extensions', { cache: 'no-store' }).then(r => r.json())`)
  const afterSettings = await evaluate(`fetch('/.sage/settings', { cache: 'no-store' }).then(r => r.json())`)
  const afterShot = await screenshotTo('sage-p04-p06-batch-after-restart.png')
  report.screenshots.push(afterShot)
  report.restart.performed = true
  report.restart.after = { extensionsState: afterExt?.state ?? null, settingsState: afterSettings?.state ?? null }
  report.assertions.push({
    id: 'restart-restores-extensions-and-settings',
    ok: afterExt?.state === 'read' && afterSettings?.state === 'read',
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
console.log(`capture-p04-p06-batch: ${report.assertions.filter(a => a.ok).length}/${report.assertions.length} assertions passed`)
console.log(`capture-p04-p06-batch: rows=${report.rows.filter(r => r.satisfiable).length}/${report.rows.length}; restart=${report.restart.performed}`)
console.log(`capture-p04-p06-batch: wrote ${RESULT}`)
if (!report.passed) process.exit(2)
process.exit(0)
