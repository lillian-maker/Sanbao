import { useState, type ReactNode } from 'react'

import { writeDesktopAutomation, type DesktopAutomationDefinition } from './lifecycle-actions.js'
import { explainRefusal } from './reason-copy.js'
import { FormField } from './form-field.js'

export const BUILTIN_AUTOMATION_TEMPLATES: readonly {
  readonly id: string
  readonly name: string
  readonly task: string
}[] = [
  {
    id: 'tpl-buybox-patrol',
    name: '每日竞品调价与 BuyBox 巡检',
    task: '巡检核心 ASIN 黄金购物车占有率与竞品夜间降价幅度，触发毛利红线时输出调价建议',
  },
  {
    id: 'tpl-acos-guard',
    name: '广告 ACOS 异常熔断巡检',
    task: '扫描高花费零转化广告词与超标 ACOS 活动，生成否词清单与预算分时调整方案',
  },
  {
    id: 'tpl-voc-weekly',
    name: '每周差评 VOC 聚类与周报',
    task: '汇总本周新增 1-2 星差评，按退货根因聚类并输出产品改良与客服跟进周报',
  },
]

/** Playbook 是自动化的唯一运行内容；没有它，定义保存后也不会触发。 */
export interface AutomationPlaybookOption {
  readonly playbookRef: string
  readonly name: string
}

/** R11/AUTO-IA: the form now writes a real definition through `/.sage/automation` save —
 *  name + playbook + schedule + enabled. Fields the store cannot hold (free-text task,
 *  timezone cron, executor binding) are gone rather than silently dropped. */
export function AutomationForm({ onClose, playbooks, initialName, onSaved }: {
  readonly onClose: () => void
  readonly playbooks?: readonly AutomationPlaybookOption[]
  readonly initialName?: string
  /** Called after the store committed; the list still comes from the next state read. */
  readonly onSaved?: () => void | Promise<void>
}): ReactNode {
  const [name, setName] = useState(initialName ?? '')
  const [playbookRef, setPlaybookRef] = useState('')
  const [scheduleKind, setScheduleKind] = useState<'manual' | 'minutes'>('manual')
  const [everyMinutes, setEveryMinutes] = useState('60')
  const [enabled, setEnabled] = useState(true)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const minutes = Number.parseInt(everyMinutes, 10)
  const scheduleValid = scheduleKind === 'manual' || (Number.isSafeInteger(minutes) && minutes >= 1 && minutes <= 10080)
  const playbookReady = playbooks !== undefined && playbooks.length > 0
  const blocked = busy
    ? '正在保存，请等待本次结果。'
    : name.trim() === ''
      ? '填写自动化名称后可保存。'
      : !playbookReady
        ? playbooks === undefined
          ? 'Playbook 清单尚未读取，暂时不能保存。'
          : '还没有保存过 Playbook：先到编排视图「存为 Playbook」，自动化才有可运行的内容。'
        : playbookRef === ''
          ? '选择要定时运行的 Playbook。'
          : !scheduleValid
            ? '间隔分钟数需为 1–10080 的整数。'
            : null
  const canSave = blocked === null

  return <div className="automation-dialog" role="dialog" aria-label="新建自动化">
    <header className="knowledge-dialog-header">
      <strong>新建自动化</strong>
      <button type="button" className="icon-button" aria-label="关闭" onClick={onClose}>✕</button>
    </header>
    <FormField label="名称" variant="mcp">
      <input aria-label="自动化名称" placeholder="例如：每日依赖检查" value={name} disabled={busy}
        onChange={(event) => setName(event.target.value)} />
    </FormField>
    <FormField label="运行内容 · Playbook" variant="mcp">
      <select aria-label="运行内容 Playbook" value={playbookRef} disabled={busy || !playbookReady}
        onChange={(event) => setPlaybookRef(event.target.value)}>
        <option value="">{playbooks === undefined ? 'Playbook 清单尚未读取' : '选择 Playbook'}</option>
        {(playbooks ?? []).map((book) => <option key={book.playbookRef} value={book.playbookRef}>{book.name}</option>)}
      </select>
    </FormField>
    <fieldset className="page-tools" aria-label="调度方式">
      <button type="button" aria-pressed={scheduleKind === 'manual'} className={scheduleKind === 'manual' ? 'active' : ''}
        disabled={busy} onClick={() => setScheduleKind('manual')}>手动触发</button>
      <button type="button" aria-pressed={scheduleKind === 'minutes'} className={scheduleKind === 'minutes' ? 'active' : ''}
        disabled={busy} onClick={() => setScheduleKind('minutes')}>按间隔</button>
    </fieldset>
    {scheduleKind === 'minutes'
      ? <FormField label="每多少分钟运行一次" variant="mcp">
          <input aria-label="间隔分钟数" type="number" min={1} max={10080} value={everyMinutes} disabled={busy}
            onChange={(event) => setEveryMinutes(event.target.value)} />
        </FormField>
      : <p className="page-note">手动触发的自动化不会到点运行，只能在定义列表里点「立即运行」。</p>}
    <label className="automation-check"><input type="checkbox" aria-label="开启调度" checked={enabled} disabled={busy}
      onChange={(event) => setEnabled(event.target.checked)} />开启调度（关闭后保留定义但不会触发）</label>
    <p className="page-note">保存后进入「规则」列表；到点或手动运行都会记入「运行记录」。执行器尚未接通时，运行会如实记为跳过。</p>
    {notice !== '' ? <p className="page-note knowledge-dialog-notice" role="status">{notice}</p> : null}
    {blocked !== null ? <p className="page-note" role="note">{blocked}</p> : null}
    <footer className="mcp-form-footer">
      <button type="button" className="text-button" aria-label="取消" onClick={onClose}>取消</button>
      <button type="button" className="primary-button" aria-label="保存自动化" disabled={!canSave}
        title={blocked ?? undefined}
        onClick={() => {
          if (!canSave) return
          setBusy(true); setNotice('')
          const schedule: DesktopAutomationDefinition['schedule'] = scheduleKind === 'manual'
            ? { kind: 'manual' }
            : { kind: 'minutes', everyMinutes: minutes }
          void writeDesktopAutomation({
            operation: 'save',
            definition: { name: name.trim(), schedule, playbookRef, enabled },
          }).then(async (outcome) => {
            setBusy(false)
            if (outcome.kind === 'saved') { await onSaved?.(); onClose(); return }
            if (outcome.kind === 'refused') { setNotice(explainRefusal('自动化保存未生效', outcome.code)); return }
            setNotice('自动化存储不可用；本次保存没有生效。')
          })
        }}>保存</button>
    </footer>
  </div>
}
