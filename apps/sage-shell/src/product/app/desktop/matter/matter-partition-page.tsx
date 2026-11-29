import { useState, type ReactNode } from 'react'
import type { DesktopArtifacts, DesktopMatterList, DesktopMatterListItem } from '../client/client.js'
import { DeliverablesAssetLibrarySection } from '../session/deliverables-asset-library.js'
import type { Page } from '../desktop-home-content.js'
import { InboxChannelsSection } from '../inbox/inbox-channels-section.js'
import { InboxMessagesSection, type InboxMatterOption } from '../inbox/inbox-messages-section.js'
import { describeRosterUnavailable } from '../ui/reason-copy.js'
import { MATTER_TRIGGER_LABEL } from './matter-trigger-copy.js'
import { formatRelativeTime } from '../ui/relative-time.js'
import { StatePanel } from '../ui/state-panel.js'

/** 收件 / 进行中 / 成果 三页的单一实现家（ADR-0438 D1）。
 *
 *  三页是同一个 `matterList` 投影的三个分区视图，不是三套数据通道：`main/matter/matter-list.ts` 的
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

const TRIGGER_TONE: Record<string, string> = {
  'attempt-unknown': 'settings-models-status-warn',
  'attempt-failed': 'settings-models-status-bad',
  'pending-inputs': 'settings-models-status-warn',
}

// Frame 48/49: four real selections — 全部 / 需要我决定 / @ 与指派 / 外部消息. The last two
// filter on the DB-7 inbox projection: `@ 与指派` needs a real assignee or handover source,
// `外部消息` needs a channel origin. Items without an inbox link honestly match neither.
type InboxFilter = '全部' | '需要我决定' | '@ 与指派' | '外部消息'
const INBOX_FILTERS: readonly InboxFilter[] = ['全部', '需要我决定', '@ 与指派', '外部消息']

const CHANNEL_LABEL: Record<string, string> = { feishu: '飞书', wecom: '企业微信' }

function inboxFilterMatch(item: DesktopMatterListItem, filter: InboxFilter): boolean {
  if (filter === '全部') return true
  if (filter === '需要我决定') return item.triggers.some(trigger => trigger.kind === 'pending-inputs')
  const inbox = item.inbox
  if (inbox === undefined) return false
  if (filter === '@ 与指派') return inbox.assignee !== null || inbox.delegate !== null
  return true // 外部消息: any channel-origin item
}

const VIEWS = ['列表', '看板'] as const
type PartitionView = (typeof VIEWS)[number]

export type MatterPartitionPageProps = {
  readonly page: Partition
  readonly title: string
  readonly note: string
  readonly list: DesktopMatterList | undefined
  readonly navigate: (page: Page) => void
  readonly onOpenMatter?: (matterRef: string) => void
  /** Re-reads the roster; the unavailable panel offers it as the one recovery action. */
  readonly onRetry?: () => void
  /** F07 (Figma 帧 54–56): 5-category asset library slot shown on the `成果` page. */
  readonly artifacts?: DesktopArtifacts | undefined
  readonly activeMatterTitle?: string | null | undefined
  readonly onOpenArtifact?: ((artifactId: string) => void) | undefined
  readonly onArtifactRestored?: (() => void) | undefined
}

function Row({ item, onOpen }: { readonly item: DesktopMatterListItem, readonly onOpen?: () => void }): ReactNode {
  const openable = onOpen !== undefined && item.matterRef !== null && item.lifecycle === 'active'
  const updated = formatRelativeTime(item.updatedAt)
  const body = <>
    <strong>{item.title}</strong>
    {item.workspaceTitle === null || item.workspaceTitle === '' ? null
      : <span className="page-note">{item.workspaceTitle}</span>}
    <span className="matter-partition-links">
      <span className={`control-item-badge ${PARTITION_TONE[item.partition]}`}>{PARTITION_COPY[item.partition].badge}</span>
      {item.inbox === undefined ? null : <span className="control-item-badge" title={`来自 ${CHANNEL_LABEL[item.inbox.source.channelType] ?? item.inbox.source.channelType} · ${item.inbox.source.senderName}`}>
        {`${CHANNEL_LABEL[item.inbox.source.channelType] ?? item.inbox.source.channelType} · ${item.inbox.source.senderName}`}
      </span>}
      {item.inbox?.assignee == null ? null : <span className="control-item-badge">指派给 {item.inbox.assignee}</span>}
      {item.inbox?.delegate == null ? null : <span className="control-item-badge">交接自 {item.inbox.delegate}</span>}
      {item.lifecycle === 'archived' ? <span className="control-item-badge">已归档</span> : null}
      {item.triggers.map(trigger => <span key={`${trigger.kind}:${trigger.ref}`} className={`control-item-badge ${TRIGGER_TONE[trigger.kind] ?? ''}`}>
        {trigger.count === null
          ? MATTER_TRIGGER_LABEL[trigger.kind] ?? trigger.kind
          : `${MATTER_TRIGGER_LABEL[trigger.kind] ?? trigger.kind}×${String(trigger.count)}`}
      </span>)}
    </span>
    {updated === null && item.acceptanceCandidateCount === 0
      ? null
      : <small>
        {updated === null ? null : <time dateTime={item.updatedAt} title={item.updatedAt}>{`更新于 ${updated}`}</time>}
        {updated !== null && item.acceptanceCandidateCount > 0 ? ' · ' : null}
        {item.acceptanceCandidateCount > 0 ? `候选成果 ${String(item.acceptanceCandidateCount)} 项` : null}
      </small>}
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

export function MatterPartitionPage({ page, title, note, list, navigate, onOpenMatter, onRetry, artifacts, activeMatterTitle, onOpenArtifact, onArtifactRestored }: MatterPartitionPageProps): ReactNode {
  const copy = PARTITION_COPY[page]
  const [view, setView] = useState<PartitionView>('列表')
  const [filter, setFilter] = useState<InboxFilter>('全部')
  const partitionItems = list?.state === 'read' ? list.items.filter(item => item.partition === page) : []
  const items = page === 'action'
    ? partitionItems.filter(item => inboxFilterMatch(item, filter))
    : partitionItems
  const filterCounts = page === 'action' && list?.state === 'read'
    ? new Map<InboxFilter, number>(INBOX_FILTERS.map(option => [option, partitionItems.filter(item => inboxFilterMatch(item, option)).length]))
    : null
  const count = list?.state === 'read'
    ? page === 'action' ? list.counts.action : page === 'in-progress' ? list.counts.inProgress : list.counts.acceptance
    : null
  const filtered = page === 'action' && filter !== '全部'
  // 帧 15：进行中页按工作区分组；组名取自 matterList 的 workspaceTitle 投影，
  // 未关联工作区单独成组（与侧栏「未关联工作区」同名）。看板视图保持扁平。
  // DB-7: the message ledger's 关联事项 picker offers the same roster the rows
  // project — active matters only, title from the one matterList fact source.
  const inboxMatters: readonly InboxMatterOption[] = list?.state === 'read'
    ? list.items.flatMap((item) =>
        item.matterRef !== null && item.lifecycle === 'active' ? [{ matterRef: item.matterRef, title: item.title }] : [])
    : []
  const groups = page === 'in-progress' && view === '列表' && list?.state === 'read'
    ? (() => {
        const map = new Map<string, DesktopMatterListItem[]>()
        for (const item of items) {
          const key = item.workspaceTitle === null || item.workspaceTitle === '' ? '未关联工作区' : item.workspaceTitle
          const bucket = map.get(key)
          if (bucket === undefined) map.set(key, [item])
          else bucket.push(item)
        }
        return [...map.entries()]
      })()
    : null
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
              className={filter === option ? 'active' : ''} onClick={() => setFilter(option)}>
              {option}{filterCounts === null ? null : <span className="partition-filter-count">{String(filterCounts.get(option) ?? 0)}</span>}
            </button>)}
          </div>
          : null}
        <div className="page-tabs partition-views" role="tablist" aria-label="视图">
          {VIEWS.map(option => <button key={option} type="button" role="tab" aria-selected={view === option}
            className={view === option ? 'active' : ''} onClick={() => setView(option)}>{option}</button>)}
        </div>
        <button type="button" className="text-button" aria-label="返回任务输入" onClick={() => navigate('新任务')}>返回任务输入</button>
      </div>
    </header>
    {page === 'action' ? <InboxMessagesSection matters={inboxMatters} /> : null}
    {page === 'action' ? <InboxChannelsSection /> : null}
    {page === 'acceptance' ? <DeliverablesAssetLibrarySection artifacts={artifacts} matterTitle={activeMatterTitle} onOpenArtifact={onOpenArtifact} onRestored={onArtifactRestored} /> : null}
    {list === undefined || list.state === 'unavailable'
      // A failed read is its own state, never an empty list: the sentence says so in the user's
      // words and the reason code rides data-reason.
      ? <StatePanel tone="unavailable" icon="refresh" reason={list?.code ?? 'matter-list-unavailable'}
        {...describeRosterUnavailable(list?.code)}
        {...(onRetry === undefined ? {} : { primary: { label: '重试', ariaLabel: '重新读取任务列表', onClick: onRetry } })} />
      : items.length === 0
          ? filtered
            ? <StatePanel tone="empty" icon="grid" title="当前筛选下没有事项。" detail="清除筛选可以回到全部待办。"
              secondary={{ label: '清空筛选', ariaLabel: '清空收件筛选', onClick: () => setFilter('全部') }} />
            : <StatePanel tone="empty" icon="grid" title={copy.empty} detail="新的待办会出现在这里；也可以先把目标写成一条新任务。"
              secondary={{ label: '开始新任务', ariaLabel: '开始新任务', onClick: () => navigate('新任务') }} />
          : groups === null
            ? <ul className={`workspace-list partition-list${view === '看板' ? ' partition-board' : ''}`}
              aria-label={`${title}事项列表`} data-view={view}>
              {items.map(item => <Row key={item.itemId} item={item}
                {...(onOpenMatter === undefined || item.matterRef === null ? {} : { onOpen: () => onOpenMatter(item.matterRef as string) })} />)}
            </ul>
            : <div className="partition-groups" data-view={view}>
              {groups.map(([workspace, groupItems]) => <section key={workspace} className="partition-group" aria-label={workspace}>
                <h2 className="partition-group-title">{workspace}<span className="partition-group-count">{String(groupItems.length)}</span></h2>
                <ul className="workspace-list partition-list">
                  {groupItems.map(item => <Row key={item.itemId} item={item}
                    {...(onOpenMatter === undefined || item.matterRef === null ? {} : { onOpen: () => onOpenMatter(item.matterRef as string) })} />)}
                </ul>
              </section>)}
            </div>}
  </section>
}
