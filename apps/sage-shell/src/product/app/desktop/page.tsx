import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'

import { SAGE_LOGIN_PATH, SAGE_LOGOUT_PATH, SAGE_REQUEST_TIMEOUT_MS } from '../../contracts.js'
import { cancelDesktopDraft, createDesktopKnowledgeBase, readDesktopBootstrapState, readDesktopState, postDesktopMatterLink, type DesktopBootstrapRead, type DesktopDrafts, type DesktopRead, type DesktopReadoutKnowledge } from './client.js'
import { adoptDesktopWorkspace } from './adopt.js'
import { selectDesktopMatter } from './matter-selection.js'
import { Icon, SageBrandLogo, SageBrandMark, TreeStamp, type DesktopIconName } from './icons.js'
import { searchDesktop, SEARCH_MATCHED_FIELD_LABELS, type DesktopSearchOutcome, type DesktopSearchSessions } from './search.js'
import { createDevicePreferencesController, type DevicePreferencesController } from './device-preferences.js'
import { createInstanceCredentialController } from './instance-credential.js'
import { createModelRoutesController } from './model-routes.js'
import { createSettingsController } from './settings-controller.js'
import { createExtensionsController, type ExtensionsController, type ExtensionsControllerSnapshot } from './extensions-controller.js'
import { ModelSelector, selectionLabel } from './model-selector.js'
import type { ModelRoutesController } from './model-routes.js'
import { archiveDesktopMatter, batchDesktopMatters, renameDesktopMatter, restoreDesktopMatter, type MatterAdminActionResult } from './matter-admin-actions.js'
import { MatterGovernancePanel } from './matter-governance.js'
import { assignDesktopMatterGroup, createDesktopMatterGroup, removeDesktopMatterGroup, renameDesktopMatterGroup, type MatterGroupsActionResult } from './matter-groups-actions.js'
import { describeControlRefusal } from './session-controls.js'
import { DesktopSettingsView, readPreferredSendShortcut } from './settings-view.js'
import { useDesktopSession, type DesktopReadState } from './session-controller.js'
import { NewMatterPanel } from './new-matter.js'
import { SUBMIT_GATE_LABEL, type DesktopClarificationAnswer, type DesktopPlans, type DesktopSession, type DesktopSubmitGate } from './session.js'
import type { DesktopArtifacts, DesktopInputPlugin, DesktopInputSelections, DesktopInputSkill, DesktopSessionPlanMode, DesktopSiteTemplates } from './client.js'
import { ComposerModeChip, ComposerPluginChip, ComposerSiteChip, ComposerSkillChip, SiteTemplatesPanel } from './composer-context-extras.js'
import { createDesktopFileReference, listDesktopFileCandidates, useDesktopFileReference, type DesktopFileCandidate } from './files.js'
import { McpForm } from './mcp-form.js'
import { ExtensionsMarketView } from './extensions-market.js'
import { ExpertsPage } from './experts.js'
import { EXPERT_REGISTRY, type ExpertRecord } from './expert-registry.generated.js'
import { buildExpertAssignmentPrompt } from './experts.js'
import { MobilePage } from './mobile-page.js'
import { AutomationPage, KnowledgePage, SitesPage } from './observed-pages.js'
import { CollaborationPage } from './collaboration-page.js'
import { DEVICE_PREFERENCE_OPTIONS, type DevicePreferencePatch } from './device-preferences.js'
import { DesktopSessionView, TurnProcessFooter } from './session-view.js'
import { closeDesktopArtifact, openDesktopArtifact, retryDesktopArtifact, setDesktopArtifactFullscreen, setDesktopArtifactWindow } from './artifacts.js'
import { answerDesktopApproval, answerDesktopClarification, editPendingInput, editQueueItem, removePendingInput, removeQueueItem, withdrawDesktopApproval, type SessionControlResult } from './session-controls.js'
import { readDesktopTerminal } from './terminal.js'
import { observeDesktopArtifacts, readDesktopRunLog, type DesktopObserveOutcome, type DesktopRunLogOutcome } from './run-log.js'
import { openDesktopExternalLink } from './governance.js'
import { acceptDesktopPlan, createDesktopPlan, prepareDesktopPlanStep, type DesktopPlanStepCard, type DesktopPlanStepOutcome } from './plans.js'
import { mutateDesktopWorkspace } from './workspace-mutations.js'
import { EditDraftsSection } from './edit-drafts-view.js'
import { createDesktopEditDraft } from './edit-drafts.js'
import type { NewMatterInitialDraft } from './new-matter.js'
import {
  cancelDesktopAttachment,
  pickDesktopAttachments,
  uploadDesktopAttachment,
  type DesktopAttachmentItem,
  type DesktopAttachmentStatus,
} from './attachments.js'
import { switchDesktopPlanMode } from './plan-mode.js'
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
type Page = '新任务' | '通用' | '搜索' | '工作区' | '专家' | '知识中心' | '协作' | '站点' | '自动化' | '扩展' | '账号与设置' | '移动端' | '运行模式'
const navigation = [
  { label: '专家', icon: 'expert' }, { label: '知识中心', icon: 'book' },
  { label: '协作', icon: 'folder' }, { label: '站点', icon: 'globe' },
  { label: '自动化', icon: 'clock' }, { label: '扩展', icon: 'puzzle' },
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
    // ADR-0401 exposed a state the generic wording made unusable: after a failed turn the matter
    // gets a NEW revision, so the renderer's cached context generation no longer matches and every
    // projection read answers `projection-read-stale`. "重新读取" cannot fix that — the generation
    // is the stale part — so the honest instruction is to re-select the matter. Naming that action
    // is the whole difference between a blocked screen and a recoverable one.
    case 'blocked': content = state.code === 'projection-read-stale'
      ? <><strong>事项已更新，需要重新选择</strong><span>本轮的修订已变化（失败后重新确认会产生新修订），当前页面持有的上下文已过期。请在左侧事项列表重新选择该事项，再继续操作。</span></>
      : <><strong>读取被拒绝</strong><span>服务未允许本次状态读取：<code>{state.code}</code></span></>; break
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
          : <div className="workspace-note" role="status">
            {/* Once a matter exists the roster branch used to carry no creation entry, so the
                only reachable creation path was the empty roster: a user with one matter could
                never make a second one. The entry stays a sibling of the list, not a list item. */}
            <button type="button" className="text-button" aria-label="新建事项"
              disabled={refresh === undefined} onClick={() => setNewMatterOpen(true)}>＋ 新建事项</button>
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
    <MatterGovernancePanel
      {...(currentMatterRef === undefined ? {} : { matterRef: currentMatterRef })}
      {...(actionItems === undefined ? {} : { actionItems })}
      {...(projects === undefined ? {} : { projects })}
      {...(refresh === undefined ? {} : { onChanged: refresh })} />
  </section>
}

function WorkspacePage({ state, retry, refreshNow, navigate, initialPrefillWorkspaceId }: {
  readonly state: DesktopReadState
  readonly retry: () => void
  /** Background refresh: the draft section must not unmount on a cancel answer. */
  readonly refreshNow?: () => void
  readonly navigate: (page: Page) => void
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
        retry()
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
        installedPluginsCount={pluginsCount}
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
function PlanWritePanel({ matterRef, plans, onChanged, onPrepareStep }: {
  readonly matterRef?: string
  readonly plans?: DesktopPlans | null
  readonly onChanged?: () => void
  readonly onPrepareStep?: (planId: string, stepNo: number) => Promise<DesktopPlanStepOutcome>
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
    {plans !== undefined && plans !== null && plans.state === 'read' && plans.plans.length > 0
      ? <div className="plan-lifecycle" aria-label="计划方案操作">
        {plans.plans.map((plan) => <div key={plan.planId} className="plan-lifecycle-item" aria-label={`计划操作 ${plan.planId}`}>
          <strong>{plan.title}（{plan.state === 'accepted' ? '已接受' : '草稿'}）</strong>
          {plan.state === 'draft'
            ? <button type="button" className="text-button" aria-label={`接受方案 ${plan.planId}`} disabled={busy}
              onClick={() => {
                if (busy) return
                setBusy(true); setNote('')
                void acceptDesktopPlan(plan.planId).then((outcome) => {
                  setBusy(false)
                  if (outcome.kind === 'ok') {
                    setNote(`已接受计划（${outcome.planId}）；接受只记回执，不等于执行。`)
                    onChanged?.()
                  } else if (outcome.kind === 'unknown') {
                    setNote('接受计划未完成（网络或超时）。')
                  } else {
                    setNote(`接受计划被拒绝（${outcome.code}）。`)
                  }
                })
              }}>接受方案</button>
            : <ul>{plan.steps.filter((s) => s.readiness === 'ready').map((step) => <li key={step.stepNo}>
              <span>步骤 {String(step.stepNo)}：{step.title}</span>
              <button type="button" className="text-button" aria-label={`准备执行确认卡 ${plan.planId} 步骤 ${String(step.stepNo)}`} disabled={busy}
                onClick={() => {
                  if (busy) return
                  setBusy(true); setNote('')
                  const runPrepare = onPrepareStep ?? prepareDesktopPlanStep
                  void runPrepare(plan.planId, step.stepNo).then((outcome) => {
                    setBusy(false)
                    if (outcome.kind === 'prepared') {
                      setCard({ planId: outcome.planId, stepNo: outcome.stepNo, card: outcome.card })
                      setNote(`已生成步骤 ${String(outcome.stepNo)} 的确认卡（尚未发生，不自动派发）。`)
                      onChanged?.()
                    } else if (outcome.kind === 'unknown') {
                      setNote('准备步骤确认卡未完成（网络或超时）。')
                    } else {
                      setNote(`准备步骤确认卡被拒绝（${outcome.code}）。`)
                    }
                  })
                }}>准备执行确认卡</button>
            </li>)}</ul>}
        </div>)}
      </div>
      : null}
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


function RunLogPanel({ workspaceRoot }: { readonly workspaceRoot?: string }): ReactNode {
  const [logPath, setLogPath] = useState('logs/run.log')
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<DesktopRunLogOutcome | null>(null)
  if (workspaceRoot === undefined || workspaceRoot === '') return null

  const loadPage = async (fromLine?: number, expectVersion?: string) => {
    if (busy || logPath.trim() === '') return
    setBusy(true)
    try {
      const res = await readDesktopRunLog({
        workspaceRoot,
        path: logPath.trim(),
        ...(fromLine === undefined ? {} : { fromLine }),
        ...(expectVersion === undefined ? {} : { expectVersion }),
      })
      setOutcome(res)
    } finally {
      setBusy(false)
    }
  }

  return <section className="run-log-panel" aria-label="运行日志读取">
    <h2>工作区运行日志</h2>
    <div className="plan-write-actions">
      <input type="text" aria-label="运行日志相对路径" value={logPath} disabled={busy} onChange={(e) => setLogPath(e.target.value)} />
      <button type="button" className="text-button" aria-label="读取运行日志" disabled={busy || logPath.trim() === ''} onClick={() => { void loadPage() }}>读取日志</button>
      {outcome !== null && outcome.kind === 'read' && !outcome.eof
        ? <button type="button" className="text-button" aria-label="继续读取后续日志" disabled={busy}
          onClick={() => { void loadPage(outcome.rotated ? 1 : outcome.nextLine, outcome.rotated ? undefined : outcome.version) }}>继续读取</button>
        : null}
    </div>
    {outcome === null
      ? null
      : outcome.kind === 'read'
        ? <div className="run-log-output" aria-label="运行日志内容">
          <p className="control-note" role="status">
            路径 {outcome.path} · 第 {String(outcome.fromLine)} 行起（共 {String(outcome.lines.length)} 行）
            {outcome.rotated ? ' · 文件已轮转，游标已重置' : ''}
            {outcome.truncatedLines > 0 ? ` · ${String(outcome.truncatedLines)} 行超长已截断` : ''}
            {outcome.eof ? ' · 已到文件末尾' : ''}
          </p>
          <pre>{outcome.lines.map((l) => `${String(l.no)}: ${l.text}`).join('\n')}</pre>
        </div>
        : outcome.kind === 'unknown'
          ? <p className="control-note" role="status">读取运行日志未完成（网络或超时）。</p>
          : <p className="control-note" role="status">运行日志读取被拒绝（{outcome.code}）。</p>}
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
      {...(plans === undefined ? {} : { plans })}
      {...(onPlansChanged === undefined ? {} : { onChanged: onPlansChanged })}
      {...(onPrepareStep === undefined ? {} : { onPrepareStep })} />
    <RunLogPanel {...(session === undefined ? {} : { workspaceRoot: session.context.workspaceRoot })} />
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

function UsageEntry({ page, monitor }: { readonly page?: Page; readonly monitor?: { readonly state: 'read' | 'unavailable'; readonly steps: { readonly state: string; readonly observedRecords: number } } } = {}): ReactNode {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const close = () => { setOpen(false); setNote(''); opener.current?.focus() }
  // Navigating away must never leave the popover stuck over the sidebar navigation.
  useEffect(() => { setOpen(false); setNote('') }, [page])
  useEffect(() => {
    if (!open) return
    dialog.current?.querySelector<HTMLButtonElement>('button')?.focus()
    // Both pointerdown and click: synthetic clicks and pointer-only presses outside the
    // popover must both land on the close path.
    const outside = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) { setOpen(false); setNote('') }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('click', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('click', outside)
    }
  }, [open])
  const monitorStatus = monitor?.state === 'read' ? `运行监控已读（记录 ${String(monitor.steps.observedRecords)} 条）` : null
  return <div className="usage-root" ref={root}
    onKeyDown={open ? (event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close() } } : undefined}>
    <button type="button" ref={opener} className="sidebar-row" aria-label="用量" aria-haspopup="dialog" aria-expanded={open}
      onClick={() => { if (open) close(); else setOpen(true) }}><Icon name="monitor" />用量</button>
    {open ? <div className="small-menu usage-menu" ref={dialog} tabIndex={-1} role="dialog" aria-label="用量"
      data-usage-monitor={monitor?.state ?? 'unverified'}>
      <p className="usage-heading">套餐额度</p>
      <p className="usage-row" role="status">用量读数未接通（usage-provider-unavailable）</p>
      {monitorStatus !== null ? <p className="usage-row">{monitorStatus}</p> : null}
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
  const [aboutOpen, setAboutOpen] = useState(false)
  const [preferenceState, setPreferenceState] = useState(() => preferences.snapshot())
  useEffect(() => preferences.subscribe(setPreferenceState), [preferences])
  const root = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const aboutCloseRef = useRef<HTMLButtonElement>(null)
  const close = () => { setOpen(false); setAppearanceOpen(false); opener.current?.focus() }
  const openAbout = () => {
    setOpen(false)
    setAppearanceOpen(false)
    setAboutOpen(true)
  }
  const closeAbout = () => {
    setAboutOpen(false)
    opener.current?.focus()
  }
  useEffect(() => {
    if (!aboutOpen) return
    aboutCloseRef.current?.focus()
    const handleKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeAbout()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [aboutOpen])
  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    // Both pointerdown and click so a stale appearance submenu never survives an outside press.
    const outside = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) { setOpen(false); setAppearanceOpen(false) }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('click', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('click', outside)
    }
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
      <span className="avatar" aria-hidden="true">S</span><span><strong>账号与设置</strong><small>{identity}</small></span><Icon name="down" size={14} />
    </button>
    {open && <div className="small-menu account-menu sg-account-menu" id="sage-account-menu" ref={menu} role="menu" aria-label="账号菜单">
      <div className="sg-account-profile">
        <span className="avatar sg-account-avatar" aria-hidden="true">S</span>
        <div>
          <strong>Sage 桌面账号</strong>
          <small className="account-menu-status">身份：{identity}{runtime === null ? '' : ` · 运行时：${runtime}`}</small>
        </div>
      </div>
      <div className="sg-plan">
        <strong>套餐状态</strong>
        <p>用量待同步</p>
      </div>
      {account.read.kind === 'read' && (account.read.state.identityFailure === 'identity-refresh-unavailable'
        || account.read.state.identityFailure === 'identity-refresh-rejected')
        ? <p className="account-menu-status" role="status">会话自动续期失败，请重新登录。</p>
        : null}
      {account.read.kind === 'read' && account.read.state.auth === 'signed-out' && <button type="button" className="sg-menu-item" role="menuitem" aria-label="登录"
        disabled={account.busy} onClick={() => { void account.onAction('login') }}><Icon name="user" size={18} />登录</button>}
      {account.read.kind === 'read' && account.read.state.auth === 'signed-in' && <button type="button" className="sg-menu-item" data-danger="true" role="menuitem" aria-label="退出登录"
        disabled={account.busy} onClick={() => { void account.onAction('logout') }}><Icon name="logout" size={18} />退出登录</button>}
      {account.read.kind !== 'read' && <button type="button" className="sg-menu-item" role="menuitem" aria-label="重新读取账号状态"
        disabled={account.busy} onClick={() => { void account.onRefresh() }}><Icon name="refresh" size={18} />重新读取账号状态</button>}
      {account.read.kind === 'read' && account.read.state.auth === 'pending' && <button type="button" className="sg-menu-item" role="menuitem" aria-label="重新读取身份状态"
        disabled={account.busy} onClick={() => { void account.onRefresh() }}><Icon name="refresh" size={18} />重新读取身份状态</button>}
      <button type="button" className="sg-menu-item" role="menuitem" aria-label="外观" aria-haspopup="menu" aria-expanded={appearanceOpen}
        onClick={() => setAppearanceOpen(value => !value)}><Icon name="theme" size={18} />外观<Icon name="right" size={14} /></button>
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
      <button type="button" className="sg-menu-item" role="menuitem" aria-label="关于 Sage"
        onClick={openAbout}><Icon name="info" size={18} />关于 Sage</button>
      <button type="button" className="sg-menu-item" role="menuitem" aria-label="账号与设置页" onClick={() => { close(); navigate('账号与设置') }}><Icon name="settings" size={18} />账号与设置</button>
    </div>}
    {aboutOpen && <div className="sg-dialog-backdrop" onClick={closeAbout}>
      <div className="sg-dialog sg-about" role="dialog" aria-modal="true" aria-labelledby="sage-about-title" onClick={event => event.stopPropagation()}>
        <button ref={aboutCloseRef} type="button" className="icon-button sg-dialog-close" aria-label="关闭关于 Sage" onClick={closeAbout}>
          <Icon name="close" size={18} />
        </button>
        <div className="sg-about-content">
          <SageBrandMark width={72} height={93} className="sg-about-mark" />
          <h2 id="sage-about-title">Sage</h2>
          <dl>
            <dt>版本</dt><dd>—</dd>
            <dt>构建</dt><dd>—</dd>
            <dt>发布日期</dt><dd>—</dd>
          </dl>
          <button type="button" className="sg-button" disabled title="版本信息待接入">检查更新</button>
          <div className="sg-divider" />
          <p>Copyright © 2026 Sage</p>
        </div>
      </div>
    </div>}
  </div>
}

function Sidebar({ page, navigate, account, preferences, workspaceTitle, searchTrigger, monitor }: { readonly page: Page; readonly navigate: (page: Page) => void; readonly account: DesktopAccountState; readonly preferences: DevicePreferencesController; /** P7-O3: the bound workspace's real title; undefined = not yet read (never the literal fallback). */ readonly workspaceTitle?: string; readonly searchTrigger?: RefObject<HTMLButtonElement | null>; readonly monitor?: { readonly state: 'read' | 'unavailable'; readonly steps: { readonly state: string; readonly observedRecords: number } } }): ReactNode {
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
      <div className="sg-brand-row">
        <SageBrandLogo width={112} height={49} />
      </div>
      <div className="mode-tabs" aria-label="任务模式">
        <button className={page !== '通用' ? 'active' : ''} aria-pressed={page !== '通用'} onClick={() => navigate('新任务')}><Icon name="code" size={15} />编程</button>
        <button className={page === '通用' ? 'active' : ''} aria-pressed={page === '通用'} onClick={() => navigate('通用')}><Icon name="globe" size={15} />通用</button>
      </div>
      <div className="sidebar-primary">
        <button className={`sidebar-row new-task ${page === '新任务' ? 'active' : ''}`} aria-label="新任务" aria-current={page === '新任务' ? 'page' : undefined} onClick={() => navigate('新任务')}><Icon name="compose" />新任务</button>
        <button type="button" ref={searchTrigger} className={`sidebar-row ${page === '搜索' ? 'active' : ''}`} aria-label="搜索"
          aria-current={page === '搜索' ? 'page' : undefined} onClick={() => navigate('搜索')}><Icon name="search" />搜索</button>
        <div className="sidebar-label">工作区<button className="icon-button" aria-label="新建工作区" onClick={() => navigate('工作区')}><Icon name="plus" /></button></div>
        <button className="sidebar-row workspace-row" aria-label="工作区" onClick={() => navigate('工作区')}><span className="workspace-mark"><Icon name="folder" size={14} /></span><span>{workspaceTitle !== undefined ? workspaceTitle : '工作区待接入'}</span><Icon name="down" size={12} /></button>
      </div>
      <div className="sidebar-bottom">
        {navigation.map(item => <div key={item.label}>{row(item.label, item.icon)}</div>)}
        <UsageEntry page={page} {...(monitor === undefined ? {} : { monitor })} />
        <div className="sidebar-divider" />
        <AccountEntry account={account} navigate={navigate} preferences={preferences} />
      </div>
    </nav>
  </aside>
}

function HomeContent({ navigate, suggest, workspace, availableWorkspaces = [], boundWorkspaceId, onSelectWorkspace }: {
  readonly navigate: (page: Page) => void
  readonly suggest: (text: string) => void
  readonly workspace: WorkspaceSummaryCard
  readonly availableWorkspaces?: readonly { readonly workspaceId: string; readonly title: string }[]
  readonly boundWorkspaceId?: string
  readonly onSelectWorkspace?: (workspaceId: string) => void
}): ReactNode {
  const [tab, setTab] = useState<'会话' | 'Credits'>('会话')
  const featuredColleagues: readonly ExpertRecord[] = EXPERT_REGISTRY.experts.slice(0, 3)
  return <div className="welcome-content">
    <div className="welcome-heading">
      <TreeStamp />
      <p className="sg-task-kicker">与数字同事一起，把事情推进。描述目标，补充资料，让每一次交办有清晰的起点。</p>
    </div>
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
          onClick={() => { if (onSelectWorkspace === undefined) navigate('工作区'); else onSelectWorkspace(entry.workspaceId) }}><Icon name="folder" size={12} />{entry.title}</button>)}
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
      <button onClick={() => suggest('帮我梳理一个想法')}><Icon name="chat" size={15} />帮我梳理一个想法</button>
      <button onClick={() => suggest('制作一个小工具')}><Icon name="code" size={15} />制作一个小工具</button>
      <button onClick={() => navigate('自动化')}><Icon name="clock" size={15} />安排一项自动化</button>
    </div>
    <section className="sg-recent-colleagues" aria-label="从熟悉的同事开始">
      <div className="sg-recent-colleagues-head">
        <h2>从熟悉的同事开始</h2>
        <button type="button" className="text-button" aria-label="查看全部专家" onClick={() => navigate('专家')}>全部专家 <Icon name="right" size={13} /></button>
      </div>
      <div className="sg-recent-colleagues-grid">
        {featuredColleagues.map((colleague) => <button key={colleague.id} type="button" className="sg-colleague-card"
          aria-label={`交办给 ${colleague.alias}（${colleague.title}）`}
          onClick={() => suggest(buildExpertAssignmentPrompt(colleague))}>
          <img className="sg-avatar sg-avatar--48" src={colleague.avatar} alt={colleague.alias} width={48} height={48} />
          <span>
            <strong>{colleague.alias}</strong>
            <small>{colleague.title}</small>
          </span>
          <Icon name="right" size={14} />
        </button>)}
      </div>
    </section>
  </div>
}

/** ADR-0311: the observed file-candidates submenu state (O02.files.menu.open). */
type FilesMenuState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'read'; readonly entries: readonly DesktopFileCandidate[]; readonly truncated: boolean }
  | { readonly kind: 'refused'; readonly code: string }

function ContextMenu({ notice, workspaceRoot, matterRef, inputSelections, navigate, onPickMode, onPickSite, onPickSkill, onPickPlugin }: {
  readonly notice: (message: string) => void
  readonly workspaceRoot?: string
  /** The active matter, needed by the file-reference half: a workspace path alone cannot
   *  identify a scope, so main binds the reference to this matter. */
  readonly matterRef?: string
  /** W5 O02: the skill/plugin projection the 技能/插件 submenus render (GET /.sage/state). */
  readonly inputSelections?: DesktopInputSelections
  /** 管理技能/插件 and 探索更多 land on the extensions page — the only navigation these
   *  menus perform. */
  readonly navigate: (page: Page) => void
  /** QB5-01/02: 目标/计划 are composer-local modes; the composer owns the chip + focus. */
  readonly onPickMode: (mode: 'goal' | 'plan') => void
  /** QB5-03: 站点 inserts the composer's site chip and opens the template panel. */
  readonly onPickSite: () => void
  /** A user-invocable skill pick becomes a local composer chip; nothing is posted. */
  readonly onPickSkill: (skill: DesktopInputSkill) => void
  readonly onPickPlugin?: (plugin: DesktopInputPlugin) => void
}): ReactNode {
  const [open, setOpen] = useState(false)
  // ADR-0311: the 工作区文件 submenu — real candidates from the T03 route. The local substring
  // filter is an inference of this implementation: the observation verified NO filtering
  // behavior at all (neither server-side nor local); it is registered as such in the blockers.
  const [filesOpen, setFilesOpen] = useState(false)
  const [filesQuery, setFilesQuery] = useState('')
  const [files, setFiles] = useState<FilesMenuState>({ kind: 'idle' })
  // W5 O02: the 技能/插件 submenus consume the inputSelections projection; the local substring
  // filter mirrors the files submenu's registered inference (no filtering was observed).
  const [skillsOpen, setSkillsOpen] = useState(false)
  const [skillsQuery, setSkillsQuery] = useState('')
  const [pluginsOpen, setPluginsOpen] = useState(false)
  const [pluginsQuery, setPluginsQuery] = useState('')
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
  const skillsItem = useRef<HTMLButtonElement>(null)
  const skillsInput = useRef<HTMLInputElement>(null)
  const pluginsItem = useRef<HTMLButtonElement>(null)
  const pluginsInput = useRef<HTMLInputElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  // Every close path goes through the same reset: a stale submenu must never resurface on reopen.
  const resetSubmenu = () => {
    setFilesOpen(false); setFilesQuery(''); setFiles({ kind: 'idle' }); filesEpoch.current += 1
    setSkillsOpen(false); setSkillsQuery('')
    setPluginsOpen(false); setPluginsQuery('')
  }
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
  const backToRoot = () => {
    const rootItem = filesOpen ? filesItem.current : skillsOpen ? skillsItem.current : pluginsItem.current
    resetSubmenu()
    rootItem?.focus()
  }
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
    if (skillsOpen) skillsInput.current?.focus()
    if (pluginsOpen) pluginsInput.current?.focus()
  }, [filesOpen, skillsOpen, pluginsOpen])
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
    // While a submenu is open the root item cycling stays quiet; Left returns to the root.
    if (filesOpen || skillsOpen || pluginsOpen) {
      if (event.key === 'ArrowLeft') { event.preventDefault(); event.stopPropagation(); backToRoot() }
      return
    }
    // Observed exit, second half: Left at the context root returns to the input entry.
    if (event.key === 'ArrowLeft') { event.preventDefault(); event.stopPropagation(); close(); return }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    // Disabled rows (model-only skills, plugin projections, busy file rows) cannot take focus —
    // focus() on them is a no-op, so cycling must skip them or it would stall on one forever.
    const items = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])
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
    {open && <div className={`small-menu context-menu${filesOpen ? ' files-open' : ''}${skillsOpen || pluginsOpen ? ' submenu-open' : ''}`} id="desktop-context-menu" ref={menu} role="menu" aria-label="上下文类型">
      {contextItems.map(item => {
        // The unavailable face stays for what this renderer genuinely cannot do yet: 工作区文件
        // without a workspace root. 目标/计划/站点 are composer-local; 技能/插件 always answer
        // with their submenu's honest projection (never the root-level 不可用).
        if (item.label !== '工作区文件' && item.label !== '技能' && item.label !== '插件') {
          const pick = item.label === '目标' ? () => onPickMode('goal')
            : item.label === '计划' ? () => onPickMode('plan')
            : item.label === '站点' ? onPickSite
            : null
          if (pick === null) throw new Error(`unhandled context item ${item.label}`)
          return <button type="button" role="menuitem" key={item.label} aria-label={item.label}
            onClick={() => { close(); pick() }}>
            <span className="composer-context-item"><Icon name={item.icon} size={14} />{item.label}</span>
          </button>
        }
        if (item.label === '工作区文件' && workspaceRoot !== undefined) {
          return <div key={item.label} className="context-files">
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
                      <button type="button" className="text-button" aria-label={`生成修改稿 ${reference.name}`}
                        disabled={useBusy}
                        onClick={() => {
                          if (useBusy) return
                          setUseBusy(true)
                          setUseNote(null)
                          void createDesktopEditDraft(reference.referenceId).then((outcome) => {
                            setUseBusy(false)
                            if (outcome.kind === 'created') {
                              setUseNote(`已生成修改稿 ${outcome.draft.draftId}（可在工作区页查看与比对差异）。`)
                            } else if (outcome.kind === 'unknown') {
                              setUseNote('生成修改稿结果未知（网络或超时）。')
                            } else {
                              setUseNote(`生成修改稿被拒绝（${outcome.code}）。`)
                            }
                          })
                        }}>生成修改稿</button>
                      {useNote !== null ? <p className="context-files-note" role="status">{useNote}</p> : null}
                    </div>
                    : null}
                </>
              })()
              : null}
          </div>}
          </div>
        }
        if (item.label === '工作区文件') {
          return <button type="button" role="menuitem" key={item.label} aria-label={`${item.label}：不可用`}
            onClick={() => { notice(`${item.label}尚未接通，当前不可用；未添加上下文，草稿已保留。`); close() }}>
            <span className="composer-context-item"><Icon name={item.icon} size={14} />{item.label}</span><small>不可用</small>
          </button>
        }
        if (item.label === '技能') {
          return <div key={item.label} className="context-files">
            <button type="button" role="menuitem" ref={skillsItem} aria-label="技能" aria-haspopup="menu"
              aria-expanded={skillsOpen} className={skillsOpen ? 'active' : ''}
              onClick={() => { if (skillsOpen) backToRoot(); else { setSkillsOpen(true); setSkillsQuery('') } }}>
              <span className="composer-context-item"><Icon name={item.icon} size={14} />{item.label}</span>
            </button>
            {skillsOpen && <div className="small-menu context-submenu" role="menu" aria-label="技能选择">
              <input ref={skillsInput} className="context-files-search" aria-label="搜索技能" placeholder="搜索技能"
                value={skillsQuery}
                onChange={(event) => setSkillsQuery(event.target.value)}
                onKeyDown={(event) => {
                  // Left keeps the files submenu's caret semantics: empty query = back to root.
                  if (event.key === 'ArrowLeft') { event.stopPropagation(); if (skillsQuery === '') { event.preventDefault(); backToRoot() } }
                }} />
              {inputSelections === undefined || inputSelections.state === 'unavailable'
                ? <p className="context-files-note" role="status">技能清单未接通（{inputSelections?.code ?? 'skills-unavailable'}）</p>
                : null}
              {inputSelections !== undefined && inputSelections.state === 'read' ? (() => {
                const query = skillsQuery.trim().toLowerCase()
                const rows = query === '' ? inputSelections.skills : inputSelections.skills.filter((entry) => entry.name.toLowerCase().includes(query))
                return rows.length === 0
                  ? <p className="context-files-note" role="status">没有匹配的技能</p>
                  : rows.map((entry) => <button type="button" role="menuitem" key={entry.name} aria-label={`选择技能 ${entry.name}`}
                    disabled={!entry.userInvocable}
                    onClick={() => { close(); onPickSkill(entry) }}>
                    <span className="composer-context-item"><Icon name="bolt" size={14} />{entry.name}</span>
                    {entry.userInvocable ? null : <small>仅模型可调用</small>}
                  </button>)
              })() : null}
              {inputSelections?.state === 'read' && inputSelections.skillsNote !== null
                ? <p className="context-files-note" role="status">{inputSelections.skillsNote}</p>
                : null}
              <button type="button" role="menuitem" aria-label="管理技能" onClick={() => { close(); navigate('扩展') }}>管理技能</button>
              <button type="button" role="menuitem" aria-label="探索更多技能" onClick={() => { close(); navigate('扩展') }}>探索更多技能</button>
            </div>}
          </div>
        }
        return <div key={item.label} className="context-files">
          <button type="button" role="menuitem" ref={pluginsItem} aria-label="插件" aria-haspopup="menu"
            aria-expanded={pluginsOpen} className={pluginsOpen ? 'active' : ''}
            onClick={() => { if (pluginsOpen) backToRoot(); else { setPluginsOpen(true); setPluginsQuery('') } }}>
            <span className="composer-context-item"><Icon name={item.icon} size={14} />{item.label}</span>
          </button>
          {pluginsOpen && <div className="small-menu context-submenu" role="menu" aria-label="插件选择">
            <input ref={pluginsInput} className="context-files-search" aria-label="搜索插件" placeholder="搜索插件"
              value={pluginsQuery}
              onChange={(event) => setPluginsQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowLeft') { event.stopPropagation(); if (pluginsQuery === '') { event.preventDefault(); backToRoot() } }
              }} />
            {inputSelections?.state !== 'read'
              ? <>
                {inputSelections?.pluginsNote != null ? <p className="context-files-note" role="status">{inputSelections.pluginsNote}</p> : null}
                <p className="context-files-note" role="status">插件清单未接通（{inputSelections?.code ?? 'plugins-unavailable'}）</p>
              </>
              : null}
            {inputSelections !== undefined && inputSelections.state === 'read' ? (() => {
              const query = pluginsQuery.trim().toLowerCase()
              const rows = query === '' ? inputSelections.plugins : inputSelections.plugins.filter((entry) => entry.identity.toLowerCase().includes(query))
              return rows.length === 0
                ? <button type="button" role="menuitem" disabled>未找到匹配的插件</button>
                : rows.map((entry) => <div key={entry.identity} className="context-plugin-row">
                  <button type="button" role="menuitem" aria-label={`插件 ${entry.identity}`} disabled>
                    <span className="composer-context-item"><Icon name="grid" size={14} />{entry.identity}</span>
                    {entry.version !== null ? <small>{entry.version}</small> : null}
                  </button>
                  {onPickPlugin !== undefined
                    ? <button type="button" className="text-button" aria-label={`携带插件引用 ${entry.identity}`}
                      onClick={() => { close(); onPickPlugin(entry) }}>携带引用</button>
                    : null}
                </div>)
            })() : null}
            {inputSelections?.state === 'read' && inputSelections.pluginsNote !== null
              ? <p className="context-files-note" role="status">{inputSelections.pluginsNote}</p>
              : null}
            <button type="button" role="menuitem" aria-label="管理插件" onClick={() => { close(); navigate('扩展') }}>管理插件</button>
            <button type="button" role="menuitem" aria-label="探索更多插件" onClick={() => { close(); navigate('扩展') }}>探索更多插件</button>
          </div>}
        </div>
      })}
    </div>}
  </div>
}

function Composer({ draft, changeDraft, notice, setNotice, navigate, busy, uncertain, hasSession, executing, paused, contextUsage, workspaceRoot, workspaceTitle, runMode, onAction, modelRoutesController, catalogDefault, onConfigureModels, matterRef, canSubmit, submitBlocked, inputSelections, siteTemplates, sessionPlanMode, attachments, onRefreshState }: {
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
  /** Deep link: opens Settings on the 模型 pane from the selector's 前往模型设置 entry. */
  readonly onConfigureModels?: () => void
  /** The active matter: main binds a file reference to it, so the renderer cannot invent one. */
  readonly matterRef?: string
  /** The session's own submit gate (session.ts). Absent = no session slot; the click reaches the
   *  controller, which answers '发送尚未接通'. `false` disables the button and names the reason. */
  readonly canSubmit?: boolean
  readonly submitBlocked?: DesktopSubmitGate | null
  /** W5 O02: the input-area projections the context submenus render (GET /.sage/state slots). */
  readonly inputSelections?: DesktopInputSelections
  readonly siteTemplates?: DesktopSiteTemplates
  readonly sessionPlanMode?: DesktopSessionPlanMode
  readonly attachments?: DesktopAttachmentStatus
  readonly onRefreshState?: () => void
}): ReactNode {
  const composing = useRef(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const focusInput = () => inputRef.current?.focus({ preventScroll: true })
  // W5 O02 composer-local modes (QB5-01..03): goal/plan are mutually exclusive and purely local;
  // the site chip + template panel survive until the user removes or collapses them. None of
  // these post anything — the exits are local restores, never a task send.
  const [mode, setMode] = useState<'goal' | 'plan' | null>(null)
  const [site, setSite] = useState(false)
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [skill, setSkill] = useState<DesktopInputSkill | null>(null)
  const [plugin, setPlugin] = useState<DesktopInputPlugin | null>(null)
  const pickMode = (picked: 'goal' | 'plan') => {
    setMode(picked)
    focusInput()
    if (picked === 'plan' && hasSession) {
      void switchDesktopPlanMode(true).then((outcome) => {
        if (outcome.kind === 'settled') {
          onRefreshState?.()
        }
      })
    } else if (picked === 'goal' && mode === 'plan' && hasSession) {
      void switchDesktopPlanMode(false).then((outcome) => {
        if (outcome.kind === 'settled') {
          onRefreshState?.()
        }
      })
    }
  }
  const closeMode = () => {
    const previous = mode
    setMode(null)
    focusInput()
    if (previous === 'plan' && hasSession) {
      void switchDesktopPlanMode(false).then((outcome) => {
        if (outcome.kind === 'settled') {
          onRefreshState?.()
        }
      })
    }
  }
  const draftBytes = new TextEncoder().encode(draft).length
  // Attachment pick. The route opens the OS dialog, so it gets its own long budget and its own
  // honesty rule: `cancelled` is a user decision (not a failure), and a timeout is `unknown`
  // because the dialog cannot be aborted from here — main may still seal candidates afterwards.
  const [pickBusy, setPickBusy] = useState(false)
  const [pickNote, setPickNote] = useState('')
  const [localAttachments, setLocalAttachments] = useState<readonly DesktopAttachmentItem[]>([])
  const [attBusyId, setAttBusyId] = useState<string | null>(null)
  const visibleAttachments: readonly DesktopAttachmentItem[] = (() => {
    const byId = new Map<string, DesktopAttachmentItem>()
    if (attachments?.state === 'read') {
      for (const item of attachments.items) byId.set(item.itemId, item)
    }
    for (const item of localAttachments) byId.set(item.itemId, item)
    return [...byId.values()].filter((item) => item.stage !== 'cancelled' && item.stage !== 'sent')
  })()
  const pickFiles = async (workspaceRoot: string, matterRef: string) => {
    if (pickBusy) return
    setPickBusy(true)
    setPickNote('picking')
    try {
      const outcome = await pickDesktopAttachments(workspaceRoot, matterRef)
      if (outcome.kind === 'picked') {
        setLocalAttachments((prev) => {
          const map = new Map(prev.map((x) => [x.itemId, x]))
          for (const item of outcome.items) map.set(item.itemId, item)
          return [...map.values()]
        })
        const refused = outcome.refused.length
        setPickNote(outcome.items.length === 0 && refused === 0
          ? '没有选中任何文件；草稿已保留。'
          : `已选择 ${String(outcome.items.length)} 个文件${refused === 0 ? '' : `，${String(refused)} 个被拒绝`}；这些只是候选，尚未上传。`)
        onRefreshState?.()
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
  const uploadAttachmentItem = async (itemId: string) => {
    if (attBusyId !== null || matterRef === undefined || workspaceRoot === undefined) return
    setAttBusyId(itemId)
    try {
      const outcome = await uploadDesktopAttachment(itemId, matterRef, workspaceRoot)
      if (outcome.kind === 'stored') {
        setLocalAttachments((prev) => {
          const map = new Map(prev.map((x) => [x.itemId, x]))
          map.set(itemId, outcome.item)
          return [...map.values()]
        })
        setNotice(`附件「${outcome.item.name}」已上传就绪，将随下一条非空消息一同发送。`)
        onRefreshState?.()
      } else if (outcome.kind === 'unknown') {
        setNotice('附件上传结果未知（网络或超时）——请刷新状态核对。')
      } else {
        setNotice(`附件上传被拒绝（${outcome.code}）。`)
      }
    } finally {
      setAttBusyId(null)
    }
  }
  const cancelAttachmentItem = async (itemId: string, name: string) => {
    if (attBusyId !== null) return
    setAttBusyId(itemId)
    try {
      const outcome = await cancelDesktopAttachment(itemId)
      if (outcome.kind === 'cancelled') {
        setLocalAttachments((prev) => {
          const existing = prev.find((x) => x.itemId === itemId) ?? attachments?.items.find((x) => x.itemId === itemId)
          if (existing === undefined) return prev
          const map = new Map(prev.map((x) => [x.itemId, x]))
          map.set(itemId, { ...existing, stage: 'cancelled' as const })
          return [...map.values()]
        })
        setNotice(`已取消附件「${name}」。`)
        onRefreshState?.()
      } else if (outcome.kind === 'unknown') {
        setNotice('取消附件结果未知（网络或超时）。')
      } else {
        setNotice(`取消附件被拒绝（${outcome.code}）。`)
      }
    } finally {
      setAttBusyId(null)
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
      {templatesOpen && <SiteTemplatesPanel {...(siteTemplates === undefined ? {} : { catalog: siteTemplates })} onCollapse={() => { setTemplatesOpen(false); focusInput() }} />}
      {(mode !== null || site || skill !== null || plugin !== null || visibleAttachments.length > 0) && <div className="composer-chips">
        {mode !== null && <ComposerModeChip mode={mode} {...(sessionPlanMode === undefined ? {} : { planMode: sessionPlanMode })} onClose={closeMode} />}
        {skill !== null && <ComposerSkillChip skill={skill} onRemove={() => { const removed = skill.name; setSkill(null); focusInput(); if (hasSession) { void clearDesktopInput('skill', removed).then(() => onRefreshState?.()) } }} />}
        {plugin !== null && <ComposerPluginChip plugin={plugin} onRemove={() => { const removed = plugin.identity; setPlugin(null); focusInput(); if (hasSession) { void clearDesktopInput('plugin', removed).then(() => onRefreshState?.()) } }} />}
        {site && <ComposerSiteChip templatesOpen={templatesOpen} onToggle={() => setTemplatesOpen(value => !value)}
          onRemove={() => { setSite(false); setTemplatesOpen(false); focusInput() }} />}
        {visibleAttachments.map((att) => <span key={att.itemId} className="composer-mode-chip" aria-label={`附件 ${att.name}`} data-attachment-stage={att.stage}>
          <Icon name="file" size={12} />{att.name}
          <small className="composer-site-tag">
            {att.stage === 'candidate' ? '待上传'
              : att.stage === 'uploading' ? `上传中${att.sentBytes === null ? '' : ` ${String(att.sentBytes)}B`}`
              : att.stage === 'stored' ? '已就绪（随下条消息发送）'
              : att.stage === 'source-changed' ? `源文件已变更（${att.code ?? 'attachment-source-changed'}）`
              : `失败（${att.code ?? 'failed'}）`}
          </small>
          {(att.stage === 'candidate' || att.stage === 'failed') && matterRef !== undefined && workspaceRoot !== undefined
            ? <button type="button" className="text-button" aria-label={`上传附件 ${att.name}`} disabled={attBusyId !== null} onClick={() => { void uploadAttachmentItem(att.itemId) }}>上传</button>
            : null}
          <button type="button" aria-label={`取消附件 ${att.name}`} disabled={attBusyId !== null} onClick={() => { void cancelAttachmentItem(att.itemId, att.name) }}>×</button>
        </span>)}
      </div>}
      <textarea ref={inputRef} aria-label="任务输入" placeholder="描述你想完成的任务…" value={draft}
        onChange={event => changeDraft(event.target.value)}
        onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing && !composing.current && event.keyCode !== 229) {
            const sendShortcut = readPreferredSendShortcut()
            const shouldSubmit = sendShortcut === '⌘ Enter'
              ? (event.metaKey || event.ctrlKey)
              : !event.shiftKey
            if (shouldSubmit) {
              event.preventDefault(); submit()
            }
          }
        }} />
      <div className="composer-toolbar"><div className="composer-tools">
        <ContextMenu notice={setNotice} navigate={navigate} {...(workspaceRoot === undefined ? {} : { workspaceRoot })}
          {...(matterRef === undefined ? {} : { matterRef })}
          {...(inputSelections === undefined ? {} : { inputSelections })}
          onPickMode={pickMode}
          onPickSite={() => { setSite(true); setTemplatesOpen(true); focusInput() }}
          onPickSkill={(picked) => { setSkill(picked); focusInput(); if (hasSession) { void selectDesktopInput({ kind: 'skill', ref: picked.name }).then(() => onRefreshState?.()) } }}
          onPickPlugin={(picked) => { setPlugin(picked); focusInput(); if (hasSession) { void selectDesktopInput({ kind: 'plugin', ref: picked.identity }).then(() => onRefreshState?.()) } }} />
        {workspaceRoot === undefined || matterRef === undefined
          ? null
          : <button type="button" className="text-button" aria-label="附加文件"
            disabled={pickBusy || pickNote === 'picking'}
            onClick={() => { void pickFiles(workspaceRoot, matterRef) }}>
            {pickNote === 'picking' ? '选择中…' : '选择文件'}
          </button>}
        <ModelSelector controller={modelRoutesController} {...(catalogDefault !== undefined ? { initialDefault: catalogDefault } : {})}
          {...(onConfigureModels === undefined ? {} : { onConfigureModels })} />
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
    selectedInputs: state.kind === 'read' && state.inputSelections?.state === 'read' ? state.inputSelections.selected : selectedInputs,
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
  // P7-O4: the composer's first-screen model label. One catalog read, only once the desktop
  // holds a real read AND the account is signed-in — before that the label stays neutral and
  // mount issues no extra request.
  const [catalogDefault, setCatalogDefault] = useState<string | undefined>(undefined)
  const catalogPreRead = useRef(false)
  useEffect(() => {
    if (catalogPreRead.current || state.kind !== 'read') return
    if (accountRead.kind !== 'read' || accountRead.state.auth !== 'signed-in') return
    catalogPreRead.current = true
    void modelRoutesController.catalog().then((outcome) => {
      if (outcome.kind === 'read' && outcome.catalog.default !== null) setCatalogDefault(selectionLabel(outcome.catalog))
    })
  }, [state, accountRead, modelRoutesController])
  // Settings deep link: 前往模型设置 opens Settings directly on the 模型 pane; ordinary
  // navigation resets the landing pane to 外观与显示.
  const [settingsInitialPane, setSettingsInitialPane] = useState<'appearance' | 'models'>('appearance')
  // P1 follow-up: a workspace chip on the home page carries its id into the workspace page's
  // link prefill instead of dropping the user back to an unselected dropdown.
  const [homePrefillWorkspaceId, setHomePrefillWorkspaceId] = useState<string | undefined>(undefined)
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
  const navigate = (next: Page, settingsPane: 'appearance' | 'models' = 'appearance') => {
    if (next === '新任务' && draft.length > 0) setNotice('草稿已保留；返回输入不会创建任务，也不会清空已有内容。')
    setSettingsInitialPane(settingsPane)
    setPage(next)
    // A page that renders device-local data must not paint the PREVIOUS read forever: background
    // polling deliberately keeps the last projection so the session view is not unmounted every
    // couple of seconds (session-controller comment), which also means a switch into such a page
    // shows stale rows — measured 2026-10-26: after the collaboration store became unreadable,
    // switching to 协作 still showed the old count.
    //
    // Scoped to those pages on purpose. A blanket refresh-on-navigate would add a read to every
    // navigation, and several existing specs pin the exact read count around a navigate-then-act
    // sequence; widening the seam to satisfy them would be changing the instrument to fit the
    // measurement. Only the pages whose whole content is a device-local read pay for it.
    if (next === '协作' || next === '知识中心' || next === '站点') refreshNow()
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
    <Sidebar page={page} navigate={navigate} account={{ read: accountRead, busy: accountBusy, onAction: actOnAccount, onRefresh: refreshAccount }} preferences={preferencesController} searchTrigger={searchTrigger} {...(boundWorkspaceTitle === undefined ? {} : { workspaceTitle: boundWorkspaceTitle })} {...(state.kind === 'read' && state.monitor !== undefined ? { monitor: state.monitor } : {})} />
    <main className="product-surface" aria-label="Sage 桌面">
      <div className="home-page">
        {taskSurface ? <div className="home-top"><span />
          <div className="home-top-actions">
            <button type="button" className="text-button" aria-label="终端"
              data-terminal-state={session?.terminal?.state ?? 'unverified'}
              onClick={() => {
                const termSection = typeof document !== 'undefined' ? document.querySelector<HTMLElement>('[aria-label="集成终端"]') : null
                const details = termSection?.querySelector<HTMLDetailsElement>('details.session-drawer') ?? null
                if (details !== null) details.open = true
                if (typeof termSection?.scrollIntoView === 'function') termSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
                setNotice(session?.terminal?.state === 'read'
                  ? `工作台独立终端面板尚未接通；已展开集成终端区（当前会话已记录 ${String(session.terminal.terminals.length)} 个只读终端输出）。`
                  : '工作台独立终端面板尚未接通；会话内只读终端输出见当前会话的集成终端区。')
              }}>
              <Icon name="monitor" size={14} />终端
            </button>
            <button className="text-button" onClick={() => navigate('移动端')}><Icon name="monitor" size={15} />下载移动端 <Icon name="chevron" size={12} /></button>
          </div>
        </div> : null}
        {composerSurface ? <ReadStatus state={state} retry={retry} busy={busy} /> : null}
        {taskSurface
          ? (session === undefined ? <HomeContent navigate={navigate} suggest={suggest} workspace={boundWorkspace}
              availableWorkspaces={availableWorkspaces}
              {...(boundWorkspaceId === undefined ? {} : { boundWorkspaceId })}
              onSelectWorkspace={(workspaceId) => { setHomePrefillWorkspaceId(workspaceId); navigate('工作区') }} />
            : <DesktopSessionView title={session.title} execution={session.execution} lastTurnEnd={session.lastTurnEnd}
              paused={session.paused} streamBroken={session.streamBroken} messages={session.messages}
              {...(session.messageEditableRefs === undefined ? {} : { messageEditableRefs: session.messageEditableRefs })}
              {...(session.replyError === undefined ? {} : { replyError: session.replyError })}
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
              matterRef={session.context.matterRef}
              onSideChatChanged={() => refreshNow()}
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
              onSuggest={suggest}
              {...archive} />)
          : page === '专家'
            ? <ExpertsPage onStartChat={(expert, promptText) => {
              changeDraft(promptText)
              setNotice(`已选择专家「${expert.alias}（${expert.title}）」，交办目标已填入草稿，确认后可发送。`)
              setPage('新任务')
            }} />
          : page === '扩展'
            ? <ExtensionsPage controller={extensionsController} />
          : page === '知识中心'
            ? <KnowledgePage
              onKnowledgeChanged={refreshNow}
              {...(state.kind === 'read' && state.readoutKnowledge !== undefined ? { readoutKnowledge: state.readoutKnowledge } : {})}
              {...(state.kind === 'read' && state.workspaces !== undefined && state.workspaces.state === 'read'
                ? { workspaces: state.workspaces.entries.map((entry) => ({ workspaceId: entry.workspaceId, title: entry.title })) }
                : {})} />
          : page === '协作'
            ? <CollaborationPage
              onChanged={refreshNow}
              {...(state.kind === 'read' && state.readoutCollaboration !== undefined ? { readoutCollaboration: state.readoutCollaboration } : {})} />
          : page === '站点'
            ? <SitesPage
              {...(state.kind === 'read' && state.siteTemplates !== undefined ? { siteTemplates: state.siteTemplates } : {})}
              onRefresh={async () => { refreshNow(); await new Promise((resolve) => setTimeout(resolve, 180)) }} />
          : page === '自动化'
            ? <AutomationPage onBack={() => navigate('新任务')}
              {...(state.kind === 'read' && state.workspaces !== undefined && state.workspaces.state === 'read'
                ? { workspaces: state.workspaces.entries.map((entry) => ({ workspaceId: entry.workspaceId, title: entry.title })) }
                : {})} />
          : page === '移动端'
            ? <MobilePage onBack={() => navigate('新任务')} />
          : page === '运行模式'
            ? <MonitorPage state={state}
              {...(session === undefined ? {} : { session })}
              plans={session?.plans ?? null}
              {...(state.kind === 'read' && state.artifacts !== undefined ? { artifacts: state.artifacts } : {})}
              onPlansChanged={refreshNow}
              onPrepareStep={prepareDesktopPlanStep}
              navigate={navigate} />
          : page === '工作区'
            ? <WorkspacePage state={state} retry={retry} refreshNow={refreshNow} navigate={navigate}
              {...(homePrefillWorkspaceId === undefined ? {} : { initialPrefillWorkspaceId: homePrefillWorkspaceId })} />
            : page === '搜索'
              ? <SearchPage navigate={navigate} restoreFocus={() => searchTrigger.current?.focus()} />
              : page === '账号与设置'
                ? <DesktopSettingsView controller={preferencesController} credential={credentialController} modelRoutes={modelRoutesController} settings={settingsController}
                  initialPane={settingsInitialPane}
                  {...(state.kind === 'read' && state.settingsLeaves !== undefined ? { leaves: state.settingsLeaves } : {})}
                  onBack={() => navigate('新任务')}
                  onNavigatePage={(target) => navigate(target)}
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
          onConfigureModels={() => navigate('账号与设置', 'models')}
          {...(catalogDefault !== undefined ? { catalogDefault } : {})}
          {...(state.kind === 'read' && state.inputSelections !== undefined ? { inputSelections: state.inputSelections } : {})}
          {...(state.kind === 'read' && state.siteTemplates !== undefined ? { siteTemplates: state.siteTemplates } : {})}
          {...(state.kind === 'read' && state.sessionPlanMode !== undefined ? { sessionPlanMode: state.sessionPlanMode } : {})}
          {...(state.kind === 'read' && state.attachments !== undefined ? { attachments: state.attachments } : {})}
          {...(session === undefined ? {} : { matterRef: session.context.matterRef })}
          onRefreshState={() => refreshNow()} /> : null}
      </div>
    </main>
  </div>
}
