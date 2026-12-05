import { createDecipheriv, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import {
  DEFAULT_DISPLAY_PREFERENCE_VALUES,
  STYLE_DEFAULT_DENSITY,
  resolveEffectiveDensity,
} from '../src/appservice/contracts.js'
import { createPreferences } from '../src/main/settings/preferences.js'

const cleanups: Array<() => Promise<void>> = []

afterEach(async () => {
  let cleanup = cleanups.pop()
  while (cleanup !== undefined) {
    await cleanup()
    cleanup = cleanups.pop()
  }
})

async function fresh() {
  const dir = await mkdtemp(join(tmpdir(), 'sage-density-follow-'))
  cleanups.push(() => rm(dir, { recursive: true, force: true }))
  const store = createPreferences({
    file: join(dir, 'display.prefs'),
    now: () => '2026-12-06T00:00:00.000Z',
    randomKey: () => randomBytes(32),
  })
  return { dir, store }
}

describe('the density follow model', () => {
  it('resolves follow through the single style table and keeps an explicit value', () => {
    expect(DEFAULT_DISPLAY_PREFERENCE_VALUES.density).toBe('follow')
    for (const style of ['sage', 'sharp-electric', 'fashion-editorial', 'comfortable-legible', 'minimal-focus'] as const) {
      expect(resolveEffectiveDensity('follow', style)).toBe(STYLE_DEFAULT_DENSITY[style])
    }
    expect(resolveEffectiveDensity('follow', 'dark')).toBe('comfortable')
    expect(resolveEffectiveDensity('compact', 'fashion-editorial')).toBe('compact')
    expect(resolveEffectiveDensity('comfortable', 'minimal-focus')).toBe('comfortable')
  })

  it('reads an absent record as follow and saves a follow request back unchanged', async () => {
    const { store } = await fresh()
    expect(store.snapshot(false).requested.density).toBe('follow')
    expect(store.save({ density: 'follow' }, false)?.requested.density).toBe('follow')
    expect(store.snapshot(false).requested.density).toBe('follow')
  })

  it('keeps an explicit density when only the style changes', async () => {
    const { store } = await fresh()
    store.save({ density: 'compact' }, false)
    const afterStyle = store.save({ style: 'fashion-editorial' }, false)
    expect(afterStyle?.requested.density).toBe('compact')
    expect(afterStyle?.requested.style).toBe('fashion-editorial')
  })

  it('persists a follow request inside the v2 envelope so an older build still opens the record', async () => {
    const { dir, store } = await fresh()
    expect(store.save({ density: 'follow' }, false)).not.toBeUndefined()
    const key = readFileSync(join(dir, '.device-key'))
    const envelope = JSON.parse(readFileSync(join(dir, 'display.prefs'), 'utf8')) as {
      readonly iv: string, readonly tag: string, readonly data: string,
    }
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'base64'))
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'))
    const opened = JSON.parse(Buffer.concat([
      decipher.update(Buffer.from(envelope.data, 'base64')),
      decipher.final(),
    ]).toString('utf8')) as { readonly schemaVersion: string, readonly values: { readonly density: string } }
    expect(opened.schemaVersion).toBe('sage.preferences.v2')
    expect(opened.values.density).toBe('follow')
  })
})
