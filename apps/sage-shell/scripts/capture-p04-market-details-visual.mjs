#!/usr/bin/env node
/**
 * capture-p04-market-details-visual.mjs —— P04 扩展市场搜索/筛选/详情 11 行的真机 EA + VA 读数
 * （2026-10-25 批，11 行）。
 *
 * 范围：
 *   1. QDR.P04.market.plugins.ppt.detail
 *   2. QDR.P04.market.plugins.superpowers.detail
 *   3. QDR.P04.market.plugins.superpowers.expanded
 *   4. QDR.P04.market.plugins.context7.detail
 *   5. QDR.P04.market.connectors.context7.error
 *   6. QDR.P04.market.skills.featured
 *   7. QDR.P04.market.skills.latest
 *   8. QDR.P04.market.skills.search.match
 *   9. QDR.P04.market.skills.search.empty
 *  10. QDR.P04.market.skills.deep-research.detail
 *  11. QDR.P04.market.connectors.github.detail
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
const OUT = value('--out', join(SAGE_ROOT, 'assets', 'sage-reference', 'screenshots', '2026-10-25-p04-market-details'))
const RESULT = value('--result', join(SAGE_ROOT, 'docs', 'notes', 'implemented', 'surface', 'evidence', '2026-10-25-p04-market-details-acceptance-result.json'))
const NO_RESTART = flag('--no-restart')
const REQUESTED_CONTENT = { width: 1270, height: 919 }
const redactHome = (val) => typeof val === 'string' ? val.split(homedir()).join('<HOME>') : val

mkdirSync(OUT, { recursive: true })
mkdirSync(join(RESULT, '..'), { recursive: true })

const instrumentError = (message) => { console.error(`capture-p04-market-details: ${message}`); process.exit(1) }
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
  kind: 'sage.p04-market-details-acceptance.v1',
  recordedBy: 'apps/sage-shell/scripts/capture-p04-market-details-visual.mjs',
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

await click('button[aria-label="扩展"]')
await waitFor(`document.querySelector('section[aria-label="扩展管理"]') !== null`, 'extensions page open')
await waitFor(`document.querySelector('section[aria-label="扩展管理"] [role="tab"][aria-label="插件"] .extensions-count')?.textContent?.trim() !== '—'`, 'extensions read ready')
await click('section[aria-label="扩展管理"] button[aria-label="市场"]')
await waitFor(`document.querySelector('section[aria-label="扩展市场"] .market-snapshot-grid') !== null`, 'extensions market snapshot grid ready')
await frame()

// ---- 1. QDR.P04.market.plugins.ppt.detail ----
await click('button[aria-label="查看 PPT 详情"]')
await waitFor(`document.querySelector('section[aria-label="PPT 插件详情"]') !== null`, 'PPT detail open')
await frame()
const pptShot = await screenshotTo('sage-p04-market-plugins-ppt-detail.png')
report.screenshots.push(pptShot)
const pptFacts = await evaluate(`(() => {
  const sec = document.querySelector('section[aria-label="PPT 插件详情"]')
  const h1 = sec?.querySelector('h1')?.textContent?.trim() ?? null
  const text = sec?.textContent ?? ''
  return { h1, hasVersion: text.includes('v0.1.1'), hasOffice: text.includes('office') }
})()`)
await click('button[aria-label="返回插件市场"]')
await waitFor(`document.querySelector('section[aria-label="扩展市场"] .market-snapshot-grid') !== null`, 'back to plugins market from PPT')
report.rows.push({
  id: 'QDR.P04.market.plugins.ppt.detail',
  input: { observed: true, trigger: '插件市场 → 查看 PPT 详情' },
  result: { observed: pptFacts.h1 === 'PPT' && pptFacts.hasVersion === true && pptFacts.hasOffice === true, ...pptFacts, exitRestored: true },
  screenshot: pptShot.name,
})
report.assertions.push({
  id: 'p04-market-plugins-ppt-detail',
  ok: pptFacts.h1 === 'PPT' && pptFacts.hasVersion === true && pptFacts.hasOffice === true,
  detail: JSON.stringify(pptFacts),
})

// ---- 2. QDR.P04.market.plugins.superpowers.detail & 3. QDR.P04.market.plugins.superpowers.expanded ----
await click('button[aria-label="查看 Superpowers 详情"]')
await waitFor(`document.querySelector('section[aria-label="Superpowers插件详情"]') !== null`, 'Superpowers detail open')
await frame()
const spFoldedShot = await screenshotTo('sage-p04-market-plugins-superpowers-detail.png')
report.screenshots.push(spFoldedShot)
const spFoldedFacts = await evaluate(`(() => {
  const sec = document.querySelector('section[aria-label="Superpowers插件详情"]')
  const h1 = sec?.querySelector('h1')?.textContent?.trim() ?? null
  const skillCount = sec?.querySelectorAll('#market-plugin-skill-list .extension-detail-skill-row').length ?? 0
  return { h1, skillCount }
})()`)
report.rows.push({
  id: 'QDR.P04.market.plugins.superpowers.detail',
  input: { observed: true, trigger: '插件市场 → 查看 Superpowers 详情（折叠技能列表）' },
  result: { observed: spFoldedFacts.h1 === 'Superpowers' && spFoldedFacts.skillCount === 6, ...spFoldedFacts },
  screenshot: spFoldedShot.name,
})
report.assertions.push({
  id: 'p04-market-plugins-superpowers-detail',
  ok: spFoldedFacts.h1 === 'Superpowers' && spFoldedFacts.skillCount === 6,
  detail: JSON.stringify(spFoldedFacts),
})

await click('button[aria-label="展开全部"]')
await waitFor(`document.querySelectorAll('#market-plugin-skill-list .extension-detail-skill-row').length === 14`, 'Superpowers 14 skills expanded')
await frame()
const spExpandedShot = await screenshotTo('sage-p04-market-plugins-superpowers-expanded.png')
report.screenshots.push(spExpandedShot)
const spExpandedFacts = await evaluate(`(() => {
  const sec = document.querySelector('section[aria-label="Superpowers插件详情"]')
  const skillCount = sec?.querySelectorAll('#market-plugin-skill-list .extension-detail-skill-row').length ?? 0
  const toggleBtn = sec?.querySelector('button[aria-label="收起技能列表"]') !== null
  return { skillCount, toggleBtn }
})()`)
await click('button[aria-label="收起技能列表"]')
await waitFor(`document.querySelectorAll('#market-plugin-skill-list .extension-detail-skill-row').length === 6`, 'Superpowers skills collapsed back to 6')
await click('button[aria-label="返回插件市场"]')
await waitFor(`document.querySelector('section[aria-label="扩展市场"] .market-snapshot-grid') !== null`, 'back to plugins market from Superpowers')
report.rows.push({
  id: 'QDR.P04.market.plugins.superpowers.expanded',
  input: { observed: true, trigger: 'Superpowers 详情 → 点击“展开全部”' },
  result: { observed: spExpandedFacts.skillCount === 14 && spExpandedFacts.toggleBtn === true, ...spExpandedFacts, exitRestored: true },
  screenshot: spExpandedShot.name,
})
report.assertions.push({
  id: 'p04-market-plugins-superpowers-expanded',
  ok: spExpandedFacts.skillCount === 14 && spExpandedFacts.toggleBtn === true,
  detail: JSON.stringify(spExpandedFacts),
})

// ---- 4. QDR.P04.market.plugins.context7.detail & 5. QDR.P04.market.connectors.context7.error ----
await click('button[aria-label="查看 Context7 详情"]')
await waitFor(`document.querySelector('section[aria-label="Context7插件详情"]') !== null`, 'Context7 detail open')
await frame()
const c7Shot = await screenshotTo('sage-p04-market-plugins-context7-detail.png')
report.screenshots.push(c7Shot)
const c7Facts = await evaluate(`(() => {
  const sec = document.querySelector('section[aria-label="Context7插件详情"]')
  const h1 = sec?.querySelector('h1')?.textContent?.trim() ?? null
  const text = sec?.textContent ?? ''
  return { h1, hasSkill: text.includes('context7-mcp'), hasCommand: text.includes('docs'), hasConnectorBtn: sec?.querySelector('button[aria-label="context7 连接器"]') !== null }
})()`)
report.rows.push({
  id: 'QDR.P04.market.plugins.context7.detail',
  input: { observed: true, trigger: '插件市场 → 查看 Context7 详情' },
  result: { observed: c7Facts.h1 === 'Context7' && c7Facts.hasSkill === true && c7Facts.hasCommand === true && c7Facts.hasConnectorBtn === true, ...c7Facts },
  screenshot: c7Shot.name,
})
report.assertions.push({
  id: 'p04-market-plugins-context7-detail',
  ok: c7Facts.h1 === 'Context7' && c7Facts.hasSkill === true && c7Facts.hasCommand === true && c7Facts.hasConnectorBtn === true,
  detail: JSON.stringify(c7Facts),
})

await click('button[aria-label="context7 连接器"]')
await waitFor(`document.querySelector('section[aria-label="context7连接器读取失败"]') !== null`, 'context7 error page open')
await click('button[aria-label="重试读取详情"]')
await frame()
const c7ErrShot = await screenshotTo('sage-p04-market-connectors-context7-error.png')
report.screenshots.push(c7ErrShot)
const c7ErrFacts = await evaluate(`(() => {
  const sec = document.querySelector('section[aria-label="context7连接器读取失败"]')
  const h2 = sec?.querySelector('h2')?.textContent?.trim() ?? null
  const status = sec?.querySelector('[role="status"]')?.textContent?.trim() ?? null
  return { h2, status }
})()`)
await click('button[aria-label="返回 Context7 详情"]')
await waitFor(`document.querySelector('section[aria-label="Context7插件详情"]') !== null`, 'returned to Context7 detail')
await click('button[aria-label="返回插件市场"]')
await waitFor(`document.querySelector('section[aria-label="扩展市场"] .market-snapshot-grid') !== null`, 'back to plugins market from Context7')
report.rows.push({
  id: 'QDR.P04.market.connectors.context7.error',
  input: { observed: true, trigger: 'Context7 详情 → 点击“context7 连接器”' },
  result: { observed: c7ErrFacts.h2 === '暂时无法读取详情' && c7ErrFacts.status?.includes('第 1 次重试') === true, ...c7ErrFacts, exitRestored: true },
  screenshot: c7ErrShot.name,
})
report.assertions.push({
  id: 'p04-market-connectors-context7-error',
  ok: c7ErrFacts.h2 === '暂时无法读取详情' && c7ErrFacts.status?.includes('第 1 次重试') === true,
  detail: JSON.stringify(c7ErrFacts),
})

// ---- Switch to Skills Market ----
await click('section[aria-label="扩展市场"] [role="tab"][aria-label="技能"]')
await waitFor(`document.querySelector('section[aria-label="扩展市场"] h1')?.textContent?.trim() === '发现 Skills'`, 'skills market open')
await frame()

// ---- 6. QDR.P04.market.skills.featured ----
await evaluate(`(() => {
  const btn = Array.from(document.querySelectorAll('[aria-label="市场类别"] button')).find(b => b.textContent?.trim() === '精选')
  btn?.click()
})()`)
await frame()
const skillsFeaturedShot = await screenshotTo('sage-p04-market-skills-featured.png')
report.screenshots.push(skillsFeaturedShot)
const skillsFeaturedFacts = await evaluate(`(() => {
  const cards = Array.from(document.querySelectorAll('.market-snapshot-card strong')).map(s => s.textContent?.trim())
  return { cards }
})()`)
report.rows.push({
  id: 'QDR.P04.market.skills.featured',
  input: { observed: true, trigger: '技能市场 → 点击“精选”类别' },
  result: { observed: skillsFeaturedFacts.cards.includes('创建计划') && skillsFeaturedFacts.cards.includes('代码分析'), ...skillsFeaturedFacts },
  screenshot: skillsFeaturedShot.name,
})
report.assertions.push({
  id: 'p04-market-skills-featured',
  ok: skillsFeaturedFacts.cards.includes('创建计划') && skillsFeaturedFacts.cards.includes('代码分析'),
  detail: JSON.stringify(skillsFeaturedFacts),
})

// Reset category to 全部 and test 7. QDR.P04.market.skills.latest
await evaluate(`(() => {
  const allBtn = Array.from(document.querySelectorAll('[aria-label="市场类别"] button')).find(b => b.textContent?.trim() === '全部')
  allBtn?.click()
  const latestBtn = Array.from(document.querySelectorAll('[aria-label="市场排序"] button')).find(b => b.textContent?.trim() === '最新')
  latestBtn?.click()
})()`)
await frame()
const skillsLatestShot = await screenshotTo('sage-p04-market-skills-latest.png')
report.screenshots.push(skillsLatestShot)
const skillsLatestFacts = await evaluate(`(() => {
  const cards = Array.from(document.querySelectorAll('.market-snapshot-card strong')).map(s => s.textContent?.trim())
  return { cards }
})()`)
await evaluate(`(() => {
  const hotBtn = Array.from(document.querySelectorAll('[aria-label="市场排序"] button')).find(b => b.textContent?.trim() === '热门')
  hotBtn?.click()
})()`)
await frame()
report.rows.push({
  id: 'QDR.P04.market.skills.latest',
  input: { observed: true, trigger: '技能市场 → 点击“最新”排序' },
  result: { observed: skillsLatestFacts.cards.includes('夸克｜图片转 Excel'), ...skillsLatestFacts, exitRestored: true },
  screenshot: skillsLatestShot.name,
})
report.assertions.push({
  id: 'p04-market-skills-latest',
  ok: skillsLatestFacts.cards.includes('夸克｜图片转 Excel'),
  detail: JSON.stringify(skillsLatestFacts),
})

// ---- 8. QDR.P04.market.skills.search.match ----
await setInputValue('section[aria-label="扩展市场"] input[aria-label="搜索市场"]', '深入研究')
const skillsMatchShot = await screenshotTo('sage-p04-market-skills-search-match.png')
report.screenshots.push(skillsMatchShot)
const skillsMatchFacts = await evaluate(`(() => {
  const cards = Array.from(document.querySelectorAll('.market-snapshot-card strong')).map(s => s.textContent?.trim())
  return { cards }
})()`)
report.rows.push({
  id: 'QDR.P04.market.skills.search.match',
  input: { observed: true, trigger: '技能市场搜索输入“深入研究”' },
  result: { observed: skillsMatchFacts.cards.length === 1 && skillsMatchFacts.cards[0] === '深入研究', ...skillsMatchFacts },
  screenshot: skillsMatchShot.name,
})
report.assertions.push({
  id: 'p04-market-skills-search-match',
  ok: skillsMatchFacts.cards.length === 1 && skillsMatchFacts.cards[0] === '深入研究',
  detail: JSON.stringify(skillsMatchFacts),
})

// ---- 9. QDR.P04.market.skills.search.empty ----
await setInputValue('section[aria-label="扩展市场"] input[aria-label="搜索市场"]', 'sanbao-fixture-no-match-20260921')
const skillsEmptyShot = await screenshotTo('sage-p04-market-skills-search-empty.png')
report.screenshots.push(skillsEmptyShot)
const skillsEmptyFacts = await evaluate(`(() => {
  const emptyRegion = document.querySelector('[aria-label="没有匹配的扩展"]')
  const h2 = emptyRegion?.querySelector('h2')?.textContent?.trim() ?? null
  return { emptyPresent: emptyRegion !== null, h2 }
})()`)
await click('button[aria-label="清空市场搜索"]')
await waitFor(`document.querySelectorAll('.market-snapshot-card').length > 0`, 'skills snapshot restored after clear')
report.rows.push({
  id: 'QDR.P04.market.skills.search.empty',
  input: { observed: true, trigger: '技能市场搜索输入专用无匹配查询' },
  result: { observed: skillsEmptyFacts.emptyPresent === true && skillsEmptyFacts.h2 === '没有匹配的扩展', ...skillsEmptyFacts, clearedRestored: true },
  screenshot: skillsEmptyShot.name,
})
report.assertions.push({
  id: 'p04-market-skills-search-empty',
  ok: skillsEmptyFacts.emptyPresent === true && skillsEmptyFacts.h2 === '没有匹配的扩展',
  detail: JSON.stringify(skillsEmptyFacts),
})

// ---- 10. QDR.P04.market.skills.deep-research.detail ----
await click('button[aria-label="查看 深入研究 详情"]')
await waitFor(`document.querySelector('section[aria-label="深入研究技能详情"]') !== null`, 'Deep Research detail open')
await frame()
const drShot = await screenshotTo('sage-p04-market-skills-deep-research-detail.png')
report.screenshots.push(drShot)
const drFacts = await evaluate(`(() => {
  const sec = document.querySelector('section[aria-label="深入研究技能详情"]')
  const h1 = sec?.querySelector('h1')?.textContent?.trim() ?? null
  const text = sec?.textContent ?? ''
  return { h1, hasDecisionTree: text.includes('Decision Tree'), hasReportTemplate: text.includes('Report Template') }
})()`)
await click('button[aria-label="返回技能市场"]')
await waitFor(`document.querySelector('section[aria-label="扩展市场"] .market-snapshot-grid') !== null`, 'back to skills market from Deep Research')
report.rows.push({
  id: 'QDR.P04.market.skills.deep-research.detail',
  input: { observed: true, trigger: '技能市场 → 查看 深入研究 详情' },
  result: { observed: drFacts.h1 === '深入研究' && drFacts.hasDecisionTree === true && drFacts.hasReportTemplate === true, ...drFacts, exitRestored: true },
  screenshot: drShot.name,
})
report.assertions.push({
  id: 'p04-market-skills-deep-research-detail',
  ok: drFacts.h1 === '深入研究' && drFacts.hasDecisionTree === true && drFacts.hasReportTemplate === true,
  detail: JSON.stringify(drFacts),
})

// ---- 11. QDR.P04.market.connectors.github.detail ----
await click('section[aria-label="扩展市场"] [role="tab"][aria-label="连接器"]')
await waitFor(`document.querySelector('section[aria-label="扩展市场"] h1')?.textContent?.trim() === '发现 Connectors'`, 'connectors market open')
await click('button[aria-label="查看 GitHub 详情"]')
await waitFor(`document.querySelector('section[aria-label="GitHub连接器详情"]') !== null`, 'GitHub connector detail open')
await frame()
const ghShot = await screenshotTo('sage-p04-market-connectors-github-detail.png')
report.screenshots.push(ghShot)
const ghFacts = await evaluate(`(() => {
  const sec = document.querySelector('section[aria-label="GitHub连接器详情"]')
  const h1 = sec?.querySelector('h1')?.textContent?.trim() ?? null
  const text = sec?.textContent ?? ''
  return { h1, hasUrl: text.includes('https://api.githubcopilot.com/mcp/') }
})()`)
await click('button[aria-label="返回连接器市场"]')
await waitFor(`document.querySelector('section[aria-label="扩展市场"] .market-snapshot-grid') !== null`, 'back to connectors market from GitHub')
report.rows.push({
  id: 'QDR.P04.market.connectors.github.detail',
  input: { observed: true, trigger: '连接器市场 → 查看 GitHub 详情' },
  result: { observed: ghFacts.h1 === 'GitHub' && ghFacts.hasUrl === true, ...ghFacts, exitRestored: true },
  screenshot: ghShot.name,
})
report.assertions.push({
  id: 'p04-market-connectors-github-detail',
  ok: ghFacts.h1 === 'GitHub' && ghFacts.hasUrl === true,
  detail: JSON.stringify(ghFacts),
})

// ---- 320px narrow viewport check ----
await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 700, deviceScaleFactor: 1, mobile: false })
await frame()
const mkt320Shot = await screenshotTo('sage-p04-market-details-320.png')
report.screenshots.push(mkt320Shot)
const mkt320Facts = await evaluate(`({
  innerWidth: window.innerWidth,
  scrollWidth: document.documentElement.scrollWidth,
  theme: document.documentElement.getAttribute('data-sage-theme-effective'),
  density: document.documentElement.getAttribute('data-sage-density'),
})`)
await pageSocket.send('Emulation.clearDeviceMetricsOverride')
await frame()
report.va.marketDetails320 = mkt320Facts
report.assertions.push({
  id: 'market-details-320-no-horizontal-overflow',
  ok: mkt320Facts.scrollWidth <= 320,
  detail: JSON.stringify(mkt320Facts),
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
  const afterShot = await screenshotTo('sage-p04-market-details-after-restart.png')
  report.screenshots.push(afterShot)
  report.restart.performed = true
  report.restart.after = { extensionsState: afterExt?.state ?? null }
  report.assertions.push({
    id: 'restart-restores-extensions',
    ok: afterExt?.state === 'read',
    detail: JSON.stringify(report.restart.after),
  })
}

for (const row of report.rows) {
  row.restart = report.restart.performed ? { observed: true, after: report.restart.after } : { observed: false }
  row.satisfiable = row.input.observed === true && row.result.observed === true
}
report.assertions.push({
  id: 'eleven-rows-satisfiable',
  ok: report.rows.length === 11 && report.rows.every(r => r.satisfiable === true),
  detail: report.rows.map(r => `${r.id}:${r.satisfiable}`).join(', '),
})
report.passed = report.assertions.every(a => a.ok === true)
report.finishedAt = await evaluate('new Date().toISOString()')
writeFileSync(RESULT, `${JSON.stringify(report, null, 2)}\n`)
console.log(`capture-p04-market-details: ${report.assertions.filter(a => a.ok).length}/${report.assertions.length} assertions passed`)
console.log(`capture-p04-market-details: rows=${report.rows.filter(r => r.satisfiable).length}/${report.rows.length}; restart=${report.restart.performed}`)
console.log(`capture-p04-market-details: wrote ${RESULT}`)
if (!report.passed) process.exit(2)
process.exit(0)
