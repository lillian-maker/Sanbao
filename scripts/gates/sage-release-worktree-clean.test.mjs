import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { withMutationFixture } from '../lib/mutation-fixture.mjs'
import { checkSageReleaseWorktreeClean } from './sage-release-worktree-clean.mjs'

const MANIFEST = 'apps/sage-shell/package.json'

function git(repo, args) {
  return execFileSync('git', [
    '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false',
    '-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', ...args,
  ], {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

async function withSource(callback) {
  return withMutationFixture({ prefix: 'sage-release-worktree' }, async ({ repo }) => {
    git(repo, ['init', '-q'])
    mkdirSync(join(repo, 'apps/sage-shell'), { recursive: true })
    writeFileSync(join(repo, MANIFEST), '{}\n')
    git(repo, ['add', '--', MANIFEST])
    git(repo, ['commit', '-qm', 'fixture baseline'])
    return callback(repo)
  })
}

test('rejects missing repoRoot instead of inspecting the caller checkout', () => {
  for (const input of [undefined, null, '', ' ']) {
    assert.equal(checkSageReleaseWorktreeClean(input).passed, false)
  }
})

test('rejects untracked source hidden by machine-specific Git excludes', async () => {
  await withSource((repo) => {
    const ignore = join(repo, 'machine-ignore')
    writeFileSync(ignore, 'hidden-source.ts\n')
    git(repo, ['config', 'core.excludesFile', ignore])
    writeFileSync(join(repo, 'apps/sage-shell/hidden-source.ts'), 'export {}\n')
    assert.equal(git(repo, ['status', '--porcelain=v1', '--untracked-files=all', '--', 'apps/sage-shell']), '')
    assert.equal(checkSageReleaseWorktreeClean(repo).passed, false)
  })
})

test('passes a committed Sage tree and leaves unrelated documents outside its scope', async () => {
  await withSource((repo) => {
    assert.equal(checkSageReleaseWorktreeClean(repo).passed, true)
    writeFileSync(join(repo, 'release-note.md'), 'local documentation\n')
    assert.equal(checkSageReleaseWorktreeClean(repo).passed, true)
  })
})

for (const staged of [false, true]) {
  test(`rejects ${staged ? 'staged' : 'unstaged'} changes to tracked Sage input`, async () => {
    await withSource((repo) => {
      writeFileSync(join(repo, MANIFEST), '{"changed":true}\n')
      if (staged) git(repo, ['add', '--', MANIFEST])
      const result = checkSageReleaseWorktreeClean(repo)
      assert.equal(result.passed, false)
      assert.match(result.violations.join('\n'), /package\.json/u)
    })
  })
}

test('rejects a directory without Git metadata', async () => {
  await withMutationFixture({ prefix: 'sage-release-no-git' }, ({ repo }) => {
    const result = checkSageReleaseWorktreeClean(repo)
    assert.equal(result.passed, false)
    assert.ok(result.violations.length > 0)
  })
})

test('rejects a Git checkout without the Sage input instead of passing an empty scope', async () => {
  await withMutationFixture({ prefix: 'sage-release-missing' }, ({ repo }) => {
    git(repo, ['init', '-q'])
    writeFileSync(join(repo, 'README.md'), 'fixture\n')
    git(repo, ['add', '--', 'README.md'])
    git(repo, ['commit', '-qm', 'fixture baseline'])
    assert.equal(checkSageReleaseWorktreeClean(repo).passed, false)
  })
})

test('rejects untracked Sage source even when tracked diff is empty', async () => {
  await withSource((repo) => {
    writeFileSync(join(repo, 'apps/sage-shell/untracked.ts'), 'export {}\n')
    assert.equal(git(repo, ['diff', '--name-only']), '')
    const result = checkSageReleaseWorktreeClean(repo)
    assert.equal(result.passed, false)
    assert.match(result.violations.join('\n'), /untracked\.ts/u)
  })
})
