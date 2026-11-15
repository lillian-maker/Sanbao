import { MatterAdminActions } from './matter-admin-actions-view.js'
import { WorkspaceRemoveConfirm, WorkspaceRenameEditor } from './workspace-row-editors.js'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { adoptDesktopWorkspace } from './adopt.js'
import { postDesktopMatterLink, type DesktopMatterListItem } from './client.js'
import { EditDraftsSection } from './edit-drafts-view.js'
import { Icon } from './icons.js'
import { batchDesktopMatters, restoreDesktopMatter, type MatterAdminActionResult } from './matter-admin-actions.js'
import { selectDesktopMatter } from './matter-selection.js'
import { NewMatterPanel } from './new-matter.js'
import { describeControlRefusal } from './session-controls.js'
import { explainDesktopTurnFailure } from './session-view.js'
import type { DesktopReadState } from './session-controller.js'
import { mutateDesktopWorkspace } from './workspace-mutations.js'
import { workspaceGlyph, workspaceTone } from './workspace-appearance.js'
import { WorkspaceRulesSection } from './workspace-rules-section.js'
import { describeRosterUnavailable, explainRefusal } from './reason-copy.js'
import { StatePanel } from './state-panel.js'

// T03: the workspace page consumes the service's workspace-follow projection read. The list is
// rendered strictly in the service's own order; an order id without an entry is skipped, never
// filled with an invented row, and an empty list is a real empty state.
// T03-C: the adopt entry posts the real adopt route and reports its outcome verbatim in a local
// notice; an adopted result never inserts a local row — the list stays a pure projection of the
// last read, refreshed by the ordinary read cycle.
// Loop-Q R12 line A (QDR.P13.create.empty / QDR.P13.create.ready): the observed icon/colour
// option labels. Selection only fills the draft; the explicit save action is the one writer.
const CREATE_ICON_OPTIONS = ['方格', '闪电', '星标'] as const
const CREATE_COLOR_OPTIONS = ['绿', '蓝', '橙'] as const
// ADR-0491 D5: the saved icon and colour are drawn on the workspace row. Until 2026-11-15 the
// form saved them and nothing in the product showed them. The label→glyph/tone maps live in
// workspace-appearance.ts so the sidebar tree draws the same marks.

// ADR-0316 (R16/O04): the matter roster and the administration read-backs. Every write (archive/
// restore/batch/rename; groups' create/rename/remove/membership) rides a direct-provider-bypass
// violation route — this version carries ZERO action entries and says so in one named line per
// card (ADR-0315 D2 pure-shell posture); selection machinery lands with the admission batch.
const MATTER_TRIGGER_LABEL: Record<string, string> = {
  'attempt-unknown': '尝试结果未知', 'attempt-failed': '尝试失败', 'pending-inputs': '待继续输入',
}
const MATTER_ADMIN_NOTE = '归档后的事项可以在这里恢复。'

export function MatterSection({ state, currentMatterRef, refresh, prefillWorkspaceId, onEnterSession, onNavigate }: {
  readonly state: DesktopReadState
  readonly currentMatterRef?: string
  readonly refresh?: () => void
  readonly prefillWorkspaceId?: string
  readonly onEnterSession?: () => void
  readonly onNavigate?: (page: '收件' | '进行中' | '成果') => void
}): ReactNode {
  const [selectingMatter, setSelectingMatter] = useState<string | null>(null)
  const [selectionNote, setSelectionNote] = useState('')
  const [linkMatterRef, setLinkMatterRef] = useState('')
  const [linkWorkspaceRef, setLinkWorkspaceRef] = useState('')
  const [linkBusy, setLinkBusy] = useState(false)
  const [linkNote, setLinkNote] = useState('')
  const [newMatterOpen, setNewMatterOpen] = useState(false)
  const [createdMatterRef, setCreatedMatterRef] = useState<string | null>(null)
  const autoSetup = useRef(new Set<string>())
  const [batchTargets, setBatchTargets] = useState<readonly string[]>([])
  const [batchGround, setBatchGround] = useState<'completed' | 'stopped'>('completed')
  const [batchBusy, setBatchBusy] = useState(false)
  const [batchNote, setBatchNote] = useState('')
  // ADR-0491 D5 follow-up: unlinked matters pick their workspace inline on the row; the pick
  // is per-matter UI state only — the write still goes through linkAndSelect.
  const [rowWorkspacePicks, setRowWorkspacePicks] = useState<Record<string, string>>({})
  // P1 follow-up: when exactly one candidate exists, both link selects prefill themselves —
  // the user confirms with one click instead of picking from two dropdowns. The explicit
  // `prefillWorkspaceId` prop (adopt outcome, home chip) always wins, and a just-created
  // matter keeps its own pre-selection.
  useEffect(() => {
    if (prefillWorkspaceId !== undefined || state.kind !== 'read') return
    const workspaces = state.workspaces
    if (workspaces?.state === 'read' && workspaces.entries.length === 1 && linkWorkspaceRef === '') {
      setLinkWorkspaceRef(workspaces.entries[0]!.workspaceId)
    }
  }, [state, linkWorkspaceRef, prefillWorkspaceId])
  useEffect(() => {
    if (prefillWorkspaceId !== undefined) setLinkWorkspaceRef(prefillWorkspaceId)
  }, [prefillWorkspaceId])
  useEffect(() => {
    if (createdMatterRef !== null || state.kind !== 'read') return
    const matterList = state.matterList
    if (matterList?.state !== 'read' || linkMatterRef !== '') return
    const candidates = matterList.items.filter((item) => item.lifecycle === 'active' && item.matterRef !== null
      && item.matterRef !== '' && item.matterRef.trim() === item.matterRef)
    if (candidates.length === 1) setLinkMatterRef(candidates[0]!.matterRef!)
  }, [state, linkMatterRef, createdMatterRef])
  // P1-T21: every hook in this component must run on every render. The read-state fields are
  // therefore read before the early returns, so the auto-bind effect below stays unconditional.
  const read = state.kind === 'read' ? state : undefined
  const { matterList, matterAdmin, matterLinks, workspaces, activeContext } = read ?? {}
  // P1-T3: immediately after creation, bind the one available workspace automatically. With zero
  // or several workspaces the choice is the user's; the row is prefilled and the note says why.
  useEffect(() => {
    const created = createdMatterRef
    if (created === null || autoSetup.current.has(created)) return
    if (activeContext?.state === 'active') {
      autoSetup.current.add(created)
      if (activeContext.matterId === created) {
        setCreatedMatterRef(null)
        setLinkNote('执行环境已就绪：默认工作区已绑定，事项已选为当前上下文。')
      }
      return
    }
    if (workspaces?.state !== 'read' || activeContext?.state !== 'inactive') return
    if (workspaces.entries.length !== 1) {
      setLinkMatterRef(created)
      setLinkNote(workspaces.entries.length === 0
        ? '事项已创建：当前没有可用工作区。先到「工作区」页接入一个工作区，再回到这里完成关联。'
        : '事项已创建：选择一个工作区，然后点击“关联、设为默认并选择事项”。')
      return
    }
    autoSetup.current.add(created)
    const workspaceRef = workspaces.entries[0]!.workspaceId
    setLinkMatterRef(created)
    setLinkWorkspaceRef(workspaceRef)
    void linkAndSelect(created, workspaceRef).then((ok) => { if (ok) setCreatedMatterRef(null) })
  }, [createdMatterRef, workspaces, activeContext, linkBusy])
  if (read === undefined) return null
  if (matterList === undefined && matterAdmin === undefined && matterLinks?.state !== 'unavailable') return null
  const linkCandidates = matterList?.state === 'read'
    ? matterList.items.filter((item) => item.lifecycle === 'active' && item.matterRef !== null
      && item.matterRef !== '' && item.matterRef.trim() === item.matterRef)
    : []
  const workspaceCandidates = workspaces?.state === 'read'
    ? workspaces.order.flatMap((id) => workspaces.entries.filter((entry) => entry.workspaceId === id))
    : []
  const canLink = activeContext?.state === 'inactive'
    && linkCandidates.some((item) => item.matterRef === linkMatterRef)
    && workspaceCandidates.some((entry) => entry.workspaceId === linkWorkspaceRef)
  const runBatchAdmin = (action: () => Promise<MatterAdminActionResult>, done: string): void => {
    if (batchBusy) return
    setBatchBusy(true)
    void action().then((result) => {
      setBatchNote(result.ok ? done : describeControlRefusal(result.code) ?? explainRefusal('未受理', result.code ?? 'unknown'))
      setBatchBusy(false)
      if (result.ok) setBatchTargets([])
      refresh?.()
    })
  }
  const selectMatter = (matterId: string, expectedContextGeneration: number): void => {
    if (selectingMatter !== null) return
    setSelectingMatter(matterId)
    setSelectionNote('')
    void selectDesktopMatter(matterId, expectedContextGeneration).then((result) => {
      setSelectingMatter(null)
      if (result.state === 'selected') refresh?.()
      else setSelectionNote(describeControlRefusal(result.code) ?? explainRefusal('事项选择未完成', result.code))
    })
  }
  // P1-T3: one action binds the matter to a workspace, marks that link default and selects the
  // matter as the active context. Automatic handoff after creation reuses exactly this path.
  const linkAndSelect = async (matterRef: string, workspaceRef: string): Promise<boolean> => {
    if (linkBusy || (activeContext?.state !== 'inactive' && activeContext?.state !== 'active')) return false
    const expectedContextGeneration = activeContext.contextGeneration
    setLinkBusy(true)
    setLinkNote('')
    try {
      const linked = await postDesktopMatterLink('link', matterRef, workspaceRef)
      if (!linked.ok) { setLinkNote(describeControlRefusal(linked.code) ?? explainRefusal('事项关联未完成', linked.code, '；可重试。')); return false }
      const defaulted = await postDesktopMatterLink('set-default', matterRef, workspaceRef)
      if (!defaulted.ok) { setLinkNote(describeControlRefusal(defaulted.code) ?? explainRefusal('默认工作区未设置', defaulted.code, '；可重试。')); return false }
      const selected = await selectDesktopMatter(matterRef, expectedContextGeneration)
      if (selected.state !== 'selected') { setLinkNote(describeControlRefusal(selected.code) ?? explainRefusal('事项选择未完成', selected.code, '；可重试。')); return false }
      setLinkNote('执行环境已就绪：默认工作区已绑定，事项已选为当前上下文。')
      refresh?.()
      return true
    } finally {
      setLinkBusy(false)
    }
  }
  const linkAndSelectMatter = (): void => {
    if (!canLink) return
    void linkAndSelect(linkMatterRef, linkWorkspaceRef)
  }
  // ADR-0491 D5 follow-up (2026-11-16): 关联是事项的属性，开始动作长在事项行上。行内只暴露
  // 意图（设为当前 / 设为默认并开始 / 关联并开始 / 开始）；三步写路径仍是
  // link→set-default→select，由 linkAndSelect 一个函数承载。解除关联、清除默认与改绑收进
  // 折叠的「工作区关联管理」，不再与主路径抢视觉权重。
  const matterStartAction = (item: DesktopMatterListItem): ReactNode => {
    const matterRef = item.matterRef
    if (item.lifecycle !== 'active' || matterRef === null || matterRef === '' || matterRef.trim() !== matterRef) return null
    if (activeContext?.state === 'active' && activeContext.matterId === matterRef) {
      return <button type="button" className="text-button" disabled aria-label={`当前事项 ${item.title}`}>当前事项</button>
    }
    const generation = activeContext !== undefined && activeContext.state !== 'unavailable' ? activeContext.contextGeneration : null
    const busy = selectingMatter !== null || linkBusy
    const linksRead = matterLinks?.state === 'read'
    const rowLinks = linksRead ? matterLinks.links.filter(link => link.matterRef === matterRef) : []
    const rowLink = rowLinks.find(link => link.isDefault) ?? rowLinks[0]
    const canAct = generation !== null && !busy
    // 未关联且工作区不止一个：行内先选工作区再开始；其余情形一个按钮表达意图。
    if (linksRead && rowLink === undefined && workspaces?.state === 'read' && workspaces.entries.length > 1) {
      const picked = rowWorkspacePicks[matterRef] ?? ''
      const pickValid = workspaceCandidates.some(entry => entry.workspaceId === picked)
      return <>
        <select className="matter-row-ws-pick" aria-label={`为 ${item.title} 选择工作区`} value={picked}
          disabled={!canAct}
          onChange={event => setRowWorkspacePicks(current => ({ ...current, [matterRef]: event.currentTarget.value }))}>
          <option value="">选择工作区</option>
          {workspaceCandidates.map(entry => <option key={entry.workspaceId} value={entry.workspaceId}>{entry.title}</option>)}
        </select>
        <button type="button" className="text-button" disabled={!canAct || !pickValid} aria-label={`开始 ${item.title}`}
          onClick={() => {
            if (!pickValid) return
            void linkAndSelect(matterRef, picked).then((ok) => {
              if (ok) setRowWorkspacePicks(current => { const next = { ...current }; delete next[matterRef]; return next })
            })
          }}>开始</button>
      </>
    }
    let label = '选择事项'
    let onClick: (() => void) | undefined
    let disabled = true
    let hint: string | undefined
    if (generation !== null && !busy && linksRead) {
      if (rowLink?.isDefault === true) { label = '设为当前'; onClick = () => selectMatter(matterRef, generation); disabled = false }
      else if (rowLink !== undefined) { label = '设为默认并开始'; onClick = () => { void linkAndSelect(matterRef, rowLink.workspaceRef) }; disabled = false }
      else if (workspaces?.state === 'read' && workspaces.entries.length === 1) {
        label = '关联并开始'; onClick = () => { void linkAndSelect(matterRef, workspaces.entries[0]!.workspaceId) }; disabled = false
      } else if (workspaces?.state === 'read' && workspaces.entries.length === 0) { label = '关联并开始'; hint = '先到上方接入一个工作区' }
      else { label = '关联并开始' }
    }
    return <button type="button" className="text-button" disabled={disabled} {...(hint === undefined ? {} : { title: hint })}
      aria-label={`${label} ${item.title}`} onClick={onClick}>{label}</button>
  }
  return <section className="matter-section" aria-label="事项">
    <h2>事项</h2>
    {matterLinks !== undefined && matterLinks.state !== 'read'
      ? <p className="workspace-note" role="status" data-reason={matterLinks.code ?? 'matter-links-unavailable'}>事项与工作区的关联暂时读不出来。</p>
      : null}
    {matterList !== undefined && (matterList.state !== 'read'
      ? <StatePanel tone="unavailable" icon="refresh" reason={matterList.code ?? 'matter-list-unavailable'}
        {...describeRosterUnavailable(matterList.code)}
        {...(refresh === undefined ? {} : { primary: { label: '重试', ariaLabel: '重新读取事项列表', onClick: refresh } })} />
      : <div className="matter-roster" aria-label="事项名册">
        <p className="control-note matter-partition-links" role="status">
          按状态查看事项：
          <button type="button" className="text-button" onClick={() => onNavigate?.('收件')}>收件</button>
          <button type="button" className="text-button" onClick={() => onNavigate?.('进行中')}>进行中</button>
          <button type="button" className="text-button" onClick={() => onNavigate?.('成果')}>成果</button>
        </p>
        {matterList.items.length === 0
          ? <div className="workspace-note" role="status">
            <span>当前没有事项。</span>
            <button type="button" className="text-button" aria-label="新建事项"
              disabled={refresh === undefined} onClick={() => setNewMatterOpen(true)}>＋ 新建事项</button>
          </div>
          : <div className="workspace-note" role="status">
            {/* Once a matter exists the roster branch used to carry no creation entry, so the
                only reachable creation path was the empty roster: a user with one matter could
                never make a second one. The entry stays a sibling of the list, not a list item. */}
            <button type="button" className="text-button" aria-label="新建事项"
              disabled={refresh === undefined} onClick={() => setNewMatterOpen(true)}>＋ 新建事项</button>
            {activeContext?.state === 'active' && onEnterSession !== undefined
              ? <button type="button" className="text-button" aria-label="进入当前事项会话"
                onClick={onEnterSession}>进入当前事项会话</button>
              : null}
          </div>}
        {matterList.items.length === 0
          ? null
          : <ul className="workspace-list" aria-label="事项列表">{matterList.items.map(item => <li key={item.itemId} className="matter-row" data-matter-partition={item.partition}>
            <strong>{item.title}</strong>
            <span className="control-item-badge">{item.partition === 'action' ? '待我处理' : item.partition === 'in-progress' ? '进行中' : '验收'}</span>
            {item.lifecycle === 'archived' ? <span className="control-item-badge">已归档</span> : null}
            {item.workspaceTitle !== null && item.workspaceTitle !== ''
              ? <small className="matter-row-workspace">{`工作区 ${item.workspaceTitle}`}</small>
              : null}
            {item.triggers.length > 0
              ? <small>{`触发：${item.triggers.map(trigger => MATTER_TRIGGER_LABEL[trigger.kind] + (trigger.count === null ? '' : `×${String(trigger.count)}`)).join(' · ')}`}</small>
              : null}
            {matterStartAction(item)}
          </li>)}</ul>}
        {selectionNote !== '' ? <p className="workspace-note" role="status">{selectionNote}</p> : null}
        {linkNote !== '' ? <p className="workspace-note" role="status">{linkNote}</p> : null}
        {(activeContext?.state === 'inactive' || (activeContext?.state === 'active' && linkCandidates.length > 0))
          ? <details className="matter-admin-details">
            <summary>工作区关联管理</summary>
            <div className="matter-admin-actions" aria-label="事项关联与选择">
          <label className="workspace-create-field">事项
            <select aria-label="关联事项" value={linkMatterRef} disabled={linkBusy || selectingMatter !== null}
              onChange={event => setLinkMatterRef(event.currentTarget.value)}>
              <option value="">选择事项</option>
              {linkCandidates.map(item => <option key={item.itemId} value={item.matterRef!}>{item.title}</option>)}
            </select>
          </label>
          <label className="workspace-create-field">工作区
            <select aria-label="关联工作区" value={linkWorkspaceRef} disabled={linkBusy || selectingMatter !== null}
              onChange={event => setLinkWorkspaceRef(event.currentTarget.value)}>
              <option value="">选择工作区</option>
              {workspaceCandidates.map(entry => <option key={entry.workspaceId} value={entry.workspaceId}>{entry.title}</option>)}
            </select>
          </label>
          <button type="button" className="text-button" aria-label="关联并选择事项"
            disabled={!canLink || linkBusy || selectingMatter !== null} onClick={linkAndSelectMatter}>关联、设为默认并选择</button>
          <button type="button" className="text-button" aria-label="解除事项工作区关联"
            disabled={!canLink || linkBusy || selectingMatter !== null}
            onClick={() => {
              if (!canLink || linkBusy) return
              setLinkBusy(true); setLinkNote('')
              void postDesktopMatterLink('unlink', linkMatterRef, linkWorkspaceRef).then((res) => {
                setLinkBusy(false)
                if (res.ok) { setLinkNote('已解除该事项与工作区的关联。'); refresh?.() }
                else setLinkNote(explainRefusal('解除关联未完成', res.code))
              })
            }}>解除关联</button>
          <button type="button" className="text-button" aria-label="清除事项默认工作区"
            disabled={linkMatterRef === '' || linkBusy || selectingMatter !== null}
            onClick={() => {
              if (linkMatterRef === '' || linkBusy) return
              setLinkBusy(true); setLinkNote('')
              void postDesktopMatterLink('set-default', linkMatterRef, null).then((res) => {
                setLinkBusy(false)
                if (res.ok) { setLinkNote('已清除该事项的默认工作区。'); refresh?.() }
                else setLinkNote(explainRefusal('清除默认工作区未完成', res.code))
              })
            }}>清除默认</button>
            {workspaces?.state !== 'read' || matterLinks?.state !== 'read'
              ? <p className="workspace-note" role="status">工作区或关联暂时读不出来，现在不能设置默认工作区。</p>
              : null}
            </div>
          </details> : null}
      </div>)}
    {newMatterOpen
      ? <NewMatterPanel
        onCreated={(matterRef) => { setNewMatterOpen(false); setCreatedMatterRef(matterRef); refresh?.() }}
        onCancel={() => setNewMatterOpen(false)} />
      : null}
    {matterAdmin !== undefined && (matterAdmin.state !== 'read'
      ? <p className="workspace-note" role="status">已归档的事项暂时读不出来，这不代表没有归档记录。</p>
      : <details className="matter-drawer matter-admin-drawer">
        <summary>事项管理</summary>
        <div className="matter-admin-card" aria-label="事项管理读回">
          {matterAdmin.entries.length === 0 ? null : <ul className="workspace-list" aria-label="已归档事项">
            {matterAdmin.entries.map(entry => <li key={entry.matterRef} className="matter-row">
              <strong>{entry.matterRef}</strong>
              <span className="control-item-badge">{entry.ground === 'completed' ? '已完成归档' : '已停止归档'}</span>
              <small>{entry.archivedAt}</small>
              {refresh !== undefined
                ? <button type="button" className="text-button" aria-label={`恢复已归档事项 ${entry.matterRef}`} disabled={batchBusy}
                  onClick={() => runBatchAdmin(() => restoreDesktopMatter(entry.matterRef), `已提交恢复 ${entry.matterRef}（以服务回读为准）。`)}>恢复此项</button>
                : null}
            </li>)}</ul>}
          {refresh !== undefined && (linkCandidates.length > 0 || matterAdmin.entries.length > 0)
            ? <div className="matter-admin-actions" aria-label="事项批量管理">
              <ul className="workspace-list" aria-label="批量候选事项">
                {[
                  ...linkCandidates.map((c) => ({ ref: c.matterRef!, label: `${c.title}（活动）` })),
                  ...matterAdmin.entries.map((e) => ({ ref: e.matterRef, label: `${e.matterRef}（已归档）` })),
                ].map((item) => {
                  const picked = batchTargets.includes(item.ref)
                  return <li key={item.ref} className="matter-row">
                    <button type="button" className="text-button" aria-label={`${picked ? '取消勾选批量事项' : '勾选批量事项'} ${item.ref}`}
                      aria-pressed={picked} disabled={batchBusy}
                      onClick={() => setBatchTargets(picked ? batchTargets.filter((r) => r !== item.ref) : [...batchTargets, item.ref].slice(0, 32))}>
                      {picked ? `已选：${item.label}` : item.label}
                    </button>
                  </li>
                })}
              </ul>
              <label className="control-note">归档依据
                <select aria-label="批量归档依据" value={batchGround} disabled={batchBusy}
                  onChange={(event) => setBatchGround(event.currentTarget.value === 'stopped' ? 'stopped' : 'completed')}>
                  <option value="completed">已完成</option><option value="stopped">已停止</option></select>
              </label>
              <button type="button" className="text-button" aria-label="批量归档所选事项"
                disabled={batchBusy || batchTargets.length === 0}
                onClick={() => runBatchAdmin(() => batchDesktopMatters('archive', batchTargets, batchGround), `批量归档（${batchGround === 'completed' ? '已完成' : '已停止'}）已提交。`)}>归档所选</button>
              <button type="button" className="text-button" aria-label="批量恢复所选事项"
                disabled={batchBusy || batchTargets.length === 0}
                onClick={() => runBatchAdmin(() => batchDesktopMatters('restore', batchTargets), '批量恢复已提交（以服务回读为准）。')}>恢复所选</button>
              {batchNote !== '' ? <p className="workspace-note" role="status">{batchNote}</p> : null}
            </div>
            : null}
          {matterAdmin.rename === null ? null
            : <p className="control-note">{`最近重命名：${matterAdmin.rename.requested} → ${matterAdmin.rename.effective}（以服务回读为准）`}</p>}
          {matterAdmin.batch === null ? null
            : <p className="control-note">{`最近批量（${matterAdmin.batch.operation === 'archive' ? '归档' : '恢复'}）：共 ${String(matterAdmin.batch.rows.length)} · 受理 ${String(matterAdmin.batch.okCount)} / 拒绝 ${String(matterAdmin.batch.refusedCount)}`}</p>}
          {matterAdmin.trail.length === 0 ? null : <ul className="workspace-list" aria-label="事项管理轨迹">
            {matterAdmin.trail.slice(-6).map((record, index) => <li key={index} className="matter-row">
              <small>{`${record.at} · ${record.action === 'archive' ? '归档' : '恢复'} ${record.matterRef}`}</small>
            </li>)}</ul>}
          {currentMatterRef !== undefined && refresh !== undefined
            ? <MatterAdminActions matterRef={currentMatterRef}
              archived={matterAdmin.entries.some(entry => entry.matterRef === currentMatterRef)}
              refresh={refresh} />
            : null}
          <p className="control-note" role="status">{MATTER_ADMIN_NOTE}</p>
        </div>
      </details>)}
  </section>
}

export function WorkspacePage({ state, retry, refreshNow, navigate, initialPrefillWorkspaceId }: {
  readonly state: DesktopReadState
  readonly retry: () => void
  /** Background refresh: the draft section must not unmount on a cancel answer. */
  readonly refreshNow?: () => void
  readonly navigate: (page: any, pane?: 'appearance' | 'models') => void
  /** P1 follow-up: a workspace chip on the home page deep-links here with that id pre-selected. */
  readonly initialPrefillWorkspaceId?: string
}): ReactNode {
  const [adoptBusy, setAdoptBusy] = useState(false)
  // Workspace mutations. A settled answer changes the row; anything else leaves the list alone
  // and pulls a fresh read first — a delete that timed out may still have landed.
  const [mutating, setMutating] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [rulesFor, setRulesFor] = useState<string | null>(null)
  const [renameText, setRenameText] = useState('')
  const [mutateNote, setMutateNote] = useState('')
  const [adoptNotice, setAdoptNotice] = useState('')
  const [prefillWorkspaceId, setPrefillWorkspaceId] = useState<string | undefined>(initialPrefillWorkspaceId)
  // Loop-Q R12 line A: the create form's draft state lives here — above the read-branch render —
  // so a retry()'s transient loading read never discards what the user already picked.
  // R3: `workspaceId` is the save target; the pickers stay a draft until the save action posts them.
  const [createDir, setCreateDir] = useState<{ readonly workspaceId: string; readonly title: string; readonly path: string } | null>(null)
  const [createIcon, setCreateIcon] = useState<string>(CREATE_ICON_OPTIONS[0])
  const [createColor, setCreateColor] = useState<string>(CREATE_COLOR_OPTIONS[0])
  const [createDescription, setCreateDescription] = useState('')
  const [createNote, setCreateNote] = useState('')
  const [createBusy, setCreateBusy] = useState(false)
  const [metaSaving, setMetaSaving] = useState(false)
  const [metaNote, setMetaNote] = useState('')
  /**
   * Rename one workspace registration.
   *
   * Nothing happens to the row until the service answers `settled`: the mutation's own snapshot
   * is the most recent write, not a receipt for this call, so a refusal or a timeout must leave
   * the list exactly as it was and re-read rather than guess.
   */
  const renameWorkspace = async (entry: { readonly workspaceId: string; readonly title: string }) => {
    const title = renameText.trim()
    if (title === '' || mutating !== null) return
    setMutating(entry.workspaceId); setMutateNote('')
    try {
      const outcome = await mutateDesktopWorkspace({ kind: 'rename', workspaceId: entry.workspaceId, title })
      if (outcome.state === 'settled') {
        setMutateNote(`已重命名为「${title}」，列表以下一次读取为准。`)
        setRenaming(null); ;(refreshNow ?? retry)()
      } else if (outcome.state === 'unknown') {
        setMutateNote('改名未完成（网络或超时）——列表保持原样，正在重新读取。')
        ;(refreshNow ?? retry)()
      } else {
        setMutateNote(outcome.code === 'persistence-unavailable' ? (describeControlRefusal(outcome.code) ?? explainRefusal('改名被拒绝', outcome.code, '——列表未改变。')) : explainRefusal('改名被拒绝', outcome.code, '——列表未改变。'))
      }
    } finally { setMutating(null) }
  }
  /**
   * Remove one workspace *registration*. The copy is deliberate: the base keeps the directory
   * and its logs, so this may never read as "deleted the folder".
   */
  const removeWorkspace = async (entry: { readonly workspaceId: string; readonly title: string }) => {
    if (mutating !== null) return
    setMutating(entry.workspaceId); setMutateNote('')
    try {
      const outcome = await mutateDesktopWorkspace({ kind: 'delete', workspaceId: entry.workspaceId })
      if (outcome.state === 'settled') {
        setMutateNote(`已移除工作区「${entry.title}」；磁盘上的目录与其中的文件没有被删除，需要时可在本页重新接入同一目录。`)
        retry()
      } else if (outcome.state === 'unknown') {
        setMutateNote('移除工作区未完成（网络或超时）——列表保持原样，正在重新读取。')
        ;(refreshNow ?? retry)()
      } else {
        setMutateNote(outcome.code === 'persistence-unavailable' ? (describeControlRefusal(outcome.code) ?? explainRefusal('移除工作区被拒绝', outcome.code, '——列表未改变。')) : explainRefusal('移除工作区被拒绝', outcome.code, '——列表未改变。'))
      }
    } finally { setMutating(null) }
  }
  const reorderWorkspace = async (workspaceId: string, beforeWorkspaceId: string | null) => {
    if (mutating !== null) return
    setMutating(workspaceId); setMutateNote('')
    try {
      const outcome = await mutateDesktopWorkspace({ kind: 'reorder', workspaceId, beforeWorkspaceId })
      if (outcome.state === 'settled') {
        setMutateNote('已调整工作区顺序；列表以下一次读取为准。')
        retry()
      } else if (outcome.state === 'unknown') {
        setMutateNote('排序未完成（网络或超时）——列表保持原样，正在重新读取。')
        ;(refreshNow ?? retry)()
      } else {
        setMutateNote(outcome.code === 'persistence-unavailable' ? (describeControlRefusal(outcome.code) ?? explainRefusal('排序被拒绝', outcome.code, '——列表未改变。')) : explainRefusal('排序被拒绝', outcome.code, '——列表未改变。'))
      }
    } finally { setMutating(null) }
  }
  const startAdopt = () => {
    if (adoptBusy) return
    setAdoptBusy(true)
    void adoptDesktopWorkspace().then(outcome => {
      setAdoptBusy(false)
      if (outcome.state === 'refused') setAdoptNotice(outcome.code === 'persistence-unavailable' ? (describeControlRefusal(outcome.code) ?? explainRefusal('本次未接入', outcome.code, '，没有创建或绑定任何工作区。')) : explainRefusal('本次未接入', outcome.code, '，没有创建或绑定任何工作区。'))
      else if (outcome.state === 'cancelled') setAdoptNotice('已取消目录选择；没有创建或绑定任何工作区。')
      else {
        setAdoptNotice(`已接入工作区 ${outcome.title}。`)
        // P1 follow-up: the adopted workspace is immediately pre-selected in the link select,
        // so the next click binds it instead of the user re-picking it from the dropdown.
        setPrefillWorkspaceId(outcome.workspaceId)
        ;(refreshNow ?? retry)()
      }
    })
  }
  /** R3: make one registration the save target and echo whatever metadata main already read back. */
  const selectWorkspaceInfo = (entry: { readonly workspaceId: string; readonly title: string; readonly path: string; readonly icon?: string; readonly color?: string; readonly description?: string }): void => {
    setCreateDir({ workspaceId: entry.workspaceId, title: entry.title, path: entry.path })
    setCreateIcon(entry.icon ?? CREATE_ICON_OPTIONS[0])
    setCreateColor(entry.color ?? CREATE_COLOR_OPTIONS[0])
    setCreateDescription(entry.description ?? '')
    setMetaNote('')
  }
  /** R3: the one explicit meta write. A blank description is omitted — the store keeps the saved value. */
  const saveWorkspaceInfo = async (): Promise<void> => {
    const target = createDir
    if (target === null || metaSaving) return
    const description = createDescription.trim()
    setMetaSaving(true)
    setMetaNote('')
    try {
      const outcome = await mutateDesktopWorkspace({
        kind: 'meta',
        workspaceId: target.workspaceId,
        meta: { icon: createIcon, color: createColor, ...(description === '' ? {} : { description }) },
      })
      if (outcome.state === 'settled' && outcome.mutation.kind === 'meta') {
        const saved = outcome.mutation.meta
        // Echo the merged record: a cleared field the store kept (patch semantics) shows its real value.
        setCreateIcon(saved.icon ?? createIcon)
        setCreateColor(saved.color ?? createColor)
        setCreateDescription(saved.description ?? '')
        setMetaNote(`已保存到本机：图标「${saved.icon ?? createIcon}」、颜色「${saved.color ?? createColor}」。`)
        ;(refreshNow ?? retry)()
      } else if (outcome.state === 'refused') {
        setMetaNote(outcome.code === 'persistence-unavailable'
          ? (describeControlRefusal(outcome.code) ?? explainRefusal('保存工作区信息被拒绝', outcome.code))
          : explainRefusal('保存工作区信息被拒绝', outcome.code))
      } else if (outcome.state === 'unknown') {
        setMetaNote('保存工作区信息未完成（网络或超时）——列表保持原样，正在重新读取。')
        ;(refreshNow ?? retry)()
      } else {
        // A settled answer about another verb is not a receipt for this call.
        setMetaNote('保存工作区信息未获确认；正在重新读取。')
        ;(refreshNow ?? retry)()
      }
    } finally { setMetaSaving(false) }
  }
  const pickCreateFolder = () => {
    if (createBusy) return
    setCreateBusy(true)
    void adoptDesktopWorkspace().then(outcome => {
      setCreateBusy(false)
      if (outcome.state === 'refused') setCreateNote(outcome.code === 'persistence-unavailable' ? (describeControlRefusal(outcome.code) ?? explainRefusal('本次未接入', outcome.code, '，没有创建或绑定任何工作区。')) : explainRefusal('本次未接入', outcome.code, '，没有创建或绑定任何工作区。'))
      else if (outcome.state === 'cancelled') setCreateNote('已取消目录选择；没有创建或绑定任何工作区。')
      else {
        selectWorkspaceInfo({ workspaceId: outcome.workspaceId, title: outcome.title, path: outcome.path })
        setCreateNote(`已接入工作区 ${outcome.title}。`)
        ;(refreshNow ?? retry)()
      }
    })
  }
  const canPrefill = state.kind === 'read' && state.activeContext?.state === 'inactive'
  let body: ReactNode
  if (state.kind === 'read') {
    const list = state.workspaces
    if (list !== undefined && list.state === 'read') {
      const byId = new Map(list.entries.map(entry => [entry.workspaceId, entry]))
      const rows = list.order.map(id => byId.get(id)).filter(entry => entry !== undefined)
      body = rows.length === 0
        ? <StatePanel tone="empty" icon="folder" title="暂无已接入工作区"
          detail="用右上角的「接入工作区」选择一个文件夹。" />
        : <ul className="workspace-list" aria-label="已接入工作区列表">
          {rows.map((entry, idx) => <li key={entry.workspaceId} className="workspace-entry"
            {...(canPrefill
              ? {
                role: 'button',
                tabIndex: 0,
                'aria-label': `关联工作区 ${entry.title}`,
                onClick: () => { setPrefillWorkspaceId(entry.workspaceId); selectWorkspaceInfo(entry) },
                onKeyDown: (event: KeyboardEvent<HTMLLIElement>) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    setPrefillWorkspaceId(entry.workspaceId)
                    selectWorkspaceInfo(entry)
                  }
                },
              }
              : {})}>
            <span className="workspace-entry-mark" aria-hidden="true"
              {...(entry.icon === undefined ? {} : { 'data-icon': entry.icon })}
              {...(workspaceTone(entry.color) === undefined ? {} : { 'data-tone': workspaceTone(entry.color) })}>
              <Icon name={workspaceGlyph(entry.icon)} size={15} /></span>
            <strong title={entry.path}>{entry.title}</strong>
            <small>{[`会话数 ${entry.sessionCount}`, entry.description ?? ''].filter((part) => part !== '').join(' · ')}</small>
            {idx > 0
              ? <button type="button" className="text-button" aria-label={`上移工作区 ${entry.title}`}
                disabled={mutating !== null}
                onClick={(e) => { e.stopPropagation(); void reorderWorkspace(entry.workspaceId, rows[idx - 1]!.workspaceId) }}>上移</button>
              : null}
            {idx < rows.length - 1
              ? <button type="button" className="text-button" aria-label={`下移工作区 ${entry.title}`}
                disabled={mutating !== null}
                onClick={(e) => { e.stopPropagation(); void reorderWorkspace(entry.workspaceId, rows[idx + 2]?.workspaceId ?? null) }}>下移</button>
              : null}
            <button type="button" className="text-button" aria-label={`重命名工作区 ${entry.title}`}
              disabled={mutating !== null} onClick={() => { setRemoving(null); setRenaming(entry.workspaceId); setRenameText(entry.title) }}>重命名</button>
            <button type="button" className="text-button" aria-label={`规则 ${entry.title}`}
              onClick={(e) => { e.stopPropagation(); setRulesFor(rulesFor === entry.workspaceId ? null : entry.workspaceId) }}>规则</button>
            <button type="button" className="text-button danger-button" aria-label={`移除工作区 ${entry.title}`}
              disabled={mutating !== null} onClick={() => { setRenaming(null); setRemoving(entry.workspaceId) }}>移除工作区</button>
            {removing === entry.workspaceId
              ? <WorkspaceRemoveConfirm entry={entry} busy={mutating !== null} onConfirm={() => { setRemoving(null); void removeWorkspace(entry) }} onCancel={() => setRemoving(null)} />
              : null}
            {renaming === entry.workspaceId
              ? <WorkspaceRenameEditor value={renameText} busy={mutating !== null} onChange={setRenameText} onSave={() => { void renameWorkspace(entry) }} onCancel={() => setRenaming(null)} />
              : null}
            {rulesFor === entry.workspaceId
              ? <WorkspaceRulesSection workspaceRef={entry.workspaceId} workspaceTitle={entry.title} />
              : null}
          </li>)}
        </ul>
    } else {
      body = <StatePanel tone="unavailable" icon="refresh" reason={list?.reason ?? 'unknown'} title="工作区列表暂时读不出来"
        detail="这不代表没有工作区，只是这次没读到。重试一次；如果一直这样，可以在「设置 › 帮助与诊断」导出诊断包。"
        primary={{ label: '重试', ariaLabel: '重新读取工作区列表', onClick: retry }} />
    }
  } else {
    const waiting = state.kind === 'blocked'
      ? '这次读取没有被受理，工作区列表暂不能显示。可以稍后重试。'
      : state.kind === 'loading'
        ? '正在读取工作区…'
        : '这次没读到，工作区列表暂不能显示。可以稍后重试。'
    body = <p className="workspace-note" role="status">{waiting}</p>
  }
  return <section className="workspace-page" aria-label="工作区">
    <div className="workspace-header">
      <div>
        <h1>工作区</h1>
        <p className="page-note workspace-lede">工作区是你接入 Sage 的本机文件夹，任务可以读取其中的资料。移除工作区只取消登记，文件夹和文件保留在磁盘上。</p>
      </div>
      <button className="primary-button" aria-label="接入工作区" disabled={adoptBusy} onClick={startAdopt}><Icon name="plus" size={13} />接入工作区</button>
    </div>
    {state.kind === 'read' && state.session !== undefined && state.session.lastTurnEnd === 'error'
      ? (() => {
        const failure = explainDesktopTurnFailure(state.session.replyError)
        return <p className="turn-failure-note" role="alert" data-workspace-turn-failure="named">
          <span className="turn-failure-label">{failure.label}</span>
          <span className="turn-failure-summary">{failure.summary}</span>
          {state.session.replyError?.code === 'MISSING_CREDENTIAL'
            ? <button type="button" className="text-button" aria-label="前往模型设置" onClick={() => navigate('账号与设置', 'models')}>前往模型设置</button>
            : null}
          <button type="button" className="text-button" aria-label="查看会话详情" onClick={() => navigate('新任务')}>查看会话详情</button>
        </p>
      })()
      : null}
    {adoptNotice !== '' && <p className="workspace-note workspace-adopt-note" role="status">{adoptNotice}</p>}
    <section className="workspace-block" aria-label="已接入的工作区">
      <h2>已接入的工作区</h2>
      {body}
      {mutateNote !== '' && <p className="workspace-note" role="status">{mutateNote}</p>}
    </section>
    {state.kind === 'read' && <section className="workspace-create" aria-label="新建工作区">
      <h2>图标、颜色与描述</h2>
      <p className="control-note">选择文件夹后立即接入工作区。图标、颜色和描述保存后显示在上方的列表里。</p>
      <div className="workspace-create-field" aria-label="源文件夹">
        {createDir === null
          ? <><span className="workspace-create-dir-empty">未选择文件夹</span>
            <button type="button" className="text-button" aria-label="选择文件夹" disabled={createBusy}
              onClick={pickCreateFolder}>选择文件夹</button>
            {state.workspaces?.state === 'read' && state.workspaces.entries.length > 0
              ? <button type="button" className="text-button" aria-label="使用已接入目录" disabled={createBusy}
                onClick={() => {
                  const first = state.workspaces!.entries[0]!
                  selectWorkspaceInfo(first)
                  setCreateNote(`已选用工作区 ${first.title}。`)
                }}>使用已接入目录</button>
              : null}</>
          : <p className="workspace-create-dir-row">
            <strong>{createDir.title}</strong><span className="workspace-create-primary" aria-label="主要">主要</span>
            <small>{createDir.path}</small>
          </p>}
      </div>
      <div className="workspace-create-field" role="group" aria-label="工作区图标">
        <span>图标</span>
        {CREATE_ICON_OPTIONS.map(option => <button key={option} type="button" aria-label={option}
          aria-pressed={createIcon === option} className={createIcon === option ? 'active' : ''}
          disabled={metaSaving} onClick={() => setCreateIcon(option)}>{option}</button>)}
      </div>
      <div className="workspace-create-field" role="group" aria-label="工作区颜色">
        <span>颜色</span>
        {CREATE_COLOR_OPTIONS.map(option => <button key={option} type="button" aria-label={option}
          aria-pressed={createColor === option} className={createColor === option ? 'active' : ''}
          disabled={metaSaving} onClick={() => setCreateColor(option)}>{option}</button>)}
      </div>
      <label className="workspace-create-field">描述
        <input type="text" aria-label="工作区描述" value={createDescription} maxLength={500}
          placeholder="留空则不修改已保存的描述" disabled={metaSaving}
          onChange={(event) => setCreateDescription(event.currentTarget.value)} />
      </label>
      {createDir !== null
        ? <div className="workspace-create-field" role="group" aria-label="保存工作区信息">
          <button type="button" className="text-button" aria-label="保存工作区信息"
            disabled={metaSaving} onClick={() => { void saveWorkspaceInfo() }}>保存工作区信息</button>
        </div>
        : null}
      {createNote !== '' && <p className="workspace-create-note" role="status">{createNote}</p>}
      {metaNote !== '' && <p className="workspace-create-note" role="status">{metaNote}</p>}
    </section>}
    <MatterSection state={state}
      {...(state.kind === 'read' && state.session !== undefined ? { currentMatterRef: state.session.context.matterRef } : {})}
      {...(prefillWorkspaceId !== undefined ? { prefillWorkspaceId } : {})}
      refresh={refreshNow ?? retry}
      onEnterSession={() => navigate('新任务')}
      onNavigate={(target) => navigate(target)} />
    <EditDraftsSection key={state.kind === 'read' && state.session !== undefined ? state.session.context.matterRef : 'none'}
      matterSelected={state.kind === 'read' && state.activeContext?.state === 'active'}
      {...(state.kind === 'read' && state.editDrafts !== undefined ? { slot: state.editDrafts } : {})}
      {...(refreshNow === undefined ? {} : { onChanged: refreshNow })} />
  </section>
}

