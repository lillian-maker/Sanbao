/**
 * Stale attestation temp-root janitor.
 *
 * `runtime-artifact-attestation.ts` removes its `sage-attestation-normalize-*`
 * root in a `finally` block. A timeout, SIGKILL, or `process.exit` skips that
 * block, so by 2026-10-26 the user TMPDIR held 923 roots / 53.5GB. The gate
 * sweeps only roots older than the retention window before it starts any
 * check; a live run's root is younger than that window.
 *
 * The retention is deliberately a constant, not an env knob: the only safe
 * value for a temp root is "older than any live run". The longest observed
 * gate run (full, ~10 min) is far below six hours.
 */
import { lstatSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const ATTESTATION_TEMP_PREFIX = 'sage-attestation-normalize-'
export const ATTESTATION_TEMP_RETENTION_MS = 6 * 60 * 60 * 1000

/**
 * Remove stale attestation temp roots. Best-effort: a root that cannot be
 * removed is reported, never thrown, because the gate's verdict is about its
 * checks, not about temp cleanup.
 *
 * @param {{
 *   tempRoot?: string,
 *   retentionMs?: number,
 *   now?: number,
 *   remove?: (path: string) => void,
 * }} [options]
 * @returns {{ removed: string[], failed: string[] }}
 */
export function cleanupStaleAttestationDirs(options = {}) {
  const tempRoot = options.tempRoot ?? tmpdir()
  const retentionMs = options.retentionMs ?? ATTESTATION_TEMP_RETENTION_MS
  const now = options.now ?? Date.now()
  const remove = options.remove ?? ((path) => rmSync(path, { recursive: true, force: true }))
  const removed = []
  const failed = []
  let entries
  try {
    entries = readdirSync(tempRoot, { withFileTypes: true })
  } catch {
    return { removed, failed }
  }
  for (const entry of entries) {
    if (!entry.name.startsWith(ATTESTATION_TEMP_PREFIX)) continue
    const path = join(tempRoot, entry.name)
    let stats
    try {
      // lstat, not stat: a symlink wearing the prefix must not be followed.
      stats = lstatSync(path)
    } catch {
      continue
    }
    if (!stats.isDirectory() || now - stats.mtimeMs < retentionMs) continue
    try {
      remove(path)
      removed.push(path)
    } catch {
      failed.push(path)
    }
  }
  return { removed, failed }
}
