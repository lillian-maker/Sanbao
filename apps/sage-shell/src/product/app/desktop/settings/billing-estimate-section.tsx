import { useEffect, useState, type ReactNode } from 'react'

import {
  BILLING_UNIT_LABELS,
  fetchBilling,
  postBilling,
  type BillingReadResult,
  type BillingRecordEntry,
  type BillingUnit,
} from './billing-directory.js'
import { formatRelativeTime } from '../ui/relative-time.js'
import { explainRefusal } from '../ui/reason-copy.js'

/** S064/S066 (Figma 用量与账单 › 本地账单估算): the estimate panel over
 *  `/.sage/billing`. Every row is a real `billing/records.json` snapshot computed
 *  from device-local usage ledgers — labelled 估算, never an invoice, and no
 *  payment provider exists in this build (Q-L1 本地推算, Q-L2 去除官网加购).
 *  Unavailable reads show the named code; writes re-read the route afterwards —
 *  the receipt is never painted as the list. */

const UNITS: readonly BillingUnit[] = ['flow-run', 'review-report', 'outcome-evaluation', 'playbook-run']

function money(amount: number, currency: string): string {
  return `${currency} ${amount.toFixed(2)}`
}

function periodLabel(period: string): string {
  const [year, month] = period.split('-')
  return `${year} 年 ${String(Number(month))} 月`
}

function BreakdownDetails({ record }: { readonly record: BillingRecordEntry }): ReactNode {
  return <details className="billing-record-details">
    <summary>明细</summary>
    <table>
      <thead>
        <tr>
          <th scope="col">项目</th>
          <th scope="col">数量</th>
          <th scope="col">单价</th>
          <th scope="col">金额</th>
        </tr>
      </thead>
      <tbody>
        {record.sourceBreakdown.map((line) => <tr key={line.unit}>
          <td>{line.label}</td>
          <td>{String(line.count)}</td>
          <td>{money(line.unitPrice, record.currency)}</td>
          <td>{money(line.amount, record.currency)}</td>
        </tr>)}
      </tbody>
    </table>
    <p className="workspace-note" role="status">
      {`记录号 ${record.recordId} · 生成于 ${formatRelativeTime(record.generatedAt) ?? record.generatedAt}；估算快照，重算同一账期会替换此记录。`}
    </p>
  </details>
}

export function BillingEstimateSection(): ReactNode {
  const [snapshot, setSnapshot] = useState<BillingReadResult | 'loading'>('loading')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [period, setPeriod] = useState(() => new Date().toISOString().slice(0, 7))
  const [priceDraft, setPriceDraft] = useState<Readonly<Record<BillingUnit, string>> | null>(null)

  const reload = () => { void fetchBilling().then(setSnapshot) }
  useEffect(reload, [])

  const read = snapshot !== 'loading' && snapshot.state === 'read' ? snapshot : null
  const records = read === null ? [] : [...read.records].sort((a, b) =>
    a.period === b.period ? b.generatedAt.localeCompare(a.generatedAt) : b.period.localeCompare(a.period))

  // The price draft mirrors the last authoritative read until the user edits it;
  // a refused save keeps the stored values on screen (same contract as thresholds).
  const draft: Readonly<Record<BillingUnit, string>> = priceDraft
    ?? Object.fromEntries(UNITS.map((unit) => [unit, String(read?.priceBook.units.find((item) => item.unit === unit)?.unitPrice ?? 0)])) as Record<BillingUnit, string>

  const write = async (body: Record<string, unknown>) => {
    setBusy(true)
    setNotice(null)
    try {
      const result = await postBilling(body)
      if (result.state === 'saved') {
        setPriceDraft(null)
        reload()
        return true
      }
      setNotice(result.message ?? explainRefusal('写入未保存', result.code ?? result.state))
      return false
    } finally {
      setBusy(false)
    }
  }

  const submitGenerate = () => {
    void write({ action: 'billing-generate', period: period.trim() })
  }

  const submitPriceBook = () => {
    const units = UNITS.map((unit) => ({ unit, unitPrice: Number.parseFloat(draft[unit]) }))
    if (units.some((item) => !Number.isFinite(item.unitPrice) || item.unitPrice < 0)) {
      setNotice('单价必须是非负数字。')
      return
    }
    void write({ action: 'price-book-update', units })
  }

  return <section className="usage-card billing-estimate" aria-label="本地用量估算">
    <header className="billing-estimate-header">
      <div>
        <h2>本地用量估算</h2>
        <p className="page-note">按本机台账（流程运行 / 审核报告 / 成果评估 / 剧本运行）估算金额；不是厂商账单或发票，本版本无第三方支付。</p>
      </div>
      <div className="billing-estimate-actions">
        <label className="inbox-field billing-period-field">
          <span>账期</span>
          <input type="month" value={period} aria-label="估算账期" onChange={(event) => setPeriod(event.currentTarget.value)} />
        </label>
        <button type="button" className="sg-button sg-button-secondary" disabled={busy || !/^\d{4}-\d{2}$/u.test(period.trim())}
          aria-label="生成账期估算" onClick={submitGenerate}>生成估算</button>
      </div>
    </header>

    {snapshot === 'loading'
      ? <p className="workspace-note" role="status">正在读取本地估算记录…</p>
      : snapshot.state !== 'read'
        ? <p className="workspace-note" role="status" data-reason={snapshot.code ?? 'billing-unavailable'}>估算记录暂时读不出来，这不代表本期没有消耗。</p>
        : <>
          {records.length === 0
            ? <p className="workspace-note" role="status">还没有估算记录。选择账期后点「生成估算」，Sage 会按本机台账汇总该月的流程运行、审核报告、成果评估与剧本运行。</p>
            : <table className="billing-records-table">
              <thead>
                <tr>
                  <th scope="col">账期</th>
                  <th scope="col">估算金额</th>
                  <th scope="col">状态</th>
                  <th scope="col">生成时间</th>
                  <th scope="col">明细</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => <tr key={record.recordId} data-record-id={record.recordId}>
                  <td>{periodLabel(record.period)}</td>
                  <td>{money(record.amount, record.currency)}</td>
                  <td><span className="control-item-badge">估算</span></td>
                  <td>{formatRelativeTime(record.generatedAt) ?? record.generatedAt}</td>
                  <td><BreakdownDetails record={record} /></td>
                </tr>)}
              </tbody>
            </table>}

          <div className="billing-price-book" role="group" aria-label="估算单价">
            <h3>估算单价（{read?.priceBook.currency ?? 'CNY'}）</h3>
            <div className="billing-price-grid">
              {UNITS.map((unit) => <label className="inbox-field" key={unit}>
                <span>{BILLING_UNIT_LABELS[unit]}</span>
                <input type="number" min={0} step="0.01" inputMode="decimal"
                  value={draft[unit]} aria-label={`${BILLING_UNIT_LABELS[unit]}单价`}
                  disabled={busy}
                  onChange={(event) => setPriceDraft({ ...draft, [unit]: event.currentTarget.value })} />
              </label>)}
            </div>
            <div className="billing-price-actions">
              <button type="button" className="sg-button sg-button-secondary" disabled={busy}
                aria-label="保存估算单价" onClick={submitPriceBook}>保存单价</button>
              <p className="page-note">单价只影响之后生成的估算；已生成的记录保留当时的单价快照。</p>
            </div>
          </div>
        </>}

    {notice !== null ? <p className="workspace-note" role="alert">{notice}</p> : null}
  </section>
}
