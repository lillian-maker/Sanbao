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

export type KnowledgeBasesRead =
  | { readonly state: 'read'; readonly bases: readonly KnowledgeBaseSummary[] }
  | { readonly state: 'unavailable'; readonly reason: 'knowledge-store-unavailable' }

export function knowledgeBasesIndexPath(root: string): string {
  return join(root, 'knowledge', 'bases', 'index.json')
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function parseBase(value: unknown): KnowledgeBaseSummary | null {
  if (!isRecord(value)) return null
  const { baseId, name, scope, workspaceRefs, documentCount, updatedAt } = value
  if (typeof baseId !== 'string' || baseId === '') return null
  if (typeof name !== 'string' || name === '') return null
  if (scope !== 'user' && scope !== 'workspace') return null
  if (!Array.isArray(workspaceRefs) || workspaceRefs.some((ref) => typeof ref !== 'string')) return null
  if (!Number.isSafeInteger(documentCount) || (documentCount as number) < 0) return null
  if (typeof updatedAt !== 'string' || Number.isNaN(Date.parse(updatedAt))) return null
  return {
    baseId,
    name,
    scope,
    workspaceRefs: workspaceRefs as string[],
    documentCount: documentCount as number,
    updatedAt,
  }
}

function parseBases(value: unknown): readonly KnowledgeBaseSummary[] | null {
  if (!isRecord(value) || value.schemaVersion !== KNOWLEDGE_BASES_SCHEMA) return null
  if (!Array.isArray(value.entries)) return null
  const bases: KnowledgeBaseSummary[] = []
  for (const entry of value.entries) {
    const base = parseBase(entry)
    if (base === null) return null
    bases.push(base)
  }
  return bases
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
  const bases = parseBases(parsed)
  return bases === null
    ? { state: 'unavailable', reason: 'knowledge-store-unavailable' }
    : { state: 'read', bases }
}

/**
 * Atomically replace the index. Validation happens before any write, so a rejected write leaves
 * the previous index intact. The temp file is same-directory, 0600 and random-named; the final
 * rename is the only commit point.
 */
export function writeKnowledgeBases(root: string, bases: readonly KnowledgeBaseSummary[]): void {
  const validated: KnowledgeBaseSummary[] = []
  for (const base of bases) {
    const parsed = parseBase(base)
    if (parsed === null) throw new Error('sage shell: knowledge base entry is invalid')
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
