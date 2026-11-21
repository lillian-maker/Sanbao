import { useEffect, useState, type ReactNode } from 'react'

import {
  INBOX_CHANNEL_SOURCE_LABELS,
  INBOX_CHANNEL_STATUS_LABELS,
  INBOX_CHANNEL_TYPE_LABELS,
  INBOX_DELIVERY_MODE_LABELS,
  fetchInboxChannels,
  postInboxChannel,
  type InboxChannelEntry,
  type InboxChannelType,
  type InboxChannelsReadResult,
  type InboxDeliveryMode,
} from './inbox-directory.js'
import { formatRelativeTime } from './relative-time.js'
import { explainRefusal } from './reason-copy.js'

/** S047/S051/S052 (Figma 收件 › 消息渠道): the channel-configuration section over
 *  `/.sage/inbox/channels`. Every card is a real store record — feishu/wecom type,
 *  credential NAME reference (values live in the instance-credential store), and the
 *  approved local-first poll wake policy. Unavailable reads show the named code;
 *  writes re-read the route afterwards — the receipt is never painted as the list.
 *  Live message ingestion and connection tests belong to the poll-runner slice;
 *  this section never fabricates messages or connectivity. */

const STATUS_TONE: Record<string, string> = {
  active: 'settings-models-status-ok',
  paused: '',
  error: 'settings-models-status-bad',
}

/** Poll outcomes and config writes land in the main-side store; nothing pushes them
 *  here, so the section re-reads on the same slow cadence as the message ledger —
 *  「上次轮询」stays honest without a remount. */
const INBOX_CHANNELS_POLL_MS = 15_000

function pollLabel(channel: InboxChannelEntry): string {
  return channel.wakePolicy.mode === 'poll'
    ? `本地轮询 · 每 ${String(channel.wakePolicy.intervalSec)} 秒`
    : 'Webhook（未启用）'
}

function deliveryLabel(channel: InboxChannelEntry): string {
  return `新消息：${INBOX_DELIVERY_MODE_LABELS[channel.deliveryMode]}`
}

function credentialLabel(channel: InboxChannelEntry): string {
  return channel.credentialsRef === null ? '未配置凭据' : `凭据 ${channel.credentialsRef}`
}

function lastPollLabel(channel: InboxChannelEntry): string {
  if (channel.lastError !== null) return `上次轮询失败：${channel.lastError}`
  const at = channel.lastPollAt === null ? null : formatRelativeTime(channel.lastPollAt)
  return at === null ? '尚未轮询' : `上次轮询 ${at}`
}

export function InboxChannelsSection(): ReactNode {
  const [snapshot, setSnapshot] = useState<InboxChannelsReadResult | 'loading'>('loading')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [draftType, setDraftType] = useState<InboxChannelType>('feishu')
  const [draftName, setDraftName] = useState('')
  const [draftCredential, setDraftCredential] = useState('')
  const [draftInterval, setDraftInterval] = useState('300')
  const [draftDelivery, setDraftDelivery] = useState<InboxDeliveryMode>('realtime')

  const reload = () => { void fetchInboxChannels().then(setSnapshot) }
  useEffect(() => {
    reload()
    const timer = setInterval(reload, INBOX_CHANNELS_POLL_MS)
    return () => clearInterval(timer)
  }, [])

  const write = async (body: Record<string, unknown>) => {
    setBusy(true)
    setNotice(null)
    try {
      const result = await postInboxChannel(body)
      if (result.state === 'saved') {
        reload()
        return true
      }
      setNotice(result.message ?? explainRefusal('写入未保存', result.code ?? result.state))
      return false
    } finally {
      setBusy(false)
    }
  }

  const submitCreate = async () => {
    const interval = Number.parseInt(draftInterval, 10)
    const ok = await write({
      action: 'channel-create',
      type: draftType,
      name: draftName.trim(),
      ...(draftCredential.trim() === '' ? {} : { credentialsRef: draftCredential.trim() }),
      wakePolicy: { mode: 'poll', intervalSec: Number.isSafeInteger(interval) ? interval : 300 },
      deliveryMode: draftDelivery,
    })
    if (ok) {
      setAdding(false)
      setDraftName('')
      setDraftCredential('')
      setDraftInterval('300')
      setDraftDelivery('realtime')
    }
  }

  const channels = snapshot !== 'loading' && snapshot.state === 'read' ? snapshot.channels : []

  return <section className="inbox-channels" aria-label="消息渠道">
    <header className="inbox-channels-header">
      <div>
        <h2>消息渠道</h2>
        <p className="page-note">消息来源与唤醒配置：文件投放从本机投放目录读取，按本地优先轮询；平台接入（飞书/企业微信）待适配器接入。</p>
      </div>
      <button type="button" className="sg-button sg-button-secondary" disabled={busy}
        aria-label="添加消息渠道" onClick={() => setAdding((open) => !open)}>
        {adding ? '收起' : '添加渠道'}
      </button>
    </header>

    {adding
      ? <div className="inbox-channel-form" role="form" aria-label="新建消息渠道">
        <label className="inbox-field">
          <span>渠道类型</span>
          <select value={draftType} aria-label="渠道类型"
            onChange={(event) => setDraftType(event.currentTarget.value as InboxChannelType)}>
            <option value="feishu">飞书</option>
            <option value="wecom">企业微信</option>
          </select>
        </label>
        <label className="inbox-field">
          <span>名称</span>
          <input type="text" value={draftName} aria-label="渠道名称" placeholder="例如：产品讨论群"
            onChange={(event) => setDraftName(event.currentTarget.value)} />
        </label>
        <label className="inbox-field">
          <span>凭据名称</span>
          <input type="text" value={draftCredential} aria-label="凭据名称" placeholder="例如：FEISHU_APP_CREDENTIAL"
            onChange={(event) => setDraftCredential(event.currentTarget.value.toUpperCase())} />
        </label>
        <label className="inbox-field">
          <span>轮询间隔（秒）</span>
          <input type="number" min={30} max={3600} step={30} value={draftInterval} aria-label="轮询间隔秒数"
            onChange={(event) => setDraftInterval(event.currentTarget.value)} />
        </label>
        <label className="inbox-field">
          <span>新消息通知</span>
          <select value={draftDelivery} aria-label="新消息通知策略"
            onChange={(event) => setDraftDelivery(event.currentTarget.value as InboxDeliveryMode)}>
            <option value="realtime">实时通知</option>
            <option value="digest">摘要通知</option>
            <option value="silent">静默（只入账）</option>
          </select>
        </label>
        <div className="inbox-channel-form-actions">
          <button type="button" className="sg-button sg-button-primary" disabled={busy || draftName.trim() === ''}
            aria-label="保存新渠道" onClick={() => { void submitCreate() }}>保存渠道</button>
          <button type="button" className="text-button" disabled={busy}
            aria-label="取消新建渠道" onClick={() => setAdding(false)}>取消</button>
        </div>
        <p className="page-note">新渠道使用文件投放来源：把每条消息写成一个 JSON 文件放进该渠道的投放目录，Sage 会按轮询间隔读取；不需要凭据。凭据名称仅平台接入使用，值保存在系统凭据库（设置 › 凭据），Sage 不会在本文件保存任何密钥。</p>
      </div>
      : null}

    {snapshot === 'loading'
      ? <p className="workspace-note" role="status">正在读取渠道配置…</p>
      : snapshot.state !== 'read'
        ? <p className="workspace-note" role="status" data-reason={snapshot.code ?? 'inbox-channels-unavailable'}>渠道配置暂时读不出来，这不代表没有渠道。</p>
        : channels.length === 0
          ? <div className="sg-empty" role="status">
            <h3>还没有接入消息渠道。</h3>
            <p>添加渠道后，把每条消息写成一个 JSON 文件放进该渠道的投放目录，Sage 会按你设定的间隔在本机读取；平台接入（飞书/企业微信）待适配器接入。</p>
          </div>
          : <ul className="inbox-channel-list" aria-label="已配置消息渠道">
            {channels.map((channel) => <li className="inbox-channel-card" key={channel.channelId} data-channel-id={channel.channelId}>
              <div className="inbox-channel-main">
                <strong>{INBOX_CHANNEL_TYPE_LABELS[channel.type]} · {channel.name}</strong>
                <span className="matter-partition-links">
                  <span className={`control-item-badge ${STATUS_TONE[channel.status] ?? ''}`}>{INBOX_CHANNEL_STATUS_LABELS[channel.status]}</span>
                  <span className="control-item-badge">{INBOX_CHANNEL_SOURCE_LABELS[channel.source]}</span>
                  <span className="control-item-badge">{pollLabel(channel)}</span>
                  <span className="control-item-badge">{deliveryLabel(channel)}</span>
                </span>
                <small>{credentialLabel(channel)} · {lastPollLabel(channel)}</small>
                {channel.dropDirectory === null || channel.dropDirectory === undefined
                  ? null
                  : <small>投放目录：{channel.dropDirectory}</small>}
              </div>
              <div className="inbox-channel-actions">
                <select className="inbox-delivery-select" value={channel.deliveryMode} disabled={busy}
                  aria-label={`新消息通知策略 ${channel.name}`}
                  onChange={(event) => { void write({ action: 'channel-update', channelId: channel.channelId, deliveryMode: event.currentTarget.value }) }}>
                  <option value="realtime">实时通知</option>
                  <option value="digest">摘要通知</option>
                  <option value="silent">静默</option>
                </select>
                {channel.status === 'paused'
                  ? <button type="button" className="text-button" disabled={busy}
                    aria-label={`恢复渠道 ${channel.name}`}
                    onClick={() => { void write({ action: 'channel-update', channelId: channel.channelId, status: 'active' }) }}>恢复</button>
                  : <button type="button" className="text-button" disabled={busy}
                    aria-label={`暂停渠道 ${channel.name}`}
                    onClick={() => { void write({ action: 'channel-update', channelId: channel.channelId, status: 'paused' }) }}>暂停</button>}
                <button type="button" className="text-button danger-button" disabled={busy}
                  aria-label={`移除渠道 ${channel.name}`}
                  onClick={() => { void write({ action: 'channel-remove', channelId: channel.channelId }) }}>移除</button>
              </div>
            </li>)}
          </ul>}

    {notice !== null ? <p className="workspace-note" role="alert">{notice}</p> : null}
  </section>
}
