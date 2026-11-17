/**
 * A05 (ADR-0493 D16): local recall index over memory items and knowledge entries.
 *
 * One SQLite file under the data root (`$SAGE_ROOT/memory/recall.sqlite`) built with the FTS5
 * module that ships inside Electron's own SQLite — no new dependency, no service.
 *
 * Chinese has no word boundaries, so indexed text and queries are both turned into CJK bigrams
 * plus ASCII words before they reach FTS5's default tokenizer. The index is rebuilt only when the
 * source content digest changes: a send costs one hash and one row read, not a re-index.
 *
 * Recall is enrichment, never a boundary. A broken index answers `unavailable` so the caller can
 * say so in the injected line instead of dropping memory silently.
 */
import { createHash } from 'node:crypto'
import { chmodSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { MEMORY_CATEGORY_LABELS } from '../appservice/contracts.js'
import { readKnowledgeBases, readKnowledgeEntries } from './knowledge-store.js'
import { readMemoryStore } from './memory-store.js'

export const RECALL_TOP_K = 5
export const RECALL_BODY_LIMIT = 160
/** A chat message becomes one term per CJK bigram; 12 OR'd terms already covers a long sentence. */
const RECALL_TERM_LIMIT = 12

export interface MemoryRecallHit {
  readonly kind: 'memory' | 'knowledge'
  readonly ref: string
  readonly label: string
  readonly body: string
  readonly at: string
}

export type MemoryRecallRead =
  | { readonly state: 'ok'; readonly hits: readonly MemoryRecallHit[] }
  | { readonly state: 'unavailable' }

export function recallIndexPath(root: string): string {
  return join(root, 'memory', 'recall.sqlite')
}

/** The index is a plaintext copy of the corpus; dropping it is part of forgetting. */
export function forgetRecallIndex(root: string): void {
  try { rmSync(recallIndexPath(root), { force: true }) } catch { /* nothing to forget */ }
}

const CJK_RUN = /[㐀-䶿一-鿿豈-﫿]+/gu
const ASCII_WORD = /[a-z0-9][a-z0-9_-]*/gu

function recallTerms(text: string): string[] {
  const lower = text.toLowerCase()
  const terms = new Set<string>()
  for (const run of lower.match(CJK_RUN) ?? []) {
    if (run.length === 1) terms.add(run)
    for (let i = 0; i + 1 < run.length; i += 1) terms.add(run.slice(i, i + 2))
  }
  for (const word of lower.match(ASCII_WORD) ?? []) {
    if (word.length >= 2) terms.add(word)
  }
  return [...terms]
}

interface RecallRow extends MemoryRecallHit {
  readonly tokens: string
}

function collectRows(root: string): RecallRow[] {
  const rows: RecallRow[] = []
  const memory = readMemoryStore(root)
  if (memory.state === 'read') {
    for (const item of memory.items) {
      rows.push({
        kind: 'memory',
        ref: item.memoryId,
        label: MEMORY_CATEGORY_LABELS[item.category],
        body: item.content,
        at: item.updatedAt,
        tokens: recallTerms(item.content).join(' '),
      })
    }
  }
  const bases = readKnowledgeBases(root)
  if (bases.state === 'read') {
    for (const base of bases.bases) {
      // A send carries no workspace reference, so fail closed: workspace-scoped bases stay out.
      if (base.scope !== 'user') continue
      const entries = readKnowledgeEntries(root, base.baseId)
      if (entries === null) continue // that base's own page already reports the unreadable notebook
      for (const entry of entries) {
        rows.push({
          kind: 'knowledge',
          ref: entry.entryId,
          label: base.name,
          body: entry.content,
          at: entry.createdAt,
          tokens: recallTerms(`${entry.title} ${entry.content}`).join(' '),
        })
      }
    }
  }
  return rows
}

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS recall_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)',
  `CREATE VIRTUAL TABLE IF NOT EXISTS recall USING fts5(
    tokens,
    kind UNINDEXED,
    ref UNINDEXED,
    label UNINDEXED,
    body UNINDEXED,
    at UNINDEXED
  )`,
]

const runSql = (db: DatabaseSync, sql: string): void => { db.prepare(sql).run() }

function openIndex(file: string): DatabaseSync | null {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let db: DatabaseSync | null = null
    try {
      // A permissions problem here must not break the send: recall is enrichment.
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
      db = new DatabaseSync(file)
      for (const sql of SCHEMA) runSql(db, sql)
      chmodSync(file, 0o600) // node:sqlite creates 0644; the data root contract is 0600
      return db
    } catch {
      try { db?.close() } catch { /* already unusable */ }
      try { rmSync(file, { force: true }) } catch { /* rebuild below */ }
    }
  }
  return null
}

function rebuild(db: DatabaseSync, rows: readonly RecallRow[], digest: string): void {
  runSql(db, 'BEGIN IMMEDIATE')
  try {
    runSql(db, 'DELETE FROM recall')
    const insert = db.prepare('INSERT INTO recall (tokens, kind, ref, label, body, at) VALUES (?, ?, ?, ?, ?, ?)')
    for (const row of rows) insert.run(row.tokens, row.kind, row.ref, row.label, row.body, row.at)
    db.prepare('INSERT OR REPLACE INTO recall_meta (k, v) VALUES (?, ?)').run('digest', digest)
    runSql(db, 'COMMIT')
  } catch (error) {
    try { runSql(db, 'ROLLBACK') } catch { /* transaction already gone */ }
    throw error
  }
}

export function recallMemory(root: string, query: string, limit = RECALL_TOP_K): MemoryRecallRead {
  const terms = recallTerms(query)
  if (terms.length === 0) return { state: 'ok', hits: [] }
  // shortcut: every send re-reads and hashes the whole corpus; move to a write-time incremental
  // index once the knowledge store nears ~5k entries.
  const rows = collectRows(root)
  if (rows.length === 0) {
    forgetRecallIndex(root)
    return { state: 'ok', hits: [] }
  }
  const digest = createHash('sha256').update(JSON.stringify(rows)).digest('hex')
  const db = openIndex(recallIndexPath(root))
  if (db === null) return { state: 'unavailable' }
  try {
    const stored = db.prepare('SELECT v FROM recall_meta WHERE k = ?').get('digest')
    if (stored?.v !== digest) rebuild(db, rows, digest)
    // A long Chinese prefix would otherwise push a distinctive ASCII term past the cap.
    const ascii = terms.filter((term) => /^[a-z0-9]/u.test(term))
    const cjk = terms.filter((term) => !/^[a-z0-9]/u.test(term))
    const match = [...ascii.slice(0, 4), ...cjk].slice(0, RECALL_TERM_LIMIT)
      .map((term) => `"${term.replaceAll('"', '""')}"`).join(' OR ')
    const hits = db
      .prepare('SELECT kind, ref, label, body, at FROM recall WHERE tokens MATCH ? ORDER BY rank LIMIT ?')
      .all(match, limit)
      .map((row) => ({
        kind: row.kind === 'knowledge' ? 'knowledge' as const : 'memory' as const,
        ref: String(row.ref),
        label: String(row.label),
        body: String(row.body),
        at: String(row.at),
      }))
    return { state: 'ok', hits }
  } catch {
    return { state: 'unavailable' }
  } finally {
    try { db.close() } catch { /* nothing left to release */ }
  }
}

// One hit must stay one bracketed line: a stored 】 would otherwise close the block early and
// leave the rest of the text standing as if the user had written it.
const flatten = (text: string): string =>
  text.replace(/\s+/gu, ' ').replaceAll('【', '[').replaceAll('】', ']').trim()

export function recallPromptLines(hits: readonly MemoryRecallHit[]): string[] {
  if (hits.length === 0) return []
  const items = hits.map((hit) => {
    const body = flatten(hit.body)
    const clipped = body.length > RECALL_BODY_LIMIT ? `${body.slice(0, RECALL_BODY_LIMIT)}…` : body
    return `${flatten(hit.label)}：${clipped}`
  })
  return [`【记忆召回 ${String(hits.length)} 条（本机索引 · 可在 设置 › 记忆 关闭）：${items.join('；')}】`]
}
