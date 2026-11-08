import { useState, type ReactNode } from 'react'
import type { KnowledgeWorkspaceOption } from './observed-pages.js'

export const BUILTIN_AUTOMATION_TEMPLATES: readonly {
  readonly id: string
  readonly name: string
  readonly task: string
  readonly time: string
  readonly mode: '编程' | '通用'
}[] = [
  {
    id: 'tpl-buybox-patrol',
    name: '每日竞品调价与 BuyBox 巡检',
    task: '巡检核心 ASIN 黄金购物车占有率与竞品夜间降价幅度，触发毛利红线时输出调价建议',
    time: '08:30',
    mode: '编程',
  },
  {
    id: 'tpl-acos-guard',
    name: '广告 ACOS 异常熔断巡检',
    task: '扫描高花费零转化广告词与超标 ACOS 活动，生成否词清单与预算分时调整方案',
    time: '14:00',
    mode: '编程',
  },
  {
    id: 'tpl-voc-weekly',
    name: '每周差评 VOC 聚类与周报',
    task: '汇总本周新增 1-2 星差评，按退货根因聚类并输出产品改良与客服跟进周报',
    time: '09:00',
    mode: '通用',
  },
]

export function AutomationForm({ onClose, workspaces, onCreated, initialDraft }: {
  readonly onClose: () => void
  readonly workspaces?: readonly KnowledgeWorkspaceOption[]
  readonly onCreated?: (item: { readonly name: string; readonly task: string; readonly time: string; readonly mode: '编程' | '通用' }) => void
  readonly initialDraft?: { readonly name: string; readonly task: string; readonly time: string; readonly mode: '编程' | '通用' } | null
}): ReactNode {
  const [name, setName] = useState(initialDraft?.name ?? '')
  const [task, setTask] = useState(initialDraft?.task ?? '')
  const [context, setContext] = useState('')
  const [workspace, setWorkspace] = useState('')
  const [model, setModel] = useState('')
  const [mode, setMode] = useState<'编程' | '通用'>(initialDraft?.mode ?? '编程')
  const [time, setTime] = useState(initialDraft?.time ?? '09:00')
  const [timezone, setTimezone] = useState('Asia/Shanghai')
  const [expires, setExpires] = useState(false)
  const [mergeOutput, setMergeOutput] = useState(false)
  const [authorized, setAuthorized] = useState(true)
  const [notice, setNotice] = useState('')
  const canCreate = name.trim() !== '' && task.trim() !== ''
  const workspacePlaceholder = workspaces !== undefined && workspaces.length > 0
    ? `可选工作区：${workspaces.map((item) => item.title).join('、')}`
    : '工作区未核验'
  return <div className="automation-dialog" role="dialog" aria-label="新建自动化">
    <header className="knowledge-dialog-header">
      <strong>新建自动化</strong>
      <button type="button" className="icon-button" aria-label="关闭" onClick={onClose}>✕</button>
    </header>
    <div className="automation-form-grid">
      <label className="mcp-field">名称
        <input aria-label="自动化名称" placeholder="例如：每日依赖检查" value={name}
          onChange={(event) => setName(event.target.value)} />
      </label>
      <label className="mcp-field">任务内容
        <textarea aria-label="任务内容" placeholder="描述每次运行时 Agent 要做什么" value={task}
          onChange={(event) => setTask(event.target.value)} />
      </label>
      <label className="mcp-field">上下文
        <input aria-label="上下文" value={context} onChange={(event) => setContext(event.target.value)} />
      </label>
      <label className="mcp-field">工作区
        <input aria-label="工作区" placeholder={workspacePlaceholder} value={workspace} onChange={(event) => setWorkspace(event.target.value)} />
      </label>
      <label className="mcp-field">模型
        <input aria-label="模型" value={model} onChange={(event) => setModel(event.target.value)} />
      </label>
    </div>
    <fieldset className="page-tools" aria-label="任务模式">
      {(['编程', '通用'] as const).map((label) => <button key={label} type="button" aria-pressed={mode === label}
        className={mode === label ? 'active' : ''} onClick={() => setMode(label)}>{label}</button>)}
    </fieldset>
    <div className="automation-form-grid">
      <label className="mcp-field">每天
        <input aria-label="每天" type="time" value={time} onChange={(event) => setTime(event.target.value)} />
      </label>
      <label className="mcp-field">时区
        <select aria-label="时区" value={timezone} onChange={(event) => setTimezone(event.target.value)}>
          {['Asia/Shanghai', 'Asia/Tokyo', 'Europe/London', 'America/Los_Angeles'].map((zone) =>
            <option key={zone} value={zone}>{zone}</option>)}
        </select>
      </label>
    </div>
    <label className="automation-check"><input type="checkbox" aria-label="到期日" checked={expires}
      onChange={(event) => setExpires(event.target.checked)} />到期日</label>
    <label className="automation-check"><input type="checkbox" aria-label="合并任务输出" checked={mergeOutput}
      onChange={(event) => setMergeOutput(event.target.checked)} />合并任务输出</label>
    <label className="automation-check"><input type="checkbox" aria-label="执行授权" checked={authorized}
      onChange={(event) => setAuthorized(event.target.checked)} />执行授权</label>
    {notice !== '' ? <p className="page-note" role="status">{notice}</p> : null}
    <footer className="mcp-form-footer">
      <button type="button" className="text-button" aria-label="取消" onClick={onClose}>取消</button>
      <button type="button" className="text-button" aria-label="存为本机草稿" disabled={!canCreate}
        onClick={() => {
          onCreated?.({ name: name.trim(), task: task.trim(), time, mode })
          setNotice('已登记为本机草稿；自动化服务未建立，不会创建或安排任何任务。')
        }}>存为本机草稿</button>
    </footer>
  </div>
}
