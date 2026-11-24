import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadConfig, ownedPackagingRoots, safeOutputPath, packagingRoot } from './lib.mjs'
import {
  NOTARIZATION_RECEIPT_SCHEMA,
  NOTARIZATION_TARGET_KINDS,
  notarizationDigestFor,
  notarizationTargetName,
} from './notarization-evidence.mjs'

const [target, targetKind, submissionId, output] = process.argv.slice(2)
const SUBMISSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u
if (target === undefined || !NOTARIZATION_TARGET_KINDS.includes(targetKind)
  || submissionId === undefined || !SUBMISSION_ID.test(submissionId) || output === undefined) {
  process.stderr.write('usage: node write-notarization-receipt.mjs <Sage.app|release.dmg> <app|dmg> <submission-uuid> <output>\n')
  process.exit(2)
}

try {
  const config = loadConfig()
  if (config.signing.notarized !== true) throw new Error('notarization receipt requires signing.notarized=true')
  const targetName = notarizationTargetName(target, targetKind, config)
  const resolvedOutput = safeOutputPath(output, ownedPackagingRoots(packagingRoot))
  const receipt = {
    schemaVersion: NOTARIZATION_RECEIPT_SCHEMA,
    product: config.productName,
    bundleId: config.bundleId,
    version: config.version,
    build: config.build,
    targetKind,
    targetName,
    targetSha256: notarizationDigestFor(target, targetKind),
    submissionId: submissionId.toLowerCase(),
    status: 'Accepted',
    keychainProfile: config.notarization.keychainProfile,
    stapledAt: new Date().toISOString(),
  }
  mkdirSync(dirname(resolvedOutput), { recursive: true })
  const temporary = `${resolvedOutput}.${process.pid}.tmp`
  writeFileSync(temporary, `${JSON.stringify(receipt, null, 2)}\n`, { mode: 0o600 })
  renameSync(temporary, resolvedOutput)
  process.stdout.write(`notarization receipt: ${resolvedOutput}\n`)
} catch (error) {
  process.stderr.write(`[sage-packaging] ${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
}
