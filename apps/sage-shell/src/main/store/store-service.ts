/** Sage Store client for the main process: turns one `/.sage/store` read or act into calls on
 *  the website's `/api/desktop/store/*`, under the signed-in user's bearer token.
 *
 *  Every answer is one of three things: the service's JSON (`read` / `saved`), the service's own
 *  refusal (`refused`, with its code and user-facing message), or `undefined` when the service
 *  could not be reached or answered something that is not the Store's JSON. `undefined` lets the
 *  local-system kernel answer its named `store-unavailable`. */
import type {
  StoreFilePurpose,
  StoreReadOutcome,
  StoreReadRequest,
  StoreUploadFailure,
  StoreUploadedFile,
  StoreWriteOutcome,
  StoreWriteRequest,
} from '../../appservice/store-contracts.js'
import { STORE_MAX_APPEAL_FILES, STORE_MAX_INPUT_FILES, STORE_READ_VIEWS, STORE_WRITE_ACTIONS } from '../../appservice/store-contracts.js'

export const STORE_API_PREFIX = '/api/desktop/store/'
export const STORE_DEFAULT_ORIGIN = 'https://sagegogo.com'
export const STORE_INPUT_MAX_BYTES = 20 * 1024 * 1024
export const STORE_APPEAL_MAX_BYTES = 5 * 1024 * 1024
const JSON_TIMEOUT_MS = 30_000
const UPLOAD_TIMEOUT_MS = 120_000

/** A file the user chose in the main-owned dialog; bytes are read only after the size check. */
export interface StorePickedFile {
  readonly name: string
  readonly size: number
  readonly read: () => Promise<Uint8Array>
}

export interface StoreServiceDeps {
  readonly origin: string
  /** The current access token; `null` while signed out. */
  readonly accessToken: () => string | null
  /** Who is signed in; an answer is discarded when this changed while the call was in flight. */
  readonly identity: () => string | null
  readonly fetch: (url: string, init: RequestInit) => Promise<Response>
  /** `null` when the user dismissed the dialog. */
  readonly pickFiles?: (purpose: StoreFilePurpose) => Promise<readonly StorePickedFile[] | null>
}

export interface StoreService {
  readonly read: (request: StoreReadRequest) => Promise<StoreReadOutcome | undefined>
  readonly write: (request: StoreWriteRequest) => Promise<StoreWriteOutcome | undefined>
}

/** `SAGE_STORE_ORIGIN` override: an https origin, or a loopback http origin for a local server. */
export function resolveStoreOrigin(raw: string | undefined): string {
  if (raw === undefined || raw.trim() === '') return STORE_DEFAULT_ORIGIN
  try {
    const url = new URL(raw.trim())
    const loopback = url.protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === 'localhost')
    if ((url.protocol !== 'https:' && !loopback) || url.username !== '' || url.password !== ''
      || (url.pathname !== '/' && url.pathname !== '') || url.search !== '' || url.hash !== '') {
      return STORE_DEFAULT_ORIGIN
    }
    return url.origin
  } catch {
    return STORE_DEFAULT_ORIGIN
  }
}

type Reply =
  | { readonly kind: 'ok', readonly body: Readonly<Record<string, unknown>> }
  | { readonly kind: 'refused', readonly code: string, readonly message?: string }

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const ERROR_CODE = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/u

/** The two refusal shapes the service sends: desktop auth `{state:'refused', code}` and the
 *  Store's `{error:{code, message}}`. */
function refusalOf(body: unknown): { readonly code: string, readonly message?: string } | undefined {
  if (!isObject(body)) return undefined
  if (body.state === 'refused' && typeof body.code === 'string' && ERROR_CODE.test(body.code)) return { code: body.code }
  const error = body.error
  if (!isObject(error) || typeof error.code !== 'string' || !ERROR_CODE.test(error.code)) return undefined
  const message = typeof error.message === 'string' && error.message.trim() !== '' ? error.message.slice(0, 300) : undefined
  return message === undefined ? { code: error.code } : { code: error.code, message }
}

function fileOf(value: unknown): StoreUploadedFile | undefined {
  if (!isObject(value)) return undefined
  const { id, filename, size, content_type: contentType, expires_at: expiresAt } = value
  if (typeof id !== 'string' || typeof filename !== 'string' || typeof size !== 'number'
    || typeof contentType !== 'string' || typeof expiresAt !== 'string') return undefined
  return { id, filename, size, contentType, expiresAt }
}

export function createStoreService(deps: StoreServiceDeps): StoreService {
  const call = async (input: {
    readonly method: 'GET' | 'POST'
    readonly path: string
    readonly account?: string
    readonly query?: Readonly<Record<string, string>>
    readonly json?: Readonly<Record<string, unknown>>
    readonly form?: FormData
  }): Promise<Reply | undefined> => {
    const token = deps.accessToken()
    if (token === null || token === '') return { kind: 'refused', code: 'store-sign-in-required' }
    const who = deps.identity()
    const url = new URL(STORE_API_PREFIX + input.path, deps.origin)
    for (const [key, value] of Object.entries(input.query ?? {})) url.searchParams.set(key, value)
    const headers: Record<string, string> = { authorization: `Bearer ${token}`, accept: 'application/json' }
    if (input.account !== undefined) headers['x-billing-account'] = input.account
    let body: BodyInit | undefined
    if (input.json !== undefined) {
      headers['content-type'] = 'application/json'
      body = JSON.stringify(input.json)
    } else if (input.form !== undefined) {
      // Serialize through Request so the multipart boundary does not depend on the fetch in use.
      const encoded = new Request('http://store.invalid/', { method: 'POST', body: input.form })
      headers['content-type'] = encoded.headers.get('content-type') ?? ''
      body = new Uint8Array(await encoded.arrayBuffer())
    }
    let response: Response
    let parsed: unknown
    try {
      response = await deps.fetch(url.toString(), {
        method: input.method,
        headers,
        ...(body === undefined ? {} : { body }),
        redirect: 'error',
        signal: AbortSignal.timeout(input.form === undefined ? JSON_TIMEOUT_MS : UPLOAD_TIMEOUT_MS),
      })
      parsed = await response.json()
    } catch {
      return undefined
    }
    if (deps.identity() !== who) return undefined
    if (response.ok && isObject(parsed)) return { kind: 'ok', body: parsed }
    const refusal = refusalOf(parsed)
    if (refusal === undefined) return undefined
    return { kind: 'refused', ...refusal }
  }

  const refused = (reply: Extract<Reply, { kind: 'refused' }>) =>
    ({ state: 'refused' as const, code: reply.code, ...(reply.message === undefined ? {} : { message: reply.message }) })

  const readCatalog = async (account: string | undefined): Promise<StoreReadOutcome | undefined> => {
    const accounts = await call({ method: 'GET', path: 'accounts' })
    if (accounts === undefined) return undefined
    if (accounts.kind === 'refused') return refused(accounts)
    const rows = Array.isArray(accounts.body.accounts) ? accounts.body.accounts.filter(isObject) : []
    const ids = rows.map((row) => row.id).filter((id): id is string => typeof id === 'string')
    // The named account wins while it is still one of the user's; otherwise the first one.
    const chosen = account !== undefined && ids.includes(account) ? account : ids[0]
    const workflows = await call({ method: 'GET', path: 'workflows', ...(chosen === undefined ? {} : { account: chosen }) })
    if (workflows === undefined) return undefined
    if (workflows.kind === 'refused') return refused(workflows)
    return {
      state: 'read',
      view: 'catalog',
      value: {
        user: accounts.body.user ?? null,
        accounts: rows,
        account: chosen ?? null,
        workflows: Array.isArray(workflows.body.items) ? workflows.body.items : [],
        productUpdates: workflows.body.product_updates ?? null,
      },
    }
  }

  const read = async (request: StoreReadRequest): Promise<StoreReadOutcome | undefined> => {
    if (request.view === 'catalog') return readCatalog(request.account)
    const target = (() => {
      switch (request.view) {
        case 'runs':
          return { path: 'runs', query: { offset: String(request.offset), view: request.filter, ...(request.workflow === undefined ? {} : { workflow: request.workflow }) } }
        case 'run':
          return { path: `runs/${request.runId}` }
        case 'quote':
          return { path: `quotes/${request.quoteId}`, query: { lang: request.lang } }
        case 'usage':
          return { path: 'usage', query: { group: request.group } }
        case 'funding':
          return { path: 'funding', query: { workflow: request.workflow } }
      }
    })()
    const reply = await call({ method: 'GET', account: request.account, ...target })
    if (reply === undefined) return undefined
    return reply.kind === 'refused' ? refused(reply) : { state: 'read', view: request.view, value: reply.body }
  }

  const pickAndUpload = async (account: string, purpose: StoreFilePurpose): Promise<StoreWriteOutcome | undefined> => {
    if (deps.pickFiles === undefined) return undefined
    const picked = await deps.pickFiles(purpose)
    if (picked === null || picked.length === 0) return { state: 'cancelled', action: 'file-pick' }
    const maxFiles = purpose === 'input' ? STORE_MAX_INPUT_FILES : STORE_MAX_APPEAL_FILES
    const maxBytes = purpose === 'input' ? STORE_INPUT_MAX_BYTES : STORE_APPEAL_MAX_BYTES
    const files: StoreUploadedFile[] = []
    const failed: StoreUploadFailure[] = []
    for (const [index, file] of picked.entries()) {
      if (index >= maxFiles) {
        failed.push({ filename: file.name, code: 'store-too-many-files' })
        continue
      }
      if (file.size > maxBytes) {
        failed.push({ filename: file.name, code: 'store-file-too-large' })
        continue
      }
      let bytes: Uint8Array
      try {
        bytes = await file.read()
      } catch {
        failed.push({ filename: file.name, code: 'store-file-unreadable' })
        continue
      }
      const form = new FormData()
      form.set('purpose', purpose)
      form.set('file', new Blob([bytes]), file.name)
      const reply = await call({ method: 'POST', path: 'files', account, form })
      if (reply === undefined) {
        failed.push({ filename: file.name, code: 'store-unavailable' })
        continue
      }
      if (reply.kind === 'refused') {
        failed.push({ filename: file.name, code: reply.code, ...(reply.message === undefined ? {} : { message: reply.message }) })
        continue
      }
      const uploaded = fileOf(reply.body.file)
      if (uploaded === undefined) failed.push({ filename: file.name, code: 'store-unavailable' })
      else files.push(uploaded)
    }
    return { state: 'saved', action: 'file-pick', files, failed }
  }

  const write = async (request: StoreWriteRequest): Promise<StoreWriteOutcome | undefined> => {
    if (request.action === 'file-pick') return pickAndUpload(request.account, request.purpose)
    const target = (() => {
      switch (request.action) {
        case 'signup':
          return { path: 'signups', json: { workflow: request.workflow, notify: request.notify } }
        case 'quote':
          return { path: 'quotes', json: { workflow: request.workflow, category: request.category, file_ids: request.fileIds, lang: request.lang } }
        case 'run':
          return { path: 'runs', json: { quote_id: request.quoteId } }
        case 'cancel':
        case 'accept':
          return { path: `runs/${request.runId}/${request.action}`, json: {} }
        case 'appeal':
          return {
            path: `runs/${request.runId}/appeal`,
            json: {
              reason: request.reason,
              ...(request.units.length === 0 ? {} : { units: request.units }),
              ...(request.item === '' ? {} : { item: request.item }),
              ...(request.fileIds.length === 0 ? {} : { file_ids: request.fileIds }),
            },
          }
        case 'materials':
          return {
            path: `runs/${request.runId}/materials`,
            json: { ...(request.note === '' ? {} : { note: request.note }), ...(request.fileIds.length === 0 ? {} : { file_ids: request.fileIds }) },
          }
        case 'retry':
          return { path: `runs/${request.runId}/retry`, json: { lang: request.lang } }
      }
    })()
    const reply = await call({ method: 'POST', account: request.account, ...target })
    if (reply === undefined) return undefined
    return reply.kind === 'refused' ? refused(reply) : { state: 'saved', action: request.action, value: reply.body }
  }

  return { read, write }
}

const hasRefusalShape = (record: Record<string, unknown>): boolean =>
  typeof record.code === 'string' && (record.message === undefined || typeof record.message === 'string')

export function isStoreReadOutcome(value: unknown): value is StoreReadOutcome {
  if (!isObject(value)) return false
  if (value.state === 'refused') return hasRefusalShape(value)
  return value.state === 'read' && (STORE_READ_VIEWS as readonly unknown[]).includes(value.view) && isObject(value.value)
}

export function isStoreWriteOutcome(value: unknown): value is StoreWriteOutcome {
  if (!isObject(value)) return false
  if (value.state === 'refused') return hasRefusalShape(value)
  if (value.state === 'cancelled') return value.action === 'file-pick'
  if (value.state !== 'saved' || !(STORE_WRITE_ACTIONS as readonly unknown[]).includes(value.action)) return false
  if (value.action === 'file-pick') return Array.isArray(value.files) && Array.isArray(value.failed)
  return isObject(value.value)
}
