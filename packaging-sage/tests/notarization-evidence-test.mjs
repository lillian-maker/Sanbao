import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  NOTARIZATION_RECEIPT_SCHEMA,
  assertNotarizationReceipt,
  notarizationDigestFor,
  notarizationTargetName,
} from '../scripts/notarization-evidence.mjs'

// ADR-0539: the notarization receipt is the second half of the signing chain. These cases pin
// the exact-keys contract, the Accepted-only status, the submission-id shape, the keychain
// profile binding, and the post-staple digest semantics against silent schema drift.

const config = {
  productName: 'Sage',
  bundleId: 'com.lute.sage',
  version: '0.2.1',
  build: '1',
  signing: { notarized: true },
  notarization: { keychainProfile: 'sage-notary' },
  dmg: { fileName: 'Sage-0.2.1-arm64.dmg' },
}

const receipt = {
  schemaVersion: NOTARIZATION_RECEIPT_SCHEMA,
  product: 'Sage',
  bundleId: 'com.lute.sage',
  version: '0.2.1',
  build: '1',
  targetKind: 'dmg',
  targetName: 'Sage-0.2.1-arm64.dmg',
  targetSha256: 'a'.repeat(64),
  submissionId: '12345678-1234-4234-8234-123456789abc',
  status: 'Accepted',
  keychainProfile: 'sage-notary',
  stapledAt: '2026-11-24T00:00:00.000Z',
}

assert.equal(assertNotarizationReceipt(receipt, config, { targetKind: 'dmg', targetName: 'Sage-0.2.1-arm64.dmg' }), receipt)

const mutations = [
  ['wrong schema', { schemaVersion: 'sage.notarization-receipt.v2' }],
  ['unaccepted status', { status: 'Invalid' }],
  ['missing status', { status: undefined }],
  ['bad submission id', { submissionId: 'not-a-uuid' }],
  ['uppercase submission id', { submissionId: '12345678-1234-4234-8234-123456789ABC' }],
  ['wrong profile', { keychainProfile: 'other-profile' }],
  ['wrong product', { product: 'Other' }],
  ['wrong target kind', { targetKind: 'app' }],
  ['wrong target name', { targetName: 'Sage-0.2.1-arm64.dmg.copy' }],
  ['bad digest', { targetSha256: 'xyz' }],
  ['bad timestamp', { stapledAt: 'yesterday' }],
  ['extra key', { extra: true }],
  ['missing key', { stapledAt: undefined }],
]
for (const [name, patch] of mutations) {
  const mutated = { ...receipt, ...patch }
  for (const key of Object.keys(mutated)) {
    if (mutated[key] === undefined) delete mutated[key]
  }
  assert.throws(
    () => assertNotarizationReceipt(mutated, config, { targetKind: 'dmg', targetName: 'Sage-0.2.1-arm64.dmg' }),
    /notarization receipt does not match/u,
    name,
  )
}

assert.throws(
  () => assertNotarizationReceipt(receipt, { ...config, signing: { notarized: false } }, { targetKind: 'dmg', targetName: 'Sage-0.2.1-arm64.dmg' }),
  /notarized signing contract/u,
)
assert.throws(
  () => assertNotarizationReceipt(receipt, { ...config, notarization: undefined }, { targetKind: 'dmg', targetName: 'Sage-0.2.1-arm64.dmg' }),
  /notarized signing contract/u,
)

// Digest helpers bind the post-staple bytes: the DMG digest is the file sha256, the app digest is
// the whole-tree digest — both computed at receipt time, never copied from the signing receipt.
const scratch = mkdtempSync(join(tmpdir(), 'sage-notarization-test-'))
try {
  const dmg = join(scratch, 'Sage-0.2.1-arm64.dmg')
  writeFileSync(dmg, 'synthetic stapled DMG bytes')
  assert.equal(notarizationTargetName(dmg, 'dmg', config), 'Sage-0.2.1-arm64.dmg')
  assert.match(notarizationDigestFor(dmg, 'dmg'), /^[a-f0-9]{64}$/u)

  const app = join(scratch, 'Sage.app')
  mkdirSync(join(app, 'Contents'), { recursive: true })
  writeFileSync(join(app, 'Contents', 'Info.plist'), 'fixture')
  assert.equal(notarizationTargetName(app, 'app', config), 'Sage.app')
  assert.match(notarizationDigestFor(app, 'app'), /^[a-f0-9]{64}$/u)

  const wrongName = join(scratch, 'Other.app')
  mkdirSync(wrongName, { recursive: true })
  assert.throws(() => notarizationTargetName(wrongName, 'app', config), /Sage\.app/u)
  assert.throws(() => notarizationTargetName(dmg, 'pkg', config), /unsupported notarization target kind/u)
  assert.throws(() => notarizationTargetName(join(scratch, 'missing.dmg'), 'dmg', config), /notarized DMG is missing/u)
} finally {
  rmSync(scratch, { recursive: true, force: true })
}

process.stdout.write('[sage-packaging] notarization receipt contract: PASS\n')
