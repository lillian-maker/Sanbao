#!/usr/bin/env node
/**
 * capture-obs02-remaining-visual.mjs —— OBS02 知识中心与 Repo Wiki 剩余 10 行的真机 EA + VA 读数
 * （2026-10-25 批，10 行）。
 *
 * 范围：
 *   1. QDR.OBS02.knowledge.workspace-filter.open
 *   2. QDR.OBS02.knowledge.create.workspace
 *   3. QDR.OBS02.knowledge.create.ready
 *   4. QDR.OBS02.repo-wiki.default
 *   5. QDR.OBS02.repo-wiki.generated.empty
 *   6. QDR.OBS02.repo-wiki.list
 *   7. QDR.OBS02.repo-wiki.search.empty
 *   8. QDR.OBS02.repo-wiki.setup
 *   9. QDR.OBS02.repo-wiki.knowledge-cards
 *  10. QDR.OBS02.repo-wiki.knowledge-cards.wide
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
const OUT = value('--out', join(SAGE_ROOT, 'assets', 'sage-reference', 'screenshots', '2026-10-25-obs02-remaining'))
const RESULT = value('--result', join(SAGE_ROOT, 'docs', 'notes', 'implemented', 'surface', 'evidence', '2026-10-25-obs02-remaining-acceptance-result.json'))
const NO_RESTART = flag('--no-restart')
const REQUESTED_CONTENT = { width: 1270, height: 919 }
const redactHome = (val) => typeof val === 'string' ? val.split(homedir()).join('<HOME>') : val

mkdirSync(OUT, { recursive: true })
mkdirSync(join(RESULT, '..'), { recursive: true })

const instrumentError = (message) => { console.error(`capture-obs02-remaining: ${message}`); process.exit(1) }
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
const setInputValue = async (selector, text) => {
  await click(selector)
  await pageSocket.send('Input.insertText', { text })
  await frame()
}
const clearInput = async (selector) => {
  await evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(selector)})
    if (!input) return false
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '')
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
  kind: 'sage.obs02-remaining-acceptance.v1',
  recordedBy: 'apps/sage-shell/scripts/capture-obs02-remaining-visual.mjs',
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

// Ensure we are on 知识中心
const onSettings = await evaluate(`document.querySelector('nav[aria-label="设置导航"]') !== null`)
if (onSettings) {
  await click('button[aria-label="返回应用"]')
  await waitFor(`document.querySelector('nav[aria-label="设置导航"]') === null`, 'returned to app')
}
await click('button[aria-label="知识中心"]')
await waitFor(`document.querySelector('section[aria-label="知识中心"]') !== null`, 'knowledge centre open')
await waitFor(`(() => {
  const status = document.querySelector('section[aria-label="知识中心"] [role="status"]')
  return status !== null && !status.textContent.includes('knowledge-store-unavailable')
})()`, 'knowledge readout loaded', 15000)
await frame()

// ---- Row 1: QDR.OBS02.knowledge.workspace-filter.open ----
await click('section[aria-label="知识中心"] button[aria-label="全部工作区"]')
await waitFor(`document.querySelector('[role="menu"][aria-label="工作区筛选"]') !== null`, 'workspace filter menu open')
await frame()
const filterShot = await screenshotTo('sage-obs02-knowledge-workspace-filter-open.png')
report.screenshots.push(filterShot)
const filterFacts = await evaluate(`(() => {
  const menu = document.querySelector('[role="menu"][aria-label="工作区筛选"]')
  const items = Array.from(menu?.querySelectorAll('[role="menuitemradio"]') ?? []).map(b => b.textContent?.trim())
  return { menuPresent: menu !== null, items }
})()`)
await click('[role="menu"][aria-label="工作区筛选"] [role="menuitemradio"]:last-child')
await waitFor(`document.querySelector('[role="menu"][aria-label="工作区筛选"]') === null`, 'workspace filter menu closed after pick')
const filterButtonText = await evaluate(`document.querySelector('section[aria-label="知识中心"] button[aria-label="全部工作区"]')?.textContent?.trim()`)
// Restore to 全部工作区
await click('section[aria-label="知识中心"] button[aria-label="全部工作区"]')
await waitFor(`document.querySelector('[role="menu"][aria-label="工作区筛选"]') !== null`, 'workspace filter menu reopen')
await click('[role="menu"][aria-label="工作区筛选"] [role="menuitemradio"]:first-child')
await waitFor(`document.querySelector('[role="menu"][aria-label="工作区筛选"]') === null`, 'workspace filter menu restored')
report.rows.push({
  id: 'QDR.OBS02.knowledge.workspace-filter.open',
  input: { observed: true, trigger: '知识库 → 全部工作区' },
  result: {
    observed: filterFacts.menuPresent === true && filterFacts.items.includes('全部工作区') && filterFacts.items.includes('Sage') && filterButtonText === 'Sage',
    ...filterFacts,
    pickedButtonText: filterButtonText,
  },
  screenshot: filterShot.name,
})
report.assertions.push({
  id: 'obs02-workspace-filter-open',
  ok: filterFacts.menuPresent === true && filterFacts.items.includes('全部工作区') && filterFacts.items.includes('Sage') && filterButtonText === 'Sage',
  detail: JSON.stringify({ ...filterFacts, filterButtonText }),
})

// ---- Row 2: QDR.OBS02.knowledge.create.workspace ----
await click('section[aria-label="知识中心"] button[aria-label="创建知识库"]')
await waitFor(`document.querySelector('[role="dialog"][aria-label="创建知识库"]') !== null`, 'create knowledge dialog open')
await click('[role="dialog"][aria-label="创建知识库"] input[aria-label="工作区"]')
await waitFor(`document.querySelector('[role="dialog"][aria-label="创建知识库"] button[aria-label="选择工作区"]') !== null`, 'workspace scope controls visible')
await click('[role="dialog"][aria-label="创建知识库"] button[aria-label="选择工作区"]')
await waitFor(`document.querySelector('[role="menu"][aria-label="工作区列表"]') !== null`, 'workspace menu in dialog open')
await frame()
const createWsShot = await screenshotTo('sage-obs02-knowledge-create-workspace.png')
report.screenshots.push(createWsShot)
const createWsFacts = await evaluate(`(() => {
  const dialog = document.querySelector('[role="dialog"][aria-label="创建知识库"]')
  const menu = dialog?.querySelector('[role="menu"][aria-label="工作区列表"]')
  const options = Array.from(menu?.querySelectorAll('[role="menuitemcheckbox"]') ?? []).map(b => b.textContent?.trim())
  const createDisabled = dialog?.querySelector('button[aria-label="创建"]')?.disabled ?? null
  return { menuPresent: menu !== null, options, createDisabled }
})()`)
report.rows.push({
  id: 'QDR.OBS02.knowledge.create.workspace',
  input: { observed: true, trigger: '创建知识库弹窗 → 工作区生效范围 → 选择工作区' },
  result: {
    observed: createWsFacts.menuPresent === true && createWsFacts.options.includes('Sage') && createWsFacts.createDisabled === true,
    ...createWsFacts,
  },
  screenshot: createWsShot.name,
})
report.assertions.push({
  id: 'obs02-knowledge-create-workspace',
  ok: createWsFacts.menuPresent === true && createWsFacts.options.includes('Sage') && createWsFacts.createDisabled === true,
  detail: JSON.stringify(createWsFacts),
})

// ---- Row 3: QDR.OBS02.knowledge.create.ready ----
await click('[role="menu"][aria-label="工作区列表"] button[aria-label="工作区选项 Sage"]')
await click('[role="dialog"][aria-label="创建知识库"] button[aria-label="选择工作区"]')
await setInputValue('[role="dialog"][aria-label="创建知识库"] input[aria-label="知识库名称"]', '示例知识库')
await frame()
const createReadyShot = await screenshotTo('sage-obs02-knowledge-create-ready.png')
report.screenshots.push(createReadyShot)
const createReadyFacts = await evaluate(`(() => {
  const dialog = document.querySelector('[role="dialog"][aria-label="创建知识库"]')
  const nameVal = dialog?.querySelector('input[aria-label="知识库名称"]')?.value ?? null
  const chips = Array.from(dialog?.querySelectorAll('[aria-label="已选工作区"] .knowledge-chip') ?? []).map(c => c.textContent?.trim())
  const createDisabled = dialog?.querySelector('button[aria-label="创建"]')?.disabled ?? null
  return { nameVal, chips, createDisabled }
})()`)
await click('[role="dialog"][aria-label="创建知识库"] button[aria-label="取消"]')
await waitFor(`document.querySelector('[role="dialog"][aria-label="创建知识库"]') === null`, 'create dialog cancelled')
report.rows.push({
  id: 'QDR.OBS02.knowledge.create.ready',
  input: { observed: true, trigger: '勾选工作区并输入示例知识库名称' },
  result: {
    observed: createReadyFacts.nameVal === '示例知识库' && createReadyFacts.chips.includes('Sage') && createReadyFacts.createDisabled === false,
    ...createReadyFacts,
  },
  screenshot: createReadyShot.name,
})
report.assertions.push({
  id: 'obs02-knowledge-create-ready',
  ok: createReadyFacts.nameVal === '示例知识库' && createReadyFacts.chips.includes('Sage') && createReadyFacts.createDisabled === false,
  detail: JSON.stringify(createReadyFacts),
})

// ---- Row 4: QDR.OBS02.repo-wiki.default ----
await click('section[aria-label="知识中心"] [role="tab"][aria-label="Repo Wiki"]')
await waitFor(`document.querySelector('[aria-label="Repo Wiki 项目"]') !== null`, 'Repo Wiki projects rendered')
await frame()
const rwDefaultShot = await screenshotTo('sage-obs02-repo-wiki-default.png')
report.screenshots.push(rwDefaultShot)
const rwDefaultFacts = await evaluate(`(() => {
  const list = document.querySelector('[aria-label="Repo Wiki 项目"]')
  const layout = list?.getAttribute('data-layout') ?? null
  const titles = Array.from(list?.querySelectorAll('.repo-wiki-project-title') ?? []).map(b => b.textContent?.trim())
  const statuses = Array.from(list?.querySelectorAll('.repo-wiki-project-state') ?? []).map(s => s.textContent?.trim())
  const filters = Array.from(document.querySelectorAll('[aria-label="Repo Wiki 筛选"] > button[aria-pressed]')).map(b => ({ label: b.textContent?.trim(), pressed: b.getAttribute('aria-pressed') }))
  return { layout, titles, statuses, filters }
})()`)
report.rows.push({
  id: 'QDR.OBS02.repo-wiki.default',
  input: { observed: true, trigger: '知识中心 → Repo Wiki' },
  result: {
    observed: rwDefaultFacts.layout === '卡片' && rwDefaultFacts.titles.includes('Sage') && rwDefaultFacts.statuses.includes('未生成'),
    ...rwDefaultFacts,
  },
  screenshot: rwDefaultShot.name,
})
report.assertions.push({
  id: 'obs02-repo-wiki-default',
  ok: rwDefaultFacts.layout === '卡片' && rwDefaultFacts.titles.includes('Sage') && rwDefaultFacts.statuses.includes('未生成'),
  detail: JSON.stringify(rwDefaultFacts),
})

// ---- Row 5: QDR.OBS02.repo-wiki.generated.empty ----
await evaluate(`(() => {
  const btn = Array.from(document.querySelectorAll('[aria-label="Repo Wiki 筛选"] > button[aria-pressed]')).find(b => b.textContent?.trim() === '已生成')
  btn?.click()
})()`)
await frame()
const rwGenEmptyShot = await screenshotTo('sage-obs02-repo-wiki-generated-empty.png')
report.screenshots.push(rwGenEmptyShot)
const rwGenEmptyFacts = await evaluate(`(() => {
  const dirText = document.querySelector('[aria-label="Wiki 目录"]')?.textContent ?? ''
  const projectList = document.querySelector('[aria-label="Repo Wiki 项目"]')
  return { hasGeneratedEmptyCopy: dirText.includes('没有已生成的项目'), projectListPresent: projectList !== null }
})()`)
// Restore 全部
await evaluate(`(() => {
  const btn = Array.from(document.querySelectorAll('[aria-label="Repo Wiki 筛选"] > button[aria-pressed]')).find(b => b.textContent?.trim() === '全部')
  btn?.click()
})()`)
await waitFor(`document.querySelector('[aria-label="Repo Wiki 项目"]') !== null`, 'Repo Wiki projects restored after 全部')
report.rows.push({
  id: 'QDR.OBS02.repo-wiki.generated.empty',
  input: { observed: true, trigger: 'Repo Wiki 默认项目页 → 已生成' },
  result: {
    observed: rwGenEmptyFacts.hasGeneratedEmptyCopy === true && rwGenEmptyFacts.projectListPresent === false,
    ...rwGenEmptyFacts,
    exitRestored: true,
  },
  screenshot: rwGenEmptyShot.name,
})
report.assertions.push({
  id: 'obs02-repo-wiki-generated-empty',
  ok: rwGenEmptyFacts.hasGeneratedEmptyCopy === true && rwGenEmptyFacts.projectListPresent === false,
  detail: JSON.stringify(rwGenEmptyFacts),
})

// ---- Row 6: QDR.OBS02.repo-wiki.list ----
await evaluate(`(() => {
  const btn = Array.from(document.querySelectorAll('[aria-label="Repo Wiki 视图切换"] > button[aria-pressed]')).find(b => b.textContent?.trim() === '列表')
  btn?.click()
})()`)
await frame()
const rwListShot = await screenshotTo('sage-obs02-repo-wiki-list.png')
report.screenshots.push(rwListShot)
const rwListFacts = await evaluate(`(() => {
  const list = document.querySelector('[aria-label="Repo Wiki 项目"]')
  return {
    layout: list?.getAttribute('data-layout') ?? null,
    rowCount: list?.querySelectorAll('.repo-wiki-project').length ?? 0,
  }
})()`)
report.rows.push({
  id: 'QDR.OBS02.repo-wiki.list',
  input: { observed: true, trigger: 'Repo Wiki 全部筛选 → 列表视图' },
  result: {
    observed: rwListFacts.layout === '列表' && rwListFacts.rowCount >= 1,
    ...rwListFacts,
  },
  screenshot: rwListShot.name,
})
report.assertions.push({
  id: 'obs02-repo-wiki-list',
  ok: rwListFacts.layout === '列表' && rwListFacts.rowCount >= 1,
  detail: JSON.stringify(rwListFacts),
})

// ---- Row 7: QDR.OBS02.repo-wiki.search.empty ----
await setInputValue('input[aria-label="搜索 Repo Wiki 项目"]', 'sanbao-fixture-no-match-20260921')
const rwSearchEmptyShot = await screenshotTo('sage-obs02-repo-wiki-search-empty.png')
report.screenshots.push(rwSearchEmptyShot)
const rwSearchEmptyFacts = await evaluate(`(() => {
  const dirText = document.querySelector('[aria-label="Wiki 目录"]')?.textContent ?? ''
  const queryVal = document.querySelector('input[aria-label="搜索 Repo Wiki 项目"]')?.value ?? null
  return {
    queryVal,
    hasNoMatchCopy: dirText.includes('没有匹配的 Repo Wiki 项目。尝试调整搜索词或生成状态。'),
  }
})()`)
await clearInput('input[aria-label="搜索 Repo Wiki 项目"]')
await waitFor(`document.querySelector('[aria-label="Repo Wiki 项目"]') !== null`, 'Repo Wiki rows restored after clearing search')
report.rows.push({
  id: 'QDR.OBS02.repo-wiki.search.empty',
  input: { observed: true, trigger: 'Repo Wiki 搜索框输入专用无匹配查询' },
  result: {
    observed: rwSearchEmptyFacts.hasNoMatchCopy === true,
    ...rwSearchEmptyFacts,
    clearedRestored: true,
  },
  screenshot: rwSearchEmptyShot.name,
})
report.assertions.push({
  id: 'obs02-repo-wiki-search-empty',
  ok: rwSearchEmptyFacts.hasNoMatchCopy === true,
  detail: JSON.stringify(rwSearchEmptyFacts),
})

// ---- Row 8: QDR.OBS02.repo-wiki.setup ----
await click('.repo-wiki-project-title')
await waitFor(`document.querySelector('section[aria-label="生成 Repo Wiki"] h2')?.textContent?.includes('Sage') === true`, 'Repo Wiki project setup open')
await frame()
const rwSetupShot = await screenshotTo('sage-obs02-repo-wiki-setup.png')
report.screenshots.push(rwSetupShot)
const rwSetupFacts = await evaluate(`(() => {
  const heading = document.querySelector('section[aria-label="生成 Repo Wiki"] h2')?.textContent?.trim() ?? null
  const dirText = document.querySelector('[aria-label="Wiki 目录"]')?.textContent ?? ''
  return { heading, hasUngeneratedPageCopy: dirText.includes('还没有生成 Wiki 页面') }
})()`)
report.rows.push({
  id: 'QDR.OBS02.repo-wiki.setup',
  input: { observed: true, trigger: '点击项目行进入未生成项目配置' },
  result: {
    observed: rwSetupFacts.heading === '生成 Repo Wiki · Sage' && rwSetupFacts.hasUngeneratedPageCopy === true,
    ...rwSetupFacts,
  },
  screenshot: rwSetupShot.name,
})
report.assertions.push({
  id: 'obs02-repo-wiki-setup',
  ok: rwSetupFacts.heading === '生成 Repo Wiki · Sage' && rwSetupFacts.hasUngeneratedPageCopy === true,
  detail: JSON.stringify(rwSetupFacts),
})

// ---- Row 9: QDR.OBS02.repo-wiki.knowledge-cards ----
await evaluate(`(() => {
  const btn = Array.from(document.querySelectorAll('[aria-label="Wiki 层级"] > button[aria-pressed]')).find(b => b.textContent?.trim() === '知识卡片')
  btn?.click()
})()`)
await waitFor(`document.querySelector('section[aria-label="生成知识卡片"]') !== null`, 'knowledge cards config section open')
await frame()
const rwCardsShot = await screenshotTo('sage-obs02-repo-wiki-knowledge-cards.png')
report.screenshots.push(rwCardsShot)
const rwCardsFacts = await evaluate(`(() => {
  const config = document.querySelector('section[aria-label="生成知识卡片"]')
  const heading = config?.querySelector('h2')?.textContent?.trim() ?? null
  const text = config?.textContent ?? ''
  const searchInput = document.querySelector('input[aria-label="搜索知识卡片"]')
  return {
    heading,
    hasExportPath: text.includes('.qoder/repowiki/knowledge'),
    hasJointSentence: text.includes('共同生成'),
    searchDisabled: searchInput?.disabled ?? null,
  }
})()`)
report.rows.push({
  id: 'QDR.OBS02.repo-wiki.knowledge-cards',
  input: { observed: true, trigger: '在项目配置页点击左侧知识卡片页签' },
  result: {
    observed: rwCardsFacts.heading === '生成知识卡片 · Sage' && rwCardsFacts.hasExportPath === true && rwCardsFacts.hasJointSentence === false && rwCardsFacts.searchDisabled === true,
    ...rwCardsFacts,
  },
  screenshot: rwCardsShot.name,
})
report.assertions.push({
  id: 'obs02-repo-wiki-knowledge-cards',
  ok: rwCardsFacts.heading === '生成知识卡片 · Sage' && rwCardsFacts.hasExportPath === true && rwCardsFacts.hasJointSentence === false && rwCardsFacts.searchDisabled === true,
  detail: JSON.stringify(rwCardsFacts),
})

// ---- Row 10: QDR.OBS02.repo-wiki.knowledge-cards.wide ----
await click('button[aria-label="宽阅读视图"]')
await waitFor(`document.querySelector('.repo-wiki-layout[data-wide="true"]') !== null`, 'wide reading view active')
await frame()
const rwWideShot = await screenshotTo('sage-obs02-repo-wiki-knowledge-cards-wide.png')
report.screenshots.push(rwWideShot)
const rwWideFacts = await evaluate(`(() => {
  const layout = document.querySelector('.repo-wiki-layout')
  const configPresent = document.querySelector('section[aria-label="生成知识卡片"]') !== null
  const openBtnPresent = document.querySelector('button[aria-label="打开侧边栏"]') !== null
  return { dataWide: layout?.getAttribute('data-wide') ?? null, configPresent, openBtnPresent }
})()`)
await click('button[aria-label="打开侧边栏"]')
await waitFor(`document.querySelector('.repo-wiki-layout[data-wide="false"]') !== null`, 'sidebar restored from wide view')
// Click top Repo Wiki tab to verify exit resets to default 全部/卡片
await click('section[aria-label="知识中心"] [role="tab"][aria-label="Repo Wiki"]')
await waitFor(`document.querySelector('[aria-label="Repo Wiki 项目"][data-layout="卡片"]') !== null`, 'Repo Wiki tab reset to default card view')
report.rows.push({
  id: 'QDR.OBS02.repo-wiki.knowledge-cards.wide',
  input: { observed: true, trigger: '在知识卡片配置视图点击宽阅读视图' },
  result: {
    observed: rwWideFacts.dataWide === 'true' && rwWideFacts.configPresent === false && rwWideFacts.openBtnPresent === true,
    ...rwWideFacts,
    exitRestored: true,
  },
  screenshot: rwWideShot.name,
})
report.assertions.push({
  id: 'obs02-repo-wiki-knowledge-cards-wide',
  ok: rwWideFacts.dataWide === 'true' && rwWideFacts.configPresent === false && rwWideFacts.openBtnPresent === true,
  detail: JSON.stringify(rwWideFacts),
})

// ---- 320px narrow viewport check on Repo Wiki ----
await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 700, deviceScaleFactor: 1, mobile: false })
await frame()
const rw320Shot = await screenshotTo('sage-obs02-repo-wiki-320.png')
report.screenshots.push(rw320Shot)
const rw320Facts = await evaluate(`({
  innerWidth: window.innerWidth,
  scrollWidth: document.documentElement.scrollWidth,
  theme: document.documentElement.getAttribute('data-sage-theme-effective'),
  density: document.documentElement.getAttribute('data-sage-density'),
})`)
await pageSocket.send('Emulation.clearDeviceMetricsOverride')
await frame()
report.va.repoWiki320 = rw320Facts
report.assertions.push({
  id: 'repo-wiki-320-no-horizontal-overflow',
  ok: rw320Facts.scrollWidth <= 320,
  detail: JSON.stringify(rw320Facts),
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
  const afterShot = await screenshotTo('sage-obs02-remaining-after-restart.png')
  report.screenshots.push(afterShot)
  report.restart.performed = true
  report.restart.after = {
    workspacesState: afterState?.workspaces?.state ?? null,
    workspaceTitles: (afterState?.workspaces?.entries ?? []).map(e => e.title),
    repoWikiProjects: (afterState?.readout?.knowledge?.repoWiki?.projects ?? []).map(p => p.title),
  }
  report.assertions.push({
    id: 'restart-restores-workspaces-and-repowiki',
    ok: afterState?.workspaces?.state === 'read' && report.restart.after.repoWikiProjects.includes('Sage'),
    detail: JSON.stringify(report.restart.after),
  })
}

for (const row of report.rows) {
  row.restart = report.restart.performed ? { observed: true, after: report.restart.after } : { observed: false }
  row.satisfiable = row.input.observed === true && row.result.observed === true
}
report.assertions.push({
  id: 'ten-rows-satisfiable',
  ok: report.rows.length === 10 && report.rows.every(r => r.satisfiable === true),
  detail: report.rows.map(r => `${r.id}:${r.satisfiable}`).join(', '),
})
report.passed = report.assertions.every(a => a.ok === true)
report.finishedAt = await evaluate('new Date().toISOString()')
writeFileSync(RESULT, `${JSON.stringify(report, null, 2)}\n`)
console.log(`capture-obs02-remaining: ${report.assertions.filter(a => a.ok).length}/${report.assertions.length} assertions passed`)
console.log(`capture-obs02-remaining: rows=${report.rows.filter(r => r.satisfiable).length}/${report.rows.length}; restart=${report.restart.performed}`)
console.log(`capture-obs02-remaining: wrote ${RESULT}`)
if (!report.passed) process.exit(2)
process.exit(0)
