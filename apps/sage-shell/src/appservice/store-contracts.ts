/** Sage Store on the desktop: the `/.sage/store` wire grammar.
 *
 *  Main forwards each read and act to the website's `/api/desktop/store/*` with the signed-in
 *  user's bearer token, which never reaches the renderer. The renderer names the billing account
 *  it acts for; that id is only a candidate, and the Store service checks it against the user's
 *  active memberships before anything is read or charged. File bytes and paths never cross the
 *  wire: `file-pick` opens a main-owned dialog and uploads what the user chose. */

export const STORE_READ_VIEWS = ['catalog', 'runs', 'run', 'quote', 'usage', 'funding'] as const
export type StoreReadView = typeof STORE_READ_VIEWS[number]

export const STORE_WRITE_ACTIONS = ['signup', 'file-pick', 'quote', 'run', 'cancel', 'accept', 'appeal', 'materials', 'retry'] as const
export type StoreWriteAction = typeof STORE_WRITE_ACTIONS[number]

export type StoreLang = 'zh' | 'en'
export type StoreRunsFilter = 'all' | 'review' | 'appeals'
export type StoreUsageGroup = 'workflow' | 'key' | 'source'
export type StoreFilePurpose = 'input' | 'appeal'

export type StoreReadRequest =
  | { readonly view: 'catalog', readonly account?: string }
  | { readonly view: 'runs', readonly account: string, readonly offset: number, readonly filter: StoreRunsFilter, readonly workflow?: string }
  | { readonly view: 'run', readonly account: string, readonly runId: string }
  | { readonly view: 'quote', readonly account: string, readonly quoteId: string, readonly lang: StoreLang }
  | { readonly view: 'usage', readonly account: string, readonly group: StoreUsageGroup }
  | { readonly view: 'funding', readonly account: string, readonly workflow: string }

export type StoreWriteRequest =
  | { readonly action: 'signup', readonly account: string, readonly workflow: string, readonly notify: boolean }
  | { readonly action: 'file-pick', readonly account: string, readonly purpose: StoreFilePurpose }
  | { readonly action: 'quote', readonly account: string, readonly workflow: string, readonly category: string, readonly fileIds: readonly string[], readonly lang: StoreLang }
  | { readonly action: 'run', readonly account: string, readonly quoteId: string }
  | { readonly action: 'cancel' | 'accept', readonly account: string, readonly runId: string }
  | { readonly action: 'appeal', readonly account: string, readonly runId: string, readonly reason: string, readonly units: readonly string[], readonly item: string, readonly fileIds: readonly string[] }
  | { readonly action: 'materials', readonly account: string, readonly runId: string, readonly note: string, readonly fileIds: readonly string[] }
  | { readonly action: 'retry', readonly account: string, readonly runId: string, readonly lang: StoreLang }

/** What main answers after the Store service replied. `refused` carries the service's own
 *  error code (and its user-facing message when it sent one); the renderer maps codes to copy. */
export type StoreReadOutcome =
  | { readonly state: 'read', readonly view: StoreReadView, readonly value: Readonly<Record<string, unknown>> }
  | { readonly state: 'refused', readonly code: string, readonly message?: string }

export interface StoreUploadedFile {
  readonly id: string
  readonly filename: string
  readonly size: number
  readonly contentType: string
  readonly expiresAt: string
}

export interface StoreUploadFailure {
  readonly filename: string
  readonly code: string
  readonly message?: string
}

export type StoreWriteOutcome =
  | { readonly state: 'saved', readonly action: Exclude<StoreWriteAction, 'file-pick'>, readonly value: Readonly<Record<string, unknown>> }
  | { readonly state: 'saved', readonly action: 'file-pick', readonly files: readonly StoreUploadedFile[], readonly failed: readonly StoreUploadFailure[] }
  | { readonly state: 'cancelled', readonly action: 'file-pick' }
  | { readonly state: 'refused', readonly code: string, readonly message?: string }

export const STORE_MAX_INPUT_FILES = 20
export const STORE_MAX_APPEAL_FILES = 5
const STORE_MAX_REASON_CHARS = 2000

const ACCOUNT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u
const FILE_ID = ACCOUNT_ID
const WORKFLOW_SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/u
const RUN_ID = /^R[0-9A-Z]{9}$/u
const QUOTE_ID = /^[A-Za-z0-9]{2,8}$/u
const UNIT_REF = /^[0-9]{1,3}$/u

export const isStoreAccountId = (value: unknown): value is string => typeof value === 'string' && ACCOUNT_ID.test(value)
export const isStoreRunId = (value: unknown): value is string => typeof value === 'string' && RUN_ID.test(value)
export const isStoreQuoteId = (value: unknown): value is string => typeof value === 'string' && QUOTE_ID.test(value)
export const isStoreWorkflowSlug = (value: unknown): value is string => typeof value === 'string' && WORKFLOW_SLUG.test(value)

function onlyKeys(keys: Iterable<string>, allowed: readonly string[]): boolean {
  for (const key of keys) if (!allowed.includes(key)) return false
  return true
}

function lang(value: unknown): StoreLang | undefined {
  if (value === undefined || value === null) return 'zh'
  return value === 'zh' || value === 'en' ? value : undefined
}

function idList(value: unknown, max: number): readonly string[] | undefined {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > max) return undefined
  if (!value.every((item) => typeof item === 'string' && FILE_ID.test(item))) return undefined
  return new Set(value).size === value.length ? value as string[] : undefined
}

function text(value: unknown, max: number, required: boolean): string | undefined {
  if (value === undefined && !required) return ''
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if ((required && trimmed === '') || trimmed.length > max) return undefined
  return trimmed
}

/** GET grammar: one `view` plus exactly the parameters that view reads. */
export function parseStoreReadRequest(params: URLSearchParams): StoreReadRequest | undefined {
  const keys = [...params.keys()]
  if (new Set(keys).size !== keys.length) return undefined
  const view = params.get('view')
  const account = params.get('account') ?? undefined
  if (account !== undefined && !isStoreAccountId(account)) return undefined
  if (view === 'catalog') {
    if (!onlyKeys(keys, ['view', 'account'])) return undefined
    return account === undefined ? { view } : { view, account }
  }
  if (account === undefined) return undefined
  if (view === 'runs') {
    if (!onlyKeys(keys, ['view', 'account', 'offset', 'filter', 'workflow'])) return undefined
    const rawOffset = params.get('offset') ?? '0'
    if (!/^[0-9]{1,6}$/u.test(rawOffset)) return undefined
    const filter = params.get('filter') ?? 'all'
    if (filter !== 'all' && filter !== 'review' && filter !== 'appeals') return undefined
    const workflow = params.get('workflow') ?? undefined
    if (workflow !== undefined && !isStoreWorkflowSlug(workflow)) return undefined
    return { view, account, offset: Number(rawOffset), filter, ...(workflow === undefined ? {} : { workflow }) }
  }
  if (view === 'run') {
    const runId = params.get('runId')
    if (!onlyKeys(keys, ['view', 'account', 'runId']) || !isStoreRunId(runId)) return undefined
    return { view, account, runId }
  }
  if (view === 'quote') {
    const quoteId = params.get('quoteId')
    const quoteLang = lang(params.get('lang'))
    if (!onlyKeys(keys, ['view', 'account', 'quoteId', 'lang']) || !isStoreQuoteId(quoteId) || quoteLang === undefined) return undefined
    return { view, account, quoteId, lang: quoteLang }
  }
  if (view === 'usage') {
    const group = params.get('group') ?? 'workflow'
    if (!onlyKeys(keys, ['view', 'account', 'group'])) return undefined
    if (group !== 'workflow' && group !== 'key' && group !== 'source') return undefined
    return { view, account, group }
  }
  if (view === 'funding') {
    const workflow = params.get('workflow')
    if (!onlyKeys(keys, ['view', 'account', 'workflow']) || !isStoreWorkflowSlug(workflow)) return undefined
    return { view, account, workflow }
  }
  return undefined
}

/** POST grammar: one named `action` with exactly the fields that act takes. */
export function parseStoreWriteRequest(body: string): StoreWriteRequest | undefined {
  let parsed: unknown
  try {
    parsed = JSON.parse(body)
  } catch {
    return undefined
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined
  const record = parsed as Record<string, unknown>
  const keys = Object.keys(record)
  const { action, account } = record
  if (!isStoreAccountId(account)) return undefined
  switch (action) {
    case 'signup':
      if (!onlyKeys(keys, ['action', 'account', 'workflow', 'notify'])) return undefined
      if (!isStoreWorkflowSlug(record.workflow) || typeof record.notify !== 'boolean') return undefined
      return { action, account, workflow: record.workflow, notify: record.notify }
    case 'file-pick':
      if (!onlyKeys(keys, ['action', 'account', 'purpose'])) return undefined
      if (record.purpose !== 'input' && record.purpose !== 'appeal') return undefined
      return { action, account, purpose: record.purpose }
    case 'quote': {
      if (!onlyKeys(keys, ['action', 'account', 'workflow', 'category', 'fileIds', 'lang'])) return undefined
      const category = text(record.category, 40, true)
      const fileIds = idList(record.fileIds, STORE_MAX_INPUT_FILES)
      const quoteLang = lang(record.lang)
      if (!isStoreWorkflowSlug(record.workflow) || category === undefined || fileIds === undefined || fileIds.length === 0 || quoteLang === undefined) return undefined
      return { action, account, workflow: record.workflow, category, fileIds, lang: quoteLang }
    }
    case 'run':
      if (!onlyKeys(keys, ['action', 'account', 'quoteId']) || !isStoreQuoteId(record.quoteId)) return undefined
      return { action, account, quoteId: record.quoteId }
    case 'cancel':
    case 'accept':
      if (!onlyKeys(keys, ['action', 'account', 'runId']) || !isStoreRunId(record.runId)) return undefined
      return { action, account, runId: record.runId }
    case 'appeal': {
      if (!onlyKeys(keys, ['action', 'account', 'runId', 'reason', 'units', 'item', 'fileIds'])) return undefined
      const reason = text(record.reason, STORE_MAX_REASON_CHARS, true)
      const item = text(record.item, 20, false)
      const fileIds = idList(record.fileIds, STORE_MAX_APPEAL_FILES)
      const units = record.units === undefined ? [] : record.units
      if (!isStoreRunId(record.runId) || reason === undefined || item === undefined || fileIds === undefined) return undefined
      if (!Array.isArray(units) || units.length > STORE_MAX_INPUT_FILES || !units.every((unit) => typeof unit === 'string' && UNIT_REF.test(unit))) return undefined
      return { action, account, runId: record.runId, reason, units: units as string[], item, fileIds }
    }
    case 'materials': {
      if (!onlyKeys(keys, ['action', 'account', 'runId', 'note', 'fileIds'])) return undefined
      const note = text(record.note, STORE_MAX_REASON_CHARS, false)
      const fileIds = idList(record.fileIds, STORE_MAX_APPEAL_FILES)
      if (!isStoreRunId(record.runId) || note === undefined || fileIds === undefined) return undefined
      if (note === '' && fileIds.length === 0) return undefined
      return { action, account, runId: record.runId, note, fileIds }
    }
    case 'retry': {
      const retryLang = lang(record.lang)
      if (!onlyKeys(keys, ['action', 'account', 'runId', 'lang']) || !isStoreRunId(record.runId) || retryLang === undefined) return undefined
      return { action, account, runId: record.runId, lang: retryLang }
    }
    default:
      return undefined
  }
}
