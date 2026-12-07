/** BR-76: root maintenance transactions (RG14).
 *
 *  Mapping deletion keeps a fixed order: first a lock record that carries no raw subject,
 *  then the ciphertext. Deleting the mapping first would leave an unowned non-empty root in
 *  the gap. Re-entry with the same revision is idempotent; residue where the ciphertext is
 *  gone but the lock record is missing is `recovery-required` — never silently rewritten.
 *  Controlled recovery needs the lock held AND independent ownership proof; a backup owner
 *  is history, not proof. Real operations are approved separately.
 */
import { existsSync, readFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'

import { writeAtomicJson0600 } from '../../persistence/atomic-json-store.js'
import { DATA_FILES } from '../../persistence/data-files.js'
import {
  clearRootOwnerFile,
  quarantineInvalidRootOwner,
  readRootOwner,
  rootOwnerPath,
  writeRootOwner,
  type RootOwnerMode,
  type RootOwnerRecord,
} from '../authority/root-owner.js'

export const ROOT_OWNER_LOCK_SCHEMA = 'sage.root-owner-lock.v1'

export interface RootOwnerLockRecord {
  readonly schemaVersion: typeof ROOT_OWNER_LOCK_SCHEMA
  readonly revision: string
  readonly lockedAt: string
}

export type MappingDeletionLockRead =
  | { readonly state: 'absent' }
  | { readonly state: 'locked'; readonly record: RootOwnerLockRecord }
  | { readonly state: 'invalid'; readonly reason: string }

export type MappingDeletionPlan =
  | { readonly state: 'run', readonly steps: readonly ('write-lock-record' | 'clear-ciphertext')[] }
  | { readonly state: 'already-complete' }
  | { readonly state: 'recovery-required', readonly reason: string }

export function planMappingDeletion(input: {
  readonly revision: string
  readonly lockedRevision?: string
  readonly ciphertextPresent: boolean
}): MappingDeletionPlan {
  if (input.lockedRevision !== undefined && input.lockedRevision === input.revision && !input.ciphertextPresent) {
    return { state: 'already-complete' }
  }
  if (input.lockedRevision !== undefined && input.lockedRevision === input.revision) {
    // Lock record landed, ciphertext still there: re-entry finishes only the remaining step.
    return { state: 'run', steps: ['clear-ciphertext'] }
  }
  if (!input.ciphertextPresent) {
    // Ciphertext gone without its lock record: do not fabricate one (it could hide tampering).
    return { state: 'recovery-required', reason: 'ciphertext-missing-without-lock-record' }
  }
  return { state: 'run', steps: ['write-lock-record', 'clear-ciphertext'] }
}

export type RecoveryDecision =
  | { readonly state: 'allowed' }
  | { readonly state: 'refused', readonly code: 'recovery-lock-missing' | 'recovery-proof-missing' }

export function decideControlledRecovery(input: {
  readonly lockHeld: boolean
  readonly independentOwnershipProof: boolean
}): RecoveryDecision {
  if (!input.lockHeld) return { state: 'refused', code: 'recovery-lock-missing' }
  if (!input.independentOwnershipProof) return { state: 'refused', code: 'recovery-proof-missing' }
  return { state: 'allowed' }
}

export function rootOwnerLockPath(canonicalRoot: string): string {
  return join(canonicalRoot, DATA_FILES.rootOwnerLock)
}

export function readMappingDeletionLock(canonicalRoot: string): MappingDeletionLockRead {
  const path = rootOwnerLockPath(canonicalRoot)
  let raw: string
  try {
    raw = readFileSync(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { state: 'absent' }
    return { state: 'invalid', reason: 'lock-unreadable' }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { state: 'invalid', reason: 'lock-malformed' }
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { state: 'invalid', reason: 'lock-malformed' }
  }
  const rec = parsed as Partial<RootOwnerLockRecord>
  if (rec.schemaVersion !== ROOT_OWNER_LOCK_SCHEMA || typeof rec.revision !== 'string' || rec.revision === '' || typeof rec.lockedAt !== 'string') {
    return { state: 'invalid', reason: 'lock-malformed' }
  }
  return { state: 'locked', record: rec as RootOwnerLockRecord }
}

export function executeMappingDeletion(input: {
  readonly canonicalRoot: string
  readonly revision: string
  readonly now?: () => string
}):
  | { readonly state: 'deleted'; readonly steps: readonly ('write-lock-record' | 'clear-ciphertext')[] }
  | { readonly state: 'already-complete' }
  | { readonly state: 'recovery-required'; readonly reason: string }
  | { readonly state: 'failed'; readonly code: 'lock-write-failed' | 'ciphertext-clear-failed' } {
  const lock = readMappingDeletionLock(input.canonicalRoot)
  if (lock.state === 'invalid') return { state: 'recovery-required', reason: lock.reason }
  const ciphertextPresent = existsSync(rootOwnerPath(input.canonicalRoot))
  const plan = planMappingDeletion({
    revision: input.revision,
    ...(lock.state === 'locked' ? { lockedRevision: lock.record.revision } : {}),
    ciphertextPresent,
  })
  if (plan.state !== 'run') return plan
  for (const step of plan.steps) {
    if (step === 'write-lock-record') {
      const record: RootOwnerLockRecord = {
        schemaVersion: ROOT_OWNER_LOCK_SCHEMA,
        revision: input.revision,
        lockedAt: (input.now ?? (() => new Date().toISOString()))(),
      }
      const written = writeAtomicJson0600(rootOwnerLockPath(input.canonicalRoot), record)
      if (!written.ok) return { state: 'failed', code: 'lock-write-failed' }
    } else {
      const cleared = clearRootOwnerFile(input.canonicalRoot)
      if (!cleared.ok) return { state: 'failed', code: 'ciphertext-clear-failed' }
    }
  }
  return { state: 'deleted', steps: plan.steps }
}

export function executeControlledRecovery(input: {
  readonly canonicalRoot: string
  readonly lockHeld: boolean
  readonly independentOwnershipProof: boolean
  readonly mode: RootOwnerMode
  readonly identity: string
  readonly sealIdentity: (plaintext: string) => string
  readonly now?: () => string
}):
  | { readonly state: 'recovered'; readonly owner: RootOwnerRecord }
  | { readonly state: 'refused'; readonly code: 'recovery-lock-missing' | 'recovery-proof-missing' | 'owner-mode-conflict' | 'owner-seal-unavailable' | 'owner-write-failed' | 'owner-mixed-state' } {
  const decision = decideControlledRecovery({
    lockHeld: input.lockHeld,
    independentOwnershipProof: input.independentOwnershipProof,
  })
  if (decision.state === 'refused') return decision
  let existing = readRootOwner(input.canonicalRoot, (path) => readFileSync(path, 'utf8'))
  if (existing.state === 'invalid') {
    quarantineInvalidRootOwner(input.canonicalRoot)
    existing = readRootOwner(input.canonicalRoot, (path) => readFileSync(path, 'utf8'))
  }
  const written = writeRootOwner({
    canonicalRoot: input.canonicalRoot,
    mode: input.mode,
    identity: input.identity,
    existing,
    ports: { sealIdentity: input.sealIdentity },
    ...(input.now === undefined ? {} : { now: input.now }),
  })
  if (written.state !== 'written') return { state: 'refused', code: written.code }
  try { unlinkSync(rootOwnerLockPath(input.canonicalRoot)) } catch { /* absent or best-effort */ }
  return { state: 'recovered', owner: written.owner }
}

export interface LegacyRootMigrationChecks {
  readonly pathVerified: boolean
  readonly modeConfirmed: boolean
  readonly backupRecorded: boolean
  readonly ownerIdentityVerified: boolean
}

export function executeLegacyRootMigration(input: {
  readonly canonicalRoot: string
  readonly lockHeld: boolean
  readonly operatorApproved: boolean
  readonly checks: LegacyRootMigrationChecks
  readonly mode: RootOwnerMode
  readonly identity: string
  readonly sealIdentity: (plaintext: string) => string
  readonly now?: () => string
}):
  | { readonly state: 'migrated'; readonly owner: RootOwnerRecord }
  | { readonly state: 'refused'; readonly code: 'migration-lock-missing' | 'migration-approval-required' | 'migration-checks-incomplete' | 'owner-mode-conflict' | 'owner-seal-unavailable' | 'owner-write-failed' | 'owner-mixed-state' } {
  if (!input.lockHeld) return { state: 'refused', code: 'migration-lock-missing' }
  if (!input.operatorApproved) return { state: 'refused', code: 'migration-approval-required' }
  const c = input.checks
  if (!c.pathVerified || !c.modeConfirmed || !c.backupRecorded || !c.ownerIdentityVerified) {
    return { state: 'refused', code: 'migration-checks-incomplete' }
  }
  const existing = readRootOwner(input.canonicalRoot, (path) => readFileSync(path, 'utf8'))
  const written = writeRootOwner({
    canonicalRoot: input.canonicalRoot,
    mode: input.mode,
    identity: input.identity,
    existing,
    ports: { sealIdentity: input.sealIdentity },
    ...(input.now === undefined ? {} : { now: input.now }),
  })
  if (written.state !== 'written') return { state: 'refused', code: written.code }
  try { unlinkSync(rootOwnerLockPath(input.canonicalRoot)) } catch { /* absent or best-effort */ }
  return { state: 'migrated', owner: written.owner }
}
