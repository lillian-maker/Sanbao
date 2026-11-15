/** T9 / Wave B: the filesystem-watch Source — the second Source instance.
 *
 *  The semantics this file guards (design note:
 *  docs/notes/proposed/architecture/2026-11-14-event-driven-domain-layer.md):
 *    - the Source owns its read position (`watch-state.v1`, sealed) — a restart
 *      never replays files it already saw,
 *    - the first arm baselines the listing instead of minting Tickets for files
 *      that predate the rule,
 *    - the event identity is `relpath#version`, so an unchanged re-list is a
 *      domain duplicate and a rewrite is a new event,
 *    - a rule that cannot arm reports its named reason instead of vanishing.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it } from 'vitest'

import { createDomainWatchSource, loadDomainWatchRules } from '../src/main/domain/watch-source.js'
import type { DomainTrigger } from '../src/main/domain/types.js'

const roots: string[] = []
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }) })

const T0 = '2026-11-14T10:00:00.000Z'

function layout() {
  const root = mkdtempSync(join(tmpdir(), 'sage-watch-'))
  roots.push(root)
  const watched = join(root, 'watched')
  mkdirSync(watched, { recursive: true })
  return {
    root,
    watched,
    rulesFile: join(root, 'domain', 'watch-sources.json'),
    stateFile: join(root, 'domain', 'watch-state.v1'),
  }
}

function writeRules(rulesFile: string, rules: readonly Record<string, unknown>[]): void {
  mkdirSync(join(rulesFile, '..'), { recursive: true })
  writeFileSync(rulesFile, JSON.stringify({ version: 'sage.domain.watch.v1', rules }), { mode: 0o600 })
}

/** A write can land before the OS watcher finishes arming — fs.watch exposes no
 *  "armed" signal, and the Source deliberately tolerates the gap (the next event's
 *  diff picks it up). The test mirrors that tolerance: keep rewriting — each write
 *  is a new version — until a diff sees one, bounded by the vitest timeout. */
async function untilLanded(write: () => void, landed: () => boolean, timeoutMs = 15_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    write()
    const stepDeadline = Math.min(Date.now() + 600, deadline)
    while (Date.now() < stepDeadline) {
      if (landed()) return true
      await new Promise((resolve) => setTimeout(resolve, 40))
    }
  }
  return landed()
}

const baseRule = (watched: string): Record<string, unknown> => ({
  watchId: 'inbox-drop',
  name: '收件箱落盘',
  directory: watched,
  instruction: '检查新到的文件并给出处理建议。',
  workspaceRoot: '/tmp/executor-root',
  expertRef: 'preset-swe',
  matterRef: null,
})

function harness(l: ReturnType<typeof layout>) {
  const ingested: DomainTrigger[] = []
  const source = createDomainWatchSource({
    rulesFile: l.rulesFile,
    stateFile: l.stateFile,
    ingest: (trigger) => { ingested.push(trigger) },
    now: () => T0,
    randomKey: () => Buffer.alloc(32, 7),
  })
  return { source, ingested }
}

describe('domain watch rules (T9)', () => {
  it('parses a declared rule set and refuses malformed documents whole', () => {
    const l = layout()
    writeRules(l.rulesFile, [baseRule(l.watched)])
    const rules = loadDomainWatchRules(l.rulesFile)
    expect(rules).toHaveLength(1)
    expect(rules[0]?.watchId).toBe('inbox-drop')
    expect(rules[0]?.workspaceRoot).toBe('/tmp/executor-root')

    writeFileSync(l.rulesFile, '{"version":"other"}')
    expect(loadDomainWatchRules(l.rulesFile)).toEqual([])
    writeRules(l.rulesFile, [{ ...baseRule(l.watched), directory: 'relative/path' }])
    expect(loadDomainWatchRules(l.rulesFile)).toEqual([])
  })
})

describe('domain watch source read position (T9)', () => {
  it('baselines the first arm — files that predate the rule never mint events', () => {
    const l = layout()
    writeFileSync(join(l.watched, 'preexisting.txt'), 'old')
    writeRules(l.rulesFile, [baseRule(l.watched)])
    const h = harness(l)
    h.source.start()
    expect(h.ingested).toEqual([])
    expect(h.source.status()).toEqual([
      { watchId: 'inbox-drop', directory: l.watched, armed: true, reason: null },
    ])
    h.source.stop()
  })

  it('a file dropped while the Source was down fires exactly once on the next arm', () => {
    const l = layout()
    writeRules(l.rulesFile, [baseRule(l.watched)])
    const first = harness(l)
    first.source.start()
    first.source.stop()
    writeFileSync(join(l.watched, 'dropped.csv'), 'a,b\n1,2\n')

    const second = harness(l)
    second.source.start()
    expect(second.ingested).toHaveLength(1)
    const trigger = second.ingested[0]
    expect(trigger?.sourceId).toBe('fs-watch:inbox-drop')
    expect(trigger?.sourceEventId.startsWith('dropped.csv#')).toBe(true)
    expect(trigger?.threadKey).toBe('watch:inbox-drop')
    expect(trigger?.instruction).toContain(join(l.watched, 'dropped.csv'))
    expect(trigger?.scope).toMatchObject({
      kind: 'fs-watch', watchId: 'inbox-drop',
      workspaceRoot: '/tmp/executor-root', expertRef: 'preset-swe',
    })
    second.source.stop()

    // Third arm, nothing changed: the persisted position means no replay.
    const third = harness(l)
    third.source.start()
    expect(third.ingested).toEqual([])
    third.source.stop()
  })

  it('a rewrite is a new event id, an unchanged file is not', () => {
    const l = layout()
    writeRules(l.rulesFile, [baseRule(l.watched)])
    const first = harness(l)
    first.source.start()
    first.source.stop()
    writeFileSync(join(l.watched, 'report.md'), 'v1')

    const second = harness(l)
    second.source.start()
    expect(second.ingested).toHaveLength(1)
    const firstId = second.ingested[0]?.sourceEventId
    second.source.stop()

    writeFileSync(join(l.watched, 'report.md'), 'v1 — rewritten with more bytes')
    const third = harness(l)
    third.source.start()
    expect(third.ingested).toHaveLength(1)
    expect(third.ingested[0]?.sourceEventId.startsWith('report.md#')).toBe(true)
    expect(third.ingested[0]?.sourceEventId).not.toBe(firstId)
    third.source.stop()
  })

  it('reports a missing directory by name instead of arming silently', () => {
    const l = layout()
    writeRules(l.rulesFile, [{ ...baseRule(l.watched), directory: join(l.root, 'not-there') }])
    const h = harness(l)
    h.source.start()
    expect(h.source.status()).toEqual([
      { watchId: 'inbox-drop', directory: join(l.root, 'not-there'), armed: false, reason: 'watch-directory-missing' },
    ])
    h.source.stop()
  })

  it('a live fs.watch event fires the diff — file dropped while armed', { timeout: 20_000 }, async () => {
    const l = layout()
    writeRules(l.rulesFile, [baseRule(l.watched)])
    const h = harness(l)
    h.source.start()
    let version = 0
    expect(await untilLanded(
      () => { version += 1; writeFileSync(join(l.watched, 'live.txt'), `hello v${version}`) },
      () => h.ingested.length >= 1,
    )).toBe(true)
    expect(h.ingested[0]?.sourceEventId.startsWith('live.txt#')).toBe(true)
    h.source.stop()
  })
})
