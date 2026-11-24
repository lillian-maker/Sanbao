import { lstatSync } from 'node:fs'
import { basename } from 'node:path'
import { assertRegularFile, loadConfig, sha256File } from './lib.mjs'
import { artifactTreeDigest } from './signing-evidence.mjs'

// Notarization receipts are the second half of the signing chain: the signing receipt freezes
// the tree digest at codesign time, and `stapler staple` then rewrites bytes inside the
// signature, so the stapled artifact needs its own digest home. One receipt per target —
// `app` (tree digest) and `dmg` (file digest) — each binding the notarytool submission id.
export const NOTARIZATION_RECEIPT_SCHEMA = 'sage.notarization-receipt.v1'
export const NOTARIZATION_TARGET_KINDS = Object.freeze(['app', 'dmg'])

const SHA256 = /^[a-f0-9]{64}$/u
const SUBMISSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u
const RECEIPT_KEYS = [
  'schemaVersion', 'product', 'bundleId', 'version', 'build',
  'targetKind', 'targetName', 'targetSha256',
  'submissionId', 'status', 'keychainProfile', 'stapledAt',
]

function exactKeys(value, expected) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...expected].sort())
}

export function notarizationTargetName(target, targetKind, config) {
  if (targetKind === 'app') {
    if (basename(target) !== 'Sage.app') throw new Error('notarized app target must be named Sage.app')
    const entry = lstatSync(target)
    if (entry.isSymbolicLink() || !entry.isDirectory()) throw new Error('notarized app target must be a real directory')
    return 'Sage.app'
  }
  if (targetKind === 'dmg') {
    const file = assertRegularFile(target, 'notarized DMG')
    if (basename(file) !== config.dmg.fileName) throw new Error('notarized DMG target filename does not match product configuration')
    return config.dmg.fileName
  }
  throw new Error(`unsupported notarization target kind: ${targetKind}`)
}

export function notarizationDigestFor(target, targetKind) {
  if (targetKind === 'app') return artifactTreeDigest(target)
  if (targetKind === 'dmg') return sha256File(assertRegularFile(target, 'notarized DMG'))
  throw new Error(`unsupported notarization target kind: ${targetKind}`)
}

export function assertNotarizationReceipt(value, config, { targetKind, targetName }) {
  if (config.signing.notarized !== true || config.notarization === undefined) {
    throw new Error('notarization receipt requires a notarized signing contract')
  }
  if (!exactKeys(value, RECEIPT_KEYS)
    || value.schemaVersion !== NOTARIZATION_RECEIPT_SCHEMA
    || value.product !== config.productName || value.bundleId !== config.bundleId
    || value.version !== config.version || value.build !== config.build
    || value.targetKind !== targetKind || value.targetName !== targetName
    || typeof value.targetSha256 !== 'string' || !SHA256.test(value.targetSha256)
    || typeof value.submissionId !== 'string' || !SUBMISSION_ID.test(value.submissionId)
    || value.status !== 'Accepted'
    || value.keychainProfile !== config.notarization.keychainProfile
    || typeof value.stapledAt !== 'string'
    || !Number.isFinite(Date.parse(value.stapledAt))
    || new Date(value.stapledAt).toISOString() !== value.stapledAt) {
    throw new Error('notarization receipt does not match the Sage notarization contract')
  }
  return value
}
