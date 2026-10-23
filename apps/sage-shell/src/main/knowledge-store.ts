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

/** Read the index. Absent is `read` with no bases; anything malformed is `unavailable`. */
export function readKnowledgeBases(root: string): KnowledgeBasesRead {
  const file = knowledgeBasesIndexPath(root)
  let entry
  try {
    entry = lstatSync(file)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { state: 'read', bases: [] }
    return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  }
  if (entry.isSymbolicLink() || !entry.isFile()) return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  let raw: string
  try {
    const handle = openSync(file, O_RDONLY | O_NOFOLLOW)
    try {
      raw = readFileSync(handle, 'utf8')
    } finally {
      closeSync(handle)
    }
  } catch {
    return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { state: 'unavailable', reason: 'knowledge-store-unavailable' }
  }
  const records = parseRecords(parsed)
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
