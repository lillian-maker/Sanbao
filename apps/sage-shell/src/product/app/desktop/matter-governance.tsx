import { useState, type ReactNode } from 'react'
import {
  actDesktopActionItem,
  actDesktopProject,
  submitDesktopCorrection,
  type DesktopActionItem,
  type DesktopCorrection,
  type DesktopProject,
  type DesktopProjectTrailRecord,
} from './governance.js'

export interface DesktopActionItemsSlot {
  readonly state: 'read'
  readonly items: readonly DesktopActionItem[]
  readonly corrections?: readonly DesktopCorrection[]
}

export interface DesktopProjectsSlot {
  readonly state: 'read'
  readonly projects: readonly DesktopProject[]
  readonly trail: readonly DesktopProjectTrailRecord[]
}

export function MatterGovernancePanel({
  matterRef,
  actionItems,
  projects,
  onChanged,
}: {
  readonly matterRef?: string
  readonly actionItems?: DesktopActionItemsSlot
  readonly projects?: DesktopProjectsSlot
  readonly onChanged?: () => void
}): ReactNode {
  const [newActionTitle, setNewActionTitle] = useState('')
  const [newActionNote, setNewActionNote] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editNote, setEditNote] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const [actionStatus, setActionStatus] = useState('')
  const [correctionOriginal, setCorrectionOriginal] = useState('')
  const [correctionText, setCorrectionText] = useState('')

  const [newProjectName, setNewProjectName] = useState('')
  const [selectedProjectRef, setSelectedProjectRef] = useState('')
  const [projectBusy, setProjectBusy] = useState(false)
  const [projectStatus, setProjectStatus] = useState('')

  if (actionItems === undefined && projects === undefined) return null

  const scopedItems = actionItems === undefined
    ? []
    : matterRef === undefined
      ? actionItems.items
      : actionItems.items.filter((item) => item.matterRef === matterRef)
  const scopedCorrections = actionItems?.corrections === undefined
    ? []
    : matterRef === undefined
      ? actionItems.corrections
      : actionItems.corrections.filter((c) => c.matterRef === matterRef)

  const currentProject = projects !== undefined && matterRef !== undefined
    ? projects.projects.find((p) => p.matterRefs.includes(matterRef)) ?? null
    : null

  const createAction = async () => {
    if (actionBusy) return
    if (matterRef === undefined || matterRef.trim() === '') {
      setActionStatus('请先激活一个当前事项，再创建行动项。')
      return
    }
    const title = newActionTitle.trim()
    if (title === '') {
      setActionStatus('行动项标题不能为空。')
      return
    }
    setActionBusy(true)
    try {
      const note = newActionNote.trim()
      const outcome = await actDesktopActionItem({
        action: 'create',
        matterRef,
        title,
        ...(note === '' ? {} : { note }),
      })
      if (outcome.kind === 'acted') {
        setNewActionTitle('')
        setNewActionNote('')
        setActionStatus(`已创建行动项「${outcome.item.title}」（本次运行内有效）。`)
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setActionStatus('创建行动项结果未知（网络或超时）——请刷新核对。')
      } else {
        setActionStatus(`创建行动项被拒绝（${outcome.code}）。`)
      }
    } finally {
      setActionBusy(false)
    }
  }

  const updateAction = async (actionId: string) => {
    if (actionBusy) return
    const title = editTitle.trim()
    if (title === '') {
      setActionStatus('修改后的标题不能为空。')
      return
    }
    setActionBusy(true)
    try {
      const outcome = await actDesktopActionItem({
        action: 'update',
        actionId,
        title,
        note: editNote.trim(),
      })
      if (outcome.kind === 'acted') {
        setEditingId(null)
        setActionStatus(`已更新行动项「${outcome.item.title}」（修订 v${String(outcome.item.revision)}）。`)
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setActionStatus('更新行动项结果未知（网络或超时）。')
      } else {
        setActionStatus(`更新行动项被拒绝（${outcome.code}）。`)
      }
    } finally {
      setActionBusy(false)
    }
  }

  const submitCorrection = async () => {
    if (actionBusy) return
    if (matterRef === undefined || matterRef.trim() === '') {
      setActionStatus('请先激活一个当前事项，再提交需求更正。')
      return
    }
    const originalText = correctionOriginal.trim()
    const text = correctionText.trim()
    if (originalText === '' || text === '') {
      setActionStatus('原要求与更正内容均不能为空。')
      return
    }
    setActionBusy(true)
    try {
      const outcome = await submitDesktopCorrection({ matterRef, originalText, text })
      if (outcome.kind === 'created') {
        setCorrectionOriginal('')
        setCorrectionText('')
        setActionStatus(`已提交需求更正（${outcome.correction.correctionId}）。`)
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setActionStatus('提交需求更正结果未知（网络或超时）——请刷新核对。')
      } else {
        setActionStatus(`提交需求更正被拒绝（${outcome.code}）。`)
      }
    } finally {
      setActionBusy(false)
    }
  }

  const transitionAction = async (actionId: string, verb: 'start' | 'complete') => {
    if (actionBusy) return
    setActionBusy(true)
    try {
      const outcome = await actDesktopActionItem({ action: verb, actionId })
      if (outcome.kind === 'acted') {
        setActionStatus(`行动项「${outcome.item.title}」状态已更新为 ${outcome.item.state === 'in-progress' ? '进行中' : '已完成'}（本次运行内记录，不代表交付验收）。`)
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setActionStatus('行动项状态更新未确认（网络或超时）。')
      } else {
        setActionStatus(`行动项状态更新被拒绝（${outcome.code}）。`)
      }
    } finally {
      setActionBusy(false)
    }
  }

  const createProject = async () => {
    if (projectBusy) return
    const name = newProjectName.trim()
    if (name === '') {
      setProjectStatus('项目名称不能为空。')
      return
    }
    setProjectBusy(true)
    try {
      const outcome = await actDesktopProject({ action: 'create', name })
      if (outcome.kind === 'acted') {
        setNewProjectName('')
        setProjectStatus(`已创建项目「${name}」（本次运行内有效）。`)
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setProjectStatus('创建项目结果未知（网络或超时）。')
      } else {
        setProjectStatus(`创建项目被拒绝（${outcome.code}）。`)
      }
    } finally {
      setProjectBusy(false)
    }
  }

  const assignProject = async () => {
    if (projectBusy || matterRef === undefined || selectedProjectRef === '') return
    setProjectBusy(true)
    try {
      const outcome = await actDesktopProject({ action: 'assign', matterRef, projectRef: selectedProjectRef })
      if (outcome.kind === 'acted') {
        setProjectStatus(`已将当前事项归入项目 ${selectedProjectRef}（本次运行内有效）。`)
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setProjectStatus('归入项目结果未知（网络或超时）。')
      } else {
        setProjectStatus(`归入项目被拒绝（${outcome.code}）。`)
      }
    } finally {
      setProjectBusy(false)
    }
  }

  const unassignProject = async () => {
    if (projectBusy || matterRef === undefined) return
    setProjectBusy(true)
    try {
      const outcome = await actDesktopProject({ action: 'unassign', matterRef })
      if (outcome.kind === 'acted') {
        setProjectStatus('已将当前事项从项目移出（本次运行内有效）。')
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setProjectStatus('移出项目结果未知（网络或超时）。')
      } else {
        setProjectStatus(`移出项目被拒绝（${outcome.code}）。`)
      }
    } finally {
      setProjectBusy(false)
    }
  }

  return <>
    {actionItems !== undefined
      ? <details className="matter-drawer matter-action-items-drawer" open={scopedItems.length > 0}>
        <summary>事项行动项（{scopedItems.length}）</summary>
        <div className="matter-admin-card" aria-label="事项行动项面板">
          <p className="control-note">行动项仅在本次运行内有效；标记完成只记录执行进度，不代表交付物验收。</p>
          {scopedItems.length === 0
            ? <p className="control-note" role="status">当前事项没有行动项。</p>
            : <ul className="workspace-list" aria-label="行动项列表">{scopedItems.map((item) => <li key={item.actionId} className="matter-row">
              {editingId === item.actionId
                ? <span className="settings-inline-input">
                  <input type="text" aria-label={`编辑行动项标题 ${item.actionId}`} value={editTitle} disabled={actionBusy} onChange={(e) => setEditTitle(e.target.value)} />
                  <input type="text" aria-label={`编辑行动项备注 ${item.actionId}`} value={editNote} disabled={actionBusy} onChange={(e) => setEditNote(e.target.value)} />
                  <button type="button" className="text-button" aria-label={`保存行动项 ${item.actionId}`} disabled={actionBusy} onClick={() => { void updateAction(item.actionId) }}>保存</button>
                  <button type="button" className="text-button" aria-label={`取消编辑行动项 ${item.actionId}`} disabled={actionBusy} onClick={() => setEditingId(null)}>取消</button>
                </span>
                : <>
                  <strong>{item.title}</strong>
                  <span className="control-item-badge">{item.state === 'open' ? '待开始' : item.state === 'in-progress' ? '进行中' : '已完成'} · v{String(item.revision)}</span>
                  {item.note !== '' ? <small>{item.note}</small> : null}
                  <button type="button" className="text-button" aria-label={`修改行动项 ${item.actionId}`} disabled={actionBusy} onClick={() => { setEditingId(item.actionId); setEditTitle(item.title); setEditNote(item.note) }}>修改</button>
                  {item.state === 'open'
                    ? <button type="button" className="text-button" aria-label={`开始行动项 ${item.actionId}`} disabled={actionBusy} onClick={() => { void transitionAction(item.actionId, 'start') }}>开始</button>
                    : null}
                  {item.state !== 'done'
                    ? <button type="button" className="text-button" aria-label={`完成行动项 ${item.actionId}`} disabled={actionBusy} onClick={() => { void transitionAction(item.actionId, 'complete') }}>完成</button>
                    : null}
                </>}
            </li>)}</ul>}
          <div className="matter-admin-actions" aria-label="新建行动项">
            <input type="text" aria-label="新行动项标题" placeholder="新行动项标题" value={newActionTitle} disabled={actionBusy} onChange={(e) => setNewActionTitle(e.target.value)} />
            <input type="text" aria-label="新行动项备注" placeholder="备注（选填）" value={newActionNote} disabled={actionBusy} onChange={(e) => setNewActionNote(e.target.value)} />
            <button type="button" className="text-button" aria-label="创建行动项" disabled={actionBusy || newActionTitle.trim() === '' || matterRef === undefined} onClick={() => { void createAction() }}>创建行动项</button>
          </div>
          <div className="matter-admin-actions" aria-label="提交需求更正">
            <input type="text" aria-label="原要求摘要" placeholder="原要求摘要" value={correctionOriginal} disabled={actionBusy} onChange={(e) => setCorrectionOriginal(e.target.value)} />
            <input type="text" aria-label="需求更正内容" placeholder="需求更正内容" value={correctionText} disabled={actionBusy} onChange={(e) => setCorrectionText(e.target.value)} />
            <button type="button" className="text-button" aria-label="发送需求更正" disabled={actionBusy || correctionOriginal.trim() === '' || correctionText.trim() === '' || matterRef === undefined} onClick={() => { void submitCorrection() }}>发送需求更正</button>
          </div>
          {scopedCorrections.length > 0
            ? <div className="matter-corrections" aria-label="事项需求更正回执">
              <strong>需求更正回执（{scopedCorrections.length}）</strong>
              <ul className="workspace-list">{scopedCorrections.map((c) => <li key={c.correctionId} className="matter-row">
                <span>{c.text}</span>
                <span className="control-item-badge">{c.receipt.state === 'effective' ? '已生效' : c.receipt.state === 'received' ? `已接收（${c.receipt.requestId}）` : c.receipt.state === 'pending-application' ? `待应用（${c.receipt.reason}）` : `被拒绝（${c.receipt.code}）`}</span>
              </li>)}</ul>
            </div>
            : null}
          {actionStatus !== '' ? <p className="workspace-note" role="status">{actionStatus}</p> : null}
        </div>
      </details>
      : null}

    {projects !== undefined
      ? <details className="matter-drawer matter-projects-drawer" open={projects.projects.length > 0}>
        <summary>事项项目归属（{projects.projects.length}）</summary>
        <div className="matter-admin-card" aria-label="事项项目归属面板">
          <p className="control-note">项目归属已持久化至本机事项存储（重启后保留）。</p>
          {currentProject !== null
            ? <p className="control-note" role="status">当前事项已归入项目：{currentProject.name}（{currentProject.projectRef}）
              <button type="button" className="text-button" aria-label="从项目移出当前事项" disabled={projectBusy} onClick={() => { void unassignProject() }}>移出项目</button>
            </p>
            : <p className="control-note">当前事项尚未归入任何项目。</p>}
          {projects.projects.length > 0 && matterRef !== undefined
            ? <div className="matter-admin-actions" aria-label="归入已有项目">
              <select aria-label="选择目标项目" value={selectedProjectRef} disabled={projectBusy} onChange={(e) => setSelectedProjectRef(e.target.value)}>
                <option value="">选择项目</option>
                {projects.projects.map((p) => <option key={p.projectRef} value={p.projectRef}>{p.name}（{String(p.matterRefs.length)} 项）</option>)}
              </select>
              <button type="button" className="text-button" aria-label="归入所选项目" disabled={projectBusy || selectedProjectRef === ''} onClick={() => { void assignProject() }}>归入所选项目</button>
            </div>
            : null}
          <div className="matter-admin-actions" aria-label="新建事项项目">
            <input type="text" aria-label="新项目名称" placeholder="新项目名称" value={newProjectName} disabled={projectBusy} onChange={(e) => setNewProjectName(e.target.value)} />
            <button type="button" className="text-button" aria-label="创建事项项目" disabled={projectBusy || newProjectName.trim() === ''} onClick={() => { void createProject() }}>创建项目</button>
          </div>
          {projects.trail.length > 0
            ? <p className="control-note">最近归属变更：{projects.trail.slice(-1).map((t) => `${t.action} (${t.toProjectRef ?? '无'})`).join('')}</p>
            : null}
          {projectStatus !== '' ? <p className="workspace-note" role="status">{projectStatus}</p> : null}
        </div>
      </details>
      : null}
  </>
}
