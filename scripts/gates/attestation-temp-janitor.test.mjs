import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  ATTESTATION_TEMP_PREFIX,
  ATTESTATION_TEMP_RETENTION_MS,
  cleanupStaleAttestationDirs,
} from './attestation-temp-janitor.mjs'

const OLD = new Date(Date.now() - ATTESTATION_TEMP_RETENTION_MS - 60_000)

test('removes only stale attestation directories', () => {
  const root = mkdtempSync(join(tmpdir(), 'sage-janitor-test-'))
  const stale = join(root, `${ATTESTATION_TEMP_PREFIX}stale`)
  const fresh = join(root, `${ATTESTATION_TEMP_PREFIX}fresh`)
  const unrelated = join(root, 'unrelated')
  for (const dir of [stale, fresh, unrelated]) mkdirSync(dir)
  utimesSync(stale, OLD, OLD)
  utimesSync(unrelated, OLD, OLD)
  try {
    const result = cleanupStaleAttestationDirs({ tempRoot: root })
    assert.deepEqual(result.removed, [stale])
    assert.deepEqual(result.failed, [])
    assert.equal(existsSync(stale), false)
    assert.equal(existsSync(fresh), true)
    assert.equal(existsSync(unrelated), true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('does not follow a symlink named like an attestation root', () => {
  const root = mkdtempSync(join(tmpdir(), 'sage-janitor-test-'))
  const target = join(root, 'target')
  const link = join(root, `${ATTESTATION_TEMP_PREFIX}link`)
  mkdirSync(target)
  writeFileSync(join(target, 'keep.txt'), 'keep')
  symlinkSync(target, link)
  utimesSync(target, OLD, OLD)
  try {
    const result = cleanupStaleAttestationDirs({ tempRoot: root })
    assert.deepEqual(result.removed, [])
    assert.equal(existsSync(link), true)
    assert.equal(existsSync(join(target, 'keep.txt')), true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('reports a removal failure without throwing', () => {
  const root = mkdtempSync(join(tmpdir(), 'sage-janitor-test-'))
  const stale = join(root, `${ATTESTATION_TEMP_PREFIX}stale`)
  mkdirSync(stale)
  utimesSync(stale, OLD, OLD)
  try {
    const result = cleanupStaleAttestationDirs({
      tempRoot: root,
      remove: () => { throw new Error('locked') },
    })
    assert.deepEqual(result.removed, [])
    assert.deepEqual(result.failed, [stale])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
