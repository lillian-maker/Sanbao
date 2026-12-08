/** The run half of a conversation workflow card: progress while it runs, then either the
 *  delivery-and-appeal card or the failure card with 重试. The run is polled from the Store,
 *  which also advances it, so a card left open keeps the conversation current. */
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { Button } from '../ui/button.js'
import { StoreAppealDialog } from './store-appeal-dialog.js'
import { StoreCardFrame, StoreInlineErrorView } from './store-run-frame.js'
import { readStoreRun, retryStoreRun, settleStoreRun, type StoreFlow, type StoreRunView, type StoreUnitView } from './store-run-client.js'
import {
  appealCountdown, credits, errorOf, fillCopy, moment, type StoreInlineError, type StoreRunCopy, type StoreRunLang,
} from './store-run-format.js'

const POLL_MS = 5_000
const POLL_SLOW_MS = 15_000
const COUNTDOWN_TICK_MS = 60_000

const isLive = (run: StoreRunView): boolean => run.state === 'queued' || run.state === 'running'
const isDeliveredUnit = (unit: StoreUnitView): boolean => unit.state === 'reviewed' || unit.state === 'no_content'
const isUnqualified = (unit: StoreUnitView): boolean => !unit.billable && unit.state !== 'cancelled'

interface StepProps {
  readonly account: string
  readonly run: StoreRunView
  readonly name: string
  readonly copy: StoreRunCopy
  readonly lang: StoreRunLang
  readonly onRun: (run: StoreRunView) => void
}

function ProgressStep({ account, run, name, copy, onRun }: StepProps): ReactNode {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<StoreInlineError | null>(null)
  const total = Math.max(run.total, run.units.length)
  const done = Math.min(run.done, total)
  const queued = run.state === 'queued'
  const cancel = async () => {
    setBusy(true)
    setError(null)
    const outcome = await settleStoreRun(account, run.runId, 'cancel')
    setBusy(false)
    if (outcome.ok) onRun(outcome.value)
    else setError(errorOf(outcome.code, copy))
  }
  return <StoreCardFrame title={queued ? copy.queuedTitle : copy.runningTitle} badge={copy.badgeRunning} tone="brand" phase="running" name={name} copy={copy}>
    <div className="store-run-progress" role="progressbar" aria-label={copy.progressLabel}
      aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
      <i style={{ width: `${String(total === 0 ? 0 : Math.round(done / total * 100))}%` }} />
    </div>
    <p className="store-run-lead" aria-live="polite">{fillCopy(copy.progressValue, { done, total })}</p>
    <p className="store-run-hint">{queued && run.waiting ? copy.queuedLead : copy.runningLead}</p>
    <p className="store-run-hint">{copy.cancelNote}</p>
    <StoreInlineErrorView error={error} />
    <div className="store-run-actions">
      <Button variant="secondary" busy={busy} disabled={busy || run.cancelRequested || !run.canCancel}
        onClick={() => { void cancel() }}>{run.cancelRequested ? copy.cancelling : copy.cancelRun}</Button>
    </div>
  </StoreCardFrame>
}

function unitTag(unit: StoreUnitView, copy: StoreRunCopy): { readonly tone: 'success' | 'neutral', readonly text: string } {
  if (unit.state === 'cancelled') return { tone: 'neutral', text: copy.unitCancelled }
  return isUnqualified(unit) ? { tone: 'neutral', text: copy.unitUnqualified } : { tone: 'success', text: copy.unitQualified }
}

function DeliveryStep({ account, run, name, copy, lang, onRun, openLink }: StepProps & { readonly openLink: (url: string) => void }): ReactNode {
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<StoreInlineError | null>(null)
  const [appealing, setAppealing] = useState(false)
  const accepted = run.acceptedAt !== ''
  const appeal = run.appeal
  const windowOpen = !accepted && appeal === null
  useEffect(() => {
    if (!windowOpen) return
    const timer = setInterval(() => setNow(Date.now()), COUNTDOWN_TICK_MS)
    return () => clearInterval(timer)
  }, [windowOpen])
  const accept = async () => {
    setBusy(true)
    setError(null)
    const outcome = await settleStoreRun(account, run.runId, 'accept')
    setBusy(false)
    if (outcome.ok) onRun(outcome.value)
    else setError(errorOf(outcome.code, copy))
  }
  const shown = run.units.filter((unit) => unit.state !== 'queued' && unit.state !== 'reviewing')
  const qualified = shown.filter((unit) => unit.billable).length
  const unqualified = shown.filter(isUnqualified).length
  const deadline = moment(run.appealDeadline, lang)
  const charge = accepted
    ? fillCopy(copy.acceptedAt, { time: moment(run.acceptedAt, lang) })
    : fillCopy(run.charged > 0 ? copy.charged : copy.chargedFree, { charged: credits(run.charged, lang), deadline })
  const badge = accepted ? copy.badgeAccepted : appeal?.state === 'open' ? copy.badgeAppeal : copy.badgeDelivered
  return <StoreCardFrame title={copy.deliveryTitle} badge={badge} tone="success" phase="delivered" name={name} copy={copy}>
    <section className="store-run-section" aria-label={copy.deliverables}>
      <h4>{copy.deliverables}</h4>
      {run.summaryCsv === null ? null : <div className="store-run-links">
        <button type="button" className="text-button" onClick={() => openLink(run.summaryCsv!.zh)}>{copy.summaryZh}</button>
        <button type="button" className="text-button" onClick={() => openLink(run.summaryCsv!.en)}>{copy.summaryEn}</button>
      </div>}
      <p className="store-run-hint">{fillCopy(copy.unitsSummary, { qualified, unqualified })}</p>
      <ul className="store-run-units">
        {shown.map((unit) => {
          const tag = unitTag(unit, copy)
          return <li key={unit.position} className="store-run-unit" data-unit-state={unit.state}>
            <span className="store-run-unit-name" title={unit.filename}>{unit.filename}</span>
            <span className="store-tag" data-tone={tag.tone}>{tag.text}</span>
            {unit.annotationUrl === null ? null : <button type="button" className="text-button" aria-label={fillCopy(copy.reportFor, { name: unit.filename })}
              onClick={() => openLink(unit.annotationUrl!)}>{copy.report}</button>}
            {unit.inputUrl === null ? null : <button type="button" className="text-button" aria-label={fillCopy(copy.inputLinkFor, { name: unit.filename })}
              onClick={() => openLink(unit.inputUrl!)}>{copy.inputLink}</button>}
          </li>
        })}
      </ul>
    </section>
    <p className="store-run-lead">{charge}</p>
    {windowOpen && deadline !== '' ? <p className="store-run-hint" role="timer">{appealCountdown(run.appealDeadline, now, copy)}</p> : null}
    {appeal === null ? null : <p className="store-run-hint" role="status">{appeal.state === 'open'
      ? fillCopy(copy.appealOpen, { number: appeal.number })
      : fillCopy(copy.appealDecided, { number: appeal.number, refund: credits(appeal.refundCredits, lang) })}</p>}
    {run.canAccept ? <p className="store-run-hint">{copy.acceptHint}</p> : null}
    <StoreInlineErrorView error={error} />
    {run.canAccept || run.canAppeal ? <div className="store-run-actions">
      {run.canAccept ? <Button variant="primary" busy={busy} onClick={() => { void accept() }}>{copy.accept}</Button> : null}
      {run.canAppeal ? <Button variant="secondary" disabled={busy} onClick={() => setAppealing(true)}>{copy.appeal}</Button> : null}
    </div> : null}
    {appealing ? <StoreAppealDialog account={account} run={run} name={name} copy={copy} lang={lang}
      onClose={() => setAppealing(false)} onRun={(next) => { setAppealing(false); onRun(next) }} onRefresh={onRun} /> : null}
  </StoreCardFrame>
}

function failureLead(run: StoreRunView, copy: StoreRunCopy): string {
  if (run.state === 'cancelled') return copy.cancelledLead
  switch (run.failureCode) {
    case 'ENGINE_UNAVAILABLE': return copy.failureEngine
    case 'BUSY': return copy.failureBusy
    case 'DAILY_LIMIT_REACHED': return copy.failureDaily
    case 'INPUT_REJECTED': return copy.failureInput
    case 'TIMEOUT': return copy.failureTimeout
    default: return copy.failedLead
  }
}

function EndedStep({ account, run, name, copy, lang, onFlow }: StepProps & { readonly onFlow: (flow: StoreFlow) => void }): ReactNode {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<StoreInlineError | null>(null)
  const cancelled = run.state === 'cancelled'
  const retry = async () => {
    setBusy(true)
    setError(null)
    const outcome = await retryStoreRun(account, run.runId, lang)
    setBusy(false)
    if (outcome.ok) onFlow({ phase: 'quote', account, quote: outcome.value })
    else setError(errorOf(outcome.code, copy))
  }
  return <StoreCardFrame title={cancelled ? copy.cancelledTitle : copy.failedTitle} badge={cancelled ? copy.badgeCancelled : copy.badgeFailed}
    tone={cancelled ? 'neutral' : 'danger'} phase={cancelled ? 'cancelled' : 'failed'} name={name} copy={copy}
    {...(run.failureCode === '' ? {} : { reason: run.failureCode })}>
    <p className="store-run-lead">{failureLead(run, copy)}</p>
    <p className="store-run-hint">{run.maxCredits > 0 ? fillCopy(copy.refundHeld, { max: credits(run.maxCredits, lang) }) : copy.refundNone}</p>
    {cancelled ? null : <p className="store-run-hint">{copy.retryHint}</p>}
    <StoreInlineErrorView error={error} />
    {cancelled ? null : <div className="store-run-actions">
      <Button variant="primary" busy={busy} onClick={() => { void retry() }}>{copy.retry}</Button>
    </div>}
  </StoreCardFrame>
}

export function StoreRunResult({ flow, name, copy, lang, onFlow, openLink }: {
  readonly flow: Extract<StoreFlow, { phase: 'run' }>
  readonly workflow: string
  readonly name: string
  readonly copy: StoreRunCopy
  readonly lang: StoreRunLang
  readonly onFlow: (flow: StoreFlow) => void
  readonly openLink: (url: string) => void
}): ReactNode {
  const { account, run } = flow
  const live = isLive(run)
  const [failures, setFailures] = useState(0)
  const onFlowRef = useRef(onFlow)
  onFlowRef.current = onFlow
  useEffect(() => {
    if (!live) return
    let alive = true
    const timer = setTimeout(() => {
      void readStoreRun(account, run.runId).then((outcome) => {
        if (!alive) return
        if (outcome.ok) {
          setFailures(0)
          onFlowRef.current({ phase: 'run', account, run: outcome.value })
        } else {
          setFailures((count) => count + 1)
        }
      })
    }, failures > 0 ? POLL_SLOW_MS : POLL_MS)
    return () => { alive = false; clearTimeout(timer) }
  }, [account, run, live, failures])
  const onRun = (next: StoreRunView) => onFlow({ phase: 'run', account, run: next })
  const props: StepProps = { account, run, name, copy, lang, onRun }
  if (live) return <ProgressStep {...props} />
  if (run.units.some(isDeliveredUnit)) return <DeliveryStep {...props} openLink={openLink} />
  return <EndedStep {...props} onFlow={onFlow} />
}
