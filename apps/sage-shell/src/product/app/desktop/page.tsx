import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'

import { SAGE_LOGIN_PATH, SAGE_LOGOUT_PATH, SAGE_REQUEST_TIMEOUT_MS } from '../../contracts.js'
import { cancelDesktopDraft, createDesktopKnowledgeBase, readDesktopBootstrapState, readDesktopState, postDesktopMatterLink, type DesktopBootstrapRead, type DesktopDrafts, type DesktopRead, type DesktopReadoutKnowledge } from './client.js'
import { adoptDesktopWorkspace } from './adopt.js'
import { selectDesktopMatter } from './matter-selection.js'
import { Icon, TreeStamp, type DesktopIconName } from './icons.js'
import { searchDesktop, SEARCH_MATCHED_FIELD_LABELS, type DesktopSearchOutcome, type DesktopSearchSessions } from './search.js'
import { createDevicePreferencesController, type DevicePreferencesController } from './device-preferences.js'
import { createInstanceCredentialController } from './instance-credential.js'
import { createModelRoutesController } from './model-routes.js'
import { createSettingsController } from './settings-controller.js'
import { createExtensionsController, type ExtensionsController, type ExtensionsControllerSnapshot } from './extensions-controller.js'
import { ModelSelector } from './model-selector.js'
import type { ModelRoutesController } from './model-routes.js'
import { archiveDesktopMatter, renameDesktopMatter, restoreDesktopMatter, type MatterAdminActionResult } from './matter-admin-actions.js'
import { createDesktopMatterGroup, removeDesktopMatterGroup, renameDesktopMatterGroup, type MatterGroupsActionResult } from './matter-groups-actions.js'
import { describeControlRefusal } from './session-controls.js'
import { DesktopSettingsView } from './settings-view.js'
import { useDesktopSession, type DesktopReadState } from './session-controller.js'
import { NewMatterPanel } from './new-matter.js'
import { SUBMIT_GATE_LABEL, type DesktopClarificationAnswer, type DesktopPlans, type DesktopSession, type DesktopSubmitGate } from './session.js'
import type { DesktopArtifacts } from './client.js'
import { createDesktopFileReference, listDesktopFileCandidates, useDesktopFileReference, type DesktopFileCandidate } from './files.js'
import { McpForm } from './mcp-form.js'
import { ExtensionsMarketView } from './extensions-market.js'
import { ExpertsPage } from './experts.js'
import { MobilePage } from './mobile-page.js'
import { DEVICE_PREFERENCE_OPTIONS, type DevicePreferencePatch } from './device-preferences.js'
import { DesktopSessionView, TurnProcessFooter } from './session-view.js'
import { closeDesktopArtifact, openDesktopArtifact, retryDesktopArtifact, setDesktopArtifactFullscreen, setDesktopArtifactWindow } from './artifacts.js'
import { answerDesktopApproval, answerDesktopClarification, editPendingInput, editQueueItem, removePendingInput, removeQueueItem, withdrawDesktopApproval, type SessionControlResult } from './session-controls.js'
import { readDesktopTerminal } from './terminal.js'
import { observeDesktopArtifacts, type DesktopObserveOutcome } from './run-log.js'
import { openDesktopExternalLink } from './governance.js'
import { createDesktopPlan, type DesktopPlanStepCard, type DesktopPlanStepOutcome } from './plans.js'
import { mutateDesktopWorkspace } from './workspace-mutations.js'
import { EditDraftsSection } from './edit-drafts-view.js'
import { pickDesktopAttachments } from './attachments.js'
import {
  clearDesktopInput,
  locateDesktopAnchor,
  readDesktopAnchors,
  readDesktopRunDetail,
  readDesktopRuns,
  selectDesktopInput,
  type DesktopAnchorOutcome,
  type DesktopRunOutcome,
  type DesktopSelectedRef,
} from './session-family.js'

// P7-O1: how long the desktop keeps re-reading the account after a login click, and how often.
// Bound mirrors the OIDC consent window (main-side OIDC_LOGIN_TIMEOUT_MS = 5 min); the poll only
// reads bootstrap, never fires login (ADR-0266 D4).
const ACCOUNT_CONVERGENCE_INTERVAL_MS = 2_000
const ACCOUNT_CONVERGENCE_MAX_ATTEMPTS = 150

// Sanbao b861d04: ProductPages.tsx:31–36,73–75 and Controls.tsx:199–234.
// Keep the research desktop's structure, not its routes, fixtures or optimistic send/clear behavior.
type Page = '新任务' | '通用' | '搜索' | '工作区' | '专家' | '知识中心' | '站点' | '自动化' | '扩展' | '账号与设置' | '移动端' | '运行模式'
const navigation = [
  { label: '专家', icon: 'bolt' }, { label: '知识中心', icon: 'book' }, { label: '站点', icon: 'globe' },
  { label: '自动化', icon: 'clock' }, { label: '扩展', icon: 'grid' },
] as const
const contextItems = [
  { label: '目标', icon: 'bolt' }, { label: '计划', icon: 'file' },
  { label: '站点', icon: 'globe' }, { label: '工作区文件', icon: 'folder' },
  { label: '插件', icon: 'grid' }, { label: '技能', icon: 'bolt' },
] as const
// T03 follow-up (M-3): the send route caps the whole request body at 4096 bytes — far below the
// 16384-character text limit once UTF-8 multi-byte text plus matter/workspace fields are counted.
// Surface the pressure honestly before a submit is locally refused with request-too-large.
const DRAFT_BYTE_NOTICE_AT = 3000

function ReadStatus({ state, retry, busy }: { readonly state: DesktopReadState; readonly retry: () => void; readonly busy: boolean }): ReactNode {
  let content: ReactNode
  switch (state.kind) {
    case 'loading': content = <><strong>正在读取服务状态</strong><span>草稿可继续编辑。</span></>; break
    case 'blocked': content = <><strong>读取被拒绝</strong><span>服务未允许本次状态读取：<code>{state.code}</code></span></>; break
    case 'unavailable': content = <><strong>服务状态不可用</strong><span>未能取得可用读数，可以重新读取。</span></>; break
    case 'read': content = <><strong>运行时状态：{({ ready: '已连接', recovering: '恢复中', unavailable: '不可用' } as const)[state.runtime.status]}</strong><span>{state.runtime.message}</span></>; break
  }
  return <section className="desktop-read" data-desktop-read={state.kind} aria-label="服务状态">
    <div id="desktop-read-status" role="status" aria-live="polite">{content}</div>
    <button id="desktop-read-retry" className="text-button" aria-label="重新读取状态" disabled={busy || state.kind === 'loading'} onClick={retry}>重新读取</button>
  </section>
}

function receiptCode(value: unknown): string | null {
  return value !== null && typeof value === 'object' && typeof (value as { readonly code?: unknown }).code === 'string'
    ? (value as { readonly code: string }).code
    : null
}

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
const MATTER_ADMIN_NOTE = '批量与分组写路径尚未接通（L1-B 与选择态）；可在此重命名、归档或恢复当前事项。'
const GROUPS_UNWIRED_NOTE = '成员变更尚未接通（选择态随后续批）；可在此建立、改名或移除分组。'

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
    {drafts.drafts.length === 0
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
        </li>)}
      </ul>}
    {note !== '' ? <p className="workspace-note" role="status">{note}</p> : null}
  </section>
}

export function MatterSection({ state, currentMatterRef, refresh, prefillWorkspaceId }: {
  readonly state: DesktopReadState
  readonly currentMatterRef?: string
  readonly refresh?: () => void
  readonly prefillWorkspaceId?: string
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
  const [newMatterOpen, setNewMatterOpen] = useState(false)
  const [createdMatterRef, setCreatedMatterRef] = useState<string | null>(null)
  const autoSetup = useRef(new Set<string>())
  const [renamingGroupId, setRenamingGroupId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  useEffect(() => {
    if (prefillWorkspaceId !== undefined) setLinkWorkspaceRef(prefillWorkspaceId)
  }, [prefillWorkspaceId])
  // P1-T21: every hook in this component must run on every render. The read-state fields are
  // therefore read before the early returns, so the auto-bind effect below stays unconditional.
  const read = state.kind === 'read' ? state : undefined
  const { matterList, matterAdmin, matterGroups, matterLinks, workspaces, activeContext } = read ?? {}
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
  if (matterList === undefined && matterAdmin === undefined && matterGroups === undefined) return null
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
    if (linkBusy || activeContext?.state !== 'inactive') return false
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
                  || (activeContext.state === 'inactive' && (matterLinks?.state !== 'read'
                    || !matterLinks.links.some((link) => link.matterRef === item.matterRef && link.isDefault)))
                  || selectingMatter !== null || linkBusy}
                onClick={() => {
                  const generation = activeContext?.contextGeneration
                  if (generation !== null && generation !== undefined) selectMatter(item.matterRef!, generation)
                }}>{activeContext?.state === 'active' && activeContext.matterId === item.matterRef ? '当前事项' : '选择事项'}</button>
              : null}
          </li>)}</ul>}
        {selectionNote !== '' ? <p className="workspace-note" role="status">{selectionNote}</p> : null}
        {activeContext?.state === 'inactive' ? <div className="matter-admin-actions" aria-label="事项关联与选择">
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
            </li>)}</ul>}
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
                </>}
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
  </section>
}

function WorkspacePage({ state, retry, refreshNow, navigate }: {
  readonly state: DesktopReadState
  readonly retry: () => void
  /** Background refresh: the draft section must not unmount on a cancel answer. */
  readonly refreshNow?: () => void
  readonly navigate: (page: Page) => void
}): ReactNode {
  const [adoptBusy, setAdoptBusy] = useState(false)
  // Workspace mutations. A settled answer changes the row; anything else leaves the list alone
  // and pulls a fresh read first — a delete that timed out may still have landed.
  const [mutating, setMutating] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renameText, setRenameText] = useState('')
  const [mutateNote, setMutateNote] = useState('')
  const [adoptNotice, setAdoptNotice] = useState('')
  const [prefillWorkspaceId, setPrefillWorkspaceId] = useState<string | undefined>(undefined)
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
        setRenaming(null); retry()
      } else if (outcome.state === 'unknown') {
        setMutateNote('改名未完成（网络或超时）——列表保持原样，正在重新读取。')
        retry()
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
        retry()
      } else {
        setMutateNote(`移除登记被拒绝（${outcome.code}）——列表未改变。`)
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
        retry()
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
        retry()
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
          {rows.map(entry => <li key={entry.workspaceId} className="workspace-entry"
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
              onClick={pickCreateFolder}>选择文件夹</button></>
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
    <MatterSection state={state}
      {...(state.kind === 'read' && state.session !== undefined ? { currentMatterRef: state.session.context.matterRef } : {})}
      {...(prefillWorkspaceId !== undefined ? { prefillWorkspaceId } : {})}
      refresh={retry} />
    <DraftSection
      {...(state.kind === 'read' && state.drafts !== undefined ? { drafts: state.drafts } : {})}
      {...(refreshNow === undefined ? {} : { onChanged: refreshNow })} />
    <EditDraftsSection
      {...(state.kind === 'read' && state.editDrafts !== undefined ? { slot: state.editDrafts } : {})}
      {...(refreshNow === undefined ? {} : { onChanged: refreshNow })} />
    {adoptNotice !== '' && <p className="workspace-note workspace-adopt-note" role="status">{adoptNotice}</p>}
    <button className="text-button" onClick={() => navigate('新任务')}>返回任务输入</button>
  </section>
}

/** T03-D: an opaque base session id shown as a short, bounds-safe摘录 — never a substitute for the
 *  real snippet beside it. */
function shortSessionId(value: string): string {
  return value.length > 16 ? `${value.slice(0, 16)}…` : value
}

// T03-D: the sessions section keeps the base's own three states distinct. An unmounted query
// engine (`unavailable`) or a failed call (`failed`) is never rendered as "no hits"; only an
// `available` engine that returned zero items may say so.
function SearchSessions({ sessions, activeIndex, offset, onSelect }: {
  readonly sessions: DesktopSearchSessions
  readonly activeIndex: number
  readonly offset: number
  readonly onSelect: (index: number) => void
}): ReactNode {
  if (sessions.state === 'unavailable') return <p className="search-note" role="status">{`会话搜索不可用（${sessions.code}）`}</p>
  if (sessions.state === 'failed') return <p className="search-note" role="status">{`会话搜索失败（${sessions.code}）`}</p>
  if (sessions.items.length === 0) return <p className="search-note" role="status">没有会话命中。</p>
  return <>
    <ul className="search-sessions" role="listbox" aria-label="会话命中列表">
      {sessions.items.map((item, index) => {
        const optionIndex = offset + index
        const selected = optionIndex === activeIndex
        return <li key={`${item.sessionId}:${index}`} id={`search-option-${String(optionIndex)}`}
          role="option" aria-selected={selected} data-option-index={optionIndex}
          tabIndex={selected ? 0 : -1}
          className={selected ? 'search-session search-result-active' : 'search-session'}
          onMouseEnter={() => onSelect(optionIndex)}>
          <code>{shortSessionId(item.sessionId)}</code><span>{item.snippet}</span>
        </li>
      })}
    </ul>
    {sessions.hasMore && <p className="search-note" role="status">还有更多会话命中；当前只显示本次返回的部分。</p>}
  </>
}

// T03-D: every rendered line comes from one real response. Unknown and refused show no rows at
// all; the two sections are rendered from the same validated read and never borrow each other's
// wording.
function SearchResult({ outcome, activeIndex, onSelect }: {
  readonly outcome: DesktopSearchOutcome
  readonly activeIndex: number
  readonly onSelect: (index: number) => void
}): ReactNode {
  if (outcome.kind === 'unknown') {
    return <p className="search-note" role="status">结果未知：未能确认搜索是否执行，可以重新尝试；没有显示任何结果。</p>
  }
  if (outcome.kind === 'refused') {
    return <p className="search-note" role="status">搜索不可用（<code>{outcome.code}</code>）；没有返回任何结果。</p>
  }
  return <>
    <section className="search-section" aria-label="事项命中">
      <h2>事项命中</h2>
      {outcome.matters.length === 0
        ? <p className="search-note" role="status">没有事项命中。</p>
        : <ul className="search-hits" role="listbox" aria-label="事项命中列表">
          {outcome.matters.map((hit, index) => {
            const selected = index === activeIndex
            return <li key={`${hit.matterRef}:${index}`} id={`search-option-${String(index)}`}
              role="option" aria-selected={selected} data-option-index={index}
              tabIndex={selected ? 0 : -1}
              className={selected ? 'search-hit search-result-active' : 'search-hit'}
              onMouseEnter={() => onSelect(index)}>
              <strong>{hit.title}</strong>
              <small>{`命中字段：${SEARCH_MATCHED_FIELD_LABELS[hit.matchedField]}`}</small>
              <code>{hit.matterRef}</code>
            </li>
          })}
        </ul>}
    </section>
    <section className="search-section" aria-label="会话">
      <h2>会话</h2>
      <SearchSessions sessions={outcome.sessions} activeIndex={activeIndex} offset={outcome.matters.length} onSelect={onSelect} />
    </section>
  </>
}

// T03-D: the search page consumes the real `POST /.sage/search` route. A blank query is answered
// locally without a request; every submit replaces the previous result so no stale rows survive
// under a new query.
/** ADR-0304: the task monitor page — the steps axis, the honest unknown axes, and the review
 *  card (updated time from the log's own stamp; outputs/sources stay honest when empty). */
/** Loop-Q R11 line A: the installed-extension tabs (QDR.P04.installed.*). Counts stay "—" and
 *  the data area names the not-wired extension store — "no provider" is never rendered as an
 *  empty list ("暂无已安装…"), because those words claim a working store that does not exist. */
const EXTENSION_KINDS = ['插件', '技能', '连接器', '智能体'] as const
type ExtensionKind = (typeof EXTENSION_KINDS)[number]
const EXTENSION_ADD_MENUS: Partial<Record<ExtensionKind, { readonly trigger: string; readonly items: readonly [readonly [string, string], readonly [string, string]] }>> = {
  插件: {
    trigger: '添加插件',
    items: [
      ['通过 Qoder 创建', '在新任务中创建个性化 Plugin，并保存在本地使用。'],
      ['上传 Plugin', '导入 Plugin ZIP，仅安装到本机。'],
    ],
  },
  技能: {
    trigger: '添加技能',
    items: [
      ['通过 Qoder 创建', '在新任务中创建个性化 Skill，并保存在本地使用。'],
      ['上传 Skill', '导入 ZIP 或 SKILL.md，仅安装到本机。'],
    ],
  },
}
const EXTENSION_ADD_NOTE = '创建/上传尚未接通：扩展安装治理链未建立；不会创建或安装。'
/** The pane tab → the wire's category key, so the unavailable line can speak the code the
 *  category actually carried (extensions-controller keeps each category's code verbatim). */
const EXTENSION_CATEGORY_KEY: Record<ExtensionKind, 'plugins' | 'skills' | 'connectors' | 'agents'> = {
  插件: 'plugins', 技能: 'skills', 连接器: 'connectors', 智能体: 'agents',
}
/** P04 follow-up: the pane's unavailable line, per code. A broken plugin declaration FILE
 *  (unreadable / unparseable / unsupported-shape) needs a file fixed; saying "未接通" made users
 *  wait for an update that would never come. Unknown codes keep the generic sentence with the
 *  actual code echoed — never a manufactured one. */
const EXTENSIONS_UNAVAILABLE_TEXT: Readonly<Record<string, string>> = {
  'extensions-home-absent': '这一类扩展还没有本地存储（extensions-home-absent）——本版本未接通，不是读取失败',
  'extensions-plugins-unreadable': '插件声明文件不可读（extensions-plugins-unreadable）——请检查文件权限后重试',
  'extensions-plugins-unparseable': '插件声明文件解析失败（extensions-plugins-unparseable）——请修复或移除后重试',
  'extensions-plugins-unsupported-shape': '插件声明结构不支持（extensions-plugins-unsupported-shape）——按 insert 声明形状修正文件',
  'extensions-store-unavailable': '扩展服务未接通（extensions-store-unavailable）',
}

function extensionsUnavailableText(code: string | null): string {
  if (code !== null && EXTENSIONS_UNAVAILABLE_TEXT[code] !== undefined) return EXTENSIONS_UNAVAILABLE_TEXT[code]!
  return `扩展服务未接通（${code ?? 'extensions-store-unavailable'}）`
}

/** ADR-0306 + Loop-Q R11 line A: the extension-management page. ADR-0306's add-custom-MCP entry
 *  and form are preserved inside the connector tab; the form is a local unsaved draft (see
 *  mcp-form.tsx). The market button switches to the observed market shell (see
 *  extensions-market.tsx); 刷新 is local only — no provider is polled, no text changes. */
export function ExtensionsPage({ controller }: { readonly controller?: ExtensionsController } = {}): ReactNode {
  const [kind, setKind] = useState<ExtensionKind>('插件')
  const [market, setMarket] = useState(false)
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState('')
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [addNote, setAddNote] = useState('')
  const [snapshot, setSnapshot] = useState<ExtensionsControllerSnapshot | null>(controller?.snapshot() ?? null)
  useEffect(() => {
    if (controller === undefined) return
    const unsubscribe = controller.subscribe(setSnapshot)
    void controller.refresh()
    return unsubscribe
  }, [controller])
  // The plugins tab's count is a real reading only when the store read it; every other tab
  // keeps the honest dash because its home does not exist yet.
  const pluginsCategory = snapshot !== null && snapshot.read.kind === 'read' ? snapshot.read.categories.plugins : null
  const pluginsCount = pluginsCategory?.state === 'read' ? pluginsCategory.count : null
  // The unavailable line's code comes from THIS tab's category first; only when the whole store
  // read failed (no categories at all) does the store-level code apply. Null means "no read at
  // all" and keeps the generic sentence.
  const activeCategory = snapshot !== null && snapshot.read.kind === 'read' ? snapshot.read.categories[EXTENSION_CATEGORY_KEY[kind]] : null
  const unavailableCode = activeCategory !== null && activeCategory.state === 'unavailable'
    ? activeCategory.code
    : snapshot !== null && snapshot.read.kind === 'unavailable' ? snapshot.read.code : null
  const setMarketKind = (next: ExtensionKind) => { setKind(next); setAdding(false); setAddMenuOpen(false); setAddNote('') }
  if (market) {
    return <section className="extensions-page" aria-label="扩展市场">
      <ExtensionsMarketView kind={kind === '智能体' ? '插件' : kind} onKind={setMarketKind}
        onBack={() => setMarket(false)}
        onAddConnector={() => { setMarket(false); setKind('连接器'); setAdding(true) }} />
    </section>
  }
  return <section className="extensions-page" aria-label="扩展管理">
    <div className="extensions-header">
      <div>
        <h1>扩展管理</h1>
        <p className="page-note">管理本机已安装的插件、技能、连接器和智能体。</p>
      </div>
      <div className="page-tools" aria-label="已安装工具">
        <button type="button" className="market-back" aria-label="市场" onClick={() => setMarket(true)}>市场</button>
      </div>
    </div>
    <div className="page-tools extensions-install-row">
      <div className="page-tabs" role="tablist" aria-label="扩展类型">
        {EXTENSION_KINDS.map((label) => <button key={label} type="button" role="tab" aria-label={label}
          aria-selected={kind === label} className={kind === label ? 'active' : ''}
          onClick={() => { setKind(label); setAdding(false); setAddMenuOpen(false); setAddNote('') }}>{label}
          <span className="extensions-count">{label === '插件' && pluginsCount !== null ? String(pluginsCount) : '—'}</span></button>)}
      </div>
      <div className="extensions-install-tools">
        <button type="button" className="text-button" aria-label="刷新已安装项"
          onClick={() => { if (controller === undefined) setAddNote('刷新尚未接通；暂时没有可显示的读数。'); else void controller.refresh() }}>刷新</button>
        <input aria-label="搜索已安装项" placeholder="搜索已安装项" value={query}
          onChange={(event) => setQuery(event.target.value)} />
        {(EXTENSION_ADD_MENUS[kind] !== undefined) && <div className="page-tools" aria-label={`${kind}添加工具`}>
          <div className="relative">
            <button type="button" className="market-add" aria-label={EXTENSION_ADD_MENUS[kind]!.trigger}
              aria-haspopup="menu" aria-expanded={addMenuOpen} onClick={() => setAddMenuOpen(value => !value)}>添加</button>
            {addMenuOpen
              ? <div className="small-menu extensions-add-menu" role="menu" aria-label={`${kind}添加菜单`}>
                {EXTENSION_ADD_MENUS[kind]!.items.map(([label, hint]) => <button key={label} type="button"
                  role="menuitem" aria-label={`${kind}添加 ${label}`} onClick={() => setAddNote(EXTENSION_ADD_NOTE)}>
                  <strong>{label}</strong><small>{hint}</small>
                </button>)}
              </div>
              : null}
          </div>
        </div>}
        {kind === '连接器' && <div className="page-tools" aria-label="连接器添加工具">
          <button type="button" className="market-add" aria-label="添加 MCP" onClick={() => setAdding(true)}>添加 MCP</button>
        </div>}
      </div>
    </div>
    <p className="page-note extensions-section-label">已安装项</p>
    {addNote !== '' && <p className="extensions-note" role="status">{addNote}</p>}
    {kind === '插件' && pluginsCategory?.state === 'read'
      // A successful read with entries used to render "暂无已安装扩展" — the one branch this tab
      // can actually reach was the empty one, so a non-empty read was indistinguishable from no
      // read at all. The count badge above already had the number; the list did not use it.
      ? (pluginsCategory.items.length === 0
        ? <div className="extensions-empty" role="status"><strong>暂无已安装扩展</strong><small>从市场安装或本地上传的扩展会显示在这里。</small></div>
        : <ul className="extensions-list" aria-label="已安装插件">
          {pluginsCategory.items.map((entry) => <li key={entry.id} className="extensions-row" data-extension-id={entry.id}>
            <span className="extensions-row-name">{entry.displayName}</span>
            <span className="extensions-row-version">{entry.version}</span>
            <span className="extensions-row-origin">{entry.origin === 'user' ? '本机声明' : '本地上传'}</span>
          </li>)}
        </ul>)
      : <div className="extensions-empty" role="status">{extensionsUnavailableText(unavailableCode)}</div>}
    {kind === '连接器' && adding
      ? <McpForm onClose={() => setAdding(false)} />
      : null}
  </section>
}

/**
 * The plan write panel. Three acts and nothing more:
 *   create  — mints a draft; the service judges title/steps, so bounds are mirrored locally
 *   accept  — records a receipt; `accepted` is NOT execution, and the copy says so
 *   prepare — mints one confirmation card for a ready step; a card is not a run either
 *
 * `execute-step` is deliberately absent: main injects `planExecuteStep` but `createPlans` never
 * receives an executor, so every call answers `step-execution-unavailable`. Rendering a button
 * that can only fail would be a dead control wearing an action's clothes.
 */
function PlanWritePanel({ matterRef, onChanged }: {
  readonly matterRef?: string
  readonly onChanged?: () => void
}): ReactNode {
  const [title, setTitle] = useState('')
  const [steps, setSteps] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [card, setCard] = useState<{ readonly planId: string, readonly stepNo: number, readonly card: DesktopPlanStepCard } | null>(null)

  const submit = () => {
    if (busy) return
    if (matterRef === undefined) { setNote('尚未绑定事项——计划写在事项上，先选择或创建一个事项。'); return }
    const rows = steps.split('\n').map((line) => line.trim()).filter((line) => line !== '')
    if (title.trim() === '' || rows.length === 0) { setNote('标题与至少一步是必填的。'); return }
    setBusy(true); setNote('')
    void createDesktopPlan({ matterRef, title: title.trim(), steps: rows }).then((outcome) => {
      setBusy(false)
      if (outcome.kind === 'ok') {
        setNote(`已形成草稿计划（${outcome.planId}）；接受它只记回执，不等于执行。`)
        setTitle(''); setSteps('')
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setNote('形成计划未完成（网络或超时）——不要重复提交，先重新读取。')
      } else {
        setNote(`形成计划被拒绝（${outcome.code}）。`)
      }
    })
  }

  return <section className="plan-write" aria-label="计划编写">
    <h2>形成计划</h2>
    <label>标题<input type="text" aria-label="计划标题" value={title} disabled={busy}
      onChange={(event) => setTitle(event.target.value)} maxLength={200} /></label>
    <label>步骤（每行一步）<textarea aria-label="计划步骤输入" value={steps} disabled={busy}
      onChange={(event) => setSteps(event.target.value)} rows={3} /></label>
    <div className="plan-write-actions">
      <button type="button" className="text-button" aria-label="形成方案" disabled={busy || matterRef === undefined}
        onClick={submit}>{busy ? '提交中…' : '形成方案'}</button>
    </div>
    {note !== '' ? <p className="control-note" role="status">{note}</p> : null}
    {card !== null
      ? <div className="plan-step-card" aria-label="步骤确认卡">
        <strong>步骤 {String(card.stepNo)} 的确认卡</strong>
        <p className="control-note">对象：{card.card.target.matterRef} · 修订 {card.card.target.revisionRef}</p>
        <p className="control-note">动作：{card.card.action.type}（范围 {card.card.action.scope}）</p>
        <p className="control-note">{card.card.resources.map((resource) => `资源 ${resource.kind}：${resource.state === 'selected' ? (resource.ref ?? '已选') : '未选'}`).join('；')}</p>
        <p className="control-note">{card.card.prerequisites.map((item) => `前提 ${item.name}：${item.state === 'met' ? '已满足' : '未知'}`).join('；')}</p>
        <p className="control-note">费用影响：{card.card.costEstimate.state === 'unavailable' ? '无法预估' : card.card.costEstimate.note}</p>
        {/* `effect: 'not-yet-happened'` is the service's own word: the card exists, the step did not run. */}
        <p className="control-note" role="status">此卡只表示「尚未发生」；执行未接线（step-execution-unavailable），不提供执行按钮。</p>
      </div>
      : null}
  </section>
}

function MonitorPage({ state, session, artifacts, plans, navigate, onPlansChanged, onPrepareStep }: {
  readonly state: DesktopReadState
  readonly session?: DesktopSession
  readonly artifacts?: DesktopArtifacts
  readonly plans?: DesktopPlans | null
  readonly navigate: (page: Page) => void
  readonly onPlansChanged?: () => void
  readonly onPrepareStep?: (planId: string, stepNo: number) => Promise<DesktopPlanStepOutcome>
}): ReactNode {
  const monitor = state.kind === 'read' ? state.monitor : undefined
  const stepsLabel = monitor === undefined || monitor.steps.state === 'unavailable'
    ? '步骤：不可读（' + (monitor?.steps.reason ?? 'monitor-not-read') + '）'
    : monitor.steps.state === 'running' ? '步骤：执行中' : '步骤：空闲'
  const turnProcess = session?.turnProcess
  const updated = turnProcess !== undefined && turnProcess.endedAt !== null
    ? new Date(turnProcess.endedAt).toLocaleString('zh-CN', { hour12: false })
    : null
  // The roster's copy speaks about accepted plans — drafts are counted, never readiness-judged.
  const acceptedPlans = plans !== undefined && plans !== null ? plans.plans.filter((plan) => plan.state === 'accepted') : []
  const draftPlans = plans !== undefined && plans !== null ? plans.plans.length - acceptedPlans.length : 0
  return <section className="monitor-page" aria-label="任务监控">
    <h1>任务监控</h1>
    <div className="monitor-axes">
      <p className="monitor-axis" data-monitor-step={monitor?.steps.state ?? 'unavailable'}>{stepsLabel}</p>
      {(monitor?.axes ?? []).map((axis) => <p className="monitor-axis" key={axis.name}>
        {axis.name}：{axis.state === 'unknown' ? `未知（${axis.reason}）` : `${axis.state}（${axis.reason}）`}
      </p>)}
    </div>
    <PlanWritePanel {...(session === undefined ? {} : { matterRef: session.context.matterRef })}
      {...(onPlansChanged === undefined ? {} : { onChanged: onPlansChanged })} />
    {plans !== undefined && plans !== null
      ? <section className="plans-roster" aria-label="计划步骤">
        <h2>计划步骤</h2>
        {plans.state !== 'read'
          ? <p className="monitor-empty">计划读取不可用——不据此断言无计划。</p>
          : acceptedPlans.length === 0
            ? <p className="monitor-empty">暂无已接受计划的步骤可供核验。</p>
            : acceptedPlans.map((plan) => <div className="plan-roster" key={plan.planId}>
              <p className="plan-roster-title">{plan.title}</p>
              <ul>{plan.steps.map((step) => <li key={step.stepNo} data-step-readiness={step.readiness}>
                <span>{step.stepNo}. {step.title}</span>
                <span className="plan-step-readiness">{step.readiness === 'ready' ? '就绪' : step.readiness === 'not-ready' ? '未就绪（阻断——不派发）' : '未知（阻断——不派发）'}</span>
                <small>{step.readinessNote}</small>
              </li>)}</ul>
            </div>)}
        {plans.state === 'read' && draftPlans > 0
          ? <p className="monitor-empty">另有 {draftPlans} 个未接受草稿计划（不判读步骤）。</p>
          : null}
      </section>
      : null}
    {session === undefined || session.lastTurnEnd === null
      ? <p className="monitor-empty">尚无已结束的回合可供回顾。</p>
      : <article className="review-card" aria-label="本轮回顾">
        <header className="review-card-header">
          <h2>本轮回顾</h2>
          <span className="review-updated">{updated === null ? '更新时间未知' : `更新于 ${updated}`}</span>
        </header>
        <TurnProcessFooter lastTurnEnd={session.lastTurnEnd} turnProcess={turnProcess ?? { durationMs: null, endedAt: null, iterations: null, fileWrites: [] }} />
        <div className="review-outputs">
          <strong>产出</strong>
          {artifacts !== undefined && artifacts.cards.length > 0
            ? <ul>{artifacts.cards.map((card) => <li key={card.artifactId}>{card.name}</li>)}</ul>
            : <span>暂无观察到产出。</span>}
        </div>
        <div className="review-sources">
          <strong>来源</strong>
          <span>来源读数未接通。</span>
        </div>
        <details className="review-more">
          <summary>更多操作</summary>
          <div className="review-more-body">
            <button className="text-button" aria-label="返回任务输入" onClick={() => navigate('新任务')}>返回任务输入</button>
          </div>
        </details>
      </article>}
  </section>
}

function SearchPage({ navigate, restoreFocus }: { readonly navigate: (page: Page) => void; readonly restoreFocus?: () => void }): ReactNode {
  const [query, setQuery] = useState('')
  const [outcome, setOutcome] = useState<DesktopSearchOutcome | undefined>(undefined)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const composing = useRef(false)
  const queryRef = useRef<HTMLTextAreaElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)
  const optionCount = outcome?.kind === 'read'
    ? outcome.matters.length + (outcome.sessions.state === 'available' ? outcome.sessions.items.length : 0)
    : 0
  useEffect(() => {
    queryRef.current?.focus()
  }, [])
  const moveSelection = (key: string, fromIndex = activeIndex) => {
    if (optionCount === 0) return
    const nextIndex = key === 'Home' ? 0
      : key === 'End' ? optionCount - 1
      : key === 'ArrowDown' ? (fromIndex + 1) % optionCount
      : (fromIndex - 1 + optionCount) % optionCount
    setActiveIndex(nextIndex)
    resultsRef.current?.querySelector<HTMLElement>(`[data-option-index="${String(nextIndex)}"]`)?.focus()
  }
  const submit = () => {
    if (busy) return
    if (query.trim() === '') { setOutcome(undefined); setNotice('请输入查询内容。'); return }
    setOutcome(undefined)
    setNotice('')
    setBusy(true)
    void searchDesktop(query).then(result => {
      setOutcome(result)
      setActiveIndex(0)
      setBusy(false)
      queryRef.current?.focus()
    })
  }
  return <section className="welcome-content search-page" aria-label="搜索" onKeyDown={event => {
    if (event.nativeEvent.isComposing || composing.current || event.keyCode === 229) return
    if (event.key === 'Escape') {
      event.preventDefault()
      navigate('新任务')
      restoreFocus?.()
    }
  }}>
    <h1>搜索</h1>
    <div className="search-form">
      <textarea ref={queryRef} aria-label="搜索查询" placeholder="输入查询内容…" rows={2} value={query}
        onChange={event => { setQuery(event.target.value); setActiveIndex(0) }}
        onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || composing.current || event.keyCode === 229) return
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
            if (optionCount === 0) return
            event.preventDefault()
            moveSelection(event.key)
            return
          }
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault(); submit()
          }
        }} />
      <button className="text-button" aria-label="执行搜索" disabled={busy} onClick={submit}>执行搜索</button>
    </div>
    {notice !== '' && <p className="search-note" role="status">{notice}</p>}
    {outcome !== undefined && <div ref={resultsRef} onKeyDown={event => {
      if (event.nativeEvent.isComposing || composing.current || event.keyCode === 229) return
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
        if (optionCount === 0) return
        event.preventDefault()
        const target = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[data-option-index]') : null
        const raw = target?.getAttribute('data-option-index')
        const current = raw !== null && raw !== undefined && !Number.isNaN(Number(raw)) ? Number(raw) : activeIndex
        moveSelection(event.key, current)
      }
    }}>
      <SearchResult outcome={outcome} activeIndex={activeIndex} onSelect={setActiveIndex} />
    </div>}
    <button className="text-button" onClick={() => { navigate('新任务'); restoreFocus?.() }}>返回任务输入</button>
  </section>
}

// Loop-Q R9 (OBS02/OBS03): the knowledge-centre and sites page shells. No knowledge-store,
// Repo Wiki or sites provider exists yet, so the data area shows the named not-wired reason and
// never an empty-list phrase — "no provider" is not "empty list". The tabs, view toggles and the
// search input structure the page only; nothing here posts, creates or generates.
function notWiredNote(slot: DesktopReadoutKnowledge | undefined, fallbackReason: string): ReactNode {
  if (slot !== undefined && slot.state === 'read') return null
  const reason = slot !== undefined && slot.state === 'unavailable' ? slot.reason : fallbackReason
  return <div className="empty-card"><p className="page-note" role="status">{`知识库服务未接通（${reason}）`}</p></div>
}

/** T09 knowledge list: `read` renders the real local bases; an empty index is its own honest
 *  phrase, not the unavailable note. `unavailable` keeps the named reason and zero rows. */
function knowledgeBasesView(slot: DesktopReadoutKnowledge | undefined): ReactNode {
  if (slot === undefined || slot.state === 'unavailable') return notWiredNote(slot, 'knowledge-store-unavailable')
  if (slot.bases.length === 0) {
    return <div className="empty-card"><p className="page-note" role="status">暂无知识库</p></div>
  }
  return <ul className="knowledge-bases" aria-label="知识库列表">
    {slot.bases.map((base) => (
      <li className="knowledge-base-row" key={base.baseId} data-knowledge-base-id={base.baseId}>
        <strong className="knowledge-base-name">{base.name}</strong>
        <span className="knowledge-base-path">{base.path}</span>
      </li>
    ))}
  </ul>
}

export interface KnowledgeWorkspaceOption {
  readonly workspaceId: string
  readonly title: string
}

/** ADR-0308: the create-knowledge dialog (observed shape only) — the create action answers the
 *  honest T12 refusal; nothing is created. The workspace menu uses the real workspace titles. */
function CreateKnowledgeDialog({ workspaces, onClose, onCreated }: {
  readonly workspaces: readonly KnowledgeWorkspaceOption[]
  readonly onClose: () => void
  /** Called after the store committed. The list still comes from the next state read — the
   *  receipt is not a projection, and this dialog must not paint a row nobody has read back. */
  readonly onCreated?: () => void
}): ReactNode {
  const [name, setName] = useState('')
  const [scope, setScope] = useState<'user' | 'workspace'>('user')
  const [selected, setSelected] = useState<readonly string[]>([])
  const [menuOpen, setMenuOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const canCreate = name.trim() !== '' && (scope === 'user' || selected.length > 0) && !busy
  return <div className="knowledge-dialog" role="dialog" aria-label="创建知识库">
    <header className="knowledge-dialog-header">
      <strong>创建知识库</strong>
      <button type="button" className="icon-button" aria-label="关闭" onClick={onClose}>✕</button>
    </header>
    <label className="mcp-field">名称
      <input aria-label="知识库名称" placeholder="例如：工程手册" maxLength={50} value={name}
        onChange={(event) => setName(event.target.value)} />
    </label>
    <p className="page-note">{name.length}/50</p>
    <fieldset className="knowledge-scope" aria-label="生效范围">
      <label><input type="radio" name="knowledge-scope" aria-label="用户" checked={scope === 'user'}
        onChange={() => setScope('user')} />用户</label>
      <label><input type="radio" name="knowledge-scope" aria-label="工作区" checked={scope === 'workspace'}
        onChange={() => setScope('workspace')} />工作区</label>
    </fieldset>
    {scope === 'user'
      ? <p className="page-note">当前用户的所有现有及未来工作区均可使用此知识库。</p>
      : <div className="knowledge-workspace-scope">
        <button type="button" className="text-button" aria-label="选择工作区" aria-expanded={menuOpen}
          onClick={() => setMenuOpen(value => !value)}>选择工作区</button>
        {menuOpen
          ? <div className="small-menu knowledge-workspace-menu" role="menu" aria-label="工作区列表"
            onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setMenuOpen(false) } }}>
            {workspaces.length === 0
              ? <p className="page-note">暂无工作区</p>
              : workspaces.map((workspace) => <button key={workspace.workspaceId} type="button" role="menuitemcheckbox"
                aria-label={`工作区选项 ${workspace.title}`} aria-checked={selected.includes(workspace.workspaceId)}
                onClick={() => setSelected(selected.includes(workspace.workspaceId)
                  ? selected.filter((id) => id !== workspace.workspaceId)
                  : [...selected, workspace.workspaceId])}>{workspace.title}</button>)}
          </div>
          : null}
        <p className="page-note">至少选择一个可以使用此知识库的工作区。</p>
        {selected.length > 0
          ? <div className="knowledge-chips" aria-label="已选工作区">
            {selected.map((id) => <span className="knowledge-chip" key={id}>
              {workspaces.find((workspace) => workspace.workspaceId === id)?.title ?? id}
            </span>)}
          </div>
          : null}
      </div>}
    {notice !== '' ? <p className="page-note knowledge-dialog-notice" role="status">{notice}</p> : null}
    <footer className="mcp-form-footer">
      <button type="button" className="text-button" aria-label="取消" onClick={onClose}>取消</button>
      <button type="button" className="send-button" aria-label="创建" disabled={!canCreate}
        onClick={() => {
          if (!canCreate) return
          setBusy(true)
          setNotice('')
          void createDesktopKnowledgeBase({
            name: name.trim(),
            scope,
            workspaceRefs: scope === 'user' ? [] : selected,
          }).then((outcome) => {
            setBusy(false)
            if (outcome.ok) {
              // Close on success: the created row belongs to the list, not to this dialog.
              onCreated?.()
              onClose()
              return
            }
            setNotice(`创建未生效（${outcome.code ?? 'knowledge-store-unavailable'}），未创建任何条目。`)
          })
        }}>创建</button>
    </footer>
  </div>
}

export function KnowledgePage({ readoutKnowledge, workspaces = [], onKnowledgeChanged }: {
  readonly readoutKnowledge?: DesktopReadoutKnowledge
  readonly workspaces?: readonly KnowledgeWorkspaceOption[]
  /** Re-read `/.sage/state` after a committed create. The receipt is not a projection. */
  readonly onKnowledgeChanged?: () => void
}): ReactNode {
  const [view, setView] = useState<'知识库' | 'Repo Wiki'>('知识库')
  const [layout, setLayout] = useState<'卡片' | '列表'>('卡片')
  const [kbQuery, setKbQuery] = useState('')
  const [wikiFilter, setWikiFilter] = useState<'全部' | '已生成' | '未生成'>('全部')
  const [wikiQuery, setWikiQuery] = useState('')
  const [wikiLayout, setWikiLayout] = useState<'卡片' | '列表'>('卡片')
  // QDR.OBS02.repo-wiki.setup exit: the configuration page returns to the DEFAULT 全部/卡片 page
  // and does not keep the earlier list choice. So the selection and the layout reset together.
  const [wikiSelected, setWikiSelected] = useState<string | null>(null)
  const [filterOpen, setFilterOpen] = useState(false)
  const [filter, setFilter] = useState<string>('全部工作区')
  const [creating, setCreating] = useState(false)
  const [topNote, setTopNote] = useState('')
  return <section className="knowledge-page" aria-label="知识中心">
    <div className="knowledge-topbar">
      <div className="page-tabs" role="tablist" aria-label="知识视图">
        <button type="button" role="tab" aria-label="知识库" aria-selected={view === '知识库'} className={view === '知识库' ? 'active' : ''}
          onClick={() => { setView('知识库'); setTopNote('') }}>知识库</button>
        <button type="button" role="tab" aria-label="Repo Wiki" aria-selected={view === 'Repo Wiki'} className={view === 'Repo Wiki' ? 'active' : ''}
          onClick={() => { setView('Repo Wiki'); setWikiSelected(null); setWikiLayout('卡片'); setTopNote('') }}>Repo Wiki</button>
      </div>
      <div className="knowledge-topbar-tools">
        <button type="button" className="text-button" aria-label="刷新"
          onClick={() => setTopNote('知识库刷新尚未接通（knowledge-store-unavailable）。')}>刷新</button>
        <button type="button" className="text-button" aria-label="问题反馈"
          onClick={() => setTopNote('问题反馈尚未接通：不会提交任何内容。')}>问题反馈</button>
        {view === '知识库'
          ? <input aria-label="搜索知识库" placeholder="搜索知识库" value={kbQuery}
            onChange={(event) => setKbQuery(event.target.value)} />
          : <input aria-label="搜索 Repo Wiki 项目" placeholder="搜索项目" value={wikiQuery}
            onChange={(event) => setWikiQuery(event.target.value)} />}
      </div>
    </div>
    <h1>知识中心</h1>
    {view === '知识库'
      ? <>
        <div className="page-tools" aria-label="知识库工具">
          {/* The menu is `position: absolute; bottom: 100%`, so it needs a positioned ancestor of
              its own. Without one it resolved against `.product-surface` and landed above the
              viewport (measured 2026-10-24: menu at y=-32.5, its only option centred at y=-11.25).
              The extensions page already wraps its add-menu this way. */}
          <div className="relative">
            <button type="button" className="text-button" aria-label="全部工作区" aria-expanded={filterOpen}
              aria-haspopup="menu" onClick={() => setFilterOpen(value => !value)}>{filter}</button>
            {filterOpen
              ? <div className="small-menu" role="menu" aria-label="工作区筛选">
                {['全部工作区', ...workspaces.map((workspace) => workspace.title)].map((label) => <button
                  key={label} type="button" role="menuitemradio" aria-checked={filter === label}
                  onClick={() => { setFilter(label); setFilterOpen(false) }}>{label}</button>)}
              </div>
              : null}
          </div>
          <button type="button" className="primary-button" aria-label="创建知识库" onClick={() => setCreating(true)}><Icon name="plus" size={13} />创建知识库</button>
          {(['卡片', '列表'] as const).map(label => <button key={label} type="button" aria-pressed={layout === label}
            className={layout === label ? 'active' : ''} onClick={() => setLayout(label)}>{label}</button>)}
        </div>
        {knowledgeBasesView(readoutKnowledge)}
        {topNote !== '' ? <p className="page-note" role="status">{topNote}</p> : null}
        {creating ? <div className="settings-modal-backdrop" role="presentation"><CreateKnowledgeDialog workspaces={workspaces} onClose={() => setCreating(false)}
          {...(onKnowledgeChanged === undefined ? {} : { onCreated: onKnowledgeChanged })} /></div> : null}
      </>
      : <RepoWikiPane
        filter={wikiFilter}
        onFilter={setWikiFilter}
        layout={wikiLayout}
        onLayout={setWikiLayout}
        query={wikiQuery}
        selected={wikiSelected}
        onSelect={setWikiSelected}
        readoutKnowledge={readoutKnowledge}
        topNote={topNote}
        onNote={setTopNote}
      />}
  </section>
}

/** QDR.OBS02.repo-wiki.setup / knowledge-cards(.wide): the ungenerated Repo Wiki workspace.
 *
 *  Observation: a left directory column (disabled search, the Wiki page and knowledge-card
 *  entries, and an ungenerated empty state) and a right configuration column (language pair
 *  with 中文 selected, auto-update off and disabled, Git-repos-only note, auto-export off,
 *  agent reference on, and a 生成 primary action). Nothing generates here: 生成 answers the
 *  honest refusal because no Repo Wiki provider exists.
 */
function RepoWikiPane({ filter, onFilter, layout, onLayout, query, selected, onSelect, readoutKnowledge, topNote, onNote }: {
  readonly filter: '全部' | '已生成' | '未生成'
  readonly onFilter: (next: '全部' | '已生成' | '未生成') => void
  readonly layout: '卡片' | '列表'
  readonly onLayout: (next: '卡片' | '列表') => void
  /** The page's search box holds the query; the pane is what narrows the rows with it. */
  readonly query: string
  /** QDR.OBS02.repo-wiki.setup: which project's configuration page is open, if any. */
  readonly selected: string | null
  readonly onSelect: (workspaceId: string | null) => void
  readonly readoutKnowledge?: DesktopReadoutKnowledge | undefined
  readonly topNote: string
  readonly onNote: (note: string) => void
}): ReactNode {
  const [section, setSection] = useState<'页面' | '知识卡片'>('页面')
  const [language, setLanguage] = useState<'English' | '简体中文'>('简体中文')
  const [wide, setWide] = useState(false)
  const cards = section === '知识卡片'
  // Read through on every render: the rows are the state read's own answer, and a filter that
  // hid them would be a second truth about the same fact.
  // `null` means the slot is absent or unavailable — NOT an empty project list. Rendering the
  // empty phrase there would word "cannot read" as "there are none", which is the one thing this
  // page must never do. Only a true `read` may produce rows or an empty phrase.
  const repoRead = readoutKnowledge !== undefined && readoutKnowledge.state === 'read'
  const repoProjects = repoRead ? readoutKnowledge.repoWiki.projects : []
  // The filter is the tool row's own state. Wiring it here is what keeps the rows and the
  // pressed button from saying two different things — before this the button only changed its
  // own `aria-pressed` while every row stayed visible.
  const statusProjects = filter === '全部'
    ? repoProjects
    : repoProjects.filter((project) => (filter === '已生成' ? project.status === 'generated' : project.status !== 'generated'))
  // QDR.OBS02.repo-wiki.search.empty: the query narrows the same rows the filter narrowed.
  // The observed no-match state is its own phrase with its own hint, not the no-projects phrase:
  // "the query matched nothing" and "there is nothing" are two facts, and the reading column
  // must not collapse them into one.
  const needle = query.trim().toLowerCase()
  const visibleProjects = needle === ''
    ? statusProjects
    : statusProjects.filter((project) => project.title.toLowerCase().includes(needle))
  const searchMissed = needle !== '' && statusProjects.length > 0 && visibleProjects.length === 0
  // QDR.OBS02.repo-wiki.setup: a chosen project opens its own configuration page. The row is the
  // only way in — before this the rows were plain text and the observed page was unreachable.
  const selectedProject = selected === null ? null : repoProjects.find((project) => project.workspaceId === selected) ?? null
  return <>
    <p className="page-note">将代码转化为 Repo Wiki／涵盖技术栈与架构。</p>
    <div className="page-tools" aria-label="Repo Wiki 筛选">
      {(['全部', '已生成', '未生成'] as const).map(label => <button key={label} type="button" aria-pressed={filter === label}
        className={filter === label ? 'active' : ''} onClick={() => onFilter(label)}>{label}</button>)}
      <div className="page-tools" aria-label="Repo Wiki 视图切换">
        {(['卡片', '列表'] as const).map(label => <button key={label} type="button" aria-pressed={layout === label}
          className={layout === label ? 'active' : ''} onClick={() => onLayout(label)}>{label}</button>)}
      </div>
      {/* The observed wide view moves the reading controls to the top bar and offers the way back. */}
      {wide ? <button type="button" className="text-button" aria-label="打开侧边栏"
        onClick={() => setWide(false)}>打开侧边栏</button> : null}
    </div>
    <div className="repo-wiki-layout" data-wide={wide ? 'true' : 'false'}>
      <aside className="repo-wiki-directory" aria-label="Wiki 目录">
        <input aria-label={cards ? '搜索知识卡片' : '搜索 Wiki 页面'}
          placeholder={cards ? '搜索知识卡片' : '搜索 Wiki 页面'} disabled />
        <div className="repo-wiki-entries" role="group" aria-label="Wiki 层级">
          {(['页面', '知识卡片'] as const).map(label => <button key={label} type="button"
            aria-pressed={section === label} className={section === label ? 'active' : ''}
            onClick={() => setSection(label)}>{label}</button>)}
        </div>
        {/* The ungenerated rows the state read already carries. Before this, the pane called
            `notWiredNote` and nothing else: `repoWiki.projects` was computed in composition, parsed
            in client.ts, and then never read — the data reached the renderer and stopped there.
            With a project chosen, the observed setup page replaces the rows with that project's
            ungenerated state: the directory is the chosen project's, not the catalogue's. */}
        {selectedProject !== null || visibleProjects.length === 0
          // The empty phrase keeps its original wording and carries no `role="status"`: the
          // named store note below already owns the status slot, and a second status here would
          // both shadow it for `querySelector('[role="status"]')` and assert a second fact.
          ? <p className="page-note">
            {selectedProject !== null
              ? (cards ? '还没有知识卡片' : '还没有生成 Wiki 页面')
              : searchMissed
              // The observed no-match copy, verbatim: the hint belongs to a query that missed,
              // not to a filter that had nothing to show in the first place.
              ? '没有匹配的 Repo Wiki 项目。尝试调整搜索词或生成状态。'
              : repoRead && repoProjects.length > 0
                // A filter that matched nothing is not the same fact as having nothing at all.
                ? `没有${filter}的项目`
                : (cards ? '还没有知识卡片' : '还没有生成 Wiki 页面')}
          </p>
          : <ul className="repo-wiki-projects" aria-label="Repo Wiki 项目" data-layout={layout}>
            {visibleProjects.map((project) => <li className="repo-wiki-project" key={project.workspaceId}
              data-repo-wiki-status={project.status}>
              {/* The row is the way into the project's own configuration page. Until now it was
                  plain text, so the observed setup page could not be reached at all. */}
              <button type="button" className="repo-wiki-project-title" onClick={() => onSelect(project.workspaceId)}>
                {project.title}
              </button>
              <small className="repo-wiki-project-state">
                {project.status === 'ungenerated'
                  ? '未生成'
                  : project.status === 'generated'
                    ? `已生成 · ${String(project.pageCount)} 页 · ${String(project.cardCount)} 张卡片`
                    : '生成失败'}
              </small>
              <button type="button" className="text-button" onClick={() => onSelect(project.workspaceId)}>去生成</button>
            </li>)}
          </ul>}
        <p className="page-note">
          {cards ? '在右侧完成配置并生成知识卡片' : '在右侧完成配置并生成 Repo Wiki'}
        </p>
      </aside>
      {wide ? null : <section className="repo-wiki-config" aria-label={cards ? '生成知识卡片' : '生成 Repo Wiki'}>
        {/* QDR.OBS02.repo-wiki.setup: with a project chosen, the configuration is scoped to it and
            the heading names that project. The id the caller chose may be absent from the read —
            then the title stays the section's own name rather than inventing one. */}
        <h2>{cards ? '生成知识卡片' : '生成 Repo Wiki'}{selectedProject === null ? '' : ` · ${selectedProject.title}`}</h2>
        <p className="page-note">
          {/* The observation puts the joint-generation sentence in the Repo Wiki column only:
              the knowledge-card section is what replaces that column, and it carries the export
              path instead. Copying the sentence here states the same fact twice, in the one place
              the observed screen shows the export target. */}
          {cards ? '知识卡片导出到 .qoder/repowiki/knowledge。' : 'Wiki 与知识卡片共同生成、共同更新。'}
        </p>
        <fieldset className="page-tools" aria-label="语言">
          {(['English', '简体中文'] as const).map(label => <button key={label} type="button"
            aria-pressed={language === label} className={language === label ? 'active' : ''}
            onClick={() => setLanguage(label)}>{label}</button>)}
        </fieldset>
        <label className="automation-check"><input type="checkbox" aria-label="自动更新" checked={false} disabled readOnly />
          自动更新（仅支持 Git 仓库）</label>
        <label className="automation-check"><input type="checkbox" aria-label="自动导出" checked={false} disabled readOnly />
          自动导出</label>
        <label className="automation-check"><input type="checkbox" aria-label="智能体引用" checked disabled readOnly />
          允许智能体引用</label>
        {cards
          ? <button type="button" className="text-button" aria-label="宽阅读视图" aria-pressed={wide}
            onClick={() => setWide(value => !value)}>宽阅读视图</button>
          : null}
        <button type="button" className="primary-button" aria-label="生成"
          onClick={() => onNote(cards
            ? '生成知识卡片尚未接通：Repo Wiki provider 未建立；不会生成任何内容。'
            : '生成 Repo Wiki 尚未接通：Repo Wiki provider 未建立；不会生成任何内容。')}>生成</button>
      </section>}
    </div>
    {notWiredNote(readoutKnowledge, 'knowledge-store-unavailable')}
    {topNote !== '' ? <p className="page-note" role="status">{topNote}</p> : null}
  </>
}

export function SitesPage(): ReactNode {
  const [view, setView] = useState<'我的站点' | '共享给我的'>('我的站点')
  const [layout, setLayout] = useState<'卡片' | '列表'>('卡片')
  const [query, setQuery] = useState('')
  const [note, setNote] = useState('')
  return <section className="sites-page" aria-label="站点">
    <div className="sites-topbar">
      <div className="page-tabs sites-tabs" role="tablist" aria-label="站点视图">
        <button type="button" role="tab" aria-label="我的站点" aria-selected={view === '我的站点'} className={view === '我的站点' ? 'active' : ''}
          onClick={() => { setView('我的站点'); setNote('') }}>我的站点</button>
        <button type="button" role="tab" aria-label="共享给我的" aria-selected={view === '共享给我的'} className={view === '共享给我的' ? 'active' : ''}
          onClick={() => { setView('共享给我的'); setNote('') }}>共享给我的</button>
      </div>
      <div className="page-tools">
        <input aria-label="搜索站点" placeholder="搜索站点" value={query} onChange={(event) => setQuery(event.target.value)} />
        <button type="button" className="primary-button" aria-label="添加站点"
          onClick={() => setNote('添加站点尚未接通：不会新建任何站点。')}><Icon name="plus" size={13} />添加站点</button>
        <div className="page-tools" role="group" aria-label="站点视图切换">
          {(['卡片', '列表'] as const).map((label) => <button key={label} type="button" aria-pressed={layout === label}
            className={layout === label ? 'active' : ''} onClick={() => setLayout(label)}>{label}</button>)}
        </div>
      </div>
    </div>
    <h1>站点</h1>
    <div className="empty-card"><p className="page-note" role="status">站点服务未接通（sites-store-unavailable）</p></div>
    {note !== '' ? <p className="page-note" role="status">{note}</p> : null}
  </section>
}

/** QDR.P03.create.empty: the new-automation form, observed shape only.
 *
 *  The observation lists the two-column layout and every control, and says the create button is
 *  disabled in the default state. Nothing here schedules or creates: 创建 answers the honest
 *  refusal because the automation service is not wired. 到期日 is present and off (the
 *  observation recorded it as closed), 执行授权 defaults to on (the observation recorded that).
 */
function AutomationForm({ onClose }: { readonly onClose: () => void }): ReactNode {
  const [name, setName] = useState('')
  const [task, setTask] = useState('')
  const [context, setContext] = useState('')
  const [workspace, setWorkspace] = useState('')
  const [model, setModel] = useState('')
  const [mode, setMode] = useState<'编程' | '通用'>('编程')
  const [time, setTime] = useState('09:00')
  const [timezone, setTimezone] = useState('Asia/Shanghai')
  const [expires, setExpires] = useState(false)
  const [mergeOutput, setMergeOutput] = useState(false)
  const [authorized, setAuthorized] = useState(true)
  const [notice, setNotice] = useState('')
  const canCreate = name.trim() !== '' && task.trim() !== ''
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
        <input aria-label="工作区" value={workspace} onChange={(event) => setWorkspace(event.target.value)} />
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
      <button type="button" className="send-button" aria-label="创建" disabled={!canCreate}
        onClick={() => setNotice('创建尚未接通：自动化服务未建立；不会创建或安排任何任务。')}>创建</button>
    </footer>
  </div>
}

function AutomationPage({ onBack }: { readonly onBack: () => void }): ReactNode {
  const [tab, setTab] = useState<'自动化' | '模板' | '执行记录'>('自动化')
  const [scope, setScope] = useState<'全部' | '本地' | '云端'>('全部')
  const [note, setNote] = useState('')
  const [creating, setCreating] = useState(false)
  return <section className="automation-page" aria-label="自动化">
    <header className="automation-header">
      <div>
        <h1>自动化</h1>
        <p className="page-note">按计划自动启动 Agent 工作，并集中查看每次执行结果。</p>
      </div>
      <div className="page-tools">
        <button type="button" className="primary-button" aria-label="新建自动化"
          onClick={() => setCreating(true)}><Icon name="plus" size={13} />新建自动化</button>
        <button type="button" className="text-button" onClick={onBack}>返回任务输入</button>
      </div>
    </header>
    <div className="automation-banner" role="note">
      <div>
        <strong>保持设备唤醒</strong>
        <span>运行期间阻止系统休眠，避免错过计划或中断任务（尚未接通）。</span>
      </div>
      <button type="button" className="switch-pill" role="switch" aria-checked={false} disabled aria-label="保持设备唤醒" />
    </div>
    <div className="market-filter-row">
      <div className="page-tabs" role="tablist" aria-label="自动化视图">
        {(['自动化', '模板', '执行记录'] as const).map((label) => <button key={label} type="button" role="tab"
          aria-label={`自动化页签 ${label}`} aria-selected={tab === label} className={tab === label ? 'active' : ''}
          onClick={() => setTab(label)}>{label}</button>)}
      </div>
      <div className="page-tools market-sort" role="group" aria-label="自动化筛选">
        {(['全部', '本地', '云端'] as const).map((label) => <button key={label} type="button"
          aria-pressed={scope === label} className={scope === label ? 'active' : ''}
          onClick={() => setScope(label)}>{label}</button>)}
        <span className="control-item-badge">最新创建</span>
      </div>
    </div>
    <section className="empty-card outstanding-feature" role="status">
      <p>自动化尚未接通。暂时不能安排任务或启动定时运行。</p>
    </section>
    {note !== '' ? <p className="page-note" role="status">{note}</p> : null}
    {creating ? <div className="settings-modal-backdrop" role="presentation"><AutomationForm onClose={() => setCreating(false)} /></div> : null}
  </section>
}

function UsageEntry(): ReactNode {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const close = () => { setOpen(false); setNote(''); opener.current?.focus() }
  useEffect(() => {
    if (!open) return
    dialog.current?.querySelector<HTMLButtonElement>('button')?.focus()
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) { setOpen(false); setNote('') }
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  return <div className="usage-root" ref={root}
    onKeyDown={open ? (event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close() } } : undefined}>
    <button type="button" ref={opener} className="sidebar-row" aria-label="用量" aria-haspopup="dialog" aria-expanded={open}
      onClick={() => { if (open) close(); else setOpen(true) }}><Icon name="monitor" />用量</button>
    {open ? <div className="small-menu usage-menu" ref={dialog} tabIndex={-1} role="dialog" aria-label="用量">
      <p className="usage-heading">套餐额度</p>
      <p className="usage-row" role="status">用量读数未接通（usage-provider-unavailable）</p>
      <p className="usage-heading">资源包</p>
      <p className="usage-row">资源包读数未接通</p>
      <div className="usage-actions">
        <button type="button" className="text-button" aria-label="刷新用量"
          onClick={() => setNote('刷新尚未接通：不会请求任何用量服务。')}>刷新</button>
        <button type="button" className="text-button" aria-label="用量详情"
          onClick={() => setNote('详情尚未接通：不会打开外部页面。')}>详情</button>
      </div>
      {note !== '' ? <p className="usage-row" role="status">{note}</p> : null}
    </div> : null}
  </div>
}

type WorkspaceSummaryCard = { readonly bound: true; readonly title: string; readonly path: string } | { readonly bound: false }

// T03: the home card shows the real bound workspace only when the read itself proves every step:
// an active context, a read link state carrying a default link for that matter, and that workspace
// present in the list. Any other shape keeps the honest "not yet read" wording — no inference.
function workspaceSummaryOf(state: DesktopReadState): WorkspaceSummaryCard {
  if (state.kind !== 'read') return { bound: false }
  const { activeContext, matterLinks, workspaces } = state
  if (activeContext?.state !== 'active' || matterLinks?.state !== 'read' || workspaces?.state !== 'read') return { bound: false }
  const link = matterLinks.links.find(item => item.matterRef === activeContext.matterId && item.isDefault)
  if (link === undefined || link.workspaceRef !== activeContext.workspaceRef) return { bound: false }
  const entry = workspaces.entries.find(item => item.workspaceId === activeContext.workspaceRef)
  return entry === undefined ? { bound: false } : { bound: true, title: entry.title, path: entry.path }
}

export interface DesktopAccountState {
  readonly read: DesktopBootstrapRead | { readonly kind: 'loading' }
  readonly busy: boolean
  readonly onAction: (action: 'login' | 'logout') => Promise<void>
  readonly onRefresh: () => Promise<void>
}

// Sanbao Controls.tsx:199–234 account menu: structure only — the status and the two auth acts
// come from the local-system bootstrap read; login fires only from the explicit menu click.
// ADR-0305: the quick appearance submenu (OBS04) — the same controller the settings page uses.
// The four observed entries map to theme (明暗模式), language, fontStyle and contentWidth; the
// theme palettes / text size / ui scale stay N/A by ADR-0283 and are deliberately absent.
const QUICK_APPEARANCE_FIELDS = [
  { key: 'theme', label: '明暗模式' },
  { key: 'language', label: '语言' },
  { key: 'fontStyle', label: '字体风格' },
  { key: 'contentWidth', label: '内容宽度' },
] as const

function AccountEntry({ account, navigate, preferences }: { readonly account: DesktopAccountState, readonly navigate: (page: Page) => void, readonly preferences: DevicePreferencesController }): ReactNode {
  const [open, setOpen] = useState(false)
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const [preferenceState, setPreferenceState] = useState(() => preferences.snapshot())
  useEffect(() => preferences.subscribe(setPreferenceState), [preferences])
  const root = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const close = () => { setOpen(false); opener.current?.focus() }
  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  const keys = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    const items = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? [])
    if (!items.length) return
    event.preventDefault()
    const index = items.findIndex(item => item === document.activeElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
      : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
    items[next]?.focus()
  }
  const identity = account.read.kind === 'read'
    ? ({ 'signed-in': '已登录', 'signed-out': '未登录', pending: '登录中' } as const)[account.read.state.auth]
    : '身份状态未知'
  const runtime = account.read.kind === 'read'
    ? ({ ready: '已连接', recovering: '恢复中', unavailable: '不可用' } as const)[account.read.state.runtime]
    : null
  return <div className="account-root" ref={root} onKeyDown={open ? keys : undefined}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
    <button className="account-row" ref={opener} aria-label="账号与设置" aria-haspopup="menu"
      aria-expanded={open} aria-controls={open ? 'sage-account-menu' : undefined}
      onClick={() => { if (open) close(); else setOpen(true) }}>
      <span className="avatar" aria-hidden="true">?</span><span><strong>账号与设置</strong><small>{identity}</small></span><Icon name="settings" size={15} />
    </button>
    {open && <div className="small-menu account-menu" id="sage-account-menu" ref={menu} role="menu" aria-label="账号菜单">
      <p className="account-menu-status">身份：{identity}{runtime === null ? '' : ` · 运行时：${runtime}`}</p>
      {account.read.kind === 'read' && (account.read.state.identityFailure === 'identity-refresh-unavailable'
        || account.read.state.identityFailure === 'identity-refresh-rejected')
        ? <p className="account-menu-status" role="status">会话自动续期失败，请重新登录。</p>
        : null}
      {account.read.kind === 'read' && account.read.state.auth === 'signed-out' && <button type="button" role="menuitem" aria-label="登录"
        disabled={account.busy} onClick={() => { void account.onAction('login') }}>登录</button>}
      {account.read.kind === 'read' && account.read.state.auth === 'signed-in' && <button type="button" role="menuitem" aria-label="退出登录"
        disabled={account.busy} onClick={() => { void account.onAction('logout') }}>退出登录</button>}
      {account.read.kind !== 'read' && <button type="button" role="menuitem" aria-label="重新读取账号状态"
        disabled={account.busy} onClick={() => { void account.onRefresh() }}>重新读取账号状态</button>}
      {account.read.kind === 'read' && account.read.state.auth === 'pending' && <button type="button" role="menuitem" aria-label="重新读取身份状态"
        disabled={account.busy} onClick={() => { void account.onRefresh() }}>重新读取身份状态</button>}
      <button type="button" role="menuitem" aria-label="外观" aria-haspopup="menu" aria-expanded={appearanceOpen}
        onClick={() => setAppearanceOpen(value => !value)}>外观</button>
      {appearanceOpen && <div className="small-menu appearance-menu" role="menu" aria-label="快捷外观">
        {preferenceState.read.kind !== 'read'
          ? <p className="appearance-note">偏好不可读（{preferenceState.read.code ?? 'device-preferences-unavailable'}）</p>
          : QUICK_APPEARANCE_FIELDS.map((field) => <label key={field.key} className="appearance-field">
            {field.label}
            <select
              aria-label={field.label}
              value={preferenceState.read.kind === 'read' ? preferenceState.read.value.requested[field.key] : ''}
              disabled={preferenceState.saving}
              onChange={(event) => { void preferences.save({ [field.key]: event.target.value } as DevicePreferencePatch) }}
            >
              {(DEVICE_PREFERENCE_OPTIONS[field.key] as readonly string[]).map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>)}
      </div>}
      <button type="button" role="menuitem" aria-label="账号与设置页" onClick={() => { close(); navigate('账号与设置') }}>账号与设置</button>
    </div>}
  </div>
}

function Sidebar({ page, navigate, account, preferences, workspaceTitle, searchTrigger }: { readonly page: Page; readonly navigate: (page: Page) => void; readonly account: DesktopAccountState; readonly preferences: DevicePreferencesController; /** P7-O3: the bound workspace's real title; undefined = not yet read (never the literal fallback). */ readonly workspaceTitle?: string; readonly searchTrigger?: RefObject<HTMLButtonElement | null> }): ReactNode {
  const [collapsed, setCollapsed] = useState(false)
  const row = (label: Page, icon: DesktopIconName) => <button type="button"
    className={`sidebar-row ${page === label ? 'active' : ''}`} aria-label={label}
    aria-current={page === label ? 'page' : undefined} onClick={() => navigate(label)}><Icon name={icon} />{label}</button>
  return <aside className={`product-sidebar ${collapsed ? 'collapsed' : ''}`} aria-label="桌面侧栏">
    <div className="sidebar-top">
      {/* Reserve source titlebar geometry; native window controls remain main-owned. */}
      <span className="window-dots" aria-hidden="true" />
      <button className="icon-button" aria-label={collapsed ? '展开侧栏' : '收起侧栏'} aria-expanded={!collapsed}
        aria-controls="desktop-sidebar-content" onClick={() => setCollapsed(value => !value)}><Icon name="panel" /></button>
    </div>
    <nav id="desktop-sidebar-content" className="sidebar-content" aria-label="主导航" hidden={collapsed}>
      <div className="mode-tabs" aria-label="任务模式">
        <button className={page !== '通用' ? 'active' : ''} aria-pressed={page !== '通用'} onClick={() => navigate('新任务')}><Icon name="code" size={14} />编程</button>
        <button className={page === '通用' ? 'active' : ''} aria-pressed={page === '通用'} onClick={() => navigate('通用')}><Icon name="globe" size={14} />通用</button>
      </div>
      <div className="sidebar-primary">
        <button className="sidebar-row new-task" aria-label="新任务" aria-current={page === '新任务' ? 'page' : undefined} onClick={() => navigate('新任务')}><Icon name="plus" />新任务</button>
        <button type="button" ref={searchTrigger} className={`sidebar-row ${page === '搜索' ? 'active' : ''}`} aria-label="搜索"
          aria-current={page === '搜索' ? 'page' : undefined} onClick={() => navigate('搜索')}><Icon name="search" />搜索</button>
        <div className="sidebar-label">工作区<button className="icon-button" aria-label="新建工作区" onClick={() => navigate('工作区')}><Icon name="plus" /></button></div>
        <button className="sidebar-row workspace-row" aria-label="工作区" onClick={() => navigate('工作区')}><span className="workspace-mark"><Icon name="folder" size={14} /></span><span>{workspaceTitle !== undefined ? workspaceTitle : '工作区待接入'}</span><Icon name="down" size={12} /></button>
      </div>
      <div className="sidebar-bottom">
        {navigation.map(item => <div key={item.label}>{row(item.label, item.icon)}</div>)}
        <UsageEntry />
        <div className="sidebar-divider" />
        <AccountEntry account={account} navigate={navigate} preferences={preferences} />
      </div>
    </nav>
  </aside>
}

function HomeContent({ navigate, suggest, workspace, availableWorkspaces = [], boundWorkspaceId }: {
  readonly navigate: (page: Page) => void
  readonly suggest: (text: string) => void
  readonly workspace: WorkspaceSummaryCard
  readonly availableWorkspaces?: readonly { readonly workspaceId: string; readonly title: string }[]
  readonly boundWorkspaceId?: string
}): ReactNode {
  const [tab, setTab] = useState<'会话' | 'Credits'>('会话')
  return <div className="welcome-content">
    <div className="welcome-heading"><TreeStamp /></div>
    <div className="workspace-summary" aria-label={workspace.bound ? '当前绑定的workspace' : '工作区状态未知'}>
      <span className="workspace-mark"><Icon name="folder" size={14} /></span>
      {workspace.bound
        ? <><div><strong>{workspace.title}</strong><span>{workspace.path}</span></div><small>已绑定</small></>
        : <><div><strong>工作区待接入</strong><span>绑定状态未知</span></div><small>尚未读取</small></>}
    </div>
    {availableWorkspaces.length > 0
      ? <div className="workspace-chips" aria-label="可用工作区">
        {availableWorkspaces.map((entry) => <button key={entry.workspaceId} type="button" className="workspace-chip"
          aria-label={`打开工作区 ${entry.title}`}
          aria-current={boundWorkspaceId === entry.workspaceId ? 'true' : undefined}
          onClick={() => navigate('工作区')}><Icon name="folder" size={12} />{entry.title}</button>)}
      </div>
      : null}
    <section className="activity-card" aria-label="活动概览">
      <div className="activity-heading"><div className="activity-tabs" aria-label="活动类型">
        {(['会话', 'Credits'] as const).map(label => <button key={label} className={tab === label ? 'active' : ''}
          aria-pressed={tab === label} onClick={() => setTab(label)}>{label}</button>)}
      </div></div>
      {/* Keep the heatmap footprint, never synthesize contribution cells or zero counts. */}
      <div className="activity-unavailable" role="status"><span>{tab}活动数据不可用</span><small>活动统计准备好后会自动显示</small></div>
      <div className="activity-caption"><span>从一个想法，开始新的探索</span><span>数据接入后自动显示</span></div>
    </section>
    <div className="welcome-prompts">
      <button onClick={() => suggest('帮我梳理一个想法')}><Icon name="chat" size={14} />帮我梳理一个想法</button>
      <button onClick={() => suggest('制作一个小工具')}><Icon name="code" size={14} />制作一个小工具</button>
      <button onClick={() => navigate('自动化')}><Icon name="clock" size={14} />安排一项自动化</button>
    </div>
  </div>
}

/** ADR-0311: the observed file-candidates submenu state (O02.files.menu.open). */
type FilesMenuState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'read'; readonly entries: readonly DesktopFileCandidate[]; readonly truncated: boolean }
  | { readonly kind: 'refused'; readonly code: string }

function ContextMenu({ notice, workspaceRoot, matterRef }: {
  readonly notice: (message: string) => void
  readonly workspaceRoot?: string
  /** The active matter, needed by the file-reference half: a workspace path alone cannot
   *  identify a scope, so main binds the reference to this matter. */
  readonly matterRef?: string
}): ReactNode {
  const [open, setOpen] = useState(false)
  // ADR-0311: the 工作区文件 submenu — real candidates from the T03 route. The local substring
  // filter is an inference of this implementation: the observation verified NO filtering
  // behavior at all (neither server-side nor local); it is registered as such in the blockers.
  const [filesOpen, setFilesOpen] = useState(false)
  const [filesQuery, setFilesQuery] = useState('')
  const [files, setFiles] = useState<FilesMenuState>({ kind: 'idle' })
  // Picking a candidate mints a reference. The reference is run-local (main keeps it in memory),
  // so what this menu can honestly report is "referenced" or the service's own refusal — never
  // a promise that the file's contents are now attached.
  const [referenceBusy, setReferenceBusy] = useState<string | null>(null)
  const [referenceNote, setReferenceNote] = useState<string | null>(null)
  /**
   * The last reference this menu minted, plus what reading it produced. Kept so `/use` has a
   * subject: a reference is a run-local handle, and its whole purpose is that one later read
   * can pull the file's text through main without the renderer ever holding a path.
   */
  const [reference, setReference] = useState<{ readonly referenceId: string; readonly name: string } | null>(null)
  const [useNote, setUseNote] = useState<string | null>(null)
  const [useBusy, setUseBusy] = useState(false)
  const filesItem = useRef<HTMLButtonElement>(null)
  const filesInput = useRef<HTMLInputElement>(null)
  const filesEpoch = useRef(0)
  const root = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  // Every close path goes through the same reset: a stale submenu must never resurface on reopen.
  const resetSubmenu = () => { setFilesOpen(false); setFilesQuery(''); setFiles({ kind: 'idle' }); filesEpoch.current += 1 }
  const close = () => { setOpen(false); resetSubmenu(); opener.current?.focus() }
  const openFilesMenu = () => {
    if (workspaceRoot === undefined) return
    setFilesOpen(true)
    setFilesQuery('')
    setFiles({ kind: 'loading' })
    const epoch = ++filesEpoch.current
    void listDesktopFileCandidates(workspaceRoot, '').then((result) => {
      // A slower earlier open must never overwrite a newer one's result.
      if (epoch !== filesEpoch.current) return
      setFiles(result.state === 'read'
        ? { kind: 'read', entries: result.entries, truncated: result.truncated }
        : { kind: 'refused', code: result.code })
    })
  }
  const backToRoot = () => { resetSubmenu(); filesItem.current?.focus() }
  /**
   * Mint one reference for the picked candidate. The route answers a record (id + opaque
   * version); the file's contents stay in main until a draft is generated from it. So this
   * reports "已引用" — not "已附加" — and a refusal keeps its own code.
   */
  const takeReference = async (entry: DesktopFileCandidate) => {
    if (workspaceRoot === undefined || matterRef === undefined) return
    if (referenceBusy !== null) return
    setReferenceBusy(entry.path)
    setReferenceNote(null)
    try {
      const outcome = await createDesktopFileReference(workspaceRoot, entry.path)
      if (outcome.kind === 'created') {
        setReference({ referenceId: outcome.reference.referenceId, name: entry.name })
        setUseNote(null)
        setReferenceNote(`已引用：${entry.name}（引用只在本次运行有效，重启后失效）。`)
      } else if (outcome.kind === 'unknown') {
        setReferenceNote('引用未完成（网络或超时）——未附加任何内容，草稿已保留。')
      } else {
        setReferenceNote(`引用被拒绝（${outcome.code}）——未附加任何内容，草稿已保留。`)
      }
    } finally {
      setReferenceBusy(null)
    }
  }
  /**
   * Read the file's current text through the reference.
   *
   * `stale` is the case this route exists for: the source changed since the reference was
   * minted, so the service answers `stale` with **no text**. The note therefore never keeps a
   * previous read on screen next to a stale badge — it replaces it, because showing the old
   * text beside "源已变更" is how a user copies yesterday's file into today's draft.
   */
  const useReference = async () => {
    if (reference === null || useBusy) return
    setUseBusy(true)
    setUseNote(null)
    try {
      const outcome = await useDesktopFileReference(reference.referenceId)
      if (outcome.kind === 'live') {
        setUseNote(outcome.text === null
          ? '引用仍有效，但服务未返回文本内容（该文件不是文本）。'
          : `已读取 ${String(outcome.text.length)} 个字符。`)
      } else if (outcome.kind === 'stale') {
        setUseNote(`源已变更（${outcome.code}）——旧内容已作废，请重新引用后再读。`)
        setReference(null)
      } else if (outcome.kind === 'unknown') {
        setUseNote('读取未完成（网络或超时）——内容未核验。')
      } else {
        setUseNote(`读取被拒绝（${outcome.code}）——引用可能已随重启失效。`)
      }
    } finally {
      setUseBusy(false)
    }
  }
  useEffect(() => {
    if (filesOpen) filesInput.current?.focus()
  }, [filesOpen])
  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) { setOpen(false); resetSubmenu() }
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  const keys = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return }
    // While the file submenu is open the root item cycling stays quiet; Left returns to the root.
    if (filesOpen) {
      if (event.key === 'ArrowLeft') { event.preventDefault(); event.stopPropagation(); backToRoot() }
      return
    }
    // Observed exit, second half: Left at the context root returns to the input entry.
    if (event.key === 'ArrowLeft') { event.preventDefault(); event.stopPropagation(); close(); return }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    const items = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])
    if (!items.length) return
    event.preventDefault()
    const index = items.findIndex(item => item === document.activeElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
      : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
    items[next]?.focus()
  }
  return <div className="relative" ref={root} onKeyDown={open ? keys : undefined}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); resetSubmenu() } }}>
    <button className="icon-button" aria-label="添加上下文" aria-haspopup="menu" aria-expanded={open}
      aria-controls={open ? 'desktop-context-menu' : undefined} ref={opener}
      onClick={() => { if (open) close(); else setOpen(true) }}><Icon name="plus" /></button>
    {open && <div className={`small-menu context-menu${filesOpen ? ' files-open' : ''}`} id="desktop-context-menu" ref={menu} role="menu" aria-label="上下文类型">
      {contextItems.map(item => item.label === '工作区文件' && workspaceRoot !== undefined
        ? <div key={item.label} className="context-files">
          <button type="button" role="menuitem" ref={filesItem} aria-label="工作区文件" aria-haspopup="menu"
            aria-expanded={filesOpen} className={filesOpen ? 'active' : ''}
            onClick={() => { if (filesOpen) backToRoot(); else openFilesMenu() }}>
            <span className="composer-context-item"><Icon name={item.icon} size={14} />{item.label}</span>
          </button>
          {filesOpen && <div className="small-menu context-files-menu" aria-label="工作区文件">
            <input ref={filesInput} className="context-files-search" aria-label="搜索工作区文件"
              placeholder="搜索工作区文件" value={filesQuery} aria-controls="context-files-rows"
              onChange={(event) => setFilesQuery(event.target.value)}
              onKeyDown={(event) => {
                // Left always stays out of the root handler: with an empty query it means "back
                // to the root", with a query it keeps its native caret move.
                if (event.key === 'ArrowLeft') { event.stopPropagation(); if (filesQuery === '') { event.preventDefault(); backToRoot() } }
              }} />
            {files.kind === 'loading' ? <p className="context-files-note" role="status">正在读取文件候选……</p> : null}
            {files.kind === 'refused'
              ? <p className="context-files-note" role="status">文件候选未接通（{files.code}）</p>
              : null}
            {files.kind === 'read'
              ? (() => {
                const query = filesQuery.trim().toLowerCase()
                const rows = query === '' ? files.entries : files.entries.filter((entry) => entry.name.toLowerCase().includes(query))
                return <>
                  {rows.length === 0
                    ? <p className="context-files-note" role="status">没有匹配的文件</p>
                    : <div id="context-files-rows" role="menu" aria-label="文件候选">
                      {rows.map((entry) => <button type="button" role="menuitem" key={entry.path} aria-label={`选择文件 ${entry.name}`}
                        disabled={workspaceRoot === undefined || matterRef === undefined || referenceBusy !== null}
                        onClick={() => { void takeReference(entry) }}>
                        <span className="composer-context-item"><Icon name="file" size={14} />{entry.name}</span>
                        {referenceBusy === entry.path ? <small>读取中…</small> : null}
                      </button>)}
                    </div>}
                  {files.truncated ? <p className="context-files-note">仅显示前 {files.entries.length} 项。</p> : null}
                  {referenceNote !== null ? <p className="context-files-note" role="status">{referenceNote}</p> : null}
                  {reference !== null
                    ? <div className="context-files-use">
                      <button type="button" className="text-button" aria-label={`读取引用内容 ${reference.name}`}
                        disabled={useBusy} onClick={() => { void useReference() }}>
                        {useBusy ? '读取中…' : `读取「${reference.name}」的内容`}
                      </button>
                      {useNote !== null ? <p className="context-files-note" role="status">{useNote}</p> : null}
                    </div>
                    : null}
                </>
              })()
              : null}
          </div>}
        </div>
        : <button type="button" role="menuitem" key={item.label} aria-label={`${item.label}：不可用`}
          onClick={() => { notice(`${item.label}尚未接通，当前不可用；未添加上下文，草稿已保留。`); close() }}>
          <span className="composer-context-item"><Icon name={item.icon} size={14} />{item.label}</span><small>不可用</small>
        </button>)}
    </div>}
  </div>
}

function Composer({ draft, changeDraft, notice, setNotice, navigate, busy, uncertain, hasSession, executing, paused, contextUsage, workspaceRoot, workspaceTitle, runMode, onAction, modelRoutesController, catalogDefault, matterRef, canSubmit, submitBlocked }: {
  readonly draft: string; readonly changeDraft: (text: string) => void
  readonly notice: string; readonly setNotice: (text: string) => void; readonly navigate: (page: Page) => void
  readonly busy: boolean; readonly uncertain: boolean; readonly hasSession: boolean
  readonly executing: boolean; readonly paused: boolean
  readonly contextUsage: { readonly pressureTokens: number | null, readonly contextWindow: number | null } | null
  readonly workspaceRoot: string | undefined
  /** P7-O3: real workspace title from the active context link; undefined = not yet bound. */
  readonly workspaceTitle: string | undefined
  /** P7-O3: real run-mode label from the active context; undefined = not yet read. */
  readonly runMode: string | undefined
  readonly onAction: (kind: 'send' | 'stop' | 'resume') => Promise<void>
  /** ADR-0340: the composer model selector's catalog/default port. */
  readonly modelRoutesController: ModelRoutesController
  /** P7-O4: the default model name read at mount for the first-screen label. */
  readonly catalogDefault?: string
  /** The active matter: main binds a file reference to it, so the renderer cannot invent one. */
  readonly matterRef?: string
  /** The session's own submit gate (session.ts). Absent = no session slot; the click reaches the
   *  controller, which answers '发送尚未接通'. `false` disables the button and names the reason. */
  readonly canSubmit?: boolean
  readonly submitBlocked?: DesktopSubmitGate | null
}): ReactNode {
  const composing = useRef(false)
  const draftBytes = new TextEncoder().encode(draft).length
  // Attachment pick. The route opens the OS dialog, so it gets its own long budget and its own
  // honesty rule: `cancelled` is a user decision (not a failure), and a timeout is `unknown`
  // because the dialog cannot be aborted from here — main may still seal candidates afterwards.
  const [pickBusy, setPickBusy] = useState(false)
  const [pickNote, setPickNote] = useState('')
  const pickFiles = async (workspaceRoot: string, matterRef: string) => {
    if (pickBusy) return
    setPickBusy(true)
    setPickNote('picking')
    try {
      const outcome = await pickDesktopAttachments(workspaceRoot, matterRef)
      if (outcome.kind === 'picked') {
        const refused = outcome.refused.length
        setPickNote(outcome.items.length === 0 && refused === 0
          ? '没有选中任何文件；草稿已保留。'
          : `已选择 ${String(outcome.items.length)} 个文件${refused === 0 ? '' : `，${String(refused)} 个被拒绝`}；这些只是候选，尚未上传。`)
      } else if (outcome.kind === 'cancelled') {
        setPickNote('已取消选择；没有附加任何内容，草稿已保留。')
      } else if (outcome.kind === 'unknown') {
        setPickNote('选择未完成（网络或超时）——候选未核验，请重新读取状态。')
      } else {
        setPickNote(`选择被拒绝（${outcome.code}）；没有附加任何内容。`)
      }
    } finally {
      setPickBusy(false)
    }
  }
  const submit = () => {
    // P7-O2: `executing` blocks the send on the same terms as `busy`/`uncertain`. The backend
    // already refuses it (`isIdleFirstSend`, session-prompt-dispatch.ts:46 — a running turn makes
    // `execution !== 'idle'`, so the send would come back `session-send-not-idle`); blocking it
    // here keeps the button honest instead of round-tripping to a refusal.
    if (!draft.trim() || busy || uncertain || executing) return
    void onAction('send')
  }
  // P7-O2: named send readiness — the reason the send button is blocked, for honest UX.
  // `null` = sendable. The order is the precedence when several hold at once. A `false` submit
  // gate is the session's own fact (capability roster unverified / runtime not ready / matter not
  // ready / stream broken) and comes last so an in-flight turn still reads as 执行中.
  const sendBlocked: string | null =
    executing ? '执行中' :
    uncertain ? '结果未知' :
    !draft.trim() ? null :
    busy ? '正在处理' :
    canSubmit === false ? SUBMIT_GATE_LABEL[submitBlocked ?? 'matter-not-ready'] :
    null
  return <div className="home-composer">
    <div className="composer composer-with-context">
      <textarea aria-label="任务输入" placeholder="描述你想完成的任务…" value={draft}
        onChange={event => changeDraft(event.target.value)}
        onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && !composing.current && event.keyCode !== 229) {
            event.preventDefault(); submit()
          }
        }} />
      <div className="composer-toolbar"><div className="composer-tools">
        <ContextMenu notice={setNotice} {...(workspaceRoot === undefined ? {} : { workspaceRoot })}
          {...(matterRef === undefined ? {} : { matterRef })} />
        {workspaceRoot === undefined || matterRef === undefined
          ? null
          : <button type="button" className="text-button" aria-label="附加文件"
            disabled={pickBusy || pickNote === 'picking'}
            onClick={() => { void pickFiles(workspaceRoot, matterRef) }}>
            {pickNote === 'picking' ? '选择中…' : '选择文件'}
          </button>}
        <ModelSelector controller={modelRoutesController} {...(catalogDefault !== undefined ? { initialDefault: catalogDefault } : {})} />
      </div>
        {executing && <button className="text-button composer-stop-button" aria-label="停止生成" disabled={busy || uncertain} onClick={() => { void onAction('stop') }}>停止生成</button>}
        {paused && <button className="text-button" aria-label="继续会话" disabled={busy || uncertain} onClick={() => { void onAction('resume') }}>继续会话</button>}
        {/* P7-O2: show named readiness on the send button's data attribute so tests and tools can see the reason without changing the accessible label. `disabled` consumes the same conditions `submit` refuses on, plus the session's submit gate (`canSubmit === false`) — previously it omitted `executing`, so a running turn left the button enabled and the click round-tripped to a backend `session-send-not-idle` refusal. */}
        <button className="send-button" aria-label="发送任务" data-send-readiness={sendBlocked !== null ? sendBlocked : undefined} disabled={!draft.trim() || busy || uncertain || executing || canSubmit === false} onClick={submit}><Icon name="arrow" size={18} /></button>
      </div>
      {draftBytes > DRAFT_BYTE_NOTICE_AT && <p className="composer-byte-note" role="note" title="发送请求总上限含事项与工作区字段">
        草稿当前 {draftBytes} 字节；单次发送上限 4096 字节，超出会被本地拒绝，草稿保留。
      </p>}
      {notice && <p className="composer-local-note" role="status">{notice}</p>}
    </div>
    {/* P7-O3: workspace and run-mode chips bound to real state */}
    <div className="composer-context">
      <button onClick={() => navigate('工作区')}><Icon name="folder" size={13} />{workspaceTitle !== undefined ? workspaceTitle : '工作区待接入'} <Icon name="down" size={11} /></button>
      <button aria-label="运行模式" onClick={() => navigate('运行模式')}><Icon name="monitor" size={13} />{runMode !== undefined ? runMode : '运行模式未知'}</button>
    </div>
    <p>
      {contextUsage !== null && contextUsage.pressureTokens !== null && contextUsage.contextWindow !== null
        ? <span className="context-usage" title={`${contextUsage.pressureTokens} / ${contextUsage.contextWindow} tokens`}>上下文 {Math.round((contextUsage.pressureTokens / contextUsage.contextWindow) * 100)}%</span>
        : null}
      {uncertain ? '结果未知 · 重新读取不代表允许重发' : hasSession ? '操作结果以服务回执和会话记录为准' : '思考、创作、执行，都从这里开始 · 发送尚未接通'}
    </p>
  </div>
}

export function DesktopPage({
  readState = readDesktopState,
  readBootstrap = readDesktopBootstrapState,
  preferencesController: suppliedPreferencesController,
}: {
  readonly readState?: () => Promise<DesktopRead>
  readonly readBootstrap?: () => Promise<DesktopBootstrapRead>
  readonly preferencesController?: DevicePreferencesController
}): ReactNode {
  const [page, setPage] = useState<Page>('新任务')
  const [preferencesController] = useState(() => suppliedPreferencesController ?? createDevicePreferencesController())
  // ADR-0334: the settings models pane consumes the credential card's narrow port.
  const [credentialController] = useState(() => createInstanceCredentialController())
  // ADR-0339: and the saved-model-routes controller for the compatible-provider flow.
  const [modelRoutesController] = useState(() => createModelRoutesController())
  // Wave voice: the local settings controller behind the voice pane's word-draft save.
  const [settingsController] = useState(() => createSettingsController())
  // P04: the extensions store controller behind the installed-plugins tab.
  const [extensionsController] = useState(() => createExtensionsController())
  const { state, session, draft, changeDraft, notice, setNotice, busy, uncertain, streamingText, refreshNow, retry, withdraw, actOnSession } = useDesktopSession(readState)
  // ADR-0300: one action path for the artifact rail — the route answers, then the projection
  // is re-read; a refusal leaves the surface as-is (the card state still tells the truth).
  const runArtifactAction = (action: () => Promise<boolean>) => { void action().then(() => refreshNow()) }
  // ADR-0313: one session-control path — the route answers, the panel shows the outcome verbatim,
  // and every answer (recorded or refused) pulls the fresh projection so the lists reflect the
  // authoritative fold (a consumed item vanishes even when its own edit was refused).
  const runSessionControl = (action: () => Promise<SessionControlResult>): Promise<SessionControlResult> =>
    action().then((result) => { refreshNow(); return result })
  // Cold-archive reads. These are user-initiated only: no effect fetches history on mount,
  // because an unasked question must not look answered. The page holds the last answer so the
  // section survives a rail toggle; the section owns its own busy keys.
  const [runs, setRuns] = useState<DesktopRunOutcome | null>(null)
  const [anchors, setAnchors] = useState<DesktopAnchorOutcome | null>(null)
  const [selectedInputs] = useState<readonly DesktopSelectedRef[]>([])
  // Observing file changes is a fire-and-refresh: the route answers counts, and the cards
  // themselves arrive on the next state read. So the note reports the counts, then the
  // projection is re-read — the rail never invents a card the service did not confirm.
  const [observeBusy, setObserveBusy] = useState(false)
  const [observeNote, setObserveNote] = useState<string | null>(null)
  const runObserve = async (matterRef: string, workspaceRoot: string): Promise<DesktopObserveOutcome> => {
    if (observeBusy) return { kind: 'refused', code: 'observe-already-running' }
    setObserveBusy(true)
    setObserveNote(null)
    try {
      const outcome = await observeDesktopArtifacts(matterRef, workspaceRoot)
      if (outcome.kind === 'observed') {
        setObserveNote(`已观察 ${String(outcome.observed)} 条文件变化线索，核验后现有 ${String(outcome.cards)} 张产物卡。`)
        refreshNow()
      } else if (outcome.kind === 'unknown') {
        setObserveNote('观察未完成（网络或超时）——产物未核验。')
      } else {
        setObserveNote(`观察被拒绝（${outcome.code}）——不据此断言没有产出物。`)
      }
      return outcome
    } finally {
      setObserveBusy(false)
    }
  }
  const archive = {
    runs,
    anchors,
    selectedInputs,
    onReadRuns: async () => {
      const outcome = await readDesktopRuns()
      setRuns(outcome)
      return outcome
    },
    onMoreRuns: async (beforeSeq: number) => {
      const outcome = await readDesktopRuns(beforeSeq)
      // Append the older page only when both sides are real reads; any other answer replaces
      // the list so the surface never mixes a refusal with previously loaded rows.
      setRuns((previous) => outcome.kind === 'read' && previous !== null && previous.kind === 'read'
        ? { ...outcome, runs: [...previous.runs, ...outcome.runs] }
        : outcome)
      return outcome
    },
    onReadRunDetail: (runSeq: number) => readDesktopRunDetail(runSeq),
    onReadAnchors: async () => {
      const outcome = await readDesktopAnchors()
      setAnchors(outcome)
      return outcome
    },
    onLocateAnchor: (runSeq: number) => locateDesktopAnchor(runSeq),
    onSelectInput: (kind: 'skill' | 'plugin', ref: string) => selectDesktopInput({ kind, ref }),
    onClearInput: (kind: 'skill' | 'plugin', ref?: string) => clearDesktopInput(kind, ref),
  }
  /**
   * Open one external link through main's controlled path. The renderer never decides whether a
   * scheme is safe: it submits the string and reports whatever main answers. A refusal keeps its
   * own code, so a blocked scheme reads differently from a network failure.
   */
  const runOpenExternal = (url: string) => {
    void openDesktopExternalLink(url).then((outcome) => {
      if (outcome.kind === 'opened') setNotice(`已在系统浏览器打开 ${outcome.target.scheme}://${outcome.target.host}`)
      else if (outcome.kind === 'unknown') setNotice('打开链接未完成（网络或超时）——未确认是否已打开。')
      else setNotice(`打开链接被拒绝（${outcome.code}）`)
    })
  }
  const [accountRead, setAccountRead] = useState<DesktopBootstrapRead | { readonly kind: 'loading' }>({ kind: 'loading' })
  const [accountBusy, setAccountBusy] = useState(false)
  const [loginConverging, setLoginConverging] = useState(false)
  const refreshAccount = async () => {
    setAccountRead({ kind: 'loading' })
    const next = await readBootstrap().catch((): DesktopBootstrapRead => ({ kind: 'unavailable', code: null }))
    setAccountRead(next)
  }
  useEffect(() => { void refreshAccount() }, [readBootstrap])
  // P7-O1: main's login route blocks on the whole browser consent flow, so the renderer's login
  // fetch is still in flight while the user is in the system browser — the account projection never
  // reaches `pending` in that window. The convergence poll therefore keys on INTENT (a login was
  // fired and has not resolved), not on an observed pending state: it re-reads the bootstrap
  // (read-only — never triggers login, ADR-0266 D4) until it flips to signed-in, then pulls the
  // authoritative state once. Bounded by a max attempt count; unmount or resolution stops it.
  useEffect(() => {
    if (!loginConverging) return undefined
    let attempts = 0
    const timer = setInterval(() => {
      attempts += 1
      if (attempts > ACCOUNT_CONVERGENCE_MAX_ATTEMPTS) { clearInterval(timer); setLoginConverging(false); return }
      void readBootstrap()
        .then((next) => {
          if (next.kind === 'read') {
            setAccountRead(next)
            if (next.state.auth === 'signed-in') { clearInterval(timer); setLoginConverging(false); refreshNow() }
          }
        })
        .catch(() => undefined)
    }, ACCOUNT_CONVERGENCE_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [loginConverging, readBootstrap, refreshNow])
  // Display facts apply to the whole desktop, not only the Settings route. Reading at mount keeps
  // root theme/density tokens authoritative even when Settings has not been opened yet.
  useEffect(() => { void preferencesController.refresh() }, [preferencesController])
  // The two auth acts fire only from an explicit menu click. Login never changes what the
  // desktop already shows until the bootstrap re-read says so; logout withdraws immediately.
  const actOnAccount = async (action: 'login' | 'logout') => {
    if (accountBusy) return
    setAccountBusy(true)
    if (action === 'login') setLoginConverging(true)
    try {
      // P7-O1: the login route blocks on the full OIDC consent flow (OIDC_LOGIN_TIMEOUT_MS =
      // 5 min), so a 5 s client abort would cut every real login and mislabel it as "not
      // delivered". The login request therefore carries no client deadline — main's own login
      // timeout is the one deadline. Logout stays bounded by the request timeout.
      const response = await fetch(action === 'login' ? SAGE_LOGIN_PATH : SAGE_LOGOUT_PATH, {
        method: action === 'login' ? 'GET' : 'POST',
        cache: 'no-store',
        ...(action === 'login' ? {} : { signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS) }),
      })
      const receipt: unknown = await response.json().catch(() => undefined)
      if (action === 'login') {
        // Main answers a failed login with HTTP 200 + a named code, so `response.ok` alone would
        // read a refusal as success. Classify by the receipt: a named code is the honest refusal;
        // only the signed-in receipt (or a truly opaque ok) is "accepted".
        const code = receiptCode(receipt)
        setLoginConverging(false)
        if (code !== null) {
          setNotice(`登录未受理（${code}）；本地状态未改变。`)
        } else if (receipt !== null && typeof receipt === 'object'
          && (receipt as { readonly auth?: unknown }).auth === 'signed-in') {
          setNotice('登录成功；正在同步状态。')
          withdraw()
        } else {
          setNotice('登录请求已发出；完成情况以系统浏览器为准，状态将自动收敛。')
        }
      } else if (response.ok && receipt !== null && typeof receipt === 'object'
        && (receipt as { readonly auth?: unknown }).auth === 'signed-out') {
        setNotice('已退出登录；本地状态已撤回。')
        withdraw()
      } else {
        setNotice('退出未确认；状态以重新读取为准。')
      }
    } catch {
      // A client-side abort (e.g. the window navigating away) must not be reported as "not
      // delivered" while the browser flow may still be running; the convergence poll will settle it.
      setNotice('登录请求已发出；完成情况以系统浏览器为准，状态将自动收敛。')
    } finally {
      setAccountBusy(false)
      void refreshAccount()
    }
  }
  const navigate = (next: Page) => {
    if (next === '新任务' && draft.length > 0) setNotice('草稿已保留；返回输入不会创建任务，也不会清空已有内容。')
    setPage(next)
  }
  const suggest = (text: string) => {
    if (draft.length > 0) { setNotice('草稿已保留；建议不会覆盖已有内容。'); return }
    changeDraft(text)
    setNotice('建议已填入草稿，尚未发送。')
  }
  // P7-O3: one home for the bound workspace. The projection is read exactly once here; the
  // sidebar row, the composer chip and the home card all render from this same value.
  // `undefined` title means "not yet read" and each consumer renders its own named fallback —
  // never a literal baked into the read path.
  const searchTrigger = useRef<HTMLButtonElement>(null)
  const boundWorkspace = workspaceSummaryOf(state)
  const boundWorkspaceTitle = boundWorkspace.bound ? boundWorkspace.title : undefined
  const availableWorkspaces = state.kind === 'read' && state.workspaces?.state === 'read'
    ? state.workspaces.entries.map((entry) => ({ workspaceId: entry.workspaceId, title: entry.title }))
    : []
  const boundWorkspaceId = state.kind === 'read' && state.workspaces?.state === 'read' && boundWorkspace.bound
    ? state.workspaces.entries.find((entry) => entry.title === boundWorkspace.title && entry.path === boundWorkspace.path)?.workspaceId
    : undefined
  const taskSurface = page === '新任务' || page === '通用'
  const composerSurface = taskSurface || page === '工作区'
  return <div className="sage-desktop product-window">
    <Sidebar page={page} navigate={navigate} account={{ read: accountRead, busy: accountBusy, onAction: actOnAccount, onRefresh: refreshAccount }} preferences={preferencesController} searchTrigger={searchTrigger} {...(boundWorkspaceTitle === undefined ? {} : { workspaceTitle: boundWorkspaceTitle })} />
    <main className="product-surface" aria-label="Sage 桌面">
      <div className="home-page">
        {taskSurface ? <div className="home-top"><span />
          <button className="text-button" onClick={() => navigate('移动端')}><Icon name="monitor" size={15} />下载移动端 <Icon name="chevron" size={12} /></button>
        </div> : null}
        {composerSurface ? <ReadStatus state={state} retry={retry} busy={busy} /> : null}
        {taskSurface
          ? (session === undefined ? <HomeContent navigate={navigate} suggest={suggest} workspace={boundWorkspace}
              availableWorkspaces={availableWorkspaces}
              {...(boundWorkspaceId === undefined ? {} : { boundWorkspaceId })} />
            : <DesktopSessionView title={session.title} execution={session.execution} lastTurnEnd={session.lastTurnEnd}
              paused={session.paused} streamBroken={session.streamBroken} messages={session.messages}
              streaming={streamingText}
              turnProcess={session.turnProcess}
              approvals={session.approvals}
              clarifications={session.clarifications}
              modelQueue={session.modelQueue}
              pending={session.pending}
              queue={session.queue}
              terminal={session.terminal}
              toolResults={session.toolResults}
              sideChats={session.sideChats}
              {...(boundWorkspace.bound ? { workspace: { title: boundWorkspace.title, path: boundWorkspace.path } } : {})}
              onApprovalAnswer={(requestId, outcome) => runSessionControl(() => answerDesktopApproval(session.context.matterRef, requestId, outcome))}
              onApprovalWithdraw={(requestId) => runSessionControl(() => withdrawDesktopApproval(session.context.matterRef, requestId))}
              onClarificationAnswer={(requestId, answers: readonly DesktopClarificationAnswer[]) => runSessionControl(() => answerDesktopClarification(session.context.matterRef, requestId, answers))}
              onPendingChange={(action) => runSessionControl(() => action.kind === 'edit' ? editPendingInput(action.itemId, action.text) : removePendingInput(action.itemId))}
              onQueueChange={(action) => runSessionControl(() => action.kind === 'edit' ? editQueueItem(action.itemId, action.text) : removeQueueItem(action.itemId))}
              onTerminalRead={(terminalId) => readDesktopTerminal(terminalId)}
              onVerifyQueue={() => refreshNow()}
              {...(state.kind === 'read' && state.artifacts !== undefined ? { artifacts: state.artifacts } : {})}
              onArtifactOpen={(artifactId) => runArtifactAction(() => openDesktopArtifact(artifactId))}
              onArtifactRetry={() => runArtifactAction(retryDesktopArtifact)}
              onArtifactClose={() => runArtifactAction(closeDesktopArtifact)}
              onArtifactFullscreen={(on) => runArtifactAction(() => setDesktopArtifactFullscreen(on))}
              onArtifactWindow={(action) => runArtifactAction(() => setDesktopArtifactWindow(action))}
              observeBusy={observeBusy}
              observeNote={observeNote}
              {...(boundWorkspace.bound
                ? { onObserve: () => runObserve(session.context.matterRef, boundWorkspace.path) }
                : {})}
              onOpenExternal={(url) => runOpenExternal(url)}
              {...archive} />)
          : page === '专家'
            ? <ExpertsPage />
          : page === '扩展'
            ? <ExtensionsPage controller={extensionsController} />
          : page === '知识中心'
            ? <KnowledgePage
              onKnowledgeChanged={refreshNow}
              {...(state.kind === 'read' && state.readoutKnowledge !== undefined ? { readoutKnowledge: state.readoutKnowledge } : {})}
              {...(state.kind === 'read' && state.workspaces !== undefined && state.workspaces.state === 'read'
                ? { workspaces: state.workspaces.entries.map((entry) => ({ workspaceId: entry.workspaceId, title: entry.title })) }
                : {})} />
          : page === '站点'
            ? <SitesPage />
          : page === '自动化'
            ? <AutomationPage onBack={() => navigate('新任务')} />
          : page === '移动端'
            ? <MobilePage onBack={() => navigate('新任务')} />
          : page === '运行模式'
            ? <MonitorPage state={state}
              {...(session === undefined ? {} : { session })}
              plans={session?.plans ?? null}
              {...(state.kind === 'read' && state.artifacts !== undefined ? { artifacts: state.artifacts } : {})}
              navigate={navigate} />
          : page === '工作区'
            ? <WorkspacePage state={state} retry={retry} refreshNow={refreshNow} navigate={navigate} />
            : page === '搜索'
              ? <SearchPage navigate={navigate} restoreFocus={() => searchTrigger.current?.focus()} />
              : page === '账号与设置'
                ? <DesktopSettingsView controller={preferencesController} credential={credentialController} modelRoutes={modelRoutesController} settings={settingsController}
                  {...(state.kind === 'read' && state.settingsLeaves !== undefined ? { leaves: state.settingsLeaves } : {})}
                  onBack={() => navigate('新任务')}
                  {...(accountRead.kind === 'read'
                    ? { account: { auth: accountRead.state.auth, busy: accountBusy, onAction: actOnAccount, onRefresh: refreshAccount } }
                    : {})} />
                : <section className="welcome-content outstanding-feature"><h1>{page}</h1><p>本页尚未接通。</p>
                  <button className="text-button" onClick={() => navigate('新任务')}>返回任务输入</button></section>}
        {composerSurface ? <Composer draft={draft} changeDraft={changeDraft} notice={notice} setNotice={setNotice} navigate={navigate}
          busy={busy} uncertain={uncertain} hasSession={session !== undefined}
          {...(session === undefined ? {} : { canSubmit: session.canSubmit, submitBlocked: session.submitBlocked ?? null })}
          executing={session?.execution === 'executing'} paused={session?.paused === true} contextUsage={session?.contextUsage ?? null} workspaceRoot={session?.context.workspaceRoot}
          workspaceTitle={boundWorkspaceTitle}
          runMode={(() => {
            // P7-O3: show real run-mode from the run monitor when available
            if (state.kind !== 'read') return undefined
            const monitor = state.monitor
            if (monitor === undefined || monitor.state !== 'read') return undefined
            const steps = monitor.steps
            return steps.state === 'running' ? '运行中' : steps.state === 'idle' ? '空闲' : undefined
          })()}
          onAction={actOnSession}
          modelRoutesController={modelRoutesController}
          {...(session === undefined ? {} : { matterRef: session.context.matterRef })} /> : null}
      </div>
    </main>
  </div>
}
