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
import {
  FEISHU_PLATFORM_CREDENTIAL,
  describePlatformCredential,
  platformCredentialNameFor,
  saveFeishuAppCredential,
  type PlatformCredentialRead,
} from './inbox-platform-credential.js'
import { formatRelativeTime } from '../ui/relative-time.js'
import { explainRefusal } from '../ui/reason-copy.js'

/** S047/S051/S052 (Figma 收件 › 消息渠道): the channel-configuration section over
 *  `/.sage/inbox/channels`. Every card is a real store record — feishu/wecom type,
 *  file or platform source (ADR-0515), and the approved local-first poll wake policy.
 *  The 平台凭据 card writes the Feishu app credential through `/.sage/credentials`
 *  (value crosses once, never returns). Unavailable reads show the named code;
 *  writes re-read the route afterwards — the receipt is never painted as the list. */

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

function platformCredentialLabel(read: PlatformCredentialRead | 'loading'): string {
  if (read === 'loading') return '正在读取凭据状态…'
  if (read.kind === 'unavailable') return explainRefusal('凭据状态读取失败', read.code ?? 'unrecognised')
  if (!read.configured) return '未配置'
  return read.source === 'file' ? '已配置（来源：本机凭据文件）' : '已配置'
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
  const [draftSource, setDraftSource] = useState<'file' | 'platform'>('file')
  const [draftName, setDraftName] = useState('')
  const [draftChatId, setDraftChatId] = useState('')
  const [draftInterval, setDraftInterval] = useState('300')
  const [draftDelivery, setDraftDelivery] = useState<InboxDeliveryMode>('realtime')
  const [credential, setCredential] = useState<PlatformCredentialRead | 'loading'>('loading')
  const [credentialOpen, setCredentialOpen] = useState(false)
  const [credAppId, setCredAppId] = useState('')
  const [credAppSecret, setCredAppSecret] = useState('')
  const [credBusy, setCredBusy] = useState(false)
  const [credNotice, setCredNotice] = useState<string | null>(null)

  const reload = () => { void fetchInboxChannels().then(setSnapshot) }
  useEffect(() => {
    reload()
    void describePlatformCredential(FEISHU_PLATFORM_CREDENTIAL).then(setCredential)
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
    const platform = draftSource === 'platform'
    const ok = await write({
      action: 'channel-create',
      type: draftType,
      name: draftName.trim(),
      source: draftSource,
      ...(platform
        ? { chatId: draftChatId.trim(), credentialsRef: platformCredentialNameFor(draftType) }
        : {}),
      wakePolicy: { mode: 'poll', intervalSec: Number.isSafeInteger(interval) ? interval : 300 },
      deliveryMode: draftDelivery,
    })
    if (ok) {
      setAdding(false)
      setDraftName('')
      setDraftChatId('')
      setDraftSource('file')
      setDraftInterval('300')
      setDraftDelivery('realtime')
    }
  }

  const submitCredential = async () => {
    const appId = credAppId.trim()
    const appSecret = credAppSecret.trim()
    // Mirror the two contracts the value crosses: the provider parses appId ≤128 /
    // appSecret ≤512 (inbox-provider-platform.ts), the credential store accepts a
    // trimmed 8–512 char value with no control characters — the composed JSON must fit.
    if (appId === '' || appId.length > 128 || appSecret === '') {
      setCredNotice('请填写飞书应用的 App ID 与 App Secret。')
      return
    }
    if (JSON.stringify({ appId, appSecret }).length > 512) {
      setCredNotice('凭据材料超长：合成值需在 512 字符以内，请缩短 App Secret。')
      return
    }
    setCredBusy(true)
    setCredNotice(null)
    try {
      const result = await saveFeishuAppCredential(appId, appSecret)
      if (result.kind === 'saved') {
        setCredAppId('')
        setCredAppSecret('')
        setCredentialOpen(false)
        setCredential(await describePlatformCredential(FEISHU_PLATFORM_CREDENTIAL))
        return
      }
      setCredNotice(result.kind === 'refused'
        ? explainRefusal('凭据未保存', result.code ?? 'unrecognised')
        : '凭据服务暂时不可达，值未保存。')
    } finally {
      setCredBusy(false)
    }
  }

  const channels = snapshot !== 'loading' && snapshot.state === 'read' ? snapshot.channels : []

  return <section className="inbox-channels" aria-label="消息渠道">
    <header className="inbox-channels-header">
      <div>
        <h2>消息渠道</h2>
        <p className="page-note">消息来源与唤醒配置：文件投放从本机投放目录读取，按本地优先轮询；平台接入中飞书可真实轮询，企业微信暂未开放。</p>
      </div>
      <button type="button" className="sg-button sg-button-secondary" disabled={busy}
        aria-label="添加消息渠道" onClick={() => setAdding((open) => !open)}>
        {adding ? '收起' : '添加渠道'}
      </button>
    </header>

    <div className="inbox-platform-credential" aria-label="平台凭据">
      <div className="inbox-platform-credential-head">
        <strong>平台凭据 · 飞书应用</strong>
        <span className="matter-partition-links">
          <span className="control-item-badge">{platformCredentialLabel(credential)}</span>
        </span>
        <button type="button" className="text-button" disabled={credBusy}
          aria-label={credentialOpen ? '收起凭据配置' : '配置飞书应用凭据'}
          onClick={() => setCredentialOpen((open) => !open)}>
          {credentialOpen ? '收起' : credential !== 'loading' && credential.kind === 'read' && credential.configured ? '更新' : '配置'}
        </button>
      </div>
      {credentialOpen
        ? <div className="inbox-channel-form" role="form" aria-label="飞书应用凭据">
          <label className="inbox-field">
            <span>App ID</span>
            <input type="text" value={credAppId} aria-label="飞书 App ID" placeholder="cli_xxxxxxxxxxxxxxxx"
              onChange={(event) => setCredAppId(event.currentTarget.value)} />
          </label>
          <label className="inbox-field">
            <span>App Secret</span>
            <input type="password" value={credAppSecret} aria-label="飞书 App Secret" placeholder="飞书应用凭据中的 App Secret"
              onChange={(event) => setCredAppSecret(event.currentTarget.value)} />
          </label>
          <div className="inbox-channel-form-actions">
            <button type="button" className="sg-button sg-button-primary" disabled={credBusy || credAppId.trim() === '' || credAppSecret.trim() === ''}
              aria-label="保存飞书应用凭据" onClick={() => { void submitCredential() }}>保存凭据</button>
            <button type="button" className="text-button" disabled={credBusy}
              aria-label="取消凭据配置" onClick={() => setCredentialOpen(false)}>取消</button>
          </div>
          <p className="page-note">凭据名 {FEISHU_PLATFORM_CREDENTIAL}，值以 {`{"appId","appSecret"}`} 形式保存在系统凭据库；Sage 不回显、不记录密钥。所有飞书平台渠道共用此凭据。</p>
          {credNotice !== null ? <p className="workspace-note" role="alert">{credNotice}</p> : null}
        </div>
        : null}
    </div>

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
          <span>接入方式</span>
          <select value={draftSource} aria-label="接入方式"
            onChange={(event) => setDraftSource(event.currentTarget.value as 'file' | 'platform')}>
            <option value="file">文件投放（本机目录）</option>
            <option value="platform">平台接入（飞书/企业微信）</option>
          </select>
        </label>
        <label className="inbox-field">
          <span>名称</span>
          <input type="text" value={draftName} aria-label="渠道名称" placeholder="例如：产品讨论群"
            onChange={(event) => setDraftName(event.currentTarget.value)} />
        </label>
        {draftSource === 'platform'
          ? <>
            <label className="inbox-field">
              <span>会话 ID（chatId）</span>
              <input type="text" value={draftChatId} aria-label="平台会话 ID" placeholder="例如：oc_xxxxxxxxxxxxxxxx"
                onChange={(event) => setDraftChatId(event.currentTarget.value)} />
            </label>
            <p className="page-note">
              {draftType === 'wecom'
                ? '企业微信平台接入暂未开放：自建应用没有可轮询的消息 API，该渠道会保持不可用并在轮询记录中具名报错。'
                : `凭据：${platformCredentialNameFor(draftType)}（在上方「平台凭据」中配置；未配置时轮询具名报 credentials-missing）。`}
            </p>
          </>
          : null}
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
          <button type="button" className="sg-button sg-button-primary"
            disabled={busy || draftName.trim() === '' || (draftSource === 'platform' && draftChatId.trim() === '')}
            aria-label="保存新渠道" onClick={() => { void submitCreate() }}>保存渠道</button>
          <button type="button" className="text-button" disabled={busy}
            aria-label="取消新建渠道" onClick={() => setAdding(false)}>取消</button>
        </div>
        <p className="page-note">{draftSource === 'platform'
          ? '平台接入按本地优先轮询从平台拉取消息；凭据只在主进程调用帧内使用，不回显、不落盘到渠道记录。'
          : '文件投放来源：把每条消息写成一个 JSON 文件放进该渠道的投放目录，Sage 会按轮询间隔读取；不需要凭据。'}</p>
      </div>
      : null}

    {snapshot === 'loading'
      ? <p className="workspace-note" role="status">正在读取渠道配置…</p>
      : snapshot.state !== 'read'
        ? <p className="workspace-note" role="status" data-reason={snapshot.code ?? 'inbox-channels-unavailable'}>渠道配置暂时读不出来，这不代表没有渠道。</p>
        : channels.length === 0
          ? <div className="sg-empty" role="status">
            <h3>还没有接入消息渠道。</h3>
            <p>添加渠道后，把每条消息写成一个 JSON 文件放进该渠道的投放目录，Sage 会按你设定的间隔在本机读取；也可以接入飞书平台真实拉取消息。</p>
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
                {channel.chatId === null || channel.chatId === undefined
                  ? null
                  : <small>会话：{channel.chatId}</small>}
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
