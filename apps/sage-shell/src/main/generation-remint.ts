/** ADR-0518: the local-patch generation remint — the packaged lineage's only honest answer
 *  to `cordis.local.patch.yml` drift.
 *
 *  The patch file is a descriptor-face generation input, but `/.sage/extensions/mcp` mutates
 *  it outside any generation transaction. Without a remint the next boot observes a drifted
 *  runtime descriptor and every session send refuses `matrix-pair-not-found` — permanently in
 *  packaged lineage, where no seed/pnpm/materialize path exists.
 *
 *  A remint stages a NEW immutable generation: an APFS clone of the active one plus a freshly
 *  minted compatibility overlay (the T19 minter, predicting the post-write descriptor through
 *  an injected `readFileBytes` — no live mutation during prediction) plus a sealed
 *  `remint-context.json` row recording the patch digest the overlay was minted against. Boot
 *  acceptance compares that row against the current file: one sha256 decides sync, no re-mint.
 *
 *  Ordering is fail-closed: stage+seal touches nothing live; the patch write and the pointer
 *  activation are the only mutations, and a crash between them is healed by the next boot's
 *  `inspectGenerationPairing` → `ensureGenerationPairing` pass.
 */
import { createHash, randomUUID } from 'node:crypto'
import { constants as fsConstants } from 'node:fs'
import { cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import {
  LOCAL_PATCH_FILE,
  PROFILE_MANIFEST_FILE,
  generationProfileDir,
  isProfileGenerationName,
  readActiveProfile,
  readActiveProfilePointer,
  type ActiveProfile,
  type SagePaths,
} from '../profile/paths.js'
import { PROFILE_MANIFEST_SCHEMA_VERSION, writeActivePointer } from '../profile/materialize.js'
import { installBundledProfileTemplate, readTemplateManifest } from '../profile/bundled-profile.js'
import { RUNTIME_ARTIFACT_ATTESTATION_FILE } from '../profile/runtime-artifact-attestation.js'
import {
  createGenerationMatrixOverlayMinter,
  GENERATION_MATRIX_OVERLAY_FILE,
  type GenerationMatrixOverlayMintRequest,
  type GenerationMatrixOverlayMintResult,
} from './generation-matrix-overlay.js'

/** The sealed receipt row binding a remint generation to the patch bytes it covers. */
export const REMINT_CONTEXT_FILE = 'remint-context.json'

export interface RemintContext {
  readonly schemaVersion: 1
  /** sha256 hex of the patch bytes at mint time, or the literal 'absent'. */
  readonly localPatchSha256: string
  /** The non-remint generation this chain is based on (the shipped template generation at
   *  first remint). Boot compares it against the current template manifest: a move means a
   *  new DMG release and the chain must ride the normal upgrade path once. */
  readonly baseGeneration: string
}

function sha256Hex(content: Uint8Array | string): string {
  return createHash('sha256').update(content).digest('hex')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** The patch digest the descriptor sees: absent file and present-but-empty are NOT the same —
 *  `computeOverlayPolicyDigest` maps undefined → null and any bytes → sha256. */
export function localPatchDigest(patchBytes: Buffer | undefined): string {
  return patchBytes === undefined ? 'absent' : sha256Hex(patchBytes)
}

/** Deterministic per (active generation, patch state): identical requests reuse the name,
 *  different states can never collide. 8 + 40 chars stays well inside the 64-char grammar. */
export function remintGenerationName(activeGeneration: string, patchDigest: string): string {
  return `remint-${sha256Hex(`${activeGeneration}\n${patchDigest}`).slice(0, 40)}`
}

function localPatchPath(paths: SagePaths): string {
  return join(paths.root, LOCAL_PATCH_FILE)
}

function readLocalPatchBytes(paths: SagePaths): Buffer | undefined {
  try {
    return readFileSync(localPatchPath(paths))
  } catch {
    return undefined
  }
}

/* -------------------------------------------------------------------------- */
/*  Verified remint-context read (same two-level seal as the overlay loader)  */
/* -------------------------------------------------------------------------- */

export type RemintContextRead =
  | { readonly state: 'none' }
  | { readonly state: 'read'; readonly context: RemintContext }
  | { readonly state: 'broken'; readonly reason: string }

export function readRemintContext(input: {
  readonly paths: SagePaths
  readonly profile: ActiveProfile
  readonly readFileBytes?: (absolutePath: string) => Buffer
}): RemintContextRead {
  const readFileBytes = input.readFileBytes ?? ((absolutePath: string) => readFileSync(absolutePath))
  const profileDir = input.profile.profileDir
  let manifestBytes: Buffer
  try {
    manifestBytes = readFileBytes(join(profileDir, PROFILE_MANIFEST_FILE))
  } catch {
    return { state: 'broken', reason: 'generation receipt is unreadable' }
  }
  if (sha256Hex(manifestBytes) !== input.profile.manifestSha256) {
    return { state: 'broken', reason: 'generation receipt no longer matches the observed seal' }
  }
  let receipt: unknown
  try {
    receipt = JSON.parse(manifestBytes.toString('utf8'))
  } catch {
    return { state: 'broken', reason: 'generation receipt is unparseable' }
  }
  const files = isRecord(receipt) ? receipt.files : undefined
  if (!Array.isArray(files)) return { state: 'broken', reason: 'generation receipt carries no file list' }
  const row = files.find((item) => isRecord(item) && item.path === REMINT_CONTEXT_FILE)
  if (row === undefined) return { state: 'none' }
  if (!isRecord(row) || typeof row.sha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(row.sha256)) {
    return { state: 'broken', reason: 'remint context receipt row is malformed' }
  }
  let contextBytes: Buffer
  try {
    contextBytes = readFileBytes(join(profileDir, REMINT_CONTEXT_FILE))
  } catch {
    return { state: 'broken', reason: 'receipt lists the remint context but the file is unreadable' }
  }
  if (sha256Hex(contextBytes) !== row.sha256) {
    return { state: 'broken', reason: 'remint context bytes no longer match the receipt seal' }
  }
  let value: unknown
  try {
    value = JSON.parse(contextBytes.toString('utf8'))
  } catch {
    return { state: 'broken', reason: 'remint context is not valid JSON' }
  }
  if (!isRecord(value) || value.schemaVersion !== 1
    || typeof value.localPatchSha256 !== 'string'
    || typeof value.baseGeneration !== 'string' || value.baseGeneration === '') {
    return { state: 'broken', reason: 'remint context has an unsupported shape' }
  }
  return {
    state: 'read',
    context: { schemaVersion: 1, localPatchSha256: value.localPatchSha256, baseGeneration: value.baseGeneration },
  }
}

/* -------------------------------------------------------------------------- */
/*  Receipt reseal: carry the source rows verbatim, replace only the rows this */
/*  transaction owns. A fresh tree walk is WRONG here — generations legitimately */
/*  carry post-seal entries (pnpm `.bin` symlinks) the receipt never listed, and */
/*  listing a symlink would fail activation's assertRegularFile.               */
/* -------------------------------------------------------------------------- */

const REMINT_OWNED_PATHS = new Set([GENERATION_MATRIX_OVERLAY_FILE, REMINT_CONTEXT_FILE, PROFILE_MANIFEST_FILE])

function readSourceReceiptRows(profileDir: string): { path: string; sha256: string }[] {
  const receipt: unknown = JSON.parse(readFileSync(join(profileDir, PROFILE_MANIFEST_FILE), 'utf8'))
  const files = isRecord(receipt) ? receipt.files : undefined
  if (!Array.isArray(files)) throw new Error('sage shell: remint source receipt carries no file list')
  return files.map((item) => {
    if (!isRecord(item) || typeof item.path !== 'string' || typeof item.sha256 !== 'string'
      || !/^[a-f0-9]{64}$/u.test(item.sha256)) {
      throw new Error('sage shell: remint source receipt has a malformed file row')
    }
    return { path: item.path, sha256: item.sha256 }
  })
}

async function resealedRows(input: {
  readonly stageDir: string
  readonly sourceRows: readonly { path: string; sha256: string }[]
}): Promise<{ path: string; sha256: string }[]> {
  const rows = input.sourceRows.filter((row) => !REMINT_OWNED_PATHS.has(row.path))
  for (const owned of [GENERATION_MATRIX_OVERLAY_FILE, REMINT_CONTEXT_FILE]) {
    rows.push({ path: owned, sha256: sha256Hex(await readFile(join(input.stageDir, owned))) })
  }
  rows.sort((left, right) => left.path.localeCompare(right.path))
  return rows
}

async function writeResealedManifest(profileDir: string, generation: string, rows: readonly { path: string; sha256: string }[]): Promise<string> {
  const receipt = { schemaVersion: PROFILE_MANIFEST_SCHEMA_VERSION, generation, files: rows }
  const receiptPath = join(profileDir, PROFILE_MANIFEST_FILE)
  await writeFile(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`, { mode: 0o600 })
  return sha256Hex(await readFile(receiptPath))
}

function readArtifactSetDigest(profileDir: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(readFileSync(join(profileDir, RUNTIME_ARTIFACT_ATTESTATION_FILE), 'utf8'))
    if (isRecord(parsed) && typeof parsed.artifactSetDigest === 'string' && /^[a-f0-9]{64}$/u.test(parsed.artifactSetDigest)) {
      return parsed.artifactSetDigest
    }
  } catch { /* unreadable attestation degrades to a named refusal below */ }
  return undefined
}

/* -------------------------------------------------------------------------- */
/*  Prepare: predict → stage → seal. Touches nothing live.                    */
/* -------------------------------------------------------------------------- */

export type GenerationRemintPlan =
  | { readonly kind: 'covered' }
  | {
      readonly kind: 'staged'
      readonly generation: string
      readonly manifestSha256: string
      /** The staged, receipt-sealed generation directory (under stagingDir). */
      readonly stageDir: string
      /** The disposable transaction directory holding stageDir — removed on commit. */
      readonly transactionDir: string
      /** Present when the generation dir already exists sealed for this state —
       *  commit then only re-activates the pointer, no rename. */
      readonly alreadyPlaced: boolean
    }
  | { readonly kind: 'refused'; readonly code: string; readonly detail?: string }

export interface GenerationRemintDeps {
  readonly now?: () => string
  /** Test seam: replaces the T19 minter (specs never need real publications). */
  readonly minter?: (request: GenerationMatrixOverlayMintRequest) => Promise<GenerationMatrixOverlayMintResult>
}

export async function prepareGenerationRemint(input: {
  readonly paths: SagePaths
  /** The post-write patch bytes; undefined means the file will be absent. */
  readonly patchBytes: Buffer | undefined
}, deps: GenerationRemintDeps = {}): Promise<GenerationRemintPlan> {
  const { paths } = input
  const now = deps.now ?? (() => new Date().toISOString())
  const active = await readActiveProfile(paths)
  if (active === null) return { kind: 'refused', code: 'remint-no-active-profile' }
  const patchDigest = localPatchDigest(input.patchBytes)
  const generation = remintGenerationName(active.generation, patchDigest)
  if (!isProfileGenerationName(generation)) return { kind: 'refused', code: 'remint-name-invalid' }
  const placedDir = generationProfileDir(paths, generation)
  // The chain's base is the first non-remint ancestor: a remint of a remint inherits the
  // recorded base so a shipped-template move is still detectable at boot.
  const activeContext = readRemintContext({ paths, profile: active })
  const baseGeneration = activeContext.state === 'read' ? activeContext.context.baseGeneration : active.generation

  const artifactSetDigest = readArtifactSetDigest(active.profileDir)
  if (artifactSetDigest === undefined) return { kind: 'refused', code: 'remint-attestation-unavailable' }

  // Idempotent replay: the deterministic name already sits sealed for this exact state.
  // Anything occupying the name that cannot prove the matching context is a conflict —
  // never a crash and never an overwrite of unverifiable bytes.
  if (existsSync(placedDir)) {
    try {
      const placedManifestSha = sha256Hex(readFileSync(join(placedDir, PROFILE_MANIFEST_FILE)))
      const placedProfile: ActiveProfile = { ...active, generation, profileDir: placedDir, manifestSha256: placedManifestSha }
      const context = readRemintContext({ paths, profile: placedProfile })
      if (context.state === 'read' && context.context.localPatchSha256 === patchDigest) {
        return { kind: 'staged', generation, manifestSha256: placedManifestSha, stageDir: placedDir, transactionDir: dirname(placedDir), alreadyPlaced: true }
      }
    } catch { /* unverifiable occupant falls through to the named conflict below */ }
    return { kind: 'refused', code: 'remint-generation-conflict' }
  }

  const transaction = join(paths.stagingDir, `remint-${randomUUID()}`)
  const stageDir = join(transaction, generation)
  const patchPath = localPatchPath(paths)
  const injectedRead = (absolutePath: string): Buffer => {
    if (absolutePath === patchPath) {
      if (input.patchBytes === undefined) throw new Error('sage shell: local patch absent')
      return input.patchBytes
    }
    return readFileSync(absolutePath)
  }
  const minter = deps.minter
    ?? ((request: GenerationMatrixOverlayMintRequest) =>
      createGenerationMatrixOverlayMinter({ now, readFileBytes: injectedRead })(request))

  try {
    await mkdir(transaction, { recursive: true, mode: 0o700 })
    await cp(active.profileDir, stageDir, {
      recursive: true,
      errorOnExist: true,
      verbatimSymlinks: true,
      mode: fsConstants.COPYFILE_FICLONE,
    })
    const mint = await minter({
      profileDir: stageDir,
      generation,
      artifactSetDigest,
      paths,
    })
    if (mint.kind === 'skipped') {
      await rm(transaction, { recursive: true, force: true }).catch(() => undefined)
      if (mint.code === 'covered-by-shipped') return { kind: 'covered' }
      return { kind: 'refused', code: `remint-${mint.code}`, ...(mint.detail === undefined ? {} : { detail: mint.detail }) }
    }
    const context: RemintContext = { schemaVersion: 1, localPatchSha256: patchDigest, baseGeneration }
    await writeFile(join(stageDir, REMINT_CONTEXT_FILE), `${JSON.stringify(context, null, 2)}\n`, { mode: 0o600 })
    // Reseal: source rows verbatim minus the files this transaction owns, plus fresh rows
    // for the overlay and the context. A missing overlay surfaces as a stage failure.
    const rows = await resealedRows({ stageDir, sourceRows: readSourceReceiptRows(active.profileDir) })
    const manifestSha256 = await writeResealedManifest(stageDir, generation, rows)
    return { kind: 'staged', generation, manifestSha256, stageDir, transactionDir: transaction, alreadyPlaced: false }
  } catch (error) {
    await rm(transaction, { recursive: true, force: true }).catch(() => undefined)
    return {
      kind: 'refused',
      code: 'remint-stage-failed',
      detail: error instanceof Error ? error.message : String(error),
    }
  }
}

/** Activate a staged plan: rename into the generations dir (unless already placed), then
 *  flip the pointer — the commit point. The running host is untouched; the next boot reads
 *  the new generation. */
export async function commitGenerationRemint(input: {
  readonly paths: SagePaths
  readonly plan: Extract<GenerationRemintPlan, { kind: 'staged' }>
  readonly now?: () => string
}): Promise<ActiveProfile> {
  const { paths, plan } = input
  const now = input.now ?? (() => new Date().toISOString())
  try {
    if (!plan.alreadyPlaced) {
      const destination = generationProfileDir(paths, plan.generation)
      if (existsSync(destination)) throw new Error(`sage shell: remint generation already exists: ${plan.generation}`)
      await rename(plan.stageDir, destination)
      await rm(plan.transactionDir, { recursive: true, force: true })
    }
    await writeActivePointer(paths, {
      generation: plan.generation,
      manifestSha256: plan.manifestSha256,
      activatedAt: now(),
    })
    const active = await readActiveProfile(paths)
    if (active === null || active.generation !== plan.generation) {
      throw new Error('sage shell: remint activation did not produce the expected active profile')
    }
    return active
  } catch (error) {
    if (!plan.alreadyPlaced) await rm(plan.transactionDir, { recursive: true, force: true }).catch(() => undefined)
    throw error
  }
}

/** Discard a staged plan whose live write never happened. */
export async function discardGenerationRemint(plan: Extract<GenerationRemintPlan, { kind: 'staged' }>): Promise<void> {
  if (plan.alreadyPlaced) return
  await rm(plan.transactionDir, { recursive: true, force: true }).catch(() => undefined)
}

/* -------------------------------------------------------------------------- */
/*  Boot-side: pairing inspection + ensure                                     */
/* -------------------------------------------------------------------------- */

export type GenerationPairingState =
  | { readonly kind: 'no-profile' }
  | { readonly kind: 'unreadable' }
  /** Active generation is remint-lineage (context row present and seal-valid). */
  | { readonly kind: 'remint'; readonly sync: 'in-sync' | 'needs-remint'; readonly context: RemintContext }
  /** Active generation carries no context row (template, materialize, or plugin mint). */
  | { readonly kind: 'plain'; readonly needsRemint: boolean }

export async function inspectGenerationPairing(input: {
  readonly paths: SagePaths
}): Promise<GenerationPairingState> {
  // Pairing is a pointer+receipt question, not an activation: readActiveProfilePointer plus
  // the context reader's own manifest-seal check answer it without paying the full
  // 38k-row tree verification every boot. A generation corrupt outside the sealed rows
  // still fails honestly at host launch — pairing never hides that.
  const pointer = await readActiveProfilePointer(input.paths)
  if (pointer === null) return { kind: 'no-profile' }
  const profile: ActiveProfile = {
    generation: pointer.generation,
    profileDir: generationProfileDir(input.paths, pointer.generation),
    manifestSha256: pointer.manifestSha256,
    activatedAt: pointer.activatedAt,
  }
  const patchBytes = readLocalPatchBytes(input.paths)
  const patchDigest = localPatchDigest(patchBytes)
  const context = readRemintContext({ paths: input.paths, profile })
  // A broken seal means the generation's own receipt cannot vouch for its rows — fail closed:
  // no remint over unverifiable bytes, the existing profile stays and sends refuse honestly.
  if (context.state === 'broken') return { kind: 'unreadable' }
  if (context.state === 'read') {
    const sync = context.context.localPatchSha256 === patchDigest || patchBytes === undefined
      // Patch removed after a remint: the descriptor returns to the clean face the shipped
      // matrix covers — the stale overlay is inert, sends pair. Only a PRESENT patch can drift.
      ? 'in-sync' as const
      : 'needs-remint' as const
    return { kind: 'remint', sync, context: context.context }
  }
  return { kind: 'plain', needsRemint: patchBytes !== undefined }
}

export type EnsurePairingOutcome =
  | { readonly kind: 'in-sync' }
  | { readonly kind: 'not-needed' }
  | { readonly kind: 'reminted'; readonly generation: string }
  | { readonly kind: 'covered' }
  | { readonly kind: 'refused'; readonly code: string; readonly detail?: string }
  | { readonly kind: 'unreadable' }
  | { readonly kind: 'no-profile' }

/** Boot-time heal: re-remint when the active generation cannot vouch for the current patch
 *  bytes. Best-effort — a refusal keeps the existing profile and the named send refusal stays
 *  honest; boot never fails on pairing. */
export async function ensureGenerationPairing(input: {
  readonly paths: SagePaths
  readonly deps?: GenerationRemintDeps
}): Promise<EnsurePairingOutcome> {
  const state = await inspectGenerationPairing({ paths: input.paths })
  switch (state.kind) {
    case 'no-profile': return { kind: 'no-profile' }
    case 'unreadable': return { kind: 'unreadable' }
    case 'remint':
      if (state.sync === 'in-sync') return { kind: 'in-sync' }
      break
    case 'plain':
      if (!state.needsRemint) return { kind: 'not-needed' }
      break
  }
  const patchBytes = readLocalPatchBytes(input.paths)
  const plan = await prepareGenerationRemint({ paths: input.paths, patchBytes }, input.deps)
  if (plan.kind === 'covered') return { kind: 'covered' }
  if (plan.kind === 'refused') return { kind: 'refused', code: plan.code, ...(plan.detail === undefined ? {} : { detail: plan.detail }) }
  try {
    const active = await commitGenerationRemint({ paths: input.paths, plan, ...(input.deps?.now === undefined ? {} : { now: input.deps.now }) })
    return { kind: 'reminted', generation: active.generation }
  } catch (error) {
    return {
      kind: 'refused',
      code: 'remint-commit-failed',
      detail: error instanceof Error ? error.message : String(error),
    }
  }
}

/* -------------------------------------------------------------------------- */
/*  Write-path port: predict → caller writes → commit                          */
/* -------------------------------------------------------------------------- */

export type LocalPatchWriteOutcome =
  | { readonly kind: 'applied'; readonly generation: string | null }
  | { readonly kind: 'covered' }
  | { readonly kind: 'refused'; readonly code: string; readonly detail?: string }

/** The single seam local-patch writers call. `writePatch` performs the actual file mutation
 *  and reports success; it runs only after the remint plan is sealed (or coverage proven),
 *  and the pointer activates immediately after. A writePatch failure discards the stage. */
export async function applyLocalPatchRemint(input: {
  readonly paths: SagePaths
  readonly patchBytes: Buffer | undefined
  readonly writePatch: () => boolean
}, deps: GenerationRemintDeps = {}): Promise<LocalPatchWriteOutcome> {
  const plan = await prepareGenerationRemint({ paths: input.paths, patchBytes: input.patchBytes }, deps)
  if (plan.kind === 'refused') return { kind: 'refused', code: plan.code, ...(plan.detail === undefined ? {} : { detail: plan.detail }) }
  if (plan.kind === 'covered') {
    return input.writePatch() ? { kind: 'covered' } : { kind: 'refused', code: 'remint-patch-write-failed' }
  }
  if (!input.writePatch()) {
    await discardGenerationRemint(plan)
    return { kind: 'refused', code: 'remint-patch-write-failed' }
  }
  try {
    const active = await commitGenerationRemint({
      paths: input.paths,
      plan,
      ...(deps.now === undefined ? {} : { now: deps.now }),
    })
    return { kind: 'applied', generation: active.generation }
  } catch (error) {
    return {
      kind: 'refused',
      code: 'remint-commit-failed',
      detail: error instanceof Error ? error.message : String(error),
    }
  }
}

/* -------------------------------------------------------------------------- */
/*  Boot reconcile: template-install guard + pairing ensure                    */
/* -------------------------------------------------------------------------- */

/** The boot sequence's generation-facing half, kept out of `main/index.ts` for the
 *  line budget: in packaged lineage a remint generation whose base still matches the
 *  shipped template must NOT be "upgraded" back to it (D3); every lineage then gets
 *  one `ensureGenerationPairing` pass to heal residual patch drift. Best-effort —
 *  refusals surface through `write`, boot itself never fails on pairing. */
export async function reconcileGenerationPairingAtBoot(input: {
  readonly paths: SagePaths
  readonly templateRoot: string
  readonly packaged: boolean
  readonly write?: (line: string) => void
}): Promise<void> {
  const write = input.write ?? (() => undefined)
  if (input.packaged) {
    const pairing = await inspectGenerationPairing({ paths: input.paths })
    const templateMoved = pairing.kind === 'remint'
      && pairing.context.baseGeneration !== (await readTemplateManifest(input.templateRoot)).generation
    if (pairing.kind !== 'remint' || templateMoved) {
      const profile = await installBundledProfileTemplate({
        paths: input.paths,
        templateRoot: input.templateRoot,
      })
      write(`sage shell: bundled profile ${profile.state}\n`)
    }
  }
  const ensured = await ensureGenerationPairing({ paths: input.paths })
  if (ensured.kind === 'reminted') {
    write(`sage shell: generation reminted for local patch (${ensured.generation})\n`)
  } else if (ensured.kind === 'refused') {
    write(`sage shell: generation pairing refused (${ensured.code})\n`)
  }
}
