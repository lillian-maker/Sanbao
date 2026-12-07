/**
 * BR-78 (RG16): startup root activation gate & clean-root restart coordinator.
 *
 * Composes `classifyDataRoot`, `readRootOwner`, `planRootActivation`, `readMappingDeletionLock`,
 * and `ensureRootOwnerAtBoot` without duplicating policy or adding temporary bypass switches.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import type { SagePaths } from '../../profile/paths.js'
import { classifyDataRoot } from '../../profile/root-identity.js'
import { readRootOwner } from '../authority/root-owner.js'
import { planRootActivation } from './root-activation.js'
import { readMappingDeletionLock } from './root-migration.js'
import { ensureRootOwnerAtBoot, type OwnerBootDecision } from './root-owner-bootstrap.js'
import type { StopBranch, StopCoordinator } from './root-stop-coordinator.js'

export type StartupRootActivationOutcome =
  | { readonly state: 'ready'; readonly canonicalRoot: string; readonly ownerDecision: OwnerBootDecision }
  | {
    readonly state: 'refused'
    readonly code:
      | 'root-migration-required'
      | 'root-mixed-state'
      | 'root-owner-invalid'
      | 'owner-seal-unavailable'
      | 'owner-write-failed'
    readonly reason: string
  }

export function evaluateStartupRootActivation(input: {
  readonly paths: Pick<SagePaths, 'root'>
  readonly formalRoot?: string
  readonly trialMode: boolean
  readonly isPackaged: boolean
  readonly enforcePackagedSeal?: boolean
  readonly sealIdentity?: (plaintext: string) => string
}): StartupRootActivationOutcome {
  const mode = input.trialMode ? 'trial' : 'formal'
  const effectiveFormalRoot = input.formalRoot
    ?? (input.trialMode ? join(dirname(input.paths.root), '__sage_formal_sentinel__') : input.paths.root)
  const identity = classifyDataRoot(input.paths.root, {
    formalRoot: effectiveFormalRoot,
    ...(input.trialMode ? { trialRoot: input.paths.root } : {}),
  })
  const existing = readRootOwner(input.paths.root, (path) => readFileSync(path, 'utf8'))
  const plan = planRootActivation({ shape: identity.shape, owner: existing.state })
  if (plan.state === 'refuse') {
    return {
      state: 'refused',
      code: plan.code,
      reason: identity.reason ?? (existing.state === 'invalid' || existing.state === 'mixed' ? existing.reason : plan.code),
    }
  }
  const deletionLock = readMappingDeletionLock(input.paths.root)
  if ((deletionLock.state === 'locked' || deletionLock.state === 'invalid') && existing.state !== 'valid') {
    return {
      state: 'refused',
      code: 'root-migration-required',
      reason: deletionLock.state === 'invalid' ? deletionLock.reason : 'mapping-deletion-locked',
    }
  }
  if (existing.state === 'valid' && existing.owner.mode !== mode) {
    return { state: 'refused', code: 'root-mixed-state', reason: `owner-mode-${existing.owner.mode}-expected-${mode}` }
  }
  const bootOwner = ensureRootOwnerAtBoot({
    canonicalRoot: input.paths.root,
    mode,
    isPackaged: input.isPackaged && input.enforcePackagedSeal === true,
    sealIdentity: input.sealIdentity ?? (() => { throw new Error('deferred') }),
  })
  if (bootOwner.state === 'refused') {
    return { state: 'refused', code: bootOwner.code, reason: bootOwner.code }
  }
  return {
    state: 'ready',
    canonicalRoot: identity.canonical ?? input.paths.root,
    ownerDecision: bootOwner,
  }
}

export type CleanRootRestartOutcome =
  | { readonly state: 'relaunching'; readonly targetRoot: string }
  | { readonly state: 'refused'; readonly code: 'target-root-not-empty' }
  | { readonly state: 'refused'; readonly code: 'previous-root-lock-kept'; readonly failures: readonly string[] }

export async function prepareCleanRootRestart(input: {
  readonly stopCoordinator: StopCoordinator
  readonly branch: StopBranch
  readonly targetRoot: string
  readonly currentFormalRoot: string
  readonly relaunch: (targetRoot: string) => void | Promise<void>
}): Promise<CleanRootRestartOutcome> {
  const target = classifyDataRoot(input.targetRoot, { formalRoot: input.currentFormalRoot })
  if (target.shape !== 'ordinary') {
    return { state: 'refused', code: 'target-root-not-empty' }
  }
  const stopped = await input.stopCoordinator.stop(input.branch)
  if (stopped.state !== 'released') {
    return { state: 'refused', code: 'previous-root-lock-kept', failures: stopped.failures }
  }
  await input.relaunch(input.targetRoot)
  return { state: 'relaunching', targetRoot: input.targetRoot }
}
