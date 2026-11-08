import { useState, type ReactNode } from 'react'
import type { DesktopMatterList, DesktopMatterListItem } from './client.js'
import type { Page } from './desktop-home-content.js'
import { Icon, type DesktopIconName } from './icons.js'
import { formatRelativeTime } from './relative-time.js'

/** 通知中心（帧 61）。
 *
 *  帧 61 的四个分类里只有三个能落到真实事实：待处理事项 / 任务进展与收件共用同一条
 *  `matterList` 投影。**服务状态没有任何服务健康读数来源**，所以它不渲染空列表，而是明说
 *  未接通。未读标记、推送与已读状态同样不存在，不伪造红点和数字。
 *
 *  设计稿的铃铛入口在页面右上角，不在侧栏（帧 61 备注）。 */

type Kind = 'action' | 'in-progress' | 'acceptance'
type FilterId = 'all' | 'action' | 'progress' | 'service'

const FILTERS: readonly { readonly id: FilterId, readonly label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'action', label: '待处理事项' },
  { id: 'progress', label: '任务进展' },
  { id: 'service', label: '服务状态' },
]

const KIND_COPY: Record<Kind, string> = {
  action: '待我处理',
  'in-progress': '进行中',
  acceptance: '待验收',
}

const KIND_ICON: Record<Kind, DesktopIconName> = {
  action: 'bolt',
  'in-progress': 'clock',
  acceptance: 'check',
}

const TRIGGER_LABEL: Record<string, string> = {
  'attempt-unknown': '尝试结果未知',
  'attempt-failed': '尝试失败',
  'pending-inputs': '待继续输入',
}

export type NotificationCenterPageProps = {
  readonly list: DesktopMatterList | undefined
  readonly navigate: (page: Page) => void
  readonly onOpenMatter?: (matterRef: string) => void
}

function lineOf(item: DesktopMatterListItem): string {
  const parts = [KIND_COPY[item.partition]]
  if (item.triggers.length > 0) {
    parts.push(item.triggers.map(trigger => TRIGGER_LABEL[trigger.kind] ?? trigger.kind).join('、'))
  }
  if (item.acceptanceCandidateCount > 0) parts.push(`候选成果 ${String(item.acceptanceCandidateCount)} 项`)
  return parts.join(' · ')
}

function matchesFilter(partition: Kind, filter: FilterId): boolean {
  if (filter === 'action') return partition === 'action'
  if (filter === 'progress') return partition !== 'action'
  return filter === 'all'
}

export function NotificationCenterPage({ list, navigate, onOpenMatter }: NotificationCenterPageProps): ReactNode {
  const [filter, setFilter] = useState<FilterId>('all')
  const items = list?.state === 'read'
    ? [...list.items].sort((left, right) => (left.partition === 'action' ? -1 : 0) - (right.partition === 'action' ? -1 : 0))
    : []
  const filtered = items.filter(item => matchesFilter(item.partition, filter))
  const countOf = (id: FilterId): number | null => {
    if (list?.state !== 'read') return null
    if (id === 'all') return items.length
    if (id === 'action') return items.filter(item => item.partition === 'action').length
    if (id === 'progress') return items.filter(item => item.partition !== 'action').length
    return null
  }
  const emptyText = filter === 'action'
    ? '当前没有待处理事项。'
    : filter === 'progress'
      ? '当前没有任务进展。'
      : '当前没有需要处理的事项。'
  return <section className="welcome-content partition-page" aria-label="通知中心">
    <header className="partition-header">
      <div>
        <h1>通知中心</h1>
        <p className="page-note">需要你处理的事项会出现在这里；点击条目进入收件或对应页面。</p>
      </div>
      <div className="page-tabs">
        <button type="button" className="text-button" aria-label="通知设置" onClick={() => navigate('账号与设置')}>通知设置</button>
        <button type="button" className="text-button" aria-label="返回任务输入" onClick={() => navigate('新任务')}>返回任务输入</button>
      </div>
    </header>
    <div className="page-tabs" role="tablist" aria-label="通知分类">
      {FILTERS.map(entry => {
        const count = countOf(entry.id)
        return <button key={entry.id} type="button" role="tab" aria-label={entry.label}
          aria-selected={filter === entry.id} className={filter === entry.id ? 'active' : ''}
          onClick={() => setFilter(entry.id)}>
          {entry.label}{count === null ? null : <span className="partition-row-note">{` ${String(count)}`}</span>}
        </button>
      })}
    </div>
    <p className="workspace-note" role="status">
      未读标记与系统推送尚未接通：本页只列已记录的事项事实，不代表全部提醒。
    </p>
    {list === undefined || list.state === 'unavailable'
      ? <p className="workspace-note" role="status">{`事项名册读取不可用（原因码 ${list?.code ?? 'matter-list-unavailable'}）；不据此断言没有提醒。`}</p>
      : filter === 'service'
        ? <p className="workspace-note" role="status">服务状态来源尚未接通：本机没有服务健康读数，不显示任何服务状态。</p>
        : filtered.length === 0
          ? <p className="workspace-note" role="status">{emptyText}</p>
          : <ul className="workspace-list partition-list" aria-label="通知条目">
            {filtered.map(item => {
              const target: Page = item.partition === 'action' ? '收件' : item.partition === 'in-progress' ? '进行中' : '成果'
              const openable = onOpenMatter !== undefined && item.matterRef !== null && item.lifecycle === 'active'
              const updated = formatRelativeTime(item.updatedAt)
              return <li key={item.itemId} className="matter-row partition-row" data-matter-partition={item.partition}>
                <span className="partition-row-icon" aria-hidden="true"><Icon name={KIND_ICON[item.partition]} size={16} /></span>
                <div className="partition-row-main">
                  <strong>{item.title}</strong>
                  <small>{lineOf(item)}</small>
                  {updated === null
                    ? null
                    : <time className="partition-row-note" dateTime={item.updatedAt} title={item.updatedAt}>{`更新于 ${updated}`}</time>}
                </div>
                {openable
                  ? <button type="button" className="text-button" aria-label={`打开事项 ${item.title}`} onClick={() => onOpenMatter(item.matterRef as string)}>打开事项</button>
                  : <button type="button" className="text-button" aria-label={`前往${target}页`} onClick={() => navigate(target)}>{`前往${target}页`}</button>}
              </li>
            })}
          </ul>}
  </section>
}
