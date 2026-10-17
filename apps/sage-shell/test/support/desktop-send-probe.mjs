/**
 * P1-T13 desktop send probe.
 *
 * Boots the REAL Electron main process (lib/main/index.js), the real Host and the real
 * `/.sage/*` routes in a fresh SAGE_ROOT, then drives the real composer with CDP input and
 * records what `/.sage/session/send` actually answered.
 *
 * It never serves a fixture document, never injects a bridge, and never fabricates a receipt.
 * A missing prerequisite is a named blocker, not a pass.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { app, BrowserWindow } from 'electron'

const root = process.env.SAGE_SEND_PROBE_ROOT
if (root === undefined || root.length === 0) throw new Error('SAGE_SEND_PROBE_ROOT is required')
process.env.SAGE_ROOT = root

const { ensureSageDirectoriesSync, resolveSagePaths } = await import('../../lib/profile/paths.js')
const paths = resolveSagePaths({ home: homedir(), platform: process.platform, root })
ensureSageDirectoriesSync(paths)
app.setPath('userData', paths.electronUserDataDir)
app.setPath('sessionData', paths.sessionDataDir)
app.setPath('crashDumps', paths.crashDumpsDir)
app.setAppLogsPath(paths.logsDir)
app.disableHardwareAcceleration()
app.on('window-all-closed', () => {})

const RESULT_PREFIX = 'SAGE_DESKTOP_SEND_RESULT '
const WATCHDOG_MS = 120_000
const evidence = {
  booted: false,
  trialModeEnv: process.env.SAGE_TRIAL_MODE ?? null,
  bootstrap: null,
  state: null,
  canSubmit: null,
  submitSurface: null,
  typed: false,
  sendRequest: null,
  receipt: null,
  classification: null,
  blockers: [],
  cleanup: { hostExitRequested: false, forceExitUsed: false },
  fatal: null,
}
let window
let finished = false
let forceExit
const watchdog = setTimeout(() => finish(new Error('desktop send probe exceeded 120 seconds')), WATCHDOG_MS)

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const evaluate = (source) => window.webContents.executeJavaScript(source)

async function route(path, init) {
  return evaluate(`fetch(${JSON.stringify(path)}, ${JSON.stringify(init ?? {})}).then(async (response) => ({ status: response.status, body: await response.json().catch(() => null) }))`)
}
const readState = async () => {
  const answer = await route('/.sage/state')
  return answer.status === 200 && answer.body !== null && typeof answer.body === 'object' ? answer.body : null
}
async function waitForWindow(deadlineMs) {
  const start = Date.now()
  while (Date.now() - start < deadlineMs) {
    const candidate = BrowserWindow.getAllWindows()[0]
    if (candidate !== undefined && !candidate.isDestroyed()) return candidate
    await delay(100)
  }
  return undefined
}
async function waitForLoaded(target) {
  if (target.webContents.isLoading()) await new Promise((resolve) => target.webContents.once('did-finish-load', resolve))
  // The React root mounts after the document; wait for the composer to exist.
  const end = Date.now() + 30_000
  while (Date.now() < end) {
    const ready = await target.webContents.executeJavaScript(
      `document.querySelector('textarea[aria-label="任务输入"]') !== null`,
    ).catch(() => false)
    if (ready) return true
    await delay(100)
  }
  return false
}
async function command(method, params = {}) {
  return window.webContents.debugger.sendCommand(method, params)
}
async function pointOf(selector) {
  return evaluate(`(() => {
    const node = document.querySelector(${JSON.stringify(selector)});
    if (node === null) throw new Error('Missing target: ' + ${JSON.stringify(selector)});
    node.scrollIntoView({ block: 'center' });
    const r = node.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`)
}
async function clickSelector(selector) {
  const point = await pointOf(selector)
  await command('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 })
  await command('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 })
  await delay(60)
}
const blocked = (id, reason, detail) => evidence.blockers.push({ id, reason, detail: detail ?? null })

/** Install a recorder in the renderer around the REAL fetch; it never replaces a response. */
async function installRecorder() {
  await evaluate(`(() => {
    if (window.__sageSendProbe !== undefined) return;
    window.__sageSendProbe = [];
    const original = window.fetch.bind(window);
    window.fetch = async (...args) => {
      const response = await original(...args);
      try {
        if (String(args[0]).includes('/.sage/session/send')) {
          const body = await response.clone().json().catch(() => null);
          window.__sageSendProbe.push({ status: response.status, body });
        }
      } catch { /* recording must never break the request */ }
      return response;
    };
  })()`)
}
const readRecorder = () => evaluate(`window.__sageSendProbe ?? []`)

function classify(state) {
  const matter = state?.matter ?? null
  const canSubmit = matter === null ? true : (
    matter.actionability === 'allowed'
    && matter.authorizationState === 'authorized'
    && matter.compatibilityOutcome === 'equivalent'
    && matter.availabilityState === 'available'
  )
  evidence.canSubmit = {
    value: canSubmit,
    matterSlot: matter === null ? 'null' : 'present',
    ...(matter === null ? {} : {
      actionability: matter.actionability ?? null,
      authorizationState: matter.authorizationState ?? null,
      compatibilityOutcome: matter.compatibilityOutcome ?? null,
      availabilityState: matter.availabilityState ?? null,
    }),
    streamBroken: state?.sessionChannel?.streamBroken ?? null,
  }
  const active = state?.activeContext ?? null
  const workspaces = Array.isArray(state?.workspaces?.entries) ? state.workspaces.entries : []
  const links = Array.isArray(state?.matterLinks?.links) ? state.matterLinks.links : []
  const activeWorkspace = active?.state === 'active'
    ? workspaces.find((entry) => entry?.workspaceId === active.workspaceRef)
    : undefined
  const defaultLink = active?.state === 'active'
    ? links.find((entry) => entry?.matterRef === active.matterId && entry?.isDefault === true)
    : undefined
  evidence.submitSurface = {
    auth: state?.service?.auth?.status ?? null,
    activeContext: active?.state ?? null,
    workspaceKnown: typeof activeWorkspace?.path === 'string' && activeWorkspace.path !== '',
    defaultLinkKnown: defaultLink !== undefined,
    sessionState: state?.sessionChannel?.state ?? null,
    canSubmit,
  }
  return { active, workspaceRoot: activeWorkspace?.path, canSubmit }
}

async function run() {
  await import('../../lib/main/index.js')
  await app.whenReady()
  const target = await waitForWindow(60_000)
  if (target === undefined) throw new Error('the Sage window did not appear')
  window = target
  if (!await waitForLoaded(target)) throw new Error('the desktop composer did not mount')
  evidence.booted = true
  window.webContents.debugger.attach('1.3')
  await installRecorder()

  const bootstrap = await route('/.sage/bootstrap')
  evidence.bootstrap = bootstrap.body
  const state = await readState()
  evidence.state = state === null ? null : { service: state.service ?? null, activeContext: state.activeContext ?? null }
  if (state === null) { blocked('send', 'state-unavailable'); evidence.classification = 'blocked'; return }
  const surface = classify(state)
  if (surface.active?.state !== 'active') { blocked('send', 'no-active-matter', evidence.submitSurface); evidence.classification = 'blocked'; return }
  if (surface.workspaceRoot === undefined || surface.workspaceRoot === '') {
    blocked('send', 'no-trusted-workspace', evidence.submitSurface); evidence.classification = 'blocked'; return
  }

  // Real input: focus the textarea by a real click, insert text, then click the real send button.
  await clickSelector('textarea[aria-label="任务输入"]')
  await command('Input.insertText', { text: 'P1-T13 真机发送探针' })
  await delay(120)
  evidence.typed = await evaluate(`document.querySelector('textarea[aria-label="任务输入"]').value.length > 0`)
  await clickSelector('button[aria-label="发送任务"]')

  const end = Date.now() + 20_000
  let captured = []
  while (Date.now() < end) {
    captured = await readRecorder()
    if (captured.length > 0) break
    await delay(100)
  }
  evidence.sendRequest = captured[0] ?? null
  if (captured.length === 0) {
    const notice = await evaluate(`document.querySelector('.composer-local-note')?.textContent ?? null`).catch(() => null)
    blocked('send', 'no-send-request-observed', { typed: evidence.typed, notice, surface: evidence.submitSurface })
    evidence.classification = 'blocked'
    return
  }
  const receipt = captured[0].body
  evidence.receipt = {
    status: captured[0].status,
    state: receipt?.state ?? null,
    code: receipt?.code ?? null,
    sessionId: receipt?.sessionId ?? null,
    requestId: receipt?.requestId ?? null,
    mode: receipt?.mode ?? null,
  }
  evidence.classification = ['accepted', 'deferred', 'refused', 'unknown'].includes(receipt?.state)
    ? receipt.state
    : 'unrecognised'
}

function finish(error) {
  if (finished) return
  finished = true
  clearTimeout(watchdog)
  if (error) evidence.fatal = `${error?.name ?? 'Error'}: ${String(error?.message ?? error).slice(0, 300)}`
  try { if (window !== undefined && !window.isDestroyed()) window.webContents.debugger.detach() } catch { /* already detached */ }
  evidence.cleanup.hostExitRequested = true
  writeFileSync(1, `${RESULT_PREFIX}${JSON.stringify(evidence)}\n`)
  if (window !== undefined && !window.isDestroyed()) window.destroy()
  app.quit()
  forceExit = setTimeout(() => { evidence.cleanup.forceExitUsed = true; app.exit(2) }, 10_000)
  forceExit.unref?.()
}

run().then(() => finish(), finish)
