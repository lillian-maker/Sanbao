import { useEffect, useState, type ReactNode } from 'react'

import {
  INBOX_MESSAGE_CHANNEL_LABELS,
  fetchInboxMessages,
  postInboxMessage,
  type InboxMessageEntry,
  type InboxMessagesReadResult,
} from './inbox-messages.js'
import { formatRelativeTime } from '../ui/relative-time.js'
import { explainRefusal } from '../ui/reason-copy.js'
import { InboxMessageTriageBar, InboxWakeFunnelCard } from './inbox-triage-and-funnel.js'

/** S047–S053 (Figma 收件 › 消息列表, DB-7): the inbound-message ledger over
 *  `/.sage/inbox/messages`. Every card is a real store record written by the
 *  channel poller or file drop — the renderer never fabricates inbound items
 *  (`message-record` stays main-side). Triage writes are the route's own acts:
 *  标为已读 (`message-read`), 关联事项/标注 (`message-update`), 移除
 *  (`message-remove`, armed two-step — the ledger record has no undo).
 *  Writes re-read the route afterwards — the receipt is never painted as the list. */

export interface InboxMatterOption {
  readonly matterRef: string
  readonly title: string
}

/** The ledger holds up to 500 records; the section renders the newest slice and
 *  says so — a silent truncation would read as "that's all there is". */
const MAX_DISPLAYED = 50

/** Arrivals are written by the main-side channel poller; nothing pushes them here, so
 *  the section re-reads on a slow cadence while mounted. 15s stays under the fastest
 *  channel interval (30s), so a recorded arrival surfaces within one read of landing. */
const INBOX_MESSAGES_POLL_MS = 15_000

const UNREAD_DOT = '●'

interface AnnotationDraft {
  readonly assignee: string
  readonly delegatedFrom: string
  readonly handoverNote: string
}

function matterTitleOf(message: InboxMessageEntry, matters: readonly InboxMatterOption[]): string | null {
  if (message.matterRef === null) return null
  return matters.find((matter) => matter.matterRef === message.matterRef)?.title ?? message.matterRef
}

function MessageCard({ message, matters, busy, armed, annotating, onRead, onLink, onAnnotate, onAnnotateSave, onRemoveArm, onRemoveConfirm, onRemoveCancel }: {
  readonly message: InboxMessageEntry
  readonly matters: readonly InboxMatterOption[]
  readonly busy: boolean
  readonly armed: boolean
  readonly annotating: boolean
  readonly onRead: () => void
  readonly onLink: (matterRef: string | null) => void
  readonly onAnnotate: () => void
  readonly onAnnotateSave: (patch: { readonly assignee: string | null, readonly delegatedFrom: string | null, readonly handoverNote: string | null }) => void
  readonly onRemoveArm: () => void
  readonly onRemoveConfirm: () => void
  readonly onRemoveCancel: () => void
}): ReactNode {
  const unread = message.readAt === null
  const received = formatRelativeTime(message.receivedAt)
  const linkedTitle = matterTitleOf(message, matters)
  const linkedMissing = message.matterRef !== null && !matters.some((matter) => matter.matterRef === message.matterRef)
  const [annotation, setAnnotation] = useState<AnnotationDraft>({
    assignee: message.assignee ?? '',
    delegatedFrom: message.delegatedFrom ?? '',
    handoverNote: message.handoverNote ?? '',
  })
  // Re-seed the draft when the annotating row changes or the record itself moves.
  useEffect(() => {
    setAnnotation({
      assignee: message.assignee ?? '',
      delegatedFrom: message.delegatedFrom ?? '',
      handoverNote: message.handoverNote ?? '',
    })
  }, [annotating, message.messageId, message.assignee, message.delegatedFrom, message.handoverNote])
  const setField = (field: keyof AnnotationDraft) => (event: { currentTarget: { value: string } }) => {
    const value = event.currentTarget.value
    setAnnotation((draft) => ({ ...draft, [field]: value }))
  }
  return <li className="inbox-message-card" data-message-id={message.messageId} data-unread={unread ? 'true' : 'false'}>
    <div className="inbox-message-main">
      <div className="inbox-message-head">
        {unread ? <span className="inbox-message-unread" aria-label="未读">{UNREAD_DOT}</span> : null}
        <strong>{message.senderName}</strong>
        <span className="control-item-badge">{INBOX_MESSAGE_CHANNEL_LABELS[message.channelType]}</span>
        {received === null ? null : <time dateTime={message.receivedAt} title={message.receivedAt}>{received}</time>}
      </div>
      <p className="inbox-message-text">{message.text}</p>
      <InboxMessageTriageBar message={message} />
      <span className="matter-partition-links">
        {linkedTitle === null
          ? <span className="control-item-badge">未关联事项</span>
          : <span className="control-item-badge" title={linkedMissing ? '关联事项不在当前事项列表' : undefined}>
            {linkedMissing ? `已关联 ${linkedTitle}` : `事项：${linkedTitle}`}
          </span>}
        {message.assignee === null ? null : <span className="control-item-badge">指派给 {message.assignee}</span>}
        {message.delegatedFrom === null ? null : <span className="control-item-badge" title={message.handoverNote ?? undefined}>
          交接自 {message.delegatedFrom}
        </span>}
      </span>
    </div>
    <div className="inbox-message-actions">
      {unread
        ? <button type="button" className="text-button" disabled={busy}
          aria-label={`标为已读 ${message.senderName}`}
          onClick={onRead}>标为已读</button>
        : null}
      <select className="inbox-link-select" value={message.matterRef ?? ''} disabled={busy}
        aria-label={`关联事项 ${message.senderName}`}
        onChange={(event) => { onLink(event.currentTarget.value === '' ? null : event.currentTarget.value) }}>
        <option value="">未关联事项</option>
        {matters.map((matter) => <option key={matter.matterRef} value={matter.matterRef}>{matter.title}</option>)}
        {linkedMissing && message.matterRef !== null
          ? <option value={message.matterRef}>{linkedTitle}</option>
          : null}
      </select>
      <button type="button" className="text-button" disabled={busy}
        aria-label={`标注 ${message.senderName}`}
        aria-expanded={annotating}
        onClick={onAnnotate}>{annotating ? '收起标注' : '标注'}</button>
      {armed
        ? <span className="inbox-message-remove-confirm" role="group" aria-label={`确认移除 ${message.senderName} 的消息`}>
          <span>确定移除这条消息？</span>
          <button type="button" className="text-button danger-button" disabled={busy}
            aria-label={`确认移除 ${message.senderName} 的消息`}
            onClick={onRemoveConfirm}>确认移除</button>
          <button type="button" className="text-button" disabled={busy}
            aria-label={`取消移除 ${message.senderName} 的消息`}
            onClick={onRemoveCancel}>取消</button>
        </span>
        : <button type="button" className="text-button danger-button" disabled={busy}
          aria-label={`移除 ${message.senderName} 的消息`}
          onClick={onRemoveArm}>移除</button>}
    </div>
    {annotating
      ? <div className="inbox-message-annotate" role="form" aria-label={`标注 ${message.senderName} 的消息`}>
        <label className="inbox-field">
          <span>指派给</span>
          <input type="text" value={annotation.assignee} aria-label="指派给" placeholder="例如：王芳"
            onChange={setField('assignee')} />
        </label>
        <label className="inbox-field">
          <span>交接自</span>
          <input type="text" value={annotation.delegatedFrom} aria-label="交接自" placeholder="例如：李雷"
            onChange={setField('delegatedFrom')} />
        </label>
        <label className="inbox-field">
          <span>交接备注</span>
          <input type="text" value={annotation.handoverNote} aria-label="交接备注" placeholder="可选"
            onChange={setField('handoverNote')} />
        </label>
        <div className="inbox-channel-form-actions">
          <button type="button" className="sg-button sg-button-primary" disabled={busy}
            aria-label={`保存标注 ${message.senderName}`}
            onClick={() => onAnnotateSave({
              assignee: annotation.assignee.trim() === '' ? null : annotation.assignee.trim(),
              delegatedFrom: annotation.delegatedFrom.trim() === '' ? null : annotation.delegatedFrom.trim(),
              handoverNote: annotation.handoverNote.trim() === '' ? null : annotation.handoverNote.trim(),
            })}>保存标注</button>
        </div>
      </div>
      : null}
  </li>
}

export function InboxMessagesSection({ matters = [] }: {
  readonly matters?: readonly InboxMatterOption[]
}): ReactNode {
  const [snapshot, setSnapshot] = useState<InboxMessagesReadResult | 'loading'>('loading')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [armedRemove, setArmedRemove] = useState<string | null>(null)
  const [annotating, setAnnotating] = useState<string | null>(null)

  const reload = () => { void fetchInboxMessages().then(setSnapshot) }
  useEffect(() => {
    reload()
    const timer = setInterval(reload, INBOX_MESSAGES_POLL_MS)
    return () => clearInterval(timer)
  }, [])

  const write = async (body: Record<string, unknown>) => {
    setBusy(true)
    setNotice(null)
    try {
      const result = await postInboxMessage(body)
      if (result.state === 'saved') {
        setArmedRemove(null)
        setAnnotating(null)
        reload()
        return true
      }
      setNotice(result.message ?? explainRefusal('写入未保存', result.code ?? result.state))
      return false
    } finally {
      setBusy(false)
    }
  }

  const messages = snapshot !== 'loading' && snapshot.state === 'read'
    ? [...snapshot.messages].sort((left, right) => (left.receivedAt < right.receivedAt ? 1 : left.receivedAt > right.receivedAt ? -1 : 0))
    : []
  const unreadCount = messages.filter((message) => message.readAt === null).length
  const displayed = messages.slice(0, MAX_DISPLAYED)

  return <section className="inbox-channels inbox-messages" aria-label="收件消息">
    <header className="inbox-channels-header">
      <div>
        <h2>收件消息{unreadCount === 0 ? null : <span className="partition-count">{String(unreadCount)}</span>}</h2>
        <p className="page-note">渠道轮询或文件投放产生的入站消息在这里分诊：标为已读、关联到事项、标注指派，或移除。关联到事项后，该事项会出现在「待我处理」的对应筛选里。</p>
      </div>
    </header>

    {snapshot === 'loading'
      ? <p className="workspace-note" role="status">正在读取收件消息…</p>
      : snapshot.state !== 'read'
        ? <p className="workspace-note" role="status" data-reason={snapshot.code ?? 'inbox-messages-unavailable'}>收件消息暂时读不出来，这不代表没有消息。</p>
        : messages.length === 0
          ? <div className="sg-empty" role="status">
            <h3>还没有收件消息。</h3>
            <p>消息渠道轮询或文件投放目录产生入站消息后会出现在这里；先在下方「消息渠道」里配置来源。</p>
          </div>
          : <>
            <InboxWakeFunnelCard channels={[]} messages={messages} />
            <ul className="inbox-message-list" aria-label="收件消息列表">
              {displayed.map((message) => <MessageCard key={message.messageId} message={message}
                matters={matters} busy={busy}
                armed={armedRemove === message.messageId}
                annotating={annotating === message.messageId}
                onRead={() => { void write({ action: 'message-read', messageId: message.messageId }) }}
                onLink={(matterRef) => { void write({ action: 'message-update', messageId: message.messageId, matterRef }) }}
                onAnnotate={() => { setAnnotating((open) => open === message.messageId ? null : message.messageId); setArmedRemove(null) }}
                onAnnotateSave={(patch) => { void write({ action: 'message-update', messageId: message.messageId, ...patch }) }}
                onRemoveArm={() => { setArmedRemove(message.messageId); setAnnotating(null) }}
                onRemoveConfirm={() => { void write({ action: 'message-remove', messageId: message.messageId }) }}
                onRemoveCancel={() => setArmedRemove(null)} />)}
            </ul>
            {messages.length > MAX_DISPLAYED
              ? <p className="page-note">共 {String(messages.length)} 条，显示最近 {String(MAX_DISPLAYED)} 条。</p>
              : null}
          </>}

    {notice !== null ? <p className="workspace-note" role="alert">{notice}</p> : null}
  </section>
}
