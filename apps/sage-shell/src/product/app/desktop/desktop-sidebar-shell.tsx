import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import type { DesktopBootstrapRead } from './client.js'
import type { Page } from './desktop-home-content.js'
import { DEVICE_PREFERENCE_OPTIONS, type DevicePreferencePatch, type DevicePreferencesController } from './device-preferences.js'
import { Icon, SageBrandLogo, SageBrandMark, type DesktopIconName } from './icons.js'
import type { DesktopReadState } from './session-controller.js'

// ADR-0438 D8 pins this order and records why. 新任务 is deliberately absent: it lives under the
// logo, outside this group.
const navigation = [
  { label: '搜索', icon: 'search' },
  { label: '专家', icon: 'expert' },
  { label: '知识中心', icon: 'book' },
  { label: '扩展', icon: 'puzzle' },
  { label: '收件', icon: 'bell' },
  { label: '成果', icon: 'check' },
  { label: '自动化', icon: 'clock' },
] as const

export function ReadStatus({ state, retry, busy }: { readonly state: DesktopReadState; readonly retry: () => void; readonly busy: boolean }): ReactNode {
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


export function UsageEntry({ page, monitor, onOpenUsage }: { readonly page?: Page; readonly monitor?: { readonly state: 'read' | 'unavailable'; readonly steps: { readonly state: string; readonly observedRecords: number } }; readonly onOpenUsage?: () => void } = {}): ReactNode {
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
    <button type="button" ref={opener} className="sidebar-row" aria-label="用量" title="用量" aria-haspopup="dialog" aria-expanded={open}
      onClick={() => { if (open) close(); else setOpen(true) }}><Icon name="chart" />用量</button>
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
          disabled={onOpenUsage === undefined}
          onClick={() => { if (onOpenUsage === undefined) { setNote('用量页面尚未接通。'); return } setOpen(false); onOpenUsage() }}>详情</button>
      </div>
      {note !== '' ? <p className="usage-row" role="status">{note}</p> : null}
    </div> : null}
  </div>
}

type WorkspaceSummaryCard = { readonly bound: true; readonly title: string; readonly path: string } | { readonly bound: false }

// T03: the home card shows the real bound workspace only when the read itself proves every step:
// an active context, a read link state carrying a default link for that matter, and that workspace
// present in the list. Any other shape keeps the honest "not yet read" wording — no inference.
export function workspaceSummaryOf(state: DesktopReadState): WorkspaceSummaryCard {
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

export function AccountEntry({ account, navigate, preferences, diagnostics }: { readonly account: DesktopAccountState, readonly navigate: (page: Page) => void, readonly preferences: DevicePreferencesController, readonly diagnostics?: { readonly harnessVersion: string | null; readonly profileGeneration: string | null; readonly manifestSha256Short: string | null } }): ReactNode {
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
    <button className="account-row" ref={opener} aria-label="账号与设置" title="账号与设置" aria-haspopup="menu"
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

export function Sidebar({ page, navigate, account, preferences, workspaceTitle, searchTrigger, monitor, diagnostics, inboxCount, inProgressCount, onOpenUsage }: { readonly page: Page; readonly navigate: (page: Page) => void; readonly account: DesktopAccountState; readonly preferences: DevicePreferencesController; /** P7-O3: the bound workspace's real title; undefined = not yet read (never the literal fallback). */ readonly workspaceTitle?: string; readonly searchTrigger?: RefObject<HTMLButtonElement | null>; readonly monitor?: { readonly state: 'read' | 'unavailable'; readonly steps: { readonly state: string; readonly observedRecords: number } }; readonly diagnostics?: { readonly harnessVersion: string | null; readonly profileGeneration: string | null; readonly manifestSha256Short: string | null }; /** ADR-0438 D8: the 收件 badge is the待处理 total and the 进行中 badge is the in-progress count. Both are the SAME `matterList.counts` the workspace page shows — one source, so the two surfaces can never disagree. `null` = not read yet, which renders no badge rather than a fabricated 0. */ readonly inboxCount?: number | null; readonly inProgressCount?: number | null; readonly onOpenUsage?: () => void }): ReactNode {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileExpanded, setMobileExpanded] = useState(false)
  // Frame 102: below 860 the sidebar is an icon rail; ⌘\ must widen it back to 227px. The page's
  // own ⌘\ handler leaves the narrow case to this component (it only clicks when >=860).
  useEffect(() => {
    const onNarrowToggle = (event: globalThis.KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key !== '\\') return
      if (window.innerWidth >= 860) return
      event.preventDefault()
      setMobileExpanded(value => !value)
    }
    window.addEventListener('keydown', onNarrowToggle)
    return () => window.removeEventListener('keydown', onNarrowToggle)
  }, [])
  const row = (label: Page, icon: DesktopIconName, badge: number | null = null, trigger?: RefObject<HTMLButtonElement | null>) => <button type="button"
    {...(trigger === undefined ? {} : { ref: trigger })}
    className={`sidebar-row ${page === label ? 'active' : ''}`} aria-label={label} title={label}
    aria-current={page === label ? 'page' : undefined} onClick={() => navigate(label)}><Icon name={icon} />{label}
    {label === '搜索' ? <kbd className="sidebar-kbd">⌘K</kbd> : null}
    {badge === null ? null : <span className="sidebar-badge" aria-label={`${String(badge)} 项`}>{String(badge)}</span>}</button>
  return <aside className={`product-sidebar ${collapsed ? 'collapsed' : ''} ${mobileExpanded ? 'mobile-expanded' : ''}`} aria-label="桌面侧栏">
    <div className="sidebar-top">
      {/* Reserve source titlebar geometry; native window controls remain main-owned. */}
      <span className="window-dots" aria-hidden="true" />
      <button className="icon-button" aria-label={collapsed ? '展开侧栏' : '收起侧栏'} title={collapsed ? '展开侧栏' : '收起侧栏'} aria-expanded={!collapsed}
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
        <button className={`sidebar-row new-task ${page === '新任务' ? 'active' : ''}`} aria-label="新任务" title="新任务" aria-current={page === '新任务' ? 'page' : undefined} onClick={() => navigate('新任务')}><Icon name="compose" />新任务<kbd className="sidebar-kbd">⌘N</kbd></button>
        {navigation.map(item => <div key={item.label}>{row(item.label, item.icon,
          item.label === '收件' && inboxCount !== undefined && inboxCount !== null && inboxCount > 0 ? inboxCount : null,
          item.label === '搜索' ? searchTrigger : undefined)}</div>)}
        <div className="sidebar-divider" />
        {row('进行中', 'progress', inProgressCount !== undefined && inProgressCount !== null && inProgressCount > 0 ? inProgressCount : null)}
        <div className="sidebar-label">工作区<span className="sidebar-label-actions">
          <button type="button" className="sidebar-label-link" aria-label="全部任务" onClick={() => navigate('全部任务')}>全部任务</button>
          <button type="button" className="icon-button" aria-label="新建工作区" onClick={() => navigate('工作区')}><Icon name="plus" /></button>
        </span></div>
        <button className="sidebar-row workspace-row" aria-label="工作区" title="工作区" onClick={() => navigate('工作区')}><span className="workspace-mark"><Icon name="folder" size={14} /></span><span>{workspaceTitle !== undefined ? workspaceTitle : '工作区待接入'}</span><Icon name="down" size={12} /></button>
      </div>
      <div className="sidebar-bottom">
        {row('协作', 'team')}
        {row('站点', 'site')}
        {row('运行模式', 'activity')}
        <UsageEntry page={page} {...(monitor === undefined ? {} : { monitor })} {...(onOpenUsage === undefined ? {} : { onOpenUsage })} />
        <div className="sidebar-divider" />
        <AccountEntry account={account} navigate={navigate} preferences={preferences} {...(diagnostics === undefined ? {} : { diagnostics })} />
      </div>
    </nav>
  </aside>
}

