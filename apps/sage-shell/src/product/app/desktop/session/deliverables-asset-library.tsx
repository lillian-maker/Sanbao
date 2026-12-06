/**
 * F07 (Figma 帧 54–56 · 639:2 / 682:2): 5-Category Deliverables Asset Library (`全部 / 报告 / 表格 / 简报 / 其他`)
 * with preflight verification badge, source traceability, preview dispatch, and inline version rollback.
 */
import { useState, type ReactNode } from 'react'
import { ArtifactVersionBrowser } from './artifact-version-browser.js'
import type { DesktopArtifactCard, DesktopArtifacts } from '../client/client.js'

export const DELIVERABLE_CATEGORIES = ['全部', '报告', '表格', '简报', '其他'] as const
export type DeliverableCategory = (typeof DELIVERABLE_CATEGORIES)[number]

export function classifyDeliverableCategory(kind: string, name: string): Exclude<DeliverableCategory, '全部'> {
  const lower = name.toLowerCase()
  if (kind === 'csv' || lower.endsWith('.xlsx') || lower.endsWith('.xls')) return '表格'
  if (kind === 'html' || lower.endsWith('.pptx') || lower.endsWith('.ppt') || /brief|简报|周报/iu.test(name)) return '简报'
  if (kind === 'markdown' || kind === 'pdf' || lower.endsWith('.docx') || lower.endsWith('.doc')) return '报告'
  return '其他'
}

const PREFLIGHT_LABEL: Readonly<Record<'passed' | 'warning' | 'failed', string>> = {
  passed: '预检通过',
  warning: '预检告警',
  failed: '预检失败',
}

const PREFLIGHT_CHECK_LABELS: Readonly<Record<string, string>> = {
  'utf8-clean:passed': 'UTF-8 编码完好',
  'utf8-clean:failed': 'UTF-8 编码异常',
  'stat-readable:passed': '文件可读性已确认',
  'non-empty:failed': '空文件',
  'non-blank:failed': '仅含空白字符',
  'csv-rows:warning': '缺少数据行',
  'csv-columns:warning': '表格列数不一致',
  'json-syntax:passed': 'JSON 语法有效',
  'json-syntax:failed': 'JSON 语法错误',
  'md-fences:passed': '代码块围栏已闭合',
  'md-fences:warning': '代码块围栏未闭合',
  'html-structure:passed': 'HTML 结构完整',
  'html-structure:warning': '缺少 HTML 根容器',
}

function formatPreflightCheck(code: string): string {
  const mapped = PREFLIGHT_CHECK_LABELS[code]
  if (mapped !== undefined) return mapped
  const csvMatch = /^csv-table:(\d+)-rows$/u.exec(code)
  if (csvMatch !== null) return `${csvMatch[1]} 行有效数据`
  return '格式已校核'
}

export function DeliverablesAssetLibrarySection({
  artifacts,
  matterTitle,
  onOpenArtifact,
  onRestored,
}: {
  readonly artifacts?: DesktopArtifacts | undefined
  readonly matterTitle?: string | null | undefined
  readonly onOpenArtifact?: ((artifactId: string) => void) | undefined
  readonly onRestored?: (() => void) | undefined
}): ReactNode {
  const [category, setCategory] = useState<DeliverableCategory>('全部')
  const [query, setQuery] = useState('')
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null)

  if (artifacts === undefined) return null
  if (artifacts.state === 'unavailable') {
    return <section className="usage-card deliverables-library" aria-label="成果资产库">
      <p className="page-note" role="status">当前成果列表暂时无法读取。</p>
    </section>
  }

  const cards = artifacts.cards
  if (cards.length === 0) return null

  const needle = query.trim().toLowerCase()
  const filtered: readonly DesktopArtifactCard[] = cards.filter((card) => {
    const cat = classifyDeliverableCategory(card.kind, card.name)
    if (category !== '全部' && cat !== category) return false
    if (needle !== '' && !card.name.toLowerCase().includes(needle)) return false
    return true
  })

  return <section className="usage-card deliverables-library" aria-label="成果资产库">
    <div className="settings-observed-row">
      <div className="page-tabs" role="tablist" aria-label="成果资产分类">
        {DELIVERABLE_CATEGORIES.map((tab) => {
          const count = tab === '全部'
            ? cards.length
            : cards.filter((c) => classifyDeliverableCategory(c.kind, c.name) === tab).length
          return <button key={tab} type="button" role="tab" aria-label={`成果分类 ${tab}`}
            aria-selected={category === tab} className={category === tab ? 'active' : ''}
            onClick={() => setCategory(tab)}>
            {`${tab} ${String(count)}`}
          </button>
        })}
      </div>
      <input aria-label="搜索成果资产" placeholder="搜索成果文件名…" value={query}
        onChange={(e) => setQuery(e.currentTarget.value)} />
    </div>
    {filtered.length === 0
      ? <p className="page-note" role="status">当前分类或搜索条件下没有匹配的成果文件。</p>
      : <ul className="workspace-list" aria-label="成果资产列表">
          {filtered.map((card) => {
            const cat = classifyDeliverableCategory(card.kind, card.name)
            const historyOpen = expandedHistoryId === card.artifactId
            return <li key={card.artifactId} className="matter-row" data-artifact-card={card.artifactId}>
              <div className="settings-observed-row">
                <span className="settings-row-text">
                  <strong>{card.name}</strong>
                  <small>
                    {[
                      `类型：${cat}`,
                      card.bytes === null ? null : `${String(card.bytes)} B`,
                      matterTitle != null && matterTitle !== '' ? `来源任务：${matterTitle}` : null,
                    ].filter((p): p is string => p !== null).join(' · ')}
                  </small>
                </span>
                <span className="control-item-badge">{cat}</span>
                {card.preflight === undefined ? null : <>
                  <span className="control-item-badge" data-preflight={card.preflight.status} title={card.preflight.summary}>
                    {PREFLIGHT_LABEL[card.preflight.status]}
                  </span>
                  {card.preflight.checks?.map((chk) => (
                    <span key={chk} className="control-item-badge">{formatPreflightCheck(chk)}</span>
                  ))}
                </>}
                {onOpenArtifact === undefined ? null : (
                  <button type="button" className="text-button" aria-label={`打开成果预览 ${card.name}`}
                    onClick={() => onOpenArtifact(card.artifactId)}>预览</button>
                )}
                <button type="button" className="text-button" aria-expanded={historyOpen}
                  aria-label={`版本历史 ${card.name}`}
                  onClick={() => setExpandedHistoryId(historyOpen ? null : card.artifactId)}>
                  {historyOpen ? '收起版本' : '版本历史'}
                </button>
              </div>
              {historyOpen
                ? <ArtifactVersionBrowser artifactId={card.artifactId} name={card.name} onRestored={onRestored} />
                : null}
            </li>
          })}
        </ul>}
  </section>
}
