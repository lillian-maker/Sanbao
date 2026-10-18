/** ADR-0371: the SAGE_TRIAL_MODE seam for unpackaged builds (and SAGE_TRIAL_BUILD packages).
 *
 * Trial mode substitutes exactly two things — who is signed in, and which organization policy is
 * read. It does not widen route authority: caller binding, the frame policy, the `/plugins`
 * refusal and the renderer route boundary are untouched, and the real freshness gate still
 * evaluates the synthetic session through `ensureFresh()`.
 *
 * Scope is decided by build identity, never by the environment variable alone:
 *   unpackaged                        -> SAGE_TRIAL_MODE=1 is enough
 *   packaged + SAGE_TRIAL_BUILD=1     -> trial allowed (internal trial build)
 *   packaged, no SAGE_TRIAL_BUILD     -> refuse to start when SAGE_TRIAL_MODE is set
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { SagePaths } from '../profile/paths.js'

export const TRIAL_MODE_ENV = 'SAGE_TRIAL_MODE'
export const TRIAL_BUILD_ENV = 'SAGE_TRIAL_BUILD'
export const TRIAL_WORKSPACE_ENV = 'SAGE_TRIAL_WORKSPACE'
export const TRIAL_BANNER_TEXT = '试用模式：本地身份/授权，不是生产安全边界'

/** How long a generated trial policy stays valid. Finite on purpose: the window check must run. */
export const TRIAL_POLICY_DAYS = 30

/**
 * The operator-supplied workspace path for trial mode.
 *
 * Returns the raw string or undefined — no path evaluation happens here. The value comes from the
 * launching process's OS environment, never from an HTTP body, a renderer bridge or a Host
 * protocol message, so main remains the only party that turns it into a candidate root. Every
 * existing admission check (`isAbsolute`, NUL, length, trim) still runs on it unchanged.
 *
 * An empty or whitespace-only value counts as "not provided": the operator asked for nothing.
 */
export type TrialWorkspaceDecision =
  | { readonly state: 'not-trial' }
  | { readonly state: 'absent' }
  | { readonly state: 'accepted', readonly path: string }
  | { readonly state: 'refused', readonly reason: 'trial-workspace-overlaps-root' }

/**
 * Decides whether the operator-supplied workspace path may stand in for the native picker.
 *
 * Refusal cases are deliberately narrow here — shape problems (relative path, NUL, over-long,
 * untrimmed) are left to the existing workspace-adoption admission so there is exactly one
 * place that judges a path's shape. This function adds only the check that admission cannot
 * make: the candidate must not be the data root itself or an ancestor of it, or the trial
 * workspace would hand the product its own storage as a working directory.
 */
export async function decideTrialWorkspace(input: {
  readonly trialActive: boolean
  readonly env: Readonly<Record<string, string | undefined>>
  readonly sageRoot: string
  /**
   * Resolves a path to its physical location. Both sides are resolved before comparing, because a
   * purely lexical comparison misses spellings that reach the same place — this machine resolves
   * `/tmp` to `/private/tmp`, so `SAGE_TRIAL_WORKSPACE=/tmp` would otherwise look unrelated to a
   * root under `/private/tmp`. A path that cannot be resolved is left to the adoption flow's own
   * `realpath` failure; it is never accepted here.
   */
  readonly realpath?: (path: string) => Promise<string>
}): Promise<TrialWorkspaceDecision> {
  if (!input.trialActive) return { state: 'not-trial' }
  const candidate = readTrialWorkspace(input.env)
  if (candidate === undefined) return { state: 'absent' }
  const resolve = input.realpath
  if (resolve === undefined) {
    return isSameOrAncestor(candidate, input.sageRoot)
      ? { state: 'refused', reason: 'trial-workspace-overlaps-root' }
      : { state: 'accepted', path: candidate }
  }
  // Lexical check first: it is decisive without touching the filesystem, and it holds even when
  // the paths do not exist yet.
  if (isSameOrAncestor(candidate, input.sageRoot)) {
    return { state: 'refused', reason: 'trial-workspace-overlaps-root' }
  }
  let physicalCandidate: string
  let physicalRoot: string
  try {
    [physicalCandidate, physicalRoot] = await Promise.all([resolve(candidate), resolve(input.sageRoot)])
  } catch {
    // An unresolvable candidate is not this seam's refusal to name; adoption reports it.
    return { state: 'accepted', path: candidate }
  }
  if (isSameOrAncestor(physicalCandidate, physicalRoot)) {
    return { state: 'refused', reason: 'trial-workspace-overlaps-root' }
  }
  return { state: 'accepted', path: candidate }
}

/** True when `candidate` and `target` overlap: same path, one contains the other, or the
 *  filesystem root. Lexical only: the caller still runs realpath and the directory checks
 *  afterwards.
 *
 *  Both directions matter. The trial workspace becomes a `workspace-write` sandbox boundary
 *  (`session/create` passes it as `cwd`), so a path *inside* the data root would let a session
 *  write into Sage's own generations, receipts and matter store. Checking only "is candidate an
 *  ancestor of root" refused `/`, `/Users/pray` and the root itself while accepting
 *  `<root>/harness`, `<root>/data` and anything deeper — the exact shape the boundary exists to
 *  refuse. ADR-0371 states the rule as "must not overlap the data root"; this is that rule. */
function isSameOrAncestor(candidate: string, target: string): boolean {
  const normalise = (value: string): string => {
    const trimmed = value.replace(/\/+$/u, '')
    return trimmed === '' ? '/' : trimmed
  }
  const left = normalise(candidate)
  const right = normalise(target)
  if (left === right) return true
  if (left === '/' || right === '/') return true
  return right.startsWith(`${left}/`) || left.startsWith(`${right}/`)
}

export function readTrialWorkspace(env: Readonly<Record<string, string | undefined>>): string | undefined {
  const raw = env[TRIAL_WORKSPACE_ENV]
  if (typeof raw !== 'string') return undefined
  return raw === '' ? undefined : raw
}

export interface TrialScopeInput {
  readonly isPackaged: boolean
  readonly env: Readonly<Record<string, string | undefined>>
  /**
   * The artifact's own declaration, read from the packaged build metadata. `undefined` means the
   * metadata could not be read; a packaged build that cannot prove it is a trial artifact must
   * not enter trial mode on the strength of an environment variable alone.
   */
  readonly artifactTrialBuild?: boolean
}

export type TrialScope =
  | { readonly mode: 'off' }
  | { readonly mode: 'active', readonly reason: 'unpackaged' | 'trial-build' }
  | {
    readonly mode: 'refused'
    readonly reason: 'production-build-with-trial-mode' | 'artifact-not-a-trial-build'
  }

/**
 * Decides the trial scope before any window or disk write exists.
 *
 * Unpackaged builds are trusted on the environment variable: there is no artifact to read, and a
 * developer running `pnpm run preview` is already the operator.
 *
 * Packaged builds are NOT trusted on the environment alone. Two independent facts must agree:
 * the artifact declares itself a trial build (`artifactTrialBuild`), and the launching
 * environment asks for trial mode. An environment variable is not a property of the binary — a
 * production `.app` started with two extra variables would otherwise become a trial instance,
 * which would make the whole seam removable at launch time. If the metadata is unreadable the
 * answer is `artifact-not-a-trial-build`: fail closed.
 */
export function resolveTrialScope(input: TrialScopeInput): TrialScope {
  if (input.env[TRIAL_MODE_ENV] !== '1') return { mode: 'off' }
  if (!input.isPackaged) return { mode: 'active', reason: 'unpackaged' }
  if (input.artifactTrialBuild !== true) return { mode: 'refused', reason: 'artifact-not-a-trial-build' }
  if (input.env[TRIAL_BUILD_ENV] === '1') return { mode: 'active', reason: 'trial-build' }
  return { mode: 'refused', reason: 'production-build-with-trial-mode' }
}

/**
 * Reads the artifact's trial declaration from the packaged build metadata.
 *
 * The marker lives in `sage-build.json` under `product.trialBuild`, so it is covered by the same
 * file the packaging chain already writes, signs and verifies. Unpackaged runs have no such file.
 */
export function readArtifactTrialBuild(metadataPath: string): boolean {
  try {
    const raw = JSON.parse(readFileSync(metadataPath, 'utf8')) as {
      readonly product?: { readonly trialBuild?: unknown }
    }
    return raw?.product?.trialBuild === true
  } catch {
    // Unreadable metadata is not evidence of a trial build.
    return false
  }
}

/** The five non-secret fields the vault exposes; tokens stay empty and never persist (D4). */
export interface TrialVaultSessionFacts {
  readonly displayName: string
  readonly identityHandle: string
  readonly issuer: string
  readonly authenticatedAt: string
  readonly expiresAt: string
}

export function trialSessionFacts(now: Date): TrialVaultSessionFacts {
  const expiresAt = new Date(now.getTime() + TRIAL_POLICY_DAYS * 24 * 60 * 60 * 1000)
  return {
    displayName: '本地操作员（试用）',
    identityHandle: 'identity:trial-local-operator',
    issuer: 'urn:sage:trial-mode',
    authenticatedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  }
}

export interface TrialPolicyTemplate {
  readonly schemaVersion: string
  readonly organizationId: string
  readonly policy: { readonly identity: string, readonly version: string }
  readonly membership: { readonly mode: string, readonly roleRefs: readonly string[] }
  readonly grants: readonly TrialGrant[]
}

export interface TrialGrant {
  readonly roleRef: string
  readonly operation: string
  readonly actionScope: string
  readonly effectClass: string
  readonly requiresDecision: boolean
}

export interface TrialPolicy {
  readonly schemaVersion: string
  readonly organizationId: string
  readonly policy: { readonly identity: string, readonly version: string }
  readonly validFrom: string
  readonly expiresAt: string
  readonly membership: { readonly mode: string, readonly roleRefs: readonly string[] }
  readonly grants: readonly TrialGrant[]
}

/** Materializes the template into a concrete policy with a window starting now. */
export function buildTrialPolicy(template: TrialPolicyTemplate, now: Date): TrialPolicy {
  const expiresAt = new Date(now.getTime() + TRIAL_POLICY_DAYS * 24 * 60 * 60 * 1000)
  return {
    schemaVersion: template.schemaVersion,
    organizationId: template.organizationId,
    policy: template.policy,
    validFrom: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    membership: template.membership,
    grants: template.grants,
  }
}

export function readTrialPolicyTemplate(path: string): TrialPolicyTemplate {
  const raw = JSON.parse(readFileSync(path, 'utf8')) as TrialPolicyTemplate
  return raw
}

export type TrialProvisionOutcome =
  | { readonly state: 'written' }
  | { readonly state: 'refused', readonly reason: 'foreign-policy-present' | 'trial-policy-expired' }

/**
 * Provisions the trial policy into the data root.
 *
 * Three cases for an existing file:
 * - not ours (different `policy.identity`, or unparseable) -> refuse; the default root is the
 *   same one production uses, so silently replacing a hand-written policy would leave the run
 *   governed by a file nobody authored.
 * - ours and still inside its window -> rewrite. The window is refreshed on every launch of a
 *   live trial root, which is what keeps a long-running development root usable.
 * - ours and already expired -> refuse. Refreshing here would make the "finite window" a
 *   fiction: every restart would buy another 30 days, so the seam would never expire at all.
 *   The operator restarts the trial by clearing the root, which is a deliberate act.
 */
export function provisionTrialPolicy(input: {
  readonly paths: SagePaths
  readonly template: TrialPolicyTemplate
  readonly now: Date
}): TrialProvisionOutcome {
  if (existsSync(input.paths.organizationPolicyFile)) {
    let existing: unknown
    try {
      existing = JSON.parse(readFileSync(input.paths.organizationPolicyFile, 'utf8'))
    } catch {
      return { state: 'refused', reason: 'foreign-policy-present' }
    }
    const record = existing as {
      readonly policy?: { readonly identity?: unknown }
      readonly expiresAt?: unknown
    } | null
    if (record?.policy?.identity !== input.template.policy.identity) {
      return { state: 'refused', reason: 'foreign-policy-present' }
    }
    const expiresAt = typeof record.expiresAt === 'string' ? Date.parse(record.expiresAt) : Number.NaN
    if (!Number.isFinite(expiresAt) || input.now.getTime() >= expiresAt) {
      return { state: 'refused', reason: 'trial-policy-expired' }
    }
  }
  const policy = buildTrialPolicy(input.template, input.now)
  writeFileSync(input.paths.organizationPolicyFile, `${JSON.stringify(policy, null, 2)}\n`, { mode: 0o600 })
  return { state: 'written' }
}

/** Where the shipped template lives, in both packaged and unpackaged layouts.
 *  Unpackaged: the shell's own tracked `config/` directory (same home as shell.cordis.patch.yml).
 *  Packaged:  beside the profile template under Resources. */
export function trialPolicyTemplatePath(options: {
  readonly isPackaged: boolean
  readonly resourcesPath: string
  readonly shellRoot: string
}): string {
  return options.isPackaged
    ? join(options.resourcesPath, 'trial-organization-policy.template.json')
    : join(options.shellRoot, 'config', 'trial-organization-policy.template.json')
}

/**
 * ADR-0371 D5: the persistent trial banner, injected from main.
 *
 * The privileged window runs with `contextIsolation: true`, `sandbox: true` and no preload, so
 * there is no bridge to hang a React banner on; and the bootstrap DTO is exact-key validated.
 * Injecting the node here keeps the renderer source, the DTO and the window's webPreferences
 * shape untouched. The text is a fixed main-owned literal — no interpolated input. It is
 * `pointer-events: none`, so it cannot be dismissed or used to block the UI.
 */
export const TRIAL_BANNER_SCRIPT = `(() => {
  if (document.getElementById('sage-trial-banner') !== null) return 'present'
  if (document.body === null) return 'no-body'
  const bar = document.createElement('div')
  bar.id = 'sage-trial-banner'
  bar.setAttribute('role', 'status')
  bar.setAttribute('aria-live', 'polite')
  bar.textContent = ${JSON.stringify(TRIAL_BANNER_TEXT)}
  bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;'
    + 'background:#7a2e00;color:#ffffff;font:600 13px/1.7 system-ui,-apple-system,sans-serif;'
    + 'padding:6px 12px;text-align:center;pointer-events:none;letter-spacing:0.02em;'
  document.body.appendChild(bar)
  return 'injected'
})()`

export function trialPolicyExists(paths: SagePaths): boolean {
  return existsSync(paths.organizationPolicyFile)
}
