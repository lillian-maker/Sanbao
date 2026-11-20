/** CDP client + packaged-app lifecycle for the feature-page acceptance harness.
 *
 *  Split out of feature-pages.mjs (file-size rule). Two hard-won rules live here:
 *  - a page target can exist before its document does, and a crashed network service leaves a
 *    stale target behind — attach only to a live document and reconnect when the target is
 *    replaced;
 *  - a failed launch still owns a process group. Kill it before throwing, or the next run binds
 *    a busy debugging port and silently faces a foreign app.
 */
import { spawn } from 'node:child_process'
import { existsSync, openSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms))

export async function waitFor(probe, { timeoutMs = 30_000, intervalMs = 400, what = 'condition' } = {}) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const value = await probe()
    if (value !== null && value !== false && value !== undefined) return value
    await sleep(intervalMs)
  }
  throw new Error(`timed out waiting for ${what}`)
}

export class Cdp {
  constructor(url) { this.url = url; this.nextId = 1; this.pending = new Map(); this.ws = null; this.closed = false }

  async open() {
    this.ws = new WebSocket(this.url)
    this.ws.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data))
      if (message.id !== undefined && this.pending.has(message.id)) {
        this.pending.get(message.id).resolve(message)
        this.pending.delete(message.id)
      }
    })
    const rejectAll = (reason) => {
      this.closed = true
      for (const [, entry] of this.pending) entry.reject(new Error(reason))
      this.pending.clear()
    }
    this.ws.addEventListener('close', () => rejectAll('page target lost (CDP socket closed)'))
    this.ws.addEventListener('error', () => rejectAll('page target lost (CDP socket error)'))
    await new Promise((resolveOpen, rejectOpen) => {
      this.ws.addEventListener('open', resolveOpen, { once: true })
      this.ws.addEventListener('error', () => rejectOpen(new Error('CDP socket error')), { once: true })
    })
  }

  send(method, params = {}, timeoutMs = 20_000) {
    if (this.closed) return Promise.reject(new Error('page target lost'))
    const id = this.nextId++
    return new Promise((resolveSend, rejectSend) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        rejectSend(new Error(`CDP ${method} timed out`))
      }, timeoutMs)
      this.pending.set(id, {
        resolve: (message) => { clearTimeout(timer); resolveSend(message) },
        reject: (error) => { clearTimeout(timer); rejectSend(error) },
      })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  async evaluate(expression) {
    const answer = await this.send('Runtime.evaluate', {
      expression: `(async () => { ${expression} })()`,
      awaitPromise: true, returnByValue: true, userGesture: true,
    })
    if (answer.result?.exceptionDetails !== undefined) {
      throw new Error(`page script failed: ${JSON.stringify(answer.result.exceptionDetails.exception?.description ?? answer.result.exceptionDetails.text)}`)
    }
    return answer.result?.result?.value ?? null
  }

  async clickPoint(point) {
    if (point === null) return false
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await this.send('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, button: 'left', clickCount: 1 })
    }
    return true
  }

  async clickLabel(label) {
    const point = await this.evaluate(`
      const target = ${JSON.stringify(label)}
      const el = [...document.querySelectorAll('button,a,[role=button]')]
        .find((node) => node.getAttribute('aria-label') === target || (node.textContent || '').trim() === target)
      if (el === undefined) return null
      el.scrollIntoView({ block: 'center' })
      const rect = el.getBoundingClientRect()
      if (rect.width < 1 || rect.height < 1) return null
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
    `)
    return await this.clickPoint(point)
  }

  async clickSummary(text) {
    const point = await this.evaluate(`
      const target = ${JSON.stringify(text)}
      const el = [...document.querySelectorAll('summary')].find((node) => (node.textContent || '').trim() === target)
      if (el === undefined) return null
      el.scrollIntoView({ block: 'center' })
      const rect = el.getBoundingClientRect()
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
    `)
    if (point === null) return false
    await this.clickPoint(point)
    return await waitFor(() => this.evaluate(`
      const el = [...document.querySelectorAll('summary')].find((node) => (node.textContent || '').trim() === ${JSON.stringify(text)})
      return el !== undefined && el.parentElement instanceof HTMLDetailsElement && el.parentElement.open
    `), { timeoutMs: 5000, what: 'the details section to open' })
  }

  async pressMetaComma() {
    for (const type of ['rawKeyDown', 'keyUp']) {
      await this.send('Input.dispatchKeyEvent', { type, modifiers: 4, key: ',', code: 'Comma', windowsVirtualKeyCode: 188, nativeVirtualKeyCode: 43 })
    }
  }

  async setInput(label, value) {
    return await this.evaluate(`
      const el = [...document.querySelectorAll('input,textarea')].find((node) => node.getAttribute('aria-label') === ${JSON.stringify(label)})
      if (el === undefined) return false
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)})
      el.dispatchEvent(new Event('input', { bubbles: true }))
      return el.value === ${JSON.stringify(value)}
    `)
  }

  async screenshot(outPath, writeFileSync) {
    const shot = await this.send('Page.captureScreenshot', { format: 'png' })
    if (shot.result?.data === undefined) return false
    writeFileSync(outPath, Buffer.from(shot.result.data, 'base64'))
    return true
  }

  close() { try { this.ws?.close() } catch { /* already gone */ } }
}

export function assertApp(app) {
  const executable = join(app, 'Contents', 'MacOS', 'Sage')
  if (!existsSync(executable)) throw new Error(`packaged Sage executable not found: ${executable}`)
  return executable
}

/** Only the variables the app needs. The operator's shell may hold unrelated tokens; a whole-env
 *  spread hands them to the app and every host child (accept-dmg keeps the same narrow list).
 *  DEEPSEEK_API_KEY is passed only when the caller set it, and only ever read for presence. */
export function launchEnvironment(sageRoot) {
  const env = { SAGE_ROOT: sageRoot }
  for (const name of ['PATH', 'HOME', 'TMPDIR', 'LANG', 'USER', 'SHELL']) {
    if (typeof process.env[name] === 'string') env[name] = process.env[name]
  }
  const apiKey = process.env.DEEPSEEK_API_KEY
  if (typeof apiKey === 'string' && apiKey.length >= 8) env.DEEPSEEK_API_KEY = apiKey
  return env
}

export async function launch(executable, sageRoot, port, logPath) {
  const logFd = openSync(logPath, 'a', 0o600)
  const child = spawn(executable, [`--remote-debugging-port=${String(port)}`], {
    cwd: dirname(executable),
    detached: true,
    env: launchEnvironment(sageRoot),
    stdio: ['ignore', logFd, logFd],
  })
  child.unref()
  try {
    await waitFor(async () => {
      try { return (await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(1000) })).ok } catch { return null }
    }, { timeoutMs: 90_000, what: 'the CDP port' })
  } catch (error) {
    try { process.kill(-child.pid, 'SIGKILL') } catch { /* already gone */ }
    throw error
  }
  const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()
  return { child, pgid: child.pid, version }
}

/** The string a completed profile install logs. 'profile reconcile unchanged' also appears at the
 *  very start of a fresh-root install and is NOT a finished-install signal. */
export function installFinished(logPath) {
  try { return readFileSync(logPath, 'utf8').includes('host ready, dsh') } catch { return false }
}

export async function connectPage(port) {
  return await waitFor(async () => {
    let targets
    try {
      targets = await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(1000) })).json()
    } catch { return null }
    const page = targets.find((target) => target.type === 'page' && String(target.url).startsWith('dsh-app://'))
    if (page === undefined) return null
    const cdp = new Cdp(page.webSocketDebuggerUrl)
    try {
      await cdp.open()
      const alive = await cdp.evaluate('return document.body !== null').catch(() => false)
      if (alive !== true) { cdp.close(); return null }
      return cdp
    } catch {
      cdp.close()
      return null
    }
  }, { timeoutMs: 120_000, intervalMs: 700, what: 'a live app page over CDP' })
}

export async function stop(launchInfo, port) {
  try { process.kill(-launchInfo.pgid, 'SIGTERM') } catch { /* already gone */ }
  const deadline = Date.now() + 20_000
  while (Date.now() < deadline) {
    try { process.kill(-launchInfo.pgid, 0) } catch { break }
    await sleep(300)
  }
  try { process.kill(-launchInfo.pgid, 'SIGKILL') } catch { /* gone */ }
  await waitFor(async () => {
    try {
      await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(500) })
      return null
    } catch { return true }
  }, { timeoutMs: 15_000, what: 'the CDP port to close' })
  try { process.kill(-launchInfo.pgid, 0); throw new Error(`app process group ${String(launchInfo.pgid)} survived SIGKILL`) } catch (error) {
    if (error instanceof Error && error.message.includes('survived')) throw error
  }
}
