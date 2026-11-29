/** T4 UI half: the Host schedule catalog (dsh-schedule) and its two writes.
 *
 *  Two facts drive every word here: `entries` are durable Host reminders bound to their ORIGINAL
 *  Session (`sessionId` is displayed, not hidden — a reminder created in another session still
 *  fires into that session), and `lastDeliveryAt` is the only delivery evidence — 「已送达」 never
 *  comes from the clock having passed `scheduledAt`. An unavailable slot names the missing
 *  capability; it never renders as an empty schedule.
 */
import { useState, type ReactNode } from 'react'

import { EXPERT_REGISTRY } from '../../../expert-registry.generated.js'
import { EXPERT_PRESET_BUNDLES } from '../../../experts/expert-skill-bundles.js'
import { explainRefusal } from '../ui/reason-copy.js'
import {
  writeDesktopSchedule,
  type DesktopScheduleCatalog,
  type DesktopScheduleEntry,
  type DesktopScheduleWriteRequest,
} from '../lifecycle-actions.js'

function formatMoment(value: string): string {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString('zh-CN', { hour12: false })
}

function deliveryText(entry: DesktopScheduleEntry): string {
  return entry.lastDeliveryAt === null ? '未送达' : `已送达 · ${formatMoment(entry.lastDeliveryAt)}`
}

function entryStatus(entry: DesktopScheduleEntry): string {
  return entry.status === 'active' ? '待触发' : '已失效'
}

/** T15: the executable Expert roster — only registry experts carrying a preset
 *  bundle can ever become an Executor; the rest are never offered. */
const EXECUTOR_ROSTER = EXPERT_REGISTRY.experts
  .filter((expert) => EXPERT_PRESET_BUNDLES[expert.id] !== undefined)
  .map((expert) => ({ presetId: EXPERT_PRESET_BUNDLES[expert.id]!.presetId, label: `${expert.alias}（${expert.title}）` }))

export function SchedulePanel({ catalog, matterRef, onRefresh }: {
  readonly catalog: DesktopScheduleCatalog
  /** The admitted matter the create write binds to; null disables creating honestly. */
  readonly matterRef: string | null
  readonly onRefresh?: (() => void | Promise<void>) | undefined
}): ReactNode {
  const [pending, setPending] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [title, setTitle] = useState('')
  const [prompt, setPrompt] = useState('')
  const [minutes, setMinutes] = useState('10')
  /** '' = 仅回投提醒（不产工单）; 'default' = 部署默认专家; 其余 = preset id. */
  const [executorRef, setExecutorRef] = useState('')

  if (catalog.state === 'unavailable') {
    return <section className="usage-card schedule-panel" aria-label="本机提醒">
      <h2>本机提醒</h2>
      <p className="page-note" role="status" data-reason={catalog.reason}>本机调度暂时读不出来。</p>
    </section>
  }

  const submit = async (key: string, request: DesktopScheduleWriteRequest): Promise<void> => {
    setPending(key)
    setNotice('')
    const outcome = await writeDesktopSchedule(request)
    setPending(null)
    if (outcome.kind === 'created') {
      setNotice(`已创建提醒 ${outcome.id}，计划 ${formatMoment(outcome.scheduledAt)} 送达会话。`)
      setTitle('')
      setPrompt('')
    } else if (outcome.kind === 'deleted') {
      setNotice(`已删除提醒 ${outcome.id}。`)
    } else if (outcome.kind === 'refused') {
      setNotice(explainRefusal('操作被拒绝', outcome.code))
    } else {
      setNotice(explainRefusal('本机调度不可用', outcome.code, '本次操作没有生效。'))
    }
    await onRefresh?.()
  }

  const busy = pending !== null
  const minutesValue = Number(minutes)
  const minutesValid = Number.isSafeInteger(minutesValue) && minutesValue >= 1 && minutesValue <= 525600

  return <section className="usage-card schedule-panel" aria-label="本机提醒">
    <header className="automation-runs-head">
      <h2>本机提醒</h2>
      <span className="control-item-badge">{String(catalog.entries.length)} 条</span>
    </header>
    <p className="page-note">由本机调度服务持久保存；到期后把提示词送回原会话。「已送达」以送达回执为准，不以时钟推断。</p>
    {notice !== '' ? <p className="page-note" role="status">{notice}</p> : null}
    {catalog.entries.length === 0
      ? <p className="page-note">还没有本机提醒。</p>
      : <ul className="workspace-list" aria-label="本机提醒列表">
        {catalog.entries.map((entry) => <li className="matter-row schedule-entry-row" key={entry.id}
          data-entry-id={entry.id} data-status={entry.status}>
          <div className="automation-definition-main">
            <strong>{entry.title}</strong>
            <span className="control-item-badge">{entry.kind} · {entryStatus(entry)}</span>
            <small>计划 {formatMoment(entry.scheduledAt)} · {deliveryText(entry)}</small>
            <small>归属会话：{entry.sessionId}</small>
            {entry.prompt === null ? null : <small>提示词：{entry.prompt}</small>}
          </div>
          {matterRef === null ? null : <div className="automation-definition-actions">
            <button type="button" className="text-button" aria-label={`删除提醒 ${entry.title}`}
              disabled={busy}
              onClick={() => void submit(`${entry.id}:delete`, { action: 'delete', matterRef, sessionId: entry.sessionId, id: entry.id })}>删除</button>
          </div>}
        </li>)}
      </ul>}
    <h2>新建提醒</h2>
    {matterRef === null
      ? <p className="page-note" role="status">当前没有进行中的事项，不能创建本机提醒。</p>
      : <>
        <label className="workspace-create-field">标题
          <input aria-label="提醒标题" value={title} maxLength={120} onChange={(event) => setTitle(event.currentTarget.value)} />
        </label>
        <label className="workspace-create-field">提示词
          <input aria-label="提醒提示词" value={prompt} maxLength={4000} onChange={(event) => setPrompt(event.currentTarget.value)} />
        </label>
        <label className="workspace-create-field">延后分钟数
          <input aria-label="延后分钟数" value={minutes} inputMode="numeric" onChange={(event) => setMinutes(event.currentTarget.value)} />
        </label>
        <label className="workspace-create-field">执行专家
          <select aria-label="执行专家" value={executorRef} onChange={(event) => setExecutorRef(event.currentTarget.value)}>
            <option value="">仅提醒（回投原会话，不产工单）</option>
            <option value="default">默认专家（Sage 助手）</option>
            {EXECUTOR_ROSTER.map((expert) => <option key={expert.presetId} value={expert.presetId}>{expert.label}</option>)}
          </select>
        </label>
        {executorRef === '' ? null
          : <p className="page-note">选定执行专家后，提醒送达会产生域工单，确认后由该专家在默认工作区执行。</p>}
        <button type="button" className="text-button" aria-label="创建本机提醒"
          disabled={busy || title.trim() === '' || prompt.trim() === '' || !minutesValid}
          onClick={() => void submit('create', {
            action: 'create',
            matterRef,
            title: title.trim(),
            prompt: prompt.trim(),
            after_seconds: minutesValue * 60,
            ...(executorRef === '' ? {} : { executorRef }),
          })}>创建提醒</button>
      </>}
  </section>
}
