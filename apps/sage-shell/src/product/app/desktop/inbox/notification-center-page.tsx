import { useEffect, useState, type ReactNode } from 'react'
import { readDesktopState, type DesktopMatterList } from '../client/client.js'
import type { Page } from '../desktop-home-content.js'
import { Icon, type DesktopIconName } from '../ui/icons.js'
import { writeDesktopDomainTicket, writeDesktopNotification, type DesktopNotification } from '../lifecycle-actions.js'
import { explainRefusal } from '../ui/reason-copy.js'
import { formatRelativeTime } from '../ui/relative-time.js'

/** 通知中心（帧 61） / R10.
 *
 *  这一页只读设备通知台账（`/.sage/state` 的 `notifications` 槽），不再把事项名册伪装成提醒。
 *  未读数由台账 `readAt` 现算——解析器与 main 一样从同一条列表重算，所以列表和计数不可能漂移。
 *  `system` 类不属于「任务进展」也不属于「服务」，只在「全部 / 未读」出现；新增分类前不猜它的归属。
 *
 *  读是自己发起的：page.tsx 的轮询没有把这个槽传给本页，而本页只在用户打开时读一次。
 *  shortcut: 每次进入通知中心读一次 `/.sage/state`, 等 page.tsx 把 notifications 传下来就可以删掉这次读。 */

type FilterId = 'all' | 'unread' | 'task' | 'service'

const FILTERS: readonly { readonly id: FilterId, readonly label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'unread', label: '未读' },
  { id: 'task', label: '任务进展' },
  { id: 'service', label: '服务' },
]

const KIND_COPY: Record<DesktopNotification['kind'], string> = {
  task: '任务进展',
  service: '服务',
  system: '系统',
}

const KIND_ICON: Record<DesktopNotification['kind'], DesktopIconName> = {
  task: 'bolt',
  service: 'activity',
  system: 'info',
}

type Ledger =
  | { readonly state: 'loading' }
  | { readonly state: 'read'; readonly items: readonly DesktopNotification[] }
  | { readonly state: 'unavailable'; readonly reason: string }

export type NotificationCenterPageProps = {
  /** 事项名册只用于「另有待处理事项」这一条真实计数；通知条目一律来自通知台账。
   *  `onOpenMatter` 由 page.tsx 继续传入，本页不再从名册行发起打开动作。 */
  readonly list?: DesktopMatterList | undefined
  readonly navigate: (page: Page, pane?: 'appearance' | 'models' | 'notifications') => void
  readonly onOpenMatter?: (matterRef: string) => void
  readonly onRefresh?: () => void
}

function matchesFilter(item: DesktopNotification, filter: FilterId): boolean {
  if (filter === 'all') return true
  if (filter === 'unread') return item.readAt === null
  return item.kind === filter
}

function emptyCopy(filter: FilterId): string {
  if (filter === 'unread') return '没有未读通知。'
  if (filter === 'task') return '还没有任务进展通知。任务开始、完成或失败时会产生这里的通知。'
  if (filter === 'service') return '还没有服务通知。服务状态变化时会产生这里的通知。'
  return '还没有通知。任务进展、服务状态变化和系统消息会产生通知，出现在这里。'
}

export function NotificationCenterPage({ list, navigate, onOpenMatter, onRefresh }: NotificationCenterPageProps): ReactNode {
  const [filter, setFilter] = useState<FilterId>('all')
  const [ledger, setLedger] = useState<Ledger>({ state: 'loading' })
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const load = async (): Promise<void> => {
    const read = await readDesktopState()
    if (read.kind !== 'read') {
      setLedger({ state: 'unavailable', reason: read.kind === 'blocked' ? read.code : 'state-read-unavailable' })
      return
    }
    if (read.notifications === undefined) {
      setLedger({ state: 'unavailable', reason: 'notification-slot-absent' })
      return
    }
    setLedger(read.notifications.state === 'read'
      ? { state: 'read', items: read.notifications.items }
      : { state: 'unavailable', reason: read.notifications.reason })
  }

  useEffect(() => { void load() }, [])

  const items = ledger.state === 'read' ? [...ledger.items].sort((left, right) => left.createdAt < right.createdAt ? 1 : left.createdAt > right.createdAt ? -1 : 0) : []
  const unread = items.reduce((count, item) => count + (item.readAt === null ? 1 : 0), 0)
  const filtered = items.filter(item => matchesFilter(item, filter))
  // 计数只在台账真读到时出现；未读时没有数字可写，就一个数字都不写。
  const countOf = (id: FilterId): number | null => {
    if (ledger.state !== 'read') return null
    if (id === 'all') return items.length
    if (id === 'unread') return unread
    return items.filter(item => item.kind === id).length
  }

  const markRead = async (notificationId: string): Promise<void> => {
    if (busy) return
    setBusy(true)
    setNote('')
    try {
      const outcome = await writeDesktopNotification({ operation: 'mark-read', notificationId })
      if (outcome.kind === 'saved') {
        await load()
        onRefresh?.()
        setNote('已标记为已读。')
      } else if (outcome.kind === 'refused') {
        setNote(explainRefusal('标记已读被拒绝', outcome.code))
      } else {
        setNote('标记已读未完成：通知写入不可用。')
      }
    } finally {
      setBusy(false)
    }
  }

  const markAllRead = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setNote('')
    try {
      const outcome = await writeDesktopNotification({ operation: 'mark-all-read' })
      if (outcome.kind === 'saved') {
        await load()
        onRefresh?.()
        setNote(outcome.changed === 0 ? '没有可标记的通知。' : `已标记 ${String(outcome.changed)} 条为已读。`)
      } else if (outcome.kind === 'refused') {
        setNote(explainRefusal('全部已读被拒绝', outcome.code))
      } else {
        setNote('全部已读未完成：通知写入不可用。')
      }
    } finally {
      setBusy(false)
    }
  }

  /** T9: the 待办工单 card decides the Ticket in place — confirm runs the
   *  Assignment (its own await), reject ends it by name. The receipt re-reads
   *  state so the card, the ledger and `/.sage/state`'s domain slot agree. */
  const decideTicket = async (item: DesktopNotification, action: 'confirm' | 'reject'): Promise<void> => {
    if (busy || item.action === undefined) return
    setBusy(true)
    setNote('')
    try {
      const outcome = await writeDesktopDomainTicket(item.action.ticketId, action)
      if (outcome.kind === 'saved') {
        await load()
        onRefresh?.()
        setNote(action === 'confirm'
          ? (outcome.ticket.endReason === 'succeeded' ? '工单已确认并派发。' : `工单已确认，执行结果：${outcome.ticket.endReason ?? outcome.ticket.state}。`)
          : '工单已驳回。')
      } else if (outcome.kind === 'refused') {
        setNote(explainRefusal('工单操作被拒绝', outcome.code))
      } else {
        setNote('工单操作未完成：域台账不可用。')
      }
    } finally {
      setBusy(false)
    }
  }

  const pendingActions = list?.state === 'read' ? list.counts.action : 0

  return <section className="welcome-content partition-page" aria-label="通知中心">
    <header className="partition-header">
      <div>
        <h1>通知中心</h1>
        <p className="page-note">任务进展、服务状态和系统消息出现在这里；已读状态保存在本设备。</p>
      </div>
      <div className="page-tabs">
        <button type="button" className="text-button" aria-label="全部已读" disabled={busy || ledger.state !== 'read' || unread === 0}
          onClick={() => { void markAllRead() }}>全部已读</button>
        <button type="button" className="text-button" aria-label="通知设置" onClick={() => navigate('账号与设置', 'notifications')}>通知设置</button>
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
    {note === '' ? null : <p className="workspace-note" role="status">{note}</p>}
    {ledger.state === 'loading'
      ? <p className="workspace-note" role="status">正在读取通知。</p>
      : ledger.state === 'unavailable'
        ? <p className="workspace-note" role="status" data-reason={ledger.reason}>{'通知读取不可用；不据此断言没有通知。'}</p>
        : filtered.length === 0
          ? <p className="workspace-note" role="status">{emptyCopy(filter)}</p>
          : <ul className="workspace-list partition-list" aria-label="通知条目">
            {filtered.map(item => {
              const created = formatRelativeTime(item.createdAt)
              return <li key={item.notificationId} className="matter-row partition-row" data-notification-kind={item.kind}
                data-notification-read={item.readAt === null ? 'false' : 'true'}>
                <span className="partition-row-icon" aria-hidden="true"><Icon name={KIND_ICON[item.kind]} size={16} /></span>
                <div className="partition-row-main">
                  <strong>{item.title}</strong>
                  <small>{KIND_COPY[item.kind]}{item.body === '' ? '' : ` · ${item.body}`}</small>
                  {created === null
                    ? null
                    : <time className="partition-row-note" dateTime={item.createdAt} title={item.createdAt}>{`创建于 ${created}`}</time>}
                </div>
                {item.action?.kind === 'domain-ticket'
                  ? <span className="partition-row-actions" data-ticket-action={item.action.ticketId}>
                    <button type="button" className="primary-button" aria-label={`确认工单 ${item.title}`} disabled={busy}
                      onClick={() => { void decideTicket(item, 'confirm') }}>确认执行</button>
                    <button type="button" className="text-button" aria-label={`驳回工单 ${item.title}`} disabled={busy}
                      onClick={() => { void decideTicket(item, 'reject') }}>驳回</button>
                  </span>
                  : item.readAt === null
                    ? <button type="button" className="text-button" aria-label={`标记已读 ${item.title}`} disabled={busy}
                      onClick={() => { void markRead(item.notificationId) }}>标记已读</button>
                    : <span className="partition-row-note">已读</span>}
              </li>
            })}
          </ul>}
    {pendingActions === 0 ? null
      : <p className="workspace-note" role="status">
        {`另有 ${String(pendingActions)} 项待处理事项。`}
        <button type="button" className="text-button" aria-label="前往收件页" onClick={() => navigate('收件')}>前往收件页</button>
      </p>}
  </section>
}
