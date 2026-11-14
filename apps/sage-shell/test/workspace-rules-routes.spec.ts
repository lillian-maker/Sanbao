/** Figma workspace-rules domain (帧 17): `/.sage/workspace-rules` — device-local convention
 *  rules behind local-system admission. Drives the REAL runner through the REAL route with
 *  the REAL wiring so the store round-trip is proven end to end. */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { createUnavailableFirstService } from '../src/appservice/composition.js'
import { handleSageServiceRequest } from '../src/appservice/route-skeleton.js'
import { createSageAppServiceProviders } from '../src/main/app-service.js'
import { createKnowledgeAndCollaborationWiring } from '../src/main/main-collaboration-knowledge-wiring.js'
import type { SagePaths } from '../src/profile/paths.js'

const caller = { correlation: 'workspace-rules:one' } as const

const cleanups: Array<() => Promise<void>> = []
afterEach(async () => {
  let cleanup = cleanups.pop()
  while (cleanup !== undefined) {
    await cleanup()
    cleanup = cleanups.pop()
  }
})

async function freshRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'sage-workspace-rules-route-'))
  cleanups.push(() => rm(root, { recursive: true, force: true }))
  return root
}

function assemble(root: string): ReturnType<typeof createUnavailableFirstService> {
  const wiring = createKnowledgeAndCollaborationWiring({ root } as SagePaths)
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
    ...wiring.workspaceRulesWiring,
  })
}

function call(
  providers: ReturnType<typeof createUnavailableFirstService>,
  path: string,
  method: string,
  body?: unknown,
  callerBinding: typeof caller | null = caller,
) {
  return handleSageServiceRequest(
    new Request(`dsh-app://app${path}`, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    }),
    { callerBinding, providers },
  )
}

describe('workspace rules routes', () => {
  it('GET /.sage/workspace-rules answers an honest empty read on a fresh root', async () => {
    const response = await call(assemble(await freshRoot()), '/.sage/workspace-rules', 'GET')
    expect(response.status).toBe(200)
    const body = await response.json() as Record<string, unknown>
    expect(body.state).toBe('read')
    expect(body.rules).toEqual([])
    expect(typeof body.capturedAt).toBe('string')
  })

  it('POST rule-create → GET read round-trips a WR- rule through the real store', async () => {
    const root = await freshRoot()
    const providers = assemble(root)
    const created = await call(providers, '/.sage/workspace-rules', 'POST', {
      action: 'rule-create', workspaceRef: 'ws-alpha', title: '回复使用德语', body: '本工作区的回复一律使用德语。',
    })
    expect(created.status).toBe(200)
    const createdBody = await created.json() as Record<string, unknown>
    expect(createdBody.state).toBe('saved')
    const ruleId = createdBody.id as string
    expect(ruleId).toMatch(/^WR-[A-Z0-9]{8}$/u)

    const read = await call(providers, '/.sage/workspace-rules', 'GET')
    const body = await read.json() as { state: string, rules: Array<Record<string, unknown>> }
    expect(body.state).toBe('read')
    expect(body.rules).toHaveLength(1)
    expect(body.rules[0]?.ruleId).toBe(ruleId)
    expect(body.rules[0]?.workspaceRef).toBe('ws-alpha')
  })

  it('POST rule-update appends a version and rule-rollback restores it as a new version', async () => {
    const providers = assemble(await freshRoot())
    const created = await call(providers, '/.sage/workspace-rules', 'POST', {
      action: 'rule-create', workspaceRef: 'ws-alpha', title: '规则', body: 'v1 body',
    })
    const { id: ruleId } = await created.json() as { id: string }

    await call(providers, '/.sage/workspace-rules', 'POST', { action: 'rule-update', ruleId, body: 'v2 body' })
    const rolled = await call(providers, '/.sage/workspace-rules', 'POST', { action: 'rule-rollback', ruleId, version: 1 })
    expect((await rolled.json() as Record<string, unknown>).state).toBe('saved')

    const read = await call(providers, '/.sage/workspace-rules', 'GET')
    const body = await read.json() as { rules: Array<{ body: string, versions: Array<{ version: number }> }> }
    expect(body.rules[0]?.body).toBe('v1 body')
    expect(body.rules[0]?.versions.map((v) => v.version)).toEqual([1, 2, 3])
  })

  it('POST with a malformed body is refused before admission', async () => {
    const providers = assemble(await freshRoot())
    for (const body of [
      { action: 'rule-create', workspaceRef: 'ws-alpha', title: '', body: 'x' },
      { action: 'rule-update', ruleId: 'WR-!!!!!!!!' },
      { action: 'rule-remove', ruleId: 'WR-AAAAAAAA', extra: 1 },
      { action: 'unknown-act', ruleId: 'WR-AAAAAAAA' },
      'not json at all',
    ]) {
      const response = await call(providers, '/.sage/workspace-rules', 'POST', body)
      expect(response.status).toBe(400)
    }
  })

  it('a missing caller binding is denied, never served', async () => {
    const providers = assemble(await freshRoot())
    const response = await call(providers, '/.sage/workspace-rules', 'GET', undefined, null)
    expect(response.status).not.toBe(200)
  })
})
