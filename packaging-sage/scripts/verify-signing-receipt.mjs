import { execFileSync, spawnSync } from 'node:child_process'
import { X509Certificate } from 'node:crypto'
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, readSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadConfig, packagingRoot, sha256File, signingReceiptSchemaFor, signingTimestampFor } from './lib.mjs'
import { artifactTreeDigest, designatedRequirement } from './signing-evidence.mjs'
import { assertNotarizationReceipt } from './notarization-evidence.mjs'
import { assertDeveloperIdApplicationCertificate, assertLocalSelfSignedCodeSigningCertificate } from './certificate-policy.mjs'

const [app, receiptPath, notarizationReceiptPath] = process.argv.slice(2)
if (app === undefined || receiptPath === undefined) {
  process.stderr.write('usage: node verify-signing-receipt.mjs <Sage.app> <signing-receipt.json> [notarization-receipt.json]\n')
  process.exit(2)
}

function exactKeys(value, expected) {
  return JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...expected].sort())
}

// codesign embeds --entitlements only into MH_EXECUTE Mach-O files and into
// app/helper bundle main executables; MH_DYLIB and MH_BUNDLE targets accept the
// flag but carry no entitlement blob. Verified empirically against rg (EXECUTE),
// Electron Framework (DYLIB) and system.node (BUNDLE).
const MH_EXECUTE = 2
const CPU_TYPE_ARM64 = 0x0100000c

function machOFiletype(target) {
  const buffer = Buffer.alloc(4096)
  const fd = openSync(target, 'r')
  let length
  try {
    length = readSync(fd, buffer, 0, buffer.length, 0)
  } finally {
    closeSync(fd)
  }
  if (length < 16) throw new Error(`signed target is too small to be Mach-O: ${target}`)
  const view = buffer.subarray(0, length)
  const magic = view.readUInt32BE(0)
  const leMagic = view.readUInt32LE(0)
  if (leMagic === 0xfeedfacf || leMagic === 0xfeedface) {
    return view.readUInt32LE(12)
  }
  if (magic === 0xcafebabe || magic === 0xcafebabf) {
    const is64 = magic === 0xcafebabf
    const count = view.readUInt32BE(4)
    const entrySize = is64 ? 32 : 20
    for (let index = 0; index < count && 8 + (index + 1) * entrySize <= length; index += 1) {
      const base = 8 + index * entrySize
      const cputype = view.readUInt32BE(base)
      const offset = is64 ? Number(view.readBigUInt64BE(base + 8)) : view.readUInt32BE(base + 8)
      if (cputype === CPU_TYPE_ARM64) {
        const slice = Buffer.alloc(16)
        const sliceFd = openSync(target, 'r')
        try {
          readSync(sliceFd, slice, 0, 16, offset)
        } finally {
          closeSync(sliceFd)
        }
        return slice.readUInt32LE(12)
      }
    }
    throw new Error(`signed target has no arm64 slice: ${target}`)
  }
  throw new Error(`signed target is not a Mach-O file: ${target}`)
}

function requiresHardenedEntitlements(kind, target) {
  if (kind === 'app' || kind === 'helper') return true
  if (kind !== 'mach-o') return false
  return machOFiletype(target) === MH_EXECUTE
}

function inspectSignedTarget(target, index, receipt, temporary, signing, kind) {
  const prefix = join(temporary, `target-${String(index)}-certificate`)
  execFileSync('/usr/bin/codesign', ['-d', `--extract-certificates=${prefix}`, target], {
    stdio: 'pipe', timeout: 30_000, killSignal: 'SIGKILL', maxBuffer: 4 * 1024 * 1024,
  })
  const leafPath = `${prefix}0`
  if (!existsSync(leafPath)) throw new Error(`signed target ${String(index)} has no embedded leaf certificate`)
  const certificate = new X509Certificate(readFileSync(leafPath))
  const sha256 = certificate.fingerprint256.replaceAll(':', '').toLowerCase()
  const sha1 = certificate.fingerprint.replaceAll(':', '').toLowerCase()
  if (sha256 !== receipt.certificateSha256 || sha1 !== receipt.certificateSha1
    || certificate.toLegacyObject().subject?.CN !== receipt.identityCommonName) {
    throw new Error(`signed target ${String(index)} does not use the receipt identity`)
  }
  const detail = spawnSync('/usr/bin/codesign', ['-d', '--verbose=4', target], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 30_000,
    killSignal: 'SIGKILL',
    maxBuffer: 4 * 1024 * 1024,
  })
  if (detail.error !== undefined || detail.status !== 0) {
    throw new Error(`could not inspect signed target ${String(index)}`)
  }
  const observed = `${detail.stdout}\n${detail.stderr}`
  const hardenedRuntime = /flags=.*\bruntime\b/iu.test(observed)
  if (hardenedRuntime !== signing.hardenedRuntime) {
    throw new Error(`signed target ${String(index)} hardened-runtime flag does not match the signing contract`)
  }
  const timestamped = /^Timestamp=/mu.test(observed)
  const expectTimestamp = signing.mode === 'developer-id'
  if (timestamped !== expectTimestamp) {
    throw new Error(`signed target ${String(index)} secure-timestamp presence does not match the signing contract`)
  }
  const entitlements = spawnSync('/usr/bin/codesign', ['-d', '--entitlements', ':-', target], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 30_000,
    killSignal: 'SIGKILL',
    maxBuffer: 4 * 1024 * 1024,
  })
  if (entitlements.error !== undefined || entitlements.status !== 0) {
    throw new Error(`could not inspect entitlements for signed target ${String(index)}`)
  }
  const entitlementText = `${entitlements.stdout}\n${entitlements.stderr}`
  if (entitlementText.includes('com.apple.security.app-sandbox')) {
    throw new Error(`signed target ${String(index)} unexpectedly enables App Sandbox`)
  }
  if (signing.hardenedRuntime && requiresHardenedEntitlements(kind, target)) {
    for (const key of [
      'com.apple.security.cs.allow-jit',
      'com.apple.security.cs.allow-unsigned-executable-memory',
      'com.apple.security.cs.disable-library-validation',
    ]) {
      if (!entitlementText.includes(`<key>${key}</key>`)) {
        throw new Error(`signed target ${String(index)} is missing hardened-runtime entitlement ${key}`)
      }
    }
  }
}

const temporary = mkdtempSync(join(packagingRoot, 'staging', '.verify-signer.'))
let cleaned = false
const cleanup = () => {
  if (cleaned) return
  cleaned = true
  rmSync(temporary, { recursive: true, force: true })
}
const interrupt = () => {
  cleanup()
  process.exit(130)
}
const terminate = () => {
  cleanup()
  process.exit(143)
}
process.once('SIGINT', interrupt)
process.once('SIGTERM', terminate)
try {
  const config = loadConfig()
  const receipt = JSON.parse(readFileSync(receiptPath, 'utf8'))
  if (receipt === null || typeof receipt !== 'object' || Array.isArray(receipt)
    || !exactKeys(receipt, [
      'schemaVersion', 'product', 'bundleId', 'version', 'build', 'mode',
      'identityCommonName', 'certificateSha256', 'certificateSha1', 'timestamp',
      'signedAppTreeSha256', 'signingPlanSha256', 'designatedRequirement',
      'hardenedRuntime', 'appSandbox', 'notarized',
    ])) {
    throw new Error('signing receipt has an unsupported shape')
  }
  if (receipt.schemaVersion !== signingReceiptSchemaFor(config.signing.mode)
    || receipt.product !== config.productName || receipt.bundleId !== config.bundleId
    || receipt.version !== config.version || receipt.build !== config.build
    || receipt.mode !== config.signing.mode
    || receipt.identityCommonName !== config.signing.identityCommonName
    || receipt.timestamp !== signingTimestampFor(config.signing.mode)
    || receipt.hardenedRuntime !== config.signing.hardenedRuntime
    || receipt.appSandbox !== config.signing.appSandbox || receipt.notarized !== config.signing.notarized
    || typeof receipt.certificateSha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(receipt.certificateSha256)
    || typeof receipt.certificateSha1 !== 'string' || !/^[a-f0-9]{40}$/u.test(receipt.certificateSha1)
    || typeof receipt.signedAppTreeSha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(receipt.signedAppTreeSha256)
    || typeof receipt.signingPlanSha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(receipt.signingPlanSha256)
    || typeof receipt.designatedRequirement !== 'string' || receipt.designatedRequirement === '') {
    throw new Error('signing receipt does not match the Sage internal signing contract')
  }
  execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', app], {
    stdio: 'pipe', timeout: 30_000, killSignal: 'SIGKILL', maxBuffer: 4 * 1024 * 1024,
  })
  const prefix = join(temporary, 'certificate')
  execFileSync('/usr/bin/codesign', ['-d', `--extract-certificates=${prefix}`, app], {
    stdio: 'pipe', timeout: 30_000, killSignal: 'SIGKILL', maxBuffer: 4 * 1024 * 1024,
  })
  const leafPath = `${prefix}0`
  if (!existsSync(leafPath)) throw new Error('codesign did not expose an embedded leaf certificate')
  const certificate = new X509Certificate(readFileSync(leafPath))
  const sha256 = certificate.fingerprint256.replaceAll(':', '').toLowerCase()
  const sha1 = certificate.fingerprint.replaceAll(':', '').toLowerCase()
  if (sha256 !== receipt.certificateSha256 || sha1 !== receipt.certificateSha1
    || certificate.toLegacyObject().subject?.CN !== receipt.identityCommonName) {
    throw new Error('embedded signer does not match the signing receipt')
  }
  if (config.signing.mode === 'local-self-signed') {
    assertLocalSelfSignedCodeSigningCertificate(certificate, receipt.identityCommonName)
  } else {
    assertDeveloperIdApplicationCertificate(certificate, receipt.identityCommonName)
  }
  // A stapled app no longer matches signedAppTreeSha256 — stapling rewrites bytes inside the
  // signature. The notarization receipt carries the post-staple digest and becomes the tree
  // reference; every other signing fact (certificate, plan, requirement, entitlements) is
  // still verified unchanged.
  let notarization = null
  if (notarizationReceiptPath !== undefined) {
    notarization = JSON.parse(readFileSync(notarizationReceiptPath, 'utf8'))
    assertNotarizationReceipt(notarization, config, { targetKind: 'app', targetName: 'Sage.app' })
  }
  const observedTree = artifactTreeDigest(app)
  if (notarization === null) {
    if (observedTree !== receipt.signedAppTreeSha256) {
      throw new Error('signed app tree does not match the signing receipt')
    }
  } else if (observedTree !== notarization.targetSha256) {
    throw new Error('stapled app tree does not match the notarization receipt')
  }
  const planPath = join(temporary, 'signing-plan.tsv')
  const generator = fileURLToPath(new URL('./signing-plan.mjs', import.meta.url))
  const plan = execFileSync(process.execPath, [generator, app], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    timeout: 30_000,
    killSignal: 'SIGKILL',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  writeFileSync(planPath, plan, { mode: 0o600 })
  if (sha256File(planPath) !== receipt.signingPlanSha256) {
    throw new Error('signed code inventory does not match the signing receipt')
  }
  const planRows = plan.trimEnd().split('\n')
  for (const [index, row] of planRows.entries()) {
    const [kind, relativePath, extra] = row.split('\t')
    if (extra !== undefined || !['mach-o', 'framework', 'helper', 'app'].includes(kind)
      || relativePath === undefined || relativePath === '') {
      throw new Error(`invalid signed code inventory row ${String(index)}`)
    }
    const target = relativePath === '.' ? app : join(app, relativePath)
    inspectSignedTarget(target, index, receipt, temporary, config.signing, kind)
  }
  if (designatedRequirement(app) !== receipt.designatedRequirement) {
    throw new Error('designated requirement does not match the signing receipt')
  }
  process.stdout.write(`[sage-packaging] signer verified: ${receipt.identityCommonName} sha256:${sha256}\n`)
} catch (error) {
  process.stderr.write(`[sage-packaging] ${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
} finally {
  process.off('SIGINT', interrupt)
  process.off('SIGTERM', terminate)
  cleanup()
}
