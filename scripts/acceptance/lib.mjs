/** Pure helpers shared by the acceptance harness and its tests (file-size rule). */
import { join, resolve } from 'node:path'

export const CHECK_IDS = [
  'A11.tool-catalog', 'A11.search',
  'A17.routing-pane',
  'A14.voice-rejected',
  'A16.clusters', 'A16.proposal-create', 'A16.memory-pane', 'A16.promote-gate', 'A16.promote',
  'A13.drop-directory', 'A13.message',
  'A12.kickoff', 'A12.turn', 'A12.audit', 'A12.user-text',
  'A07.ring', 'A07.compaction',
]

export function parseArgs(argv) {
  const options = { app: '/Applications/Sage.app', port: 9231, cleanRoot: false, skip: [] }
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index]
    if (flag === '--clean-root') { options.cleanRoot = true; continue }
    const value = argv[++index]
    if (value === undefined || value.startsWith('--')) throw new Error(`${flag} requires a value`)
    if (flag === '--app') options.app = value
    else if (flag === '--out') options.out = value
    else if (flag === '--root') options.root = value
    else if (flag === '--port') {
      const port = Number(value)
      if (!Number.isSafeInteger(port) || port < 1024 || port > 65535) throw new Error('--port must be 1024..65535')
      options.port = port
    } else if (flag === '--skip') options.skip = value.split(',').map((id) => id.trim()).filter((id) => id !== '')
    else throw new Error(`unknown argument: ${flag}`)
  }
  const unknown = options.skip.filter((id) => !CHECK_IDS.includes(id))
  if (unknown.length > 0) throw new Error(`unknown check id(s) for --skip: ${unknown.join(', ')}`)
  if (options.root !== undefined) assertSafeRoot(options.root)
  return options
}

/** A caller-supplied root is never deleted unless --clean-root; the default Sage roots and home
 *  are always refused (the app would happily write into them, and cleanup would delete them). */
export function assertSafeRoot(root) {
  const target = resolve(root)
  const home = process.env.HOME ?? '/'
  const forbidden = [resolve('/'), resolve(home), join(home, 'Library', 'Application Support', 'Sage')]
  if (forbidden.some((item) => target === item || target.startsWith(`${item}/`))) {
    throw new Error(`--root must not be the filesystem root, home, or a default Sage data root: ${target}`)
  }
}

/** "投放目录：/path/to/drop/<id>" as the inbox card renders it. */
export function parseDropDirectory(text) {
  const match = /投放目录：(\S+)/u.exec(text)
  return match === null ? null : match[1]
}

/** The packaged app names itself "Sage/<version>" in the CDP version banner. */
export function sageVersionOf(userAgent, browser = '') {
  const match = /Sage\/(\d+\.\d+\.\d+)/u.exec(`${userAgent} ${browser}`)
  return match === null ? null : match[1]
}

export function compareVersion(left, right) {
  if (left === null || left === 'unknown') return -1
  const a = String(left).split('.').map(Number)
  const b = String(right).split('.').map(Number)
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

export function buildReport(checks, meta) {
  const failed = checks.filter((check) => check.status === 'fail')
  const missing = (meta.expected ?? []).filter((checkId) => !checks.some((check) => check.id === checkId))
  return {
    schema: 'sage.acceptance.feature-pages.v1',
    at: new Date().toISOString(),
    ...meta,
    passed: failed.length === 0 && missing.length === 0,
    summary: {
      total: checks.length,
      passed: checks.filter((check) => check.status === 'pass').length,
      failed: failed.length,
      skipped: checks.filter((check) => check.status === 'skipped').length,
      missing: missing.length,
    },
    ...(missing.length === 0 ? {} : { missing }),
    checks,
  }
}
