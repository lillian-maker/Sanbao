/**
 * BC-16: Pre-writeback backup snapshot store for atomic edit-draft writeback undo.
 *
 * Stored under `$SAGE_ROOT/edit-drafts/backups/<draftId>.json` (mode 0600, atomic write).
 * Registered in `DATA_FILES` registry `DYNAMIC_OR_NON_DATA_ROOT_WRITERS` (`editDraftBackupsById`).
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { isRecord } from '../../base/record.js'
import { writeAtomicJson0600 } from '../../persistence/atomic-json-store.js'

export const EDIT_DRAFT_BACKUP_SCHEMA = 'sage.edit-draft-backup.v1'
export const MAX_EDIT_DRAFT_BACKUP_BYTES = 524_288
const SAFE_DRAFT_BACKUP_ID = /^[A-Za-z0-9._:-]{1,128}$/u

export interface EditDraftBackupRecord {
  readonly schemaVersion: typeof EDIT_DRAFT_BACKUP_SCHEMA
  readonly draftId: string
  readonly matterRef: string
  readonly path: string
  readonly absolutePath: string
  readonly targetVersion: string
  readonly receiptRef: string
  readonly originalText: string
  readonly originalMode: number
  readonly savedAt: string
  readonly restoredAt: string | null
}

export function editDraftBackupPath(root: string, draftId: string): string | null {
  if (!SAFE_DRAFT_BACKUP_ID.test(draftId) || draftId.includes('..')) return null
  return join(root, 'edit-drafts', 'backups', `${draftId}.json`)
}

export function writeEditDraftBackup(
  root: string,
  input: Omit<EditDraftBackupRecord, 'schemaVersion' | 'restoredAt'>,
): boolean {
  const filePath = editDraftBackupPath(root, input.draftId)
  if (filePath === null) return false
  if (Buffer.byteLength(input.originalText, 'utf8') > MAX_EDIT_DRAFT_BACKUP_BYTES) return false
  const payload: EditDraftBackupRecord = {
    schemaVersion: EDIT_DRAFT_BACKUP_SCHEMA,
    draftId: input.draftId,
    matterRef: input.matterRef,
    path: input.path,
    absolutePath: input.absolutePath,
    targetVersion: input.targetVersion,
    receiptRef: input.receiptRef,
    originalText: input.originalText,
    originalMode: input.originalMode,
    savedAt: input.savedAt,
    restoredAt: null,
  }
  return writeAtomicJson0600(filePath, payload).ok
}

export function readEditDraftBackup(root: string, draftId: string): EditDraftBackupRecord | null {
  const filePath = editDraftBackupPath(root, draftId)
  if (filePath === null || !existsSync(filePath)) return null
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'))
    if (!isRecord(parsed) || parsed.schemaVersion !== EDIT_DRAFT_BACKUP_SCHEMA) return null
    if (
      parsed.draftId !== draftId
      || typeof parsed.matterRef !== 'string' || parsed.matterRef === ''
      || typeof parsed.path !== 'string' || parsed.path === ''
      || typeof parsed.absolutePath !== 'string' || parsed.absolutePath === ''
      || typeof parsed.targetVersion !== 'string' || parsed.targetVersion === ''
      || typeof parsed.receiptRef !== 'string' || parsed.receiptRef === ''
      || typeof parsed.originalText !== 'string'
      || typeof parsed.originalMode !== 'number' || !Number.isSafeInteger(parsed.originalMode)
      || typeof parsed.savedAt !== 'string' || parsed.savedAt === ''
      || (parsed.restoredAt !== null && typeof parsed.restoredAt !== 'string')
    ) {
      return null
    }
    return {
      schemaVersion: EDIT_DRAFT_BACKUP_SCHEMA,
      draftId: parsed.draftId,
      matterRef: parsed.matterRef,
      path: parsed.path,
      absolutePath: parsed.absolutePath,
      targetVersion: parsed.targetVersion,
      receiptRef: parsed.receiptRef,
      originalText: parsed.originalText,
      originalMode: parsed.originalMode,
      savedAt: parsed.savedAt,
      restoredAt: parsed.restoredAt,
    }
  } catch {
    return null
  }
}

export function markEditDraftBackupRestored(root: string, draftId: string, restoredAt: string): boolean {
  const filePath = editDraftBackupPath(root, draftId)
  const existing = readEditDraftBackup(root, draftId)
  if (filePath === null || existing === null) return false
  return writeAtomicJson0600(filePath, { ...existing, restoredAt }).ok
}
