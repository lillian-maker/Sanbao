import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { withMutationFixture } from '../../scripts/lib/mutation-fixture.mjs'
import { RELEASE_MANIFEST_PATH, promoteEvidence } from '../scripts/promote-evidence.mjs'
import { loadConfig, sha256File } from '../scripts/lib.mjs'
import { treeDigest } from '../scripts/accept-dmg.mjs'

test('missing evidence fails without writing a release manifest', async () => {
  await withMutationFixture({ prefix: 'sage-promote-missing' }, ({ repo }) => {
    assert.throws(() => promoteEvidence({ repoRoot: repo, dmg: 'missing.dmg', acceptance: 'missing.json' }))
    assert.equal(existsSync(join(repo, RELEASE_MANIFEST_PATH)), false)
  })
})

function git(repo, args) {
  return execFileSync('git', [
    '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false',
    '-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', ...args,
  ], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } }).trim()
}

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `${JSON.stringify(value)}\n`)
}

async function withEvidence(callback) {
  await withMutationFixture({ prefix: 'sage-promote-evidence' }, ({ repo }) => {
    const config = loadConfig()
    git(repo, ['init', '-q', '--initial-branch=main'])
    writeJson(join(repo, 'package.json'), { name: 'fixture' })
    git(repo, ['add', '--', 'package.json'])
    git(repo, ['commit', '-qm', 'fixture baseline'])
    const commit = git(repo, ['rev-parse', 'HEAD'])
    const dmg = join(repo, 'packaging-sage/release', config.dmg.fileName)
    mkdirSync(dirname(dmg), { recursive: true })
    writeFileSync(dmg, 'synthetic DMG fixture, not installable')
    const root = join(repo, 'packaging-sage/staging/accepted')
    const installedApp = join(root, 'installed/Sage.app')
    writeJson(join(installedApp, 'Contents/Resources/sage-build.json'), {
      schemaVersion: 4,
      product: { name: config.productName, bundleId: config.bundleId, version: config.version,
        build: config.build, architecture: config.arch, distribution: config.distribution, trialBuild: config.trialBuild },
      source: { commit, relevantTrackedWorktreeClean: true },
    })
    const tree = treeDigest(installedApp)
    const entries = [
      { path: 'Applications', type: 'symlink', mode: '755', target: '/Applications' },
      { path: 'Sage.app', type: 'directory', mode: '755', treeSha256: tree },
    ]
    const receipt = {
      schemaVersion: 'sage.dmg-receipt.v1', phase: 'dmg', product: config.productName,
      bundleId: config.bundleId, version: config.version, build: config.build,
      architecture: config.arch, distribution: config.distribution,
      artifact: { type: 'file', name: config.dmg.fileName, bytes: readFileSync(dmg).length, sha256: sha256File(dmg) },
      app: { name: 'Sage.app', treeSha256: tree },
      signing: { ...config.signing, certificateSha256: 'a'.repeat(64), certificateSha1: 'b'.repeat(40), timestamp: 'none' },
      volume: { format: config.dmg.format, name: config.dmg.volumeName, readOnly: true, entries,
        treeSha256: createHash('sha256').update(JSON.stringify(entries)).digest('hex') },
    }
    writeJson(`${dmg}.manifest.json`, receipt)
    const acceptance = {
      schemaVersion: 1, kind: 'sage.packaged-acceptance.v1', passed: true,
      expectedSourceCommit: commit, startedAt: '2026-11-05T00:00:00.000Z', finishedAt: '2026-11-05T00:01:00.000Z',
      artifact: { dmg: `packaging-sage/release/${config.dmg.fileName}`, sha256: receipt.artifact.sha256,
        sourceCommit: commit, installedApp: 'installed/Sage.app', mountedTreeSha256: tree,
        installedTreeSha256: tree, volume: receipt.volume, signing: {
          certificateSha256: receipt.signing.certificateSha256,
          certificateSha1: receipt.signing.certificateSha1,
          identityCommonName: receipt.signing.identityCommonName,
        }, dmgDetached: true, codesignVerified: true, bundleVerified: true, relocatable: true, architecture: config.arch },
      root: { path: '/Users/fixture/private-root', freshBeforeFirstLaunch: true, sameRootUsedForRestart: true },
      cleanup: { dmgDetached: true },
    }
    const phases = { firstLaunch: 'first-save', restart: 'restart', voice: 'voice', knowledge: 'knowledge' }
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489', 'hex')
    for (const [key, phase] of Object.entries(phases)) {
      const result = `${key}/result.json`
      writeJson(join(root, result), { phase, passed: true, exceptions: [], consoleErrors: [], privatePath: '/Users/fixture/private-data' })
      const screenshots = [0, 1, 2].map(index => `${key}/viewport-${index}.png`)
      for (const shot of screenshots) writeFileSync(join(root, shot), png)
      acceptance[key] = { desktopLiveResult: result, screenshots }
      const prefix = key === 'firstLaunch' ? 'first' : key
      acceptance.cleanup[`${prefix}ProcessGroupEmpty`] = true
      acceptance.cleanup[`${prefix}CdpPortClosed`] = true
    }
    const acceptancePath = join(root, 'acceptance-result.json')
    writeJson(acceptancePath, acceptance)
    return callback({ repo, root, dmg, acceptancePath, receipt, acceptance, commit, installedApp })
  })
}

test('promotes allowlisted JSON summaries and unchanged screenshots without runtime roots', async () => {
  await withEvidence(({ repo, dmg, acceptancePath, commit }) => {
    const manifest = promoteEvidence({ repoRoot: repo, dmg, acceptance: acceptancePath })
    assert.equal(manifest.kind, 'sage.release-manifest.v1')
    assert.equal(manifest.source.commit, commit)
    assert.equal(manifest.artifact.sha256, sha256File(dmg))
    assert.equal(manifest.product.distribution, 'internal')
    assert.equal(manifest.publicReleaseApproved, undefined)
    assert.deepEqual(manifest.evidenceScope, { artifact: 'digest-recorded-at-promotion', screenshots: 'unredacted' })
    assert.equal(existsSync(join(repo, RELEASE_MANIFEST_PATH)), true)
    for (const record of manifest.files) {
      assert.equal(sha256File(join(repo, record.path)), record.sha256)
      if (record.path.endsWith('.json')) {
        assert.doesNotMatch(readFileSync(join(repo, record.path), 'utf8'), /\/Users\/fixture/u)
      }
    }
  })
})

const invalidEvidence = [
  ['DMG hash mismatch', ({ dmg }) => { const bytes = readFileSync(dmg); bytes[0] ^= 1; writeFileSync(dmg, bytes) }, /artifact sha256/u],
  ['acceptance hash mismatch', ({ acceptance }) => { acceptance.artifact.sha256 = 'f'.repeat(64) }, /artifact hash/u],
  ['passed=false', ({ acceptance }) => { acceptance.passed = false }, /passed=true/u],
  ['tree mismatch', ({ acceptance }) => { acceptance.artifact.installedTreeSha256 = 'f'.repeat(64) }, /installed tree/u],
  ['missing phase evidence', ({ root }) => unlinkSync(join(root, 'firstLaunch/result.json')), /ENOENT|missing/u],
  ['missing screenshot', ({ root }) => unlinkSync(join(root, 'restart/viewport-0.png')), /ENOENT|missing/u],
  ['unrecorded expected commit', ({ acceptance }) => { delete acceptance.expectedSourceCommit }, /expected source commit/u],
  ['incomplete cleanup', ({ acceptance }) => { acceptance.cleanup.firstProcessGroupEmpty = false }, /cleanup firstProcessGroupEmpty/u],
  ['failed phase', ({ root }) => writeJson(join(root, 'voice/result.json'), { phase: 'voice', passed: false }), /phase evidence voice must pass/u],
  ['traversing phase reference', ({ acceptance }) => { acceptance.firstLaunch.desktopLiveResult = '../outside.json' }, /reference must be relative/u],
]
for (const [name, corrupt, error] of invalidEvidence) {
  test(`rejects ${name} before writing the current manifest`, async () => {
    await withEvidence((fixture) => {
      corrupt(fixture)
      writeJson(fixture.acceptancePath, fixture.acceptance)
      assert.throws(() => promoteEvidence({ repoRoot: fixture.repo, dmg: fixture.dmg, acceptance: fixture.acceptancePath }), error)
      assert.equal(existsSync(join(fixture.repo, RELEASE_MANIFEST_PATH)), false)
    })
  })
}

test('rejects a source commit outside the current ancestry using real Git history', async () => {
  await withEvidence(({ repo, dmg, acceptancePath }) => {
    git(repo, ['checkout', '--orphan', 'unrelated'])
    git(repo, ['commit', '-qm', 'unrelated fixture root'])
    assert.throws(() => promoteEvidence({ repoRoot: repo, dmg, acceptance: acceptancePath }), /merge-base/u)
    assert.equal(existsSync(join(repo, RELEASE_MANIFEST_PATH)), false)
  })
})

test('replaces the current pointer only with authorization and retains previous evidence', async () => {
  await withEvidence(({ repo, dmg, acceptancePath, acceptance }) => {
    const previous = promoteEvidence({ repoRoot: repo, dmg, acceptance: acceptancePath })
    const path = join(repo, RELEASE_MANIFEST_PATH)
    const before = readFileSync(path)
    acceptance.finishedAt = '2026-11-05T00:02:00.000Z'
    writeJson(acceptancePath, acceptance)
    assert.throws(() => promoteEvidence({ repoRoot: repo, dmg, acceptance: acceptancePath }), /--replace/u)
    assert.ok(readFileSync(path).equals(before))
    const current = promoteEvidence({ repoRoot: repo, dmg, acceptance: acceptancePath, replace: true })
    assert.notEqual(current.acceptanceRef, previous.acceptanceRef)
    assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), current)
    assert.equal(JSON.parse(readFileSync(join(repo, current.acceptanceRef), 'utf8')).finishedAt, acceptance.finishedAt)
    for (const record of previous.files) assert.equal(sha256File(join(repo, record.path)), record.sha256)
  })
})
