/**
 * `sage-profile-normalization` 的反向自测：这条检查必须能说「不」。
 *
 * 每条用例都从一份最小但真实的文件集合出发，只破坏一件事，然后断言那件事被判红。
 * 没有这些用例，判据改坏了也没人知道——本仓把这种形态叫「仪器假绿」。
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  MATERIALIZE_FILE,
  NORMALIZATION_HOME,
  RETIRED_PACKAGING_FILES,
  checkProfileNormalizationSingleSource,
} from './sage-profile-normalization.mjs'

const HOME_SOURCE = [
  'export function projectKnownPlatformNativePayloads(nodeModules) { return nodeModules }',
  'export function removeExactPnpmInstallerArtifacts(nodeModules) { return nodeModules }',
  'export function normalizeInstalledProfile(nodeModules) {',
  '  projectKnownPlatformNativePayloads(nodeModules)',
  '  removeExactPnpmInstallerArtifacts(nodeModules)',
  '}',
].join('\n')

const MATERIALIZE_SOURCE = [
  'export async function materializeProfile(input) {',
  '  await (input.install ?? defaultInstall)(stage)',
  "  normalizeInstalledProfile(join(stage, 'node_modules'))",
  '}',
].join('\n')

function fixtures(overrides = {}) {
  return {
    [NORMALIZATION_HOME]: HOME_SOURCE,
    [MATERIALIZE_FILE]: MATERIALIZE_SOURCE,
    'apps/sage-shell/src/other.ts': 'export const unrelated = 1',
    ...overrides,
  }
}

function run(files) {
  const present = Object.keys(files).filter((path) => files[path] !== null)
  return checkProfileNormalizationSingleSource({
    listFiles: () => present,
    readFile: (path) => (path in files ? files[path] : null),
  })
}

test('a healthy tree passes, and the reason states the scanned denominator', () => {
  const outcome = run(fixtures())
  assert.equal(outcome.status, 'pass', JSON.stringify(outcome.violations))
  assert.match(outcome.reason, /exactly one home/)
  assert.ok(outcome.discovered > 0, 'the check must report a non-zero denominator')
})

test('a second definition anywhere in scope is rejected', () => {
  // The real regression shape: someone re-adds a packaging-side copy.
  const files = fixtures({ 'packaging-sage/scripts/copy.mjs': HOME_SOURCE })
  const outcome = run(files)
  assert.equal(outcome.status, 'fail')
  assert.ok(
    outcome.violations.some((violation) => /packaging-sage\/scripts\/copy\.mjs defines/.test(violation)),
    JSON.stringify(outcome.violations),
  )
})

test('a retired packaging file reappearing is rejected even if nothing imports it', () => {
  const files = fixtures({ [RETIRED_PACKAGING_FILES[0]]: HOME_SOURCE })
  const outcome = run(files)
  assert.equal(outcome.status, 'fail')
  assert.ok(outcome.violations.some((violation) => /still exists/.test(violation)))
})

test('removing the in-transaction call is rejected', () => {
  // This is the exact regression that would silently skip the packaging chain: its install
  // callback bypasses defaultInstall, so a normalization living only there never runs.
  const files = fixtures({
    [MATERIALIZE_FILE]: 'export async function materializeProfile(input) {\n  await (input.install ?? defaultInstall)(stage)\n}',
  })
  const outcome = run(files)
  assert.equal(outcome.status, 'fail')
  assert.ok(outcome.violations.some((violation) => /must normalize inside the transaction/.test(violation)))
})

test('normalizing before the install hook is rejected', () => {
  // Order matters: an install after the normalization would undo it.
  const files = fixtures({
    [MATERIALIZE_FILE]: [
      'export async function materializeProfile(input) {',
      "  normalizeInstalledProfile(join(stage, 'node_modules'))",
      '  await (input.install ?? defaultInstall)(stage)',
      '}',
    ].join('\n'),
  })
  const outcome = run(files)
  assert.equal(outcome.status, 'fail')
  assert.ok(outcome.violations.some((violation) => /normalizes before the install hook/.test(violation)))
})

test('a missing home is rejected rather than treated as nothing to check', () => {
  const files = fixtures({ [NORMALIZATION_HOME]: null })
  const outcome = run(files)
  assert.equal(outcome.status, 'fail')
  // The reason names the missing file; the violation names what it must contain.
  assert.match(outcome.reason, /single home is missing/)
  assert.ok(outcome.violations.some((violation) => /must exist and define/.test(violation)))
})

test('an empty scope is rejected, never reported as a vacuous pass', () => {
  // P-11: "scanned nothing" and "scanned everything and it was clean" must be different readings.
  const outcome = checkProfileNormalizationSingleSource({
    listFiles: () => [],
    readFile: () => null,
  })
  assert.equal(outcome.status, 'fail')
  assert.ok(outcome.violations.some((violation) => /empty scope/.test(violation)))
})

test('a home that defines the names as calls rather than declarations is rejected', () => {
  // A file that merely *calls* these symbols must not satisfy "it defines them".
  const files = fixtures({
    [NORMALIZATION_HOME]: [
      'projectKnownPlatformNativePayloads(nodeModules)',
      'removeExactPnpmInstallerArtifacts(nodeModules)',
      'normalizeInstalledProfile(nodeModules)',
    ].join('\n'),
  })
  const outcome = run(files)
  assert.equal(outcome.status, 'fail')
  assert.ok(outcome.violations.some((violation) => /does not define/.test(violation)))
})
