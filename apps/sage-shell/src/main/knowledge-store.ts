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
import { randomUUID } from 'node:crypto'
import { dirname, join } from 'node:path'

import type { KnowledgeBaseSummary } from '../appservice/contracts.js'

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
  return {
    baseId,
    name,
    scope,
    workspaceRefs: workspaceRefs as string[],
    documentCount,
    updatedAt,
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
  | { readonly state: 'unavailable', readonly reason: 'knowledge-store-unavailable' }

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
  if (input.kind === 'note-append' || input.kind === 'install-extension') {
    return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  }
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
      out.push({
        entryId: item.entryId,
        baseId: item.baseId,
        title: item.title,
        content: item.content,
        createdAt: item.createdAt,
        ...(sourceRef === undefined ? {} : { sourceRef }),
      })
    }
    return out
  } catch {
    return null
  }
}

export function appendKnowledgeEntry(root: string, input: {
  readonly baseId: string
  readonly title: string
  readonly content: string
  readonly sourceRef?: string
}): { readonly state: 'saved'; readonly entry: KnowledgeNotebookEntry; readonly documentCount: number } | { readonly state: 'unavailable'; readonly reason: 'knowledge-store-unavailable' } {
  if (!SAFE_BASE_ID.test(input.baseId) || input.title.trim() === '' || input.content.trim() === '') {
    return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  }
  const bases = readKnowledgeBaseRecords(root)
  if (bases === null) return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  const targetBase = bases.find((b) => b.baseId === input.baseId)
  if (targetBase === undefined) return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  const existingEntries = readKnowledgeEntries(root, input.baseId)
  if (existingEntries === null) return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  const now = new Date().toISOString()
  const trimmedSourceRef = typeof input.sourceRef === 'string' && input.sourceRef.trim() !== '' ? input.sourceRef.trim() : undefined
  const entry: KnowledgeNotebookEntry = {
    entryId: `ke-${randomUUID()}`,
    baseId: input.baseId,
    title: input.title.trim(),
    content: input.content.trim(),
    createdAt: now,
    ...(trimmedSourceRef === undefined ? {} : { sourceRef: trimmedSourceRef }),
  }
  const nextEntries = [...existingEntries, entry]
  const file = knowledgeNotebookPath(root, input.baseId)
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
    const updatedBases = bases.map((b) => b.baseId === input.baseId ? { ...b, documentCount: nextEntries.length, updatedAt: now } : b)
    writeKnowledgeBases(root, updatedBases)
    return { state: 'saved', entry, documentCount: nextEntries.length }
  } catch {
    return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  }
}
