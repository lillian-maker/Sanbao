import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildDmgWindowStore, writeDmgWindowLayout } from '../scripts/dmg-window-layout.mjs'
import { ownedPackagingRoots, safeOutputPath, signingReceiptSchemaFor, signingTimestampFor } from '../scripts/lib.mjs'
import { inspectVolumeRoot, validateMountEvidence } from '../scripts/verify-dmg-volume.mjs'
import { writeDmgReceipt } from '../scripts/write-dmg-receipt.mjs'

const packagingRoot = fileURLToPath(new URL('../', import.meta.url))
const stagingRoot = join(packagingRoot, 'staging')
mkdirSync(stagingRoot, { recursive: true })
const temporaryRoot = mkdtempSync(join(stagingRoot, '.dmg-contract-test.'))

const config = JSON.parse(readFileSync(join(packagingRoot, 'product.json'), 'utf8'))

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 })
}

function manifest(phase, treeSha256) {
  return {
    schemaVersion: 1,
    phase,
    product: config.productName,
    bundleId: config.bundleId,
    version: config.version,
    build: config.build,
    architecture: config.arch,
    distribution: config.distribution,
    artifact: {
      type: 'directory',
      name: 'Sage.app',
      treeSha256,
      entries: [],
    },
  }
}

try {
  const mountpoint = join(temporaryRoot, 'mounted-volume')
  const app = join(mountpoint, 'Sage.app')
  mkdirSync(join(app, 'Contents'), { recursive: true })
  writeFileSync(join(app, 'Contents', 'fixture.txt'), 'signed fixture bytes\n')
  symlinkSync('/Applications', join(mountpoint, 'Applications'))

  // ADR-0492: a freshly built volume without the window layout is refused by the build verifier.
  assert.throws(
    () => inspectVolumeRoot(mountpoint, config.dmg.volumeName),
    /missing the v3 window layout entries/u,
  )
  writeDmgWindowLayout({ payload: mountpoint, volumeName: config.dmg.volumeName })

  const inventory = inspectVolumeRoot(mountpoint, config.dmg.volumeName)
  assert.equal(inventory.schemaVersion, 'sage.dmg-volume-inventory.v3')
  assert.equal(inventory.readOnly, true)
  assert.deepEqual(inventory.entries.map(entry => entry.path), ['.DS_Store', '.background', '打开 Sage 前请阅读.txt', 'Applications', 'Sage.app'])
  assert.deepEqual(inventory.entries.map(entry => entry.mode), ['644', '755', '644', inventory.entries[3].mode, '755'])
  assert.match(inventory.entries[4].treeSha256, /^[a-f0-9]{64}$/u)

  // The layout entries are exact: a store built for another volume name, an edited picture, or
  // a second file beside the picture each fail closed.
  const storePath = join(mountpoint, '.DS_Store')
  writeFileSync(storePath, buildDmgWindowStore({ volumeName: 'Sage 0.0.0 Internal' }))
  assert.throws(
    () => inspectVolumeRoot(mountpoint, config.dmg.volumeName),
    /not the window layout computed for this volume name/u,
  )
  writeFileSync(storePath, buildDmgWindowStore({ volumeName: config.dmg.volumeName }))
  const picturePath = join(mountpoint, '.background', 'background.png')
  const picture = readFileSync(picturePath)
  writeFileSync(picturePath, Buffer.concat([picture, Buffer.from([0])]))
  assert.throws(
    () => inspectVolumeRoot(mountpoint, config.dmg.volumeName),
    /differs from the committed/u,
  )
  writeFileSync(picturePath, picture)
  writeFileSync(join(mountpoint, '.background', 'extra.txt'), 'not allowed')
  assert.throws(
    () => inspectVolumeRoot(mountpoint, config.dmg.volumeName),
    /must contain exactly background\.png/u,
  )
  rmSync(join(mountpoint, '.background', 'extra.txt'))

  // The guide file is part of the exact layout: an edited guide fails closed too.
  const guidePath = join(mountpoint, '打开 Sage 前请阅读.txt')
  const guide = readFileSync(guidePath)
  writeFileSync(guidePath, Buffer.concat([guide, Buffer.from([0])]))
  assert.throws(
    () => inspectVolumeRoot(mountpoint, config.dmg.volumeName),
    /guide file differs from the committed/u,
  )
  writeFileSync(guidePath, guide)

  assert.deepEqual(inspectVolumeRoot(mountpoint, config.dmg.volumeName), inventory)
  assert.equal(
    inventory.treeSha256,
    createHash('sha256').update(JSON.stringify(inventory.entries)).digest('hex'),
  )

  writeFileSync(join(mountpoint, 'unexpected.txt'), 'not allowed')
  assert.throws(
    () => inspectVolumeRoot(mountpoint, config.dmg.volumeName),
    /must contain exactly/u,
  )
  rmSync(join(mountpoint, 'unexpected.txt'))

  rmSync(join(mountpoint, 'Applications'))
  symlinkSync('/tmp', join(mountpoint, 'Applications'))
  assert.throws(
    () => inspectVolumeRoot(mountpoint, config.dmg.volumeName),
    /must be the exact \/Applications symlink/u,
  )
  rmSync(join(mountpoint, 'Applications'))
  symlinkSync('/Applications', join(mountpoint, 'Applications'))

  const device = '/dev/disk99s1'
  const attach = {
    'system-entities': [
      { 'dev-entry': '/dev/disk99', 'content-hint': 'GUID_partition_scheme' },
      { 'dev-entry': device, 'mount-point': mountpoint, 'volume-kind': 'hfs' },
    ],
    'framework-version': 1,
  }
  const disk = {
    DeviceNode: device,
    MountPoint: mountpoint,
    VolumeName: config.dmg.volumeName,
    Writable: false,
  }
  assert.equal(validateMountEvidence(attach, disk, mountpoint, config.dmg.volumeName), device)
  assert.throws(
    () => validateMountEvidence(attach, { ...disk, Writable: true }, mountpoint, config.dmg.volumeName),
    /not the expected read-only Sage volume/u,
  )

  const dmg = join(temporaryRoot, config.dmg.fileName)
  const sourceManifestPath = join(temporaryRoot, 'source-manifest.json')
  const installedManifestPath = join(temporaryRoot, 'installed-manifest.json')
  const signingReceiptPath = join(temporaryRoot, 'signing-receipt.json')
  const appNotarizationReceiptPath = join(temporaryRoot, 'app-notarization-receipt.json')
  const volumeInventoryPath = join(temporaryRoot, 'volume-inventory.json')
  const output = join(temporaryRoot, `${config.dmg.fileName}.manifest.json`)
  const appTreeSha256 = inventory.entries[4].treeSha256
  writeFileSync(dmg, 'fixture DMG bytes')
  writeJson(sourceManifestPath, manifest('signed', appTreeSha256))
  writeJson(installedManifestPath, manifest('installed-copy', appTreeSha256))
  writeJson(signingReceiptPath, {
    schemaVersion: signingReceiptSchemaFor(config.signing.mode),
    product: config.productName,
    bundleId: config.bundleId,
    version: config.version,
    build: config.build,
    mode: config.signing.mode,
    identityCommonName: config.signing.identityCommonName,
    certificateSha256: 'a'.repeat(64),
    certificateSha1: 'b'.repeat(40),
    signedAppTreeSha256: appTreeSha256,
    signingPlanSha256: 'd'.repeat(64),
    designatedRequirement: 'identifier "com.lute.sage" and anchor cdhash H"fixture"',
    timestamp: signingTimestampFor(config.signing.mode),
    hardenedRuntime: config.signing.hardenedRuntime,
    appSandbox: config.signing.appSandbox,
    notarized: config.signing.notarized,
  })
  // ADR-0539: a notarized batch freezes the post-staple tree digest in the app notarization
  // receipt; the DMG receipt binds that digest, not the pre-staple signedAppTreeSha256. An
  // internal (non-notarized) batch carries no receipt and the contract refuses one outright.
  const notarized = config.signing.notarized === true
  if (notarized) {
    writeJson(appNotarizationReceiptPath, {
      schemaVersion: 'sage.notarization-receipt.v1',
      product: config.productName,
      bundleId: config.bundleId,
      version: config.version,
      build: config.build,
      targetKind: 'app',
      targetName: 'Sage.app',
      targetSha256: appTreeSha256,
      submissionId: '12345678-1234-4234-8234-123456789abc',
      status: 'Accepted',
      keychainProfile: config.notarization.keychainProfile,
      stapledAt: '2026-11-24T00:00:00.000Z',
    })
  }
  writeJson(volumeInventoryPath, inventory)

  const receipt = writeDmgReceipt({
    dmg,
    sourceManifestPath,
    installedManifestPath,
    signingReceiptPath,
    volumeInventoryPath,
    output,
    ...(notarized ? { notarizationReceiptPath: appNotarizationReceiptPath } : {}),
  })
  assert.equal(receipt.artifact.sha256, createHash('sha256').update('fixture DMG bytes').digest('hex'))
  assert.equal(receipt.app.treeSha256, appTreeSha256)
  assert.equal(receipt.signing.certificateSha256, 'a'.repeat(64))
  assert.equal(receipt.volume.treeSha256, inventory.treeSha256)
  assert.deepEqual(receipt.volume.entries, inventory.entries)
  assert.equal(receipt.schemaVersion, 'sage.dmg-receipt.v3')
  assert.deepEqual(JSON.parse(readFileSync(output, 'utf8')), receipt)

  const mismatchedManifestPath = join(temporaryRoot, 'mismatched-installed-manifest.json')
  const rejectedOutput = join(temporaryRoot, 'rejected.manifest.json')
  writeJson(mismatchedManifestPath, manifest('installed-copy', 'c'.repeat(64)))
  assert.throws(
    () => writeDmgReceipt({
      dmg,
      sourceManifestPath,
      installedManifestPath: mismatchedManifestPath,
      signingReceiptPath,
      volumeInventoryPath,
      output: rejectedOutput,
      ...(notarized ? { notarizationReceiptPath: appNotarizationReceiptPath } : {}),
    }),
    /do not carry the same app tree digest/u,
  )
  assert.equal(existsSync(rejectedOutput), false)

  if (notarized) {
    // The notarized contract fails closed without the app receipt, and a receipt bound to a
    // different post-staple digest is rejected the same way.
    assert.throws(
      () => writeDmgReceipt({
        dmg,
        sourceManifestPath,
        installedManifestPath,
        signingReceiptPath,
        volumeInventoryPath,
        output: rejectedOutput,
      }),
      /requires the app notarization receipt/u,
    )
    const staleNotarizationPath = join(temporaryRoot, 'stale-notarization-receipt.json')
    writeJson(staleNotarizationPath, {
      ...JSON.parse(readFileSync(appNotarizationReceiptPath, 'utf8')),
      targetSha256: 'e'.repeat(64),
    })
    assert.throws(
      () => writeDmgReceipt({
        dmg,
        sourceManifestPath,
        installedManifestPath,
        signingReceiptPath,
        volumeInventoryPath,
        output: rejectedOutput,
        notarizationReceiptPath: staleNotarizationPath,
      }),
      /do not carry the same app tree digest/u,
    )
  } else {
    // Non-notarized: carrying an app notarization receipt is itself a contract violation.
    writeJson(appNotarizationReceiptPath, { schemaVersion: 'sage.notarization-receipt.v1' })
    assert.throws(
      () => writeDmgReceipt({
        dmg,
        sourceManifestPath,
        installedManifestPath,
        signingReceiptPath,
        volumeInventoryPath,
        output: rejectedOutput,
        notarizationReceiptPath: appNotarizationReceiptPath,
      }),
      /must not carry an app notarization receipt/u,
    )
  }

  // ADR-0364 D3/D5: packaging roots and outputs must never target, descend into, or enclose
  // /Applications, /System/Applications, or ~/Applications — including via symlinks.
  for (const forbidden of [
    '/Applications',
    '/Applications/Sage.app',
    '/System/Applications/Sage.app',
    join(homedir(), 'Applications', 'Sage.app'),
    '/',
  ]) {
    assert.throws(
      () => ownedPackagingRoots(packagingRoot, { PACKAGING_STAGING_ROOT: forbidden }),
      /must not target or overlap \/Applications/u,
    )
    assert.throws(
      () => ownedPackagingRoots(packagingRoot, { PACKAGING_RELEASE_ROOT: forbidden }),
      /must not target or overlap \/Applications/u,
    )
    assert.throws(
      () => safeOutputPath(forbidden, [temporaryRoot]),
      /must not target or overlap \/Applications/u,
    )
  }

  const symlinkToApps = join(temporaryRoot, 'escape-to-apps')
  symlinkSync('/Applications/Sage.app', symlinkToApps)
  assert.throws(
    () => safeOutputPath(symlinkToApps, [temporaryRoot]),
    /must not target or overlap \/Applications/u,
  )

  const symlinkToTmp = join(temporaryRoot, 'escape-to-tmp')
  symlinkSync('/tmp/outside-owned-root', symlinkToTmp)
  assert.throws(
    () => safeOutputPath(symlinkToTmp, [temporaryRoot]),
    /must be a strict descendant of an owned packaging root/u,
  )

  process.stdout.write('dmg contract fixture: PASS\n')
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true })
}
