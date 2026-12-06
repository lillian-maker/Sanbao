import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { RELEASE_MANIFEST_PATH, promoteEvidence } from '../../packaging-sage/scripts/promote-evidence.mjs'
import { sha256File } from '../../packaging-sage/scripts/lib.mjs'
import { git, withEvidence, writeJson } from '../../packaging-sage/tests/support/release-evidence-fixture.mjs'
import { withMutationFixture } from '../lib/mutation-fixture.mjs'
import { checkSageReleaseEvidence } from './sage-release-evidence.mjs'

let promotedTemplate = null
async function ensurePromotedTemplate() {
  if (promotedTemplate !== null) return promotedTemplate
  const holder = mkdtempSync(join(tmpdir(), 'sage-release-ev-tpl-'))
  await withEvidence((fixture) => {
    const manifest = promoteEvidence({ repoRoot: fixture.repo, dmg: fixture.dmg, acceptance: fixture.acceptancePath })
    git(fixture.repo, ['add', '--', 'docs/notes/implemented/packaging/evidence'])
    git(fixture.repo, ['commit', '-qm', 'record fixture release evidence'])
    const repoCopy = join(holder, 'repo')
    cpSync(fixture.repo, repoCopy, { recursive: true })
    promotedTemplate = {
      holder,
      repoCopy,
      dmgRel: relative(fixture.repo, fixture.dmg),
      acceptanceRel: relative(fixture.repo, fixture.acceptancePath),
      manifest,
    }
  })
  return promotedTemplate
}
after(() => {
  if (promotedTemplate !== null) {
    rmSync(promotedTemplate.holder, { recursive: true, force: true })
    promotedTemplate = null
  }
})

test('missing release manifest is a failure, never a skip', async () => {
  await withMutationFixture({ prefix: 'sage-release-missing-manifest' }, ({ repo }) => {
    const result = checkSageReleaseEvidence(repo)
    assert.equal(result.passed, false)
    assert.equal(result.skipped, undefined)
    assert.match(result.violations.join('\n'), /current-release-manifest/u)
  })
})

async function withPromoted(callback) {
  const tpl = await ensurePromotedTemplate()
  const work = mkdtempSync(join(tmpdir(), 'sage-release-ev-case-'))
  try {
    const repo = join(work, 'repo')
    cpSync(tpl.repoCopy, repo, { recursive: true })
    return await callback({
      repo,
      dmg: join(repo, tpl.dmgRel),
      acceptancePath: join(repo, tpl.acceptanceRel),
      manifest: structuredClone(tpl.manifest),
    })
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

test('verifies a recorded evidence chain without treating the ignored DMG as Git content', async () => {
  await withPromoted(({ repo, dmg }) => {
    unlinkSync(dmg)
    const result = checkSageReleaseEvidence(repo)
    assert.equal(result.passed, true, result.violations.join('\n'))
    assert.equal(result.skipped, undefined)
  })
})

test('rejects three-way digest mismatch even when all evidence file hashes were updated', async () => {
  await withPromoted(({ repo, manifest }) => {
    const path = join(repo, manifest.acceptanceRef)
    const result = JSON.parse(readFileSync(path, 'utf8'))
    result.artifact.sha256 = 'f'.repeat(64)
    writeJson(path, result)
    const record = manifest.files.find(item => item.path === manifest.acceptanceRef)
    record.sha256 = sha256File(path)
    record.bytes = readFileSync(path).length
    writeJson(join(repo, RELEASE_MANIFEST_PATH), manifest)
    assert.equal(checkSageReleaseEvidence(repo).passed, false)
  })
})

function changeEvidence(repo, manifest, ref, update) {
  const path = join(repo, ref)
  const value = JSON.parse(readFileSync(path, 'utf8'))
  update(value)
  writeJson(path, value)
  const record = manifest.files.find(item => item.path === ref)
  record.sha256 = sha256File(path)
  record.bytes = readFileSync(path).length
  writeJson(join(repo, RELEASE_MANIFEST_PATH), manifest)
}

for (const [name, change, error] of [
  ['failed acceptance', value => { value.passed = false }, /passed=true/u],
  ['installed tree drift', value => { value.artifact.installedTreeSha256 = 'f'.repeat(64) }, /installed app tree/u],
  ['expected source drift', value => { value.expectedSourceCommit = 'f'.repeat(40) }, /expected source commit/u],
  ['incomplete cleanup', value => { value.cleanup.firstProcessGroupEmpty = false }, /cleanup firstProcessGroupEmpty/u],
  ['missing phase evidence', value => { delete value.knowledge }, /release-evidence/u],
]) {
  test(`rejects ${name} even with a matching file checksum`, async () => {
    await withPromoted(({ repo, manifest }) => {
      changeEvidence(repo, manifest, manifest.acceptanceRef, change)
      const result = checkSageReleaseEvidence(repo)
      assert.equal(result.passed, false)
      assert.match(result.violations.join('\n'), error)
    })
  })
}

test('rejects untracked evidence rather than accepting a local-only file', async () => {
  await withPromoted(({ repo, manifest }) => {
    git(repo, ['rm', '--cached', '--', manifest.metadataRef])
    const result = checkSageReleaseEvidence(repo)
    assert.equal(result.passed, false)
    assert.match(result.violations.join('\n'), /ls-files/u)
  })
})

test('rejects a source commit that is not an ancestor of the evidence checkout', async () => {
  await withPromoted(({ repo }) => {
    git(repo, ['checkout', '--orphan', 'unrelated'])
    git(repo, ['commit', '-qm', 'unrelated recorded evidence'])
    const result = checkSageReleaseEvidence(repo)
    assert.equal(result.passed, false)
    assert.match(result.violations.join('\n'), /merge-base/u)
  })
})

test('rejects changed or missing evidence bytes', async () => {
  await withPromoted(({ repo, manifest }) => {
    const path = join(repo, manifest.metadataRef)
    writeFileSync(path, '{}')
    assert.equal(checkSageReleaseEvidence(repo).passed, false)
    unlinkSync(path)
    assert.equal(checkSageReleaseEvidence(repo).passed, false)
  })
})

test('rejects a path outside the evidence directory', async () => {
  await withPromoted(({ repo, manifest }) => {
    manifest.files[0].path = '../../outside.json'
    writeJson(join(repo, RELEASE_MANIFEST_PATH), manifest)
    const result = checkSageReleaseEvidence(repo)
    assert.equal(result.passed, false)
    assert.match(result.violations.join('\n'), /repository-relative/u)
  })
})

test('rejects a symlinked evidence parent even when it remains inside the repository', async () => {
  await withPromoted(({ repo, manifest }) => {
    const bundle = dirname(join(repo, manifest.acceptanceRef))
    const outside = join(repo, 'local-only-evidence')
    renameSync(bundle, outside)
    symlinkSync(relative(dirname(bundle), outside), bundle, 'dir')
    const result = checkSageReleaseEvidence(repo)
    assert.equal(result.passed, false)
    assert.match(result.violations.join('\n'), /symlink/u)
  })
})

test('rejects a malformed manifest and a missing repository root', async () => {
  for (const input of [undefined, null, '', ' ']) assert.equal(checkSageReleaseEvidence(input).passed, false)
  await withMutationFixture({ prefix: 'sage-release-invalid-manifest' }, ({ repo }) => {
    mkdirSync(dirname(join(repo, RELEASE_MANIFEST_PATH)), { recursive: true })
    for (const value of ['{', '{}']) {
      writeFileSync(join(repo, RELEASE_MANIFEST_PATH), value)
      assert.equal(checkSageReleaseEvidence(repo).passed, false)
    }
  })
})

for (const locator of ['docs/x.dmg', 'packaging-sage/release/other.dmg']) {
  test(`rejects a self-consistent but unconfigured DMG locator: ${locator}`, async () => {
    await withPromoted(({ repo, manifest }) => {
      manifest.artifact.path = locator
      manifest.artifact.name = locator.split('/').at(-1)
      changeEvidence(repo, manifest, manifest.receiptRef, value => { value.artifact.name = manifest.artifact.name })
      changeEvidence(repo, manifest, manifest.acceptanceRef, value => { value.artifact.dmg = locator })
      git(repo, ['add', '--', 'docs/notes/implemented/packaging/evidence'])
      const result = checkSageReleaseEvidence(repo)
      assert.equal(result.passed, false)
      assert.match(result.violations.join('\n'), /configured release/u)
    })
  })
}

test('rejects unstaged evidence edits even when their file checksums agree', async () => {
  await withPromoted(({ repo, manifest }) => {
    changeEvidence(repo, manifest, manifest.acceptanceRef, value => { value.startedAt = '2026-11-05T00:00:01.000Z' })
    const result = checkSageReleaseEvidence(repo)
    assert.equal(result.passed, false)
    assert.match(result.violations.join('\n'), /diff --quiet/u)
    git(repo, ['add', '--', 'docs/notes/implemented/packaging/evidence'])
    assert.equal(checkSageReleaseEvidence(repo).passed, true)
  })
})
