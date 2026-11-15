/**
 * T9 / Wave B: the filesystem-watch Source — the second Source instance of the
 * domain layer (the first is the automation timer in automation-scheduler.ts).
 *
 * Why a main-side watcher instead of the mounted fs-observation feed:
 * `workspaceFiles/changes` only opens against a **live session** bound to the
 * root (`resolveFileScope`), and the `fs/observed` clues it replays come from
 * instrumented tool writes — the OS is not watched. A domain watch must fire on
 * files dropped by anything (including before any Session exists), so the
 * Source owns a plain `fs.watch` over device-declared directories. That is a
 * deliberate deviation from the design note's "不新建 watcher" — the mounted
 * pathway cannot see the event class this Source exists for.
 *
 * Read position (superagent: the Source holds it, a restart never replays):
 * a sealed snapshot at `<root>/domain/watch-state.v1` records each watcher's
 * last-seen `{relpath: 'mtimeMs:size'}`. On arm:
 *  - no snapshot → the current listing IS the baseline; nothing fires (a first
 *    boot cannot mint Tickets for files that predate the rule),
 *  - snapshot present → diff against the current listing; files added or
 *    changed while the app was down are unread events and fire exactly once
 *    (the event id carries the version, so a re-diff is a domain duplicate,
 *    never a second Ticket).
 *
 * `fs.watch` is armed non-recursive on each directory (direct entries only —
 * the same depth the harness's own WorkspaceChangeFeed watches). Rules live in
 * `<root>/domain/watch-sources.json` (plain JSON, `sage.domain.watch.v1`) and
 * are read at arm time; editing them needs a restart — the honest MVP limit.
 */
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, watch, writeFileSync, type FSWatcher } from 'node:fs'
import { join, resolve } from 'node:path'

import type { DomainTrigger } from './types.js'

import { createDeviceSealer } from '../draft-store.js'

const RULES_VERSION = 'sage.domain.watch.v1'
const STATE_VERSION = 'sage.domain.watch-state.v1'
const MAX_FILE_BYTES = 256 * 1024
/** Collapse fs.watch's event burst into one diff pass. */
const DEBOUNCE_MS = 250

/** One declared watch rule — the Source instance's declaration AND the Mandate
 *  executor facts it hands to every Trigger it mints. */
export interface DomainWatchRule {
  readonly watchId: string
  /** Human-facing label for the Panel card (falls back to watchId). */
  readonly name: string | null
  /** Absolute directory to watch (direct entries only). */
  readonly directory: string
  /** The Mandate instruction prefix; the changed file's path is appended. */
  readonly instruction: string
  /** Executor binding: session cwd + expert preset. Either may be null — the
   *  dispatch port answers executor-unbound rather than guessing. */
  readonly workspaceRoot: string | null
  readonly expertRef: string | null
  /** Optional session-binding key; dispatch derives `domain:fs-watch:<id>` when null. */
  readonly matterRef: string | null
}

export interface DomainWatchStatusEntry {
  readonly watchId: string
  readonly directory: string
  readonly armed: boolean
  readonly reason: string | null
}

export interface DomainWatchSource {
  readonly start: () => void
  readonly stop: () => void
  readonly status: () => readonly DomainWatchStatusEntry[]
}

export interface DomainWatchSourceDeps {
  readonly rulesFile: string
  readonly stateFile: string
  readonly ingest: (trigger: DomainTrigger) => void
  readonly now: () => string
  readonly randomKey: () => Buffer
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const bounded = (value: unknown, max = 512): value is string =>
  typeof value === 'string' && value !== '' && value.length <= max

const nullableString = (value: unknown, max = 512): value is string | null =>
  value === null || (typeof value === 'string' && value.length <= max)

const adoptablePath = (value: unknown): value is string =>
  typeof value === 'string' && value.startsWith('/') && !value.includes('\u0000') && value.length <= 4096

/** Rules are a device-local config: plain JSON, never minted by the app. An
 *  unreadable or invalid document is an empty rule set — the Source reports it
 *  honestly through `status` rather than watching something undeclared. */
export function loadDomainWatchRules(rulesFile: string): readonly DomainWatchRule[] {
  let value: unknown
  try {
    if (!existsSync(rulesFile)) return []
    if (statSync(rulesFile).size > MAX_FILE_BYTES) return []
    value = JSON.parse(readFileSync(rulesFile, 'utf8'))
  } catch {
    return []
  }
  if (!isRecord(value) || value.version !== RULES_VERSION || !Array.isArray(value.rules)) return []
  const rules: DomainWatchRule[] = []
  for (const entry of value.rules) {
    if (!isRecord(entry)) return []
    const { watchId, name, directory, instruction, workspaceRoot, expertRef, matterRef } = entry
    if (!bounded(watchId, 128) || !/^[a-z0-9][a-z0-9-]*$/u.test(watchId)) return []
    if (name !== undefined && name !== null && !bounded(name, 200)) return []
    if (!adoptablePath(directory)) return []
    if (typeof instruction !== 'string' || instruction.length > 4000) return []
    if (!nullableString(workspaceRoot, 4096) || !nullableString(expertRef, 256) || !nullableString(matterRef, 256)) return []
    if (workspaceRoot !== null && !adoptablePath(workspaceRoot)) return []
    rules.push({
      watchId,
      name: typeof name === 'string' ? name : null,
      directory: resolve(directory),
      instruction,
      workspaceRoot,
      expertRef,
      matterRef,
    })
  }
  return rules
}

/** One directory listing entry's version token — mtime+size is the Source's own
 *  freshness fact (never parsed, only compared). */
interface WatchEntryMap { readonly [relpath: string]: string }

interface WatchSnapshot {
  readonly entries: WatchEntryMap
  readonly armedAt: string
}

interface WatchStateDocument {
  readonly watchers: Record<string, WatchSnapshot>
}

function listDirectFiles(directory: string): WatchEntryMap | null {
  let names: string[]
  try {
    names = readdirSync(directory)
  } catch {
    return null
  }
  const entries: Record<string, string> = {}
  for (const name of names) {
    if (name.startsWith('.')) continue
    const absolute = join(directory, name)
    try {
      const stat = statSync(absolute)
      if (!stat.isFile()) continue
      entries[name] = `${String(stat.mtimeMs)}:${String(stat.size)}`
    } catch {
      continue
    }
  }
  return entries
}

export function createDomainWatchSource(deps: DomainWatchSourceDeps): DomainWatchSource {
  const stateDirectory = join(deps.stateFile, '..')
  const sealer = createDeviceSealer({
    keyFile: join(stateDirectory, '.device-key'),
    directory: stateDirectory,
    randomKey: deps.randomKey,
  })
  const watchers = new Map<string, FSWatcher>()
  const pending = new Map<string, ReturnType<typeof setTimeout>>()
  const statuses: DomainWatchStatusEntry[] = []

  const readState = (): WatchStateDocument => {
    if (!existsSync(deps.stateFile)) return { watchers: {} }
    try {
      if (statSync(deps.stateFile).size > MAX_FILE_BYTES) return { watchers: {} }
      const opened = sealer.open(readFileSync(deps.stateFile))
      if (!isRecord(opened) || opened.schemaVersion !== STATE_VERSION || !isRecord(opened.watchers)) return { watchers: {} }
      const watchers: Record<string, WatchSnapshot> = {}
      for (const [watchId, raw] of Object.entries(opened.watchers)) {
        if (!isRecord(raw) || !isRecord(raw.entries)) return { watchers: {} }
        const entries: Record<string, string> = {}
        for (const [relpath, version] of Object.entries(raw.entries)) {
          if (typeof relpath !== 'string' || typeof version !== 'string') return { watchers: {} }
          entries[relpath] = version
        }
        watchers[watchId] = {
          entries,
          armedAt: typeof raw.armedAt === 'string' ? raw.armedAt : '',
        }
      }
      return { watchers }
    } catch {
      return { watchers: {} }
    }
  }

  const writeState = (document: WatchStateDocument): boolean => {
    const temporary = `${deps.stateFile}.${randomUUID()}.tmp`
    try {
      mkdirSync(stateDirectory, { recursive: true, mode: 0o700 })
      writeFileSync(temporary, sealer.seal({ schemaVersion: STATE_VERSION, ...document }), { mode: 0o600, flag: 'wx' })
      renameSync(temporary, deps.stateFile)
      return true
    } catch {
      return false
    } finally {
      try { rmSync(temporary, { force: true }) } catch {}
    }
  }

  /** Diff `current` against the watcher's persisted position, fire one Trigger
   *  per added/changed file, then commit the new position. Deletions are not
   *  work requests — they only move the position forward. */
  const diff = (rule: DomainWatchRule, state: WatchStateDocument): void => {
    const current = listDirectFiles(rule.directory)
    if (current === null) {
      const entry = statuses.find((item) => item.watchId === rule.watchId)
      if (entry !== undefined) {
        // Status entries are frozen reads of one rule's arm state; a post-arm
        // list failure flips the armed fact by name, never silently.
        statuses.splice(statuses.indexOf(entry), 1, { ...entry, armed: false, reason: 'watch-directory-unreadable' })
      }
      return
    }
    const snapshot = state.watchers[rule.watchId]
    if (snapshot === undefined) {
      // First arm: the listing is the baseline — pre-existing files are not events.
      state.watchers[rule.watchId] = { entries: { ...current }, armedAt: deps.now() }
      writeState(state)
      return
    }
    const changed: readonly string[] = Object.keys(current).filter(
      (relpath) => snapshot.entries[relpath] !== current[relpath],
    ).sort()
    if (changed.length === 0) {
      // Deletions still move the position forward so a recreate reads as new.
      const removed = Object.keys(snapshot.entries).some((relpath) => !(relpath in current))
      if (removed) {
        state.watchers[rule.watchId] = { entries: { ...current }, armedAt: snapshot.armedAt }
        writeState(state)
      }
      return
    }
    for (const relpath of changed) {
      const version = current[relpath]
      const absolute = join(rule.directory, relpath)
      deps.ingest({
        sourceId: `fs-watch:${rule.watchId}`,
        // The version token is the event identity: a rewrite of the same file is
        // a new event, an unchanged file is the same event — a domain duplicate.
        sourceEventId: `${relpath}#${version ?? ''}`,
        threadKey: `watch:${rule.watchId}`,
        occurredAt: deps.now(),
        summary: `${rule.name ?? `监听 ${rule.watchId}`}：新文件 ${relpath}`,
        instruction: `${rule.instruction}\n\n触发文件：${absolute}`,
        scope: {
          kind: 'fs-watch',
          watchId: rule.watchId,
          directory: rule.directory,
          matterRef: rule.matterRef,
          workspaceRoot: rule.workspaceRoot,
          expertRef: rule.expertRef,
        },
        payload: { watchId: rule.watchId, relPath: relpath, absolutePath: absolute, fileVersion: version ?? '' },
      })
    }
    state.watchers[rule.watchId] = { entries: { ...current }, armedAt: snapshot.armedAt }
    writeState(state)
  }

  const scheduleDiff = (rule: DomainWatchRule, state: WatchStateDocument): void => {
    const existing = pending.get(rule.watchId)
    if (existing !== undefined) clearTimeout(existing)
    pending.set(rule.watchId, setTimeout(() => {
      pending.delete(rule.watchId)
      diff(rule, state)
    }, DEBOUNCE_MS))
  }

  return {
    start() {
      const rules = loadDomainWatchRules(deps.rulesFile)
      const state = readState()
      for (const rule of rules) {
        // Path containment: a rule may only watch directories under itself —
        // resolve() above already dropped `..`; a symlinked directory is the
        // user's own declared fact, same contract as workspace adoption.
        if (!existsSync(rule.directory) || !statSync(rule.directory).isDirectory()) {
          statuses.push({ watchId: rule.watchId, directory: rule.directory, armed: false, reason: 'watch-directory-missing' })
          continue
        }
        // Arm position first: a file dropped between diff and watch-open is seen
        // by the NEXT event's diff (its version differs from the snapshot).
        diff(rule, state)
        try {
          const watcher = watch(rule.directory, { persistent: false }, () => scheduleDiff(rule, state))
          watcher.on('error', () => {
            const entry = statuses.find((item) => item.watchId === rule.watchId)
            if (entry !== undefined) {
              statuses.splice(statuses.indexOf(entry), 1, { ...entry, armed: false, reason: 'watch-error' })
            }
          })
          watchers.set(rule.watchId, watcher)
          statuses.push({ watchId: rule.watchId, directory: rule.directory, armed: true, reason: null })
        } catch {
          statuses.push({ watchId: rule.watchId, directory: rule.directory, armed: false, reason: 'watch-unsupported' })
        }
      }
    },
    stop() {
      for (const timer of pending.values()) clearTimeout(timer)
      pending.clear()
      for (const watcher of watchers.values()) watcher.close()
      watchers.clear()
    },
    status: () => [...statuses],
  }
}
