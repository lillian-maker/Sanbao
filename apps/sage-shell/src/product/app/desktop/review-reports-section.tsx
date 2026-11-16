import { useState, type ReactNode } from 'react'

import { EXPERT_REGISTRY } from '../../expert-registry.generated.js'
import type { DesktopReviewFinding, DesktopReviewReport, DesktopReviews } from './client.js'
import { postReview } from './review-directory.js'
import { explainRefusal } from './reason-copy.js'

/** S023 (Figma 内容审核结果卡): the multi-expert review card inside the session view.
 *  Reports + findings ride the `/.sage/state` poll (`reviews` slot); writes go through
 *  `POST /.sage/reviews` and then ask the page to re-read — the write receipt is never
 *  painted as the list. An unavailable slot renders its code, never fabricated rows. */

const SEVERITY_CLASS: Readonly<Record<DesktopReviewFinding['severity'], string>> = {
  high: 'review-severity-high',
  medium: 'review-severity-medium',
  low: 'review-severity-low',
}

const SEVERITY_LABELS: Readonly<Record<DesktopReviewFinding['severity'], string>> = {
  high: '高',
  medium: '中',
  low: '低',
}

const STATUS_LABELS: Readonly<Record<DesktopReviewFinding['status'], string>> = {
  pending: '待处理',
  applied: '已应用',
  dismissed: '已忽略',
}

function expertLabel(expertId: string): string {
  const found = EXPERT_REGISTRY.experts.find((expert) => expert.id === expertId)
  return found === undefined ? expertId : `${found.alias} · ${found.title}`
}

function reportTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${String(date.getMonth() + 1)}月${String(date.getDate())}日 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function FindingRow({ finding, busy, onWrite }: {
  readonly finding: DesktopReviewFinding
  readonly busy: boolean
  readonly onWrite: (body: Record<string, unknown>) => void
}): ReactNode {
  const pending = finding.status === 'pending'
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const copy = () => {
    const text = `${finding.quote}\n\n改写建议：${finding.suggestion}`
    const clipboard = navigator.clipboard
    if (clipboard === undefined) { setCopyState('failed'); return }
    void clipboard.writeText(text).then(
      () => { setCopyState('copied'); setTimeout(() => setCopyState('idle'), 1500) },
      () => setCopyState('failed'),
    )
  }
  return <li className={`review-finding review-finding-${finding.status}`} data-finding-id={finding.findingId}>
    <div className="review-finding-head">
      <span className={`review-badge ${SEVERITY_CLASS[finding.severity]}`}>{SEVERITY_LABELS[finding.severity]}</span>
      <span className="review-category">{finding.category}</span>
      <span className="review-status">{STATUS_LABELS[finding.status]}</span>
    </div>
    <blockquote className="review-quote">{finding.quote}</blockquote>
    <p className="review-suggestion"><strong>改写建议：</strong>{finding.suggestion}</p>
    {finding.basis === null ? null : <p className="review-basis">依据：{finding.basis}</p>}
    <div className="review-finding-actions">
      {pending
        ? <button type="button" className="text-button" disabled={busy}
          aria-label={`应用改写 ${finding.findingId}`}
          onClick={() => onWrite({ action: 'finding-apply', findingId: finding.findingId })}>
          应用改写
        </button>
        : null}
      <button type="button" className="text-button" disabled={busy}
        aria-label={`复制 ${finding.findingId}`}
        onClick={copy}>
        {copyState === 'copied' ? '已复制' : copyState === 'failed' ? '复制失败' : '复制'}
      </button>
      {pending
        ? <button type="button" className="text-button" disabled={busy}
          aria-label={`忽略 ${finding.findingId}`}
          onClick={() => onWrite({ action: 'finding-dismiss', findingId: finding.findingId })}>
          忽略
        </button>
        : null}
    </div>
  </li>
}

function reportMarkdown(report: DesktopReviewReport, findings: readonly DesktopReviewFinding[]): string {
  const lines = [
    `# 内容审核报告 ${report.reportId}`,
    '',
    `- 判定：${report.verdict}`,
    `- 时间：${report.createdAt}`,
    `- 成果：${report.artifactId ?? '无'}`,
    `- 参与专家：${report.expertIds.map(expertLabel).join('、')}`,
    `- 发现：${findings.length} 条（待处理 ${findings.filter((finding) => finding.status === 'pending').length} 条）`,
    '',
    '## 发现明细',
    '',
  ]
  for (const finding of findings) {
    lines.push(
      `### ${SEVERITY_LABELS[finding.severity]} · ${finding.category} · ${STATUS_LABELS[finding.status]}`,
      '',
      `> ${finding.quote}`,
      '',
      `改写建议：${finding.suggestion}`,
      `依据：${finding.basis ?? '—'}`,
      '',
    )
  }
  return `${lines.join('\n')}\n`
}

function downloadReport(report: DesktopReviewReport, findings: readonly DesktopReviewFinding[]): void {
  const blob = new Blob([reportMarkdown(report, findings)], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `review-report-${report.reportId}.md`
  anchor.click()
  URL.revokeObjectURL(url)
}

function ReportCard({ report, findings, busy, onWrite }: {
  readonly report: DesktopReviewReport
  readonly findings: readonly DesktopReviewFinding[]
  readonly busy: boolean
  readonly onWrite: (body: Record<string, unknown>) => void
}): ReactNode {
  const pendingCount = findings.filter((finding) => finding.status === 'pending').length
  const categoryCounts = new Map<string, number>()
  for (const finding of findings) categoryCounts.set(finding.category, (categoryCounts.get(finding.category) ?? 0) + 1)
  return <article className="review-report" data-report-id={report.reportId}>
    <header className="review-report-head">
      <div>
        <h3>内容审核报告</h3>
        <p className="review-report-meta">
          {report.verdict} · {reportTime(report.createdAt)}
          {report.artifactId === null ? '' : ` · 成果 ${report.artifactId}`}
        </p>
      </div>
      <div className="review-report-side">
        <span className="review-report-state">{pendingCount === 0 ? '全部处理' : `${pendingCount} 条待处理`}</span>
        <button type="button" className="text-button"
          aria-label={`导出报告 ${report.reportId}`}
          onClick={() => downloadReport(report, findings)}>
          导出报告
        </button>
      </div>
    </header>
    <div className="review-experts" aria-label="参与专家">
      {report.expertIds.map((expertId) => <span className="review-expert" key={expertId}>{expertLabel(expertId)}</span>)}
    </div>
    {findings.length === 0 ? null
      : <div className="review-category-counts" aria-label="分类统计">
        {[...categoryCounts.entries()].map(([category, count]) =>
          <span key={category} className="review-category-count">{category} {count}</span>)}
      </div>}
    {findings.length === 0
      ? <p className="review-empty">本报告暂无 finding。</p>
      : <ul className="review-findings">
        {findings.map((finding) => <FindingRow key={finding.findingId} finding={finding} busy={busy} onWrite={onWrite} />)}
      </ul>}
  </article>
}

export function ReviewReportsSection({ matterRef, reviews, onChanged }: {
  readonly matterRef?: string
  readonly reviews?: DesktopReviews
  readonly onChanged?: () => void
}): ReactNode {
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const write = async (body: Record<string, unknown>) => {
    setBusy(true)
    setNotice(null)
    try {
      const result = await postReview(body)
      if (result.state === 'saved') {
        onChanged?.()
      } else {
        setNotice(result.message ?? explainRefusal('写入未保存', result.code ?? result.state))
      }
    } finally {
      setBusy(false)
    }
  }

  // Reports belong to a matter; a session without one must not show another matter's card.
  if (matterRef === undefined || reviews === undefined) return null
  if (reviews.state === 'unavailable') {
    return <section className="review-section" aria-label="内容审核">
      <p className="review-note" data-reason={reviews.code ?? 'unavailable'}>审核记录暂时读不出来。</p>
    </section>
  }

  const reports = reviews.reports.filter((report) => report.matterId === matterRef)
  if (reports.length === 0) return null

  return <section className="review-section" aria-label="内容审核">
    <h2 className="review-section-title">内容审核</h2>
    {reports.map((report) => {
      const findings = reviews.findings.filter((finding) => finding.reportId === report.reportId)
      return <ReportCard key={report.reportId} report={report} findings={findings} busy={busy} onWrite={(body) => { void write(body) }} />
    })}
    {notice !== null ? <p className="review-note" role="alert">{notice}</p> : null}
  </section>
}
