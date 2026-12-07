/**
 * A05 + A20: Permission-filtered local recall index over memory items, knowledge entries
 * (both user-scoped and caller-workspace-authorized bases), and current knowledge-graph facts.
 *
 * Security & performance invariants:
 * - Caller-scoped filtering (any2skill Ch3 R2): workspace-scoped knowledge bases are indexed under
 *   `ws:<workspaceId>` scope keys and ONLY queried when the caller supplies a main-verified
 *   `activeWorkspaceRef`; when `activeWorkspaceRef` is null/absent, only `'global'` rows match.
 * - Citation switch (Figma 帧 39–42): bases or entries with `citationEnabled === false` are never
 *   indexed or recalled.
 * - Persistent WAL handle + pure-stat fast path + SQLite citation sidecar: hot queries skip
 *   reopening SQLite, skip DDL/chmod, skip JSON parsing of unchanged bases, and record citation
 *   deltas in WAL SQLite instead of rewriting notebook.json on every recall.
 */
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync, type StatementSync } from 'node:sqlite'

import { MEMORY_CATEGORY_LABELS } from '../../appservice/contracts.js'
import {
  cosineSimilarity,
  packFloat32,
  reciprocalRankFusion,
  resolveRuntimeEmbeddingClient,
  unpackFloat32,
  type EmbeddingClient,
} from '../knowledge/embedding-client.js'
import { readGraphEntitiesOnly } from '../knowledge/graph-store.js'
import {
  knowledgeBasesIndexPath,
  knowledgeNotebookPath,
  readKnowledgeBases,
  readKnowledgeEntries,
  registerKnowledgeCitationDeltaPort,
} from '../knowledge/knowledge-store.js'
import { createRepoWikiStore, repoWikiIndexPath } from '../knowledge/repo-wiki-store.js'
import { memoryItemsPath, readMemoryStore } from './memory-store.js'
import { DATA_FILES } from '../../persistence/data-files.js'

export const RECALL_TOP_K = 5
export const RECALL_BODY_LIMIT = 160
const RECALL_TERM_LIMIT = 12
export const RECALL_INDEX_SCHEMA_VERSION = '4'
const INDEX_SCHEMA_VERSION = RECALL_INDEX_SCHEMA_VERSION
const MAX_CACHED_HANDLES = 16

export interface MemoryRecallHit {
  readonly kind: 'memory' | 'knowledge' | 'wiki'
  readonly ref: string
  readonly label: string
  readonly body: string
  readonly at: string
}

export interface UnifiedRecallSearchHit {
  readonly id: string
  readonly kind: 'knowledge' | 'wiki'
  readonly title: string
  readonly snippet: string
  readonly baseId: string
}

export type MemoryRecallRead =
  | { readonly state: 'ok'; readonly hits: readonly MemoryRecallHit[] }
  | { readonly state: 'unavailable' }

export interface RecallOptions {
  /** A20: verified active workspace id; null/undefined fails closed for workspace-scoped bases. */
  readonly activeWorkspaceRef?: string | null
  /** A20: when true, do not increment entry citationCount (used for dry-run previews). */
  readonly skipCitationIncrement?: boolean
  /** BC-04: decouple personal memory recall from local knowledge-base RAG when recallEnabled=false. */
  readonly includeMemory?: boolean
  readonly includeKnowledge?: boolean
  /** BC-17: override current epoch ms for deterministic time/citation decay ranking. */
  readonly nowMs?: number
}

export function computeRecallDecayMultiplier(input: {
  readonly kind: 'memory' | 'knowledge' | 'wiki'
  readonly updatedAt: string
  readonly citations?: number
  readonly nowMs?: number
}): number {
  const ts = Date.parse(input.updatedAt)
  const ageDays = Number.isNaN(ts) ? 0 : Math.max(0, ((input.nowMs ?? Date.now()) - ts) / 86_400_000)
  const timeDecay = input.kind === 'memory'
    ? 0.35 + 0.65 * Math.pow(0.5, ageDays / 30)
    : 0.60 + 0.40 * Math.pow(0.5, ageDays / 90)
  const citationBoost = Math.min(1.6, 1 + 0.15 * Math.log1p(Math.max(0, input.citations ?? 0)))
  return timeDecay * citationBoost
}

export interface RecallHybridOptions extends RecallOptions {
  readonly embedQuery?: (query: string) => Promise<readonly number[] | null>
  readonly embedModel?: string
}

export function recallIndexPath(root: string): string {
  return join(root, 'memory', 'recall.sqlite')
}

interface CachedRecallQueryResult {
  readonly hits: readonly MemoryRecallHit[]
  readonly citedEntries: readonly { readonly baseId: string; readonly entryId: string }[]
}

interface CachedRecallHandle {
  readonly file: string
  readonly db: DatabaseSync
  readonly ino: number
  lastVerifiedStatSig: string | null
  readonly queryCache: Map<string, CachedRecallQueryResult>
  readonly stmtGetMeta: StatementSync
  readonly stmtSetMeta: StatementSync
  readonly stmtQueryGlobal: StatementSync
  readonly stmtQueryScoped: StatementSync
  readonly stmtQueryUnified: StatementSync
  readonly stmtIncCite: StatementSync
  readonly stmtReadCiteByEntry: StatementSync
  readonly stmtReadCitesByBase: StatementSync
  readonly stmtClearCitesByBase: StatementSync
  readonly stmtListSources: StatementSync
  readonly stmtUpsertSource: StatementSync
  readonly stmtDeleteSource: StatementSync
  readonly stmtDocsBySource: StatementSync
  readonly stmtInsertFts: StatementSync
  readonly stmtDeleteFts: StatementSync
  readonly stmtUpsertDoc: StatementSync
  readonly stmtDeleteDoc: StatementSync
  readonly stmtCountDocs: StatementSync
  readonly stmtUpsertVector: StatementSync
  readonly stmtDeleteVector: StatementSync
  readonly stmtReadVectors: StatementSync
}

const handleCache = new Map<string, CachedRecallHandle>()
const basesStatCache = new Map<string, {
  readonly indexStat: string
  readonly bases: readonly {
    readonly baseId: string
    readonly name: string
    readonly scope: 'user' | 'workspace'
    readonly workspaceRefs: readonly string[]
    readonly citationEnabled: boolean
    readonly notebookPath: string
    readonly metaSig: string
  }[]
}>()

function closeCachedHandle(root: string): void {
  const existing = handleCache.get(root)
  if (existing === undefined) return
  handleCache.delete(root)
  try { existing.db.close() } catch { /* already closed */ }
}

function evictOldestHandleIfNeeded(): void {
  while (handleCache.size >= MAX_CACHED_HANDLES) {
    const oldestKey = handleCache.keys().next().value
    if (oldestKey === undefined) break
    closeCachedHandle(oldestKey)
  }
}

export function forgetRecallIndex(root: string): void {
  closeCachedHandle(root)
  basesStatCache.delete(root)
  const file = recallIndexPath(root)
  for (const suffix of ['', '-wal', '-shm']) {
    try { rmSync(`${file}${suffix}`, { force: true }) } catch { /* nothing to forget */ }
  }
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

export function tokenizeRecallQuery(text: string): string[] {
  return recallTerms(text)
}

interface RecallRow extends MemoryRecallHit {
  readonly tokens: string
  readonly scopeKey: string
  readonly baseId: string
}

function statPart(filePath: string): string {
  try {
    const st = statSync(filePath)
    return `${String(st.ino)}:${String(st.size)}:${String(Math.trunc(st.mtimeMs))}`
  } catch {
    return 'absent'
  }
}

interface CorpusSourceDescriptor {
  readonly sourceKey: string
  readonly statSig: string
  readonly kind: 'memory' | 'graph' | 'kb' | 'wiki'
  readonly base?: {
    readonly baseId: string
    readonly name: string
    readonly scope: 'user' | 'workspace'
    readonly workspaceRefs: readonly string[]
    readonly citationEnabled: boolean
    readonly notebookPath: string
  }
}

interface CorpusSnapshot {
  readonly statSig: string
  readonly sources: readonly CorpusSourceDescriptor[]
}

/** Pure-stat corpus snapshot: tracks per-source signatures so incremental FTS5 only reads changed sources. */
function computeCorpusSnapshot(root: string, options?: { readonly includeMemory?: boolean; readonly includeKnowledge?: boolean }): CorpusSnapshot {
  const includeMemory = options?.includeMemory !== false
  const includeKnowledge = options?.includeKnowledge !== false
  const memPart = includeMemory ? statPart(memoryItemsPath(root)) : 'disabled'
  const idxPath = knowledgeBasesIndexPath(root)
  const idxPart = includeKnowledge ? statPart(idxPath) : 'disabled'
  const graphPart = includeKnowledge ? statPart(join(root, DATA_FILES.knowledgeGraphEntities)) : 'disabled'
  const wikiPart = includeKnowledge ? statPart(repoWikiIndexPath(root)) : 'disabled'

  let cached = basesStatCache.get(root)
  if (includeKnowledge && (cached === undefined || cached.indexStat !== idxPart)) {
    const parsedBases: Array<{
      readonly baseId: string
      readonly name: string
      readonly scope: 'user' | 'workspace'
      readonly workspaceRefs: readonly string[]
      readonly citationEnabled: boolean
      readonly notebookPath: string
      readonly metaSig: string
    }> = []
    if (idxPart !== 'absent') {
      const bases = readKnowledgeBases(root)
      if (bases.state === 'read') {
        for (const base of bases.bases) {
          const citationEnabled = base.citationEnabled !== false
          const workspaceRefs = base.workspaceRefs.filter((ws) => ws.trim() !== '')
          parsedBases.push({
            baseId: base.baseId,
            name: base.name,
            scope: base.scope,
            workspaceRefs,
            citationEnabled,
            notebookPath: knowledgeNotebookPath(root, base.baseId),
            metaSig: `${base.name}\u001f${base.scope}\u001f${workspaceRefs.join(',')}\u001f${citationEnabled ? '1' : '0'}`,
          })
        }
      }
    }
    if (basesStatCache.size >= 64) {
      const oldest = basesStatCache.keys().next().value
      if (oldest !== undefined) basesStatCache.delete(oldest)
    }
    cached = { indexStat: idxPart, bases: parsedBases }
    basesStatCache.set(root, cached)
  }

  const sources: CorpusSourceDescriptor[] = []
  if (includeMemory) sources.push({ sourceKey: 'memory', statSig: memPart, kind: 'memory' })
  if (includeKnowledge) {
    sources.push({ sourceKey: 'graph', statSig: graphPart, kind: 'graph' })
    sources.push({ sourceKey: 'wiki', statSig: wikiPart, kind: 'wiki' })
  }
  let sig = `${includeMemory ? 'm1' : 'm0'}:${includeKnowledge ? 'k1' : 'k0'}|${memPart}|${idxPart}|${graphPart}|${wikiPart}`
  if (includeKnowledge && cached !== undefined) {
    for (const base of cached.bases) {
      const nbPart = statPart(base.notebookPath)
      const baseSig = `${base.metaSig}\u001f${nbPart}`
      sig += `|${base.baseId}:${base.citationEnabled ? '1' : '0'}:${nbPart}`
      sources.push({ sourceKey: `kb:${base.baseId}`, statSig: baseSig, kind: 'kb', base })
    }
  }
  return { statSig: sig, sources }
}

function collectSourceRows(root: string, source: CorpusSourceDescriptor): RecallRow[] {
  const rows: RecallRow[] = []
  if (source.kind === 'memory') {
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
          scopeKey: 'global',
          baseId: '',
        })
      }
    }
    return rows
  }
  if (source.kind === 'graph') {
    const entities = readGraphEntitiesOnly(root)
    if (entities !== null) {
      for (const entity of entities) {
        if (entity.status !== 'current') continue
        const activeFacts = entity.facts.filter((f) => f.status === 'current').map((f) => f.text).join('；')
        const body = [entity.summary, activeFacts].filter((p): p is string => Boolean(p && p.trim() !== '')).join(' · ')
        if (body === '') continue
        rows.push({
          kind: 'knowledge',
          ref: entity.entityId,
          label: `图谱·${entity.title}`,
          body,
          at: entity.updatedAt,
          tokens: recallTerms(`${entity.title} ${body}`).join(' '),
          scopeKey: 'global',
          baseId: '',
        })
      }
    }
    return rows
  }
  if (source.kind === 'wiki') {
    const wikiRead = createRepoWikiStore(root).read()
    if (wikiRead.state === 'read') {
      for (const project of wikiRead.projects) {
        if (project.status !== 'generated' || project.workspaceId.trim() === '') continue
        const scopeKey = `ws:${project.workspaceId}`
        for (const page of project.pages) {
          const body = (page.summary.trim() !== '' ? page.summary : page.body.slice(0, 400)).trim()
          if (body === '') continue
          rows.push({
            kind: 'wiki',
            ref: `wiki:${project.workspaceId}:page:${page.id}`,
            label: `Wiki·${project.title}·${page.title}`,
            body,
            at: project.updatedAt,
            tokens: recallTerms(`${project.title} ${page.title} ${page.summary} ${page.body}`).join(' '),
            scopeKey,
            baseId: project.workspaceId,
          })
        }
        for (const card of project.cards) {
          const files = card.sampleFiles.slice(0, 5).join(', ')
          const body = files === '' ? card.summary : `${card.summary} (${files})`
          if (body.trim() === '') continue
          rows.push({
            kind: 'wiki',
            ref: `wiki:${project.workspaceId}:card:${card.modulePath}`,
            label: `Wiki·${project.title}·${card.modulePath}`,
            body,
            at: project.updatedAt,
            tokens: recallTerms(`${project.title} ${card.modulePath} ${card.summary} ${card.sampleFiles.join(' ')}`).join(' '),
            scopeKey,
            baseId: project.workspaceId,
          })
        }
      }
    }
    return rows
  }
  const base = source.base
  if (base === undefined || !base.citationEnabled) return rows
  const entries = readKnowledgeEntries(root, base.baseId)
  if (entries === null) return rows
  const scopeKeys = base.scope === 'user'
    ? ['global']
    : base.workspaceRefs.map((ws) => `ws:${ws}`)
  if (scopeKeys.length === 0) return rows
  for (const entry of entries) {
    if (entry.citationEnabled === false) continue
    const tokens = recallTerms(`${base.name} ${entry.title} ${entry.content}`).join(' ')
    for (const scopeKey of scopeKeys) {
      rows.push({
        kind: 'knowledge',
        ref: entry.entryId,
        label: base.name,
        body: entry.content,
        at: entry.createdAt,
        tokens,
        scopeKey,
        baseId: base.baseId,
      })
    }
  }
  return rows
}

function rowDocKey(row: RecallRow): string {
  return `${row.scopeKey}\u001f${row.kind}\u001f${row.ref}`
}

function rowContentHash(row: RecallRow): string {
  return createHash('sha256')
    .update(`${row.tokens}\u001f${row.label}\u001f${row.body}\u001f${row.at}\u001f${row.baseId}`)
    .digest('hex')
}

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS recall_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)',
  `CREATE VIRTUAL TABLE IF NOT EXISTS recall USING fts5(
    tokens,
    kind UNINDEXED,
    ref UNINDEXED,
    label UNINDEXED,
    body UNINDEXED,
    at UNINDEXED,
    scope_key UNINDEXED,
    base_id UNINDEXED
  )`,
  `CREATE TABLE IF NOT EXISTS recall_sources (
    source_key TEXT PRIMARY KEY,
    stat_sig TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS recall_docs (
    doc_key TEXT PRIMARY KEY,
    source_key TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    fts_rowid INTEGER NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS idx_recall_docs_source ON recall_docs(source_key)',
  `CREATE TABLE IF NOT EXISTS recall_citations (
    base_id TEXT NOT NULL,
    entry_id TEXT NOT NULL,
    delta INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (base_id, entry_id)
  )`,
  `CREATE TABLE IF NOT EXISTS recall_vectors (
    doc_key TEXT PRIMARY KEY,
    model TEXT NOT NULL,
    dims INTEGER NOT NULL,
    vec BLOB NOT NULL,
    content_hash TEXT NOT NULL
  )`,
]

const runSql = (db: DatabaseSync, sql: string): void => { db.exec(sql) }

function openAndCacheHandle(root: string, file: string): CachedRecallHandle | null {
  closeCachedHandle(root)
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let db: DatabaseSync | null = null
    try {
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
      db = new DatabaseSync(file)
      db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA temp_store = MEMORY;')
      for (const sql of SCHEMA) runSql(db, sql)
      const stmtGetMeta = db.prepare('SELECT v FROM recall_meta WHERE k = ?')
      const schemaVer = stmtGetMeta.get('schema_version') as { v?: string } | undefined
      if (schemaVer?.v !== undefined && schemaVer.v !== INDEX_SCHEMA_VERSION) {
        db.close()
        db = null
        for (const suffix of ['', '-wal', '-shm']) {
          try { rmSync(`${file}${suffix}`, { force: true }) } catch { /* ignore */ }
        }
        continue
      }
      chmodSync(file, 0o600)
      const ino = statSync(file).ino
      evictOldestHandleIfNeeded()
      const handle: CachedRecallHandle = {
        file,
        db,
        ino,
        lastVerifiedStatSig: null,
        queryCache: new Map(),
        stmtGetMeta,
        stmtSetMeta: db.prepare('INSERT OR REPLACE INTO recall_meta (k, v) VALUES (?, ?)'),
        stmtQueryGlobal: db.prepare('SELECT kind, ref, label, body, at, base_id, scope_key FROM recall WHERE tokens MATCH ? AND scope_key = ? ORDER BY rank LIMIT ?'),
        stmtQueryScoped: db.prepare('SELECT kind, ref, label, body, at, base_id, scope_key FROM recall WHERE tokens MATCH ? AND (scope_key = ? OR scope_key = ?) ORDER BY rank LIMIT ?'),
        stmtQueryUnified: db.prepare("SELECT kind, ref, label, body, at, base_id, scope_key FROM recall WHERE tokens MATCH ? AND kind IN ('knowledge', 'wiki') ORDER BY rank LIMIT ?"),
        stmtIncCite: db.prepare('INSERT INTO recall_citations (base_id, entry_id, delta) VALUES (?, ?, 1) ON CONFLICT(base_id, entry_id) DO UPDATE SET delta = delta + 1'),
        stmtReadCiteByEntry: db.prepare('SELECT delta FROM recall_citations WHERE base_id = ? AND entry_id = ?'),
        stmtReadCitesByBase: db.prepare('SELECT entry_id, delta FROM recall_citations WHERE base_id = ?'),
        stmtClearCitesByBase: db.prepare('DELETE FROM recall_citations WHERE base_id = ?'),
        stmtListSources: db.prepare('SELECT source_key, stat_sig FROM recall_sources'),
        stmtUpsertSource: db.prepare('INSERT OR REPLACE INTO recall_sources (source_key, stat_sig) VALUES (?, ?)'),
        stmtDeleteSource: db.prepare('DELETE FROM recall_sources WHERE source_key = ?'),
        stmtDocsBySource: db.prepare('SELECT doc_key, content_hash, fts_rowid FROM recall_docs WHERE source_key = ?'),
        stmtInsertFts: db.prepare('INSERT INTO recall (tokens, kind, ref, label, body, at, scope_key, base_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
        stmtDeleteFts: db.prepare('DELETE FROM recall WHERE rowid = ?'),
        stmtUpsertDoc: db.prepare('INSERT OR REPLACE INTO recall_docs (doc_key, source_key, content_hash, fts_rowid) VALUES (?, ?, ?, ?)'),
        stmtDeleteDoc: db.prepare('DELETE FROM recall_docs WHERE doc_key = ?'),
        stmtCountDocs: db.prepare('SELECT COUNT(*) AS n FROM recall_docs'),
        stmtUpsertVector: db.prepare('INSERT OR REPLACE INTO recall_vectors (doc_key, model, dims, vec, content_hash) VALUES (?, ?, ?, ?, ?)'),
        stmtDeleteVector: db.prepare('DELETE FROM recall_vectors WHERE doc_key = ?'),
        stmtReadVectors: db.prepare('SELECT v.doc_key, v.model, v.dims, v.vec, v.content_hash, d.content_hash AS doc_hash, r.kind, r.ref, r.label, r.body, r.at, r.scope_key, r.base_id FROM recall_vectors v INNER JOIN recall_docs d ON d.doc_key = v.doc_key INNER JOIN recall r ON r.rowid = d.fts_rowid'),
      }
      handleCache.set(root, handle)
      return handle
    } catch {
      try { db?.close() } catch { /* already unusable */ }
      for (const suffix of ['', '-wal', '-shm']) {
        try { rmSync(`${file}${suffix}`, { force: true }) } catch { /* rebuild below */ }
      }
    }
  }
  return null
}

function getCachedHandleIfLive(root: string, file: string): CachedRecallHandle | null {
  const existing = handleCache.get(root)
  if (existing === undefined) return null
  try {
    const st = statSync(file)
    if (st.ino === existing.ino && existing.db.isOpen) {
      // Refresh LRU position.
      handleCache.delete(root)
      handleCache.set(root, existing)
      return existing
    }
  } catch {
    // Index file externally deleted.
  }
  closeCachedHandle(root)
  return null
}

// Register fast citation delta port with knowledge-store so recall never rewrites notebook.json.
registerKnowledgeCitationDeltaPort({
  read(root: string, baseId: string): ReadonlyMap<string, number> {
    const out = new Map<string, number>()
    const file = recallIndexPath(root)
    let handle = getCachedHandleIfLive(root, file)
    if (handle === null) {
      if (!existsSync(file)) return out
      handle = openAndCacheHandle(root, file)
      if (handle === null) return out
    }
    try {
      const rows = handle.stmtReadCitesByBase.all(baseId) as Array<{ entry_id?: string; delta?: number }>
      for (const row of rows) {
        if (typeof row.entry_id === 'string' && typeof row.delta === 'number' && row.delta > 0) {
          out.set(row.entry_id, row.delta)
        }
      }
    } catch {
      // Fall back cleanly if the sidecar index is corrupt or being rebuilt.
    }
    return out
  },
  clear(root: string, baseId: string): void {
    const file = recallIndexPath(root)
    const handle = getCachedHandleIfLive(root, file)
    if (handle === null) return
    try {
      handle.stmtClearCitesByBase.run(baseId)
    } catch {
      // Ignore clear failure on disposable index.
    }
  },
})

/** Incremental O(Δ) FTS5 delta sync: reads only sources whose stat signature changed and updates only added/modified/removed docs. */
function syncIncremental(root: string, handle: CachedRecallHandle, snapshot: CorpusSnapshot): number {
  const storedSources = new Map<string, string>()
  for (const row of handle.stmtListSources.all() as Array<{ source_key?: string; stat_sig?: string }>) {
    if (typeof row.source_key === 'string' && typeof row.stat_sig === 'string') {
      storedSources.set(row.source_key, row.stat_sig)
    }
  }
  const activeKeys = new Set(snapshot.sources.map((s) => s.sourceKey))
  const removedSources: string[] = []
  for (const key of storedSources.keys()) {
    if (!activeKeys.has(key)) removedSources.push(key)
  }
  const changedSources = snapshot.sources.filter((s) => storedSources.get(s.sourceKey) !== s.statSig)

  if (removedSources.length === 0 && changedSources.length === 0) {
    handle.stmtSetMeta.run('schema_version', INDEX_SCHEMA_VERSION)
    handle.stmtSetMeta.run('stat_sig', snapshot.statSig)
    handle.lastVerifiedStatSig = snapshot.statSig
    const countRow = handle.stmtCountDocs.get() as { n?: number } | undefined
    return countRow?.n ?? 0
  }

  // Read changed sources outside the write transaction so SQLite write lock stays minimal.
  const collected = changedSources.map((source) => ({
    source,
    rows: collectSourceRows(root, source),
  }))

  let mutated = false
  runSql(handle.db, 'BEGIN IMMEDIATE')
  try {
    for (const sourceKey of removedSources) {
      const existingDocs = handle.stmtDocsBySource.all(sourceKey) as Array<{ doc_key: string; fts_rowid: number }>
      for (const doc of existingDocs) {
        handle.stmtDeleteFts.run(doc.fts_rowid)
        handle.stmtDeleteDoc.run(doc.doc_key)
        handle.stmtDeleteVector.run(doc.doc_key)
        mutated = true
      }
      handle.stmtDeleteSource.run(sourceKey)
    }

    for (const { source, rows } of collected) {
      const existingMap = new Map<string, { contentHash: string; ftsRowid: number }>()
      for (const doc of handle.stmtDocsBySource.all(source.sourceKey) as Array<{ doc_key: string; content_hash: string; fts_rowid: number }>) {
        existingMap.set(doc.doc_key, { contentHash: doc.content_hash, ftsRowid: doc.fts_rowid })
      }
      const seenKeys = new Set<string>()
      for (const row of rows) {
        const docKey = rowDocKey(row)
        if (seenKeys.has(docKey)) continue
        seenKeys.add(docKey)
        const contentHash = rowContentHash(row)
        const prev = existingMap.get(docKey)
        if (prev !== undefined && prev.contentHash === contentHash) continue
        if (prev !== undefined) {
          handle.stmtDeleteFts.run(prev.ftsRowid)
          handle.stmtDeleteVector.run(docKey)
        }
        const inserted = handle.stmtInsertFts.run(
          row.tokens,
          row.kind,
          row.ref,
          row.label,
          row.body,
          row.at,
          row.scopeKey,
          row.baseId,
        )
        handle.stmtUpsertDoc.run(docKey, source.sourceKey, contentHash, Number(inserted.lastInsertRowid))
        mutated = true
      }
      for (const [docKey, prev] of existingMap) {
        if (!seenKeys.has(docKey)) {
          handle.stmtDeleteFts.run(prev.ftsRowid)
          handle.stmtDeleteDoc.run(docKey)
          handle.stmtDeleteVector.run(docKey)
          mutated = true
        }
      }
      handle.stmtUpsertSource.run(source.sourceKey, source.statSig)
    }

    handle.stmtSetMeta.run('schema_version', INDEX_SCHEMA_VERSION)
    handle.stmtSetMeta.run('stat_sig', snapshot.statSig)
    const countRow = handle.stmtCountDocs.get() as { n?: number } | undefined
    const totalDocs = countRow?.n ?? 0
    runSql(handle.db, 'COMMIT')
    handle.lastVerifiedStatSig = snapshot.statSig
    if (mutated) handle.queryCache.clear()
    return totalDocs
  } catch (error) {
    try { runSql(handle.db, 'ROLLBACK') } catch { /* transaction already gone */ }
    throw error
  }
}

function buildFtsMatch(terms: readonly string[]): string {
  const ascii = terms.filter((term) => /^[a-z0-9]/u.test(term))
  const cjk = terms.filter((term) => !/^[a-z0-9]/u.test(term))
  return [...ascii.slice(0, 4), ...cjk].slice(0, RECALL_TERM_LIMIT)
    .map((term) => `"${term.replaceAll('"', '""')}"`).join(' OR ')
}

function normalizeRecallKind(raw: unknown): MemoryRecallHit['kind'] {
  if (raw === 'knowledge') return 'knowledge'
  if (raw === 'wiki') return 'wiki'
  return 'memory'
}

function isKindAllowed(kind: MemoryRecallHit['kind'], includeMemory: boolean, includeKnowledge: boolean): boolean {
  if (kind === 'memory') return includeMemory
  return includeKnowledge
}

function ensureSyncedRecallHandle(
  root: string,
  includeMemory: boolean,
  includeKnowledge: boolean,
): { readonly state: 'ok'; readonly handle: CachedRecallHandle | null; readonly statSig: string } | { readonly state: 'unavailable' } {
  const indexFile = recallIndexPath(root)
  const snapshot = computeCorpusSnapshot(root, { includeMemory, includeKnowledge })
  const statSig = snapshot.statSig

  // Hot fast path: live cached WAL handle + unchanged stat signature = zero open/DDL/JSON/hash.
  let handle = getCachedHandleIfLive(root, indexFile)
  if (handle === null && existsSync(indexFile)) {
    handle = openAndCacheHandle(root, indexFile)
  }

  if (handle !== null) {
    if (handle.lastVerifiedStatSig !== statSig) {
      try {
        const storedStat = handle.stmtGetMeta.get('stat_sig') as { v?: string } | undefined
        if (storedStat?.v === statSig) {
          handle.lastVerifiedStatSig = statSig
        } else {
          const totalDocs = syncIncremental(root, handle, snapshot)
          if (totalDocs === 0) {
            forgetRecallIndex(root)
            return { state: 'ok', handle: null, statSig }
          }
        }
      } catch {
        closeCachedHandle(root)
        handle = null
      }
    }
  }

  if (handle === null) {
    const hasAnySourceData = snapshot.sources.some((s) => s.statSig !== 'absent' && !s.statSig.endsWith('\u001fabsent'))
    if (!hasAnySourceData) {
      forgetRecallIndex(root)
      return { state: 'ok', handle: null, statSig }
    }
    handle = openAndCacheHandle(root, indexFile)
    if (handle === null) return { state: 'unavailable' }
    try {
      const totalDocs = syncIncremental(root, handle, snapshot)
      if (totalDocs === 0) {
        forgetRecallIndex(root)
        return { state: 'ok', handle: null, statSig }
      }
    } catch {
      closeCachedHandle(root)
      return { state: 'unavailable' }
    }
  }
  return { state: 'ok', handle, statSig }
}

function incrementCitations(handle: CachedRecallHandle, citedEntries: readonly { readonly baseId: string; readonly entryId: string }[]): void {
  if (citedEntries.length === 0) return
  runSql(handle.db, 'BEGIN')
  try {
    for (const entry of citedEntries) {
      handle.stmtIncCite.run(entry.baseId, entry.entryId)
    }
    runSql(handle.db, 'COMMIT')
    handle.queryCache.clear()
  } catch {
    try { runSql(handle.db, 'ROLLBACK') } catch { /* ignore */ }
  }
}

function readEntryCitationDelta(handle: CachedRecallHandle, baseId: string, entryId: string): number {
  if (baseId === '') return 0
  try {
    const row = handle.stmtReadCiteByEntry.get(baseId, entryId) as { delta?: number } | undefined
    return typeof row?.delta === 'number' && row.delta > 0 ? row.delta : 0
  } catch {
    return 0
  }
}

export function recallMemory(root: string, query: string, limit = RECALL_TOP_K, options?: RecallOptions): MemoryRecallRead {
  const includeMemory = options?.includeMemory !== false
  const includeKnowledge = options?.includeKnowledge !== false
  if (!includeMemory && !includeKnowledge) return { state: 'ok', hits: [] }
  const terms = recallTerms(query)
  if (terms.length === 0) return { state: 'ok', hits: [] }

  const synced = ensureSyncedRecallHandle(root, includeMemory, includeKnowledge)
  if (synced.state === 'unavailable') return { state: 'unavailable' }
  if (synced.handle === null) return { state: 'ok', hits: [] }
  const handle = synced.handle

  try {
    const wsRef = typeof options?.activeWorkspaceRef === 'string' && options.activeWorkspaceRef.trim() !== ''
      ? `ws:${options.activeWorkspaceRef.trim()}`
      : null
    const nowTag = options?.nowMs === undefined ? '' : String(Math.floor(options.nowMs / 60_000))
    const cacheKey = `${synced.statSig}\0${wsRef ?? ''}\0${includeMemory ? '1' : '0'}${includeKnowledge ? '1' : '0'}\0${String(limit)}\0${nowTag}\0${query}`
    let cachedResult = handle.queryCache.get(cacheKey)

    if (cachedResult === undefined) {
      const match = buildFtsMatch(terms)
      const candidateLimit = Math.max(limit * 3, limit + 4)
      const rawRows = (wsRef === null
        ? handle.stmtQueryGlobal.all(match, 'global', candidateLimit)
        : handle.stmtQueryScoped.all(match, 'global', wsRef, candidateLimit)) as Array<Record<string, unknown>>

      const seenRefs = new Set<string>()
      const scored: Array<{
        readonly hit: MemoryRecallHit
        readonly baseId: string
        readonly score: number
        readonly idx: number
      }> = []
      for (const row of rawRows) {
        const ref = String(row.ref)
        if (seenRefs.has(ref)) continue
        const kind = normalizeRecallKind(row.kind)
        if (!isKindAllowed(kind, includeMemory, includeKnowledge)) continue
        seenRefs.add(ref)
        const baseId = typeof row.base_id === 'string' ? row.base_id : ''
        const at = String(row.at)
        const citations = kind === 'knowledge' ? readEntryCitationDelta(handle, baseId, ref) : 0
        const idx = scored.length
        const baseScore = 1 / (60 + idx + 1)
        const multiplier = computeRecallDecayMultiplier({
          kind,
          updatedAt: at,
          citations,
          ...(options?.nowMs === undefined ? {} : { nowMs: options.nowMs }),
        })
        scored.push({
          hit: {
            kind,
            ref,
            label: String(row.label),
            body: String(row.body),
            at,
          },
          baseId,
          score: baseScore * multiplier,
          idx,
        })
      }
      scored.sort((a, b) => (b.score - a.score) || (a.idx - b.idx))
      const top = scored.slice(0, limit)
      const hits = top.map((entry) => entry.hit)
      const citedEntries = top
        .filter((entry) => entry.hit.kind === 'knowledge' && entry.baseId !== '')
        .map((entry) => ({ baseId: entry.baseId, entryId: entry.hit.ref }))
      cachedResult = { hits, citedEntries }
      if (handle.queryCache.size >= 64) {
        const oldest = handle.queryCache.keys().next().value
        if (oldest !== undefined) handle.queryCache.delete(oldest)
      }
      handle.queryCache.set(cacheKey, cachedResult)
    }

    if (options?.skipCitationIncrement !== true) {
      incrementCitations(handle, cachedResult.citedEntries)
    }

    return { state: 'ok', hits: cachedResult.hits }
  } catch {
    closeCachedHandle(root)
    return { state: 'unavailable' }
  }
}

export function upsertRecallVectors(
  root: string,
  entries: readonly { readonly docKey: string; readonly model: string; readonly vec: readonly number[]; readonly contentHash: string }[],
): boolean {
  if (entries.length === 0) return true
  const synced = ensureSyncedRecallHandle(root, true, true)
  if (synced.state === 'unavailable' || synced.handle === null) return false
  const handle = synced.handle
  try {
    runSql(handle.db, 'BEGIN IMMEDIATE')
    for (const entry of entries) {
      if (entry.vec.length === 0) continue
      const packed = packFloat32(entry.vec)
      handle.stmtUpsertVector.run(entry.docKey, entry.model, entry.vec.length, packed, entry.contentHash)
    }
    runSql(handle.db, 'COMMIT')
    return true
  } catch {
    try { runSql(handle.db, 'ROLLBACK') } catch { /* ignore */ }
    return false
  }
}

export async function syncMissingRecallVectorsAsync(
  root: string,
  client: EmbeddingClient | null = resolveRuntimeEmbeddingClient(),
  maxBatch = 32,
): Promise<number> {
  if (client === null || client.isCircuitOpen() || maxBatch <= 0) return 0
  const synced = ensureSyncedRecallHandle(root, true, true)
  if (synced.state === 'unavailable' || synced.handle === null) return 0
  let missing: Array<{ doc_key: string; content_hash: string; label: string; body: string }> = []
  try {
    missing = synced.handle.db.prepare(
      `SELECT d.doc_key, d.content_hash, r.label, r.body
         FROM recall_docs d
         INNER JOIN recall r ON r.rowid = d.fts_rowid
         LEFT JOIN recall_vectors v ON v.doc_key = d.doc_key AND v.model = ? AND v.content_hash = d.content_hash
        WHERE v.doc_key IS NULL
        LIMIT ?`,
    ).all(client.model, maxBatch) as Array<{ doc_key: string; content_hash: string; label: string; body: string }>
  } catch {
    return 0
  }
  if (missing.length === 0) return 0
  const computed: Array<{ readonly docKey: string; readonly model: string; readonly vec: readonly number[]; readonly contentHash: string }> = []
  for (const row of missing) {
    if (client.isCircuitOpen()) break
    const vec = await client.embed(`${row.label}\n${row.body}`).catch(() => null)
    if (vec === null || vec.length === 0) continue
    computed.push({ docKey: row.doc_key, model: client.model, vec, contentHash: row.content_hash })
  }
  if (computed.length === 0) return 0
  return upsertRecallVectors(root, computed) ? computed.length : 0
}

export interface RecallHybridVectorOptions extends RecallOptions {
  readonly queryVector?: readonly number[] | null
  readonly embedModel?: string
}

export function recallHybridWithQueryVector(
  root: string,
  query: string,
  limit = RECALL_TOP_K,
  options?: RecallHybridVectorOptions,
): MemoryRecallRead {
  const includeMemory = options?.includeMemory !== false
  const includeKnowledge = options?.includeKnowledge !== false
  if (!includeMemory && !includeKnowledge) return { state: 'ok', hits: [] }

  const synced = ensureSyncedRecallHandle(root, includeMemory, includeKnowledge)
  if (synced.state === 'unavailable') return { state: 'unavailable' }
  if (synced.handle === null) return { state: 'ok', hits: [] }
  const handle = synced.handle

  const wsRef = typeof options?.activeWorkspaceRef === 'string' && options.activeWorkspaceRef.trim() !== ''
    ? `ws:${options.activeWorkspaceRef.trim()}`
    : null

  const byDocKey = new Map<string, { readonly hit: MemoryRecallHit; readonly baseId: string }>()
  const bm25Keys: string[] = []
  const terms = recallTerms(query)
  if (terms.length > 0) {
    try {
      const match = buildFtsMatch(terms)
      const rawRows = (wsRef === null
        ? handle.stmtQueryGlobal.all(match, 'global', limit * 4)
        : handle.stmtQueryScoped.all(match, 'global', wsRef, limit * 4)) as Array<Record<string, unknown>>
      for (const row of rawRows) {
        const kind = normalizeRecallKind(row.kind)
        if (!isKindAllowed(kind, includeMemory, includeKnowledge)) continue
        const scopeKey = String(row.scope_key)
        const ref = String(row.ref)
        const docKey = `${scopeKey}\u001f${kind}\u001f${ref}`
        if (!byDocKey.has(docKey)) {
          byDocKey.set(docKey, {
            hit: { kind, ref, label: String(row.label), body: String(row.body), at: String(row.at) },
            baseId: typeof row.base_id === 'string' ? row.base_id : '',
          })
          bm25Keys.push(docKey)
        }
      }
    } catch {
      closeCachedHandle(root)
      return { state: 'unavailable' }
    }
  }

  let vectorKeys: string[] = []
  const rawVec = options?.queryVector
  if (Array.isArray(rawVec) && rawVec.length > 0) {
    const qVec = new Float32Array(rawVec)
    const scored: Array<{ readonly docKey: string; readonly score: number }> = []
    const rows = handle.stmtReadVectors.all() as Array<Record<string, unknown>>
    for (const row of rows) {
      if (options?.embedModel !== undefined && row.model !== options.embedModel) continue
      const scopeKey = String(row.scope_key)
      if (scopeKey !== 'global' && (wsRef === null || scopeKey !== wsRef)) continue
      const kind = normalizeRecallKind(row.kind)
      if (!isKindAllowed(kind, includeMemory, includeKnowledge)) continue
      const rawBlob = row.vec
      if (!(rawBlob instanceof Uint8Array)) continue
      const score = cosineSimilarity(qVec, unpackFloat32(rawBlob))
      if (score <= 0) continue
      const docKey = String(row.doc_key)
      if (!byDocKey.has(docKey)) {
        byDocKey.set(docKey, {
          hit: { kind, ref: String(row.ref), label: String(row.label), body: String(row.body), at: String(row.at) },
          baseId: typeof row.base_id === 'string' ? row.base_id : '',
        })
      }
      scored.push({ docKey, score })
    }
    scored.sort((a, b) => b.score - a.score)
    vectorKeys = scored.slice(0, limit * 4).map((item) => item.docKey)
  }

  const fusedPairs = vectorKeys.length > 0
    ? reciprocalRankFusion([bm25Keys, vectorKeys], 60)
    : bm25Keys.map((id, idx) => ({ id, score: 1 / (60 + idx + 1) }))

  const weighted = fusedPairs
    .map((entry, idx) => {
      const record = byDocKey.get(entry.id)
      if (record === undefined) return null
      const citations = record.hit.kind === 'knowledge'
        ? readEntryCitationDelta(handle, record.baseId, record.hit.ref)
        : 0
      const multiplier = computeRecallDecayMultiplier({
        kind: record.hit.kind,
        updatedAt: record.hit.at,
        citations,
        ...(options?.nowMs === undefined ? {} : { nowMs: options.nowMs }),
      })
      return { record, score: entry.score * multiplier, idx }
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => (b.score - a.score) || (a.idx - b.idx))

  const hits: MemoryRecallHit[] = []
  const cited: Array<{ readonly baseId: string; readonly entryId: string }> = []
  const seenRefs = new Set<string>()
  for (const { record } of weighted) {
    if (seenRefs.has(record.hit.ref)) continue
    seenRefs.add(record.hit.ref)
    hits.push(record.hit)
    if (record.hit.kind === 'knowledge' && record.baseId !== '') {
      cited.push({ baseId: record.baseId, entryId: record.hit.ref })
    }
    if (hits.length >= limit) break
  }

  if (options?.skipCitationIncrement !== true) {
    incrementCitations(handle, cited)
  }
  return { state: 'ok', hits }
}

export async function recallHybrid(
  root: string,
  query: string,
  limit = RECALL_TOP_K,
  options?: RecallHybridOptions,
): Promise<MemoryRecallRead> {
  const queryVector = typeof options?.embedQuery === 'function'
    ? await options.embedQuery(query).catch(() => null)
    : null
  return recallHybridWithQueryVector(root, query, limit, {
    ...options,
    queryVector,
  })
}

export function searchRecallUnified(root: string, query: string, limit: number = 15): readonly UnifiedRecallSearchHit[] {
  const terms = recallTerms(query)
  if (terms.length === 0) return []
  const synced = ensureSyncedRecallHandle(root, false, true)
  if (synced.state === 'unavailable' || synced.handle === null) return []
  try {
    const match = buildFtsMatch(terms)
    const rawRows = synced.handle.stmtQueryUnified.all(match, limit * 2) as Array<Record<string, unknown>>
    const hits: UnifiedRecallSearchHit[] = []
    const seen = new Set<string>()
    for (const row of rawRows) {
      const ref = String(row.ref)
      if (seen.has(ref)) continue
      seen.add(ref)
      const kind = row.kind === 'wiki' ? 'wiki' as const : 'knowledge' as const
      const body = String(row.body).replace(/\s+/gu, ' ').trim()
      hits.push({
        id: ref,
        kind,
        title: String(row.label),
        snippet: body.length <= 180 ? body : `${body.slice(0, 180)}…`,
        baseId: typeof row.base_id === 'string' ? row.base_id : '',
      })
      if (hits.length >= limit) break
    }
    return hits
  } catch {
    return []
  }
}

function flatLine(text: string): string {
  const flat = text.replaceAll('【', '[').replaceAll('】', ']').replace(/\s+/gu, ' ').trim()
  return flat.length <= RECALL_BODY_LIMIT ? flat : `${flat.slice(0, RECALL_BODY_LIMIT)}…`
}

export function recallPromptLines(hits: readonly MemoryRecallHit[]): string[] {
  if (hits.length === 0) return []
  const parts = hits.map((hit) => `${hit.label}：${flatLine(hit.body)}`)
  return [`【记忆召回 ${String(hits.length)} 条（可在 设置 › 记忆 关闭）：${parts.join('；')}】`]
}
