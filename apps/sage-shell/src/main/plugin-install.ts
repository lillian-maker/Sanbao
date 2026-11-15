/** T17 (ADR-0486): the generational plugin-install pipeline — the only honest answer to
 *  "install a plugin" inside a receipt-sealed profile (ADR-0479 D3).
 *
 *  A market install request is modeled as a NEW GENERATION INPUT, never a runtime change:
 *
 *    1. admit — packaged roots, duplicates (ledger + seed manifest), declared peer
 *       incompatibility and a busy pipeline are named refusals, not crashes;
 *    2. commit inputs — the install entry lands in `<root>/plugin-installs.json` and the
 *       mount row lands in `cordis.local.patch.yml` BEFORE the transaction runs, so an
 *       interrupted install still reads as intent (the loader reports the missing package
 *       rather than a silently inert dep);
 *    3. transact — `materializeProfile` rebuilds the generation from seed + the whole
 *       ledger through `applyInputs`; attestation and the receipt seal whatever resolves;
 *    4. settle — success flips the active pointer and answers `installed` with
 *       `restartRequired: true` (the running host stays on the previous generation until
 *       relaunch — an install can NEVER be live in the same boot); failure removes the
 *       mount row and the ledger entry it wrote and answers the pipeline stage's own
 *       named code (`incompatible-version`, `plugin-resolve-failed`, …).
 *
 *  Ordering note: the mount row deliberately lands before the transaction — it is the
 *  rollback-friendly write, while the activated generation is the point of no return. */

import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, open, readFile, rename, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { writeExtensionsCategoryLayer } from './extensions.js'
import { dshPeerOk } from './dsh-peer-compat.js'
import type { PluginInstallEntryView, PluginInstallJobView } from '../appservice/contracts.js'
import {
  LOCAL_PATCH_FILE,
  readActiveProfile,
  type SagePaths,
} from '../profile/paths.js'
import { materializeProfile, type MaterializedProfile, type MaterializeProfileInput } from '../profile/materialize.js'
import {
  PluginInstallError,
  createPluginApplyInputs,
  readPluginInstallLedger,
  writePluginInstallLedger,
  type PluginInstallEntry,
} from '../profile/plugin-generation-inputs.js'

export const PLUGIN_MOUNT_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/u
/** Mount-row namespaces owned by other writers in the same patch file. */
const RESERVED_MOUNT_ID_PREFIXES = ['mcp-client-'] as const

export type PluginInstallJobPhase = 'running' | 'installed' | 'failed'

/** The wire shapes live in contracts.ts — one fact, one home. The contract's
 *  PluginInstallEntryView is structurally a PluginInstallEntry plus the fold verdict
 *  (`installed` = the dependency verifies inside the ACTIVE generation's manifest;
 *  `staged` = ledger intent not yet proven) and the mount-row declaration fact. */
export type { PluginInstallEntryView, PluginInstallJobView }

export type PluginInstallStatus =
  | { readonly state: 'read', readonly job: PluginInstallJobView | null, readonly installs: readonly PluginInstallEntryView[] }
  | { readonly state: 'unavailable', readonly code: string }

export type PluginInstallWriteOutcome =
  | { readonly state: 'accepted', readonly job: PluginInstallJobView }
  | { readonly state: 'refused' | 'unavailable', readonly code: string }

export interface PluginInstallRequest {
  readonly name: string
  readonly spec: string
  readonly mountId: string
  readonly peerRange?: string | null
}

export interface PluginInstallStoreDeps {
  readonly paths: SagePaths
  /** Packaged boots install from the signed bundled template — there is no seed and no
   *  pnpm, so generation transactions are dev-lineage only. */
  readonly packaged: boolean
  readonly seedDir: string
  readonly shellRoot: string
  readonly repoRoot?: string
  readonly now: () => string
  /** The generation transaction; injectable so specs never spawn pnpm. */
  readonly materialize?: (input: MaterializeProfileInput) => Promise<MaterializedProfile>
  /** Compares a fresh artifact-set digest to the shipped compatibility recording —
   *  absent when the repo publications are unreachable (e.g. packaged lineage). */
  readonly pairDriftOf?: (artifactSetDigest: string) => boolean | undefined
  /** T19 (ADR-0490): forwarded verbatim into the generation transaction so the staged
   *  generation can mint its own compatibility overlay before the receipt seals. Absent
   *  (packaged lineage, specs) keeps shipped-only pairing — exactly the old behavior. */
  readonly mintCompatibilityOverlay?: MaterializeProfileInput['mintCompatibilityOverlay']
}

const NAME_PATTERN = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]{0,213}$/u
const SPEC_PATTERN = /^[A-Za-z0-9._~^<>=*@/+:#|-]{1,512}$/u
const NUL = String.fromCharCode(0)

function isRecordValue(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** A card sends the registry `installSpec` verbatim; a bare name is the `latest` tag. */
function normalizeSpec(name: string, spec: string): string | null {
  if (typeof spec !== 'string' || spec.trim() !== spec || spec === '' || spec.length > 512 || spec.includes(NUL)) return null
  if (spec === name || spec === '*' || spec === 'latest') return 'latest'
  if (!SPEC_PATTERN.test(spec)) return null
  return spec
}

function validName(name: unknown): name is string {
  return typeof name === 'string' && NAME_PATTERN.test(name)
}

function validMountId(mountId: unknown): mountId is string {
  return typeof mountId === 'string' && PLUGIN_MOUNT_ID_PATTERN.test(mountId)
    && !RESERVED_MOUNT_ID_PREFIXES.some((prefix) => mountId.startsWith(prefix))
}

/** Read one row array from the local patch layer (same JSON-row semantics as mcp.ts). */
async function readLocalPatchRows(root: string): Promise<readonly unknown[] | null> {
  const file = join(root, LOCAL_PATCH_FILE)
  if (!existsSync(file)) return []
  try {
    const bytes = await readFile(file)
    const content = bytes.toString('utf8')
    if (!Buffer.from(content, 'utf8').equals(bytes)) return null
    const stripped = content.split('\n').map((line) => line.trim())
      .filter((line) => line !== '' && !line.startsWith('#')).join('')
    if (stripped === '' || stripped === '[]') return []
    const parsed: unknown = JSON.parse(stripped)
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

function declaredIdsOf(element: unknown): readonly string[] {
  const candidates = isRecordValue(element) && Object.hasOwn(element, 'insert') && Array.isArray(element.insert)
    ? element.insert : [element]
  const ids: string[] = []
  for (const candidate of candidates) {
    if (!isRecordValue(candidate) || typeof candidate.id !== 'string') return []
    ids.push(candidate.id)
  }
  return ids
}

async function writeLocalPatchRows(root: string, rows: readonly unknown[]): Promise<boolean> {
  const file = join(root, LOCAL_PATCH_FILE)
  const temporary = `${file}.${randomUUID()}.tmp`
  let handle: Awaited<ReturnType<typeof open>> | undefined
  try {
    await mkdir(dirname(file), { recursive: true, mode: 0o700 })
    handle = await open(temporary, 'wx', 0o600)
    await handle.writeFile(JSON.stringify(rows, null, 2))
    await handle.sync()
    await handle.close()
    handle = undefined
    await rename(temporary, file)
    return true
  } catch {
    return false
  } finally {
    await handle?.close()
    await rm(temporary, { force: true })
  }
}

/** Drop exactly the row this store wrote — one `insert` row whose only declared member
 *  carries our mountId and package name; anything else in the file is preserved verbatim. */
async function removePluginMountRow(root: string, mountId: string, name: string): Promise<boolean> {
  const rows = await readLocalPatchRows(root)
  if (rows === null) return false
  const next = rows.filter((element) => {
    if (!isRecordValue(element) || !Array.isArray(element.insert) || element.insert.length !== 1) return true
    const row = element.insert[0]
    if (!isRecordValue(row)) return true
    return !(row.id === mountId && row.name === name && Object.keys(row).every((key) => ['id', 'name'].includes(key)))
  })
  return writeLocalPatchRows(root, next)
}

async function readSeedDependencyNames(seedDir: string): Promise<ReadonlySet<string> | null> {
  try {
    const manifest: unknown = JSON.parse(await readFile(join(seedDir, 'package.json'), 'utf8'))
    if (!isRecordValue(manifest) || !isRecordValue(manifest.dependencies)) return null
    return new Set(Object.keys(manifest.dependencies))
  } catch {
    return null
  }
}

/** The dependency keys the ACTIVE generation's manifest declares; null when it cannot
 *  be proven (no active profile, drift, unreadable manifest) — proof beats optimism. */
async function readActiveDependencyNames(paths: SagePaths): Promise<ReadonlySet<string> | null> {
  try {
    const active = await readActiveProfile(paths)
    if (active === null) return null
    const manifest: unknown = JSON.parse(await readFile(join(active.profileDir, 'package.json'), 'utf8'))
    if (!isRecordValue(manifest) || !isRecordValue(manifest.dependencies)) return null
    return new Set(Object.keys(manifest.dependencies))
  } catch {
    return null
  }
}

export function createPluginInstallStore(deps: PluginInstallStoreDeps) {
  const materialize = deps.materialize ?? materializeProfile
  const now = deps.now
  const root = deps.paths.root
  /** At most one generation transaction runs: a second request is a named refusal. */
  let job: PluginInstallJobView | null = null

  const rollback = async (entry: PluginInstallEntry, ledgerBefore: readonly PluginInstallEntry[]): Promise<void> => {
    await removePluginMountRow(root, entry.mountId, entry.name)
    await writePluginInstallLedger(root, ledgerBefore)
  }

  const settle = (patch: Partial<PluginInstallJobView> & Pick<PluginInstallJobView, 'phase'>): void => {
    if (job === null) return
    job = { ...job, ...patch, finishedAt: now() }
  }

  const runGeneration = async (entry: PluginInstallEntry, ledgerBefore: readonly PluginInstallEntry[]): Promise<void> => {
    try {
      // The generation is built from the WHOLE ledger at materialize time — an install
      // never drops a sibling's plugin.
      const ledger = await readPluginInstallLedger(root)
      if (ledger.state !== 'read') throw new PluginInstallError('plugin-ledger-unreadable', 'install ledger unreadable during transaction')
      const dependencies = Object.fromEntries(ledger.entries.map((row) => [row.name, row.spec]))
      const profile = await materialize({
        seedDir: deps.seedDir,
        shellRoot: deps.shellRoot,
        paths: deps.paths,
        ...(deps.repoRoot === undefined ? {} : { repoRoot: deps.repoRoot }),
        applyInputs: createPluginApplyInputs(dependencies),
        ...(deps.mintCompatibilityOverlay === undefined
          ? {}
          : { mintCompatibilityOverlay: deps.mintCompatibilityOverlay }),
      })
      const pairDrift = deps.pairDriftOf?.(profile.artifactSetDigest) ?? null
      settle({
        phase: 'installed', generation: profile.generation, code: null, detail: null,
        artifactSetDigest: profile.artifactSetDigest, pairDrift,
      })
    } catch (error) {
      const code = error instanceof PluginInstallError ? error.code : 'materialize-failed'
      const detail = error instanceof Error ? error.message.slice(0, 512) : String(error).slice(0, 512)
      await rollback(entry, ledgerBefore)
      settle({ phase: 'failed', code, detail })
    }
  }

  return {
    async install(request: PluginInstallRequest): Promise<PluginInstallWriteOutcome> {
      if (deps.packaged) return { state: 'refused', code: 'plugin-install-packaged-unsupported' }
      if (job?.phase === 'running') return { state: 'refused', code: 'plugin-install-busy' }
      if (!validName(request.name) || !validMountId(request.mountId)) {
        return { state: 'refused', code: 'plugin-input-invalid' }
      }
      const spec = normalizeSpec(request.name, request.spec)
      if (spec === null) return { state: 'refused', code: 'plugin-input-invalid' }
      if (typeof request.peerRange === 'string' && request.peerRange.trim() !== ''
        && dshPeerOk(request.peerRange) === 'incompatible') {
        return { state: 'refused', code: 'incompatible-version' }
      }
      const ledger = await readPluginInstallLedger(root)
      if (ledger.state !== 'read') return { state: 'unavailable', code: 'plugin-ledger-unreadable' }
      if (ledger.entries.some((row) => row.name === request.name || row.mountId === request.mountId)) {
        return { state: 'refused', code: 'already-installed' }
      }
      const seedNames = await readSeedDependencyNames(deps.seedDir)
      if (seedNames !== null && seedNames.has(request.name)) {
        return { state: 'refused', code: 'already-installed' }
      }
      const entry: PluginInstallEntry = { name: request.name, spec, mountId: request.mountId, requestedAt: now() }
      // Commit the durable inputs BEFORE the transaction (see the header ordering note).
      if (!await writePluginInstallLedger(root, [...ledger.entries, entry])) {
        return { state: 'unavailable', code: 'plugin-ledger-write-failed' }
      }
      if (!writeExtensionsCategoryLayer(deps.paths, 'plugins', [{ id: entry.mountId, name: entry.name }])) {
        await writePluginInstallLedger(root, ledger.entries)
        return { state: 'unavailable', code: 'plugin-mount-write-failed' }
      }
      job = {
        id: randomUUID(), name: entry.name, spec: entry.spec, mountId: entry.mountId,
        phase: 'running', startedAt: now(), finishedAt: null, generation: null, code: null,
        detail: null, artifactSetDigest: null, pairDrift: null,
      }
      void runGeneration(entry, ledger.entries)
      return { state: 'accepted', job }
    },

    async status(): Promise<PluginInstallStatus> {
      const ledger = await readPluginInstallLedger(root)
      if (ledger.state !== 'read') return { state: 'unavailable', code: 'plugin-ledger-unreadable' }
      const [activeNames, patchRows] = await Promise.all([
        readActiveDependencyNames(deps.paths),
        readLocalPatchRows(root),
      ])
      const declaredIds = new Set((patchRows ?? []).flatMap((row) => declaredIdsOf(row)))
      return {
        state: 'read',
        job,
        installs: ledger.entries.map((entry) => ({
          ...entry,
          state: activeNames !== null && activeNames.has(entry.name) ? 'installed' as const : 'staged' as const,
          mountDeclared: declaredIds.has(entry.mountId),
        })),
      }
    },
  }
}
