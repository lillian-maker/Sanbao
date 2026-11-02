import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { adoptDesktopWorkspace } from './adopt.js'
import { cancelDesktopDraft, postDesktopMatterLink, type DesktopDrafts } from './client.js'
import { EditDraftsSection } from './edit-drafts-view.js'
import { Icon } from './icons.js'
import { archiveDesktopMatter, batchDesktopMatters, renameDesktopMatter, restoreDesktopMatter, type MatterAdminActionResult } from './matter-admin-actions.js'
import { MatterGovernancePanel } from './matter-governance.js'
import { assignDesktopMatterGroup, createDesktopMatterGroup, removeDesktopMatterGroup, renameDesktopMatterGroup, type MatterGroupsActionResult } from './matter-groups-actions.js'
import { selectDesktopMatter } from './matter-selection.js'
import { NewMatterPanel, type NewMatterInitialDraft } from './new-matter.js'
import { describeControlRefusal } from './session-controls.js'
import type { DesktopReadState } from './session-controller.js'
import { mutateDesktopWorkspace } from './workspace-mutations.js'

// T03: the workspace page consumes the service's workspace-follow projection read. The list is
// rendered strictly in the service's own order; an order id without an entry is skipped, never
// filled with an invented row, and an empty list is a real empty state.
// T03-C: the adopt entry posts the real adopt route and reports its outcome verbatim in a local
// notice; an adopted result never inserts a local row — the list stays a pure projection of the
// last read, refreshed by the ordinary read cycle.
// Loop-Q R12 line A (QDR.P13.create.empty / QDR.P13.create.ready): the observed icon/colour
// option labels. Selection is a local draft fact only; nothing posts on selection.
const CREATE_ICON_OPTIONS = ['方格', '闪电', '星标'] as const
const CREATE_COLOR_OPTIONS = ['绿', '蓝', '橙'] as const

// ADR-0316 (R16/O04): the matter roster and the administration read-backs. Every write (archive/
// restore/batch/rename; groups' create/rename/remove/membership) rides a direct-provider-bypass
// violation route — this version carries ZERO action entries and says so in one named line per
// card (ADR-0315 D2 pure-shell posture); selection machinery lands with the admission batch.
const MATTER_TRIGGER_LABEL: Record<string, string> = {
  'attempt-unknown': '尝试结果未知', 'attempt-failed': '尝试失败', 'pending-inputs': '待继续输入',
}
const GROUP_TRAIL_LABEL: Record<string, string> = {
  create: '建立', rename: '改名', remove: '移除', 'add-members': '加入成员', 'remove-members': '移出成员',
}
// 2026-10-27: the sentence below said the batch and group write paths were not wired. That became
// false twice over — batch archive/restore returns 200 with per-row results, and the four group
// commands return created/renamed/batch/removed. Rename is the only one still refused, and for a
// different reason: the title's authority lives on the custody side (ADR-0227 D2), so the port
// answers matter-rename-unavailable. Saying "not wired" for all three hid that distinction.
const MATTER_ADMIN_NOTE = '归档、恢复、批量、重命名与分组均已接通；重命名经本机托管存储裁决并回读生效值。'
// QDR.O04: membership is wired now. The old sentence said it was not — that was false and had
// been false since Ticket 049 put `assign` on the route; only the client half was missing.
const GROUPS_UNWIRED_NOTE = '可在此建立、改名、移除分组，并把所选事项加入或移出。'

/** L1-A.2 (ADR-0320): the real action entries — rename / archive / restore for the CURRENT
 *  matter (the active context's matterRef), all riding the admitted route. The read-backs below
 *  refresh through the page's retry after every attempt; the note vocabulary is the shared
 *  protected-effect refusal copy. */
function MatterAdminActions({ matterRef, archived, refresh }: {
  readonly matterRef: string
  readonly archived: boolean
  readonly refresh: () => void
}): ReactNode {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [title, setTitle] = useState('')
  const run = (action: () => Promise<MatterAdminActionResult>, done: string): void => {
    if (busy) return
    setBusy(true)
    void action().then((result) => {
      setNote(result.ok ? done : describeControlRefusal(result.code) ?? `未受理（${result.code ?? 'unknown'}）。`)
      setBusy(false)
      refresh()
    })
  }
  return <div className="matter-admin-actions" aria-label="事项管理动作">
    <input type="text" aria-label="事项新名称" placeholder="新名称" value={title} disabled={busy}
      onChange={event => setTitle(event.currentTarget.value)} />
    <button type="button" className="text-button" aria-label="重命名当前事项"
      disabled={busy || title.trim() === ''}
      onClick={() => run(() => renameDesktopMatter(matterRef, title.trim()), '重命名已提交（以服务回读为准）。')}>重命名</button>
    {archived
      ? <button type="button" className="text-button" aria-label="恢复当前事项" disabled={busy}
        onClick={() => run(() => restoreDesktopMatter(matterRef), '恢复已提交（以服务回读为准）。')}>恢复</button>
      : <>
        <button type="button" className="text-button" aria-label="归档当前事项（已完成）" disabled={busy}
          onClick={() => run(() => archiveDesktopMatter(matterRef, 'completed'), '归档已提交（以服务回读为准）。')}>归档（已完成）</button>
        <button type="button" className="text-button" aria-label="归档当前事项（已停止）" disabled={busy}
          onClick={() => run(() => archiveDesktopMatter(matterRef, 'stopped'), '归档已提交（以服务回读为准）。')}>归档（已停止）</button>
      </>}
    {note !== '' && <p className="workspace-note" role="status">{note}</p>}
  </div>
}

/**
 * The device draft section: the drafts this machine holds, and the one legal cancel.
 *
 * What cancel does and does not do is the whole design of this block:
 *
 *   - it clears an *open, still-pending* creation attempt; the draft's content is untouched
 *   - it is not available for `dispatching` (already in flight), `unknown` (may have landed —
 *     ADR-0211 D5 forbids treating that as cancellable) or `failed`
 *   - a draft with no attempt has nothing to cancel, so no button is drawn rather than a button
 *     that answers a no-op
 *
 * `unavailable` from the admission is a refusal, never "cancelled": the outcome type keeps those
 * apart so this block cannot render one as the other.
 */
function DraftSection({ drafts, onChanged }: {
  readonly drafts?: DesktopDrafts
  /** Background refresh — a cancel answer must not unmount this section. */
  readonly onChanged?: () => void
}): ReactNode {
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [resumingDraft, setResumingDraft] = useState<NewMatterInitialDraft | null>(null)
  const cancel = async (draftId: string) => {
    if (busy !== null) return
    setBusy(draftId); setNote('')
    try {
      const outcome = await cancelDesktopDraft(draftId)
      if (outcome.kind === 'answered') {
        setNote('已取消这次未提交的创建请求；草稿内容没有被删除。')
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setNote('取消未完成（网络或超时）——不要重复点击，先重新读取状态。')
      } else {
        setNote(`取消被拒绝（${outcome.code}）——草稿与请求都保持原样。`)
      }
    } finally { setBusy(null) }
  }
  if (drafts === undefined) {
    return <section className="draft-section" aria-label="设备草案">
      <h2>设备草案</h2>
      <p className="workspace-note" role="status">草案尚未读取——不据此断言没有草案。</p>
    </section>
  }
  if (drafts.state === 'unavailable') {
    return <section className="draft-section" aria-label="设备草案">
      <h2>设备草案</h2>
      <p className="workspace-note" role="status">{`草案读取不可用${drafts.code === null ? '' : `（${drafts.code}）`}——不据此断言没有草案。`}</p>
    </section>
  }
  return <section className="draft-section" aria-label="设备草案">
    <h2>设备草案</h2>
    {drafts.state === 'locked'
      ? <p className="workspace-note" role="status">设备草案已锁定（请先登录以读取这台设备的草案）。</p>
      : drafts.drafts.length === 0
      ? <p className="workspace-note" role="status">这台设备还没有草案。</p>
      : <ul className="draft-list" aria-label="草案列表">
        {drafts.drafts.map((draft) => <li key={draft.draftId} className="draft-row" data-draft-attempt={draft.attempt?.state ?? 'none'}>
          <strong>{draft.goal === '' ? '（未填写目标）' : draft.goal}</strong>
          <span className="draft-status">{draft.status === 'converted' ? '已转为事项' : draft.complete ? '可编辑：没有未提交的创建请求' : '可编辑：内容未填完'}</span>
          {draft.attempt === null
            ? null
            : <span className="draft-attempt">{({ pending: '创建请求待确认', dispatching: '创建请求派发中', unknown: '创建结果未知（可能已生效）', failed: '创建失败' } as const)[draft.attempt.state]}</span>}
          {/* Only a `pending` attempt is cancellable; `unknown` may already have landed. */}
          {draft.attempt?.state === 'pending'
            ? <button type="button" className="text-button" aria-label={`取消未提交的确认 ${draft.draftId}`}
              disabled={busy !== null} onClick={() => { void cancel(draft.draftId) }}>
              {busy === draft.draftId ? '取消中…' : '取消未提交的确认'}
            </button>
            : null}
          {draft.status === 'editing' && draft.attempt?.state !== 'dispatching' && draft.attempt?.state !== 'unknown'
            ? <button type="button" className="text-button" aria-label={`继续编辑草案 ${draft.draftId}`}
              disabled={busy !== null}
              onClick={() => setResumingDraft({
                draftId: draft.draftId,
                goal: draft.goal,
                ...(draft.deliverable === undefined ? {} : { deliverable: draft.deliverable }),
                ...(draft.responsibility === undefined ? {} : { responsibility: draft.responsibility }),
                ...(draft.projectRef === undefined ? {} : { projectRef: draft.projectRef }),
              })}>继续编辑</button>
            : null}
        </li>)}
      </ul>}
    {resumingDraft !== null
      ? <NewMatterPanel
        initialDraft={resumingDraft}
        onCreated={() => { setResumingDraft(null); onChanged?.() }}
        onCancel={() => setResumingDraft(null)} />
      : null}
    {note !== '' ? <p className="workspace-note" role="status">{note}</p> : null}
  </section>
}

export function MatterSection({ state, currentMatterRef, refresh, prefillWorkspaceId, onEnterSession }: {
  readonly state: DesktopReadState
  readonly currentMatterRef?: string
  readonly refresh?: () => void
  readonly prefillWorkspaceId?: string
  readonly onEnterSession?: () => void
}): ReactNode {
  // L1-B (ADR-0321): the group command entries — create / rename / remove. Membership stays a
  // named follow-up (its selection state lands with its own batch).
  const [groupsBusy, setGroupsBusy] = useState(false)
  const [groupsNote, setGroupsNote] = useState('')
  const [selectingMatter, setSelectingMatter] = useState<string | null>(null)
  const [selectionNote, setSelectionNote] = useState('')
  const [linkMatterRef, setLinkMatterRef] = useState('')
  const [linkWorkspaceRef, setLinkWorkspaceRef] = useState('')
  const [linkBusy, setLinkBusy] = useState(false)
  const [linkNote, setLinkNote] = useState('')
  const [newGroupName, setNewGroupName] = useState('')
  // QDR.O04: membership. `memberGroupId` names the group being edited so only one roster is open;
  // `memberTargets` holds the picked matter refs. A single matter is a one-element array — the
  // route takes targets as a batch either way, so there is no separate single-item path.
  const [memberGroupId, setMemberGroupId] = useState<string | null>(null)
  const [memberTargets, setMemberTargets] = useState<readonly string[]>([])
  const [newMatterOpen, setNewMatterOpen] = useState(false)
  const [createdMatterRef, setCreatedMatterRef] = useState<string | null>(null)
  const autoSetup = useRef(new Set<string>())
  const [renamingGroupId, setRenamingGroupId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [batchTargets, setBatchTargets] = useState<readonly string[]>([])
  const [batchBusy, setBatchBusy] = useState(false)
  const [batchNote, setBatchNote] = useState('')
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
  const { matterList, matterAdmin, matterGroups, matterLinks, workspaces, activeContext, actionItems, projects } = read ?? {}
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
  if (matterList === undefined && matterAdmin === undefined && matterGroups === undefined && actionItems === undefined && projects === undefined) return null
  const linkCandidates = matterList?.state === 'read'
    ? matterList.items.filter((item) => item.lifecycle === 'active' && item.matterRef !== null
      && item.matterRef !== '' && item.matterRef.trim() === item.matterRef)
    : []
  // QDR.O04: the member roster is the same candidate set the link step uses — an item that can be
  // linked is an item that can join a group. Naming it separately keeps the two reads identical
  // without pretending they are different facts.
  const memberCandidates = linkCandidates.flatMap((item) => item.matterRef === null
    ? []
    : [{ matterRef: item.matterRef, title: item.title }])
  const workspaceCandidates = workspaces?.state === 'read'
    ? workspaces.order.flatMap((id) => workspaces.entries.filter((entry) => entry.workspaceId === id))
    : []
  const canLink = activeContext?.state === 'inactive'
    && linkCandidates.some((item) => item.matterRef === linkMatterRef)
    && workspaceCandidates.some((entry) => entry.workspaceId === linkWorkspaceRef)
  const runGroup = (action: () => Promise<MatterGroupsActionResult>, done: string): void => {
    if (groupsBusy) return
    setGroupsBusy(true)
    void action().then((result) => {
      setGroupsNote(result.ok ? done : describeControlRefusal(result.code) ?? `未受理（${result.code ?? 'unknown'}）。`)
      setGroupsBusy(false)
      setRenamingGroupId(null)
      setRenameDraft('')
      refresh?.()
    })
  }
  const runBatchAdmin = (action: () => Promise<MatterAdminActionResult>, done: string): void => {
    if (batchBusy) return
    setBatchBusy(true)
    void action().then((result) => {
      setBatchNote(result.ok ? done : describeControlRefusal(result.code) ?? `未受理（${result.code ?? 'unknown'}）。`)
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
      else setSelectionNote(`事项选择未完成（${result.code}）。`)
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
      if (!linked.ok) { setLinkNote(`事项关联未完成（${linked.code}）；可重试。`); return false }
      const defaulted = await postDesktopMatterLink('set-default', matterRef, workspaceRef)
      if (!defaulted.ok) { setLinkNote(`默认工作区未设置（${defaulted.code}）；可重试。`); return false }
      const selected = await selectDesktopMatter(matterRef, expectedContextGeneration)
      if (selected.state !== 'selected') { setLinkNote(`事项选择未完成（${selected.code}）；可重试。`); return false }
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
  return <section className="matter-section" aria-label="事项">
    <h2>事项</h2>
    {matterList !== undefined && (matterList.state !== 'read'
      ? <p className="workspace-note" role="status">{`事项名册读取不可用（原因码 ${matterList.code ?? 'matter-list-unavailable'}）；不据此断言无事项。`}</p>
      : <div className="matter-roster" aria-label="事项名册">
        <p className="control-note" role="status">{`待我处理 ${String(matterList.counts.action)} · 进行中 ${String(matterList.counts.inProgress)} · 验收 ${String(matterList.counts.acceptance)}`}</p>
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
            {item.triggers.length > 0
              ? <small>{`触发：${item.triggers.map(trigger => MATTER_TRIGGER_LABEL[trigger.kind] + (trigger.count === null ? '' : `×${String(trigger.count)}`)).join(' · ')}`}</small>
              : null}
            {item.lifecycle === 'active' && item.matterRef !== null && item.matterRef.trim() === item.matterRef && item.matterRef !== ''
              ? <button type="button" className="text-button"
                aria-label={`${activeContext?.state === 'active' && activeContext.matterId === item.matterRef ? '当前事项' : '选择事项'} ${item.title}`}
                disabled={activeContext === undefined || activeContext.state === 'unavailable'
                  || (activeContext.state === 'active' && activeContext.matterId === item.matterRef)
                  || (matterLinks?.state !== 'read'
                    || !matterLinks.links.some((link) => link.matterRef === item.matterRef && link.isDefault))
                  || selectingMatter !== null || linkBusy}
                onClick={() => {
                  const generation = activeContext?.contextGeneration
                  if (generation !== null && generation !== undefined) selectMatter(item.matterRef!, generation)
                }}>{activeContext?.state === 'active' && activeContext.matterId === item.matterRef ? '当前事项' : '选择事项'}</button>
              : null}
          </li>)}</ul>}
        {selectionNote !== '' ? <p className="workspace-note" role="status">{selectionNote}</p> : null}
        {(activeContext?.state === 'inactive' || (activeContext?.state === 'active' && linkCandidates.length > 0)) ? <div className="matter-admin-actions" aria-label="事项关联与选择">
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
                else setLinkNote(`解除关联未完成（${res.code}）。`)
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
                else setLinkNote(`清除默认工作区未完成（${res.code}）。`)
              })
            }}>清除默认</button>
          {workspaces?.state !== 'read' || matterLinks?.state !== 'read'
            ? <p className="workspace-note" role="status">工作区或事项关联读取不可用；不能建立默认工作区。</p>
            : null}
          {linkNote !== '' ? <p className="workspace-note" role="status">{linkNote}</p> : null}
        </div> : null}
      </div>)}
    {newMatterOpen
      ? <NewMatterPanel
        onCreated={(matterRef) => { setNewMatterOpen(false); setCreatedMatterRef(matterRef); refresh?.() }}
        onCancel={() => setNewMatterOpen(false)} />
      : null}
    {matterAdmin !== undefined && (matterAdmin.state !== 'read'
      ? <p className="workspace-note" role="status">事项管理读取不可用；不据此断言无归档记录。</p>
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
              <button type="button" className="text-button" aria-label="批量归档所选事项（已完成）"
                disabled={batchBusy || batchTargets.length === 0}
                onClick={() => runBatchAdmin(() => batchDesktopMatters('archive', batchTargets, 'completed'), '批量归档（已完成）已提交（以服务回读为准）。')}>批量归档（已完成）</button>
              <button type="button" className="text-button" aria-label="批量归档所选事项（已停止）"
                disabled={batchBusy || batchTargets.length === 0}
                onClick={() => runBatchAdmin(() => batchDesktopMatters('archive', batchTargets, 'stopped'), '批量归档（已停止）已提交（以服务回读为准）。')}>批量归档（已停止）</button>
              <button type="button" className="text-button" aria-label="批量恢复所选事项"
                disabled={batchBusy || batchTargets.length === 0}
                onClick={() => runBatchAdmin(() => batchDesktopMatters('restore', batchTargets), '批量恢复已提交（以服务回读为准）。')}>批量恢复所选</button>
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
    {matterGroups !== undefined && (matterGroups.state !== 'read'
      ? <p className="workspace-note" role="status">事项分组读取不可用（{matterGroups.code ?? 'matter-groups-unavailable'}）。</p>
      : <details className="matter-drawer matter-groups-drawer">
        <summary>事项分组</summary>
        <div className="matter-groups-card" aria-label="事项分组读回">
          {matterGroups.groups.length === 0
            ? <p className="control-note" role="status">当前没有事项分组。</p>
            : <ul className="workspace-list" aria-label="事项分组列表">{matterGroups.groups.map(group => <li key={group.groupId} className="matter-row">
              {renamingGroupId === group.groupId
                ? <span className="settings-inline-input">
                  <input type="text" aria-label={`分组新名称 ${group.name}`} value={renameDraft}
                    disabled={groupsBusy} onChange={event => setRenameDraft(event.currentTarget.value)} />
                  <button type="button" className="text-button" aria-label={`确认改名 ${group.name}`}
                    disabled={groupsBusy || renameDraft.trim() === ''}
                    onClick={() => runGroup(() => renameDesktopMatterGroup(group.groupId, renameDraft.trim()), '分组改名已提交（以服务回读为准）。')}>确认</button>
                  <button type="button" className="text-button" aria-label={`取消改名 ${group.name}`}
                    onClick={() => { setRenamingGroupId(null); setRenameDraft('') }}>取消</button>
                </span>
                : <>
                  <strong>{group.name}</strong>
                  <span className="control-item-badge">{`${String(group.memberCount)} 项`}</span>
                  <button type="button" className="text-button" aria-label={`改名分组 ${group.name}`}
                    disabled={groupsBusy} onClick={() => { setRenamingGroupId(group.groupId); setRenameDraft(group.name) }}>改名</button>
                  <button type="button" className="text-button" aria-label={`移除分组 ${group.name}`}
                    disabled={groupsBusy}
                    onClick={() => runGroup(() => removeDesktopMatterGroup(group.groupId), '分组移除已提交（以服务回读为准）。')}>移除</button>
                  <button type="button" className="text-button" aria-label={`管理成员 ${group.name}`}
                    disabled={groupsBusy || (memberCandidates.length === 0 && (group.memberIds?.length ?? 0) === 0)}
                    onClick={() => {
                      // Toggling closed clears the picks: a stale selection under a different
                      // group name is how a bulk write lands on the wrong roster.
                      if (memberGroupId === group.groupId) { setMemberGroupId(null); setMemberTargets([]); return }
                      setMemberGroupId(group.groupId); setMemberTargets([])
                    }}>{memberGroupId === group.groupId ? '收起成员' : '管理成员'}</button>
                </>}
              {memberGroupId === group.groupId ? <div className="matter-admin-actions" aria-label={`成员选择 ${group.name}`}>
                {group.memberIds !== undefined && group.memberIds.length > 0
                  ? <ul className="workspace-list" aria-label={`现有成员 ${group.name}`}>
                    {group.memberIds.map((memberRef) => <li key={memberRef} className="matter-row">
                      <span>成员：{memberRef}</span>
                      <button type="button" className="text-button" aria-label={`从 ${group.name} 移出成员 ${memberRef}`}
                        disabled={groupsBusy}
                        onClick={() => runGroup(() => assignDesktopMatterGroup(group.groupId, 'remove', [memberRef]), `已提交移出成员 ${memberRef}（以服务回读为准）。`)}>移出此项</button>
                    </li>)}
                  </ul>
                  : null}
                {memberCandidates.length === 0
                  ? <p className="control-note" role="status">当前没有可加入的事项（需要已存在且处于活动状态的事项）。</p>
                  : <ul className="workspace-list" aria-label={`可选事项 ${group.name}`}>
                    {memberCandidates.map((candidate) => {
                      const picked = memberTargets.includes(candidate.matterRef)
                      return <li key={candidate.matterRef} className="matter-row">
                        <button type="button" className="text-button"
                          aria-label={`${picked ? '取消选择' : '选择'} ${candidate.title} 加入 ${group.name}`}
                          aria-pressed={picked} disabled={groupsBusy}
                          onClick={() => setMemberTargets(picked
                            ? memberTargets.filter((ref) => ref !== candidate.matterRef)
                            : [...memberTargets, candidate.matterRef])}>
                          {picked ? `已选：${candidate.title}` : candidate.title}
                        </button>
                      </li>
                    })}
                  </ul>}
                <p className="control-note" role="status">{memberTargets.length === 0
                  ? '尚未选择事项；单条与多条走同一条批量写入。'
                  : `已选 ${String(memberTargets.length)} 项，将一次提交。`}</p>
                <button type="button" className="text-button" aria-label={`加入所选到 ${group.name}`}
                  disabled={groupsBusy || memberTargets.length === 0}
                  onClick={() => runGroup(() => assignDesktopMatterGroup(group.groupId, 'add', memberTargets).then((result) => {
                    if (result.ok) { setMemberTargets([]); setMemberGroupId(null) }
                    return result
                  }), '成员加入已提交（以服务回读为准）。')}>加入所选</button>
                <button type="button" className="text-button" aria-label={`从 ${group.name} 移出所选`}
                  disabled={groupsBusy || memberTargets.length === 0}
                  onClick={() => runGroup(() => assignDesktopMatterGroup(group.groupId, 'remove', memberTargets).then((result) => {
                    if (result.ok) { setMemberTargets([]); setMemberGroupId(null) }
                    return result
                  }), '成员移出已提交（以服务回读为准）。')}>移出所选</button>
              </div> : null}
            </li>)}</ul>}
          <div className="matter-admin-actions" aria-label="新建分组">
            <input type="text" aria-label="新分组名称" placeholder="新分组名称" value={newGroupName}
              disabled={groupsBusy} onChange={event => setNewGroupName(event.currentTarget.value)} />
            <button type="button" className="text-button" aria-label="创建分组"
              disabled={groupsBusy || newGroupName.trim() === ''}
              onClick={() => {
                // The draft clears only on success — a refusal keeps the name for a retry.
                const name = newGroupName.trim()
                runGroup(() => createDesktopMatterGroup(name).then((result) => {
                  if (result.ok) setNewGroupName('')
                  return result
                }), '分组已创建（以服务回读为准）。')
              }}>创建分组</button>
          </div>
          {groupsNote !== '' && <p className="workspace-note" role="status">{groupsNote}</p>}
          {matterGroups.rename === null ? null
            : <p className="control-note">{`最近改名：${matterGroups.rename.requested} → ${matterGroups.rename.effective}（以服务回读为准）`}</p>}
          {matterGroups.batch === null ? null
            : <p className="control-note">{`最近成员批量（${matterGroups.batch.operation === 'add' ? '加入' : '移出'}）：受理 ${String(matterGroups.batch.okCount)} / 未变 ${String(matterGroups.batch.unchangedCount)} / 拒绝 ${String(matterGroups.batch.refusedCount)}`}</p>}
          {matterGroups.trail.length === 0 ? null : <ul className="workspace-list" aria-label="事项分组轨迹">
            {matterGroups.trail.slice(-6).map((record, index) => <li key={index} className="matter-row">
              <small>{`${record.at} · ${GROUP_TRAIL_LABEL[record.action] ?? record.action} ${record.name}（${String(record.count)}）`}</small>
            </li>)}</ul>}
          <p className="control-note" role="status">{GROUPS_UNWIRED_NOTE}</p>
        </div>
      </details>)}
    <MatterGovernancePanel key={currentMatterRef ?? 'none'}
      {...(currentMatterRef === undefined ? {} : { matterRef: currentMatterRef })}
      {...(actionItems === undefined ? {} : { actionItems })}
      {...(projects === undefined ? {} : { projects })}
      {...(refresh === undefined ? {} : { onChanged: refresh })} />
  </section>
}

export function WorkspacePage({ state, retry, refreshNow, navigate, initialPrefillWorkspaceId }: {
  readonly state: DesktopReadState
  readonly retry: () => void
  /** Background refresh: the draft section must not unmount on a cancel answer. */
  readonly refreshNow?: () => void
  readonly navigate: (page: any) => void
  /** P1 follow-up: a workspace chip on the home page deep-links here with that id pre-selected. */
  readonly initialPrefillWorkspaceId?: string
}): ReactNode {
  const [adoptBusy, setAdoptBusy] = useState(false)
  // Workspace mutations. A settled answer changes the row; anything else leaves the list alone
  // and pulls a fresh read first — a delete that timed out may still have landed.
  const [mutating, setMutating] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renameText, setRenameText] = useState('')
  const [mutateNote, setMutateNote] = useState('')
  const [adoptNotice, setAdoptNotice] = useState('')
  const [prefillWorkspaceId, setPrefillWorkspaceId] = useState<string | undefined>(initialPrefillWorkspaceId)
  // Loop-Q R12 line A: the create form's draft state lives here — above the read-branch render —
  // so a retry()'s transient loading read never discards what the user already picked.
  const [createDir, setCreateDir] = useState<{ readonly title: string; readonly path: string } | null>(null)
  const [createIcon, setCreateIcon] = useState<typeof CREATE_ICON_OPTIONS[number]>('方格')
  const [createColor, setCreateColor] = useState<typeof CREATE_COLOR_OPTIONS[number]>('绿')
  const [createNote, setCreateNote] = useState('')
  const [createBusy, setCreateBusy] = useState(false)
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
        setMutateNote(`改名被拒绝（${outcome.code}）——列表未改变。`)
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
        setMutateNote(`已从列表移除登记「${entry.title}」；磁盘上的目录与其中的文件没有被删除。`)
        retry()
      } else if (outcome.state === 'unknown') {
        setMutateNote('移除登记未完成（网络或超时）——列表保持原样，正在重新读取。')
        ;(refreshNow ?? retry)()
      } else {
        setMutateNote(`移除登记被拒绝（${outcome.code}）——列表未改变。`)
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
        setMutateNote(`排序被拒绝（${outcome.code}）——列表未改变。`)
      }
    } finally { setMutating(null) }
  }
  const startAdopt = () => {
    if (adoptBusy) return
    setAdoptBusy(true)
    void adoptDesktopWorkspace().then(outcome => {
      setAdoptBusy(false)
      if (outcome.state === 'refused') setAdoptNotice(`本次未接入（${outcome.code}），没有创建或绑定任何工作区。`)
      else if (outcome.state === 'cancelled') setAdoptNotice('已取消目录选择；没有创建或绑定任何工作区。')
      else {
        setAdoptNotice(`已接入工作区 ${outcome.title}；列表以下一次读取为准。`)
        // P1 follow-up: the adopted workspace is immediately pre-selected in the link select,
        // so the next click binds it instead of the user re-picking it from the dropdown.
        setPrefillWorkspaceId(outcome.workspaceId)
        ;(refreshNow ?? retry)()
      }
    })
  }
  const pickCreateFolder = () => {
    if (createBusy) return
    setCreateBusy(true)
    void adoptDesktopWorkspace().then(outcome => {
      setCreateBusy(false)
      if (outcome.state === 'refused') setCreateNote(`本次未接入（${outcome.code}），没有创建或绑定任何工作区。`)
      else if (outcome.state === 'cancelled') setCreateNote('已取消目录选择；没有创建或绑定任何工作区。')
      else {
        setCreateDir({ title: outcome.title, path: outcome.path })
        setCreateNote(`已接入工作区 ${outcome.title}；列表以下一次读取为准。名称、图标和颜色尚未保存。`)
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
        ? <p className="workspace-note" role="status">暂无已接入工作区。</p>
        : <ul className="workspace-list" aria-label="已接入工作区列表">
          {rows.map((entry, idx) => <li key={entry.workspaceId} className="workspace-entry"
            {...(canPrefill
              ? {
                role: 'button',
                tabIndex: 0,
                'aria-label': `关联工作区 ${entry.title}`,
                onClick: () => setPrefillWorkspaceId(entry.workspaceId),
                onKeyDown: (event: KeyboardEvent<HTMLLIElement>) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    setPrefillWorkspaceId(entry.workspaceId)
                  }
                },
              }
              : {})}>
            <strong>{entry.title}</strong><span>{entry.path}</span><small>{`会话数 ${entry.sessionCount}`}</small>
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
              disabled={mutating !== null} onClick={() => { setRenaming(entry.workspaceId); setRenameText(entry.title) }}>重命名</button>
            <button type="button" className="text-button" aria-label={`移除登记 ${entry.title}`}
              disabled={mutating !== null} onClick={() => { void removeWorkspace(entry) }}>移除登记</button>
            {renaming === entry.workspaceId
              ? <div className="workspace-rename" aria-label="工作区重命名">
                <input type="text" aria-label="工作区新名称" value={renameText} disabled={mutating !== null}
                  onChange={(event) => setRenameText(event.target.value)} />
                <button type="button" className="text-button" aria-label="保存工作区名称"
                  disabled={mutating !== null || renameText.trim() === ''}
                  onClick={() => { void renameWorkspace(entry) }}>保存</button>
                <button type="button" className="text-button" aria-label="取消工作区重命名"
                  disabled={mutating !== null} onClick={() => setRenaming(null)}>取消</button>
              </div>
              : null}
          </li>)}
        </ul>
    } else {
      const reason = list?.reason ?? 'unknown'
      body = <p className="workspace-note" role="status">{`工作区列表不可用（原因码 ${reason}）；可以重新读取状态后再查看。`}</p>
    }
  } else {
    const waiting = state.kind === 'blocked'
      ? `状态读取被拒绝（${state.code}）；工作区列表暂不能显示，可以重新读取。`
      : state.kind === 'loading'
        ? '正在读取服务状态；工作区列表以本次读取结果为准。'
        : '未能取得可用读数；工作区列表暂不能显示，可以重新读取。'
    body = <p className="workspace-note" role="status">{waiting}</p>
  }
  return <section className="workspace-page" aria-label="工作区">
    <div className="workspace-header">
      <h1>工作区</h1>
      <button className="primary-button" aria-label="接入工作区" disabled={adoptBusy} onClick={startAdopt}><Icon name="plus" size={13} />接入工作区</button>
    </div>
    {state.kind === 'read' && <section className="workspace-create" aria-label="新建工作区">
      <h2>接入已有目录</h2>
      <p className="control-note">选择文件夹后立即接入工作区。名称、图标和颜色仅供预览，尚未保存。</p>
      <div className="workspace-create-field" aria-label="源文件夹">
        {createDir === null
          ? <><span className="workspace-create-dir-empty">未选择文件夹</span>
            <button type="button" className="text-button" aria-label="选择文件夹" disabled={createBusy}
              onClick={pickCreateFolder}>选择文件夹</button>
            {state.workspaces?.state === 'read' && state.workspaces.entries.length > 0
              ? <button type="button" className="text-button" aria-label="使用已接入目录" disabled={createBusy}
                onClick={() => {
                  const first = state.workspaces!.entries[0]!
                  setCreateDir({ title: first.title, path: first.path })
                  setCreateNote(`已选用工作区 ${first.title}；名称、图标和颜色尚未保存。`)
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
          onClick={() => setCreateIcon(option)}>{option}</button>)}
      </div>
      <div className="workspace-create-field" role="group" aria-label="工作区颜色">
        <span>颜色</span>
        {CREATE_COLOR_OPTIONS.map(option => <button key={option} type="button" aria-label={option}
          aria-pressed={createColor === option} className={createColor === option ? 'active' : ''}
          onClick={() => setCreateColor(option)}>{option}</button>)}
      </div>
      {createNote !== '' && <p className="workspace-create-note" role="status">{createNote}</p>}
    </section>}
    {body}
    {mutateNote !== '' && <p className="workspace-note" role="status">{mutateNote}</p>}
    <MatterSection state={state}
      {...(state.kind === 'read' && state.session !== undefined ? { currentMatterRef: state.session.context.matterRef } : {})}
      {...(prefillWorkspaceId !== undefined ? { prefillWorkspaceId } : {})}
      refresh={refreshNow ?? retry}
      onEnterSession={() => navigate('新任务')} />
    <DraftSection
      {...(state.kind === 'read' && state.drafts !== undefined ? { drafts: state.drafts } : {})}
      {...(refreshNow === undefined ? {} : { onChanged: refreshNow })} />
    <EditDraftsSection key={state.kind === 'read' && state.session !== undefined ? state.session.context.matterRef : 'none'}
      {...(state.kind === 'read' && state.editDrafts !== undefined ? { slot: state.editDrafts } : {})}
      {...(refreshNow === undefined ? {} : { onChanged: refreshNow })} />
    {adoptNotice !== '' && <p className="workspace-note workspace-adopt-note" role="status">{adoptNotice}</p>}
    <button className="text-button" onClick={() => navigate('新任务')}>返回任务输入</button>
  </section>
}

