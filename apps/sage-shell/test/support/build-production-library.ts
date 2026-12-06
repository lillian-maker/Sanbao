/**
 * Compile `src/` to `lib/` for the window probes, then run the esbuild bundle
 * step so the materialized profile carries the real single-file React bundle
 * (ADR-0261). The window probes exercise production code, so this must verify
 * `lib/` matches current `src/` bytes before every spawn — a failed tsc, a
 * failed bundle build, or any byte drift in `src/` or `lib/` aborts or triggers
 * a clean forced rebuild instead of letting a stale `lib/` pass.
 *
 * ## Cryptographic content-digest fast path (fail-closed)
 *
 * Unlike mtime-only incremental `tsc`, we compute full SHA-256 digests over EVERY
 * input byte (`src/`, `scripts/build-renderer.mjs`, `tsconfig.json`, `package.json`,
 * `assets/`) AND EVERY emitted output byte (`lib/`). If `lib/.build-stamp.json`
 * matches both `inputsSha256` and `outputsSha256` bit-for-bit, redundant `--force`
 * rebuilds across the 11 Electron specs are skipped (~45 ms check vs ~10 s rebuild).
 * Any hand-patched or missing file in `lib/` immediately breaks `outputsSha256` and
 * triggers a full `--force` rebuild.
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require_ = createRequire(import.meta.url)
const shellRoot = fileURLToPath(new URL('../../', import.meta.url))
const libDir = join(shellRoot, 'lib')
const lockDir = join(libDir, '.build-lock')
const stampFile = join(libDir, '.build-stamp.json')
const LOCK_TIMEOUT_MS = 180_000
const LOCK_NO_PID_GRACE_MS = 5_000
const SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4))

function sleepMs(ms: number): void {
  Atomics.wait(SLEEP_BUFFER, 0, 0, ms)
}

function hashTree(roots: readonly string[], skipNames: ReadonlySet<string>): string {
  const hash = createHash('sha256')
  const walk = (abs: string, rel: string): void => {
    if (!existsSync(abs)) {
      hash.update(`missing\0${rel}\n`)
      return
    }
    const st = statSync(abs)
    if (st.isDirectory()) {
      const entries = readdirSync(abs).sort()
      for (const name of entries) {
        if (skipNames.has(name)) continue
        walk(join(abs, name), rel === '' ? name : `${rel}/${name}`)
      }
      return
    }
    if (st.isFile()) {
      hash.update(`file\0${rel}\0${st.size}\0`)
      hash.update(readFileSync(abs))
      hash.update('\n')
    }
  }
  for (const rel of roots) walk(join(shellRoot, rel), rel)
  return hash.digest('hex')
}

const INPUT_ROOTS = ['src', 'scripts/build-renderer.mjs', 'tsconfig.json', 'package.json', 'assets'] as const
const INPUT_SKIP = new Set<string>(['.DS_Store'])
const OUTPUT_SKIP = new Set<string>(['.DS_Store', '.build-lock', '.build-stamp.json', '.tsbuildinfo'])

function readStamp(): { readonly inputsSha256: string, readonly outputsSha256: string } | null {
  try {
    const parsed = JSON.parse(readFileSync(stampFile, 'utf8')) as Record<string, unknown>
    if (typeof parsed.inputsSha256 === 'string' && typeof parsed.outputsSha256 === 'string') {
      return { inputsSha256: parsed.inputsSha256, outputsSha256: parsed.outputsSha256 }
    }
  } catch {
    // Missing or unreadable stamp -> fail closed and rebuild.
  }
  return null
}

function runOrThrow(command: readonly string[], message: string): void {
  const result = spawnSync(process.execPath, [...command], {
    cwd: shellRoot,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    encoding: 'utf8',
    timeout: 120_000,
  })
  if (result.status !== 0) {
    throw new Error(`${message}:\n${result.stdout}\n${result.stderr}`)
  }
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/** Take the build lock, breaking one left behind by a dead holder. */
function acquireLock(): void {
  const startedAt = Date.now()
  mkdirSync(dirname(lockDir), { recursive: true })
  for (;;) {
    try {
      mkdirSync(lockDir)
      writeFileSync(join(lockDir, 'pid'), String(process.pid))
      return
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    }
    const pidFile = join(lockDir, 'pid')
    let holder: number | null = null
    try {
      const parsed = Number(readFileSync(pidFile, 'utf8'))
      if (Number.isInteger(parsed) && parsed > 0) holder = parsed
    } catch {
      // Directory vanished or pid not yet written.
    }
    if (holder === null) {
      let age = 0
      try {
        age = Date.now() - statSync(lockDir).mtimeMs
      } catch {
        continue
      }
      if (age > LOCK_NO_PID_GRACE_MS) {
        rmSync(lockDir, { recursive: true, force: true })
        continue
      }
    } else if (!Number.isFinite(holder) || !isAlive(holder)) {
      rmSync(lockDir, { recursive: true, force: true })
      continue
    } else if (Date.now() - startedAt > LOCK_TIMEOUT_MS) {
      throw new Error(`build lock held by pid ${holder} for over ${LOCK_TIMEOUT_MS} ms`)
    }
    sleepMs(50)
  }
}

/** Remove the lock only if this process still owns it. */
function releaseLock(): void {
  const pidFile = join(lockDir, 'pid')
  try {
    if (Number(readFileSync(pidFile, 'utf8')) !== process.pid) return
  } catch {
    return
  }
  rmSync(lockDir, { recursive: true, force: true })
}

export function buildProductionLibrary(): void {
  const tscPath = join(dirname(require_.resolve('typescript/package.json')), 'bin', 'tsc')
  acquireLock()
  try {
    const inputsSha256 = hashTree(INPUT_ROOTS, INPUT_SKIP)
    const stamp = readStamp()
    if (stamp !== null && stamp.inputsSha256 === inputsSha256) {
      const outputsSha256 = hashTree(['lib'], OUTPUT_SKIP)
      if (stamp.outputsSha256 === outputsSha256) return
    }
    runOrThrow([tscPath, '--build', 'tsconfig.json', '--force'], 'tsc build failed before the window probe')
    runOrThrow(['scripts/build-renderer.mjs'], 'renderer bundle build failed before the window probe')
    const outputsSha256 = hashTree(['lib'], OUTPUT_SKIP)
    writeFileSync(stampFile, `${JSON.stringify({ inputsSha256, outputsSha256 })}\n`)
  } finally {
    releaseLock()
  }
}
