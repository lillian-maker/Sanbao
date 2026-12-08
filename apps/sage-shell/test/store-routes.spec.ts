/** Sage Store: `/.sage/store` through the REAL route, the REAL local-system runners and the REAL
 *  main-process Store client, with only the website's HTTP answers faked. */
import { describe, expect, it } from 'vitest'

import { createUnavailableFirstService } from '../src/appservice/composition.js'
import { handleSageServiceRequest } from '../src/appservice/route-skeleton.js'
import { createSageAppServiceProviders } from '../src/main/app-service.js'
import { createStoreService, resolveStoreOrigin, type StorePickedFile, type StoreServiceDeps } from '../src/main/store/store-service.js'

const caller = { correlation: 'store:one' } as const
const ACCOUNT = '11111111-2222-4333-8444-555555555555'
const OTHER = '99999999-2222-4333-8444-555555555555'
const FILE_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'

interface Seen { readonly url: URL, readonly init: RequestInit }

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

function assemble(options: {
  readonly answer?: (seen: Seen) => Response | Promise<Response>
  readonly token?: string | null
  readonly identity?: () => string | null
  readonly pickFiles?: StoreServiceDeps['pickFiles']
  readonly vaultStatus?: () => string
} = {}) {
  const seen: Seen[] = []
  const service = createStoreService({
    origin: 'https://store.example',
    accessToken: () => (options.token === undefined ? 'access-token-1' : options.token),
    identity: options.identity ?? (() => 'user-1'),
    fetch: async (url, init) => {
      const entry = { url: new URL(url), init }
      seen.push(entry)
      if (options.answer === undefined) throw new Error('no network in this test')
      return options.answer(entry)
    },
    ...(options.pickFiles === undefined ? {} : { pickFiles: options.pickFiles }),
  })
  const providers = createSageAppServiceProviders({
    viewState: { status: 'ready', message: 'private-runtime-message', retryable: false },
    vault: {
      status: options.vaultStatus ?? (() => 'signed-in'),
      snapshot: () => ({ status: 'signed-in' as const, displayName: null }),
      identitySession: () => null,
      signOut: () => undefined,
    } as never,
    adapter: { startLogin: async () => ({ ok: false as const, code: 'probe' }) } as never,
    callerBinding: caller,
    framePolicySnapshot: () => ({ ready: true, contaminated: false, generation: 7 }) as never,
    storeServiceRead: service.read,
    storeServiceWrite: service.write,
  })
  return { providers, seen }
}

async function call(
  providers: ReturnType<typeof createUnavailableFirstService>,
  method: 'GET' | 'POST',
  query: string,
  body?: unknown,
): Promise<{ status: number, body: Record<string, unknown> }> {
  const response = await handleSageServiceRequest(
    new Request(`dsh-app://app/.sage/store${query}`, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    }),
    { callerBinding: caller, providers },
  )
  return { status: response.status, body: await response.json() as Record<string, unknown> }
}

const accountsBody = {
  user: { id: '7', display_name: 'LL' },
  accounts: [
    { id: ACCOUNT, name: 'LL 的个人账户', kind: 'personal', role: 'owner' },
    { id: OTHER, name: 'Team', kind: 'team', role: 'member' },
  ],
}
const workflowsBody = {
  authenticated: true,
  account_id: ACCOUNT,
  product_updates: false,
  items: [{ slug: 'content-review', status: 'listed', name_zh: '内容审核', name_en: 'Content review', signup: null, runnable: true, unit_price: 2, trial_available: true }],
}

describe('Sage Store route', () => {
  it('GET catalog reads accounts, then workflows for the first account, under the bearer token', async () => {
    const { providers, seen } = assemble({
      answer: ({ url }) => url.pathname.endsWith('/accounts') ? json(accountsBody) : json(workflowsBody),
    })
    const reply = await call(providers, 'GET', '?view=catalog')
    expect(reply.status).toBe(200)
    expect(reply.body).toMatchObject({ state: 'read', view: 'catalog', value: { account: ACCOUNT, workflows: workflowsBody.items } })
    expect(seen.map(({ url }) => url.pathname)).toEqual(['/api/desktop/store/accounts', '/api/desktop/store/workflows'])
    const headers = seen.map(({ init }) => new Headers(init.headers))
    expect(headers.every((h) => h.get('authorization') === 'Bearer access-token-1')).toBe(true)
    expect(headers[0]?.get('x-billing-account')).toBeNull()
    expect(headers[1]?.get('x-billing-account')).toBe(ACCOUNT)
  })

  it('GET catalog keeps the named account while it is still one of the user\'s', async () => {
    const { providers, seen } = assemble({
      answer: ({ url }) => url.pathname.endsWith('/accounts') ? json(accountsBody) : json(workflowsBody),
    })
    const reply = await call(providers, 'GET', `?view=catalog&account=${OTHER}`)
    expect((reply.body.value as Record<string, unknown>).account).toBe(OTHER)
    expect(new Headers(seen[1]?.init.headers).get('x-billing-account')).toBe(OTHER)
  })

  it('GET runs, run, quote, usage and funding map to the service paths and queries', async () => {
    const { providers, seen } = assemble({ answer: () => json({ items: [] }) })
    for (const query of [
      `?view=runs&account=${ACCOUNT}&offset=20&filter=review&workflow=content-review`,
      `?view=run&account=${ACCOUNT}&runId=R0123456789`.replace('R0123456789', 'R012345678'),
      `?view=quote&account=${ACCOUNT}&quoteId=Q7K2&lang=en`,
      `?view=usage&account=${ACCOUNT}&group=source`,
      `?view=funding&account=${ACCOUNT}&workflow=content-review`,
    ]) {
      const reply = await call(providers, 'GET', query)
      expect(reply.body.state).toBe('read')
    }
    expect(seen.map(({ url }) => url.pathname + url.search)).toEqual([
      '/api/desktop/store/runs?offset=20&view=review&workflow=content-review',
      '/api/desktop/store/runs/R012345678',
      '/api/desktop/store/quotes/Q7K2?lang=en',
      '/api/desktop/store/usage?group=source',
      '/api/desktop/store/funding?workflow=content-review',
    ])
    expect(seen.every(({ init }) => new Headers(init.headers).get('x-billing-account') === ACCOUNT)).toBe(true)
  })

  it('rejects malformed reads and acts before any network call', async () => {
    const { providers, seen } = assemble({ answer: () => json({}) })
    for (const query of [
      '',
      '?view=nope',
      '?view=runs',
      `?view=runs&account=not-a-uuid`,
      `?view=runs&account=${ACCOUNT}&offset=-1`,
      `?view=runs&account=${ACCOUNT}&filter=everything`,
      `?view=run&account=${ACCOUNT}&runId=../../admin`,
      `?view=catalog&account=${ACCOUNT}&extra=1`,
      `?view=catalog&view=catalog`,
    ]) {
      const reply = await call(providers, 'GET', query)
      expect(reply.status, query).toBe(400)
      expect(reply.body.code).toBe('invalid-store-request')
    }
    for (const body of [
      '{not json',
      { action: 'run', quoteId: 'Q1' },
      { action: 'run', account: ACCOUNT, quoteId: 'Q1', extra: true },
      { action: 'quote', account: ACCOUNT, workflow: 'content-review', category: '服装', fileIds: [] },
      { action: 'quote', account: ACCOUNT, workflow: 'content-review', category: '服装', fileIds: [FILE_ID, FILE_ID] },
      { action: 'appeal', account: ACCOUNT, runId: 'R012345678', reason: '   ' },
      { action: 'materials', account: ACCOUNT, runId: 'R012345678' },
      { action: 'file-pick', account: ACCOUNT, purpose: 'anything', path: '/etc/passwd' },
      { action: 'charge', account: ACCOUNT },
    ]) {
      const reply = await call(providers, 'POST', '', body)
      expect(reply.status, JSON.stringify(body)).toBe(400)
      expect(reply.body.code).toBe('invalid-store-request')
    }
    expect(seen).toEqual([])
  })

  it('POST acts forward their service-shaped JSON bodies', async () => {
    const { providers, seen } = assemble({ answer: () => json({ quote: { quote_id: 'Q7K2' } }, 201) })
    const acts: unknown[] = [
      { action: 'signup', account: ACCOUNT, workflow: 'listing-copy', notify: true },
      { action: 'quote', account: ACCOUNT, workflow: 'content-review', category: '服装', fileIds: [FILE_ID] },
      { action: 'run', account: ACCOUNT, quoteId: 'Q7K2' },
      { action: 'cancel', account: ACCOUNT, runId: 'R012345678' },
      { action: 'accept', account: ACCOUNT, runId: 'R012345678' },
      { action: 'appeal', account: ACCOUNT, runId: 'R012345678', reason: '第 2 张误判', units: ['2'] },
      { action: 'materials', account: ACCOUNT, runId: 'R012345678', note: '补充说明' },
      { action: 'retry', account: ACCOUNT, runId: 'R012345678', lang: 'en' },
    ]
    for (const act of acts) {
      const reply = await call(providers, 'POST', '', act)
      expect(reply.body, JSON.stringify(act)).toMatchObject({ state: 'saved', action: (act as { action: string }).action })
    }
    expect(seen.map(({ url, init }) => [url.pathname, JSON.parse(String(init.body))])).toEqual([
      ['/api/desktop/store/signups', { workflow: 'listing-copy', notify: true }],
      ['/api/desktop/store/quotes', { workflow: 'content-review', category: '服装', file_ids: [FILE_ID], lang: 'zh' }],
      ['/api/desktop/store/runs', { quote_id: 'Q7K2' }],
      ['/api/desktop/store/runs/R012345678/cancel', {}],
      ['/api/desktop/store/runs/R012345678/accept', {}],
      ['/api/desktop/store/runs/R012345678/appeal', { reason: '第 2 张误判', units: ['2'] }],
      ['/api/desktop/store/runs/R012345678/materials', { note: '补充说明' }],
      ['/api/desktop/store/runs/R012345678/retry', { lang: 'en' }],
    ])
    expect(seen.every(({ init }) => init.method === 'POST')).toBe(true)
  })

  it('passes the service\'s own refusals through with their code and message', async () => {
    const { providers } = assemble({
      answer: ({ url }) => url.pathname.endsWith('/runs')
        ? json({ error: { code: 'INSUFFICIENT_CREDITS', message: 'Sage Credits 不足，请先充值。', request_id: 'x' } }, 402)
        : json({ state: 'refused', code: 'desktop-scope-missing' }, 403),
    })
    expect((await call(providers, 'POST', '', { action: 'run', account: ACCOUNT, quoteId: 'Q7K2' })).body)
      .toEqual({ state: 'refused', code: 'INSUFFICIENT_CREDITS', message: 'Sage Credits 不足，请先充值。' })
    expect((await call(providers, 'GET', `?view=usage&account=${ACCOUNT}`)).body)
      .toEqual({ state: 'refused', code: 'desktop-scope-missing' })
  })

  it('answers store-unavailable when the service is unreachable or answers something else', async () => {
    for (const answer of [
      () => { throw new TypeError('fetch failed') },
      () => new Response('<html>502</html>', { status: 502 }),
      () => json(['not', 'an', 'object']),
    ]) {
      const { providers } = assemble({ answer })
      const reply = await call(providers, 'GET', `?view=usage&account=${ACCOUNT}`)
      expect(reply.body).toMatchObject({ code: 'store-unavailable', stage: 'local-system', retryable: true })
    }
  })

  it('discards an answer that raced a sign-in change', async () => {
    let who = 'user-1'
    const { providers } = assemble({
      identity: () => who,
      answer: () => { who = 'user-2'; return json({ items: [] }) },
    })
    expect((await call(providers, 'GET', `?view=usage&account=${ACCOUNT}`)).body).toMatchObject({ code: 'store-unavailable' })

    let status = 'signed-in'
    const raced = assemble({ vaultStatus: () => status, answer: () => { status = 'signed-out'; return json({ items: [] }) } })
    expect((await call(raced.providers, 'GET', `?view=usage&account=${ACCOUNT}`)).body).toMatchObject({ code: 'store-unavailable' })
  })

  it('refuses without a token instead of calling the service', async () => {
    const { providers, seen } = assemble({ token: null, answer: () => json({}) })
    expect((await call(providers, 'GET', `?view=usage&account=${ACCOUNT}`)).body).toEqual({ state: 'refused', code: 'store-sign-in-required' })
    expect(seen).toEqual([])
  })

  it('file-pick uploads what the user chose, one multipart request per file, and names what it skipped', async () => {
    const picked: StorePickedFile[] = [
      { name: 'a.png', size: 4, read: async () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]) },
      { name: 'huge.jpg', size: 21 * 1024 * 1024, read: async () => { throw new Error('must not be read') } },
      { name: 'b.webp', size: 4, read: async () => new Uint8Array([1, 2, 3, 4]) },
    ]
    const forms: FormData[] = []
    const { providers, seen } = assemble({
      pickFiles: async (purpose) => { expect(purpose).toBe('input'); return picked },
      answer: async ({ init }) => {
        const form = await new Request('http://x/', { method: 'POST', body: init.body as BodyInit, headers: init.headers }).formData()
        forms.push(form)
        const file = form.get('file') as File
        if (file.name === 'b.webp') return json({ error: { code: 'INPUT_INVALID', message: '只支持 JPG、PNG、WebP 图片。' } }, 422)
        return json({ file: { id: FILE_ID, filename: file.name, size: file.size, content_type: 'image/png', expires_at: '2026-12-31T00:00:00+00:00' } }, 201)
      },
    })
    const reply = await call(providers, 'POST', '', { action: 'file-pick', account: ACCOUNT, purpose: 'input' })
    expect(reply.body).toEqual({
      state: 'saved',
      action: 'file-pick',
      files: [{ id: FILE_ID, filename: 'a.png', size: 4, contentType: 'image/png', expiresAt: '2026-12-31T00:00:00+00:00' }],
      failed: [
        { filename: 'huge.jpg', code: 'store-file-too-large' },
        { filename: 'b.webp', code: 'INPUT_INVALID', message: '只支持 JPG、PNG、WebP 图片。' },
      ],
    })
    expect(seen.map(({ url }) => url.pathname)).toEqual(['/api/desktop/store/files', '/api/desktop/store/files'])
    expect(new Headers(seen[0]?.init.headers).get('content-type')).toMatch(/^multipart\/form-data; boundary=/u)
    expect(forms.map((form) => form.get('purpose'))).toEqual(['input', 'input'])
  })

  it('file-pick answers cancelled when the user dismisses the dialog', async () => {
    const { providers, seen } = assemble({ pickFiles: async () => null, answer: () => json({}) })
    expect((await call(providers, 'POST', '', { action: 'file-pick', account: ACCOUNT, purpose: 'appeal' })).body)
      .toEqual({ state: 'cancelled', action: 'file-pick' })
    expect(seen).toEqual([])
  })

  it('answers the named unavailable code while the provider is absent', async () => {
    const reply = await call(createUnavailableFirstService(null), 'GET', `?view=usage&account=${ACCOUNT}`)
    expect(reply.body).toMatchObject({ code: 'store-unavailable' })
  })
})

describe('resolveStoreOrigin', () => {
  it('accepts https origins and loopback http, and falls back to the production origin otherwise', () => {
    expect(resolveStoreOrigin(undefined)).toBe('https://sagegogo.com')
    expect(resolveStoreOrigin('https://staging.sagegogo.com')).toBe('https://staging.sagegogo.com')
    expect(resolveStoreOrigin('http://127.0.0.1:8000')).toBe('http://127.0.0.1:8000')
    expect(resolveStoreOrigin('http://localhost:8000/')).toBe('http://localhost:8000')
    for (const bad of ['http://evil.example', 'https://sagegogo.com/api', 'https://u:p@sagegogo.com', 'ftp://x', 'nonsense']) {
      expect(resolveStoreOrigin(bad), bad).toBe('https://sagegogo.com')
    }
  })
})
