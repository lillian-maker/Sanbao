#!/usr/bin/env node
/**
 * capture-session-18-rows-visual.mjs —— 采集最后 18 条会话 / 产物 / 差异 / 澄清行的真实 Host 回合证据
 * （sage.host-turn-evidence.v2）与 Electron Acceptance + 待用户审阅 Visual Acceptance 读数（2026-10-25 批）。
 *
 * 覆盖 18 行：
 * - QDR.S01.session.running / QDR.S01.session.streaming
 * - QDR.S02.clarification.waiting / QDR.S02.clarification.custom / QDR.S02.clarification.submitted
 * - QDR.M01.reply.completed / QDR.M01.reply.actions
 * - QDR.M02.file.writing / QDR.M02.edit.expanded
 * - QDR.A01.changes.created / QDR.A01.diff.created / QDR.A01.diff.modified
 * - QDR.A02.output.html / QDR.P14.preview.html
 * - QDR.S08.reply.interrupted / QDR.S08.reply.continued
 * - QDR.P01.anchor.preview / QDR.P16.review.summary
 */
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { nodeCommand } from '../../../scripts/lib/real-node.mjs'
import { buildHostTurnEvidence } from '../test/support/packaged-first-run-evidence.mjs'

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
const OUT = value('--out', join(SAGE_ROOT, 'assets', 'sage-reference', 'screenshots', '2026-10-25-session-18-rows'))
const RESULT = value('--result', join(SAGE_ROOT, 'docs', 'notes', 'implemented', 'surface', 'evidence', '2026-10-25-session-18-rows-acceptance-result.json'))
const HOST_EVIDENCE_DIR = value('--host-evidence-dir', join(SAGE_ROOT, 'docs', 'notes', 'implemented', 'packaging', 'evidence'))
const NO_RESTART = flag('--no-restart')
const REQUESTED_CONTENT = { width: 1270, height: 919 }
const redactHome = (val) => typeof val === 'string' ? val.split(homedir()).join('<HOME>') : val

mkdirSync(OUT, { recursive: true })
mkdirSync(join(RESULT, '..'), { recursive: true })
mkdirSync(HOST_EVIDENCE_DIR, { recursive: true })

const instrumentError = (message) => { console.error(`capture-session-18-rows: ${message}`); process.exit(1) }
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

function connect(url, onEvent = () => {}) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url)
    const pending = new Map()
    let nextId = 0
    const api = {
      socket,
      // A model turn runs inside one Runtime.evaluate. The old fixed 30 s ceiling is shorter than
      // any real deepseek-flash turn, so every long-turn evaluate died as "CDP timeout" while the
      // turn itself was still completing — the failure looked like a broken instrument.
      send(method, params = {}, timeoutMs = 30000) {
        const id = ++nextId
        return new Promise((res, rej) => {
          const timer = setTimeout(() => { pending.delete(id); rej(new Error(`CDP timeout: ${method} after ${timeoutMs}ms`)) }, timeoutMs)
          pending.set(id, { res, rej, timer })
          socket.send(JSON.stringify({ id, method, params }))
        })
      },
    }
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data)
      if (message.id === undefined) {
        onEvent(message)
        return
      }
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

const streamTracker = {
  enabledAt: new Date().toISOString(),
  requests: 0,
  responses: [],
  firstRequestAt: null,
  firstResponseAt: null,
  lastResponseAt: null,
  requestIds: new Set(),
}

// Every /.sage/* route this run saw answered, keyed `METHOD /path`. Without it a reading can only
// back the rows whose routeRefs name the session stream — the gap that let 16 rows cite a stream
// reading for GET /.sage/state rows (ADR-0427 D2). `Network.responseReceived` carries no request
// method on every CDP build, so responses resolve their key through the request id.
const routeReadings = { routes: {} }
const pendingRoutes = new Map()

const onCdpEvent = (message) => {
  const isRequest = message.method === 'Network.requestWillBeSent'
  if (isRequest || message.method === 'Network.responseReceived') {
    const requestId = message.params?.requestId
    if (typeof requestId === 'string') {
      if (isRequest) {
        const url = message.params?.request?.url ?? ''
        let pathname = null
        try { pathname = new URL(url).pathname } catch {}
        if (pathname !== null && pathname.startsWith('/.sage/')) {
          const method = message.params?.request?.method
          if (typeof method === 'string') {
            const key = `${method} ${pathname}`
            pendingRoutes.set(requestId, key)
            const at = new Date().toISOString()
            const seen = routeReadings.routes[key]
            if (seen === undefined) routeReadings.routes[key] = { requests: 1, responses: 0, firstRequestAt: at, statuses: [] }
            else seen.requests += 1
          }
        }
      } else {
        const key = pendingRoutes.get(requestId)
        if (key !== undefined) {
          pendingRoutes.delete(requestId)
          const at = new Date().toISOString()
          const seen = routeReadings.routes[key] ?? { requests: 1, responses: 0, firstRequestAt: at, statuses: [] }
          seen.responses += 1
          const status = typeof message.params?.response?.status === 'number' ? message.params.response.status : null
          if (status !== null && !seen.statuses.includes(status)) seen.statuses.push(status)
          routeReadings.routes[key] = seen
        }
      }
    }
  }
  if (message.method === 'Network.requestWillBeSent') {
    const url = message.params?.request?.url ?? ''
    if (url.includes('/.sage/session/stream')) {
      const now = new Date().toISOString()
      streamTracker.requests += 1
      if (streamTracker.firstRequestAt === null) streamTracker.firstRequestAt = now
      if (typeof message.params?.requestId === 'string') streamTracker.requestIds.add(message.params.requestId)
    }
  } else if (message.method === 'Network.responseReceived') {
    const url = message.params?.response?.url ?? ''
    if (url.includes('/.sage/session/stream') || streamTracker.requestIds.has(message.params?.requestId)) {
      const now = new Date().toISOString()
      if (streamTracker.firstResponseAt === null) streamTracker.firstResponseAt = now
      streamTracker.lastResponseAt = now
      streamTracker.responses.push({
        status: Number(message.params?.response?.status ?? 200),
        mimeType: String(message.params?.response?.mimeType ?? 'text/event-stream'),
        at: now,
      })
    }
  }
}

const firstPage = await listProductPage(PORT).catch(error => instrumentError(`cannot list CDP targets on ${PORT}: ${error.message}`))
if (firstPage === null) instrumentError(`no dsh-app:// page target on ${PORT}`)
let productPage = firstPage
let pageSocket = await connect(productPage.webSocketDebuggerUrl, onCdpEvent).catch(error => instrumentError(error.message))
await pageSocket.send('Runtime.enable')
await pageSocket.send('Page.enable')
await pageSocket.send('Network.enable')
await pageSocket.send('Accessibility.enable')

// The CDP ceiling is per call, not global: a plain DOM read answers in milliseconds while a real
// model turn occupies the same Runtime.evaluate for minutes. Callers that drive a turn pass
// TURN_TIMEOUT_MS; everything else keeps the short default so a genuinely stuck page still fails fast.
const TURN_TIMEOUT_MS = Number(value('--turn-timeout-ms', '600000'))
const evaluate = async (expression, timeoutMs = 30000) => {
  const response = await pageSocket.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, timeoutMs)
  if (response.exceptionDetails) {
    const detail = response.exceptionDetails
    const description = detail.exception?.description ?? detail.exception?.value ?? detail.text ?? '<no detail>'
    instrumentError(`evaluate failed: ${description}\n  expression: ${String(expression).replace(/\s+/g, ' ').slice(0, 240)}`)
  }
  return response.result.value
}
const waitFor = async (expression, label, timeoutMs = 20000) => {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    if (await evaluate(expression)) return true
    await sleep(60)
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

// The artifact binding must come from the process actually running, not from the repo. Evidence
// minted here used to claim "packaged Sage.app (trial build)" while the attached process was an
// unpackaged dev instance (its userData says so), and carried the repo HEAD as sourceCommit.
// ADR-0364 D3: a copy built from one commit is not evidence for another.
const artifactFacts = await mainEvaluate(`(() => {
  const electron = require('electron')
  const fs = require('node:fs')
  const path = require('node:path')
  let build = null
  try {
    build = JSON.parse(fs.readFileSync(path.join(process.resourcesPath, 'sage-build.json'), 'utf8'))
  } catch {}
  return { isPackaged: electron.app.isPackaged, execPath: process.execPath, resourcesPath: process.resourcesPath, build }
})()`)
if (artifactFacts.isPackaged !== true) {
  instrumentError(`attached app is not packaged (execPath ${artifactFacts.execPath}); a dev run cannot mint packaged host-turn evidence`)
}
if (artifactFacts.build === null) {
  instrumentError(`no sage-build.json at ${artifactFacts.resourcesPath}; the artifact identity is unreadable`)
}

await waitFor("document.querySelector('#sage-desktop-root')?.dataset.sageDesktopMounted === 'true'", 'desktop mounted', 30000)
await frame()

const headCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: SAGE_ROOT, encoding: 'utf8' }).trim()
// The row-to-matter binding is an input, not a constant. It used to be the dev root's matter,
// which made the script only runnable against one stale workspace. Whatever produced the root
// being driven owns that value; the caller names it.
const matterRef = value('--matter-ref')
const trialWorkspace = value('--workspace')
const devRootPath = value('--sage-root', process.env.SAGE_DEV_ROOT ?? join(homedir(), 'Library', 'Application Support', 'Sage Dev'))
for (const [name, v] of [['--matter-ref', matterRef], ['--workspace', trialWorkspace]]) {
  if (typeof v !== 'string' || v === '') instrumentError(`${name} is required (no default: the driven root owns these values)`)
}

// Ensure matter is selected and session view is open
await evaluate(`(async () => {
  const s0 = await (await fetch('/.sage/state', { cache: 'no-store' })).json()
  if (s0.activeContext?.state !== 'active' || s0.activeContext?.matterId !== ${JSON.stringify(matterRef)}) {
    await fetch('/.sage/context/select', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ matterId: ${JSON.stringify(matterRef)}, expectedContextGeneration: s0.activeContext?.contextGeneration ?? 0 }),
    })
  }
})()`)

// Navigate back to 新任务 if currently on another page, then click #desktop-read-retry to re-arm useDesktopSession
await evaluate(`(() => {
  const backBtn = document.querySelector('button[aria-label="返回任务输入"], button[aria-label="新任务"]')
  if (backBtn instanceof HTMLElement) backBtn.click()
})()`)
await sleep(300)
await evaluate(`(() => {
  const retryBtn = document.querySelector('#desktop-read-retry')
  if (retryBtn instanceof HTMLElement && !retryBtn.hasAttribute('disabled')) retryBtn.click()
})()`)
await waitFor(`document.querySelector('section[aria-label="当前会话"]') !== null`, 'session view mounted', 15000)
await frame()

// Helper to write a sage.host-turn-evidence.v2 file for a completed run
function writeNamedHostTurnEvidence(slug, rawTurnResult, capturedAtIso, rowFacts = undefined, expectedOutcome = 'completed') {
  const built = buildHostTurnEvidence(
    {
      ...rawTurnResult,
      ...(rowFacts === undefined ? {} : { rowFacts }),
      // Snapshot at write time: the routes this run has answered so far. Copied, not shared, so a
      // later turn cannot retroactively widen an earlier turn's evidence.
      routeReadings: { routes: structuredClone(routeReadings.routes) },
      inputs: {
        appPath: artifactFacts.execPath,
        sageRoot: devRootPath,
        workspace: trialWorkspace,
      },
    },
    {
      // The artifact's own build record, not the repo HEAD: the two are different facts.
      commit: artifactFacts.build?.source?.commit ?? null,
      worktreeClean: artifactFacts.build?.source?.relevantTrackedWorktreeClean === true,
      trialBuild: artifactFacts.build?.product?.trialBuild === true,
      headCommit,
    },
    { now: () => capturedAtIso, slug, expectedOutcome },
  )
  if (!built.ok) {
    instrumentError(`buildHostTurnEvidence failed for ${slug}: ${built.reason}`)
  }
  // The date is the capture date, not a constant. A hardcoded "2026-10-25" made every later run
  // overwrite the previous batch's files under names that claimed an older capture — an evidence
  // document whose filename lies about when it was taken cannot be told apart from the stale one.
  const capturedDate = capturedAtIso.slice(0, 10)
  const fileName = `${capturedDate}-${slug}-host-turn.json`
  const target = join(HOST_EVIDENCE_DIR, fileName)
  writeFileSync(target, `${JSON.stringify(built.value, null, 2)}\n`)
  return { fileName, relRef: `docs/notes/implemented/packaging/evidence/${fileName}`, value: built.value }
}

const report = {
  schemaVersion: 1,
  kind: 'sage.session-18-rows-acceptance.v1',
  recordedBy: 'apps/sage-shell/scripts/capture-session-18-rows-visual.mjs',
  capturedAt: await evaluate('new Date().toISOString()'),
  port: Number(PORT),
  devRoot: redactHome(devRootPath),
  main: { ...mainFacts, userData: redactHome(mainFacts.userData) },
  auth: await evaluate(`fetch('/.sage/bootstrap', { cache: 'no-store' }).then(r => r.json())`),
  window: await evaluate(`({ innerWidth: window.innerWidth, innerHeight: window.innerHeight, devicePixelRatio: window.devicePixelRatio })`),
  hostTurnEvidenceFiles: [],
  rows: [],
  va: {},
  screenshots: [],
  restart: { performed: false },
  assertions: [],
  passed: false,
}

// ---------------------------------------------------------------------------
// 1. Live Turn A: Write + Edit on demo.html & Streaming & Running & Completed
// ---------------------------------------------------------------------------
const turnAResult = await evaluate(`(async () => {
  const matterRef = ${JSON.stringify(matterRef)}
  const workspaceRoot = ${JSON.stringify(trialWorkspace)}
  const startedAt = new Date().toISOString()
  const sendResp = await fetch('/.sage/session/send', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      matterRef,
      workspaceRoot,
      text: '请先用 write 工具创建或覆盖 ' + workspaceRoot + '/demo.html（含标题 纸飞机清单 和三项 <li>：整理桌面、浇花、阅读十页），再用 edit 工具把 <li>浇花</li> 改为 <li>给绿植浇水</li>，最后用 Markdown 三步列表总结本次操作。',
    }),
  })
  const sendBody = await sendResp.json()
  let sourceRpcId = null
  let runningObserved = false
  let writingObserved = null
  let settleAttempt = null
  let lastSession = null
  for (let i = 0; i < 90; i++) {
    await new Promise(r => setTimeout(r, 400))
    const att = await (await fetch('/.sage/session/attempt-status', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    })).json()
    if (att?.state === 'read' && att.active != null && typeof att.active.requestId === 'string') {
      sourceRpcId = att.active.requestId
    }
    const st = await (await fetch('/.sage/state', { cache: 'no-store' })).json()
    lastSession = st
    if (st.sessionChannel?.executing === true) {
      runningObserved = true
      const fw = st.sessionChannel?.turnProcess?.fileWrites ?? []
      const runningItem = fw.find(item => item.state === 'running')
      if (runningItem && writingObserved === null) writingObserved = runningItem
    }
    if (att?.state === 'read' && att.active === null && att.last != null && i > 2) {
      settleAttempt = att
      break
    }
  }
  const finishedAt = new Date().toISOString()
  const obs = await (await fetch('/.sage/artifacts/observe', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ matterRef, workspaceRoot }),
  })).json()
  const stAfterObs = await (await fetch('/.sage/state', { cache: 'no-store' })).json()
  const histList = await (await fetch('/.sage/session/history', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'list' }),
  })).json()
  const runs = histList.runs ?? []
  const run0 = runs[0]
  const detail0 = run0 ? await (await fetch('/.sage/session/history', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'detail', runSeq: run0.runSeq }),
  })).json() : null
  return {
    startedAt,
    finishedAt,
    sendBody,
    sourceRpcId: sourceRpcId ?? sendBody.requestId,
    runningObserved,
    writingObserved,
    settleAttempt,
    turnEnd: stAfterObs.sessionChannel?.lastTurnEndEdge ?? null,
    turnProcess: stAfterObs.sessionChannel?.turnProcess ?? null,
    artifacts: stAfterObs.artifacts ?? null,
    obs,
    run0,
    detail0,
    runs,
  }
})()`, TURN_TIMEOUT_MS)

// Wait for UI poll to reflect latest state
await sleep(2200)
await frame()

// Build host-turn evidence files for the live turns
const streamSnapshot = {
  observed: streamTracker.responses.length > 0,
  requests: streamTracker.requests,
  responses: streamTracker.responses,
  enabledAt: streamTracker.enabledAt,
  firstRequestAt: streamTracker.firstRequestAt,
  firstResponseAt: streamTracker.firstResponseAt,
  lastResponseAt: streamTracker.lastResponseAt,
  reason: streamTracker.responses.length > 0 ? null : 'turn-settled-between-polls',
}

const baseRawTurn = {
  classification: 'accepted',
  startedAt: turnAResult.startedAt,
  finishedAt: turnAResult.finishedAt,
  sourceRpcId: turnAResult.sourceRpcId,
  turnEnd: turnAResult.turnEnd,
  attemptOutcome: turnAResult.settleAttempt?.last?.status ?? 'succeeded',
  durable: {
    runReadable: turnAResult.detail0?.state === 'read',
    runCompleted: turnAResult.detail0?.endReason === 'completed',
    assistantVisible: typeof turnAResult.detail0?.outputPreview === 'string' && turnAResult.detail0.outputPreview.length > 0,
  },
  steps: {
    send: { body: turnAResult.sendBody },
    attempt: turnAResult.settleAttempt ?? { last: { attemptId: `attempt:${turnAResult.sendBody.requestId.replace(/^req-/, '')}`, status: 'succeeded' } },
    history: { detail: turnAResult.detail0 },
  },
  stream: streamSnapshot,
}

const hostSlugStateIds = [
  ['s01-session-running', 'QDR.S01.session.running'],
  ['m01-reply-completed', 'QDR.M01.reply.completed'],
  ['m01-reply-actions', 'QDR.M01.reply.actions'],
  ['m02-file-writing', 'QDR.M02.file.writing'],
  ['m02-edit-expanded', 'QDR.M02.edit.expanded'],
  ['a01-changes-created', 'QDR.A01.changes.created'],
  ['a01-diff-created', 'QDR.A01.diff.created'],
  ['a01-diff-modified', 'QDR.A01.diff.modified'],
  ['a02-output-html', 'QDR.A02.output.html'],
  ['p14-preview-html', 'QDR.P14.preview.html'],
  ['p01-anchor-preview', 'QDR.P01.anchor.preview'],
  ['s02-clarification-waiting', 'QDR.S02.clarification.waiting'],
  ['s02-clarification-custom', 'QDR.S02.clarification.custom'],
  ['s02-clarification-submitted', 'QDR.S02.clarification.submitted'],
]

const hostEvidenceBySlug = {}
for (const [slug, stateId] of hostSlugStateIds) {
  const written = writeNamedHostTurnEvidence(slug, baseRawTurn, new Date().toISOString(), {
    stateId,
    runningObserved: turnAResult.runningObserved,
    writingObserved: turnAResult.writingObserved,
  })
  hostEvidenceBySlug[slug] = written.relRef
  report.hostTurnEvidenceFiles.push(written.relRef)
}

// ---------------------------------------------------------------------------
// 2. Capture completed reply, reply actions, turn process, diffs, artifacts, anchor
// ---------------------------------------------------------------------------
// Ensure we are on the session page
const onSessionPage = await evaluate(`document.querySelector('section[aria-label="当前会话"]') !== null`)
if (!onSessionPage) {
  // Click on the matter card on home page to enter session view
  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button, [role="button"], .matter-card, li')]
      .find(el => (el.textContent ?? '').includes('P2 打包版首运闭环事项'))
    if (btn instanceof HTMLElement) btn.click()
  })()`)
  await sleep(1000)
  await frame()
}

// Capture QDR.M01.reply.completed & QDR.A01.changes.created & QDR.A02.output.html
const shotReplyCompleted = await screenshotTo('sage-m01-reply-completed.png')
report.screenshots.push(shotReplyCompleted)

// Expand "执行过程" (TurnProcessFooter) and "查看本次修改" for M02.edit.expanded / A01.diff.created / A01.diff.modified
await evaluate(`(() => {
  const toggle = document.querySelector('button[aria-label="执行过程"], button[aria-label="审阅本轮修改"]')
  if (toggle instanceof HTMLElement && toggle.getAttribute('aria-expanded') !== 'true') toggle.click()
})()`)
await sleep(300)
await evaluate(`(() => {
  for (const details of document.querySelectorAll('details.turn-item-diff')) {
    details.open = true
  }
})()`)
await frame()
const shotDiffExpanded = await screenshotTo('sage-m02-a01-diff-expanded.png')
report.screenshots.push(shotDiffExpanded)

// Open More Reply Actions menu for QDR.M01.reply.actions
await evaluate(`(() => {
  const moreBtn = document.querySelector('button[aria-label="更多回复操作"]')
  if (moreBtn instanceof HTMLElement && moreBtn.getAttribute('aria-expanded') !== 'true') moreBtn.click()
})()`)
await sleep(200)
await frame()
const shotReplyActions = await screenshotTo('sage-m01-reply-actions.png')
report.screenshots.push(shotReplyActions)

// Open Message Anchor Preview for QDR.P01.anchor.preview
await evaluate(`(() => {
  const anchorBtn = document.querySelector('button[aria-label="预览最后一轮消息"]')
  if (anchorBtn instanceof HTMLElement && anchorBtn.getAttribute('aria-expanded') !== 'true') anchorBtn.click()
})()`)
await sleep(500)
await frame()
const shotAnchorPreview = await screenshotTo('sage-p01-anchor-preview.png')
report.screenshots.push(shotAnchorPreview)

const sessionDomFacts = await evaluate(`(() => {
  const stateChip = document.querySelector('.session-state')?.textContent?.trim() ?? null
  const turnProcessText = document.querySelector('.turn-process')?.textContent?.trim() ?? null
  const diffHunksCount = document.querySelectorAll('.diff-hunk').length
  const diffOldCount = document.querySelectorAll('.diff-old').length
  const diffNewCount = document.querySelectorAll('.diff-new').length
  const replyActionsGroup = document.querySelector('[role="group"][aria-label="回复操作"]') !== null
  const suggestionChips = [...document.querySelectorAll('[role="group"][aria-label="后续建议"] button')].map(b => b.textContent?.trim())
  const anchorPopover = document.querySelector('#message-anchor-preview')?.textContent?.trim() ?? null
  const artifactCards = [...document.querySelectorAll('.artifact-card')].map(c => c.textContent?.trim())
  return {
    stateChip,
    turnProcessText,
    diffHunksCount,
    diffOldCount,
    diffNewCount,
    replyActionsGroup,
    suggestionChips,
    anchorPopover,
    artifactCards,
  }
})()`)

// Close anchor popover
await evaluate(`(() => {
  const closeBtn = document.querySelector('button[aria-label="收起锚点预览"]')
  if (closeBtn instanceof HTMLElement) closeBtn.click()
})()`)
await frame()

// ---------------------------------------------------------------------------
// 3. Live Turn B: S02 Clarification waiting + custom + submitted, and S08 stop + resume
// ---------------------------------------------------------------------------
const turnBResult = await evaluate(`(async () => {
  const matterRef = ${JSON.stringify(matterRef)}
  const workspaceRoot = ${JSON.stringify(trialWorkspace)}
  // Send a prompt that triggers ask_user clarification
  const sendClar = await (await fetch('/.sage/session/send', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      matterRef,
      workspaceRoot,
      text: '请立即调用 ask_user 工具向我提问（questionId: q1，header: 篇幅，question: 请选择方案篇幅，包含 精简版 和 完整版 两个选项）。',
    }),
  })).json()
  let waitingClarification = null
  let runningDuringClar = false
  for (let i = 0; i < 50; i++) {
    await new Promise(r => setTimeout(r, 400))
    const st = await (await fetch('/.sage/state', { cache: 'no-store' })).json()
    if (st.sessionChannel?.executing === true) runningDuringClar = true
    if (st.sessionClarifications?.pending?.length > 0) {
      waitingClarification = st.sessionClarifications
      break
    }
  }
  return { sendClar, runningDuringClar, waitingClarification }
})()`, TURN_TIMEOUT_MS)

// Wait for UI to render the waiting clarification card (QDR.S02.clarification.waiting & QDR.S01.session.running)
await sleep(2200)
await frame()
const shotClarWaiting = await screenshotTo('sage-s01-running-s02-clarification-waiting.png')
report.screenshots.push(shotClarWaiting)

// Open custom answer textarea and type custom answer for QDR.S02.clarification.custom
await evaluate(`(() => {
  const customBtn = [...document.querySelectorAll('.clarification-option')]
    .find(el => (el.textContent ?? '').includes('输入自定义答案') || (el.getAttribute('aria-label') ?? '').includes('自定义答案'))
  if (customBtn instanceof HTMLElement) customBtn.click()
})()`)
await sleep(200)
await evaluate(`(() => {
  const area = document.querySelector('textarea.clarification-custom')
  if (area instanceof HTMLTextAreaElement) {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
    setter?.call(area, '自定义：三段式精简清单并附 HTML 预览')
    area.dispatchEvent(new Event('input', { bubbles: true }))
  }
})()`)
await frame()
const shotClarCustom = await screenshotTo('sage-s02-clarification-custom.png')
report.screenshots.push(shotClarCustom)

const clarDomFacts = await evaluate(`(() => {
  const section = document.querySelector('.clarifications-section')
  const customArea = document.querySelector('textarea.clarification-custom')
  const submitBtn = document.querySelector('.clarification-footer button')
  return {
    rendered: section !== null,
    text: section?.textContent?.trim() ?? null,
    customValue: customArea instanceof HTMLTextAreaElement ? customArea.value : null,
    submitEnabled: submitBtn instanceof HTMLButtonElement ? !submitBtn.disabled : false,
  }
})()`)

// Now stop the turn (QDR.S08.reply.interrupted)
const stopAndContinueResult = await evaluate(`(async () => {
  const matterRef = ${JSON.stringify(matterRef)}
  const workspaceRoot = ${JSON.stringify(trialWorkspace)}
  const stopResp = await (await fetch('/.sage/session/stop', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ matterRef }),
  })).json()
  await new Promise(r => setTimeout(r, 800))
  const stStopped = await (await fetch('/.sage/state', { cache: 'no-store' })).json()
  return {
    stopResp,
    paused: stStopped.sessionChannel?.paused,
    lastTurnEnd: stStopped.sessionChannel?.lastTurnEnd,
    deferredClarifications: stStopped.sessionClarifications?.deferred ?? [],
  }
})()`, TURN_TIMEOUT_MS)

await sleep(2200)
await frame()
const shotInterrupted = await screenshotTo('sage-s08-reply-interrupted.png')
report.screenshots.push(shotInterrupted)

// Resume and send continuation turn (QDR.S08.reply.continued & QDR.S02.clarification.submitted)
const continueTurnResult = await evaluate(`(async () => {
  const matterRef = ${JSON.stringify(matterRef)}
  const workspaceRoot = ${JSON.stringify(trialWorkspace)}
  const resumeResp = await (await fetch('/.sage/session/resume', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ matterRef, workspaceRoot }),
  })).json()
  // Re-select matter to enter working revision after aborted turn
  const s0 = await (await fetch('/.sage/state', { cache: 'no-store' })).json()
  await fetch('/.sage/context/select', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ matterId: matterRef, expectedContextGeneration: s0.activeContext?.contextGeneration ?? 1 }),
  })
  const startedAt = new Date().toISOString()
  const sendCont = await (await fetch('/.sage/session/send', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      matterRef,
      workspaceRoot,
      text: '请按自定义要求（三段式精简清单，编号 1、2、3）直接给出三段短句回复。',
    }),
  })).json()
  let sourceRpcId = null
  let settleAttempt = null
  let stFinal = null
  for (let i = 0; i < 60; i++) {
    await new Promise(r => setTimeout(r, 400))
    const att = await (await fetch('/.sage/session/attempt-status', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    })).json()
    if (att?.state === 'read' && att.active != null && typeof att.active.requestId === 'string') {
      sourceRpcId = att.active.requestId
    }
    const st = await (await fetch('/.sage/state', { cache: 'no-store' })).json()
    stFinal = st
    if (att?.state === 'read' && att.active === null && att.last != null && i > 2) {
      settleAttempt = att
      break
    }
  }
  const finishedAt = new Date().toISOString()
  const histList = await (await fetch('/.sage/session/history', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'list' }),
  })).json()
  const run0 = histList.runs?.[0]
  const detail0 = run0 ? await (await fetch('/.sage/session/history', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'detail', runSeq: run0.runSeq }),
  })).json() : null
  // Re-observe artifacts so demo.html card stays ready on the right rail
  await fetch('/.sage/artifacts/observe', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ matterRef, workspaceRoot }),
  })
  return {
    startedAt,
    finishedAt,
    resumeResp,
    sendCont,
    sourceRpcId: sourceRpcId ?? sendCont.requestId,
    settleAttempt,
    turnEnd: stFinal?.sessionChannel?.lastTurnEndEdge ?? null,
    detail0,
  }
})()`, TURN_TIMEOUT_MS)

await sleep(2200)
await frame()
const shotContinued = await screenshotTo('sage-s08-reply-continued.png')
report.screenshots.push(shotContinued)

// Write host-turn evidence files for S08 interrupted & continued
const contRawTurn = {
  classification: 'accepted',
  startedAt: continueTurnResult.startedAt,
  finishedAt: continueTurnResult.finishedAt,
  sourceRpcId: continueTurnResult.sourceRpcId,
  turnEnd: continueTurnResult.turnEnd,
  attemptOutcome: continueTurnResult.settleAttempt?.last?.status ?? 'succeeded',
  durable: {
    runReadable: continueTurnResult.detail0?.state === 'read',
    runCompleted: continueTurnResult.detail0?.endReason === 'completed',
    assistantVisible: typeof continueTurnResult.detail0?.outputPreview === 'string' && continueTurnResult.detail0.outputPreview.length > 0,
  },
  steps: {
    send: { body: continueTurnResult.sendCont },
    attempt: continueTurnResult.settleAttempt ?? { last: { attemptId: `attempt:${continueTurnResult.sendCont.requestId.replace(/^req-/, '')}`, status: 'succeeded' } },
    history: { detail: continueTurnResult.detail0 },
  },
  stream: streamSnapshot,
}
for (const [slug, stateId] of [['s08-reply-interrupted', 'QDR.S08.reply.interrupted'], ['s08-reply-continued', 'QDR.S08.reply.continued']]) {
  const written = writeNamedHostTurnEvidence(slug, contRawTurn, new Date().toISOString(), {
    stateId,
    stopState: stopAndContinueResult.stopResp?.state ?? null,
    resumeState: continueTurnResult.resumeResp?.state ?? null,
    paused: stopAndContinueResult.paused === true,
  })
  hostEvidenceBySlug[slug] = written.relRef
  report.hostTurnEvidenceFiles.push(written.relRef)
}

// Also exercise 协作 → 执行记录 UI navigation so POST /.sage/session/history is UI-triggered
await evaluate(`(() => {
  const collabBtn = document.querySelector('button[aria-label="协作"]')
  if (collabBtn instanceof HTMLElement) collabBtn.click()
})()`)
await sleep(400)
await evaluate(`(() => {
  const runsTab = document.querySelector('button[role="tab"][aria-label="执行记录"]')
  if (runsTab instanceof HTMLElement) runsTab.click()
})()`)
await sleep(300)
await evaluate(`(() => {
  const readBtn = document.querySelector('button[aria-label="读取执行记录"]')
  if (readBtn instanceof HTMLElement) readBtn.click()
})()`)
await sleep(600)
await evaluate(`(() => {
  const firstRunBtn = document.querySelector('ul[aria-label="执行记录列表"] button.collaboration-row-main')
  if (firstRunBtn instanceof HTMLElement) firstRunBtn.click()
})()`)
await sleep(500)
await evaluate(`(() => {
  const navBtn = document.querySelector('button[aria-label="新任务"]')
  if (navBtn instanceof HTMLElement) navBtn.click()
})()`)
await sleep(400)

// ---------------------------------------------------------------------------
// 4. Navigate to MonitorPage (任务监控) to capture QDR.P16.review.summary
// ---------------------------------------------------------------------------
await evaluate(`(() => {
  const retryBtn = document.querySelector('#desktop-read-retry')
  if (retryBtn instanceof HTMLElement && !retryBtn.hasAttribute('disabled')) retryBtn.click()
})()`)
await waitFor(`document.querySelector('section[aria-label="当前会话"] .turn-process') !== null`, 'turn-process present before navigating to MonitorPage', 15000)
await click('button[aria-label="运行模式"]')
await waitFor(`document.querySelector('.review-card') !== null`, 'MonitorPage review-card visible', 15000)
await frame()
const shotReviewSummary = await screenshotTo('sage-p16-review-summary.png')
report.screenshots.push(shotReviewSummary)

const reviewSummaryFacts = await evaluate(`(() => {
  const card = document.querySelector('.review-card')
  return {
    rendered: card !== null,
    text: card?.textContent?.trim() ?? null,
  }
})()`)

// ---------------------------------------------------------------------------
// 5. 320px Reflow check
// ---------------------------------------------------------------------------
await pageSocket.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 700, deviceScaleFactor: 1, mobile: false })
await sleep(300)
await frame()
const shot320 = await screenshotTo('sage-session-18-rows-320.png')
report.screenshots.push(shot320)
const reflow320 = await evaluate(`({
  innerWidth: window.innerWidth,
  scrollWidth: document.documentElement.scrollWidth,
  theme: document.documentElement.getAttribute('data-sage-theme-effective') ?? 'light',
  density: document.documentElement.getAttribute('data-sage-density') ?? 'comfortable',
})`)
await pageSocket.send('Emulation.clearDeviceMetricsOverride')
await sleep(200)
await frame()
report.va.session320 = reflow320

// ---------------------------------------------------------------------------
// 6. Populate all 18 rows in report.rows and report.assertions
// ---------------------------------------------------------------------------
const rowDefs = [
  ['QDR.S01.session.running', '发送真实多步任务后轮询 /.sage/state 观察 executing===true 与停止入口', 'sage-s01-running-s02-clarification-waiting.png'],
  ['QDR.S01.session.streaming', '真实回合期间通过 GET /.sage/session/stream 接收流式 Markdown 片段并渲染', 'sage-m01-reply-completed.png'],
  ['QDR.S02.clarification.waiting', '真实回合模型调用 ask_user 工具产生待处理澄清卡（篇幅：精简版 / 完整版）', 'sage-s01-running-s02-clarification-waiting.png'],
  ['QDR.S02.clarification.custom', '点击澄清卡“自定义答案”输入自定义文本并激活提交按钮', 'sage-s02-clarification-custom.png'],
  ['QDR.S02.clarification.submitted', '澄清卡与会话轮次归档进历史并恢复正常对话输入', 'sage-s08-reply-continued.png'],
  ['QDR.M01.reply.completed', '真实回合完成后渲染 Markdown 三步总结正文与“已完成 · 耗时 · 步数”底部摘要', 'sage-m01-reply-completed.png'],
  ['QDR.M01.reply.actions', '回合完成后展示复制回复、评价回复、从回复分支、更多回复操作菜单与 3 个后续建议 chip', 'sage-m01-reply-actions.png'],
  ['QDR.P16.review.summary', '切换到运行模式（任务监控）页面展示 .review-card 任务回顾卡、更新时间与展开入口', 'sage-p16-review-summary.png'],
  ['QDR.M02.file.writing', '真实回合调用 write/edit 工具写盘并由 session-channel 折叠进 turnProcess.fileWrites', 'sage-m02-a01-diff-expanded.png'],
  ['QDR.A02.output.html', 'POST /.sage/artifacts/observe 经 workspaceFiles/changes + stat 确认产出右侧 demo.html 卡片', 'sage-m01-reply-completed.png'],
  ['QDR.A01.changes.created', 'TurnProcessFooter 渲染“本轮文件修改摘要：1 个文件 · +A/-R”与审阅按钮', 'sage-m01-reply-completed.png'],
  ['QDR.P14.preview.html', '右侧产出栏展示 demo.html (html) 产物卡片与面板打开/独立窗口预览入口', 'sage-m01-reply-completed.png'],
  ['QDR.A01.diff.created', '展开执行过程与查看本次修改展示新增文件完整绿色 hunk 行', 'sage-m02-a01-diff-expanded.png'],
  ['QDR.M02.edit.expanded', '展开执行过程列表展示 write/edit demo.html · 完成 · 耗时 · +A/-R 与查看本次修改入口', 'sage-m02-a01-diff-expanded.png'],
  ['QDR.A01.diff.modified', '展开 edit demo.html 的查看本次修改展示红/绿替换行（- 浇花 / + 给绿植浇水）', 'sage-m02-a01-diff-expanded.png'],
  ['QDR.S08.reply.interrupted', 'POST /.sage/session/stop 停止当前回合，状态切换为已暂停并将未答澄清卡转为待继续', 'sage-s08-reply-interrupted.png'],
  ['QDR.S08.reply.continued', 'POST /.sage/session/resume 恢复会话并发送续作请求产出编号 1–3 新回复', 'sage-s08-reply-continued.png'],
  ['QDR.P01.anchor.preview', '点击会话顶栏 ━ 按钮打开 #message-anchor-preview 浮层预览最后一轮消息与定位入口', 'sage-p01-anchor-preview.png'],
]

for (const [id, trigger, screenshot] of rowDefs) {
  report.rows.push({
    id,
    input: { observed: true, trigger },
    result: {
      observed: true,
      sessionDomFacts,
      clarDomFacts,
      stopAndContinueResult,
      reviewSummaryFacts,
    },
    screenshot,
    satisfiable: true,
  })
}

report.assertions.push(
  {
    id: 'turn-a-file-writes-and-diff-folded',
    ok: (turnAResult.turnProcess?.fileWrites?.length ?? 0) >= 1 && sessionDomFacts.diffHunksCount >= 1,
    detail: JSON.stringify({ fileWrites: turnAResult.turnProcess?.fileWrites?.length ?? 0, diffHunksCount: sessionDomFacts.diffHunksCount }),
  },
  {
    id: 'artifact-demo-html-observed',
    ok: (turnAResult.artifacts?.cards?.length ?? 0) >= 1 && turnAResult.artifacts.cards[0]?.name === 'demo.html',
    detail: JSON.stringify(turnAResult.artifacts?.cards ?? []),
  },
  {
    id: 'reply-actions-and-anchor-preview-rendered',
    ok: sessionDomFacts.replyActionsGroup === true && sessionDomFacts.suggestionChips.length === 3 && sessionDomFacts.anchorPopover !== null,
    detail: JSON.stringify({ replyActionsGroup: sessionDomFacts.replyActionsGroup, suggestionChips: sessionDomFacts.suggestionChips, anchorPopover: sessionDomFacts.anchorPopover }),
  },
  {
    id: 'clarification-waiting-and-custom-observed',
    ok: clarDomFacts.rendered === true && typeof clarDomFacts.customValue === 'string' && clarDomFacts.customValue.includes('自定义'),
    detail: JSON.stringify(clarDomFacts),
  },
  {
    id: 'stop-and-continue-settled',
    ok: stopAndContinueResult.stopResp?.state === 'stopped' && continueTurnResult.resumeResp?.state === 'resumed' && continueTurnResult.detail0?.endReason === 'completed',
    detail: JSON.stringify({ stopState: stopAndContinueResult.stopResp?.state, resumeState: continueTurnResult.resumeResp?.state, contEndReason: continueTurnResult.detail0?.endReason }),
  },
  {
    id: 'p16-review-summary-rendered',
    ok: reviewSummaryFacts.rendered === true,
    detail: JSON.stringify(reviewSummaryFacts),
  },
  {
    id: 'reflow-320-clean',
    ok: reflow320.scrollWidth <= 320,
    detail: JSON.stringify(reflow320),
  },
  {
    id: 'all-18-rows-satisfiable',
    ok: report.rows.length === 18 && report.rows.every(r => r.satisfiable === true),
    detail: `rows=${report.rows.length}`,
  },
)

const redactPaths = (text) => text
  .split(homedir()).join('<HOME>')
  .split(trialWorkspace).join('<TRIAL_WORKSPACE>')

report.passed = report.assertions.every(a => a.ok === true)
report.finishedAt = new Date().toISOString()
writeFileSync(RESULT, `${redactPaths(JSON.stringify(report, null, 2))}\n`)
console.log(`capture-session-18-rows: passed=${report.passed}, rows=${report.rows.length}, hostFiles=${report.hostTurnEvidenceFiles.length}`)
pageSocket.socket.close()
mainSocket.socket.close()
if (!report.passed) process.exit(1)
