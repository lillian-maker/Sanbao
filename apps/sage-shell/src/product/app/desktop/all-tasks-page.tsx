import { useState, type KeyboardEvent, type ReactNode } from 'react'
import type { DesktopMatterList, DesktopMatterListItem } from './client.js'
import type { Page } from './desktop-home-content.js'
import { describeRosterUnavailable } from './reason-copy.js'
import { formatRelativeTime } from './relative-time.js'
import { StatePanel } from './state-panel.js'

/** R4: 全部任务 is a flat table over the same `matterList` projection the three partition pages
 *  read. It opens no second data channel: rows, statuses and chip counts all come from
 *  `matterList.items` / `matterList.counts`, so the table, the sidebar badge and the partition
 *  pages can never disagree (总账 P-07).
 *
 *  Unreadable roster first (US-096): a failed read shows its reason code instead of an empty
 *  table, because 「读取失败」and 「确实没有任务」must stay distinguishable. */

type TaskFilter = 'all' | 'action' | 'in-progress' | 'acceptance'

const FILTERS: readonly { readonly key: TaskFilter, readonly label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'action', label: '待我处理' },
  { key: 'in-progress', label: '进行中' },
  { key: 'acceptance', label: '待验收' },
]

const PARTITION_LABEL: Record<DesktopMatterListItem['partition'], string> = {
  action: '待我处理',
  'in-progress': '进行中',
  acceptance: '待验收',
}

const PARTITION_TONE: Record<DesktopMatterListItem['partition'], string> = {
  action: 'settings-models-status-warn',
  'in-progress': 'settings-models-status-ok',
  acceptance: '',
}

export type AllTasksPageProps = {
  readonly list: DesktopMatterList | undefined
  readonly navigate: (page: Page) => void
  readonly onOpenMatter?: (matterRef: string) => void
  readonly onRestoreMatter?: (matterRef: string) => void
  /** Re-reads the roster; the unavailable panel offers it as the one recovery action. */
  readonly onRetry?: () => void
}

function countOf(counts: DesktopMatterList['counts'], filter: TaskFilter): number {
  if (filter === 'action') return counts.action
  if (filter === 'in-progress') return counts.inProgress
  if (filter === 'acceptance') return counts.acceptance
  return counts.action + counts.inProgress + counts.acceptance
}

function Row({ item, onOpen, onRestore }: { readonly item: DesktopMatterListItem, readonly onOpen?: () => void, readonly onRestore?: () => void }): ReactNode {
  const openable = onOpen !== undefined && item.matterRef !== null && item.lifecycle === 'active'
  const updated = formatRelativeTime(item.updatedAt)
  const workspace = item.workspaceTitle === null || item.workspaceTitle.trim() === '' ? null : item.workspaceTitle
  // 不可点时说明是哪一条前提缺失，而不是让整行静默失效。
  const blocked = openable
    ? null
    : item.matterRef === null
      ? '事项尚未建立'
      : item.lifecycle === 'archived'
        ? '已归档，不可进入'
        : '事项上下文尚未就绪'
  return <tr data-openable={openable ? 'true' : 'false'}
    {...(openable ? {
      tabIndex: 0,
      'aria-label': `打开任务 ${item.title}`,
      onClick: onOpen,
      onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        onOpen()
      },
    } : {})}>
    <td>
      <span className="all-tasks-cell-task">
        <strong>{item.title}</strong>
        {item.lifecycle === 'archived' ? <span className="control-item-badge">已归档</span> : null}
        {blocked === null ? null : <small className="all-tasks-cell-note">{blocked}</small>}
        {item.lifecycle === 'archived' && onRestore !== undefined
          ? <button type="button" className="text-button" aria-label={`恢复已归档任务 ${item.title}`}
            onClick={(event) => { event.stopPropagation(); onRestore() }}>恢复</button>
          : null}
      </span>
    </td>
    <td className={workspace === null ? 'all-tasks-workspace-unlinked' : undefined}>{workspace ?? '未关联'}</td>
    <td><span className={`control-item-badge ${PARTITION_TONE[item.partition]}`}>{PARTITION_LABEL[item.partition]}</span></td>
    <td>{updated === null ? null : <time dateTime={item.updatedAt} title={item.updatedAt}>{updated}</time>}</td>
  </tr>
}

export function AllTasksPage({ list, navigate, onOpenMatter, onRestoreMatter, onRetry }: AllTasksPageProps): ReactNode {
  const [filter, setFilter] = useState<TaskFilter>('all')
  const counts = list?.state === 'read' ? list.counts : null
  const items = list?.state === 'read'
    ? (filter === 'all' ? list.items : list.items.filter(item => item.partition === filter))
    : []
  return <section className="welcome-content partition-page all-tasks-page" aria-label="全部任务">
    <header className="partition-header">
      <div>
        <h1>全部任务{counts === null ? null : <span className="partition-count">{String(countOf(counts, 'all'))}</span>}</h1>
        <p className="page-note">事项名册的全部入口：所属工作区、当前状态与最近更新时间。</p>
      </div>
      {counts === null
        ? null
        : <div className="page-tabs all-tasks-filters" role="tablist" aria-label="任务筛选">
          {FILTERS.map(option => <button key={option.key} type="button" role="tab" aria-selected={filter === option.key}
            className={filter === option.key ? 'active' : ''} onClick={() => setFilter(option.key)}>
            {option.label}<span className="all-tasks-filter-count">{String(countOf(counts, option.key))}</span>
          </button>)}
        </div>}
    </header>
    {list === undefined || list.state === 'unavailable'
      ? <StatePanel tone="unavailable" icon="refresh" reason={list?.code ?? 'matter-list-unavailable'}
        {...describeRosterUnavailable(list?.code)}
        {...(onRetry === undefined ? {} : { primary: { label: '重试', ariaLabel: '重新读取任务列表', onClick: onRetry } })} />
      : list.items.length === 0
        ? <StatePanel tone="empty" icon="grid" title="还没有任务。" detail="新的任务会出现在这里；也可以先把目标写成一条新任务。"
          secondary={{ label: '开始新任务', ariaLabel: '开始新任务', onClick: () => navigate('新任务') }} />
        : items.length === 0
          ? <StatePanel tone="empty" icon="grid" title="当前筛选下没有任务。" detail="清除筛选可以回到全部任务。"
            secondary={{ label: '清空筛选', ariaLabel: '清空任务筛选', onClick: () => setFilter('all') }} />
          : <table className="all-tasks-table" aria-label="全部任务表格">
            <thead>
              <tr><th scope="col">任务</th><th scope="col">工作区</th><th scope="col">状态</th><th scope="col">更新时间</th></tr>
            </thead>
            <tbody>
              {items.map(item => <Row key={item.itemId} item={item}
                {...(onOpenMatter === undefined || item.matterRef === null ? {} : { onOpen: () => onOpenMatter(item.matterRef as string) })}
                {...(onRestoreMatter === undefined || item.matterRef === null ? {} : { onRestore: () => onRestoreMatter(item.matterRef as string) })} />)}
            </tbody>
          </table>}
    <footer className="all-tasks-footer">
      <button type="button" className="text-button" aria-label="查看项目与工单"
        onClick={() => navigate('协作')}>查看项目与工单</button>
    </footer>
  </section>
}
