/**
 * Compile `src/` to `lib/` for the window probes, then run the esbuild bundle
 * step so the materialized profile carries the real single-file React bundle
 * (ADR-0261). The window probes exercise production code, so this must run
 * before every spawn — a failed tsc or a failed bundle build aborts the spec
 * instead of letting a stale `lib/` pass.
 *
 * ## Why `--force`
 *
 * `tsc --build` without `--force` is incremental and decides from mtimes alone:
 * if `lib/` exists and every input looks older than `tsconfig.tsbuildinfo`, it
 * prints `is up to date` and emits nothing — **even when the outputs were
 * modified in place**. That is exactly the state a stale or hand-patched `lib/`
 * is in, so an incremental build cannot prove the probes ran this source. The
 * measured cost on this machine is 0.14 s incremental vs 4.6 s forced; paying
 * ~4.5 s per spec is the price of the evidence meaning what it says.
 *
 * ## Why the lock
 *
 * vitest runs spec files in parallel workers. Two forced builds against the
 * same `lib/` would interleave writes and the bundle step would race the
 * compile, so the build is serialized across processes with an exclusive
 * directory. A holder that dies without cleaning up would wedge every later
 * run, so the lock records its pid and is broken when that pid is gone.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require_ = createRequire(import.meta.url)
const shellRoot = fileURLToPath(new URL('../../', import.meta.url))
const lockDir = join(shellRoot, 'lib', '.build-lock')
const LOCK_TIMEOUT_MS = 180_000
/** A lock directory without a `pid` file is only stale after this long — a live holder is
 *  between `mkdirSync` and its first write for a few milliseconds, and treating that gap as
 *  stale lets two workers remove each other's lock and build in parallel. */
const LOCK_NO_PID_GRACE_MS = 5_000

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
      // A pid file caught mid-write can read as an empty string; `Number('')` is 0 and would
      // look like a dead process, deleting a live lock. Only a positive integer is a holder.
      const parsed = Number(readFileSync(pidFile, 'utf8'))
      if (Number.isInteger(parsed) && parsed > 0) holder = parsed
    } catch {
      // Either the directory vanished between our mkdir and this read (its owner released it),
      // or no pid was written yet. Both resolve by retrying; only the age check below may
      // declare the lock abandoned.
    }
    if (holder === null) {
      // Another worker just created the directory and has not written its pid yet. That gap is
      // milliseconds wide; breaking the lock here would let both workers build at once. Only a
      // lock directory that stayed pid-less past the grace period was abandoned mid-acquire.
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
      // Stale lock from a killed worker: it can never be released by its owner.
      rmSync(lockDir, { recursive: true, force: true })
      continue
    } else if (Date.now() - startedAt > LOCK_TIMEOUT_MS) {
      throw new Error(`build lock held by pid ${holder} for over ${LOCK_TIMEOUT_MS} ms`)
    }
    spawnSync(process.execPath, ['-e', 'setTimeout(() => {}, 50)'])
  }
}

/** Remove the lock only if this process still owns it — a lock broken and re-taken by another
 *  worker must not be deleted out from under its new holder. */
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
    runOrThrow([tscPath, '--build', 'tsconfig.json', '--force'], 'tsc build failed before the window probe')
    runOrThrow(['scripts/build-renderer.mjs'], 'renderer bundle build failed before the window probe')
  } finally {
    releaseLock()
  }
}
