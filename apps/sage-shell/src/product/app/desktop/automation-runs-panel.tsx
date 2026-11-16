/** R11 UI half: the automation run ledger and the three schedule writes.
 *
 *  Two facts drive every word here: `schedulerState` is main's live timer, and a definition
 *  without a `playbookRef` can never fire. So the panel refuses to print 「已调度」 for an unbound
 *  definition even when the stored `enabled` flag is true, and a `skipped`/`executor-not-wired`
 *  run is named as a skip — never folded into 成功.
 */
import { useState, type ReactNode } from 'react'

import {
  writeDesktopAutomation,
  type DesktopAutomation,
  type DesktopAutomationDefinition,
  type DesktopAutomationRun,
  type DesktopAutomationWriteRequest,
} from './lifecycle-actions.js'
import { describeReasonFamily, explainRefusal } from './reason-copy.js'

const RUN_OUTCOME_TEXT: Record<DesktopAutomationRun['outcome'], string> = {
  running: '运行中',
  succeeded: '成功',
  failed: '失败',
  skipped: '跳过',
}

function formatMoment(value: string): string {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString('zh-CN', { hour12: false })
}

function scheduleText(definition: DesktopAutomationDefinition): string {
  return definition.schedule.kind === 'minutes' ? `每 ${String(definition.schedule.everyMinutes)} 分钟` : '手动'
}

/** An enabled definition without a Playbook must never read as scheduled: it cannot fire. */
function scheduleStatus(definition: DesktopAutomationDefinition): string {
  if (definition.playbookRef === null) return '还没有绑定流程模板，不会触发'
  if (!definition.enabled) return '已暂停'
  if (definition.schedule.kind === 'manual') return '手动触发'
  return definition.nextRunAt === null ? '已开启，等待排期' : `已调度 · 下次 ${formatMoment(definition.nextRunAt)}`
}

function runNote(run: DesktopAutomationRun): string | null {
  if (run.outcome === 'skipped' && run.reason === 'executor-not-wired') return '到点已触发，但自动执行尚未开放'
  if (run.reason === 'no-playbook') return '还没有绑定流程模板，没有可运行的内容'
  return null
}

function refusalText(code: string): string {
  switch (code) {
    case 'automation-not-found': return '自动化不存在'
    case 'automation-no-playbook': return '还没有绑定流程模板，不能执行此操作'
    case 'automation-invalid': return '自动化参数无效'
    default: return describeReasonFamily(code)
  }
}

export function AutomationRunsPanel({ automation, view = 'all', onRefresh }: {
  readonly automation: DesktopAutomation
  /** The 运行记录 tab shows the same ledger without the definition controls. */
  readonly view?: 'all' | 'runs'
  readonly onRefresh?: (() => void | Promise<void>) | undefined
}): ReactNode {
  const [pending, setPending] = useState<string | null>(null)
  const [notice, setNotice] = useState('')

  if (automation.state === 'unavailable') {
    return <section className="usage-card automation-runs-panel" aria-label="自动化运行台账">
      <p className="page-note" role="status">{explainRefusal('自动化存储不可用', automation.reason)}</p>
    </section>
  }

  const submit = async (key: string, request: DesktopAutomationWriteRequest): Promise<void> => {
    setPending(key)
    setNotice('')
    const outcome = await writeDesktopAutomation(request)
    setPending(null)
    if (outcome.kind === 'saved') {
      setNotice(`${outcome.definition.enabled ? '已恢复调度' : '已暂停调度'}：${outcome.definition.name}`)
    } else if (outcome.kind === 'ran') {
      setNotice(`已记录一次运行：${RUN_OUTCOME_TEXT[outcome.run.outcome]}${outcome.run.reason === null ? '' : `，${describeReasonFamily(outcome.run.reason)}`}`)
    } else if (outcome.kind === 'refused') {
      setNotice(`操作被拒绝：${refusalText(outcome.code)}`)
    } else {
      setNotice('自动化存储不可用；本次操作没有生效。')
    }
    await onRefresh?.()
  }

  const names = new Map(automation.definitions.map((definition) => [definition.definitionId, definition.name]))
  const runs = [...automation.runs].reverse()

  return <section className="usage-card automation-runs-panel" aria-label="自动化运行台账">
    <header className="automation-runs-head">
      <h2>自动化调度</h2>
      <span className="control-item-badge" data-scheduler-state={automation.schedulerState}>
        {automation.schedulerState === 'running' ? '调度器：运行中' : '调度器：已停止'}
      </span>
    </header>
    <p className="page-note">{automation.schedulerState === 'running'
      ? '定时调度已开启；到点的规则会记录一次运行。'
      : '定时调度已暂停；暂停期间不会触发任何规则。'}</p>
    {notice !== '' ? <p className="page-note" role="status">{notice}</p> : null}
    {view === 'all'
      ? automation.definitions.length === 0
        ? <p className="page-note">还没有保存过自动化。</p>
        : <ul className="workspace-list" aria-label="自动化定义列表">
          {automation.definitions.map((definition) => {
            const busy = pending !== null
            const blockedReason = definition.playbookRef === null
              ? '还没有绑定流程模板，不会触发；恢复调度与立即运行不可用。'
              : definition.enabled
                ? null
                : '调度已暂停；恢复调度与立即运行可用。'
            return <li className="matter-row automation-definition-row" key={definition.definitionId}
              data-definition-id={definition.definitionId} data-enabled={String(definition.enabled)}>
              <div className="automation-definition-main">
                <strong>{definition.name}</strong>
                <span className="control-item-badge">{scheduleText(definition)}</span>
                <small>{definition.enabled ? '已开启' : '已暂停'} · {scheduleStatus(definition)}</small>
                <small>运行内容：{definition.playbookRef ?? '未绑定流程模板'}</small>
              </div>
              <div className="automation-definition-actions">
                <button type="button" className="text-button" aria-label={`暂停调度 ${definition.name}`}
                  disabled={busy || !definition.enabled}
                  onClick={() => void submit(`${definition.definitionId}:disable`, { operation: 'disable', definitionId: definition.definitionId })}>暂停调度</button>
                <button type="button" className="text-button" aria-label={`恢复调度 ${definition.name}`}
                  disabled={busy || definition.enabled || definition.playbookRef === null}
                  onClick={() => void submit(`${definition.definitionId}:enable`, { operation: 'enable', definitionId: definition.definitionId })}>恢复调度</button>
                <button type="button" className="text-button" aria-label={`立即运行 ${definition.name}`}
                  disabled={busy || definition.playbookRef === null}
                  onClick={() => void submit(`${definition.definitionId}:run-now`, { operation: 'run-now', definitionId: definition.definitionId })}>立即运行</button>
              </div>
              {blockedReason === null ? null : <p className="automation-definition-reason">{blockedReason}</p>}
            </li>
          })}
        </ul>
      : null}
    <h2>运行记录</h2>
    {runs.length === 0
      ? <p className="page-note">还没有运行记录。</p>
      : <ul className="workspace-list" aria-label="自动化运行记录">
        {runs.map((run) => {
          const note = runNote(run)
          return <li className="matter-row automation-run-row" key={run.runId} data-outcome={run.outcome}>
            <time dateTime={run.startedAt}>{formatMoment(run.startedAt)}</time>
            <span className="automation-run-definition">{names.get(run.definitionId) ?? run.definitionId}</span>
            <strong className="automation-run-outcome" data-outcome={run.outcome}>{RUN_OUTCOME_TEXT[run.outcome]}</strong>
            <small className="automation-run-reason" {...(run.reason === null ? {} : { 'data-reason': run.reason })}>{note ?? (run.reason === null ? '' : describeReasonFamily(run.reason))}</small>
          </li>
        })}
      </ul>}
  </section>
}
