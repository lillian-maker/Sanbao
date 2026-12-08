/** 申诉 for a delivered run: pick the units (or 全部), say what went wrong, give a reason. The
 *  buttons only name the act; what is being appealed is spelled out in the summary line. */
import { useId, useState, type ReactNode } from 'react'

import { Button } from '../ui/button.js'
import { Modal } from '../ui/dialog.js'
import { StoreInlineErrorView } from './store-run-frame.js'
import { STORE_APPEAL_ITEMS, STORE_APPEAL_OTHER, appealStoreRun, readStoreRun, type StoreRunView } from './store-run-client.js'
import { errorOf, fillCopy, moment, type StoreInlineError, type StoreRunCopy, type StoreRunLang } from './store-run-format.js'

const REASON_LIMIT = 2000

const itemLabel = (index: number, copy: StoreRunCopy): string => copy[`item${String(index)}` as keyof StoreRunCopy]

export function StoreAppealDialog({ account, run, name, copy, lang, onClose, onRun, onRefresh }: {
  readonly account: string
  readonly run: StoreRunView
  readonly name: string
  readonly copy: StoreRunCopy
  readonly lang: StoreRunLang
  readonly onClose: () => void
  /** The appeal was filed; the dialog is done. */
  readonly onRun: (run: StoreRunView) => void
  /** The Store said the run moved on (appeal exists, window closed); the card re-reads it. */
  readonly onRefresh: (run: StoreRunView) => void
}): ReactNode {
  const ids = useId()
  const units = run.units.filter((unit) => unit.state !== 'cancelled')
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set())
  const [item, setItem] = useState(0)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<StoreInlineError | null>(null)
  const other = STORE_APPEAL_ITEMS[item] === STORE_APPEAL_OTHER
  const all = units.length > 0 && chosen.size === units.length
  const toggle = (ref: string) => setChosen((prev) => {
    const next = new Set(prev)
    if (next.has(ref)) next.delete(ref)
    else next.add(ref)
    return next
  })
  const names = units.filter((unit) => chosen.has(String(unit.position))).map((unit) => unit.filename)
  const summary = names.length === 0
    ? copy.appealSummaryEmpty
    : fillCopy(copy.appealSummary, { units: names.join(lang === 'en' ? ', ' : '、'), item: itemLabel(item, copy) })
  const submit = async () => {
    if (chosen.size === 0) { setError({ text: copy.needUnits }); return }
    const text = reason.trim()
    if (other && text === '') { setError({ text: copy.needReason }); return }
    setBusy(true)
    setError(null)
    const value = STORE_APPEAL_ITEMS[item]!
    const outcome = await appealStoreRun(account, run.runId, [...chosen], value, text === '' ? value : text)
    if (outcome.ok) { setBusy(false); onRun(outcome.value); return }
    setError(errorOf(outcome.code, copy))
    if (outcome.code === 'APPEAL_EXISTS' || outcome.code === 'APPEAL_WINDOW_CLOSED') {
      const fresh = await readStoreRun(account, run.runId)
      if (fresh.ok) onRefresh(fresh.value)
    }
    setBusy(false)
  }
  return <Modal label={copy.appealTitle} className="store-appeal-dialog" onClose={onClose} closeOnBackdrop={!busy} closeOnEsc={!busy}>
    <h2>{copy.appealTitle}</h2>
    <p className="store-run-lead">{name} · {fillCopy(copy.appealLead, { deadline: moment(run.appealDeadline, lang) })}</p>
    <fieldset className="store-run-field">
      <legend>{copy.appealUnits}</legend>
      <div className="store-run-options">
        <label className="store-run-option">
          <input type="checkbox" checked={all} disabled={busy || units.length === 0}
            onChange={() => setChosen(all ? new Set() : new Set(units.map((unit) => String(unit.position))))} />
          <span>{copy.appealAll}</span>
        </label>
        {units.map((unit) => <label key={unit.position} className="store-run-option">
          <input type="checkbox" checked={chosen.has(String(unit.position))} disabled={busy} onChange={() => toggle(String(unit.position))} />
          <span>{unit.filename}</span>
        </label>)}
      </div>
    </fieldset>
    <fieldset className="store-run-field">
      <legend>{copy.appealItem}</legend>
      <div className="store-run-options">
        {STORE_APPEAL_ITEMS.map((value, index) => <label key={value} className="store-run-option">
          <input type="radio" name={`${ids}-item`} checked={item === index} disabled={busy} onChange={() => setItem(index)} />
          <span>{itemLabel(index, copy)}</span>
        </label>)}
      </div>
    </fieldset>
    <label className="store-run-reason" htmlFor={`${ids}-reason`}>
      <span>{copy.appealReason}<small>{other ? copy.reasonRequired : copy.reasonOptional}</small></span>
    </label>
    <textarea id={`${ids}-reason`} className="store-run-textarea" rows={4} maxLength={REASON_LIMIT} value={reason} disabled={busy}
      aria-required={other} aria-invalid={error?.text === copy.needReason || undefined} onChange={(event) => setReason(event.currentTarget.value)} />
    <p className="store-run-summary" role="status">{summary}</p>
    <StoreInlineErrorView error={error} />
    <div className="sg-dialog-actions">
      <Button variant="ghost" disabled={busy} onClick={onClose}>{copy.cancel}</Button>
      <Button variant="primary" busy={busy} onClick={() => { void submit() }}>{copy.submit}</Button>
    </div>
  </Modal>
}
