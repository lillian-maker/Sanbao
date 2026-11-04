import { ALL_CROSS_BORDER_RELAY_STORIES, buildCrossBorderGoalConvergence, buildCrossBorderLoopSchedule, buildCrossBorderSpecContract, buildCrossBorderWakerFlow, buildWorkspaceRulesGuardrailBlock, CROSS_BORDER_RELAY_STORIES, computeCrossBorderMargin, computeVolumetricShipping, deriveExpertDeliverableWorkflow, distillCrossBorderMemoryDream, evaluateBetterHarnessAudit, evaluateCrossBorderTeamInsights, evaluateMatterOutcomeRubric, evaluateUltraReviewTriad, filterWorkspaceRuleCandidates, formatSlashCommandHelpMarkdown, generateTieredQuotationCsv, optimizeCrossBorderPrompt, scanListingCompliance, SLASH_COMMAND_REGISTRY, type ExtendedRelayStoryId } from './overseas-commerce-engine.js'
import { estimateSessionUsageLedger, evaluateModelRoutingMatrix } from './relay-hub-engine.js'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'

import { SAGE_LOGIN_PATH, SAGE_LOGOUT_PATH, SAGE_REQUEST_TIMEOUT_MS } from '../../contracts.js'
import { readDesktopBootstrapState, readDesktopState, type DesktopBootstrapRead, type DesktopRead } from './client.js'
import { selectDesktopMatter } from './matter-selection.js'
import { Icon, SageBrandLogo, SageBrandMark, TreeStamp, type DesktopIconName } from './icons.js'
import { createDevicePreferencesController, type DevicePreferencesController } from './device-preferences.js'
import { createInstanceCredentialController } from './instance-credential.js'
import { createModelRoutesController, type ModelRoutesController } from './model-routes.js'
import { createSettingsController } from './settings-controller.js'
import { createExtensionsController } from './extensions-controller.js'
import { ModelSelector, selectionLabel } from './model-selector.js'
import { DesktopSettingsView, readPreferredSendShortcut, readSessionWindowBag } from './settings-view.js'
import { useDesktopSession, type DesktopReadState } from './session-controller.js'
import { SUBMIT_GATE_LABEL, type DesktopClarificationAnswer, type DesktopSubmitGate } from './session.js'
import type { DesktopInputPlugin, DesktopInputSelections, DesktopInputSkill, DesktopSessionPlanMode, DesktopSiteTemplates } from './client.js'
import { ComposerExpertChip, ComposerModeChip, ComposerPluginChip, ComposerSiteChip, ComposerSkillChip, SiteTemplatesPanel } from './composer-context-extras.js'
import { EXPERT_PRESET_BUNDLES } from './expert-skill-bundles.js'
import { createDesktopFileReference, listDesktopFileCandidates, useDesktopFileReference, type DesktopFileCandidate } from './files.js'
import { ExpertsPage, buildExpertAssignmentPrompt } from './experts.js'
import { EXPERT_REGISTRY, type ExpertRecord } from './expert-registry.generated.js'
import { MobilePage } from './mobile-page.js'
import { AutomationPage, KnowledgePage, SitesPage } from './observed-pages.js'
import { CollaborationPage } from './collaboration-page.js'
import { DEVICE_PREFERENCE_OPTIONS, type DevicePreferencePatch } from './device-preferences.js'
import { DesktopSessionView } from './session-view.js'
import { closeDesktopArtifact, openDesktopArtifact, retryDesktopArtifact, setDesktopArtifactFullscreen, setDesktopArtifactWindow } from './artifacts.js'
import { answerDesktopApproval, answerDesktopClarification, editPendingInput, editQueueItem, removePendingInput, removeQueueItem, withdrawDesktopApproval, type SessionControlResult } from './session-controls.js'
import { readDesktopTerminal } from './terminal.js'
import { observeDesktopArtifacts, type DesktopObserveOutcome } from './run-log.js'
import { openDesktopExternalLink } from './governance.js'
import { createDesktopPlan, prepareDesktopPlanStep } from './plans.js'
import { createDesktopEditDraft } from './edit-drafts.js'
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

export { MatterSection, WorkspacePage } from './workspace-and-matter-pages.js'
import { WorkspacePage } from './workspace-and-matter-pages.js'

export { ExtensionsPage, MonitorPage, SearchPage } from './monitor-and-search-pages.js'
import { ExtensionsPage, MonitorPage, SearchPage } from './monitor-and-search-pages.js'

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

function AccountEntry({ account, navigate, preferences, diagnostics }: { readonly account: DesktopAccountState, readonly navigate: (page: Page) => void, readonly preferences: DevicePreferencesController, readonly diagnostics?: { readonly harnessVersion: string | null; readonly profileGeneration: string | null; readonly manifestSha256Short: string | null } }): ReactNode {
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
            <dt>版本</dt><dd>{diagnostics?.harnessVersion ?? '—'}</dd>
            <dt>构建</dt><dd>{diagnostics?.profileGeneration ?? '—'}</dd>
            <dt>发布日期</dt><dd>{diagnostics?.manifestSha256Short !== undefined && diagnostics.manifestSha256Short !== null ? `manifest:${diagnostics.manifestSha256Short}` : '—'}</dd>
          </dl>
          <button type="button" className="sg-button" disabled title="版本信息待接入">检查更新</button>
          <div className="sg-divider" />
          <p>Copyright © 2026 Sage</p>
        </div>
      </div>
    </div>}
  </div>
}

function Sidebar({ page, navigate, account, preferences, workspaceTitle, searchTrigger, monitor, diagnostics }: { readonly page: Page; readonly navigate: (page: Page) => void; readonly account: DesktopAccountState; readonly preferences: DevicePreferencesController; /** P7-O3: the bound workspace's real title; undefined = not yet read (never the literal fallback). */ readonly workspaceTitle?: string; readonly searchTrigger?: RefObject<HTMLButtonElement | null>; readonly monitor?: { readonly state: 'read' | 'unavailable'; readonly steps: { readonly state: string; readonly observedRecords: number } }; readonly diagnostics?: { readonly harnessVersion: string | null; readonly profileGeneration: string | null; readonly manifestSha256Short: string | null } }): ReactNode {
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
        <AccountEntry account={account} navigate={navigate} preferences={preferences} {...(diagnostics === undefined ? {} : { diagnostics })} />
      </div>
    </nav>
  </aside>
}

function HomeContent({ navigate, suggest, workspace, availableWorkspaces = [], boundWorkspaceId, onSelectWorkspace, resumableMatters = [], onResumeMatter, onPickExpert }: {
  readonly navigate: (page: Page) => void
  readonly suggest: (text: string) => void
  readonly workspace: WorkspaceSummaryCard
  readonly availableWorkspaces?: readonly { readonly workspaceId: string; readonly title: string }[]
  readonly boundWorkspaceId?: string
  readonly onSelectWorkspace?: (workspaceId: string) => void
  readonly resumableMatters?: readonly { readonly matterRef: string; readonly title: string }[]
  readonly onResumeMatter?: (matterRef: string) => void
  readonly onPickExpert?: (expert: ExpertRecord) => void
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
    {resumableMatters.length > 0 && onResumeMatter !== undefined
      ? <div className="workspace-chips" aria-label="继续已有事项">
        {resumableMatters.map((item) => <button key={item.matterRef} type="button" className="workspace-chip"
          aria-label={`恢复事项 ${item.title}`}
          onClick={() => onResumeMatter(item.matterRef)}><Icon name="chat" size={12} />继续：{item.title}</button>)}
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
          onClick={() => { onPickExpert?.(colleague); suggest(buildExpertAssignmentPrompt(colleague)) }}>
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

function ContextMenu({ notice, workspaceRoot, matterRef, inputSelections, navigate, onPickMode, onPickSite, onPickSkill, onPickPlugin, onInsertFileText, onRefreshState }: {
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
  readonly onInsertFileText?: (name: string, text: string) => void
  readonly onRefreshState?: () => void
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
        if (outcome.text !== null && onInsertFileText !== undefined) {
          onInsertFileText(reference.name, outcome.text)
        }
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
                              onRefreshState?.()
                              setTimeout(() => { setOpen(false); resetSubmenu() }, 500)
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
                const bag = readSessionWindowBag() as { sageLocalExtensions?: { 技能?: readonly { readonly id: string; readonly displayName: string }[] } }
                const extraSkills: readonly DesktopInputSkill[] = (bag.sageLocalExtensions?.技能 ?? [])
                  .filter((s) => !inputSelections.skills.some((b) => b.name === s.id))
                  .map((s): DesktopInputSkill => ({ name: s.id, description: s.displayName, source: 'user', provider: 'local', userInvocable: true, modelInvocable: true }))
                const allSkills = [...extraSkills, ...inputSelections.skills]
                const query = skillsQuery.trim().toLowerCase()
                const rows = query === '' ? allSkills : allSkills.filter((entry) => entry.name.toLowerCase().includes(query))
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
              const bag = readSessionWindowBag() as { sageLocalExtensions?: { 插件?: readonly { readonly id: string; readonly version: string }[]; 连接器?: readonly { readonly id: string; readonly version: string }[] } }
              const localPlugs = [...(bag.sageLocalExtensions?.插件 ?? []), ...(bag.sageLocalExtensions?.连接器 ?? [])]
                .filter((p) => !inputSelections.plugins.some((b) => b.identity === p.id))
                .map((p): DesktopInputPlugin => ({ identity: p.id, version: p.version || null, digestShort: null }))
              const allPlugins = [...localPlugs, ...inputSelections.plugins]
              const query = pluginsQuery.trim().toLowerCase()
              const rows = query === '' ? allPlugins : allPlugins.filter((entry) => entry.identity.toLowerCase().includes(query))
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

function Composer({ draft, changeDraft, notice, setNotice, navigate, busy, uncertain, hasSession, executing, paused, contextUsage, workspaceRoot, workspaceTitle, runMode, onAction, modelRoutesController, catalogDefault, onConfigureModels, matterRef, canSubmit, submitBlocked, inputSelections, siteTemplates, sessionPlanMode, attachments, activeExpert, onClearExpert, onRefreshState, observedArtifactCount = 0, acceptedPlanStepCount = 0 }: {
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
  readonly activeExpert?: ExpertRecord | null
  readonly onClearExpert?: () => void
  readonly onRefreshState?: () => void
  readonly observedArtifactCount?: number
  readonly acceptedPlanStepCount?: number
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
  const [slashActive, setSlashActive] = useState(0)
  const [skill, setSkill] = useState<DesktopInputSkill | null>(null)
  const [plugin, setPlugin] = useState<DesktopInputPlugin | null>(null)
  const prevSelectedCount = useRef<number>(inputSelections?.state === 'read' ? inputSelections.selected.length : 0)
  useEffect(() => {
    if (inputSelections?.state !== 'read') return
    const selSkill = inputSelections.selected.find((s) => s.kind === 'skill')
    const selPlugin = inputSelections.selected.find((s) => s.kind === 'plugin')
    if (selSkill !== undefined && skill === null) {
      const matched = inputSelections.skills.find((k) => k.name === selSkill.ref)
      setSkill(matched ?? { name: selSkill.ref, description: null, source: 'user', provider: 'local', userInvocable: true, modelInvocable: true })
    } else if (selSkill === undefined && prevSelectedCount.current > 0 && inputSelections.selected.length === 0) {
      setSkill(null)
    }
    if (selPlugin !== undefined && plugin === null) {
      const matched = inputSelections.plugins.find((p) => p.identity === selPlugin.ref)
      setPlugin(matched ?? { identity: selPlugin.ref, version: null, digestShort: null })
    } else if (selPlugin === undefined && prevSelectedCount.current > 0 && inputSelections.selected.length === 0) {
      setPlugin(null)
    }
    prevSelectedCount.current = inputSelections.selected.length
  }, [inputSelections])
  useEffect(() => {
    if (sessionPlanMode?.state === 'read' && sessionPlanMode.active && mode === null) {
      setMode('plan')
    }
  }, [sessionPlanMode])
  useEffect(() => {
    setLocalAttachments([])
    setPickNote('')
  }, [matterRef])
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
    for (const item of localAttachments) byId.set(item.itemId, item)
    if (attachments?.state === 'read') {
      for (const item of attachments.items) byId.set(item.itemId, item)
    }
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
  const probeAndInjectWorkspaceRules = async () => {
    if (workspaceRoot === undefined || workspaceRoot === '') {
      const fallbackBlock = buildWorkspaceRulesGuardrailBlock()
      changeDraft(draft.trim() === '' ? fallbackBlock : `${draft}\n\n${fallbackBlock}`)
      setNotice('已注入内置《跨境电商四层红线规则（cross-border-guardrails.md）》。')
      return
    }
    const listing = await listDesktopFileCandidates(workspaceRoot, '')
    if (listing.state !== 'read') {
      const fallbackBlock = buildWorkspaceRulesGuardrailBlock({ workspaceRoot })
      changeDraft(draft.trim() === '' ? fallbackBlock : `${draft}\n\n${fallbackBlock}`)
      setNotice(`工作区候选文件未就绪（${listing.code}），已注入内置跨境四层红线规则。`)
      return
    }
    const ruleCandidates = filterWorkspaceRuleCandidates(listing.entries)
    const matchedFiles: { path: string; version?: string; excerpt?: string }[] = []
    if (ruleCandidates.length > 0 && matterRef !== undefined) {
      const primary = ruleCandidates[0]!
      const refOut = await createDesktopFileReference(workspaceRoot, primary.path)
      if (refOut.kind === 'created') {
        const useOut = await useDesktopFileReference(refOut.reference.referenceId)
        if (useOut.kind === 'live') {
          matchedFiles.push({
            path: primary.path,
            version: useOut.reference.version,
            ...(useOut.text !== null ? { excerpt: useOut.text } : {}),
          })
        } else {
          matchedFiles.push({ path: primary.path, version: refOut.reference.version })
        }
      }
      for (const extra of ruleCandidates.slice(1, 4)) {
        matchedFiles.push({ path: extra.path })
      }
    }
    const block = buildWorkspaceRulesGuardrailBlock({ workspaceRoot, matchedFiles })
    changeDraft(draft.trim() === '' ? block : `${draft}\n\n${block}`)
    setNotice(matchedFiles.length > 0
      ? `已探测并注入工作区规则文件（${matchedFiles.map((f) => f.path).join(', ')}）。`
      : '已扫描工作区并注入内置《跨境电商四层红线规则》。')
  }
  const expandSlashCommand = (raw: string): boolean => {
    const trimmed = raw.trim()
    if (trimmed === '/help') {
      changeDraft(formatSlashCommandHelpMarkdown())
      return true
    }
    if (trimmed === '/plan') {
      pickMode('plan')
      changeDraft('')
      return true
    }
    if (trimmed.startsWith('/spec')) {
      const topic = trimmed.slice('/spec'.length).trim()
      const spec = buildCrossBorderSpecContract(topic, activeExpert?.title)
      changeDraft(spec.specMarkdown)
      if (matterRef !== undefined) {
        void createDesktopPlan({ matterRef, title: spec.specTitle, steps: [...spec.planSteps] }).then((res) => {
          if (res.kind === 'ok') {
            setNotice(`已创建 Spec 规格驱动计划「${spec.specTitle}」（${res.planId}）。`)
            onRefreshState?.()
          } else {
            setNotice(`已生成 Spec 规格契约草稿（计划写入状态：${res.kind === 'refused' ? res.code : 'unknown'}）。`)
          }
        })
      }
      return true
    }
    if (trimmed.startsWith('/harness')) {
      const payload = trimmed.slice('/harness'.length).trim() || '（当前未提供任务与核算参数，请补充后再执行五维自检）'
      const realArtifactCount = observedArtifactCount > 0 ? observedArtifactCount : visibleAttachments.length
      const realPlanSteps = acceptedPlanStepCount > 0 ? acceptedPlanStepCount : (mode !== null || (sessionPlanMode?.state === 'read' && sessionPlanMode.active) ? 3 : 0)
      const h = evaluateBetterHarnessAudit({ text: payload, hasWorkspace: Boolean(workspaceRoot), artifactCount: realArtifactCount, planStepCount: realPlanSteps })
      changeDraft(`【Better Harness 五维可靠性自检】总分 ${String(h.score)}/100（等级：${h.grade}）。\n${payload}`)
      return true
    }
    if (trimmed.startsWith('/margin')) {
      const nums = trimmed.slice('/margin'.length).match(/\d+(?:\.\d+)?/gu)?.map(Number) ?? []
      const hasCustom = (nums[0] ?? 0) > 0
      const priceUsd = hasCustom ? nums[0]! : 29.99
      const sourcingCny = (nums[1] ?? -1) >= 0 ? nums[1]! : 45
      const shipCny = (nums[2] ?? -1) >= 0 ? nums[2]! : 18
      const sampleMark = hasCustom ? '' : '（示例基准）'
      const r = computeCrossBorderMargin({ priceUsd, sourcingCostCny: sourcingCny, firstLegShippingCny: shipCny })
      changeDraft(`【/margin 跨境毛利与保本 ROAS 测算${sampleMark}】售价 ${String(r.revenueUsd)} / 采购 ¥${String(sourcingCny)} / 头程 ¥${String(shipCny)} -> 毛利率 ${String(r.grossMarginRate)}%，保本 ROAS = ${String(r.breakEvenRoas)}x。`)
      return true
    }
    if (trimmed.startsWith('/shipping')) {
      const tail = trimmed.slice('/shipping'.length).trim()
      const dm = tail.match(/(\d+(?:\.\d+)?)\s*[*x×]\s*(\d+(?:\.\d+)?)\s*[*x×]\s*(\d+(?:\.\d+)?)/u)
      const l = dm !== null ? Number(dm[1]) : 35
      const w = dm !== null ? Number(dm[2]) : 25
      const h = dm !== null ? Number(dm[3]) : 15
      const afterDim = dm !== null && dm.index !== undefined ? tail.slice(dm.index + dm[0].length) : tail
      const wm = afterDim.match(/(\d+(?:\.\d+)?)\s*(?:kg)?/iu)
      const actualWeightKg = wm !== null && Number(wm[1]) > 0 ? Number(wm[1]) : 1.2
      const s = computeVolumetricShipping({ lengthCm: l, widthCm: w, heightCm: h, actualWeightKg })
      changeDraft(`【/shipping 头程材积重测算】${String(l)}×${String(w)}×${String(h)}cm（实重 ${String(actualWeightKg)}kg${dm === null ? ' · 示例值' : ''}） -> 材积重 ${String(s.volumetricWeightKg)}kg，计费重 ${String(s.chargeableWeightKg)}kg，运费 ¥${String(s.shippingCostCny)}。`)
      return true
    }
    if (trimmed.startsWith('/compliance')) {
      const sample = trimmed.slice('/compliance'.length).trim() || "Best Seller 100% organic antibacterial baby romper FDA approved"
      const c = scanListingCompliance(sample)
      changeDraft(`【欧美站点 Listing 合规扫描】${c.summary}${c.hits.length > 0 ? ` 命中项：${c.hits.map((h) => `${h.term} -> 建议改为 ${h.replacement}`).join('；')}。` : ''}`)
      return true
    }
    if (trimmed.startsWith('/quote')) {
      const tail = trimmed.slice('/quote'.length).trim()
      const costMatch = tail.match(/(\d+(?:\.\d+)?)\s*$/u)
      const hasCustomCost = costMatch !== null && Number(costMatch[1]) > 0
      const baseCost = hasCustomCost ? Number(costMatch[1]) : 55
      const namePart = costMatch !== null && costMatch.index !== undefined ? tail.slice(0, costMatch.index).trim() : tail
      const prodName = namePart !== '' ? namePart : '跨境主推商品'
      const q = generateTieredQuotationCsv(prodName, baseCost)
      changeDraft(`【/quote 1688 阶梯 FOB 报价单 CSV${hasCustomCost ? '' : '（示例基准）'}】\n${q.csvText}`)
      return true
    }
    if (trimmed.startsWith('/relay')) {
      const digit = trimmed.slice('/relay'.length).match(/[1-6]/u)?.[0] ?? '1'
      const storyKey = `story-0${digit}` as ExtendedRelayStoryId
      const story = ALL_CROSS_BORDER_RELAY_STORIES[storyKey] ?? CROSS_BORDER_RELAY_STORIES['story-01']
      changeDraft(story.handoffPrompt)
      if (matterRef !== undefined) {
        void createDesktopPlan({ matterRef, title: story.title, steps: [...story.planSteps] }).then((res) => {
          if (res.kind === 'ok') {
            setNotice(`已启动多专家接力「${story.title}」（${res.planId}，接力链：${story.expertChain.join(' -> ')}）。`)
            onRefreshState?.()
          } else {
            setNotice(`已加载接力模板「${story.title}」（计划写入状态：${res.kind === 'refused' ? res.code : 'unknown'}）。`)
          }
        })
      }
      return true
    }
    if (trimmed.startsWith('/outcome')) {
      const payload = trimmed.slice('/outcome'.length).trim() || '（当前未提供交付物与核算参数，请补充后再执行五类验收）'
      const realArtifactCount = observedArtifactCount > 0 ? observedArtifactCount : visibleAttachments.length
      const realPlanSteps = acceptedPlanStepCount > 0 ? acceptedPlanStepCount : (mode !== null || (sessionPlanMode?.state === 'read' && sessionPlanMode.active) ? 3 : 0)
      const rub = evaluateMatterOutcomeRubric({ text: payload, artifactCount: realArtifactCount, planStepCount: realPlanSteps })
      changeDraft(`【Outcome 5 类确定性交付验收】通过 ${String(rub.passedCount)}/5 项（状态：${rub.overallStatus}）。\n${payload}`)
      return true
    }
    if (trimmed.startsWith('/optimize')) {
      const payload = trimmed.slice('/optimize'.length).trim()
      changeDraft(optimizeCrossBorderPrompt(payload, activeExpert?.title))
      return true
    }
    if (trimmed.startsWith('/rules')) {
      void probeAndInjectWorkspaceRules()
      return true
    }
    if (trimmed.startsWith('/review')) {
      const payload = trimmed.slice('/review'.length).trim() || '（当前未提供待评审 Listing 或业务方案文本，请补充后再评审）'
      const rev = evaluateUltraReviewTriad({ text: payload })
      changeDraft(`【Ultra Review 三视角跨境评审】当前裁决：${rev.verdict}（通过 ${String(rev.passedLenses)}/3 视角）。\n${payload}`)
      return true
    }
    if (trimmed.startsWith('/dream')) {
      const payload = trimmed.slice('/dream'.length).trim() || '售价 $29.99 / 采购 ¥45 / 头程 ¥18'
      const dream = distillCrossBorderMemoryDream({ text: payload })
      changeDraft(dream.dreamSummaryMarkdown)
      return true
    }
    if (trimmed.startsWith('/goal')) {
      const payload = trimmed.slice('/goal'.length).trim()
      const g = buildCrossBorderGoalConvergence(payload)
      pickMode('goal')
      changeDraft(g.goalMarkdown)
      if (matterRef !== undefined) {
        void createDesktopPlan({ matterRef, title: g.goalTitle, steps: [...g.planSteps] }).then((res) => {
          if (res.kind === 'ok') {
            setNotice(`已启动 Goal 目标收敛计划「${g.goalTitle}」（${res.planId}，maxRounds=${String(g.maxRounds)}）。`)
            onRefreshState?.()
          }
        })
      }
      return true
    }
    if (trimmed.startsWith('/loop')) {
      const l = buildCrossBorderLoopSchedule(trimmed)
      changeDraft(l.loopMarkdown)
      return true
    }
    if (trimmed.startsWith('/flow')) {
      const wf = buildCrossBorderWakerFlow(trimmed)
      changeDraft(wf.flowMarkdown)
      if (matterRef !== undefined) {
        void createDesktopPlan({ matterRef, title: wf.flowTitle, steps: [...wf.planSteps] }).then((res) => {
          if (res.kind === 'ok') {
            setNotice(`已创建 WakerFlow 七要素业务流计划「${wf.flowTitle}」（${res.planId}）。`)
            onRefreshState?.()
          }
        })
      }
      return true
    }
    if (trimmed.startsWith('/insights')) {
      const ins = evaluateCrossBorderTeamInsights({ text: trimmed.slice('/insights'.length).trim() })
      changeDraft(ins.insightsMarkdown)
      return true
    }
    if (trimmed.startsWith('/usage')) {
      const u = estimateSessionUsageLedger({ text: trimmed.slice('/usage'.length).trim() })
      changeDraft(u.usageMarkdown)
      return true
    }
    if (trimmed.startsWith('/model')) {
      const mr = evaluateModelRoutingMatrix(trimmed)
      changeDraft(mr.routingMarkdown)
      return true
    }
    return false
  }
  const submit = () => {
    if (!draft.trim() || busy || uncertain || executing) return
    if (draft.trim() === '/') {
      const firstCmd = SLASH_COMMAND_REGISTRY[0]?.command
      if (firstCmd !== undefined && expandSlashCommand(firstCmd)) {
        setTemplatesOpen(false)
        focusInput()
      }
      return
    }
    if (expandSlashCommand(draft)) { setTemplatesOpen(false); return }
    setTemplatesOpen(false)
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
  const slashPrefix = draft.trimStart().startsWith('/') && !draft.includes('\n') ? draft.trimStart().split(/\s+/u)[0]!.toLowerCase() : null
  const slashSuggestions = slashPrefix !== null
    ? SLASH_COMMAND_REGISTRY.filter((item) => item.command.startsWith(slashPrefix))
    : []
  const activeSlashIndex = slashSuggestions.length > 0
    ? Math.min(slashActive, slashSuggestions.length - 1)
    : 0
  const activeSlash = slashSuggestions[activeSlashIndex]
  return <div className="home-composer">
    <div className="composer composer-with-context">
      {!templatesOpen && slashSuggestions.length > 0 && <div className="composer-chips composer-slash-menu" role="listbox" aria-label="斜杠指令候选列表">
        {slashSuggestions.map((item, idx) => <button key={item.command} id={`slash-opt-${item.command.slice(1)}`} type="button" role="option" aria-selected={idx === activeSlashIndex} className="text-button" aria-label={`选用斜杠指令 ${item.command}`}
          onClick={() => { const cur = draft.trimStart(); expandSlashCommand(cur.startsWith(item.command + ' ') ? cur : item.command); focusInput() }}>{item.command} · {item.category}</button>)}
      </div>}
      {templatesOpen && <SiteTemplatesPanel draftText={draft} {...(siteTemplates === undefined ? {} : { catalog: siteTemplates })} onCollapse={() => { setTemplatesOpen(false); focusInput() }} onCreateRelayPlan={(story) => {
        if (matterRef !== undefined) {
          void createDesktopPlan({ matterRef, title: story.title, steps: [...story.planSteps] }).then((res) => {
            if (res.kind === 'ok') {
              setNotice(`已启动多专家接力「${story.title}」（${res.planId}，接力链：${story.expertChain.join(' -> ')}）。`)
              onRefreshState?.()
            }
          })
        }
      }} onProbeWorkspaceRules={() => { void probeAndInjectWorkspaceRules(); setTemplatesOpen(false); focusInput() }} onPickTemplate={(tplPrompt) => { changeDraft(draft.trim() === '' ? tplPrompt : `${draft}\n${tplPrompt}`); setTemplatesOpen(false); focusInput() }} />}
      {(mode !== null || site || skill !== null || plugin !== null || (activeExpert !== undefined && activeExpert !== null) || visibleAttachments.length > 0) && <div className="composer-chips">
        {activeExpert !== undefined && activeExpert !== null && <ComposerExpertChip expert={activeExpert} {...(EXPERT_PRESET_BUNDLES[activeExpert.id] === undefined ? {} : { presetId: EXPERT_PRESET_BUNDLES[activeExpert.id]!.presetId })} onRemove={() => { onClearExpert?.(); focusInput() }} onCreatePlan={() => {
          const wf = deriveExpertDeliverableWorkflow(activeExpert)
          const tplBlock = `【${wf.planTitle} · 交付物模板 ${wf.deliverableName}】\n${wf.deliverableTemplate}`
          changeDraft(draft.trim() === '' ? tplBlock : `${draft}\n\n${tplBlock}`)
          if (matterRef !== undefined) {
            void createDesktopPlan({ matterRef, title: wf.planTitle, steps: [...wf.planSteps] }).then((res) => {
              if (res.kind === 'ok') {
                setNotice(`已为当前事项创建「${wf.planTitle}」（${res.planId}），并填入交付物模板「${wf.deliverableName}」。`)
                onRefreshState?.()
              } else {
                setNotice(`已将「${wf.deliverableName}」模板填入草稿（计划创建状态：${res.kind === 'refused' ? res.code : 'unknown'}）。`)
              }
            })
          } else {
            setNotice(`已将「${wf.planTitle}」与交付物模板「${wf.deliverableName}」填入草稿。`)
          }
          focusInput()
        }} />}
        {mode !== null && <ComposerModeChip mode={mode} {...(sessionPlanMode === undefined ? {} : { planMode: sessionPlanMode })} onClose={closeMode} />}
        {skill !== null && <ComposerSkillChip skill={skill} onRemove={() => { const removed = skill.name; setSkill(null); focusInput(); if (hasSession) { void clearDesktopInput('skill', removed).then(() => onRefreshState?.()) } }} />}
        {inputSelections?.state === 'read'
          ? inputSelections.selected
            .filter((s) => s.kind === 'skill' && s.ref !== skill?.name)
            .map((s) => <ComposerSkillChip key={`sel-sk:${s.ref}`} skill={{ name: s.ref, description: null, source: 'user', provider: 'local', userInvocable: true, modelInvocable: true }} onRemove={() => { focusInput(); void clearDesktopInput('skill', s.ref).then(() => onRefreshState?.()) }} />)
          : null}
        {plugin !== null && <ComposerPluginChip plugin={plugin} onRemove={() => { const removed = plugin.identity; setPlugin(null); focusInput(); if (hasSession) { void clearDesktopInput('plugin', removed).then(() => onRefreshState?.()) } }} />}
        {inputSelections?.state === 'read'
          ? inputSelections.selected
            .filter((s) => s.kind === 'plugin' && s.ref !== plugin?.identity)
            .map((s) => <ComposerPluginChip key={`sel-pl:${s.ref}`} plugin={{ identity: s.ref, version: null, digestShort: null }} onRemove={() => { focusInput(); void clearDesktopInput('plugin', s.ref).then(() => onRefreshState?.()) }} />)
          : null}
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
        aria-activedescendant={!templatesOpen && activeSlash !== undefined ? `slash-opt-${activeSlash.command.slice(1)}` : undefined}
        onChange={event => { setSlashActive(0); changeDraft(event.target.value) }}
        onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }}
        onKeyDown={event => {
          if (!templatesOpen && slashSuggestions.length > 0 && !event.nativeEvent.isComposing && !composing.current) {
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setSlashActive((prev) => (prev + 1) % slashSuggestions.length)
              return
            }
            if (event.key === 'ArrowUp') {
              event.preventDefault()
              setSlashActive((prev) => (prev - 1 + slashSuggestions.length) % slashSuggestions.length)
              return
            }
            if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey && !event.shiftKey && activeSlash !== undefined) {
              const cur = draft.trimStart()
              if (!cur.includes(' ')) {
                event.preventDefault()
                if (expandSlashCommand(activeSlash.command)) {
                  setTemplatesOpen(false)
                  focusInput()
                }
                return
              }
            }
          }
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
        <ContextMenu notice={setNotice} navigate={navigate} {...(onRefreshState === undefined ? {} : { onRefreshState })} {...(workspaceRoot === undefined ? {} : { workspaceRoot })}
          {...(matterRef === undefined ? {} : { matterRef })}
          {...(inputSelections === undefined ? {} : { inputSelections })}
          onPickMode={pickMode}
          onPickSite={() => { setSite(true); setTemplatesOpen(true); focusInput() }}
          onPickSkill={(picked) => { setSkill(picked); focusInput(); if (hasSession) { void selectDesktopInput({ kind: 'skill', ref: picked.name }).then((res) => { if (res.kind === 'refused' && res.code === 'input-selections-limit-reached') { setSkill(null); setNotice(`技能挂载未生效（${res.code}）。`) } onRefreshState?.() }) } }}
          onPickPlugin={(picked) => { setPlugin(picked); focusInput(); if (hasSession) { void selectDesktopInput({ kind: 'plugin', ref: picked.identity }).then((res) => { if (res.kind === 'refused' && res.code === 'input-selections-limit-reached') { setPlugin(null); setNotice(`插件挂载未生效（${res.code}）。`) } onRefreshState?.() }) } }}
          onInsertFileText={(fileName, fileText) => {
            const snippet = fileText.slice(0, 1200)
            const block = `【引用工作区文件 ${fileName}】\n${snippet}`
            changeDraft(draft.trim() === '' ? block : `${draft}\n\n${block}`)
          }} />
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
        {executing && draft.trim() !== '' && <button type="button" className="text-button" aria-label="追加到队列" disabled={busy || uncertain} onClick={() => { void onAction('send') }}>追加到队列</button>}
        {executing && <button className="text-button composer-stop-button" aria-label="停止生成" disabled={busy || uncertain} onClick={() => { void onAction('stop') }}>停止生成</button>}
        {paused && <button className="text-button" aria-label="继续会话" disabled={busy || uncertain} onClick={() => { void onAction('resume') }}>继续会话</button>}
        {/* P7-O2: show named readiness on the send button's data attribute so tests and tools can see the reason without changing the accessible label. `disabled` consumes the same conditions `submit` refuses on, plus the session's submit gate (`canSubmit === false`) — previously it omitted `executing`, so a running turn left the button enabled and the click round-tripped to a backend `session-send-not-idle` refusal. */}
        <button className="send-button" aria-label="发送任务" title={sendBlocked ?? '发送任务'} data-send-readiness={sendBlocked !== null ? sendBlocked : undefined} disabled={!draft.trim() || busy || uncertain || executing || canSubmit === false} onClick={submit}><Icon name="arrow" size={18} /></button>
      </div>
      {draftBytes > DRAFT_BYTE_NOTICE_AT && <p className="composer-byte-note" role="note" title="发送请求总上限含事项与工作区字段">
        草稿当前 {draftBytes} 字节；单次发送上限 4096 字节，超出会被本地拒绝，草稿保留。
      </p>}
      {pickNote !== '' && pickNote !== 'picking' && !notice && <p className="composer-local-note" role="status">{pickNote}</p>}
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
  const [activeExpert, setActiveExpert] = useState<ExpertRecord | null>(null)
  const [preferencesController] = useState(() => suppliedPreferencesController ?? createDevicePreferencesController())
  const [preferencesSnapshot, setPreferencesSnapshot] = useState(() => preferencesController.snapshot())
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
  const runArtifactAction = (action: () => Promise<boolean>): Promise<boolean> => action().then((ok) => { refreshNow(); return ok })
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
  const activeMatterId = session?.context.matterRef ?? (state.kind === 'read' && state.activeContext?.state === 'active' ? state.activeContext.matterId : null)
  const prevMatterId = useRef<string | null>(activeMatterId)
  useEffect(() => {
    if (prevMatterId.current !== null && activeMatterId !== prevMatterId.current) {
      setActiveExpert(null)
      setRuns(null)
      setAnchors(null)
      setObserveNote(null)
    }
    prevMatterId.current = activeMatterId
  }, [activeMatterId])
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
  useEffect(() => {
    const onGlobalKey = (ev: globalThis.KeyboardEvent) => {
      if (!(ev.metaKey || ev.ctrlKey)) return
      if (ev.key.toLowerCase() === 'k') {
        ev.preventDefault()
        setPage('搜索')
      } else if (ev.key === ',') {
        ev.preventDefault()
        setSettingsInitialPane('appearance')
        setPage('账号与设置')
      } else if (ev.key.toLowerCase() === 'n') {
        ev.preventDefault()
        setPage('新任务')
      }
    }
    window.addEventListener('keydown', onGlobalKey)
    return () => window.removeEventListener('keydown', onGlobalKey)
  }, [])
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
  useEffect(() => {
    const unsub = preferencesController.subscribe(setPreferencesSnapshot)
    void preferencesController.refresh()
    return unsub
  }, [preferencesController])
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
    if (typeof document !== 'undefined') {
      const surface = document.querySelector<HTMLElement>('.product-surface')
      if (surface !== null) surface.scrollTop = 0
    }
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
    if (next === '新任务' && accountRead.kind === 'read' && accountRead.state.auth === 'signed-in') {
      void modelRoutesController.catalog().then((outcome) => {
        if (outcome.kind === 'read' && outcome.catalog.default !== null) setCatalogDefault(selectionLabel(outcome.catalog))
      })
    }
  }
  const suggest = (text: string, forceAppend = false) => {
    if (draft.length > 0) {
      if (!forceAppend) { setNotice('草稿已保留；建议不会覆盖已有内容。'); return }
      changeDraft(text.startsWith('/') ? text : `${draft}\n\n${text}`)
      setNotice('已将所选内容追加至当前草稿，尚未发送。')
      return
    }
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
  const prefVals = preferencesSnapshot.read.kind === 'read' ? preferencesSnapshot.read.value.requested : undefined
  return <div className="sage-desktop product-window" data-content-width={prefVals?.contentWidth ?? 'standard'} data-font-style={prefVals?.fontStyle ?? 'sans'}>
    <Sidebar page={page} navigate={navigate} account={{ read: accountRead, busy: accountBusy, onAction: actOnAccount, onRefresh: refreshAccount }} preferences={preferencesController} searchTrigger={searchTrigger} {...(boundWorkspaceTitle === undefined ? {} : { workspaceTitle: boundWorkspaceTitle })} {...(state.kind === 'read' && state.monitor !== undefined ? { monitor: state.monitor } : {})} {...(state.kind === 'read' && state.readoutDiagnostics !== undefined ? { diagnostics: state.readoutDiagnostics } : {})} />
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
              onSelectWorkspace={(workspaceId) => { setHomePrefillWorkspaceId(workspaceId); navigate('工作区') }}
              onPickExpert={(expert) => setActiveExpert(expert)}
              resumableMatters={state.kind === 'read' && state.activeContext?.state === 'inactive' && state.matterList?.state === 'read' && state.matterLinks?.state === 'read'
                ? state.matterList.items
                    .filter((item) => item.lifecycle === 'active' && item.matterRef !== null && item.matterRef !== '' && state.matterLinks!.links.some((l) => l.matterRef === item.matterRef && l.isDefault))
                    .map((item) => ({ matterRef: item.matterRef!, title: item.title }))
                : []}
              onResumeMatter={(matterRef) => {
                if (state.kind !== 'read' || state.activeContext?.state !== 'inactive') return
                const gen = state.activeContext.contextGeneration
                if (gen === null) return
                void selectDesktopMatter(matterRef, gen).then((outcome) => {
                  if (outcome.state === 'selected') {
                    setNotice(`已恢复事项「${matterRef}」会话上下文。`)
                    refreshNow()
                  } else if (outcome.state === 'refused') {
                    setNotice(`恢复事项未受理（${outcome.code}）。`)
                  }
                })
              }} />
            : <DesktopSessionView title={session.title} execution={session.execution} lastTurnEnd={session.lastTurnEnd}
              paused={session.paused} streamBroken={session.streamBroken} messages={session.messages}
              {...(session.messageEditableRefs === undefined ? {} : { messageEditableRefs: session.messageEditableRefs })}
              {...(session.sessionEdits === undefined ? {} : { sessionEdits: session.sessionEdits })}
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
              setActiveExpert(expert)
              changeDraft(draft.trim() === '' ? promptText : `${draft}\n${promptText}`)
              const explicitSkill = /^\[\/skill:([^\]]+)\]/u.exec(promptText)?.[1]
              const bundle = EXPERT_PRESET_BUNDLES[expert.id]
              const targetSkill = explicitSkill ?? bundle?.coreSkills[0]
              if (session !== undefined && targetSkill !== undefined) {
                void selectDesktopInput({ kind: 'skill', ref: targetSkill }).then(() => refreshNow())
              }
              setNotice(`已选择专家「${expert.alias}（${expert.title}）」，交办目标已填入草稿，确认后可发送。`)
              setPage('新任务')
            }}
            onStartDeliverableWorkflow={(expert, wf) => {
              setActiveExpert(expert)
              const fullBlock = `${buildExpertAssignmentPrompt(expert)}\n\n【标准三步计划：${wf.planTitle}】\n${wf.planSteps.join('\n')}\n\n【交付物模板：${wf.deliverableName}】\n${wf.deliverableTemplate}`
              changeDraft(draft.trim() === '' ? fullBlock : `${draft}\n\n${fullBlock}`)
              const bundle = EXPERT_PRESET_BUNDLES[expert.id]
              if (session !== undefined && bundle !== undefined && bundle.coreSkills.length > 0) {
                void selectDesktopInput({ kind: 'skill', ref: bundle.coreSkills[0]! })
              }
              if (session !== undefined) {
                void createDesktopPlan({ matterRef: session.context.matterRef, title: wf.planTitle, steps: [...wf.planSteps] }).then(() => refreshNow())
              }
              setNotice(`已加载专家「${expert.alias}」的三步交付计划与标准产物模板「${wf.deliverableName}」。`)
              setPage('新任务')
            }} />
          : page === '扩展'
            ? <ExtensionsPage controller={extensionsController} />
          : page === '知识中心'
            ? <KnowledgePage
              onKnowledgeChanged={refreshNow}
              onUseKnowledgeBase={(base) => {
                const noteSuffix = base.notes !== undefined && base.notes.length > 0 ? `\n知识条目：${base.notes.join('；')}` : ''
                const tag = `【关联知识库：${base.name}（路径：${base.path}）】${noteSuffix}`
                changeDraft(draft.trim() === '' ? tag : `${tag}\n${draft}`)
                setNotice(`已将知识库「${base.name}」带入会话草稿。`)
                setPage('新任务')
              }}
              {...(state.kind === 'read' && state.readoutKnowledge !== undefined ? { readoutKnowledge: state.readoutKnowledge } : {})}
              {...(state.kind === 'read' && state.workspaces !== undefined && state.workspaces.state === 'read'
                ? { workspaces: state.workspaces.entries.map((entry) => ({ workspaceId: entry.workspaceId, title: entry.title })) }
                : {})} />
          : page === '协作'
            ? <CollaborationPage
              onChanged={refreshNow}
              onCarryToSession={(collabText) => {
                changeDraft(draft.trim() === '' ? collabText : `${draft}\n${collabText}`)
                setNotice('已将协作项填入会话草稿，确认后可发送。')
                setPage('新任务')
              }}
              {...(state.kind === 'read' && state.readoutCollaboration !== undefined ? { readoutCollaboration: state.readoutCollaboration } : {})} />
          : page === '站点'
            ? <SitesPage
              {...(state.kind === 'read' && state.siteTemplates !== undefined ? { siteTemplates: state.siteTemplates } : {})}
              onUseTemplate={(tplPrompt) => {
                changeDraft(draft.trim() === '' ? tplPrompt : `${draft}\n${tplPrompt}`)
                setNotice('已将站点起步模板填入会话草稿，确认后可发送。')
                setPage('新任务')
              }}
              onRefresh={async () => { refreshNow(); await new Promise((resolve) => setTimeout(resolve, 180)) }} />
          : page === '自动化'
            ? <AutomationPage onBack={() => navigate('新任务')}
              onRunAutomation={(promptText) => { changeDraft(draft.trim() === '' ? promptText : `${draft}\n${promptText}`); setNotice('已将自动化任务填入会话草稿，确认后可发送。'); setPage('新任务') }}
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
              ? <SearchPage navigate={navigate} restoreFocus={() => searchTrigger.current?.focus()} onOpenMatter={(targetMatterRef) => {
                const cas = state.kind === 'read' ? state.activeContext?.contextGeneration ?? null : null
                if (cas !== null) {
                  void selectDesktopMatter(targetMatterRef, cas).then((res) => {
                    refreshNow()
                    if (res.state === 'selected') {
                      setNotice(`已切换到事项 ${targetMatterRef}。`)
                    }
                  })
                }
                navigate('工作区')
              }} />
              : page === '账号与设置'
                ? <DesktopSettingsView controller={preferencesController} credential={credentialController} modelRoutes={modelRoutesController} settings={settingsController}
                  initialPane={settingsInitialPane}
                  {...(state.kind === 'read' && state.settingsLeaves !== undefined ? { leaves: state.settingsLeaves } : {})}
                  {...(state.kind === 'read' && state.readoutDomainStores !== undefined ? { domainStores: state.readoutDomainStores } : {})}
                  {...(state.kind === 'read' && state.readoutDiagnostics !== undefined ? { diagnostics: state.readoutDiagnostics } : {})}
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
          {...(state.kind === 'read' && state.artifacts !== undefined ? { observedArtifactCount: state.artifacts.cards.length } : {})}
          {...(session?.plans?.state === 'read' ? { acceptedPlanStepCount: session.plans.plans.filter((p) => p.state === 'accepted').reduce((acc, p) => acc + p.steps.length, 0) } : {})}
          {...(session === undefined ? {} : { matterRef: session.context.matterRef })}
          activeExpert={activeExpert}
          onClearExpert={() => setActiveExpert(null)}
          onRefreshState={() => refreshNow()} /> : null}
      </div>
    </main>
  </div>
}
