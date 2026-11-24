import { readFileSync } from 'node:fs'
import { loadConfig } from './lib.mjs'
import {
  NOTARIZATION_TARGET_KINDS,
  assertNotarizationReceipt,
  notarizationDigestFor,
  notarizationTargetName,
} from './notarization-evidence.mjs'

const [target, receiptPath] = process.argv.slice(2)
if (target === undefined || receiptPath === undefined) {
  process.stderr.write('usage: node verify-notarization-receipt.mjs <Sage.app|release.dmg> <notarization-receipt.json>\n')
  process.exit(2)
}

function readJson(path, label) {
  let value
  try {
    value = JSON.parse(readFileSync(path, 'utf8'))
  } catch (cause) {
    throw new Error(`${label} must be valid JSON`, { cause })
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} must be an object`)
  return value
}

try {
  const config = loadConfig()
  const receipt = readJson(receiptPath, 'notarization receipt')
  const targetKind = receipt.targetKind
  if (!NOTARIZATION_TARGET_KINDS.includes(targetKind)) throw new Error('notarization receipt has an unsupported target kind')
  const targetName = notarizationTargetName(target, targetKind, config)
  assertNotarizationReceipt(receipt, config, { targetKind, targetName })
  const observed = notarizationDigestFor(target, targetKind)
  if (observed !== receipt.targetSha256) {
    throw new Error('stapled artifact bytes do not match the notarization receipt digest')
  }
  process.stdout.write(`[sage-packaging] notarization verified: ${targetKind} ${targetName} submission ${receipt.submissionId}\n`)
} catch (error) {
  process.stderr.write(`[sage-packaging] ${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
}
