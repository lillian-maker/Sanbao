#!/usr/bin/env node
/**
 * Feature-page acceptance for the packaged Sage app (A11/A12/A13/A14/A16/A17/A07).
 *
 * Why this exists: DMG-06 (accept-dmg) only proves first-launch / restart / knowledge surfaces.
 * The feature pages shipped since 0.1.16 were verified by hand once; a release should not depend
 * on someone remembering how. This script drives the installed app over CDP on a throwaway data
 * root, writes a JSON report plus screenshots, and exits non-zero on any failure.
 *
 * Isolation: SAGE_ROOT is a fresh 0700 temp dir, so fixtures never touch the user's data root and
 * Electron's single-instance lock (per userData under SAGE_ROOT) never collides with a running
 * app. Two-phase boot: the profile bootstrap refuses a non-pristine root, so the first launch
 * only provisions it; fixtures are written after a finished install ('host ready'), then a second
 * launch reads them — the same order a real install sees.
 *
 * Honesty rules baked into the checks: every assertion is scoped to the element it claims to
 * prove (never the whole page text), negative paths are exercised directly (promotion without a
 * regression reference, voice family write), and a check that needs a newer build or an API key
 * is reported as skipped — never as passed. `--skip` prevents execution; it can never rewrite an
 * executed failure.
 *
 * usage: node scripts/acceptance/feature-pages.mjs [--app <Sage.app>] [--out <dir>] [--port 9231]
 *                                                   [--root <dir>] [--clean-root] [--skip id,id]
 * exit: 0 = every executed check passed (skips listed), 1 = at least one check failed,
 *       2 = usage or launch error.
 */
/** Feature-page acceptance entry: lifecycle, report and exit code. The checks live in
 *  checks.mjs and the pure helpers in lib.mjs (file-size rule); see the header below for usage. */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { Cdp, assertApp, connectPage, installFinished, launch, stop, waitFor } from './cdp.mjs'
import { finishOnboarding, runChecks, seedPlaybookRuns } from './checks.mjs'
import { CHECK_IDS, buildReport, parseArgs, sageVersionOf } from './lib.mjs'

export { CHECK_IDS, assertSafeRoot, buildReport, compareVersion, parseArgs, parseDropDirectory, sageVersionOf } from './lib.mjs'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

// ---------------------------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------------------------

async function main(argv) {
  let options
  try { options = parseArgs(argv) } catch (error) {
    process.stderr.write(`feature-pages: ${error.message}\n`)
    return 2
  }
  let executable
  try { executable = assertApp(options.app) } catch (error) {
    process.stderr.write(`feature-pages: ${error.message}\n`)
    return 2
  }
  try {
    await fetch(`http://127.0.0.1:${options.port}/json/version`, { signal: AbortSignal.timeout(700) })
    process.stderr.write(`feature-pages: CDP port ${String(options.port)} is already in use (a previous run's app may still be alive); kill it or pass --port\n`)
    return 2
  } catch { /* free */ }

  const stamp = new Date().toISOString().replace(/[:.]/gu, '-')
  const outDir = resolve(repoRoot, options.out ?? `tmp/acceptance/feature-pages-${stamp}`)
  mkdirSync(outDir, { recursive: true })
  const ownRoot = options.root === undefined
  // /var is a symlink to /private/var on macOS; the matter store refuses a non-canonical data
  // root (matter-store-non-canonical-root), so the harness must hand the app a real path.
  const sageRoot = ownRoot ? realpathSync(mkdtempSync(join(tmpdir(), 'sage-feature-pages-'))) : realpathSync(resolve(options.root))
  mkdirSync(sageRoot, { recursive: true, mode: 0o700 })

  const results = []
  let launchInfo
  let cdp
  let launchFailed = false
  const cleanup = async () => {
    cdp?.close()
    if (launchInfo !== undefined) await stop(launchInfo, options.port).catch((error) => results.push({ id: 'cleanup', status: 'fail', detail: String(error) }))
    if (ownRoot || options.cleanRoot) rmSync(sageRoot, { recursive: true, force: true })
  }
  const signal = () => { void cleanup().finally(() => process.exit(130)) }
  process.once('SIGINT', signal)
  process.once('SIGTERM', signal)

  try {
    const logPath = join(outDir, 'app-launch.log')
    let provision
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      rmSync(logPath, { force: true })
      provision = await launch(executable, sageRoot, options.port, logPath)
      try {
        await waitFor(() => {
          if (installFinished(logPath)) return true
          try { process.kill(-provision.pgid, 0); return null } catch { throw new Error('the app exited before its profile install finished') }
        }, { timeoutMs: 180_000, intervalMs: 800, what: 'the profile install to finish' })
        break
      } catch (error) {
        await stop(provision, options.port).catch(() => undefined)
        if (attempt === 2) throw error
        if (!ownRoot) throw new Error(`${error.message}; pass a fresh --root (the current one holds a partial install)`)
        rmSync(sageRoot, { recursive: true, force: true })
        mkdirSync(sageRoot, { recursive: true, mode: 0o700 })
      }
    }
    await stop(provision, options.port)
    seedPlaybookRuns(sageRoot)
    launchInfo = await launch(executable, sageRoot, options.port, logPath)
    const version = sageVersionOf(launchInfo.version['User-Agent'], launchInfo.version.Browser)
    if (version === null) throw new Error('the app did not report its version over CDP')
    cdp = await connectPage(options.port)
    await finishOnboarding(cdp)
    await runChecks(cdp, {
      sageRoot,
      version,
      outDir,
      apiKeyPresent: (process.env.DEEPSEEK_API_KEY ?? '').length >= 8,
    }, results)
  } catch (error) {
    launchFailed = true
    let pageState = null
    try {
      pageState = cdp === undefined ? null : await cdp.evaluate(`return { text: (document.body ? document.body.innerText : '').slice(0, 1200), href: location.href }`)
      if (cdp !== undefined) await cdp.screenshot(join(outDir, 'harness-failure.png'), writeFileSync)
    } catch { pageState = null }
    if (pageState !== null) writeFileSync(join(outDir, 'harness-failure.json'), `${JSON.stringify(pageState, null, 2)}\n`, 'utf8')
    results.push({ id: 'harness', status: 'fail', detail: `${error instanceof Error ? error.message : String(error)}${pageState === null ? '' : ` (page: ${JSON.stringify(pageState).slice(0, 400)})`}` })
  } finally {
    process.removeListener('SIGINT', signal)
    process.removeListener('SIGTERM', signal)
    await cleanup()
  }

  const expected = CHECK_IDS.filter((checkId) => !options.skip.includes(checkId))
  const executed = results.filter((check) => !options.skip.includes(check.id))
  for (const skippedId of options.skip) executed.push({ id: skippedId, status: 'skipped', detail: 'skipped by --skip (not executed)' })
  const report = buildReport(executed, {
    app: options.app,
    version: launchInfo === undefined ? null : sageVersionOf(launchInfo.version['User-Agent'], launchInfo.version.Browser),
    root: ownRoot ? null : sageRoot,
    expected,
  })
  const reportPath = join(outDir, 'report.json')
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
  for (const check of executed) process.stdout.write(`${check.status.toUpperCase().padEnd(7)} ${check.id} — ${check.detail}\n`)
  process.stdout.write(`feature-pages: ${String(report.summary.passed)}/${String(report.summary.total)} passed, ${String(report.summary.skipped)} skipped, ${String(report.summary.missing)} missing → ${reportPath}\n`)
  return launchFailed ? 2 : (report.passed ? 0 : 1)
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = await main(process.argv.slice(2))
}
