/**
 * Local knowledge-base index (T09 A-class).
 *
 * The index is a single Sage-owned JSON file:
 *
 *   $SAGE_ROOT/knowledge/bases/index.json   (0600)
 *
 * An absent index is an honest empty read: the store is available and holds no bases. A
 * malformed, unreadable, symlinked or non-file index is `unavailable` — never an empty list,
 * because "no provider" must not be worded as "no bases".
 *
 * Encryption at rest is a pending product decision. This store writes 0600 plaintext inside
 * the 0700 Sage root. Do not add encryption here without that decision.
 */
import { closeSync, constants, lstatSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { dirname, join } from 'node:path'

import type { KnowledgeBaseSummary } from '../appservice/contracts.js'
import { chunkCsvKnowledgeText, chunkKnowledgeText } from './knowledge-chunk.js'

const { O_WRONLY, O_CREAT, O_EXCL, O_NOFOLLOW, O_RDONLY } = constants

export const KNOWLEDGE_BASES_SCHEMA = 'sage.knowledge.bases.v1'

/** The index entry as stored; `path` is derived at read time from the Sage root. */
export interface KnowledgeBaseRecord {
  readonly baseId: string
  readonly name: string
  readonly scope: 'user' | 'workspace'
  readonly workspaceRefs: readonly string[]
  readonly documentCount: number
  readonly updatedAt: string
  readonly citationEnabled?: boolean
}

export type KnowledgeBasesRead =
  | { readonly state: 'read'; readonly bases: readonly KnowledgeBaseSummary[] }
  | { readonly state: 'unavailable'; readonly reason: 'knowledge-store-unavailable' }

export function knowledgeBasesIndexPath(root: string): string {
  return join(root, 'knowledge', 'bases', 'index.json')
}

const SAFE_BASE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function parseRecord(value: unknown): KnowledgeBaseRecord | null {
  if (!isRecord(value)) return null
  const { baseId, name, scope, workspaceRefs, documentCount, updatedAt } = value
  if (typeof baseId !== 'string' || !SAFE_BASE_ID.test(baseId)) return null
  if (typeof name !== 'string' || name === '') return null
  if (scope !== 'user' && scope !== 'workspace') return null
  if (!Array.isArray(workspaceRefs) || workspaceRefs.some((ref) => typeof ref !== 'string')) return null
  if (typeof documentCount !== 'number' || !Number.isSafeInteger(documentCount) || documentCount < 0) return null
  if (typeof updatedAt !== 'string' || Number.isNaN(Date.parse(updatedAt))) return null
  if (value.citationEnabled !== undefined && typeof value.citationEnabled !== 'boolean') return null
  return {
    baseId,
    name,
    scope,
    workspaceRefs: workspaceRefs as string[],
    documentCount,
    updatedAt,
    ...(typeof value.citationEnabled === 'boolean' ? { citationEnabled: value.citationEnabled } : {}),
  }
}

function parseRecords(value: unknown): readonly KnowledgeBaseRecord[] | null {
  if (!isRecord(value) || value.schemaVersion !== KNOWLEDGE_BASES_SCHEMA) return null
  if (!Array.isArray(value.entries)) return null
  const records: KnowledgeBaseRecord[] = []
  for (const entry of value.entries) {
    const record = parseRecord(entry)
    if (record === null) return null
    records.push(record)
  }
  return records
}

/**
 * Read the raw index records. Absent is an empty list; anything malformed is `null`.
 *
 * Separate from `readKnowledgeBases` because a write must re-read the exact records it is about to
 * replace. The read projection adds a derived `path`, and handing that back into a write would
 * persist a field the schema does not define — the next read would then reject the whole index.
 */
function readKnowledgeBaseRecords(root: string): readonly KnowledgeBaseRecord[] | null {
  const file = knowledgeBasesIndexPath(root)
  let entry
  try {
    entry = lstatSync(file)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    return null
  }
  if (entry.isSymbolicLink() || !entry.isFile()) return null
  let raw: string
  try {
    const handle = openSync(file, O_RDONLY | O_NOFOLLOW)
    try {
      const bytes = readFileSync(handle)
      const decoded = bytes.toString('utf8')
      if (!Buffer.from(decoded, 'utf8').equals(bytes)) return null
      raw = decoded
    } finally {
      closeSync(handle)
    }
  } catch {
    return null
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  return parseRecords(parsed)
}

/** Read the index. Absent is `read` with no bases; anything malformed is `unavailable`. */
export function readKnowledgeBases(root: string): KnowledgeBasesRead {
  const records = readKnowledgeBaseRecords(root)
  if (records === null) return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  return {
    state: 'read',
    bases: records.map((record) => ({
      ...record,
      path: join(root, 'knowledge', 'bases', record.baseId),
    })),
  }
}

/**
 * Atomically replace the index. Validation happens before any write, so a rejected write leaves
 * the previous index intact. The temp file is same-directory, 0600 and random-named; the final
 * rename is the only commit point.
 */
export function writeKnowledgeBases(root: string, bases: readonly KnowledgeBaseRecord[]): void {
  const validated: KnowledgeBaseRecord[] = []
  // The id is the identity here: `readKnowledgeBases` derives each base's `path` from it, so two
  // entries sharing an id would claim the same on-disk directory. Validating each record on its own
  // cannot see that — measured: writing [kb-1 "A", kb-1 "B"] succeeded and the index came back
  // holding both. Reject the set, not just the members.
  const seen = new Set<string>()
  for (const base of bases) {
    const parsed = parseRecord(base)
    if (parsed === null) throw new Error('sage shell: knowledge base entry is invalid')
    if (seen.has(parsed.baseId)) throw new Error('sage shell: duplicate knowledge base id')
    seen.add(parsed.baseId)
    validated.push(parsed)
  }
  const file = knowledgeBasesIndexPath(root)
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const body = `${JSON.stringify({
    schemaVersion: KNOWLEDGE_BASES_SCHEMA,
    updatedAt: new Date().toISOString(),
    entries: validated,
  }, null, 2)}\n`
  const temporary = `${file}.${randomUUID()}.tmp`
  const handle = openSync(temporary, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0o600)
  try {
    writeSync(handle, body)
  } finally {
    closeSync(handle)
  }
  try {
    renameSync(temporary, file)
  } catch (error) {
    try { rmSync(temporary, { force: true }) } catch { /* the temp is best-effort cleanup */ }
    throw error
  }
}

export type KnowledgeBaseCreate =
  | { readonly state: 'saved', readonly baseId: string, readonly savedAt: string }
  | {
    readonly state: 'unavailable'
    readonly reason: 'knowledge-store-unavailable'
      | 'skill-id-refused' | 'skill-path-refused' | 'skill-files-refused'
      // BR-65 source admission refusals (see main/source-admission.ts)
      | 'source-admission-required' | 'source-path-invalid' | 'source-protected-root'
      | 'source-unreadable' | 'source-not-file' | 'source-too-large' | 'catalog-ref-unknown'
      | 'source-token-unknown' | 'source-token-expired' | 'source-token-kind' | 'source-drifted'
  }

/**
 * Append one base to the index (T12 write half).
 *
 * Read-modify-write happens HERE rather than in the caller: a caller would read the projection
 * (which carries a derived `path`) and hand it back, and a caller that read the index a moment
 * earlier would silently drop anything written in between.
 *
 * The id is minted here, never accepted from the caller. The repo's local stores mint their own
 * ids (draft-store does the same); accepting one from the renderer would let two windows claim the
 * same on-disk directory, which `writeKnowledgeBases` can only catch inside a single batch.
 */
export function createKnowledgeBase(root: string, input: import('../appservice/contracts.js').KnowledgeBaseCreateRequest): KnowledgeBaseCreate {
  if (input.kind === 'install-extension' || input.kind === 'uninstall-extension' || input.kind === 'artifact-restore-version' || input.kind === 'runtime-capabilities-update') {
    return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  }
  if (input.kind === 'note-append') {
    const appended = appendKnowledgeEntry(root, {
      baseId: input.baseId,
      title: input.title,
      content: input.content,
      ...(input.sourceRef === undefined ? {} : { sourceRef: input.sourceRef }),
    })
    return appended.state === 'saved'
      ? { state: 'saved', baseId: appended.entry.baseId, savedAt: appended.entry.createdAt }
      : { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  }
  if (input.kind === 'document-import') return importKnowledgeDocument(root, input)
  if (input.kind === 'citation-toggle') return setKnowledgeCitationEnabled(root, input)
  const existing = readKnowledgeBaseRecords(root)
  // `null` means the index exists but cannot be read. Appending to it would replace every base the
  // user already has with just this one — a read failure turned into data loss.
  if (existing === null) return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  const savedAt = new Date().toISOString()
  const record: KnowledgeBaseRecord = {
    baseId: `kb-${randomUUID()}`,
    name: input.name,
    scope: input.scope,
    workspaceRefs: input.workspaceRefs,
    documentCount: 0,
    updatedAt: savedAt,
  }
  const baseDir = join(root, 'knowledge', 'bases', record.baseId)
  try {
    mkdirSync(baseDir, { recursive: true, mode: 0o700 })
    writeKnowledgeBases(root, [...existing, record])
  } catch {
    try { rmSync(baseDir, { recursive: true, force: true }) } catch {}
    // `writeKnowledgeBases` validates the whole batch before touching the disk, so a throw leaves
    // the previous index intact. The record built here is well-formed, so a throw means an existing
    // entry failed validation — either way this write did not happen.
    return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  }
  return { state: 'saved', baseId: record.baseId, savedAt }
}

export const KNOWLEDGE_NOTEBOOK_SCHEMA = 'sage.knowledge.notebook.v1'

export interface KnowledgeNotebookEntry {
  readonly entryId: string
  readonly baseId: string
  readonly title: string
  readonly content: string
  readonly createdAt: string
  readonly sourceRef?: string
  readonly citationEnabled?: boolean
  readonly citationCount?: number
}

export function knowledgeNotebookPath(root: string, baseId: string): string {
  return join(root, 'knowledge', 'bases', baseId, 'notebook.json')
}

export function readKnowledgeEntries(root: string, baseId: string): readonly KnowledgeNotebookEntry[] | null {
  if (!SAFE_BASE_ID.test(baseId)) return null
  const file = knowledgeNotebookPath(root, baseId)
  let entry
  try {
    entry = lstatSync(file)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    return null
  }
  if (entry.isSymbolicLink() || !entry.isFile()) return null
  try {
    const handle = openSync(file, O_RDONLY | O_NOFOLLOW)
    let raw = ''
    try {
      const bytes = readFileSync(handle)
      const decoded = bytes.toString('utf8')
      if (!Buffer.from(decoded, 'utf8').equals(bytes)) return null
      raw = decoded
    } finally {
      closeSync(handle)
    }
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || parsed.schemaVersion !== KNOWLEDGE_NOTEBOOK_SCHEMA || !Array.isArray(parsed.entries)) return null
    const out: KnowledgeNotebookEntry[] = []
    for (const item of parsed.entries) {
      if (!isRecord(item) || typeof item.entryId !== 'string' || typeof item.baseId !== 'string' || typeof item.title !== 'string' || typeof item.content !== 'string' || typeof item.createdAt !== 'string') return null
      const sourceRef = typeof item.sourceRef === 'string' && item.sourceRef.trim() !== '' ? item.sourceRef.trim() : undefined
      const citationEnabled = typeof item.citationEnabled === 'boolean' ? item.citationEnabled : undefined
      const citationCount = typeof item.citationCount === 'number' && Number.isSafeInteger(item.citationCount) && item.citationCount >= 0 ? item.citationCount : undefined
      out.push({
        entryId: item.entryId,
        baseId: item.baseId,
        title: item.title,
        content: item.content,
        createdAt: item.createdAt,
        ...(sourceRef === undefined ? {} : { sourceRef }),
        ...(citationEnabled === undefined ? {} : { citationEnabled }),
        ...(citationCount === undefined ? {} : { citationCount }),
      })
    }
    return out
  } catch {
    return null
  }
}

interface PendingKnowledgeEntry {
  readonly title: string
  readonly content: string
  readonly sourceRef?: string
}

type AppendEntriesResult =
  | { readonly state: 'saved'; readonly added: readonly KnowledgeNotebookEntry[]; readonly documentCount: number }
  | { readonly state: 'unavailable'; readonly reason: 'knowledge-store-unavailable' }

/**
 * One read-modify-write for a batch of entries. A06 imports a whole document as many chunks; going
 * through `appendKnowledgeEntry` per chunk would rewrite the notebook once per chunk.
 */
export function appendKnowledgeEntries(root: string, baseId: string, pending: readonly PendingKnowledgeEntry[]): AppendEntriesResult {
  if (!SAFE_BASE_ID.test(baseId) || pending.length === 0) {
    return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  }
  if (pending.some((entry) => entry.title.trim() === '' || entry.content.trim() === '')) {
    return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  }
  const bases = readKnowledgeBaseRecords(root)
  if (bases === null) return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  const targetBase = bases.find((b) => b.baseId === baseId)
  if (targetBase === undefined) return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  const existingEntries = readKnowledgeEntries(root, baseId)
  if (existingEntries === null) return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  const now = new Date().toISOString()
  const added: KnowledgeNotebookEntry[] = pending.map((input) => {
    const trimmedSourceRef = typeof input.sourceRef === 'string' && input.sourceRef.trim() !== '' ? input.sourceRef.trim() : undefined
    return {
      entryId: `ke-${randomUUID()}`,
      baseId,
      title: input.title.trim(),
      content: input.content.trim(),
      createdAt: now,
      ...(trimmedSourceRef === undefined ? {} : { sourceRef: trimmedSourceRef }),
    }
  })
  const nextEntries = [...existingEntries, ...added]
  const file = knowledgeNotebookPath(root, baseId)
  try {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    const body = `${JSON.stringify({ schemaVersion: KNOWLEDGE_NOTEBOOK_SCHEMA, updatedAt: now, entries: nextEntries }, null, 2)}\n`
    const temporary = `${file}.${randomUUID()}.tmp`
    const handle = openSync(temporary, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0o600)
    try {
      writeSync(handle, body)
    } finally {
      closeSync(handle)
    }
    renameSync(temporary, file)
    const updatedBases = bases.map((b) => b.baseId === baseId ? { ...b, documentCount: nextEntries.length, updatedAt: now } : b)
    writeKnowledgeBases(root, updatedBases)
    return { state: 'saved', added, documentCount: nextEntries.length }
  } catch {
    return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  }
}

export function appendKnowledgeEntry(root: string, input: {
  readonly baseId: string
  readonly title: string
  readonly content: string
  readonly sourceRef?: string
}): { readonly state: 'saved'; readonly entry: KnowledgeNotebookEntry; readonly documentCount: number } | { readonly state: 'unavailable'; readonly reason: 'knowledge-store-unavailable' } {
  const result = appendKnowledgeEntries(root, input.baseId, [{
    title: input.title,
    content: input.content,
    ...(input.sourceRef === undefined ? {} : { sourceRef: input.sourceRef }),
  }])
  const entry = result.state === 'saved' ? result.added[0] : undefined
  return result.state === 'saved' && entry !== undefined
    ? { state: 'saved', entry, documentCount: result.documentCount }
    : { state: 'unavailable', reason: 'knowledge-store-unavailable' }
}

/**
 * A06: one imported document becomes one knowledge entry per chunk. The source hash in `sourceRef`
 * is computed here from the bytes main received, never taken from the renderer.
 */
export function importKnowledgeDocument(root: string, input: {
  readonly baseId: string
  readonly fileName: string
  readonly text: string
}): { readonly state: 'saved'; readonly baseId: string; readonly savedAt: string } | { readonly state: 'unavailable'; readonly reason: 'knowledge-store-unavailable' } {
  const isCsv = input.fileName.toLowerCase().endsWith('.csv')
  const chunks = isCsv
    ? chunkCsvKnowledgeText(input.text, input.fileName)
    : chunkKnowledgeText(input.text, { contextHeader: `【文档：${input.fileName}】` })
  if (chunks.length === 0) return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  const digest = createHash('sha256').update(input.text).digest('hex').slice(0, 12)
  const result = appendKnowledgeEntries(root, input.baseId, chunks.map((content, index) => ({
    title: `${input.fileName} · ${String(index + 1)}`,
    content,
    sourceRef: `file:${digest}#${String(index + 1)}`,
  })))
  return result.state === 'saved'
    ? { state: 'saved', baseId: input.baseId, savedAt: new Date().toISOString() }
    : { state: 'unavailable', reason: 'knowledge-store-unavailable' }
}

/** A20 / F05 (Figma 帧 39–41 引用关闭态): toggle citation eligibility on a base or single entry. */
export function setKnowledgeCitationEnabled(root: string, input: {
  readonly baseId: string
  readonly entryId?: string
  readonly citationEnabled: boolean
}): KnowledgeBaseCreate {
  if (!SAFE_BASE_ID.test(input.baseId)) return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  const bases = readKnowledgeBaseRecords(root)
  if (bases === null) return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  const baseIdx = bases.findIndex((b) => b.baseId === input.baseId)
  if (baseIdx === -1) return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  const savedAt = new Date().toISOString()

  if (input.entryId === undefined) {
    try {
      const next = bases.map((b, i) => i === baseIdx ? { ...b, citationEnabled: input.citationEnabled, updatedAt: savedAt } : b)
      writeKnowledgeBases(root, next)
      return { state: 'saved', baseId: input.baseId, savedAt }
    } catch {
      return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
    }
  }

  const entries = readKnowledgeEntries(root, input.baseId)
  if (entries === null || !entries.some((e) => e.entryId === input.entryId)) {
    return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  }
  const nextEntries = entries.map((e) => e.entryId === input.entryId ? { ...e, citationEnabled: input.citationEnabled } : e)
  if (!writeNotebookEntriesAtomically(root, input.baseId, nextEntries, savedAt)) {
    return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  }
  return { state: 'saved', baseId: input.baseId, savedAt }
}

function writeNotebookEntriesAtomically(root: string, baseId: string, entries: readonly KnowledgeNotebookEntry[], updatedAt: string): boolean {
  const file = knowledgeNotebookPath(root, baseId)
  const temporary = `${file}.${randomUUID()}.tmp`
  try {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    const body = `${JSON.stringify({ schemaVersion: KNOWLEDGE_NOTEBOOK_SCHEMA, updatedAt, entries }, null, 2)}\n`
    const handle = openSync(temporary, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0o600)
    try {
      writeSync(handle, body)
    } finally {
      closeSync(handle)
    }
    renameSync(temporary, file)
    return true
  } catch {
    try { rmSync(temporary, { force: true }) } catch { /* best-effort */ }
    return false
  }
}

/** A20 / F05 (Figma 帧 41 被引用 N 次): increment citationCount for recalled knowledge entries. */
export function incrementKnowledgeCitationCounts(
  root: string,
  hits: readonly { readonly baseId: string; readonly entryId: string }[],
): void {
  if (hits.length === 0) return
  const byBase = new Map<string, Set<string>>()
  for (const hit of hits) {
    if (!SAFE_BASE_ID.test(hit.baseId)) continue
    let set = byBase.get(hit.baseId)
    if (set === undefined) {
      set = new Set()
      byBase.set(hit.baseId, set)
    }
    set.add(hit.entryId)
  }
  const now = new Date().toISOString()
  for (const [baseId, entryIds] of byBase) {
    const entries = readKnowledgeEntries(root, baseId)
    if (entries === null) continue
    let changed = false
    const next = entries.map((e) => {
      if (!entryIds.has(e.entryId)) return e
      changed = true
      return { ...e, citationCount: (e.citationCount ?? 0) + 1 }
    })
    if (changed) writeNotebookEntriesAtomically(root, baseId, next, now)
  }
}
