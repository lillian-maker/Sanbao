/** ADR-0371 D3: the trial-root marker.
 *
 * Trial mode used to leave no trace on disk. The only durable artifact was the generated
 * policy, which a later production launch would read and inherit — trial grants bound to
 * whatever identity signed in next. The marker makes a data root's mode an explicit, verifiable
 * fact: a root carrying it is a trial root, and a production launch refuses to open it.
 *
 * The file is deliberately tiny and exact. It carries no secret and no authority; it records
 * only that this root was claimed by trial mode and when.
 */
import { lstatSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const TRIAL_ROOT_MARKER_FILE = 'trial-root.json'
export const TRIAL_ROOT_MARKER_SCHEMA = 'sage.trial-root.v1'

export type TrialRootMarker =
  | { readonly state: 'absent' }
  | { readonly state: 'trial', readonly createdAt: string }
  | { readonly state: 'invalid', readonly reason: string }

export function trialRootMarkerPath(root: string): string {
  return join(root, TRIAL_ROOT_MARKER_FILE)
}

/**
 * Reads the marker without following symlinks: `lstat` decides the entry's own type, so a link
 * pointing at a plausible file is refused rather than read. A missing marker is `absent`; any
 * other deviation from the exact shape is `invalid` and the caller must refuse to start —
 * silently treating a malformed marker as absent would make deleting its contents a way to
 * re-open a trial root as production.
 */
export function readTrialRootMarker(root: string): TrialRootMarker {
  const path = trialRootMarkerPath(root)
  let entry
  try {
    entry = lstatSync(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { state: 'absent' }
    return { state: 'invalid', reason: `unreadable: ${String((error as Error).message)}` }
  }
  if (entry.isSymbolicLink()) return { state: 'invalid', reason: 'symlink' }
  if (!entry.isFile()) return { state: 'invalid', reason: 'not-a-regular-file' }
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return { state: 'invalid', reason: 'unparseable' }
  }
  const record = raw as {
    readonly schemaVersion?: unknown
    readonly mode?: unknown
    readonly createdAt?: unknown
  } | null
  if (record === null || typeof record !== 'object') return { state: 'invalid', reason: 'shape' }
  if (record.schemaVersion !== TRIAL_ROOT_MARKER_SCHEMA) return { state: 'invalid', reason: 'schemaVersion' }
  if (record.mode !== 'trial') return { state: 'invalid', reason: 'mode' }
  if (typeof record.createdAt !== 'string' || Number.isNaN(Date.parse(record.createdAt))) {
    return { state: 'invalid', reason: 'createdAt' }
  }
  return { state: 'trial', createdAt: record.createdAt }
}

/**
 * Writes the marker atomically. An existing valid trial marker is left untouched: a restart
 * must not rewrite history, and the original `createdAt` is the evidence of when the root was
 * claimed. A malformed existing entry throws — the caller refuses to start rather than
 * overwriting a file whose content it did not author.
 */
export function writeTrialRootMarker(root: string, createdAt: string): void {
  const path = trialRootMarkerPath(root)
  let existing = false
  try {
    lstatSync(path)
    existing = true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  if (existing) {
    const current = readTrialRootMarker(root)
    if (current.state === 'trial') return
    throw new Error(`sage shell: refusing to overwrite ${path}: ${current.state === 'invalid' ? current.reason : 'unexpected state'}`)
  }
  const temporary = `${path}.${process.pid}.tmp`
  writeFileSync(temporary, `${JSON.stringify({ schemaVersion: TRIAL_ROOT_MARKER_SCHEMA, mode: 'trial', createdAt }, null, 2)}\n`, { mode: 0o600 })
  renameSync(temporary, path)
}
