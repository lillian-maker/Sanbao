import { useState, type ReactNode } from 'react'
import type { DesktopMatterList, DesktopMatterListItem } from './client.js'
import type { Page } from './desktop-home-content.js'
import { Icon } from './icons.js'

/** 收件 / 进行中 / 成果 三页的单一实现家（ADR-0438 D1）。
 *
 *  三页是同一个 `matterList` 投影的三个分区视图，不是三套数据通道：`main/matter-list.ts` 的
 *  `partitionOf()` 已把每个事项判成 `action`（待我处理）、`in-progress`（进行中）、
 *  `acceptance`（待验收）。三页只做筛选与呈现，计数直接取自同一 `counts`，因此侧栏角标、
 *  页面标题、工作区页分区数不会出现第二个来源（总账 P-07）。
 *
 *  Unavailable-first（US-096）：读不到名册时显示具名原因码，不显示空列表——「读取失败」与
 *  「确实没有事项」必须能分开，否则用户会把故障读成业务结论。 */

type Partition = 'action' | 'in-progress' | 'acceptance'

const PARTITION_COPY: Record<Partition, { readonly badge: string, readonly empty: string }> = {
  action: { badge: '待我处理', empty: '当前没有等你处理的事项。' },
  'in-progress': { badge: '进行中', empty: '当前没有进行中的事项。' },
  acceptance: { badge: '待验收', empty: '当前没有待验收的事项。' },
}

// Frame 47-49: the badges carry the shared semantic status colours, so the three partitions and the
// three trigger kinds read at a glance instead of as identical grey chips.
const PARTITION_TONE: Record<Partition, string> = {
  action: 'settings-models-status-warn',
  'in-progress': 'settings-models-status-ok',
  acceptance: '',
}

const TRIGGER_LABEL: Record<string, string> = {
  'attempt-unknown': '尝试结果未知',
  'attempt-failed': '尝试失败',
  'pending-inputs': '待继续输入',
}

const TRIGGER_TONE: Record<string, string> = {
  'attempt-unknown': 'settings-models-status-warn',
  'attempt-failed': 'settings-models-status-bad',
  'pending-inputs': 'settings-models-status-warn',
}

// Frame 47-49: 收件 narrows the action partition. `@ 与指派` has no projection field yet, so its
// selection stays an honest unread state instead of rendering a fabricated empty list.
type InboxFilter = '全部' | '需要我决定' | '@ 与指派'
const INBOX_FILTERS: readonly InboxFilter[] = ['全部', '需要我决定', '@ 与指派']

const VIEWS = ['列表', '看板'] as const
type PartitionView = (typeof VIEWS)[number]

export type MatterPartitionPageProps = {
  readonly page: Partition
  readonly title: string
  readonly note: string
  readonly list: DesktopMatterList | undefined
  readonly navigate: (page: Page) => void
  readonly onOpenMatter?: (matterRef: string) => void
}

/** 相对时间只在能解析 `updatedAt` 时给出；解析失败就不显示，不再编一个「刚刚」。 */
function formatUpdatedAt(value: string): string | null {
  const at = new Date(value)
  if (Number.isNaN(at.getTime())) return null
  const elapsed = Date.now() - at.getTime()
  if (elapsed < 60_000) return '刚刚更新'
  const minutes = Math.floor(elapsed / 60_000)
  if (minutes < 60) return `${String(minutes)} 分钟前更新`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${String(hours)} 小时前更新`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${String(days)} 天前更新`
  return `${String(at.getFullYear())}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')} 更新`
}

function Row({ item, onOpen }: { readonly item: DesktopMatterListItem, readonly onOpen?: () => void }): ReactNode {
  const openable = onOpen !== undefined && item.matterRef !== null && item.lifecycle === 'active'
  const updated = formatUpdatedAt(item.updatedAt)
  const meta = [
    updated,
    item.acceptanceCandidateCount > 0 ? `候选成果 ${String(item.acceptanceCandidateCount)} 项` : null,
  ].filter(part => part !== null).join(' · ')
  const body = <>
    <strong>{item.title}</strong>
    <span className="matter-partition-links">
      <span className={`control-item-badge ${PARTITION_TONE[item.partition]}`}>{PARTITION_COPY[item.partition].badge}</span>
      {item.lifecycle === 'archived' ? <span className="control-item-badge">已归档</span> : null}
      {item.triggers.map(trigger => <span key={`${trigger.kind}:${trigger.ref}`} className={`control-item-badge ${TRIGGER_TONE[trigger.kind] ?? ''}`}>
        {trigger.count === null
          ? TRIGGER_LABEL[trigger.kind] ?? trigger.kind
          : `${TRIGGER_LABEL[trigger.kind] ?? trigger.kind}×${String(trigger.count)}`}
      </span>)}
    </span>
    {meta === null ? null : <small>{meta}</small>}
  </>
  return <li className="matter-row partition-row" data-matter-partition={item.partition}>
    {openable
      // 全行可点：内容本身是按钮，键盘焦点落在同一处；不可进入的行保持纯文本。
      ? <button type="button" className="partition-row-main" style={{ flex: 1, textAlign: 'start', padding: 0 }}
        aria-label={`打开事项 ${item.title}`} onClick={onOpen}>{body}</button>
      : <div className="partition-row-main">{body}</div>}
    {openable
      ? null
      : <small className="partition-row-note">{item.matterRef === null ? '事项尚未建立' : '当前不可进入'}</small>}
  </li>
}

export function MatterPartitionPage({ page, title, note, list, navigate, onOpenMatter }: MatterPartitionPageProps): ReactNode {
  const copy = PARTITION_COPY[page]
  const [view, setView] = useState<PartitionView>('列表')
  const [filter, setFilter] = useState<InboxFilter>('全部')
  const partitionItems = list?.state === 'read' ? list.items.filter(item => item.partition === page) : []
  const items = page === 'action'
    ? partitionItems.filter(item => filter === '全部'
      || (filter === '需要我决定' && item.triggers.some(trigger => trigger.kind === 'pending-inputs')))
    : partitionItems
  const count = list?.state === 'read'
    ? page === 'action' ? list.counts.action : page === 'in-progress' ? list.counts.inProgress : list.counts.acceptance
    : null
  const filtered = page === 'action' && filter !== '全部'
  return <section className="welcome-content partition-page" aria-label={title} data-partition={page}>
    <header className="partition-header">
      <div>
        <h1>{title}{count === null ? null : <span className="partition-count">{String(count)}</span>}</h1>
        <p className="page-note">{note}</p>
      </div>
      <div className="partition-actions">
        {page === 'action'
          ? <div className="page-tabs partition-filters" role="tablist" aria-label="收件筛选">
            {INBOX_FILTERS.map(option => <button key={option} type="button" role="tab" aria-selected={filter === option}
              className={filter === option ? 'active' : ''} onClick={() => setFilter(option)}>{option}</button>)}
          </div>
          : null}
        <div className="page-tabs partition-views" role="tablist" aria-label="视图">
          {VIEWS.map(option => <button key={option} type="button" role="tab" aria-selected={view === option}
            className={view === option ? 'active' : ''} onClick={() => setView(option)}>{option}</button>)}
        </div>
        <button type="button" className="text-button" aria-label="返回任务输入" onClick={() => navigate('新任务')}>返回任务输入</button>
      </div>
    </header>
    {list === undefined || list.state === 'unavailable'
      ? <p className="workspace-note" role="status">{`事项名册读取不可用（原因码 ${list?.code ?? 'matter-list-unavailable'}）；不据此断言无事项。`}</p>
      : page === 'action' && filter === '@ 与指派'
        ? <p className="workspace-note" role="status">指派与提及读数未接通；不据此断言没有此类事项。</p>
        : items.length === 0
          ? <div className="sg-empty" role="status">
            <Icon name="grid" size={32} />
            <h3>{filtered ? '当前筛选下没有事项。' : copy.empty}</h3>
            <p>{filtered ? '清除筛选可以回到全部待办。' : '新的待办会出现在这里；也可以先把目标写成一条新任务。'}</p>
            {filtered
              ? <button type="button" className="sg-button sg-button-secondary" aria-label="清空收件筛选"
                onClick={() => setFilter('全部')}>清空筛选</button>
              : <button type="button" className="sg-button sg-button-secondary" aria-label="开始新任务"
                onClick={() => navigate('新任务')}>开始新任务</button>}
          </div>
          : <ul className={`workspace-list partition-list${view === '看板' ? ' partition-board' : ''}`}
            aria-label={`${title}事项列表`} data-view={view}>
            {items.map(item => <Row key={item.itemId} item={item}
              {...(onOpenMatter === undefined || item.matterRef === null ? {} : { onOpen: () => onOpenMatter(item.matterRef as string) })} />)}
          </ul>}
  </section>
}
