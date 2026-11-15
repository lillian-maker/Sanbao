import { createHmac } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { createDomainWebhookSource, loadDomainWebhookSources } from '../src/main/domain/webhook-source.js'
import type { DomainTrigger } from '../src/main/domain/types.js'

const roots: string[] = []
const handles: { stop: () => void }[] = []

function fixture(sources: readonly unknown[] | null, port?: number) {
  const root = mkdtempSync(join(tmpdir(), 'sage-wh-src-'))
  roots.push(root)
  const sourcesFile = join(root, 'webhook-sources.json')
  if (sources !== null) {
    writeFileSync(sourcesFile, JSON.stringify({ version: 'sage.domain.webhook.v1', port, sources }), { mode: 0o600 })
  }
  return sourcesFile
}

const GH = { sourceId: 'gh-main', kind: 'github', secret: 'whsec-test', workspaceRoot: '/tmp/ws', expertRef: 'standard', matterRef: null }

function sign(secret: string, body: string): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`
}

async function post(port: number, sourceId: string, body: string, headers: Record<string, string>) {
  return fetch(`http://127.0.0.1:${port}/${sourceId}`, { method: 'POST', body, headers })
}

function deliveryHeaders(secret: string, body: string, event = 'push', deliveryId = 'delivery-1') {
  return {
    'content-type': 'application/json',
    'x-hub-signature-256': sign(secret, body),
    'x-github-event': event,
    'x-github-delivery': deliveryId,
  }
}

afterEach(() => {
  for (const handle of handles.splice(0)) handle.stop()
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

describe('loadDomainWebhookSources', () => {
  it('missing/invalid documents and bad entries yield zero sources', () => {
    const missing = fixture(null)
    expect(loadDomainWebhookSources(missing).sources).toEqual([])
    const bad = fixture([{ ...GH, kind: 'gitlab' }])
    expect(loadDomainWebhookSources(bad).sources).toEqual([])
    const dup = fixture([GH, GH])
    expect(loadDomainWebhookSources(dup).sources).toEqual([])
    const badSecret = fixture([{ ...GH, secret: '' }])
    expect(loadDomainWebhookSources(badSecret).sources).toEqual([])
    const ok = fixture([GH])
    const loaded = loadDomainWebhookSources(ok)
    expect(loaded.sources).toHaveLength(1)
    expect(loaded.sources[0]!.kind).toBe('github')
  })
})

describe('createDomainWebhookSource', () => {
  it('zero declared sources means no listener and an empty roster', async () => {
    const triggers: DomainTrigger[] = []
    const src = createDomainWebhookSource({ sourcesFile: fixture(null), ingest: (t) => { triggers.push(t) }, now: () => '2026-11-15T12:00:00.000Z' })
    handles.push(src)
    src.start()
    expect(src.status()).toEqual([])
    expect(src.port()).toBeNull()
  })

  it('verifies HMAC, ingests one Trigger per delivery id, rejects bad signatures', async () => {
    const triggers: DomainTrigger[] = []
    const sourcesFile = fixture([GH], 0)
    const src = createDomainWebhookSource({ sourcesFile, ingest: (t) => { triggers.push(t) }, now: () => '2026-11-15T12:00:00.000Z' })
    handles.push(src)
    src.start()
    await new Promise((resolve) => setTimeout(resolve, 50))
    const port = src.port()
    expect(port).not.toBeNull()

    const body = JSON.stringify({ repository: { full_name: 'acme/widgets' }, ref: 'refs/heads/main' })
    // Bad signature → 401, nothing ingested.
    const bad = await post(port!, 'gh-main', body, { ...deliveryHeaders('wrong-secret', body), 'x-github-event': 'push' })
    expect(bad.status).toBe(401)
    expect(triggers).toHaveLength(0)

    // Good signature → 202 + Trigger with delivery-GUID identity.
    const good = await post(port!, 'gh-main', body, deliveryHeaders('whsec-test', body, 'push', 'guid-1'))
    expect(good.status).toBe(202)
    expect(triggers).toHaveLength(1)
    const trigger = triggers[0]!
    expect(trigger.sourceId).toBe('webhook:gh-main')
    expect(trigger.sourceEventId).toBe('delivery:guid-1')
    expect(trigger.threadKey).toBe('webhook:gh-main:push')
    expect(trigger.summary).toContain('acme/widgets')
    expect(trigger.scope).toMatchObject({ kind: 'webhook', sourceId: 'gh-main', eventName: 'push', workspaceRoot: '/tmp/ws', expertRef: 'standard' })
    expect(trigger.instruction).toContain('refs/heads/main')

    // Provider retry of the same delivery id mints the same Trigger key —
    // the engine dedupes; the Source still reports accepted.
    const retry = await post(port!, 'gh-main', body, deliveryHeaders('whsec-test', body, 'push', 'guid-1'))
    expect(retry.status).toBe(202)
    expect(triggers).toHaveLength(2)
    expect(triggers[1]!.sourceEventId).toBe(triggers[0]!.sourceEventId)

    // Unknown source and wrong method.
    expect((await post(port!, 'nope', body, deliveryHeaders('whsec-test', body))).status).toBe(404)
    expect((await fetch(`http://127.0.0.1:${port}/gh-main`, { method: 'GET' })).status).toBe(405)
  })

  it('status reports armed sources once listening and named failure otherwise', async () => {
    const sourcesFile = fixture([GH], 0)
    const src = createDomainWebhookSource({ sourcesFile, ingest: () => {}, now: () => '2026-11-15T12:00:00.000Z' })
    handles.push(src)
    src.start()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(src.status()).toEqual([{ sourceId: 'gh-main', armed: true, reason: null }])
  })
})
