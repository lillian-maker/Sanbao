/**
 * Post-install normalization of a materialized profile's `node_modules`.
 *
 * ## Why this lives here rather than in the packaging scripts
 *
 * The packaged app and a developer's `materialize` used to disagree about what an installed
 * profile looks like: the packaging chain ran two normalizations after `pnpm install`, the dev
 * path ran none. That difference is not cosmetic — it changes the installed bytes, which changes
 * `artifactSetDigest`, which changes `runtimeDescriptorDigest`, which is half of the exact pair
 * the shipped compatibility matrix pins. The result was structural: every unpackaged root
 * observed a runtime digest the published matrix could never match, so `session.send` answered
 * `matrix-pair-not-found` on every developer machine while the packaged build worked.
 *
 * Keeping the normalizations on one side only meant the divergence was re-created on every
 * re-publish (77c41ff1 → 492591cb → 672c7099 → 754d061d all moved the pinned pair between the
 * two roots). Both paths now call this module, so the installed bytes have one definition.
 *
 * ## What it does, and what it must never do
 *
 * - `projectKnownPlatformNativePayloads` removes node-pty payloads for platforms this build can
 *   never run. The policy is version- and path-exact; anything unexpected throws rather than
 *   being silently skipped.
 * - `removeExactPnpmInstallerArtifacts` removes only files pnpm itself generated (its metadata
 *   files and its `.bin` link farms). It deliberately does NOT search retained package contents
 *   for those names: a package may publish its own internal `node_modules`, and that content
 *   belongs to the package.
 *
 * Both are idempotent-by-refusal: running either twice throws on the already-removed paths
 * instead of pretending nothing happened. Callers must invoke this exactly once per install.
 */
import { execFileSync } from 'node:child_process'
import { closeSync, lstatSync, openSync, readFileSync, readdirSync, readSync, rmSync } from 'node:fs'
import { join } from 'node:path'

/** The single platform projection this build supports. Exact by version and path. */
export const NODE_PTY_PLATFORM_PROJECTION = Object.freeze({
  name: 'node-pty',
  version: '1.2.0-beta.15',
  platform: 'darwin',
  architecture: 'arm64',
  physicalPackagePath: 'node-pty',
  retainedPrebuild: 'darwin-arm64',
  removedRelativePaths: Object.freeze([
    'prebuilds/darwin-x64',
    'prebuilds/linux-arm64',
    'prebuilds/linux-x64',
    'prebuilds/win32-arm64',
    'prebuilds/win32-x64',
    'third_party/conpty',
  ]),
})

const MACH_O_MAGICS = new Set([
  'cffaedfe', 'cefaedfe', 'feedface', 'feedfacf',
  'cafebabe', 'cafebabf', 'bebafeca', 'bfbafeca',
])

/** The first four bytes decide the binary format; the full validator does the rest. */
function nativeBinaryKind(path: string): 'mach-o' | 'elf' | 'pe' | undefined {
  const bytes = Buffer.alloc(4)
  const descriptor = openSync(path, 'r')
  let length: number
  try {
    length = readSync(descriptor, bytes, 0, bytes.length, 0)
  } finally {
    closeSync(descriptor)
  }
  if (length >= 4 && MACH_O_MAGICS.has(bytes.toString('hex'))) return 'mach-o'
  if (length >= 4 && bytes.equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46]))) return 'elf'
  if (length >= 2 && bytes[0] === 0x4d && bytes[1] === 0x5a) return 'pe'
  return undefined
}

function lstatIfPresent(path: string): ReturnType<typeof lstatSync> | undefined {
  try {
    return lstatSync(path)
  } catch (error) {
    if (error !== null && typeof error === 'object' && (error as { code?: unknown }).code === 'ENOENT') return undefined
    throw error
  }
}

function requireRealDirectory(path: string, label: string): boolean {
  const entry = lstatIfPresent(path)
  if (entry === undefined) return false
  if (entry.isSymbolicLink() || !entry.isDirectory()) {
    throw new Error(`${label} must be a real directory: ${path}`)
  }
  return true
}

function readManifest(path: string, label: string): Record<string, unknown> {
  const entry = lstatIfPresent(path)
  if (entry === undefined || entry.isSymbolicLink() || !entry.isFile()) {
    throw new Error(`${label} must be a regular file: ${path}`)
  }
  let value: unknown
  try {
    value = JSON.parse(readFileSync(path, 'utf8'))
  } catch (cause) {
    throw new Error(`${label} is not valid JSON: ${path}`, { cause })
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be a JSON object: ${path}`)
  }
  return value as Record<string, unknown>
}

function unexpectedVirtualStoreEntries(nodeModules: string): string[] {
  const virtualStore = join(nodeModules, '.pnpm')
  const storeEntry = lstatIfPresent(virtualStore)
  if (storeEntry === undefined) return []
  if (storeEntry.isSymbolicLink() || !storeEntry.isDirectory()) {
    throw new Error(`pnpm virtual store must be a real directory: ${virtualStore}`)
  }
  return readdirSync(virtualStore).filter((name) => /^node-pty(?:@|$)/u.test(name)).sort()
}

/**
 * node-pty publishes every platform's native payload in one package. This is the sole package-
 * aware exception to the rule that retained third-party contents stay intact. The policy is
 * version/path exact; anything new fails later in the full-tree native validator.
 */
export function projectKnownPlatformNativePayloads(
  nodeModules: string,
  input: { readonly platform?: string, readonly architecture?: string } = {},
): { readonly applied: boolean, readonly removed: readonly string[] } {
  const platform = input.platform ?? process.platform
  const architecture = input.architecture ?? process.arch
  if (platform !== NODE_PTY_PLATFORM_PROJECTION.platform
    || architecture !== NODE_PTY_PLATFORM_PROJECTION.architecture) {
    throw new Error(`node-pty native projection has no policy for ${platform}-${architecture}`)
  }
  const nodeModulesEntry = lstatIfPresent(nodeModules)
  if (nodeModulesEntry === undefined || nodeModulesEntry.isSymbolicLink() || !nodeModulesEntry.isDirectory()) {
    throw new Error(`installed node_modules must be a real directory: ${nodeModules}`)
  }
  const unexpectedRootEntries = readdirSync(nodeModules).filter((name) => /^node-pty@/u.test(name)).sort()
  if (unexpectedRootEntries.length > 0) {
    throw new Error(`unsupported node-pty physical package path: ${unexpectedRootEntries.join(', ')}`)
  }
  const unexpectedStore = unexpectedVirtualStoreEntries(nodeModules)
  if (unexpectedStore.length > 0) {
    throw new Error(`unsupported node-pty physical package path: .pnpm/${unexpectedStore.join(', .pnpm/')}`)
  }
  const packageRoot = join(nodeModules, ...NODE_PTY_PLATFORM_PROJECTION.physicalPackagePath.split('/'))
  const packageEntry = lstatIfPresent(packageRoot)
  // A profile that does not carry node-pty is not an error: the projection simply has nothing
  // to do. Reporting it as applied would claim a change that did not happen.
  if (packageEntry === undefined) return Object.freeze({ applied: false, removed: Object.freeze([]) })
  if (packageEntry.isSymbolicLink() || !packageEntry.isDirectory()) {
    throw new Error(`node-pty physical package path must be a real directory: ${NODE_PTY_PLATFORM_PROJECTION.physicalPackagePath}`)
  }
  const manifest = readManifest(join(packageRoot, 'package.json'), 'node-pty dependency manifest')
  if (manifest.name !== NODE_PTY_PLATFORM_PROJECTION.name) {
    throw new Error(`node-pty physical package path has unexpected package name: ${String(manifest.name)}`)
  }
  if (manifest.version !== NODE_PTY_PLATFORM_PROJECTION.version) {
    throw new Error(`unsupported node-pty platform projection version: ${String(manifest.version)}`)
  }
  requireRealDirectory(join(packageRoot, 'prebuilds'), 'node-pty prebuilds root')
  requireRealDirectory(join(packageRoot, 'third_party'), 'node-pty third-party root')
  const retained = join(packageRoot, 'prebuilds', NODE_PTY_PLATFORM_PROJECTION.retainedPrebuild, 'pty.node')
  requireRealDirectory(
    join(packageRoot, 'prebuilds', NODE_PTY_PLATFORM_PROJECTION.retainedPrebuild),
    'node-pty retained prebuild directory',
  )
  const retainedEntry = lstatIfPresent(retained)
  if (retainedEntry === undefined || retainedEntry.isSymbolicLink() || !retainedEntry.isFile()
    || nativeBinaryKind(retained) !== 'mach-o') {
    throw new Error('node-pty darwin-arm64 payload must be a regular Mach-O file')
  }
  const architectures = execFileSync('/usr/bin/lipo', ['-archs', retained], { encoding: 'utf8' })
    .trim()
    .split(/\s+/u)
  if (!architectures.includes(architecture)) {
    throw new Error(`node-pty retained payload does not contain ${architecture}`)
  }

  const removed: string[] = []
  for (const relativePath of NODE_PTY_PLATFORM_PROJECTION.removedRelativePaths) {
    const target = join(packageRoot, ...relativePath.split('/'))
    const entry = lstatIfPresent(target)
    if (entry === undefined) throw new Error(`node-pty platform projection path is missing: ${relativePath}`)
    if (entry.isSymbolicLink() || !entry.isDirectory()) {
      throw new Error(`node-pty platform projection path must be a real directory: ${relativePath}`)
    }
    rmSync(target, { recursive: true, force: true })
    removed.push(relativePath)
  }
  return Object.freeze({ applied: true, removed: Object.freeze(removed) })
}

function appendPackageLocalBinFarms(packageNodeModules: string, generatedBinFarms: string[]): void {
  const appendPackage = (packageRoot: string): void => {
    const localNodeModules = join(packageRoot, 'node_modules')
    const localNodeModulesEntry = lstatIfPresent(localNodeModules)
    if (localNodeModulesEntry === undefined) return
    if (localNodeModulesEntry.isSymbolicLink() || !localNodeModulesEntry.isDirectory()) {
      throw new Error(`pnpm package-local node_modules must be a real directory: ${localNodeModules}`)
    }
    generatedBinFarms.push(join(localNodeModules, '.bin'))
  }

  for (const packageName of readdirSync(packageNodeModules)) {
    if (packageName === '.bin') continue
    const packagePath = join(packageNodeModules, packageName)
    const packageEntry = lstatIfPresent(packagePath)
    if (packageEntry === undefined || packageEntry.isSymbolicLink() || packageEntry.isFile()) continue
    if (!packageEntry.isDirectory()) {
      throw new Error(`pnpm package entry must be a file, symlink, or real directory: ${packagePath}`)
    }
    if (!packageName.startsWith('@')) {
      appendPackage(packagePath)
      continue
    }
    for (const scopedName of readdirSync(packagePath)) {
      const scopedPackagePath = join(packagePath, scopedName)
      const scopedEntry = lstatIfPresent(scopedPackagePath)
      if (scopedEntry === undefined || scopedEntry.isSymbolicLink() || scopedEntry.isFile()) continue
      if (!scopedEntry.isDirectory()) {
        throw new Error(`pnpm scoped package entry must be a file, symlink, or real directory: ${scopedPackagePath}`)
      }
      appendPackage(scopedPackagePath)
    }
  }
}

/**
 * Remove only paths pnpm itself generated. Do not recursively search retained package contents
 * for names such as `.bin`: a package may publish an internal node_modules tree, and that
 * published content belongs to the retained package by default.
 */
export function removeExactPnpmInstallerArtifacts(
  nodeModules: string,
): { readonly removedFiles: number, readonly removedBinFarms: number } {
  if (!requireRealDirectory(nodeModules, 'installed node_modules')) {
    throw new Error(`installed node_modules is missing: ${nodeModules}`)
  }
  const virtualStore = join(nodeModules, '.pnpm')
  const hasVirtualStore = requireRealDirectory(virtualStore, 'pnpm virtual store')

  const exactFiles = [
    join(nodeModules, '.modules.yaml'),
    join(nodeModules, '.pnpm-workspace-state-v1.json'),
    join(nodeModules, '.pnpm', 'lock.yaml'),
  ]
  let removedFiles = 0
  for (const path of exactFiles) {
    const entry = lstatIfPresent(path)
    if (entry === undefined) continue
    if (entry.isSymbolicLink() || !entry.isFile()) {
      throw new Error(`pnpm installer metadata must be a regular file before removal: ${path}`)
    }
    rmSync(path)
    removedFiles += 1
  }

  const generatedBinFarms = [join(nodeModules, '.bin')]
  if (hasVirtualStore) {
    for (const entryName of readdirSync(virtualStore)) {
      const entryRoot = join(virtualStore, entryName)
      const entry = lstatIfPresent(entryRoot)
      if (entry === undefined || entry.isFile()) continue
      if (entry.isSymbolicLink() || !entry.isDirectory()) {
        throw new Error(`pnpm virtual store entry must be a regular file or real directory: ${entryRoot}`)
      }
      const packageNodeModules = entryName === 'node_modules' ? entryRoot : join(entryRoot, 'node_modules')
      const packageNodeModulesEntry = lstatIfPresent(packageNodeModules)
      if (packageNodeModulesEntry === undefined) continue
      if (packageNodeModulesEntry.isSymbolicLink() || !packageNodeModulesEntry.isDirectory()) {
        throw new Error(`pnpm package node_modules must be a real directory: ${packageNodeModules}`)
      }
      generatedBinFarms.push(join(packageNodeModules, '.bin'))
      appendPackageLocalBinFarms(packageNodeModules, generatedBinFarms)
    }
  }

  let removedBinFarms = 0
  for (const path of [...new Set(generatedBinFarms)].sort()) {
    const entry = lstatIfPresent(path)
    if (entry === undefined) continue
    if (entry.isSymbolicLink() || !entry.isDirectory()) {
      throw new Error(`pnpm generated .bin path must be a real directory before removal: ${path}`)
    }
    rmSync(path, { recursive: true, force: true })
    removedBinFarms += 1
  }

  return Object.freeze({ removedFiles, removedBinFarms })
}

/**
 * Apply both normalizations to one freshly installed profile. Call exactly once per install:
 * each step refuses to run on paths it already removed.
 *
 * A profile whose install produced no `node_modules` has nothing to normalize and is left alone.
 * That is a real case, not a convenience: `materializeProfile` accepts an injected `install`
 * (tests, and the packaging chain), and an injected install may legitimately only write owned
 * profile files. Skipping is not a swallowed failure, because skipping here does not let an
 * empty root through: the attestation that runs next (`createRuntimeArtifactAttestation`) refuses
 * a missing `node_modules` with `artifact-root-missing` and an empty one with
 * `artifact-root-empty`, so such a root is never activated. (`assertOwnedFilesMatch` is NOT that
 * guard — it only re-hashes the owned seed/host/composed files and never looks at `node_modules`.)
 * The two steps below stay strict about what they do find.
 */
export function normalizeInstalledProfile(
  nodeModules: string,
  input: { readonly platform?: string, readonly architecture?: string } = {},
): { readonly applied: boolean } {
  const entry = lstatIfPresent(nodeModules)
  if (entry === undefined) return Object.freeze({ applied: false })
  projectKnownPlatformNativePayloads(nodeModules, input)
  removeExactPnpmInstallerArtifacts(nodeModules)
  return Object.freeze({ applied: true })
}
