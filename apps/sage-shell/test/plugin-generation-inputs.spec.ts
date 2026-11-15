/** T17 (ADR-0486): the install ledger + the generation-input applier.
 *
 *  `unmetDshRequirements` mirrors the pinned runtime's evaluatePluginCompatibility
 *  semantics (vendor …/app-boot/src/plugin-compatibility.ts): engines.dsh decides
 *  alone when present; otherwise every @deepseek-ai/dsh / dsh-* peer must satisfy the
 *  pin with prereleases participating; `workspace:` peers mean the current runtime;
 *  absent, unparsable or unsatisfied ranges are unmet — fail closed. The pnpm half of
 *  createPluginApplyInputs is not unit-spawned here; the manifest-merge rules up to
 *  the spawn boundary are. */
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  PLUGIN_INSTALLS_SCHEMA,
  PluginInstallError,
  createPluginApplyInputs,
  readPluginInstallLedger,
  unmetDshRequirements,
  writePluginInstallLedger,
} from '../src/profile/plugin-generation-inputs.js'

const NOW = '2026-11-15T00:00:00.000Z'
const ENTRY = { name: 'dsh-read-url', spec: 'latest', mountId: 'dsh-read-url', requestedAt: NOW } as const

describe('profile/plugin-installs ledger', () => {
  it('a missing ledger reads as an empty set; a written one round-trips atomically', async () => {
    const root = mkdtempSync(join(tmpdir(), 'sage-t17-ledger-'))
    expect(await readPluginInstallLedger(root)).toEqual({ state: 'read', entries: [] })
    expect(await writePluginInstallLedger(root, [ENTRY])).toBe(true)
    expect(await readPluginInstallLedger(root)).toEqual({ state: 'read', entries: [ENTRY] })
    expect(await writePluginInstallLedger(root, [])).toBe(true)
    expect(await readPluginInstallLedger(root)).toEqual({ state: 'read', entries: [] })
  })

  it('malformed content fails closed — never an empty set, never a guessed row', async () => {
    const root = mkdtempSync(join(tmpdir(), 'sage-t17-ledger-'))
    writeFileSync(join(root, 'plugin-installs.json'), '{not json')
    expect(await readPluginInstallLedger(root)).toEqual({ state: 'unreadable', code: 'plugin-ledger-unreadable' })
    writeFileSync(join(root, 'plugin-installs.json'), JSON.stringify({ schema: PLUGIN_INSTALLS_SCHEMA, entries: [{ name: 'x' }] }))
    expect(await readPluginInstallLedger(root)).toEqual({ state: 'unreadable', code: 'plugin-ledger-unreadable' })
    writeFileSync(join(root, 'plugin-installs.json'), JSON.stringify({ schema: 'other', entries: [] }))
    expect(await readPluginInstallLedger(root)).toEqual({ state: 'unreadable', code: 'plugin-ledger-unreadable' })
  })
})

describe('profile/unmetDshRequirements — pinned runtime semantics', () => {
  const PIN = '0.2.1-rc.5'

  it('engines.dsh decides alone — peers are not consulted when it is present', () => {
    expect(unmetDshRequirements({
      engines: { dsh: '>=0.2.0' },
      peerDependencies: { '@deepseek-ai/dsh': '<0.1.0' },
    })).toEqual({})
    expect(unmetDshRequirements({
      engines: { dsh: '<0.2.0' },
      peerDependencies: { '@deepseek-ai/dsh': '*' },
    })).toEqual({ 'engines.dsh': '<0.2.0' })
  })

  it('without engines.dsh every dsh peer must satisfy the pin — prereleases participate', () => {
    // node-semver includePrerelease: >=0.2.0, * and ~0.2.0 (>=0.2.0 <0.3.0) admit
    // 0.2.1-rc.5; a 0.1-train range (<0.2.0 upper bound) rejects it.
    expect(unmetDshRequirements({ peerDependencies: { '@deepseek-ai/dsh': '>=0.2.0' } })).toEqual({})
    expect(unmetDshRequirements({ peerDependencies: { '@deepseek-ai/dsh': '*' } })).toEqual({})
    expect(unmetDshRequirements({ peerDependencies: { '@deepseek-ai/dsh': '~0.2.0' } })).toEqual({})
    expect(unmetDshRequirements({ peerDependencies: { '@deepseek-ai/dsh': '^0.1.5' } }))
      .toEqual({ '@deepseek-ai/dsh': '^0.1.5' })
    expect(unmetDshRequirements({ peerDependencies: { '@deepseek-ai/dsh-web-app': '<0.3.0' } })).toEqual({})
  })

  it('workspace: peers mean the current runtime — upstream exempts them explicitly', () => {
    expect(unmetDshRequirements({
      peerDependencies: { '@deepseek-ai/dsh': 'workspace:*', '@deepseek-ai/dsh-shell': 'workspace:^' },
    })).toEqual({})
  })

  it('non-dsh peers are not the harness contract — only @deepseek-ai/dsh* gates', () => {
    expect(unmetDshRequirements({ peerDependencies: { react: '>=99', 'some-pkg': 'workspace:*' } })).toEqual({})
    expect(unmetDshRequirements({})).toEqual({})
    expect(unmetDshRequirements({ peerDependencies: {} })).toEqual({})
  })

  it('unparsable or empty ranges are unmet, never a silent pass', () => {
    expect(unmetDshRequirements({ peerDependencies: { '@deepseek-ai/dsh': 'not-a-range' } }))
      .toEqual({ '@deepseek-ai/dsh': 'not-a-range' })
    expect(unmetDshRequirements({ engines: { dsh: '' } })).toEqual({ 'engines.dsh': '' })
    expect(unmetDshRequirements({ peerDependencies: { '@deepseek-ai/dsh': ' ' } }))
      .toEqual({ '@deepseek-ai/dsh': ' ' })
  })

  it('malformed declarations throw by name — the transaction aborts with plugin-manifest-unreadable', () => {
    expect(() => unmetDshRequirements('not-an-object')).toThrowError(PluginInstallError)
    expect(() => unmetDshRequirements({ engines: { dsh: 42 } })).toThrowError(PluginInstallError)
    expect(() => unmetDshRequirements({ peerDependencies: { '@deepseek-ai/dsh': 42 } })).toThrowError(PluginInstallError)
    try {
      unmetDshRequirements(null)
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(PluginInstallError)
      expect((error as PluginInstallError).code).toBe('plugin-manifest-unreadable')
    }
  })

  it('the pinned version is the Sage train — '+PIN+' is the only runtime being judged', () => {
    // A range written for a future train refuses THIS pin.
    expect(unmetDshRequirements({ engines: { dsh: '>=0.3.0' } })).toEqual({ 'engines.dsh': '>=0.3.0' })
    // A range spanning the release candidate admits it (prerelease participates).
    expect(unmetDshRequirements({ engines: { dsh: '>=0.2.0-rc.1 <0.3.0' } })).toEqual({})
  })
})

describe('profile/createPluginApplyInputs — pre-spawn manifest rules', () => {
  it('an empty dependency set is a no-op: no manifest touch, no pnpm', async () => {
    const stage = mkdtempSync(join(tmpdir(), 'sage-t17-stage-'))
    writeFileSync(join(stage, 'package.json'), JSON.stringify({ name: 'p', dependencies: { a: '1' } }))
    await createPluginApplyInputs({})(stage)
    // The manifest is byte-identical — nothing ran.
    const after = (await import('node:fs/promises')).readFile(join(stage, 'package.json'), 'utf8')
    expect(await after).toBe(JSON.stringify({ name: 'p', dependencies: { a: '1' } }))
  })

  it('a specifier collision on an existing dependency is named, never silently rewritten', async () => {
    const stage = mkdtempSync(join(tmpdir(), 'sage-t17-stage-'))
    writeFileSync(join(stage, 'package.json'), JSON.stringify({ name: 'p', dependencies: { 'dsh-read-url': '1.0.0' } }))
    await expect(createPluginApplyInputs({ 'dsh-read-url': '2.0.0' })(stage)).rejects.toMatchObject({
      code: 'plugin-dep-conflict',
    })
    // And the manifest was NOT rewritten — the conflict check precedes the write.
    const content = (await import('node:fs/promises')).readFile(join(stage, 'package.json'), 'utf8')
    expect(await content).toBe(JSON.stringify({ name: 'p', dependencies: { 'dsh-read-url': '1.0.0' } }))
  })

  it('an unreadable staged manifest fails by name before any install attempt', async () => {
    const stage = mkdtempSync(join(tmpdir(), 'sage-t17-stage-'))
    mkdirSync(join(stage, 'subdir'))
    await expect(createPluginApplyInputs({ 'dsh-read-url': 'latest' })(stage)).rejects.toMatchObject({
      code: 'plugin-manifest-unreadable',
    })
    writeFileSync(join(stage, 'package.json'), 'plain text')
    await expect(createPluginApplyInputs({ 'dsh-read-url': 'latest' })(stage)).rejects.toMatchObject({
      code: 'plugin-manifest-unreadable',
    })
  })
})
