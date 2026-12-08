/** Renderer side of `/.sage/store` for a workflow run inside a conversation: pick inputs, quote,
 *  run, poll, cancel, accept, appeal and retry. Main holds the token and forwards to the Store;
 *  this module parses each answer into a view the card can render without trusting its shape,
 *  and keeps each card's progress in memory so a re-mounted card picks up where it was. */
import { recordRefusal } from '../ui/reason-copy.js'

/** A draft from 扩展管理 › 工作流 leads with this marker; skill/plugin/preset prefixes may precede it. */
const WORKFLOW_MARKER = /^\s*(?:\[@preset:[^\]]+\]\s*|\[\/(?:skill|plugin):[^\]]+\]\s*)*\[\/workflow:([a-z0-9][a-z0-9-]{0,63})\]/u

export function storeWorkflowMarkerOf(text: string): string | null {
  return WORKFLOW_MARKER.exec(text)?.[1] ?? null
}

/** Values the Store expects; the visible labels live in the copy catalog under the same index. */
export const STORE_CATEGORIES = ['吸奶器', '婴幼儿', '家纺', '家居', '喂养', '服纺', '护肤', '孕产', '快消'] as const
export const STORE_APPEAL_ITEMS = ['结论判错', '漏掉问题', '依据引用错误', '报告无法打开', '其他'] as const
export const STORE_APPEAL_OTHER = '其他'
export const STORE_INPUT_LIMIT = 20

/** The website's billing page, credits section (Sage-2.0 pages/billing.html). */
export const STORE_BILLING_URL = {
  zh: 'https://sagegogo.com/pages/billing.html#credits',
  en: 'https://sagegogo.com/pages/billing-en.html#credits',
} as const

export interface StoreFileRef {
  readonly id: string
  readonly filename: string
  readonly size: number
}

export interface StoreFileFailure {
  readonly filename: string
  readonly code: string
}

export interface StoreFundingView {
  readonly available: number
  readonly scope: string
  readonly seat: number | null
  readonly shared: number | null
}

export interface StoreQuoteView {
  readonly quoteId: string
  readonly workflow: string
  readonly category: string
  readonly units: number
  readonly unitPrice: number
  readonly trialUnits: number
  readonly paidUnits: number
  readonly beta: boolean
  readonly listMax: number
  readonly maxCredits: number
  readonly estimatedCredits: number
  readonly expiresAt: string
  readonly expired: boolean
  readonly files: readonly StoreFileRef[]
  readonly funding: StoreFundingView
  readonly blocked: string | null
}

export interface StoreUnitView {
  readonly position: number
  readonly filename: string
  readonly state: string
  readonly billable: boolean
  readonly free: boolean
  readonly annotationUrl: string | null
  readonly inputUrl: string | null
}

export interface StoreAppealView {
  readonly number: string
  readonly state: string
  readonly units: readonly string[]
  readonly refundCredits: number
}

export interface StoreRunView {
  readonly runId: string
  readonly state: string
  readonly waiting: boolean
  readonly done: number
  readonly total: number
  readonly trialUnits: number
  readonly maxCredits: number
  readonly charged: number
  readonly freeUnits: number
  readonly failureCode: string
  readonly appealDeadline: string
  readonly acceptedAt: string
  readonly canCancel: boolean
  readonly canAccept: boolean
  readonly canAppeal: boolean
  readonly cancelRequested: boolean
  readonly appeal: StoreAppealView | null
  readonly units: readonly StoreUnitView[]
  readonly summaryCsv: { readonly zh: string, readonly en: string } | null
}

export type StoreActOutcome<T> =
  | { readonly ok: true, readonly value: T }
  | { readonly ok: false, readonly code: string }

export type StorePickOutcome =
  | { readonly ok: true, readonly files: readonly StoreFileRef[], readonly failed: readonly StoreFileFailure[] }
  | { readonly ok: true, readonly cancelled: true }
  | { readonly ok: false, readonly code: string }

type Lang = 'zh' | 'en'

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const str = (value: unknown): string => typeof value === 'string' ? value : ''

/** The Store sends credit amounts as decimal strings; counts arrive as numbers. */
const num = (value: unknown): number => {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN
  return Number.isFinite(parsed) ? parsed : 0
}

const numOrNull = (value: unknown): number | null => value === null || value === undefined ? null : num(value)

function fileOf(value: unknown): StoreFileRef | undefined {
  if (!isObject(value) || typeof value.id !== 'string') return undefined
  return { id: value.id, filename: str(value.filename), size: num(value.size) }
}

function fundingOf(value: unknown): StoreFundingView {
  const record = isObject(value) ? value : {}
  return { available: num(record.available), scope: str(record.scope), seat: numOrNull(record.seat), shared: numOrNull(record.shared) }
}

export function storeQuoteOf(value: unknown): StoreQuoteView | undefined {
  if (!isObject(value) || typeof value.quote_id !== 'string') return undefined
  return {
    quoteId: value.quote_id,
    workflow: str(value.workflow),
    category: str(value.category),
    units: num(value.units),
    unitPrice: num(value.unit_price),
    trialUnits: num(value.trial_units),
    paidUnits: num(value.paid_units),
    beta: value.beta === true,
    listMax: num(value.list_max),
    maxCredits: num(value.max_credits),
    estimatedCredits: num(value.estimated_credits),
    expiresAt: str(value.expires_at),
    expired: value.expired === true,
    files: (Array.isArray(value.files) ? value.files : []).map(fileOf).filter((row): row is StoreFileRef => row !== undefined),
    funding: fundingOf(value.funding),
    blocked: typeof value.blocked === 'string' && value.blocked !== '' ? value.blocked : null,
  }
}

function unitOf(value: unknown): StoreUnitView | undefined {
  if (!isObject(value)) return undefined
  return {
    position: num(value.position),
    filename: str(value.filename),
    state: str(value.state),
    billable: value.billable === true,
    free: value.free === true,
    annotationUrl: typeof value.annotation_url === 'string' ? value.annotation_url : null,
    inputUrl: typeof value.input_url === 'string' ? value.input_url : null,
  }
}

function appealOf(value: unknown): StoreAppealView | null {
  if (!isObject(value)) return null
  return {
    number: typeof value.number === 'string' || typeof value.number === 'number' ? String(value.number) : '',
    state: str(value.state),
    units: (Array.isArray(value.units) ? value.units : []).map((unit) => String(unit)),
    refundCredits: num(value.refund_credits),
  }
}

export function storeRunOf(value: unknown): StoreRunView | undefined {
  if (!isObject(value) || typeof value.run_id !== 'string') return undefined
  const progress = isObject(value.progress) ? value.progress : {}
  const units = (Array.isArray(value.unit_rows) ? value.unit_rows : []).map(unitOf).filter((row): row is StoreUnitView => row !== undefined)
  const csv = isObject(value.summary_csv) && typeof value.summary_csv.zh === 'string' && typeof value.summary_csv.en === 'string'
    ? { zh: value.summary_csv.zh, en: value.summary_csv.en }
    : null
  return {
    runId: value.run_id,
    state: str(value.state),
    waiting: value.waiting === true,
    done: num(progress.done),
    total: progress.total === undefined ? units.length : num(progress.total),
    trialUnits: num(value.trial_units),
    maxCredits: num(value.max_credits),
    charged: num(value.charged),
    freeUnits: num(value.free_units),
    failureCode: str(value.failure_code),
    appealDeadline: str(value.appeal_deadline),
    acceptedAt: str(value.accepted_at),
    canCancel: value.can_cancel === true,
    canAccept: value.can_accept === true,
    canAppeal: value.can_appeal === true,
    cancelRequested: value.cancel_requested === true,
    appeal: appealOf(value.appeal),
    units,
    summaryCsv: csv,
  }
}

const refusalCode = (body: unknown): string =>
  isObject(body) && typeof body.code === 'string' && body.code !== '' ? body.code : 'store-unavailable'

async function exchange(what: string, init: { readonly query?: URLSearchParams, readonly body?: Readonly<Record<string, unknown>> }): Promise<StoreActOutcome<Record<string, unknown>>> {
  try {
    const response = init.body === undefined
      ? await fetch(`/.sage/store?${init.query?.toString() ?? ''}`)
      : await fetch('/.sage/store', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(init.body) })
    const body = await response.json() as unknown
    if (isObject(body) && (body.state === 'read' || body.state === 'saved') && isObject(body.value)) return { ok: true, value: body.value }
    return { ok: false, code: recordRefusal(what, refusalCode(body)) }
  } catch {
    return { ok: false, code: recordRefusal(what, 'store-unavailable') }
  }
}

function pick<T>(outcome: StoreActOutcome<Record<string, unknown>>, field: string, parse: (value: unknown) => T | undefined, what: string): StoreActOutcome<T> {
  if (!outcome.ok) return outcome
  const parsed = parse(outcome.value[field])
  return parsed === undefined ? { ok: false, code: recordRefusal(what, 'store-answer-invalid') } : { ok: true, value: parsed }
}

/** Main opens its own file dialog and uploads what the user chose; only the Store ids come back. */
export async function pickStoreInputFiles(account: string): Promise<StorePickOutcome> {
  const what = '工作流输入未上传'
  try {
    const response = await fetch('/.sage/store', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'file-pick', account, purpose: 'input' }) })
    const body = await response.json() as unknown
    if (isObject(body) && body.state === 'cancelled') return { ok: true, cancelled: true }
    if (isObject(body) && body.state === 'saved' && Array.isArray(body.files)) {
      const files = body.files.map(fileOf).filter((row): row is StoreFileRef => row !== undefined)
      const failed = (Array.isArray(body.failed) ? body.failed : []).filter(isObject)
        .map((row) => ({ filename: str(row.filename), code: recordRefusal(what, str(row.code)) }))
      return { ok: true, files, failed }
    }
    return { ok: false, code: recordRefusal(what, refusalCode(body)) }
  } catch {
    return { ok: false, code: recordRefusal(what, 'store-unavailable') }
  }
}

export async function requestStoreQuote(account: string, workflow: string, category: string, fileIds: readonly string[], lang: Lang): Promise<StoreActOutcome<StoreQuoteView>> {
  const what = '工作流报价未完成'
  return pick(await exchange(what, { body: { action: 'quote', account, workflow, category, fileIds, lang } }), 'quote', storeQuoteOf, what)
}

export async function startStoreRun(account: string, quoteId: string): Promise<StoreActOutcome<StoreRunView>> {
  const what = '工作流未开始运行'
  return pick(await exchange(what, { body: { action: 'run', account, quoteId } }), 'run', storeRunOf, what)
}

export async function readStoreRun(account: string, runId: string): Promise<StoreActOutcome<StoreRunView>> {
  const what = '工作流运行状态未读取'
  return pick(await exchange(what, { query: new URLSearchParams({ view: 'run', account, runId }) }), 'run', storeRunOf, what)
}

export async function settleStoreRun(account: string, runId: string, action: 'cancel' | 'accept'): Promise<StoreActOutcome<StoreRunView>> {
  const what = action === 'cancel' ? '工作流未取消' : '工作流未验收'
  return pick(await exchange(what, { body: { action, account, runId } }), 'run', storeRunOf, what)
}

export async function appealStoreRun(account: string, runId: string, units: readonly string[], item: string, reason: string): Promise<StoreActOutcome<StoreRunView>> {
  const what = '工作流申诉未提交'
  return pick(await exchange(what, { body: { action: 'appeal', account, runId, reason, units, item, fileIds: [] } }), 'run', storeRunOf, what)
}

/** A retry is a new quote over the same inputs; nothing runs until the user confirms it. */
export async function retryStoreRun(account: string, runId: string, lang: Lang): Promise<StoreActOutcome<StoreQuoteView>> {
  const what = '工作流重试未完成'
  return pick(await exchange(what, { body: { action: 'retry', account, runId, lang } }), 'quote', storeQuoteOf, what)
}

/** What one card has done so far. The renderer keeps it for the life of the window only. */
export type StoreFlow =
  | { readonly phase: 'input', readonly files: readonly StoreFileRef[], readonly category: string, readonly notice?: string }
  | { readonly phase: 'quote', readonly account: string, readonly quote: StoreQuoteView }
  | { readonly phase: 'declined', readonly account: string, readonly quote: StoreQuoteView }
  | { readonly phase: 'run', readonly account: string, readonly run: StoreRunView }

const flows = new Map<string, StoreFlow>()

export const recallStoreFlow = (key: string): StoreFlow | undefined => flows.get(key)

export function rememberStoreFlow(key: string, flow: StoreFlow): void {
  flows.set(key, flow)
}

export function resetStoreFlowsForTests(): void {
  flows.clear()
}
