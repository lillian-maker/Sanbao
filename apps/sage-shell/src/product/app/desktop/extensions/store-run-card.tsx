/** A Store workflow inside a conversation (PRD 6.2 D5.4). A user message that leads with
 *  `[/workflow:<slug>]` gets this card under it: add input, confirm the quote, run, then the
 *  delivery and appeal card. Every charge is confirmed on the card first; a refusal shows its
 *  sentence inline and keeps the machine code in `data-reason`. */
import { useCallback, useEffect, useId, useState, type ReactNode } from 'react'

import { openDesktopExternalLink } from '../session/governance.js'
import { Button } from '../ui/button.js'
import { useDesktopCopy, useDesktopLocale } from '../ui/i18n.js'
import {
  refreshStoreCatalog, storeCatalogSnapshot, useStoreCatalog, type StoreWorkflowView,
} from './store-catalog-client.js'
import {
  STORE_BILLING_URL, STORE_CATEGORIES, STORE_INPUT_LIMIT, pickStoreInputFiles, recallStoreFlow, rememberStoreFlow,
  requestStoreQuote, startStoreRun, type StoreFileFailure, type StoreFlow, type StoreQuoteView,
} from './store-run-client.js'
import {
  credits, errorOf, fillCopy, type StoreInlineError, type StoreRunCopy, type StoreRunLang,
} from './store-run-format.js'
import { StoreCardFrame, StoreInlineErrorView } from './store-run-frame.js'
import { StoreRunResult } from './store-run-result.js'
import { STORE_WORKFLOW_COPY } from './store-workflow-catalog.js'

const QUOTE_TICK_MS = 15_000
const EMPTY_INPUT: StoreFlow = { phase: 'input', files: [], category: '' }

export interface StoreRunCardProps {
  /** Stable per conversation message; the card's progress is remembered under it. */
  readonly flowKey: string
  readonly workflow: string
  readonly onOpenExternal?: (url: string) => void
}

export interface StoreHolder {
  readonly business: boolean
  readonly manager: boolean
}

function workflowNameOf(slug: string, row: StoreWorkflowView | undefined, lang: StoreRunLang): string {
  const fromApi = row === undefined ? '' : lang === 'en' ? row.nameEn : row.nameZh
  return fromApi !== '' ? fromApi : STORE_WORKFLOW_COPY[slug]?.[lang]?.name ?? slug
}

const categoryLabel = (value: string, copy: StoreRunCopy): string => {
  const index = (STORE_CATEGORIES as readonly string[]).indexOf(value)
  return index === -1 ? value : copy[`category${String(index)}` as keyof StoreRunCopy]
}

function InputStep({ flow, account, workflow, name, copy, lang, onFlow }: {
  readonly flow: Extract<StoreFlow, { phase: 'input' }>
  readonly account: string
  readonly workflow: string
  readonly name: string
  readonly copy: StoreRunCopy
  readonly lang: StoreRunLang
  readonly onFlow: (flow: StoreFlow) => void
}): ReactNode {
  const group = useId()
  const [busy, setBusy] = useState<'pick' | 'quote' | null>(null)
  const [error, setError] = useState<StoreInlineError | null>(() => flow.notice === undefined ? null : errorOf(flow.notice, copy))
  const [failed, setFailed] = useState<readonly StoreFileFailure[]>([])
  const pick = async () => {
    setBusy('pick')
    setError(null)
    const outcome = await pickStoreInputFiles(account)
    setBusy(null)
    if (!outcome.ok) { setError(errorOf(outcome.code, copy)); return }
    if ('cancelled' in outcome) return
    const known = new Set(flow.files.map((file) => file.id))
    setFailed(outcome.failed)
    onFlow({ phase: 'input', category: flow.category, files: [...flow.files, ...outcome.files.filter((file) => !known.has(file.id))].slice(0, STORE_INPUT_LIMIT) })
  }
  const quote = async () => {
    if (flow.files.length === 0) { setError({ text: copy.needFiles }); return }
    if (flow.category === '') { setError({ text: copy.needCategory }); return }
    setBusy('quote')
    setError(null)
    const outcome = await requestStoreQuote(account, workflow, flow.category, flow.files.map((file) => file.id), lang)
    setBusy(null)
    if (outcome.ok) { onFlow({ phase: 'quote', account, quote: outcome.value }); return }
    if (outcome.code === 'INPUT_INVALID') onFlow({ phase: 'input', files: [], category: flow.category })
    setError(errorOf(outcome.code, copy))
  }
  return <StoreCardFrame title={copy.inputTitle} badge={copy.badgeInput} tone="brand" phase="input" name={name} copy={copy}>
    <p className="store-run-lead">{copy.inputLead}</p>
    <div className="store-run-pick">
      <Button variant="secondary" icon="plus" busy={busy === 'pick'} disabled={busy !== null || flow.files.length >= STORE_INPUT_LIMIT}
        onClick={() => { void pick() }}>{flow.files.length === 0 ? copy.pickFiles : copy.pickMore}</Button>
      {flow.files.length === 0 ? null : <span className="store-run-hint" role="status">{fillCopy(copy.filesPicked, { count: flow.files.length })}</span>}
    </div>
    {flow.files.length === 0 ? null : <ul className="store-run-files">
      {flow.files.map((file) => <li key={file.id} className="store-run-file">
        <span title={file.filename}>{file.filename}</span>
        <button type="button" className="text-button" aria-label={fillCopy(copy.removeFileFor, { name: file.filename })} disabled={busy !== null}
          onClick={() => onFlow({ ...flow, files: flow.files.filter((row) => row.id !== file.id) })}>{copy.removeFile}</button>
      </li>)}
    </ul>}
    {failed.length === 0 ? null : <ul className="store-run-files">
      {failed.map((row, index) => <li key={`${row.filename}:${String(index)}`} className="store-inline-error" data-reason={row.code}>{fillCopy(copy.fileFailed, { name: row.filename })}</li>)}
    </ul>}
    <fieldset className="store-run-field">
      <legend>{copy.categoryLegend}</legend>
      <div className="store-run-options">
        {STORE_CATEGORIES.map((value) => <label key={value} className="store-run-option">
          <input type="radio" name={group} value={value} checked={flow.category === value} disabled={busy !== null}
            onChange={() => onFlow({ ...flow, category: value })} />
          <span>{categoryLabel(value, copy)}</span>
        </label>)}
      </div>
    </fieldset>
    <StoreInlineErrorView error={error} />
    <div className="store-run-actions">
      <Button variant="primary" busy={busy === 'quote'} disabled={busy !== null} onClick={() => { void quote() }}>{copy.getQuote}</Button>
    </div>
  </StoreCardFrame>
}

function blockedText(quote: StoreQuoteView, holder: StoreHolder, copy: StoreRunCopy, lang: StoreRunLang): string {
  const values = { max: credits(quote.maxCredits, lang), available: credits(quote.funding.available, lang) }
  if (quote.blocked === 'MEMBER_SHARED_CAP_REACHED') return copy.blockedCap
  if (holder.business) return fillCopy(holder.manager ? copy.blockedBusinessManager : copy.blockedBusinessMember, values)
  return fillCopy(copy.blockedPersonal, values)
}

/** Re-quote the inputs of an earlier quote. A quote without its files goes back to the input step. */
async function requoteFrom(account: string, quote: StoreQuoteView, workflow: string, lang: StoreRunLang, onFlow: (flow: StoreFlow) => void): Promise<string | null> {
  if (quote.files.length === 0) { onFlow({ phase: 'input', files: [], category: quote.category }); return null }
  const outcome = await requestStoreQuote(account, quote.workflow === '' ? workflow : quote.workflow, quote.category, quote.files.map((file) => file.id), lang)
  if (outcome.ok) { onFlow({ phase: 'quote', account, quote: outcome.value }); return null }
  if (outcome.code === 'INPUT_INVALID') { onFlow({ phase: 'input', files: [], category: quote.category, notice: outcome.code }); return null }
  return outcome.code
}

function QuoteStep({ flow, workflow, name, holder, copy, lang, onFlow, openLink }: {
  readonly flow: Extract<StoreFlow, { phase: 'quote' }>
  readonly workflow: string
  readonly name: string
  readonly holder: StoreHolder
  readonly copy: StoreRunCopy
  readonly lang: StoreRunLang
  readonly onFlow: (flow: StoreFlow) => void
  readonly openLink: (url: string) => void
}): ReactNode {
  const { quote, account } = flow
  const [now, setNow] = useState(() => Date.now())
  const [detail, setDetail] = useState(false)
  const [busy, setBusy] = useState<'use' | 'requote' | null>(null)
  const [error, setError] = useState<StoreInlineError | null>(null)
  const expiresAt = Date.parse(quote.expiresAt)
  const expired = quote.expired || (Number.isFinite(expiresAt) && expiresAt <= now)
  useEffect(() => {
    if (expired) return
    const timer = setInterval(() => setNow(Date.now()), QUOTE_TICK_MS)
    return () => clearInterval(timer)
  }, [expired])
  const blocked = expired ? null : quote.blocked
  const canTopUp = blocked !== null && blocked !== 'MEMBER_SHARED_CAP_REACHED' && (!holder.business || holder.manager)
  const use = async () => {
    setBusy('use')
    setError(null)
    const outcome = await startStoreRun(account, quote.quoteId)
    setBusy(null)
    if (outcome.ok) { onFlow({ phase: 'run', account, run: outcome.value }); return }
    if (outcome.code === 'INSUFFICIENT_CREDITS' || outcome.code === 'MEMBER_SHARED_CAP_REACHED') {
      onFlow({ phase: 'quote', account, quote: { ...quote, blocked: outcome.code } })
      return
    }
    if (outcome.code === 'QUOTE_EXPIRED' || outcome.code === 'TRIAL_USED' || outcome.code === 'QUOTE_REJECTED') {
      onFlow({ phase: 'quote', account, quote: { ...quote, expired: true } })
    }
    setError(errorOf(outcome.code, copy))
  }
  const requote = async () => {
    setBusy('requote')
    setError(null)
    const code = await requoteFrom(account, quote, workflow, lang, onFlow)
    setBusy(null)
    if (code !== null) setError(errorOf(code, copy))
  }
  const minutes = Number.isFinite(expiresAt) ? Math.max(0, Math.ceil((expiresAt - now) / 60_000)) : 30
  const trial = quote.trialUnits > 0 && !quote.beta
  const listTotal = quote.listMax > 0 ? quote.listMax : quote.units * quote.unitPrice
  const decline = <Button variant="ghost" disabled={busy !== null} onClick={() => onFlow({ phase: 'declined', account, quote })}>{copy.decline}</Button>
  return <StoreCardFrame title={copy.quoteTitle} badge={copy.badgeConfirm} tone={expired || blocked !== null ? 'warning' : 'brand'}
    phase="quote" name={name} copy={copy} {...(blocked === null ? {} : { reason: blocked })}>
    <dl className="store-run-quote">
      <div><dt>{copy.rowUnits}</dt><dd>{fillCopy(copy.unitsValue, { units: quote.units, category: categoryLabel(quote.category, copy) })}</dd></div>
      <div><dt>{copy.rowEstimate}</dt><dd>
        {quote.beta ? copy.betaValue : fillCopy(copy.estimateValue, { estimated: credits(quote.estimatedCredits, lang), max: credits(quote.maxCredits, lang) })}
        {trial ? <small>{fillCopy(copy.trialValue, {
          trial: quote.trialUnits, now: credits(quote.estimatedCredits, lang), price: credits(quote.unitPrice, lang), list: credits(listTotal, lang),
        })}</small> : null}
      </dd></div>
      <div><dt>{copy.rowBalance}</dt><dd>{credits(quote.funding.available, lang)}</dd></div>
      <div><dt>{copy.rowValid}</dt><dd>{expired ? copy.validExpired : fillCopy(copy.validLeft, { minutes })}</dd></div>
    </dl>
    {detail && !expired ? <div className="store-run-detail">
      <dl className="store-run-quote">
        <div><dt>{copy.detailUnitPrice}</dt><dd>{fillCopy(copy.unitPriceValue, { price: credits(quote.unitPrice, lang) })}</dd></div>
        {quote.files.length === 0 ? null : <div><dt>{copy.detailFiles}</dt><dd>{quote.files.map((file) => file.filename).join(lang === 'en' ? ', ' : '、')}</dd></div>}
      </dl>
      <p className="store-run-hint">{copy.chargeRule}</p>
      <p className="store-run-hint">{copy.detailAppeal}</p>
    </div> : null}
    {expired ? <p className="store-run-note" role="status">{copy.quoteExpired}</p>
      : blocked !== null ? <p className="store-run-note" role="alert">{blockedText(quote, holder, copy, lang)}</p> : null}
    <StoreInlineErrorView error={error} />
    <div className="store-run-actions">
      {expired
        ? <Button variant="primary" busy={busy === 'requote'} disabled={busy !== null} onClick={() => { void requote() }}>{copy.requote}</Button>
        : blocked !== null
          ? <>
            {canTopUp ? <Button variant="primary" onClick={() => openLink(STORE_BILLING_URL[lang])}>{holder.business ? copy.addCredits : copy.topUp}</Button> : null}
            <Button variant="secondary" busy={busy === 'requote'} disabled={busy !== null} onClick={() => { void requote() }}>{copy.requote}</Button>
          </>
          : <>
            <Button variant="primary" busy={busy === 'use'} disabled={busy !== null} onClick={() => { void use() }}>{copy.use}</Button>
            <Button variant="secondary" aria-expanded={detail} onClick={() => setDetail((value) => !value)}>{detail ? copy.hideDetail : copy.viewDetail}</Button>
          </>}
      {decline}
    </div>
  </StoreCardFrame>
}

function DeclinedStep({ flow, workflow, name, copy, lang, onFlow }: {
  readonly flow: Extract<StoreFlow, { phase: 'declined' }>
  readonly workflow: string
  readonly name: string
  readonly copy: StoreRunCopy
  readonly lang: StoreRunLang
  readonly onFlow: (flow: StoreFlow) => void
}): ReactNode {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<StoreInlineError | null>(null)
  const requote = async () => {
    setBusy(true)
    setError(null)
    const code = await requoteFrom(flow.account, flow.quote, workflow, lang, onFlow)
    setBusy(false)
    if (code !== null) setError(errorOf(code, copy))
  }
  return <StoreCardFrame title={copy.quoteTitle} badge={copy.badgeDeclined} tone="neutral" phase="declined" name={name} copy={copy}>
    <p className="store-run-lead" role="status">{copy.declined}</p>
    <StoreInlineErrorView error={error} />
    <div className="store-run-actions">
      <Button variant="secondary" busy={busy} onClick={() => { void requote() }}>{copy.requote}</Button>
    </div>
  </StoreCardFrame>
}

export function StoreRunCard({ flowKey, workflow, onOpenExternal }: StoreRunCardProps): ReactNode {
  const copy = useDesktopCopy().storeRun
  const lang = useDesktopLocale()
  const catalog = useStoreCatalog()
  const [flow, setFlowState] = useState<StoreFlow>(() => recallStoreFlow(flowKey) ?? EMPTY_INPUT)
  const setFlow = useCallback((next: StoreFlow) => {
    rememberStoreFlow(flowKey, next)
    setFlowState(next)
  }, [flowKey])
  useEffect(() => { if (storeCatalogSnapshot().kind === 'loading') void refreshStoreCatalog() }, [])
  const row = catalog.kind === 'read' ? catalog.workflows.find((item) => item.slug === workflow) : undefined
  const name = workflowNameOf(workflow, row, lang)
  const openLink = (url: string): void => {
    if (onOpenExternal !== undefined) onOpenExternal(url)
    else void openDesktopExternalLink(url)
  }
  const account = flow.phase === 'input' ? (catalog.kind === 'read' ? catalog.account : null) : flow.account
  const holderRow = catalog.kind === 'read' ? catalog.accounts.find((item) => item.id === account) : undefined
  const holder: StoreHolder = { business: holderRow?.kind === 'business', manager: holderRow?.role === 'owner' || holderRow?.role === 'billing_admin' }
  const common = { workflow, name, copy, lang, onFlow: setFlow }
  if (flow.phase === 'run') return <StoreRunResult flow={flow} {...common} openLink={openLink} />
  if (flow.phase === 'quote') return <QuoteStep key={`${flow.quote.quoteId}|${flow.quote.expiresAt}`} flow={flow} holder={holder} {...common} openLink={openLink} />
  if (flow.phase === 'declined') return <DeclinedStep flow={flow} {...common} />
  const gate = (text: string, reason?: string, retry = false) => <StoreCardFrame title={copy.inputTitle} badge={copy.badgeInput} tone="neutral"
    phase="input" name={name} copy={copy} {...(reason === undefined ? {} : { reason })}>
    <p className="store-run-lead" role="status">{text}</p>
    {retry ? <div className="store-run-actions">
      <Button variant="secondary" onClick={() => { void refreshStoreCatalog() }}>{copy.retryRead}</Button>
    </div> : null}
  </StoreCardFrame>
  if (catalog.kind === 'loading') return gate(copy.loading)
  if (catalog.kind === 'signed-out') return gate(copy.signedOut, catalog.code)
  if (catalog.kind === 'unavailable') return gate(copy.unavailable, catalog.code, true)
  if (catalog.account === null) return gate(copy.noAccount)
  if (row === undefined || row.status !== 'listed' || !row.runnable) return gate(copy.notRunnable)
  return <InputStep flow={flow} account={catalog.account} {...common} />
}
