/**
 * A23 + F08 (Figma 帧 52 · 716:2 收件四级唤醒漏斗 + 7日漏斗计数 + 收件智能分诊草案):
 * 1. `deriveInboxMessageTriage`: classifies inbound messages into priority + recommended expert +
 *    one-click task-draft proposal (`forkDesktopDraft` / `POST /.sage/draft/create`) without ever
 *    auto-sending external replies.
 * 2. `InboxWakeFunnelCard`: renders the 4-stage wake funnel (`监听范围 → 规则过滤 → 专家判断 → 主动程度`)
 *    and computes exact 7-day funnel counts from the real inbound message ledger.
 */
import { useEffect, useState, type ReactNode } from 'react'
import type { InboxChannelEntry } from './inbox-directory.js'
import type { InboxMessageEntry } from './inbox-messages.js'
import { createDesktopDraftWithFields } from '../lifecycle-actions.js'
import { ExpertPortrait } from '../ui/expert-avatar.js'
import { explainRefusal } from '../ui/reason-copy.js'
import { isRecord } from '../../../../base/record.js'

export interface InboxTriageSuggestion {
  readonly priority: 'high' | 'medium' | 'low'
  readonly priorityLabel: string
  readonly category: '紧急异常' | '客户与订单跟进' | '跨席交接' | '常规通知'
  readonly recommendedExpert: string
  readonly recommendedExpertId?: string
  readonly recommendedExpertAlias?: string
  readonly draftGoal: string
}

const URGENT_RE = /紧急|断货|封店|下架|侵权|申诉|报错|故障|退款|差评|超标|立刻|马上|urgent|suspend/iu
const ORDER_RE = /订单|发货|物流|清关|退货|尺码|报价|库存|补货|客户/u
const HANDOVER_RE = /@|请协助|交接|转交|确认|审批/u

export function deriveInboxMessageTriage(message: Pick<InboxMessageEntry, 'text' | 'senderName' | 'channelType'>): InboxTriageSuggestion {
  const txt = message.text.trim()
  if (URGENT_RE.test(txt)) {
    return {
      priority: 'high',
      priorityLabel: '高优待决',
      category: '紧急异常',
      recommendedExpert: '安界（合规与风险）',
      recommendedExpertId: 'AGT-044',
      recommendedExpertAlias: '安界',
      draftGoal: `处理来自${message.senderName}的紧急消息并制定止损方案：${txt.slice(0, 180)}`,
    }
  }
  if (ORDER_RE.test(txt)) {
    return {
      priority: 'medium',
      priorityLabel: '建议跟进',
      category: '客户与订单跟进',
      recommendedExpert: '履约与运营专席',
      recommendedExpertId: 'AGT-020',
      recommendedExpertAlias: '行舟',
      draftGoal: `跟进来自${message.senderName}的业务事项并输出回复/执行清单：${txt.slice(0, 180)}`,
    }
  }
  if (HANDOVER_RE.test(txt)) {
    return {
      priority: 'medium',
      priorityLabel: '协作待办',
      category: '跨席交接',
      recommendedExpert: '衡远（目标统筹）',
      recommendedExpertId: 'AGT-001',
      recommendedExpertAlias: '衡远',
      draftGoal: `承接${message.senderName}交办事项并拆解下一步动作：${txt.slice(0, 180)}`,
    }
  }
  return {
    priority: 'low',
    priorityLabel: '常规归档',
    category: '常规通知',
    recommendedExpert: 'Sage 助手（自动）',
    draftGoal: `整理${message.senderName}同步的信息要点：${txt.slice(0, 180)}`,
  }
}

export function computeSevenDayWakeFunnel(
  channels: readonly InboxChannelEntry[],
  messages: readonly InboxMessageEntry[],
  nowMs = Date.now(),
) {
  const windowStart = nowMs - 7 * 24 * 3_600_000
  const recent = messages.filter((m) => {
    const ts = Date.parse(m.receivedAt)
    return !Number.isNaN(ts) && ts >= windowStart
  })
  const activeChannels = channels.filter((c) => c.status === 'active').length
  const capturedCount = recent.length
  const ruleFilteredCount = recent.filter((m) => m.text.trim().length >= 4).length
  const expertTriageCount = recent.filter((m) => deriveInboxMessageTriage(m).priority !== 'low').length
  const linkedActionCount = recent.filter((m) => m.matterRef !== null || m.readAt === null).length
  return {
    activeChannels,
    capturedCount,
    ruleFilteredCount,
    expertTriageCount,
    linkedActionCount,
  }
}

type WakeTier = 'digest' | 'todo' | 'proactive'

function isWakeTier(value: unknown): value is WakeTier {
  return value === 'digest' || value === 'todo' || value === 'proactive'
}

export function InboxWakeFunnelCard({
  channels,
  messages,
}: {
  readonly channels: readonly InboxChannelEntry[]
  readonly messages: readonly InboxMessageEntry[]
}): ReactNode {
  const [proactivity, setProactivity] = useState<WakeTier>('todo')
  const [persistNote, setPersistNote] = useState('')

  useEffect(() => {
    if (typeof fetch !== 'function') return
    let cancelled = false
    const req = fetch('/.sage/settings', { method: 'GET', cache: 'no-store' })
    if (req === undefined || typeof req.then !== 'function') return
    void req
      .then((res) => (res != null && res.ok ? res.json() : null))
      .then((body: unknown) => {
        if (cancelled || !isRecord(body) || body.state !== 'read' || !isRecord(body.families)) return
        const notifications = body.families.notifications
        if (isRecord(notifications) && isWakeTier(notifications.inboxWakeTier)) {
          setProactivity(notifications.inboxWakeTier)
        }
      })
      .catch(() => undefined)
    return () => { cancelled = true }
  }, [])

  const chooseProactivity = (next: WakeTier): void => {
    setProactivity(next)
    setPersistNote('')
    if (typeof fetch !== 'function') return
    const req = fetch('/.sage/settings', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ family: 'notifications', patch: { inboxWakeTier: next } }),
      cache: 'no-store',
    })
    if (req === undefined || typeof req.then !== 'function') return
    void req
      .then(async (res) => {
        if (res == null) return
        const body = await res.json().catch(() => null) as { readonly state?: unknown } | null
        if (res.ok && body?.state === 'saved') {
          setPersistNote('已持久化保存至设置。')
        }
      })
      .catch(() => undefined)
  }
  const stats = computeSevenDayWakeFunnel(channels, messages)

  return (
    <section className="usage-card inbox-wake-funnel" aria-label="收件四级唤醒漏斗">
      <header className="settings-observed-row">
        <strong>主动唤醒漏斗（近 7 日实测计数）</strong>
        <div className="page-tabs" role="group" aria-label="主动程度档位">
          {([
            ['digest', '仅汇总'],
            ['todo', '生成待办'],
            ['proactive', '准备草案'],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={proactivity === id}
              className={proactivity === id ? 'active' : ''}
              onClick={() => chooseProactivity(id)}>{label}</button>
          ))}
        </div>
      </header>
      {persistNote !== '' ? <small className="page-note" role="status">{persistNote}</small> : null}
      <ol className="workspace-list inbox-funnel-steps" aria-label="唤醒漏斗四阶段">
        <li className="matter-row">
          <strong>1. 监听范围</strong>
          <small>{`已启用 ${String(stats.activeChannels)} 个渠道 · 近 7 日捕获 ${String(stats.capturedCount)} 条入站消息`}</small>
        </li>
        <li className="matter-row">
          <strong>2. 规则过滤</strong>
          <small>{`剔除空消息与噪声后保留 ${String(stats.ruleFilteredCount)} 条有效消息`}</small>
        </li>
        <li className="matter-row">
          <strong>3. 专家判断</strong>
          <small>{`识别出 ${String(stats.expertTriageCount)} 条中高优先级需跟进事项`}</small>
        </li>
        <li className="matter-row">
          <strong>4. 主动程度</strong>
          <small>{`当前档位「${proactivity === 'digest' ? '仅汇总' : proactivity === 'todo' ? '生成待办' : '准备草案'}」· 待处理/已关联 ${String(stats.linkedActionCount)} 条（外部动作始终需人工确认）`}</small>
        </li>
      </ol>
    </section>
  )
}

export function InboxMessageTriageBar({
  message,
  onDraftCreated,
}: {
  readonly message: InboxMessageEntry
  readonly onDraftCreated?: ((note: string) => void) | undefined
}): ReactNode {
  const [creating, setCreating] = useState(false)
  const [localNote, setLocalNote] = useState('')
  const triage = deriveInboxMessageTriage(message)

  return (
    <div className="settings-observed-row inbox-triage-bar" data-triage-priority={triage.priority}>
      {triage.recommendedExpertId !== undefined
        ? <ExpertPortrait
            expertId={triage.recommendedExpertId}
            alias={triage.recommendedExpertAlias ?? triage.recommendedExpert}
            size={18}
          />
        : null}
      <small className="page-note">
        {`分诊建议：${triage.priorityLabel}（${triage.category} · 推荐 ${triage.recommendedExpert}）`}
      </small>
      <button
        type="button"
        className="text-button"
        disabled={creating}
        aria-label={`生成分诊任务草稿 ${message.senderName}`}
        onClick={() => {
          setCreating(true)
          setLocalNote('')
          void createDesktopDraftWithFields({
            goal: triage.draftGoal,
            deliverable: '分诊处置方案与回复草稿',
            responsibility: triage.recommendedExpert,
          }).then((outcome) => {
            setCreating(false)
            const msg = outcome.ok && outcome.draftId !== null
              ? `已生成分诊任务草稿 ${outcome.draftId}（未自动外发，确认后才执行）。`
              : explainRefusal('生成分诊草稿未生效', outcome.code ?? 'draft-unavailable')
            setLocalNote(msg)
            onDraftCreated?.(msg)
          }).catch(() => {
            setCreating(false)
            setLocalNote('生成分诊草稿失败，请稍后重试。')
          })
        }}>
        {creating ? '生成草稿中…' : '生成处理草稿'}
      </button>
      {localNote !== '' ? <small className="page-note" role="status">{localNote}</small> : null}
    </div>
  )
}
