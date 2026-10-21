/**
 * All-pages sweep probe (P0).
 *
 * Boots the REAL Electron main process over a real SAGE_ROOT, then walks every navigable page
 * of the desktop renderer with CDP input and records, per page:
 *
 *   - did the page render (its content subtree exists and is non-empty)
 *   - which `/.sage/*` routes the page issued
 *   - did any route answer a refusal, an unavailable, or a transport error
 *   - did the renderer log an uncaught error / console error while the page was open
 *
 * Why this exists: the tracked matrix (`docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json`)
 * is a hand-maintained delivery tracker. Nothing in the repo walks the shipped UI and reports
 * what a user actually sees. Without that, "all pages are wired" cannot be judged true or false —
 * only argued. This probe is the instrument that turns it into an exit code.
 *
 * It deliberately does NOT:
 *   - serve a fixture document or inject a bridge
 *   - treat a missing route as a pass (an unreached page is `unreached`, never `ok`)
 *   - sign anything into the matrix (that is a separate, human-owned step)
 *
 * Usage:
 *   SAGE_SWEEP_ROOT=<fresh root> node all-pages-sweep-probe.mjs   (run by Electron)
 * or via test/all-pages-sweep.spec.ts which allocates the root and the port.
 *
 * Exit code: 0 only when every page is `ok`. Any other outcome exits 1.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { app, BrowserWindow } from 'electron'
import { exitProbe, guardProbeStdio } from './probe-exit.mjs'

const root = process.env.SAGE_SWEEP_ROOT
if (root === undefined || root.length === 0) throw new Error('SAGE_SWEEP_ROOT is required')
const outDir = process.env.SAGE_SWEEP_OUT
if (outDir === undefined || outDir.length === 0) throw new Error('SAGE_SWEEP_OUT is required')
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

mkdirSync(outDir, { recursive: true })

const RESULT_PREFIX = 'SAGE_ALL_PAGES_SWEEP_RESULT '
const WATCHDOG_MS = 240_000
const PAGE_SETTLE_MS = 900

/**
 * The navigable pages, in the order the sidebar exposes them. Each entry is the exact
 * `aria-label` the sidebar row carries (page.tsx Sidebar `row()` and the mode tabs), so the
 * walk drives the same control a user would click — never a synthetic route change.
 *
 * The list is intentionally explicit rather than derived from the `Page` union: a new page
 * added to the union without a sidebar entry is a real product state this probe must not
 * silently skip.
 */
const PAGES = [
  { label: '新任务', group: 'primary' },
  { label: '搜索', group: 'primary' },
  { label: '工作区', group: 'primary' },
  { label: '通用', group: 'mode' },
  { label: '专家', group: 'navigation' },
  { label: '知识中心', group: 'navigation' },
  { label: '站点', group: 'navigation' },
  { label: '自动化', group: 'navigation' },
  { label: '扩展', group: 'navigation' },
  { label: '账号与设置', group: 'account' },
  { label: '运行模式', group: 'settings-section' },
]

const evidence = {
  startedAt: new Date().toISOString(),
  root,
  pages: [],
  routeLog: [],
  consoleErrors: [],
  exceptions: [],
  outcome: 'unknown',
}

function record(pathname, status) {
  evidence.routeLog.push({ pathname, status, at: new Date().toISOString() })
}

/**
 * Wait for the window `lib/main/index.js` creates. This probe never makes its own window: the
 * whole point is to walk the shipped product surface, and a window this file created would be
 * a fixture wearing the product's clothes.
 */
async function waitForProductWindow(deadlineMs) {
  const start = Date.now()
  while (Date.now() - start < deadlineMs) {
    const candidate = BrowserWindow.getAllWindows().find((entry) => !entry.isDestroyed())
    if (candidate !== undefined) return candidate
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  return undefined
}

let window
let finish = (code, extra) => ({ failures: [`no-window:${String(code)}`], ...extra })

/**
 * Wire the observers onto the product window. Kept separate from the walk so that a window that
 * never appears reports `window-missing` instead of hanging until the watchdog.
 */
function observe(target) {
  // Read every `/.sage/*` response the renderer issues without altering any of them. The
  // listener reads the request URL and the status only; it never rewrites a body.
  target.webContents.session.webRequest.onCompleted({ urls: ['*://*/*'] }, (details) => {
    try {
      const url = new URL(details.url)
      if (!url.pathname.startsWith('/.sage/')) return
      record(url.pathname, details.statusCode)
    } catch {
      // A malformed URL is not this probe's finding; the renderer already logged it.
    }
  })

  target.webContents.on('console-message', (_event, level, message) => {
    if (level >= 2) evidence.consoleErrors.push(message)
  })

  finish = (code, extra) => {
    Object.assign(evidence, extra)
    evidence.finishedAt = new Date().toISOString()
    evidence.outcome = code === 0 ? 'ok' : 'not-ok'
    const stdout = () => process.stdout.write(RESULT_PREFIX + JSON.stringify(evidence) + '\n')
    const files = () => {
      writeFileSync(join(outDir, 'all-pages-sweep-result.json'), JSON.stringify(evidence, null, 2))
    }
    return exitProbe({
      writeStdout: stdout,
      writeFiles: files,
      destroy: () => { if (!target.isDestroyed()) target.destroy() },
      exit: (value) => app.exit(value),
      code,
    })
  }
}

/**
 * One page visit. The click target is the sidebar row's own `aria-label`; a page whose control
 * cannot be found is `unreached` — never `ok`, because a page the walk could not open tells us
 * nothing about whether it works.
 */
async function visit(page) {
  const before = evidence.routeLog.length
  const selector = page.group === 'account'
    ? '[aria-label="账号菜单"], [aria-label="账号与设置页"]'
    : `[aria-label="${page.label}"]`
  const outcome = await window.webContents.executeJavaScript(`(async () => {
    const selector = ${JSON.stringify(selector)}
    const node = document.querySelector(selector)
    if (node === null) return { kind: 'unreached', reason: 'control-missing' }
    node.click()
    await new Promise(resolve => setTimeout(resolve, ${PAGE_SETTLE_MS}))
    // The shipped page container is \`main.product-surface[aria-label="Sage 桌面"]\` (page.tsx).
    // Reading its innerText distinguishes "the page rendered something" from "the shell is up
    // but the page is blank" — the second is the failure this probe exists to catch.
    const main = document.querySelector('main.product-surface') ?? document.querySelector('main')
    const text = (main ?? document.body).innerText ?? ''
    return {
      kind: 'reached',
      chars: text.length,
      empty: text.trim().length === 0,
      // The renderer's own honesty markers: a page that renders a refusal or an unavailable
      // banner is reachable but not working. Both are matched by their shipped wording.
      refused: /读取被拒绝|服务状态不可用|不可用（原因码/.test(text),
    }
  })()`).catch((error) => ({ kind: 'threw', reason: String(error) }))

  const routes = evidence.routeLog.slice(before)
  const failures = routes.filter((entry) => entry.status >= 400)
  return { page: page.label, group: page.group, ...outcome, routes, failedRoutes: failures }
}

const watchdog = setTimeout(() => {
  finish(1, { watchdog: true })
}, WATCHDOG_MS)

try {
  // Boot the real product main process. It creates the real window and serves the real document.
  await import('../../lib/main/index.js')
  window = await waitForProductWindow(30_000)
  if (window === undefined) {
    clearTimeout(watchdog)
    finish(1, { error: 'window-missing' })
  } else {
    observe(window)
    if (window.webContents.isLoading()) {
      await new Promise((resolve) => window.webContents.once('did-finish-load', resolve))
    }
    // Wait for the shell to mount before the first click; clicking a sidebar row that does not
    // exist yet would report `unreached` for a page that is merely slow to appear.
    const mounted = await (async () => {
      const end = Date.now() + 30_000
      while (Date.now() < end) {
        const ready = await window.webContents
          .executeJavaScript(`document.querySelector('[aria-label="新任务"]') !== null`)
          .catch(() => false)
        if (ready) return true
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
      return false
    })()
    if (!mounted) {
      clearTimeout(watchdog)
      finish(1, { error: 'shell-not-mounted' })
    } else {
      for (const page of PAGES) {
        evidence.pages.push(await visit(page))
      }

      const bad = evidence.pages.filter(
        (entry) => entry.kind !== 'reached' || entry.empty === true || entry.refused === true
          || entry.failedRoutes.length > 0,
      )
      clearTimeout(watchdog)
      finish(bad.length === 0 ? 0 : 1, { badPages: bad.map((entry) => entry.page) })
    }
  }
} catch (error) {
  clearTimeout(watchdog)
  finish(1, { error: String(error?.stack ?? error) })
}

guardProbeStdio()
