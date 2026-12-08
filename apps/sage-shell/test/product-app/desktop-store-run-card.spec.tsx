/** @vitest-environment jsdom */
/** D5.4: a Store workflow inside a conversation over a stubbed `/.sage/store`. A message that
 *  leads with `[/workflow:<slug>]` gets the input → quote → run → delivery cards; every charge
 *  is confirmed on the card, refusals read as sentences and the code rides `data-reason`. */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetStoreCatalogForTests } from '../../src/product/app/desktop/extensions/store-catalog-client.js'
import { StoreRunCard } from '../../src/product/app/desktop/extensions/store-run-card.js'
import { resetStoreFlowsForTests, storeWorkflowMarkerOf } from '../../src/product/app/desktop/extensions/store-run-client.js'
import { DesktopSessionView } from '../../src/product/app/desktop/session/session-view.js'
import { DESKTOP_COPY } from '../../src/product/app/desktop/ui/copy-catalog.js'
import { DESKTOP_COPY_EN } from '../../src/product/app/desktop/ui/copy-catalog-en.js'

const ACC = '0b6c1a52-3a4e-4d7e-9a35-6f2f3c1d9e01'
const FILE_A = '1f0e9a8b-0000-4000-8000-00000000000a'
const FILE_B = '1f0e9a8b-0000-4000-8000-00000000000b'
const RUN = 'R0000000AB'
const DRAFT = '[/workflow:content-review] 请使用 Sage 工作流「工业级内容审核」处理以下任务：'

const LISTED = { slug: 'content-review', status: 'listed', name_zh: '工业级内容审核', name_en: 'Industrial-grade content review', runnable: true, trial_available: true, signup: null }
const catalog = (kind = 'personal', role = 'owner') => ({
  state: 'read',
  value: { accounts: [{ id: ACC, name: '个人', kind, role }], account: ACC, workflows: [LISTED], productUpdates: true },
})
const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()
const quote = (over: Record<string, unknown> = {}) => ({
  quote_id: 'Q1AB', workflow: 'content-review', category: '护肤', units: 2, unit_price: '10', price_placeholder: true,
  trial_units: 0, paid_units: 2, beta: false, list_max: '20', max_credits: '20', estimated_credits: '20',
  expires_at: inMinutes(30), expired: false,
  files: [{ id: FILE_A, filename: 'a.png', size: 1000 }, { id: FILE_B, filename: 'b.png', size: 2000 }],
  funding: { available: '120', scope: 'account', seat: null, shared: null, cap: null }, blocked: null, summary: '20 credits',
  ...over,
})
const unit = (position: number, filename: string, over: Record<string, unknown> = {}) => ({
  position, unit_id: String(position), filename, state: 'reviewed', reason: '', billable: true, free: false,
  counts: { not_compliant: 1, cannot_judge: 0 }, ...over,
})
const run = (over: Record<string, unknown> = {}) => ({
  run_id: RUN, state: 'running', waiting: false, progress: { done: 0, total: 2 }, trial_units: 0, unit_price: '10',
  reserved: '20', max_credits: '20', charged: '0', refunded: '0', billable_units: 0, free_units: 0, failure_code: '',
  appeal_deadline: null, accepted_at: null, can_cancel: true, can_accept: false, can_appeal: false, appeal: null,
  unit_rows: [unit(1, 'a.png', { state: 'reviewing', billable: false }), unit(2, 'b.png', { state: 'queued', billable: false })],
  ...over,
})
const delivered = (over: Record<string, unknown> = {}) => run({
  state: 'delivered', progress: { done: 2, total: 2 }, charged: '10', billable_units: 1, can_cancel: false, can_accept: true, can_appeal: true,
  appeal_deadline: inMinutes(3 * 24 * 60 - 30),
  unit_rows: [
    unit(1, 'a.png', { annotation_url: 'https://store.example/dl/a-annotation', input_url: 'https://store.example/in/a' }),
    unit(2, 'b.png', { state: 'rejected', billable: false }),
  ],
  summary_csv: { zh: 'https://store.example/dl/summary-zh.csv', en: 'https://store.example/dl/summary-en.csv' },
  ...over,
})

type Handler = (body: Record<string, unknown>) => unknown
let readCatalog: () => unknown
let readRun: () => unknown
let writes: Record<string, Handler>
let fetcher: ReturnType<typeof vi.fn>
let opened: string[]

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  resetStoreCatalogForTests()
  resetStoreFlowsForTests()
  opened = []
  readCatalog = () => catalog()
  readRun = () => ({ state: 'read', view: 'run', value: { run: delivered() } })
  writes = {
    'file-pick': () => ({ state: 'saved', action: 'file-pick', files: [
      { id: FILE_A, filename: 'a.png', size: 1000, contentType: 'image/png', expiresAt: inMinutes(60) },
      { id: FILE_B, filename: 'b.png', size: 2000, contentType: 'image/png', expiresAt: inMinutes(60) },
    ], failed: [] }),
    quote: () => ({ state: 'saved', action: 'quote', value: { quote: quote() } }),
    run: () => ({ state: 'saved', action: 'run', value: { run: run() } }),
  }
  fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith('/.sage/store?')) {
      const view = new URLSearchParams(url.slice('/.sage/store?'.length)).get('view')
      return Response.json(view === 'catalog' ? readCatalog() : view === 'run' ? readRun() : { state: 'refused', code: 'not-stubbed' })
    }
    if (url === '/.sage/store' && init?.method === 'POST') {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>
      const handler = writes[String(body.action)]
      return Response.json(handler === undefined ? { state: 'refused', code: 'not-stubbed' } : handler(body))
    }
    return Response.json({ state: 'unavailable', code: 'not-stubbed' })
  })
  vi.stubGlobal('fetch', fetcher)
})
const cleanups: Array<() => void> = []
afterEach(() => { cleanups.splice(0).reverse().forEach((dispose) => dispose()); vi.unstubAllGlobals(); vi.useRealTimers() })

const settle = async () => { await act(async () => { for (let i = 0; i < 8; i += 1) await new Promise((resolve) => setImmediate(resolve)) }) }
async function mount(node: ReturnType<typeof createElement>): Promise<{ readonly container: HTMLElement, readonly unmount: () => void }> {
  const container = document.createElement('div')
  container.className = 'sage-desktop'
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => { root.render(node) })
  await settle()
  let alive = true
  const unmount = () => { if (alive) { alive = false; act(() => root.unmount()); container.remove() } }
  cleanups.push(unmount)
  return { container, unmount }
}
const mountCard = (flowKey = 'm-1|req-1') => mount(createElement(StoreRunCard, { flowKey, workflow: 'content-review', onOpenExternal: (url: string) => { opened.push(url) } }))
const click = async (node: Element) => { await act(async () => { (node as HTMLElement).click() }); await settle() }
const advance = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }); await settle() }
const buttons = (scope: ParentNode) => Array.from(scope.querySelectorAll<HTMLButtonElement>('button'))
const byText = (scope: ParentNode, text: string): HTMLButtonElement => {
  const found = buttons(scope).find((node) => node.textContent?.trim() === text)
  expect(found, `button ${text}`).toBeDefined()
  return found!
}
const hasButton = (scope: ParentNode, text: string) => buttons(scope).some((node) => node.textContent?.trim() === text)
const card = (scope: ParentNode = document): HTMLElement => {
  const found = scope.querySelector<HTMLElement>('.store-run-card')
  expect(found, 'store card').not.toBeNull()
  return found!
}
const posts = () => fetcher.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === 'POST')
  .map(([, init]) => JSON.parse(String((init as RequestInit).body)) as Record<string, unknown>)
const primaries = (scope: ParentNode) => scope.querySelectorAll('button.sg-button:not(.sg-button-secondary)').length
const typeInto = async (field: HTMLTextAreaElement, value: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

const estimateRow = (box: HTMLElement) => Array.from(box.querySelectorAll('.store-run-quote > div'))
  .find((node) => node.querySelector('dt')?.textContent === '预计消耗')?.querySelector('dd')?.textContent

async function toQuote(): Promise<HTMLElement> {
  await mountCard()
  await click(byText(card(), '选择图片'))
  const skincare = Array.from(card().querySelectorAll<HTMLInputElement>('input[type="radio"]')).find((node) => node.value === '护肤')!
  await click(skincare)
  await click(byText(card(), '获取报价'))
  return card()
}

describe('workflow marker', () => {
  it('reads the slug only from a leading marker, after skill, plugin or preset prefixes', () => {
    expect(storeWorkflowMarkerOf(DRAFT)).toBe('content-review')
    expect(storeWorkflowMarkerOf('[/skill:abc] [/workflow:content-review] 任务')).toBe('content-review')
    expect(storeWorkflowMarkerOf('请看 [/workflow:content-review]')).toBeNull()
    expect(storeWorkflowMarkerOf('[/workflow:Bad Slug] 任务')).toBeNull()
  })
})

describe('conversation Store workflow cards (D5.4)', () => {
  it('puts the input card under a marked user message and nowhere else', async () => {
    const turn = (index: number, text: string) => ({
      runSeq: 100 + index, turn: index, startedAt: 1000, endedAt: 1500, endKind: 'completed' as const, endError: null, partsTruncated: false,
      parts: [{ kind: 'user' as const, requestId: `req-${String(index)}`, text, files: [], seq: index * 10 + 1 }],
    })
    const { container } = await mount(createElement(DesktopSessionView, {
      title: '审核商品图', execution: 'idle', lastTurnEnd: 'completed', paused: false, streamBroken: false, messages: [],
      turns: [turn(1, '先整理一下素材'), turn(2, DRAFT)], matterRef: 'm-1',
    }))
    const cards = container.querySelectorAll('.store-run-card')
    expect(cards).toHaveLength(1)
    expect(cards[0]!.getAttribute('data-store-phase')).toBe('input')
    expect(cards[0]!.textContent).toContain('补充输入')
    expect(cards[0]!.textContent).not.toContain('Sage Store')
    expect(fetcher.mock.calls.some(([url]) => url === `/.sage/store?view=catalog`)).toBe(true)
  })

  it('walks input → quote → run → delivery and confirms each charge on the card', async () => {
    const box = await toQuote()
    expect(posts().find((body) => body.action === 'file-pick')).toEqual({ action: 'file-pick', account: ACC, purpose: 'input' })
    expect(posts().find((body) => body.action === 'quote')).toEqual({ action: 'quote', account: ACC, workflow: 'content-review', category: '护肤', fileIds: [FILE_A, FILE_B], lang: 'zh' })
    expect(box.querySelector('.sage-chat-card-head')?.textContent).toContain('需要你确认 · 工作流报价')
    expect(box.textContent).toContain('2 张图 · 品类：护肤')
    expect(estimateRow(box)).toBe('20 credits，最多 20 credits')
    expect(box.textContent).toContain('120 credits')
    expect(box.textContent).toContain('还剩 30 分钟（共 30 分钟）')
    expect(hasButton(box, '使用') && hasButton(box, '看详情') && hasButton(box, '不用了')).toBe(true)
    expect(primaries(box)).toBe(1)
    await click(byText(box, '看详情'))
    expect(card().textContent).toContain('10 credits / 图')
    await click(byText(card(), '使用'))
    expect(posts().at(-1)).toEqual({ action: 'run', account: ACC, quoteId: 'Q1AB' })
    expect(card().getAttribute('data-store-phase')).toBe('running')
    expect(card().querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('0')
    expect(card().textContent).toContain('已完成 0/2')
    expect(hasButton(card(), '取消运行')).toBe(true)
    await advance(5_000)
    expect(fetcher.mock.calls.some(([url]) => String(url).includes(`view=run`) && String(url).includes(`runId=${RUN}`))).toBe(true)
    const delivery = card()
    expect(delivery.getAttribute('data-store-phase')).toBe('delivered')
    expect(delivery.querySelector('.sage-chat-card-head')?.textContent).toContain('交付与申诉')
    expect(delivery.textContent).toContain('合格 1 张 · 不合格 1 张')
    expect(delivery.querySelector('[data-unit-state="rejected"] .store-tag')?.textContent).toBe('不合格 · 未计费')
    expect(delivery.textContent).toMatch(/已扣 10 credits，.+前可申诉/u)
    expect(delivery.textContent).toContain('申诉期还剩 2 天 23 小时')
    await click(byText(delivery, '汇总表（中文）'))
    await click(delivery.querySelector('button[aria-label="打开 a.png 的审核报告"]')!)
    expect(opened).toEqual(['https://store.example/dl/summary-zh.csv', 'https://store.example/dl/a-annotation'])
    writes.accept = () => ({ state: 'saved', action: 'accept', value: { run: delivered({ accepted_at: new Date().toISOString(), can_accept: false, can_appeal: false }) } })
    await click(byText(delivery, '确认验收'))
    expect(posts().at(-1)).toEqual({ action: 'accept', account: ACC, runId: RUN })
    expect(card().querySelector('.sage-tone-badge')?.textContent).toBe('已验收')
    expect(card().textContent).toMatch(/已于 .+ 确认验收/u)
    expect(hasButton(card(), '申诉')).toBe(false)
  })

  it('writes the first free trial into the 预计消耗 row', async () => {
    writes.quote = () => ({ state: 'saved', action: 'quote', value: { quote: quote({ units: 5, trial_units: 5, paid_units: 0, list_max: '50', max_credits: '0', estimated_credits: '0' }) } })
    const box = await toQuote()
    expect(estimateRow(box)).toBe('0 credit，最多 0 credit首次免费试用 5 张：本次 0 credit（原价 10 credits / 图，共 50 credits）')
    expect(box.querySelector('.store-run-quote dd small')?.textContent).toBe('首次免费试用 5 张：本次 0 credit（原价 10 credits / 图，共 50 credits）')
  })

  it('remembers the step when the card mounts again for the same message', async () => {
    await toQuote()
    cleanups.splice(0).reverse().forEach((dispose) => dispose())
    await mountCard()
    expect(card().getAttribute('data-store-phase')).toBe('quote')
  })

  it('asks a signed-out user to sign in and offers no act', async () => {
    readCatalog = () => ({ state: 'refused', code: 'store-sign-in-required' })
    await mountCard()
    expect(card().textContent).toContain('登录后才能运行工作流')
    expect(card().getAttribute('data-reason')).toBe('store-sign-in-required')
    expect(card().textContent).not.toContain('store-sign-in-required')
    expect(buttons(card())).toHaveLength(0)
  })

  it('needs images and a category before it asks for a quote', async () => {
    await mountCard()
    await click(byText(card(), '获取报价'))
    expect(card().querySelector('.store-inline-error')?.textContent).toBe('请先选择图片。')
    await click(byText(card(), '选择图片'))
    await click(byText(card(), '获取报价'))
    expect(card().querySelector('.store-inline-error')?.textContent).toBe('请选择品类。')
    expect(posts().some((body) => body.action === 'quote')).toBe(false)
  })

  it('blocks a quote the balance cannot cover and sends the user to top up in the browser', async () => {
    writes.quote = () => ({ state: 'saved', action: 'quote', value: { quote: quote({ max_credits: '100', estimated_credits: '100', funding: { available: '20', scope: 'account' }, blocked: 'INSUFFICIENT_CREDITS' }) } })
    const box = await toQuote()
    expect(box.getAttribute('data-reason')).toBe('INSUFFICIENT_CREDITS')
    expect(box.querySelector('.store-run-note')?.textContent).toContain('credits 不足：本次最多需要 100 credits，当前余额 20 credits。')
    expect(hasButton(box, '使用')).toBe(false)
    expect(primaries(box)).toBe(1)
    await click(byText(box, '去充值'))
    expect(opened).toEqual(['https://sagegogo.com/pages/billing.html#credits'])
    expect(posts().some((body) => body.action === 'run')).toBe(false)
  })

  it('turns a run refused for credits into the blocked quote, and a business member is told to ask an administrator', async () => {
    readCatalog = () => catalog('business', 'member')
    writes.run = () => ({ state: 'refused', code: 'INSUFFICIENT_CREDITS' })
    const box = await toQuote()
    await click(byText(box, '使用'))
    expect(card().getAttribute('data-store-phase')).toBe('quote')
    expect(card().querySelector('.store-run-note')?.textContent).toContain('请联系企业管理员加购')
    expect(hasButton(card(), '去充值') || hasButton(card(), '去加购')).toBe(false)
  })

  it('lets the user decline a quote without charging, and re-quotes a rejected one with the same input', async () => {
    let box = await toQuote()
    await click(byText(box, '不用了'))
    expect(card().getAttribute('data-store-phase')).toBe('declined')
    expect(card().textContent).toContain('已不用这次报价，没有扣 credits。')
    expect(posts().some((body) => body.action === 'run')).toBe(false)
    await click(byText(card(), '重新报价'))
    box = card()
    writes.run = () => ({ state: 'refused', code: 'QUOTE_REJECTED' })
    await click(byText(box, '使用'))
    const error = card().querySelector('.store-inline-error')
    expect(error?.textContent).toBe('这笔报价已不能使用，请重新报价。')
    expect(error?.getAttribute('data-reason')).toBe('QUOTE_REJECTED')
    expect(card().textContent).toContain('已过期')
    await click(byText(card(), '重新报价'))
    const quotes = posts().filter((body) => body.action === 'quote')
    expect(quotes).toHaveLength(3)
    expect(quotes[2]!.fileIds).toEqual([FILE_A, FILE_B])
    expect(card().textContent).toContain('还剩 30 分钟')
  })

  it('shows an expired quote as expired with 重新报价 only', async () => {
    writes.quote = () => ({ state: 'saved', action: 'quote', value: { quote: quote({ expires_at: inMinutes(-1) }) } })
    const box = await toQuote()
    expect(box.textContent).toContain('报价已过期（30 分钟有效），请重新报价。')
    expect(hasButton(box, '使用')).toBe(false)
    expect(hasButton(box, '重新报价')).toBe(true)
  })

  it('reports a failed run with its refund and retries into a new quote', async () => {
    readRun = () => ({ state: 'read', view: 'run', value: { run: run({ state: 'failed', failure_code: 'ENGINE_UNAVAILABLE', can_cancel: false,
      unit_rows: [unit(1, 'a.png', { state: 'failed', billable: false }), unit(2, 'b.png', { state: 'failed', billable: false })] }) } })
    writes.retry = () => ({ state: 'saved', action: 'retry', value: { quote: quote({ quote_id: 'Q2CD' }) } })
    await click(byText(await toQuote(), '使用'))
    await advance(5_000)
    const box = card()
    expect(box.getAttribute('data-store-phase')).toBe('failed')
    expect(box.getAttribute('data-reason')).toBe('ENGINE_UNAVAILABLE')
    expect(box.textContent).toContain('服务暂时没有响应')
    expect(box.textContent).toContain('预留的 20 credits 已全额退回。')
    expect(box.textContent).not.toContain('ENGINE_UNAVAILABLE')
    await click(byText(box, '重试'))
    expect(posts().at(-1)).toEqual({ action: 'retry', account: ACC, runId: RUN, lang: 'zh' })
    expect(card().getAttribute('data-store-phase')).toBe('quote')
  })

  it('cancels a running run', async () => {
    writes.cancel = () => ({ state: 'saved', action: 'cancel', value: { run: run({ state: 'cancelled', can_cancel: false,
      unit_rows: [unit(1, 'a.png', { state: 'cancelled', billable: false }), unit(2, 'b.png', { state: 'cancelled', billable: false })] }) } })
    await click(byText(await toQuote(), '使用'))
    await click(byText(card(), '取消运行'))
    expect(posts().at(-1)).toEqual({ action: 'cancel', account: ACC, runId: RUN })
    expect(card().getAttribute('data-store-phase')).toBe('cancelled')
    expect(card().textContent).toContain('已取消运行')
  })

  it('files an appeal per unit with an item and a reason; 其他 needs the reason', async () => {
    writes.run = () => ({ state: 'saved', action: 'run', value: { run: delivered() } })
    writes.appeal = () => ({ state: 'saved', action: 'appeal', value: { run: delivered({ can_accept: false, can_appeal: false, appeal: { number: 'A123', state: 'open', units: ['1', '2'] } }) } })
    await click(byText(await toQuote(), '使用'))
    await click(byText(card(), '申诉'))
    const dialog = () => document.querySelector<HTMLElement>('.sg-dialog.store-appeal-dialog')!
    expect(dialog().getAttribute('aria-label')).toBe('申诉这次交付')
    expect(hasButton(dialog(), '提交') && hasButton(dialog(), '取消')).toBe(true)
    await click(byText(dialog(), '提交'))
    expect(dialog().querySelector('.store-inline-error')?.textContent).toBe('请选择要申诉的单位。')
    const option = (label: string) => Array.from(dialog().querySelectorAll<HTMLLabelElement>('.store-run-option')).find((node) => node.textContent === label)!.querySelector('input')!
    await click(option('全部'))
    expect(dialog().querySelector('.store-run-summary')?.textContent).toBe('本次申诉：a.png、b.png · 结论判错')
    await click(option('其他'))
    await click(byText(dialog(), '提交'))
    expect(dialog().querySelector('.store-inline-error')?.textContent).toBe('选“其他”时请写明理由。')
    await typeInto(dialog().querySelector('textarea')!, '第二张其实可以读取')
    await click(byText(dialog(), '提交'))
    expect(posts().at(-1)).toEqual({ action: 'appeal', account: ACC, runId: RUN, reason: '第二张其实可以读取', units: ['1', '2'], item: '其他', fileIds: [] })
    expect(document.querySelector('.store-appeal-dialog')).toBeNull()
    expect(card().textContent).toContain('申诉 A123 处理中')
    expect(card().querySelector('.sage-tone-badge')?.textContent).toBe('申诉中')
  })

  it('keeps the dialog open and the sentence plain when the Store refuses the appeal', async () => {
    writes.run = () => ({ state: 'saved', action: 'run', value: { run: delivered() } })
    writes.appeal = () => ({ state: 'refused', code: 'APPEAL_WINDOW_CLOSED' })
    await click(byText(await toQuote(), '使用'))
    await click(byText(card(), '申诉'))
    const dialog = document.querySelector<HTMLElement>('.sg-dialog.store-appeal-dialog')!
    await click(Array.from(dialog.querySelectorAll<HTMLLabelElement>('.store-run-option')).find((node) => node.textContent === 'a.png')!.querySelector('input')!)
    await click(byText(dialog, '提交'))
    expect(posts().at(-1)).toMatchObject({ action: 'appeal', units: ['1'], item: '结论判错', reason: '结论判错' })
    const error = document.querySelector('.store-appeal-dialog .store-inline-error')
    expect(error?.textContent).toBe('已过 3 天申诉期，或已确认验收，不能申诉。')
    expect(error?.getAttribute('data-reason')).toBe('APPEAL_WINDOW_CLOSED')
  })
})

describe('storeRun copy', () => {
  it('keeps the English keys 1:1 with Chinese and never names Sage Store in the conversation', () => {
    expect(Object.keys(DESKTOP_COPY_EN.storeRun).sort()).toEqual(Object.keys(DESKTOP_COPY.storeRun).sort())
    for (const value of [...Object.values(DESKTOP_COPY.storeRun), ...Object.values(DESKTOP_COPY_EN.storeRun)]) {
      expect(value).not.toMatch(/Sage Store/u)
    }
  })
})
