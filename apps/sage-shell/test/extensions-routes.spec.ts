/** P04 wave (2026-10-21): the `/.sage/extensions` local extensions store — GET only.
 *
 * The store reads exactly one home: the instance-local patch layer `cordis.local.patch.yml`
 * under the Sage root (ADR-0162 D3). This spec drives the REAL reader through the REAL route
 * so the empty/unavailable discipline is proven at both ends: missing-or-empty reads as a true
 * zero, readable declarations read as items, and every unrecognized shape fails closed under
 * its own named code — never as a guessed empty.
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createUnavailableFirstService } from '../src/appservice/composition.js'
import { handleSageServiceRequest } from '../src/appservice/route-skeleton.js'
import { createSageAppServiceProviders } from '../src/main/app-service.js'
import { readExtensionsUserLayer, writeExtensionsCategoryLayer } from '../src/main/extensions.js'

const caller = { correlation: 'extensions:one' } as const

const cleanups: Array<() => Promise<void>> = []
afterEach(async () => {
  let cleanup = cleanups.pop()
  while (cleanup !== undefined) {
    await cleanup()
    cleanup = cleanups.pop()
  }
})

/** A Sage root whose user layer can be written per case; the reader only needs `root`. */
async function freshRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'sage-extensions-'))
  cleanups.push(() => rm(root, { recursive: true, force: true }))
  return root
}

function assembleExtensionsProviders(root: string): ReturnType<typeof createUnavailableFirstService> {
  return createSageAppServiceProviders({
    viewState: { status: 'ready', message: 'private-runtime-message', retryable: false },
    vault: {
      status: () => 'signed-out',
      snapshot: () => ({ status: 'signed-out' as const, displayName: null }),
      identitySession: () => null,
      signOut: () => undefined,
    } as never,
    adapter: { startLogin: async () => ({ ok: false as const, code: 'probe' }) } as never,
    callerBinding: caller,
    framePolicySnapshot: () => ({ ready: true, contaminated: false, generation: 7 }) as never,
    extensions: () => readExtensionsUserLayer({ root } as never),
  })
}

function call(
  providers: ReturnType<typeof createUnavailableFirstService>,
  init: RequestInit = {},
  callerBinding: typeof caller | null = caller,
) {
  return handleSageServiceRequest(
    new Request('dsh-app://app/.sage/extensions', init),
    { callerBinding, providers },
  )
}

type Categories = Record<string, { state: string, code?: string, count?: number, items?: unknown[] }>

async function readCategories(root: string): Promise<Categories> {
  const response = await call(assembleExtensionsProviders(root))
  expect(response.status).toBe(200)
  const body = await response.json() as { state?: string, capturedAt?: string, entries?: Categories }
  expect(body.state).toBe('read')
  expect(typeof body.capturedAt).toBe('string')
  return body.entries ?? {}
}

describe('GET /.sage/extensions — admission and method discipline', () => {
  it('denies an unverified caller', async () => {
    const response = await call(assembleExtensionsProviders(await freshRoot()), {}, null)
    expect(response.status).toBe(403)
  })

  it('rejects methods outside GET', async () => {
    const response = await call(assembleExtensionsProviders(await freshRoot()), { method: 'POST' })
    expect(response.status).toBe(405)
    expect(response.headers.get('allow')).toContain('GET')
  })

  it('answers the route-specific stable denial while the provider is absent', async () => {
    const response = await call(createUnavailableFirstService(null))
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    const body = await response.json() as Record<string, unknown>
    expect(Object.keys(body).sort()).toEqual(['code', 'correlation', 'retryable', 'stage'])
    expect(body).toMatchObject({
      code: 'extensions-store-unavailable',
      stage: 'local-system',
      retryable: true,
    })
  })
})

describe('the plugins home reads (empty is a fact) and every other home is named absent', () => {
  it('reads a missing user layer as a true zero while the three absent homes stay named', async () => {
    const categories = await readCategories(await freshRoot())
    expect(categories.plugins).toEqual({ state: 'read', items: [] })
    expect(categories.skills).toEqual({ state: 'unavailable', code: 'extensions-home-absent' })
    expect(categories.connectors).toEqual({ state: 'unavailable', code: 'extensions-home-absent' })
    expect(categories.agents).toEqual({ state: 'unavailable', code: 'extensions-home-absent' })
  })

  it('reads a comments-only or empty-array user layer as the same true zero', async () => {
    for (const content of ['# 用户层：P1 留空。\n[]\n', '\n', '[]']) {
      const root = await freshRoot()
      await writeFile(join(root, 'cordis.local.patch.yml'), content)
      const categories = await readCategories(root)
      expect(categories.plugins).toEqual({ state: 'read', items: [] })
    }
  })

  it('reads declared insert-wrapped entries as items, never as an error', async () => {
    const root = await freshRoot()
    await writeFile(join(root, 'cordis.local.patch.yml'), JSON.stringify([
      { insert: [{ id: 'sanbao-fixture-plugin', name: 'Fixture Plugin', version: '1.0.0' }] },
      { insert: [{ id: 'second-plugin' }] },
    ]))
    const categories = await readCategories(root)
    expect(categories.plugins).toEqual({
      state: 'read',
      items: [
        { id: 'sanbao-fixture-plugin', displayName: 'Fixture Plugin', version: '1.0.0', origin: 'user' },
        { id: 'second-plugin', displayName: 'second-plugin', version: '', origin: 'user' },
      ],
    })
  })

  it('fails closed with its own name when the content is not parseable (negative control)', async () => {
    const root = await freshRoot()
    await writeFile(join(root, 'cordis.local.patch.yml'), 'plugins:\n  - id: yaml-form\n')
    const categories = await readCategories(root)
    expect(categories.plugins).toEqual({ state: 'unavailable', code: 'extensions-plugins-unparseable' })
  })

  it('fails closed with its own name when the structure is not a declaration list (negative control)', async () => {
    for (const content of ['{"plugins": []}', '[3]', '[{"config": {}}]']) {
      const root = await freshRoot()
      await writeFile(join(root, 'cordis.local.patch.yml'), content)
      const categories = await readCategories(root)
      expect(categories.plugins).toEqual({ state: 'unavailable', code: 'extensions-plugins-unsupported-shape' })
    }
  })

  it('rejects invalid UTF-8 bytes as extensions-plugins-unreadable instead of decoding with replacement characters (ADR-0426 D5)', async () => {
    const root = await freshRoot()
    const raw = Buffer.concat([Buffer.from('[{"id":"plugin-1","name":"'), Buffer.from([0xff]), Buffer.from('"}]')])
    await writeFile(join(root, 'cordis.local.patch.yml'), raw)
    const categories = await readCategories(root)
    expect(categories.plugins).toEqual({ state: 'unavailable', code: 'extensions-plugins-unreadable' })

    const commentRoot = await freshRoot()
    const commentRaw = Buffer.concat([Buffer.from('# '), Buffer.from([0xff]), Buffer.from('\n[]\n')])
    await writeFile(join(commentRoot, 'cordis.local.patch.yml'), commentRaw)
    const commentCategories = await readCategories(commentRoot)
    expect(commentCategories.plugins).toEqual({ state: 'unavailable', code: 'extensions-plugins-unreadable' })
  })

  it('writes and reads back connectors (MCP), skills, and agents declarations atomically (Stage 2)', async () => {
    const root = await freshRoot()
    expect(writeExtensionsCategoryLayer({ root } as never, 'connectors', [{ id: 'mcp:shopify_admin', name: 'Shopify Admin MCP', version: '1.2.0' }])).toBe(true)
    expect(writeExtensionsCategoryLayer({ root } as never, 'skills', [{ id: '1688-sourcing', name: '1688 采购比价', version: '1.0.0' }])).toBe(true)
    expect(writeExtensionsCategoryLayer({ root } as never, 'agents', [{ id: 'agt-015', name: '采购比价专家', version: '2.0.0' }])).toBe(true)

    const categories = await readCategories(root)
    expect(categories.connectors).toEqual({
      state: 'read',
      items: [{ id: 'mcp:shopify_admin', displayName: 'Shopify Admin MCP', version: '1.2.0', origin: 'user' }],
    })
    expect(categories.skills).toEqual({
      state: 'read',
      items: [{ id: '1688-sourcing', displayName: '1688 采购比价', version: '1.0.0', origin: 'user' }],
    })
    expect(categories.agents).toEqual({
      state: 'read',
      items: [{ id: 'agt-015', displayName: '采购比价专家', version: '2.0.0', origin: 'user' }],
    })
  })
})
