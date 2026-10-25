#!/usr/bin/env node
/**
 * capture-o02-voice-shortcuts-visual.mjs —— O02 输入区上下文菜单（5 行）+ P06 语音下拉菜单（4 行）
 * 的真机 EA + VA 读数（2026-10-25 批，9 行）。
 *
 * 范围：
 *   - QDR.O02.goal.mode.active
 *   - QDR.O02.plan.mode.active
 *   - QDR.O02.sites.templates.open
 *   - QDR.O02.skills.menu.open
 *   - QDR.O02.plugins.menu.open
 *   - QDR.P06.settings.voice.tone.open
 *   - QDR.P06.settings.voice.speed.open
 *   - QDR.P06.settings.voice.duration.open
 *   - QDR.P06.settings.voice.input-device.open
 *
 * 约定与 capture-obs04-profile-plugins-visual.mjs 一致：CDP 真实坐标点击（Input.dispatchMouseEvent）
 * 与真实键盘事件（Input.dispatchKeyEvent）；重启 spawn 走 scripts/lib/real-node.mjs 的 nodeCommand()。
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
const OUT = value('--out', join(SAGE_ROOT, 'assets', 'sage-reference', 'screenshots', '2026-10-25-o02-voice'))
const RESULT = value('--result', join(SAGE_ROOT, 'docs', 'notes', 'implemented', 'surface', 'evidence', '2026-10-25-o02-voice-acceptance-result.json'))
const NO_RESTART = flag('--no-restart')
const REQUESTED_CONTENT = { width: 1270, height: 919 }

mkdirSync(OUT, { recursive: true })
mkdirSync(join(RESULT, '..'), { recursive: true })

const instrumentError = (message) => { console.error(`capture-o02-voice: ${message}`); process.exit(1) }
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

const redactHome = (val) => typeof val === 'string' ? val.split(homedir()).join('<HOME>') : val

const report = {
  schemaVersion: 1,
  kind: 'sage.o02-voice-acceptance.v1',
  recordedBy: 'apps/sage-shell/scripts/capture-o02-voice-shortcuts-visual.mjs',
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

// Ensure we are on 新任务 home surface with empty composer
const onSettings = await evaluate(`document.querySelector('nav[aria-label="设置导航"]') !== null`)
if (onSettings) {
  await click('button[aria-label="返回应用"]')
  await waitFor(`document.querySelector('nav[aria-label="设置导航"]') === null`, 'returned to app')
}
await click('button[aria-label="新任务"]')
await waitFor(`document.querySelector('textarea[aria-label="任务输入"]') !== null`, 'composer visible')
await frame()

// ---- Row 1: QDR.O02.goal.mode.active ----
await click('button[aria-label="添加上下文"]')
await waitFor(`document.querySelector('#desktop-context-menu[role="menu"]') !== null`, 'context menu open for goal')
await click('#desktop-context-menu button[aria-label="目标"]')
await waitFor(`document.querySelector('span[aria-label="目标模式已开启"]') !== null`, 'goal mode chip rendered')
await frame()
const goalShot = await screenshotTo('sage-o02-goal-mode-active.png')
report.screenshots.push(goalShot)
const goalFacts = await evaluate(`(() => {
  const chip = document.querySelector('span[aria-label="目标模式已开启"]')
  return {
    chipPresent: chip !== null,
    text: chip?.textContent?.trim() ?? null,
    activeElementLabel: document.activeElement?.getAttribute?.('aria-label') ?? null,
  }
})()`)
await click('button[aria-label="关闭目标模式"]')
await waitFor(`document.querySelector('span[aria-label="目标模式已开启"]') === null`, 'goal mode chip closed')
report.rows.push({
  id: 'QDR.O02.goal.mode.active',
  input: { observed: true, trigger: '添加上下文 → 目标' },
  result: { observed: goalFacts.chipPresent === true && goalFacts.text?.startsWith('目标') === true, ...goalFacts, exitRestored: true },
  screenshot: goalShot.name,
})
report.assertions.push({
  id: 'o02-goal-mode-active',
  ok: goalFacts.chipPresent === true && goalFacts.text?.startsWith('目标') === true,
  detail: JSON.stringify(goalFacts),
})

// ---- Row 2: QDR.O02.plan.mode.active ----
await click('button[aria-label="添加上下文"]')
await waitFor(`document.querySelector('#desktop-context-menu[role="menu"]') !== null`, 'context menu open for plan')
await click('#desktop-context-menu button[aria-label="计划"]')
await waitFor(`document.querySelector('span[aria-label="计划模式已开启"]') !== null`, 'plan mode chip rendered')
await frame()
const planShot = await screenshotTo('sage-o02-plan-mode-active.png')
report.screenshots.push(planShot)
const planFacts = await evaluate(`(() => {
  const chip = document.querySelector('span[aria-label="计划模式已开启"]')
  return {
    chipPresent: chip !== null,
    text: chip?.textContent?.trim() ?? null,
    goalChipPresent: document.querySelector('span[aria-label="目标模式已开启"]') !== null,
  }
})()`)
await click('button[aria-label="关闭计划模式"]')
await waitFor(`document.querySelector('span[aria-label="计划模式已开启"]') === null`, 'plan mode chip closed')
report.rows.push({
  id: 'QDR.O02.plan.mode.active',
  input: { observed: true, trigger: '添加上下文 → 计划' },
  result: { observed: planFacts.chipPresent === true && planFacts.text?.startsWith('计划') === true && planFacts.goalChipPresent === false, ...planFacts, exitRestored: true },
  screenshot: planShot.name,
})
report.assertions.push({
  id: 'o02-plan-mode-active',
  ok: planFacts.chipPresent === true && planFacts.text?.startsWith('计划') === true && planFacts.goalChipPresent === false,
  detail: JSON.stringify(planFacts),
})

// ---- Row 3: QDR.O02.sites.templates.open ----
await click('button[aria-label="添加上下文"]')
await waitFor(`document.querySelector('#desktop-context-menu[role="menu"]') !== null`, 'context menu open for sites')
await click('#desktop-context-menu button[aria-label="站点"]')
await waitFor(`document.querySelector('section[aria-label="站点起步模板"]') !== null`, 'site templates panel open')
await frame()
const sitesShot = await screenshotTo('sage-o02-sites-templates-open.png')
report.screenshots.push(sitesShot)
const sitesFacts = await evaluate(`(() => {
  const panel = document.querySelector('section[aria-label="站点起步模板"]')
  const tabs = Array.from(panel?.querySelectorAll('[role="tab"]') ?? []).map(t => t.textContent?.trim())
  const cards = Array.from(panel?.querySelectorAll('.composer-site-entries .composer-site-entry > span:first-child') ?? []).map(c => c.textContent?.trim())
  const siteChip = document.querySelector('.composer-context-chip.site')
  return { panelPresent: panel !== null, siteChipPresent: siteChip !== null, tabs, cards }
})()`)
await click('button[aria-label="收起模板"]')
await waitFor(`document.querySelector('section[aria-label="站点起步模板"]') === null`, 'site templates collapsed')
const siteChipSurvived = await evaluate(`document.querySelector('.composer-context-chip.site') !== null`)
await click('button[aria-label="移除站点"]')
await waitFor(`document.querySelector('.composer-context-chip.site') === null`, 'site chip removed')
report.rows.push({
  id: 'QDR.O02.sites.templates.open',
  input: { observed: true, trigger: '添加上下文 → 站点' },
  result: {
    observed: sitesFacts.panelPresent === true && sitesFacts.tabs.length === 6 && sitesFacts.cards.length === 10 && siteChipSurvived === true,
    ...sitesFacts,
    siteChipSurvivedAfterCollapse: siteChipSurvived,
  },
  screenshot: sitesShot.name,
})
report.assertions.push({
  id: 'o02-sites-templates-open',
  ok: sitesFacts.panelPresent === true && sitesFacts.tabs.length === 6 && sitesFacts.cards.length === 10 && siteChipSurvived === true,
  detail: JSON.stringify({ tabs: sitesFacts.tabs.length, cards: sitesFacts.cards.length, siteChipSurvived }),
})

// ---- Row 4: QDR.O02.skills.menu.open ----
await click('button[aria-label="添加上下文"]')
await waitFor(`document.querySelector('#desktop-context-menu[role="menu"]') !== null`, 'context menu open for skills')
await click('#desktop-context-menu button[aria-label="技能"]')
await waitFor(`document.querySelector('[role="menu"][aria-label="技能选择"]') !== null`, 'skills submenu open')
await frame()
const skillsShot = await screenshotTo('sage-o02-skills-menu-open.png')
report.screenshots.push(skillsShot)
const skillsFacts = await evaluate(`(() => {
  const menu = document.querySelector('[role="menu"][aria-label="技能选择"]')
  const search = menu?.querySelector('input[aria-label="搜索技能"]')
  const note = menu?.querySelector('.context-files-note')?.textContent?.trim() ?? null
  const items = Array.from(menu?.querySelectorAll('[role="menuitem"]') ?? []).map(i => i.textContent?.trim())
  return { menuPresent: menu !== null, searchPresent: search !== null, note, itemCount: items.length }
})()`)
await pressKey('Escape', 'Escape', 27)
await waitFor(`document.querySelector('#desktop-context-menu[role="menu"]') === null`, 'context menu closed on Escape')
report.rows.push({
  id: 'QDR.O02.skills.menu.open',
  input: { observed: true, trigger: '添加上下文 → 技能' },
  result: {
    observed: skillsFacts.menuPresent === true && skillsFacts.searchPresent === true,
    ...skillsFacts,
  },
  screenshot: skillsShot.name,
})
report.assertions.push({
  id: 'o02-skills-menu-open',
  ok: skillsFacts.menuPresent === true && skillsFacts.searchPresent === true,
  detail: JSON.stringify(skillsFacts),
})

// ---- Row 5: QDR.O02.plugins.menu.open ----
await click('button[aria-label="添加上下文"]')
await waitFor(`document.querySelector('#desktop-context-menu[role="menu"]') !== null`, 'context menu open for plugins')
await click('#desktop-context-menu button[aria-label="插件"]')
await waitFor(`document.querySelector('[role="menu"][aria-label="插件选择"]') !== null`, 'plugins submenu open')
await frame()
const pluginsShot = await screenshotTo('sage-o02-plugins-menu-open.png')
report.screenshots.push(pluginsShot)
const pluginsFacts = await evaluate(`(() => {
  const menu = document.querySelector('[role="menu"][aria-label="插件选择"]')
  const search = menu?.querySelector('input[aria-label="搜索插件"]')
  const note = menu?.querySelector('.context-files-note')?.textContent?.trim() ?? null
  const items = Array.from(menu?.querySelectorAll('[role="menuitem"]') ?? []).map(i => i.textContent?.trim())
  return { menuPresent: menu !== null, searchPresent: search !== null, note, itemCount: items.length }
})()`)
await pressKey('Escape', 'Escape', 27)
await waitFor(`document.querySelector('#desktop-context-menu[role="menu"]') === null`, 'context menu closed on Escape after plugins')
report.rows.push({
  id: 'QDR.O02.plugins.menu.open',
  input: { observed: true, trigger: '添加上下文 → 插件' },
  result: {
    observed: pluginsFacts.menuPresent === true && pluginsFacts.searchPresent === true,
    ...pluginsFacts,
  },
  screenshot: pluginsShot.name,
})
report.assertions.push({
  id: 'o02-plugins-menu-open',
  ok: pluginsFacts.menuPresent === true && pluginsFacts.searchPresent === true,
  detail: JSON.stringify(pluginsFacts),
})

// ---- Navigate to Settings -> 语音 ----
await click('button[aria-label="账号与设置"]')
await waitFor(`document.querySelector('[role="menu"][aria-label="账号菜单"]') !== null`, 'account menu open')
await click('button[aria-label="账号与设置页"]')
await waitFor(`document.querySelector('nav[aria-label="设置导航"]') !== null`, 'settings open')
await click('button[aria-label="设置项 语音"]')
await waitFor(`document.querySelector('section[aria-label="语音"]') !== null`, 'voice pane open')
await frame()

// ---- Row 6: QDR.P06.settings.voice.tone.open ----
await click('#voice-tone-trigger')
await waitFor(`document.querySelector('#voice-tone-options[role="listbox"]') !== null`, 'voice tone listbox open')
await frame()
const toneShot = await screenshotTo('sage-p06-voice-tone-open.png')
report.screenshots.push(toneShot)
const toneFacts = await evaluate(`(() => {
  const trigger = document.querySelector('#voice-tone-trigger')
  const listbox = document.querySelector('#voice-tone-options[role="listbox"]')
  const options = Array.from(listbox?.querySelectorAll('[role="option"] > span:first-child') ?? []).map(n => n.textContent?.trim())
  const selected = listbox?.querySelector('[role="option"][aria-selected="true"] > span:first-child')?.textContent?.trim() ?? null
  return { expanded: trigger?.getAttribute('aria-expanded'), options, selected }
})()`)
await pressKey('Escape', 'Escape', 27)
await waitFor(`document.querySelector('#voice-tone-options') === null`, 'voice tone listbox closed on Escape')
const toneAfterEscape = await evaluate(`document.querySelector('#voice-tone-trigger')?.textContent?.trim()`)
report.rows.push({
  id: 'QDR.P06.settings.voice.tone.open',
  input: { observed: true, trigger: '打开语音设置的音色下拉' },
  result: {
    observed: toneFacts.expanded === 'true' && toneFacts.options.length === 7 && toneFacts.selected === 'Amy' && toneAfterEscape === 'Amy',
    ...toneFacts,
    afterEscape: toneAfterEscape,
  },
  screenshot: toneShot.name,
})
report.assertions.push({
  id: 'p06-voice-tone-open',
  ok: toneFacts.expanded === 'true' && toneFacts.options.length === 7 && toneFacts.selected === 'Amy' && toneAfterEscape === 'Amy',
  detail: JSON.stringify({ ...toneFacts, afterEscape: toneAfterEscape }),
})

// ---- Row 7: QDR.P06.settings.voice.speed.open ----
await click('#voice-speed-trigger')
await waitFor(`document.querySelector('#voice-speed-options[role="listbox"]') !== null`, 'voice speed listbox open')
await frame()
const speedShot = await screenshotTo('sage-p06-voice-speed-open.png')
report.screenshots.push(speedShot)
const speedFacts = await evaluate(`(() => {
  const trigger = document.querySelector('#voice-speed-trigger')
  const listbox = document.querySelector('#voice-speed-options[role="listbox"]')
  const options = Array.from(listbox?.querySelectorAll('[role="option"] > span:first-child') ?? []).map(n => n.textContent?.trim())
  const selected = listbox?.querySelector('[role="option"][aria-selected="true"] > span:first-child')?.textContent?.trim() ?? null
  return { expanded: trigger?.getAttribute('aria-expanded'), options, selected }
})()`)
await pressKey('Escape', 'Escape', 27)
await waitFor(`document.querySelector('#voice-speed-options') === null`, 'voice speed listbox closed on Escape')
const speedAfterEscape = await evaluate(`document.querySelector('#voice-speed-trigger')?.textContent?.trim()`)
report.rows.push({
  id: 'QDR.P06.settings.voice.speed.open',
  input: { observed: true, trigger: '打开语音设置的语速下拉' },
  result: {
    observed: speedFacts.expanded === 'true' && speedFacts.options.join(',') === '慢速,正常,快速' && speedFacts.selected === '正常' && speedAfterEscape === '正常',
    ...speedFacts,
    afterEscape: speedAfterEscape,
  },
  screenshot: speedShot.name,
})
report.assertions.push({
  id: 'p06-voice-speed-open',
  ok: speedFacts.expanded === 'true' && speedFacts.options.join(',') === '慢速,正常,快速' && speedFacts.selected === '正常' && speedAfterEscape === '正常',
  detail: JSON.stringify({ ...speedFacts, afterEscape: speedAfterEscape }),
})

// ---- Row 8: QDR.P06.settings.voice.duration.open ----
await click('#voice-duration-trigger')
await waitFor(`document.querySelector('#voice-duration-options[role="listbox"]') !== null`, 'voice duration listbox open')
await frame()
const durationShot = await screenshotTo('sage-p06-voice-duration-open.png')
report.screenshots.push(durationShot)
const durationFacts = await evaluate(`(() => {
  const trigger = document.querySelector('#voice-duration-trigger')
  const listbox = document.querySelector('#voice-duration-options[role="listbox"]')
  const options = Array.from(listbox?.querySelectorAll('[role="option"] > span:first-child') ?? []).map(n => n.textContent?.trim())
  const selected = listbox?.querySelector('[role="option"][aria-selected="true"] > span:first-child')?.textContent?.trim() ?? null
  const upward = listbox?.classList.contains('settings-voice-options-up') ?? false
  return { expanded: trigger?.getAttribute('aria-expanded'), options, selected, upward }
})()`)
await pressKey('Escape', 'Escape', 27)
await waitFor(`document.querySelector('#voice-duration-options') === null`, 'voice duration listbox closed on Escape')
const durationAfterEscape = await evaluate(`document.querySelector('#voice-duration-trigger')?.textContent?.trim()`)
report.rows.push({
  id: 'QDR.P06.settings.voice.duration.open',
  input: { observed: true, trigger: '打开语音设置的录音纪要最长时长下拉' },
  result: {
    observed: durationFacts.expanded === 'true' && durationFacts.options.join(',') === '5 分钟,7 分钟,10 分钟' && durationFacts.selected === '5 分钟' && durationFacts.upward === true && durationAfterEscape === '5 分钟',
    ...durationFacts,
    afterEscape: durationAfterEscape,
  },
  screenshot: durationShot.name,
})
report.assertions.push({
  id: 'p06-voice-duration-open',
  ok: durationFacts.expanded === 'true' && durationFacts.options.join(',') === '5 分钟,7 分钟,10 分钟' && durationFacts.selected === '5 分钟' && durationFacts.upward === true && durationAfterEscape === '5 分钟',
  detail: JSON.stringify({ ...durationFacts, afterEscape: durationAfterEscape }),
})

// ---- Row 9: QDR.P06.settings.voice.input-device.open ----
await click('#voice-input-device-trigger')
await waitFor(`document.querySelector('#voice-input-device-options[role="listbox"]') !== null`, 'voice input-device listbox open')
await frame()
const deviceShot = await screenshotTo('sage-p06-voice-input-device-open.png')
report.screenshots.push(deviceShot)
const deviceFacts = await evaluate(`(() => {
  const trigger = document.querySelector('#voice-input-device-trigger')
  const listbox = document.querySelector('#voice-input-device-options[role="listbox"]')
  const options = Array.from(listbox?.querySelectorAll('[role="option"] > span:first-child') ?? []).map(n => n.textContent?.trim())
  const selected = listbox?.querySelector('[role="option"][aria-selected="true"] > span:first-child')?.textContent?.trim() ?? null
  return { expanded: trigger?.getAttribute('aria-expanded'), options, selected }
})()`)
await pressKey('Escape', 'Escape', 27)
await waitFor(`document.querySelector('#voice-input-device-options') === null`, 'voice input-device listbox closed on Escape')
const deviceAfterEscape = await evaluate(`document.querySelector('#voice-input-device-trigger')?.textContent?.trim()`)
report.rows.push({
  id: 'QDR.P06.settings.voice.input-device.open',
  input: { observed: true, trigger: '打开语音设置的输入设备菜单' },
  result: {
    observed: deviceFacts.expanded === 'true' && deviceFacts.options.length === 3 && deviceFacts.selected === '自动' && deviceAfterEscape === '自动',
    ...deviceFacts,
    afterEscape: deviceAfterEscape,
  },
  screenshot: deviceShot.name,
})
report.assertions.push({
  id: 'p06-voice-input-device-open',
  ok: deviceFacts.expanded === 'true' && deviceFacts.options.length === 3 && deviceFacts.selected === '自动' && deviceAfterEscape === '自动',
  detail: JSON.stringify({ ...deviceFacts, afterEscape: deviceAfterEscape }),
})

// ---- 320px narrow viewport check on Voice settings ----
await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 700, deviceScaleFactor: 1, mobile: false })
await frame()
const voice320Shot = await screenshotTo('sage-p06-voice-320.png')
report.screenshots.push(voice320Shot)
const voice320Facts = await evaluate(`({
  innerWidth: window.innerWidth,
  scrollWidth: document.documentElement.scrollWidth,
  theme: document.documentElement.getAttribute('data-sage-theme-effective'),
  density: document.documentElement.getAttribute('data-sage-density'),
})`)
await pageSocket.send('Emulation.clearDeviceMetricsOverride')
await frame()
report.va.voice320 = voice320Facts
report.assertions.push({
  id: 'voice-320-no-horizontal-overflow',
  ok: voice320Facts.scrollWidth <= 320,
  detail: JSON.stringify(voice320Facts),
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
  const afterAuth = await evaluate(`fetch('/.sage/bootstrap', { cache: 'no-store' }).then(r => r.json())`)
  const afterSettings = await evaluate(`fetch('/.sage/settings', { cache: 'no-store' }).then(r => r.json())`)
  const afterShot = await screenshotTo('sage-o02-voice-after-restart.png')
  report.screenshots.push(afterShot)
  report.restart.performed = true
  report.restart.after = { auth: afterAuth, settingsState: afterSettings?.state ?? null, speakVoice: afterSettings?.families?.voice?.speakVoice ?? null }
  report.assertions.push({
    id: 'restart-restores-auth-and-settings',
    ok: (afterAuth?.auth?.status ?? afterAuth?.auth) === 'signed-in' && afterSettings?.state === 'read',
    detail: JSON.stringify(report.restart.after),
  })
}

for (const row of report.rows) {
  row.restart = report.restart.performed ? { observed: true, after: report.restart.after } : { observed: false }
  row.satisfiable = row.input.observed === true && row.result.observed === true
}
report.assertions.push({
  id: 'nine-rows-satisfiable',
  ok: report.rows.length === 9 && report.rows.every(r => r.satisfiable === true),
  detail: report.rows.map(r => `${r.id}:${r.satisfiable}`).join(', '),
})
report.passed = report.assertions.every(a => a.ok === true)
report.finishedAt = await evaluate('new Date().toISOString()')
writeFileSync(RESULT, `${JSON.stringify(report, null, 2)}\n`)
console.log(`capture-o02-voice: ${report.assertions.filter(a => a.ok).length}/${report.assertions.length} assertions passed`)
console.log(`capture-o02-voice: rows=${report.rows.filter(r => r.satisfiable).length}/${report.rows.length}; restart=${report.restart.performed}`)
console.log(`capture-o02-voice: wrote ${RESULT}`)
if (!report.passed) process.exit(2)
process.exit(0)
