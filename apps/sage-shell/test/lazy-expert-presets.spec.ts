import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { loadOverlayPatches } from '@deepseek-ai/dsh-app-boot'

import {
  buildSeatPluginsFromTemplate,
  installLazyExpertPresets,
  parseLazyExpertPresetsCatalog,
} from '../src/host/lazy-expert-presets.js'
import { observeRuntimeEffective } from '../src/host/runtime-effective.js'

const REPO_ROOT = resolve(fileURLToPath(new URL('../../..', import.meta.url)))
const PRESETS_FILE = join(REPO_ROOT, 'apps/sage-shell/config/sage-expert-presets.patch.yml')

describe('MEM100-02 folded lazy expert presets', () => {
  it('folds 6527-line duplicate YAML into < 100 lines with exact entryListSchema structural equivalence', async () => {
    const raw = readFileSync(PRESETS_FILE, 'utf8')
    expect(raw.split('\n').length).toBeLessThan(100)
    expect(loadOverlayPatches('sage-test', PRESETS_FILE)).toEqual([])

    const catalog = parseLazyExpertPresetsCatalog(raw)
    expect(catalog).not.toBeNull()
    expect(catalog!.seats).toHaveLength(53)
    expect(catalog!.seats[0]?.id).toBe('mgt-001')
    expect(catalog!.seats.at(-1)?.id).toBe('agt-050')

    const genMod = await import(pathToFileURL(join(REPO_ROOT, 'scripts/experts/build-expert-presets.mjs')).href) as {
      pluginsBlockFor: (persona: string, suffix?: string | null) => string
    }
    const agt001 = catalog!.seats.find((s) => s.id === 'agt-001')!
    expect(agt001.suffix).toBeDefined()

    const scratch = mkdtempSync(join(tmpdir(), 'sage-lazy-preset-eq-'))
    try {
      const sampleFile = join(scratch, 'sample.patch.yml')
      writeFileSync(
        sampleFile,
        `- insert:\n    - id: preset-agt-001\n      config:\n        plugins:\n${genMod.pluginsBlockFor(agt001.prefix, agt001.suffix)}\n`,
      )
      const yamlRendered = loadOverlayPatches('sage-test', sampleFile) as Array<{
        insert?: Array<{ config?: { plugins?: unknown[] } }>
      }>
      const expectedPlugins = yamlRendered[0]?.insert?.[0]?.config?.plugins
      const builtPlugins = buildSeatPluginsFromTemplate(catalog!.templatePlugins, agt001)
      expect(builtPlugins).toEqual(expectedPlugins)
    } finally {
      rmSync(scratch, { recursive: true, force: true })
    }
  })

  it('advertises all 57 presets (4 eager + 53 lazy) at boot with 0 eager registrations, mounts on demand via prototype-inherited Cordis wrappers, and respects user local overrides', async () => {
    const definitions = new Map<string, { config: Record<string, unknown>; context?: unknown }>()
    const registerCalls: string[] = []

    const standardCtx = {
      baseUrl: 'file:///profile/node_modules/@deepseek-ai/dsh-web-app/presets/',
      get: (name: string) => (name === 'agentPresets' ? Object.create(registryImpl) : undefined),
    }
    definitions.set('standard', { config: { id: 'standard', order: 1 }, context: standardCtx })
    definitions.set('ptc', { config: { id: 'ptc', order: 2 } })
    definitions.set('minimal', { config: { id: 'minimal', order: 3 } })
    definitions.set('cordis', { config: { id: 'cordis', order: 4 } })
    // Simulate a user localPatchPath override for agt-002
    definitions.set('agt-002', { config: { id: 'agt-002', order: 105, name: '用户覆盖枢衡' } })

    const registryImpl = {
      defaultId: 'standard',
      definitions,
      async register(def: Record<string, unknown>) {
        const id = String(def.id)
        registerCalls.push(id)
        definitions.set(id, { config: def, context: standardCtx })
        return async () => { definitions.delete(id) }
      },
      async list() {
        return [...definitions.values()].map((entry) => ({
          id: String(entry.config.id),
          ...(typeof entry.config.name === 'string' ? { name: entry.config.name } : {}),
          ...(typeof entry.config.order === 'number' ? { order: entry.config.order } : {}),
        }))
      },
      async remoteExportList() {
        const rows = await this.list()
        return { presets: rows.map((r) => ({ ...r, isDefault: r.id === this.defaultId })) }
      },
      async resolve(id?: string) {
        const wanted = id ?? this.defaultId
        if (!definitions.has(wanted)) throw new Error(`Unknown agent preset: ${wanted}`)
        return { id: wanted }
      },
      async mount(_agentCtx: unknown, id?: string) {
        const wanted = id ?? this.defaultId
        if (!definitions.has(wanted)) throw new Error(`Unknown agent preset: ${wanted}`)
        return { id: wanted }
      },
    }

    // Cordis returns Object.create(registryImpl) for each caller fiber's ctx.get('agentPresets')
    const hostRootCtx = { get: (name: string) => (name === 'agentPresets' ? Object.create(registryImpl) : undefined) }
    const sessionControllerCtx = { get: (name: string) => (name === 'agentPresets' ? Object.create(registryImpl) : undefined) }

    const dispose = installLazyExpertPresets(hostRootCtx, PRESETS_FILE)

    // Boot observation sees all 57 presets (4 shipped + 53 experts) while registerCalls is still 0!
    const effective = await observeRuntimeEffective(hostRootCtx)
    expect(effective.kind).toBe('observed')
    if (effective.kind === 'observed') {
      expect(effective.presets).toHaveLength(57)
      expect(effective.presets.find((p) => p.id === 'standard')?.isDefault).toBe(true)
      expect(effective.presets.some((p) => p.id === 'mgt-001')).toBe(true)
      expect(effective.presets.some((p) => p.id === 'agt-001')).toBe(true)
      expect(effective.presets.some((p) => p.id === 'agt-050')).toBe(true)
    }
    expect(registerCalls).toEqual([])

    // User local override on agt-002 is NOT overwritten when resolved from another Cordis plugin ctx
    const consumerPresets = sessionControllerCtx.get('agentPresets') as typeof registryImpl
    await consumerPresets.resolve('agt-002')
    expect(registerCalls).toEqual([])
    expect((await consumerPresets.list()).find((r) => r.id === 'agt-002')?.name).toBe('用户覆盖枢衡')

    // Concurrent resolve + mount on agt-001 single-flights exactly 1 registration
    const [res1, res2] = await Promise.all([
      consumerPresets.resolve('agt-001'),
      consumerPresets.mount({}, 'agt-001'),
    ])
    expect(res1).toEqual({ id: 'agt-001' })
    expect(res2).toEqual({ id: 'agt-001' })
    expect(registerCalls).toEqual(['agt-001'])
    expect(definitions.has('agt-001')).toBe(true)

    await dispose()
    expect(definitions.has('agt-001')).toBe(false)
  })
})
