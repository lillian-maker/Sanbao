import { ShortcutsPane } from './settings-shortcuts.js'
import { DiagnosticsExportSection } from '../diagnostics-export-section.js'
import { RecentRefusalsSection } from '../recent-refusals-section.js'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

import { Icon } from '../icons.js'
import { ChoiceChip } from '../field-controls.js'
import { SegmentedControl } from '../choice-controls.js'
import type { DesktopReadoutDiagnostics, DesktopSettingsLeaf } from '../client/client.js'
import { EnterprisePane } from '../enterprise-pane.js'
import {
  DEVICE_PREFERENCE_KEYS,
  DEVICE_PREFERENCE_OPTIONS,
  createDevicePreferencesController,
  isDevicePreferenceValue,
  type DevicePreferenceKey,
  type DevicePreferenceValues,
  type DevicePreferencesController,
  type DevicePreferencesControllerSnapshot, DEVICE_PREFERENCE_OPTION_LABELS } from '../device-preferences.js'
import type { SettingsController } from './settings-controller.js'
import type { InstanceCredentialController } from '../instance-credential.js'
import { PRODUCT_CLAIMS } from '../product-claims.js'
import type { ModelRoutesController } from '../model-routes.js'
import {
  SETTINGS_MISSING_PAGES,
  type SettingsObservedGroup,
} from './settings-observed.js'
import { ModelsPane } from './settings-models-pane.js'
import { MemoryPane } from './settings-memory-pane.js'
import { ToolsCatalogPane } from './settings-tools-pane.js'
import type { DesktopToolsCatalog } from '../tools-catalog-parser.js'
import { NotificationsPane } from './settings-notifications-pane.js'
import { SettingsSandboxCompanionsSection } from './settings-sandbox-companions-pane.js'

export interface DesktopSettingsViewProps {
  /** Supplying the controller keeps tests and the eventual page glue on the same narrow seam. */
  readonly controller?: DevicePreferencesController
  /** ADR-0312: the eleven settings leaves (Ticket 046 machine). Absent = no leaf region. */
  readonly leaves?: readonly DesktopSettingsLeaf[]
  /** ADR-0334: the instance credential card (describe/set for DEEPSEEK_API_KEY). Supplying
   *  the controller makes the models pane's credential card real; absent keeps the pane shell
   *  only — the same narrow-seam rule as `controller`. */
  readonly credential?: InstanceCredentialController
  /** ADR-0339: the saved-model-routes controller. Supplying it makes the compatible-provider
   *  flow real (record/save/test/list); absent keeps the pane shell only. */
  readonly modelRoutes?: ModelRoutesController
  /** A17: the per-route telemetry aggregate; absent keeps the pane without that section. */
  readonly routeMetrics?: import('../route-metrics-parsers.js').DesktopRouteMetrics | null
  /** A17 ①: the per-preset routing rules. */
  readonly routing?: import('../route-metrics-parsers.js').DesktopRoutingPolicy
  /** A11: the global tool catalog. Absent keeps the pane's honest "not read" shell. */
  readonly toolsCatalog?: DesktopToolsCatalog | null
  /** The local settings controller. Supplying it makes the settings panes' saves real
   *  (GET/POST /.sage/settings) and reads the families on open; absent keeps those panes
   *  display-only with the honest disabled state. */
  readonly settings?: SettingsController
  /** R17-A (wave 1): the real account facts and the one real account action (login/logout).
   *  Absent keeps the profile pane read-only — display-only consumers never get a dead control. */
  readonly account?: {
    readonly auth: 'signed-in' | 'signed-out' | 'pending'
    readonly busy: boolean
    readonly onAction: (action: 'login' | 'logout') => void | Promise<void>
    /** P7-O1: re-read the account facts (bootstrap). Optional so display-only consumers that never
     *  pass it keep working — the pending refresh control only renders when it is present. */
    readonly onRefresh?: () => void | Promise<void>
  }
  /** R17-A: the observed 返回应用 navigation. Absent = no back control (display-only consumers). */
  readonly onBack?: () => void
  /** Cross-page navigation from settings entries that point to top-level desktop pages (扩展 / 工作区). */
  readonly onNavigatePage?: (page: '扩展' | '工作区') => void
  /** Deep-link pane: the ModelSelector's 前往模型设置 entry opens Settings directly on 模型;
   *  absent keeps the observed default landing pane (外观与显示). */
  readonly initialPane?: SettingsPane
  readonly diagnostics?: DesktopReadoutDiagnostics
  /** B03 (ADR-0526): the state-poll runtime-capabilities slot; the 安全 pane seeds its
   *  toggles from it instead of any renderer-local store. Absent keeps display defaults. */
  readonly runtimeCapabilities?: import('../client/client.js').DesktopRuntimeCapabilities
}

const FIELD_LABELS: Readonly<Record<DevicePreferenceKey, string>> = {
  theme: '颜色模式',
  language: '语言',
  density: '界面密度',
  fontStyle: '字体风格',
  contentWidth: '内容宽度',
  terminalTheme: '终端主题',
  fileIcons: '文件图标',
  iconAppearance: '图标外观',
  style: '视觉风格',
}

const FIELD_IDS: Readonly<Record<DevicePreferenceKey, string>> = {
  theme: 'theme',
  language: 'language',
  density: 'density',
  fontStyle: 'font-style',
  contentWidth: 'content-width',
  terminalTheme: 'terminal-theme',
  fileIcons: 'file-icons',
  iconAppearance: 'icon-appearance',
  style: 'style',
}

/**
 * BR-40 / frame 730:2: the five prototype style cards. The stored `dark` style is a legacy
 * composite; it maps to the standard card plus the dark appearance mode on read, without
 * rewriting the stored value until the user saves.
 */
const APPEARANCE_STYLE_CARDS = [
  { value: 'sage', label: '商务 · 稳重', description: 'Sage 蓝 · 统一标准组件' },
  { value: 'sharp-electric', label: '新锐 · 电光', description: '电光紫 + 青柠 · 等距体块头像' },
  { value: 'fashion-editorial', label: '时尚 · 编辑', description: '墨黑 + 骨白 + 朱砂 · 编辑拼贴头像' },
  { value: 'comfortable-legible', label: '舒适 · 易读', description: '深海青 + 暖纸 · 易读字体' },
  { value: 'minimal-focus', label: '极简 · 专注', description: '黑白 + 电光橙 · 线性符号头像' },
] as const satisfies ReadonlyArray<{ readonly value: Exclude<DevicePreferenceValues['style'], 'dark'>; readonly label: string; readonly description: string }>

const APPEARANCE_THEME_OPTIONS = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
] as const

const APPEARANCE_DENSITY_OPTIONS = [
  { value: 'comfortable', label: '舒适' },
  { value: 'compact', label: '紧凑' },
] as const

const ADVANCED_PREFERENCE_KEYS = DEVICE_PREFERENCE_KEYS.filter(
  (key) => key !== 'theme' && key !== 'density' && key !== 'style',
)

const OPTION_LABELS = DEVICE_PREFERENCE_OPTION_LABELS

function draftFrom(snapshot: DevicePreferencesControllerSnapshot): DevicePreferenceValues | null {
  if (snapshot.read.kind !== 'read') return null
  const requested = snapshot.read.value.requested
  // Legacy `dark` was a whole-surface composite; keep its visual result without mutating the
  // stored value until the user saves the new model.
  return requested.style === 'dark' ? { ...requested, style: 'sage', theme: 'dark' } : { ...requested }
}

function isLegacyDark(snapshot: DevicePreferencesControllerSnapshot): boolean {
  return snapshot.read.kind === 'read' && snapshot.read.value.requested.style === 'dark'
}

function statusText(snapshot: DevicePreferencesControllerSnapshot): string {
  if (snapshot.saving) return '正在保存；保存完成后才会生效。'
  if (snapshot.lastSave === 'refused') {
    return snapshot.read.kind === 'read'
      ? '保存未确认；已恢复为本机保存值。'
      : '保存未确认；本机保存值当前未核验。'
  }
  if (snapshot.read.kind !== 'read') return '本机显示设置当前未核验（若本地配置损坏已自动备份至 .corrupt-*）。'
  const saved = snapshot.read.value.savedAt === null
    ? '本设备还没有成功保存过。'
    : `已保存到本设备：${snapshot.read.value.savedAt}`
  const effective = snapshot.read.value.effectiveTheme === null
    ? '系统明暗当前未核验。'
    : `当前实际主题：${OPTION_LABELS[snapshot.read.value.effectiveTheme] ?? snapshot.read.value.effectiveTheme}。`
  return `${saved} ${effective}`
}

/** The Settings appearance slice. Native controls preserve keyboard/focus behavior; unavailable
 *  reads show no invented defaults, and the controller owns all POST + authoritative GET logic. */
function AppearancePane({ controller: suppliedController, leaves }: {
  readonly controller?: DevicePreferencesController
  readonly leaves?: readonly DesktopSettingsLeaf[]
}): ReactNode {
  const [controller] = useState(() => suppliedController ?? createDevicePreferencesController())
  const [snapshot, setSnapshot] = useState(() => controller.snapshot())
  const [draft, setDraft] = useState<DevicePreferenceValues | null>(() => draftFrom(controller.snapshot()))
  // Acceptance finding (2026-10-11): an authoritative read that lands WHILE the user is editing
  // (the mount refresh can resolve mid-interaction) must never discard the unsaved draft. The
  // draft is only re-adopted from a snapshot while it is clean; a submit re-arms the adoption so
  // the read-back (saved or refused) still restores the authoritative values.
  const dirty = useRef(false)
  const [dirtyState, setDirtyState] = useState(false)

  useEffect(() => {
    const unsubscribe = controller.subscribe((next) => {
      setSnapshot(next)
      if (dirty.current) return
      const nextDraft = draftFrom(next)
      setDraft(nextDraft)
      setDirtyState(false)
      if (nextDraft !== null) applyDraftPreview(nextDraft)
    })
    void controller.refresh()
    return unsubscribe
  }, [controller])

  const applyDraftPreview = (nextDraft: DevicePreferenceValues): void => {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    const resolvedTheme = nextDraft.theme === 'system'
      ? (snapshot.read.kind === 'read' && snapshot.read.value.effectiveTheme !== null ? snapshot.read.value.effectiveTheme : 'light')
      : nextDraft.theme
    root.setAttribute('data-sage-theme-requested', nextDraft.theme)
    root.setAttribute('data-sage-theme-effective', nextDraft.style === 'dark' ? 'dark' : resolvedTheme)
    root.setAttribute('data-sage-density', nextDraft.density)
    root.setAttribute('data-sage-style', nextDraft.style)
    const win = document.querySelector<HTMLElement>('.sage-desktop.product-window')
    if (win !== null) {
      win.setAttribute('data-content-width', nextDraft.contentWidth)
      win.setAttribute('data-font-style', nextDraft.fontStyle)
      win.setAttribute('data-terminal-theme', nextDraft.terminalTheme)
      win.setAttribute('data-icon-appearance', nextDraft.iconAppearance)
      win.setAttribute('data-file-icons', nextDraft.fileIcons)
      win.setAttribute('data-sage-language', nextDraft.language)
    }
  }

  const update = (key: DevicePreferenceKey, value: string): void => {
    if (!isDevicePreferenceValue(key, value)) return
    dirty.current = true
    setDirtyState(true)
    setDraft(current => {
      if (current === null) return null
      const next = { ...current, [key]: value } as DevicePreferenceValues
      applyDraftPreview(next)
      return next
    })
  }

  const resetPreview = (): void => {
    const authoritative = draftFrom(snapshot)
    dirty.current = false
    setDirtyState(false)
    setDraft(authoritative)
    if (authoritative !== null) applyDraftPreview(authoritative)
  }

  const save = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (draft === null || snapshot.saving) return
    // The submitted values are now the candidate authority: re-arm adoption so the read-back
    // (saved → the sent values; refused → the previous authority) lands on the form.
    dirty.current = false
    setDirtyState(false)
    void controller.save(draft)
  }

  const unavailable = draft === null

  return <section className="settings-appearance" aria-labelledby="device-preferences-title">
    <header>
      <h2 id="device-preferences-title">外观与显示</h2>
      <p>主题风格、外观模式与密度在保存并完成权威回读后立即生效；字体、宽度、终端、图标与语言继续独立可调。选择风格只预览，保存或取消后回到权威值。</p>
      {snapshot.read.kind === 'read' ? <small className="settings-language-note" data-sage-language={snapshot.read.value.requested.language}>{snapshot.read.value.requested.language === 'en' ? 'Active locale: English (UI bilingual hints enabled)' : '当前界面语言：简体中文（zh-CN）'}</small> : null}
      {isLegacyDark(snapshot) ? <p className="settings-observed-note" role="status">当前保存的是旧版深色组合；按标准风格 + 深色模式显示，保存后会写入新模型。</p> : null}
    </header>
    <form onSubmit={save} aria-busy={snapshot.saving}>
      <fieldset disabled={unavailable || snapshot.saving}>
        <legend>本设备设置</legend>
        <div className="appearance-style-block">
          <span className="appearance-field-label">主题风格</span>
          <div className="style-card-grid" role="radiogroup" aria-label="主题风格">
            {APPEARANCE_STYLE_CARDS.map((card) => <button key={card.value} type="button" role="radio"
              aria-checked={draft?.style === card.value} className={`style-card${draft?.style === card.value ? ' is-selected' : ''}`}
              disabled={unavailable || snapshot.saving}
              onClick={() => update('style', card.value)}>
              <span className="style-card-preview" data-preview-style={card.value} aria-hidden="true" />
              <span className="style-card-name">{card.label}</span>
              <span className="style-card-description">{card.description}</span>
            </button>)}
          </div>
        </div>
        <div className="appearance-inline-row">
          <span className="appearance-field-label">外观模式</span>
          <div className="appearance-choice-row" role="radiogroup" aria-label="外观模式">
            {APPEARANCE_THEME_OPTIONS.map((option) => <ChoiceChip key={option.value} role="radio"
              label={option.label} selected={draft?.theme === option.value}
              disabled={unavailable || snapshot.saving}
              onToggle={() => update('theme', option.value)} />)}
          </div>
        </div>
        <div className="appearance-inline-row">
          <span className="appearance-field-label">界面密度</span>
          <SegmentedControl options={APPEARANCE_DENSITY_OPTIONS} value={draft?.density ?? 'comfortable'}
            onChange={(value) => update('density', value)} label="界面密度" />
        </div>
        {ADVANCED_PREFERENCE_KEYS.map((key) => {
          const id = `device-preferences-${FIELD_IDS[key]}`
          return <label key={key} htmlFor={id}>
            <span>{FIELD_LABELS[key]}</span>
            <select
              id={id}
              name={key}
              value={draft?.[key] ?? ''}
              disabled={unavailable || snapshot.saving}
              onChange={event => update(key, event.currentTarget.value)}
            >
              {unavailable ? <option value="">未核验</option> : null}
              {DEVICE_PREFERENCE_OPTIONS[key].map(value => <option key={value} value={value}>
                {OPTION_LABELS[value] ?? value}
              </option>)}
            </select>
          </label>
        })}
        <div className="appearance-actions">
          <button type="button" className="text-button" onClick={resetPreview}
            disabled={unavailable || snapshot.saving || !dirtyState}>取消预览</button>
          <button type="submit" disabled={unavailable || snapshot.saving}>保存到本设备</button>
        </div>
      </fieldset>
    </form>
    <p role="status" aria-live="polite">{statusText(snapshot)}</p>
    <section className="style-matrix" aria-label="风格矩阵说明">
      <details className="matter-admin-details">
        <summary>风格矩阵（设计参考）</summary>
        <ul className="style-matrix-list">
          <li>五种预置风格：商务 · 稳重 / 新锐 · 电光 / 时尚 · 编辑 / 舒适 · 易读 / 极简 · 专注；明暗由「外观模式」独立控制。</li>
          <li>旧版「深色模式」风格按标准风格 + 深色模式显示，保存后写入新模型，不静默改写旧值。</li>
          <li>颜色模式、密度、字体风格、内容宽度等参数组合继续独立可调，与风格偏好叠加生效。</li>
        </ul>
      </details>
    </section>
    {leaves !== undefined
      ? <details className="settings-leaves matter-admin-details" aria-label="本机设置叶">
        <summary>本机设置叶</summary>
        <ul>
          {leaves.map((leaf) => <li key={leaf.leafId} className="settings-leaf" data-leaf-state={leaf.state}>
            <strong>{leaf.title}</strong>
            <span className="settings-leaf-state">{leaf.state === 'read' ? '已读' : '未核验'}</span>
            <small>来源：{leaf.source} · {leaf.note}</small>
          </li>)}
        </ul>
      </details>
      : null}
  </section>
}

import {
  generalToggleValue,
  hydrateSessionWindowBagFromGeneral,
  readGeneralToggle,
  readPreferredSendShortcut,
  readSessionWindowBag,
  writeSessionWindowBag,
} from '../session/session-window-bag.js'
export {
  generalToggleValue,
  hydrateSessionWindowBagFromGeneral,
  readGeneralToggle,
  readPreferredSendShortcut,
  readSessionWindowBag,
  writeSessionWindowBag,
}

/** R17-A (wave 1): one observed page reproduced as structure. Every row carries its observed
 *  label and description verbatim; a row with no wired control answers the honest 未接线 state.
 *  ADR-0474 removed the 常规 toggles, so no row in this pane exposes a switch anymore; the only
 *  surviving action is the 扩展管理 → 前往扩展页 cross-page jump. */
function ObservedGroupsPane({ heading, note, groups, settings, onNavigatePage, runtimeCapabilities }: {
  readonly heading: string
  readonly note: string
  readonly groups: readonly SettingsObservedGroup[]
  readonly settings?: SettingsController
  readonly onNavigatePage?: (page: '扩展' | '工作区') => void
  readonly runtimeCapabilities?: import('../client/client.js').DesktopRuntimeCapabilities
}): ReactNode {
  const [readKind, setReadKind] = useState<'pending' | 'read' | 'unavailable'>(settings === undefined ? 'unavailable' : 'pending')
  useEffect(() => {
    if (settings === undefined) return
    const unsubscribe = settings.subscribe((snapshot) => {
      setReadKind(snapshot.read.kind === 'read' ? 'read' : 'unavailable')
    })
    void settings.refresh()
    return unsubscribe
  }, [settings])
  const copy = settings === undefined
    ? note
    : readKind === 'pending'
      ? `${note}（正在读取本机设置…）`
      : readKind === 'read'
        ? `${note}（本机设置已读取）`
        : `${note}（本机设置读取不可用）`
  return <section className="settings-observed" aria-label={heading}>
    <header>
      <h2>{heading}</h2>
      <p>{copy}</p>
    </header>
    {groups.map((group) => <section className="settings-observed-group" key={group.group} aria-label={group.group}>
      <h3>{group.group}</h3>
      <ul>
        {group.rows.map((row) => {
          const isJumpExtension = heading === '扩展管理' && row.label === '已安装扩展'
          return <li className="settings-observed-row" key={row.label}>
            <span className="settings-row-tile" aria-hidden="true"><Icon name={group.icon} size={14} /></span>
            <span className="settings-row-text">
              <strong>{row.label}</strong>
              <small>{row.note}</small>
            </span>
            {isJumpExtension && onNavigatePage !== undefined
              ? <button type="button" className="text-button" aria-label="前往扩展页"
                onClick={() => onNavigatePage('扩展')}>前往扩展页</button>
              : null}
            <span className="settings-observed-state">
              {settings === undefined
                ? '未接线'
                : isJumpExtension && onNavigatePage !== undefined
                  ? '已接通'
                  : '未接线'}
            </span>
          </li>
        })}
      </ul>
    </section>)}
    {heading === '安全' ? <SettingsSandboxCompanionsSection {...(runtimeCapabilities?.state === 'read' ? { initialState: runtimeCapabilities } : {})} /> : null}
  </section>
}

/** R17-A: the profile pane keeps only real facts — the identity session state and the real
 *  login/logout action. Account metering, subscription, editing and the credential buttons are
 *  named as unwired rather than reproduced with fabricated readings. */
function ProfilePane({ account, settings }: {
  readonly account: DesktopSettingsViewProps['account']
  readonly settings?: SettingsController
}): ReactNode {
  const [settingsSnap, setSettingsSnap] = useState(() => settings?.snapshot() ?? null)
  useEffect(() => {
    if (settings === undefined) return
    const unsubscribe = settings.subscribe(setSettingsSnap)
    void settings.refresh()
    return unsubscribe
  }, [settings])
  const onboarding = settingsSnap?.read.kind === 'read' ? settingsSnap.read.value.onboarding : null
  const scopeItems = onboarding === null
    ? []
    : [...onboarding.markets, ...onboarding.channels, ...onboarding.categories].filter((part) => part.trim() !== '')
  const authLabel = account === undefined
    ? '身份状态未知'
    : ({ 'signed-in': '已登录', 'signed-out': '未登录', pending: '登录中' } as const)[account.auth]
  return <section className="settings-observed settings-profile" aria-label="个人资料">
    <header>
      <h2>个人资料</h2>
      <p>这里只显示身份会话状态，不显示凭据、令牌或原始账号标识。</p>
    </header>
    <section className="settings-observed-group settings-observed-card" aria-label="身份">
      <h3>身份</h3>
      <div className="settings-profile-identity">
        <span className="settings-profile-avatar" aria-hidden="true">?</span>
        <span><strong>{authLabel}</strong><small>Sage 身份会话（本机）</small></span>
      </div>
      {account !== undefined && account.auth !== 'pending'
        ? <button type="button" className={account.auth === 'signed-in' ? 'text-button danger-button' : 'text-button'} disabled={account.busy}
          aria-label={account.auth === 'signed-in' ? '退出登录' : '登录'}
          onClick={() => { void account.onAction(account.auth === 'signed-in' ? 'logout' : 'login') }}>
          {account.auth === 'signed-in' ? '退出登录' : '登录'}
        </button>
        : null}
      {account !== undefined && account.auth === 'pending' && account.onRefresh !== undefined
        ? <button type="button" className="text-button" disabled={account.busy}
          aria-label="重新读取身份状态" onClick={() => { void account.onRefresh?.() }}>
          重新读取身份状态
        </button>
        : null}
    </section>
    {scopeItems.length > 0
      ? <section className="settings-observed-group settings-observed-card" aria-label="业务范围">
        <h3>业务范围</h3>
        <p className="settings-observed-note">{scopeItems.join(' · ')}</p>
      </section>
      : null}
    <section className="settings-observed-group settings-observed-card" aria-label="账户计量">
      <h3>账户</h3>
      <p className="settings-observed-note">用量与活跃统计未接线：没有真实计量服务，不显示估算数字。</p>
    </section>
    <section className="settings-observed-group settings-observed-card" aria-label="订阅">
      <h3>订阅</h3>
      <div className="settings-observed-row">
        <span className="settings-row-tile" aria-hidden="true"><Icon name="bolt" size={14} /></span>
        <span className="settings-row-text">
          <strong>当前计划</strong>
          <small>当前订阅套餐读数未接线；不显示估算套餐。</small>
        </span>
        <span className="settings-observed-state">未接线</span>
      </div>
      <p className="settings-observed-note">订阅与套餐尚未接入；编辑、分享与成就墙暂未采集。</p>
    </section>
  </section>
}

type SettingsPane =
  | 'appearance' | 'profile' | 'shortcuts' | 'models' | 'memory' | 'notifications'
  | 'extensions'
  | 'tools'
  | 'security'
  | 'diagnostics' | 'about'
  | 'enterprise-members' | 'enterprise-quota' | 'enterprise-policy' | 'enterprise-offboarding'

export type { SettingsPane }

type SettingsNavGroup = '个人' | '集成' | '编码' | '企业管理' | '其他'

/** ADR-0474 (Figma 最终版对齐): the seven Figma-absent panes — 常规 / 任务监控 / 语音 /
 *  工作区索引 / 连接 / 已归档 / 审计与账本 — were removed with their wired controls, observed
 *  structures and the domain-stores readout chain. This list supersedes the ADR-0442 retention
 *  rule for those entries; every remaining entry still renders a pane with a wired control or a
 *  real fact behind it. */
const PANES: readonly { readonly pane: SettingsPane, readonly label: string, readonly group: SettingsNavGroup }[] = [
  { pane: 'profile', label: '个人资料', group: '个人' },
  { pane: 'shortcuts', label: '快捷键', group: '个人' },
  { pane: 'appearance', label: '外观与显示', group: '个人' },
  { pane: 'notifications', label: '通知', group: '个人' },
  { pane: 'memory', label: '记忆', group: '个人' },
  { pane: 'models', label: '模型', group: '个人' },
  { pane: 'extensions', label: '扩展管理', group: '集成' },
  { pane: 'tools', label: '工具目录', group: '集成' },
  { pane: 'security', label: '安全', group: '编码' },
  { pane: 'about', label: '关于 Sage', group: '其他' },
  { pane: 'diagnostics', label: '帮助与诊断', group: '其他' },
  { pane: 'enterprise-members', label: '成员与部门', group: '企业管理' },
  { pane: 'enterprise-quota', label: '企业额度', group: '企业管理' },
  { pane: 'enterprise-policy', label: '策略与审计', group: '企业管理' },
  { pane: 'enterprise-offboarding', label: '办理离职', group: '企业管理' },
]

// ADR-0491 B4: 企业管理 has no organization backend yet, so it sits last and stays folded until
// the user opens it, searches, or is already on one of its panes. The panes stay reachable.
const NAV_GROUPS: readonly SettingsNavGroup[] = ['个人', '集成', '编码', '其他', '企业管理']

/** R17-A (wave 1, QDR.P06): the settings surface — the observed navigation (返回应用 / 搜索设置 /
 *  the grouped entries) over the reproduced pages. The default pane stays 外观与显示 so every
 *  existing appearance acceptance (walkthrough / DMG-06 / specs) keeps its landing state. */
export function DesktopSettingsView({ controller, credential, modelRoutes, routeMetrics, routing, toolsCatalog, leaves, account, settings, onBack, onNavigatePage, initialPane, diagnostics, runtimeCapabilities }: DesktopSettingsViewProps): ReactNode {
  const [pane, setPane] = useState<SettingsPane>('appearance')
  const [enterpriseOpen, setEnterpriseOpen] = useState(false)
  // Deep-link: a caller (ModelSelector → 前往模型设置) may name the opening pane; ordinary
  // navigation keeps landing on 外观与显示 because it never passes the prop.
  useEffect(() => { if (initialPane !== undefined) setPane(initialPane) }, [initialPane])
  const [query, setQuery] = useState('')
  const qTrim = query.trim().toLowerCase()
  const PANE_KEYWORDS: Partial<Record<SettingsPane, string>> = {
    memory: '记忆 自动记住 提炼 关于我 经验教训 忘掉',
    notifications: '通知 提醒 推送 邮件 勿扰 角标',
    models: 'api key 中转站 magpie deepseek 路由 endpoint',
    appearance: '主题 深色 浅色 密度 紧凑 字体 宽度',
    shortcuts: '快捷键 发送 enter',
    security: '权限 策略 审计 账本',
    tools: '工具 工具目录 参数 mcp 审批 授权 模型没调用',
  }
  const visible = PANES.filter((entry) => entry.label.toLowerCase().includes(qTrim) || (PANE_KEYWORDS[entry.pane]?.includes(qTrim) ?? false))
  const extraPage = SETTINGS_MISSING_PAGES.find((item) => item.pane === pane)
  return <div className="settings-shell">
    <nav className="settings-nav" aria-label="设置导航">
      {onBack !== undefined
        ? <button type="button" className="text-button" aria-label="返回应用" onClick={() => onBack()}>返回应用</button>
        : null}
      <label className="settings-search">
        <span>搜索设置</span>
        <input type="search" value={query} aria-label="搜索设置"
          onChange={event => setQuery(event.currentTarget.value)} />
      </label>
      {visible.length === 0
        ? <p className="settings-nav-empty">没有匹配的设置项。<button type="button" className="text-button"
          aria-label="清空搜索" onClick={() => setQuery('')}>清空搜索</button></p>
        : NAV_GROUPS.map((group) => {
          const items = visible.filter((entry) => entry.group === group)
          if (items.length === 0) return null
          const list = <ul>
              {items.map((entry) => <li key={entry.pane}>
                <button type="button" className="text-button" aria-current={pane === entry.pane ? 'page' : undefined}
                  aria-label={`设置项 ${entry.label}`} onClick={() => setPane(entry.pane)}>{entry.label}</button>
              </li>)}
            </ul>
          return group === '企业管理'
            ? <details className="settings-nav-group settings-nav-fold" key={group}
              open={enterpriseOpen || qTrim !== '' || pane.startsWith('enterprise-')}
              onToggle={(event) => setEnterpriseOpen(event.currentTarget.open)}>
              <summary className="settings-nav-group-label">{group}<small>即将支持</small></summary>
              {list}
            </details>
            : <div className="settings-nav-group" key={group}>
              <p className="settings-nav-group-label">{group}</p>
              {list}
            </div>
        })}
    </nav>
    <div className="settings-pane">
      {pane === 'appearance'
        ? <AppearancePane {...(controller === undefined ? {} : { controller })} {...(leaves === undefined ? {} : { leaves })} />
        : pane === 'profile'
          ? <ProfilePane account={account} {...(settings === undefined ? {} : { settings })} />
          : pane === 'shortcuts'
            ? <ShortcutsPane {...(settings === undefined ? {} : { settings })} />
            : pane === 'models'
              ? <ModelsPane
                  {...(credential === undefined ? {} : { credential })}
                  {...(modelRoutes === undefined ? {} : { modelRoutes })}
                  {...(routeMetrics === undefined ? {} : { routeMetrics })}
                  {...(routing === undefined ? {} : { routing })} />
              : pane === 'notifications'
                ? <NotificationsPane {...(settings === undefined ? {} : { settings })} />
                : pane === 'memory'
                  ? <MemoryPane />
                  : pane === 'tools'
                    ? <ToolsCatalogPane {...(toolsCatalog === undefined ? {} : { toolsCatalog })} />
              : pane === 'enterprise-members'
                ? <EnterprisePane id="members" />
                : pane === 'enterprise-quota'
                  ? <EnterprisePane id="quota" />
                  : pane === 'enterprise-policy'
                    ? <EnterprisePane id="policy" />
                    : pane === 'enterprise-offboarding'
                      ? <EnterprisePane id="offboarding" />
                      : pane === 'about'
                        ? <AboutPane {...(diagnostics === undefined ? {} : { diagnostics })} />
                        : pane === 'diagnostics'
                          ? <DiagnosticsPane {...(diagnostics === undefined ? {} : { diagnostics })} />
                          : extraPage !== undefined
                            ? <ObservedGroupsPane heading={extraPage.title} groups={extraPage.groups}
                              {...(settings === undefined ? {} : { settings })}
                              {...(onNavigatePage === undefined ? {} : { onNavigatePage })}
                              {...(runtimeCapabilities === undefined ? {} : { runtimeCapabilities })}
                              note={extraPage.note} />
                            : <section className="settings-pane" aria-label="未接通"><p>本页尚未接通。</p></section>}
    </div>
  </div>
}

/** Frame 79. Diagnostics already has a real read behind it (`readoutDiagnostics`); this pane
 *  surfaces those values and the route into the run monitor instead of inventing a copy action. */
function DiagnosticsPane({ diagnostics }: {
  readonly diagnostics?: DesktopReadoutDiagnostics
}): ReactNode {
  return <section className="settings-pane" aria-label="帮助与诊断">
    <h1>帮助与诊断</h1>
    <p className="page-note">遇到问题时，可以导出诊断包用于排查。</p>
    <DiagnosticsExportSection />
    {/* ADR-0491 D5: runtime identifiers are support detail, not the first thing on the pane. */}
    <details className="settings-observed-group">
      <summary>技术详情：运行环境</summary>
      <ul className="workspace-list" aria-label="诊断读数">
        <li className="matter-row partition-row"><div className="partition-row-main"><strong>Harness 版本</strong><small>{diagnostics?.harnessVersion ?? '未读到'}</small></div></li>
        <li className="matter-row partition-row"><div className="partition-row-main"><strong>Profile 代次</strong><small>{diagnostics?.profileGeneration ?? '未读到'}</small></div></li>
        <li className="matter-row partition-row"><div className="partition-row-main"><strong>清单摘要</strong><small>{diagnostics?.manifestSha256Short ?? '未读到'}</small></div></li>
      </ul>
    </details>
    <RecentRefusalsSection />
  </section>
}

/** B5: the product's own identity pane. Every row is a fact main can prove — the shell version,
 *  the packaged build stamp (or an honest "开发构建" when no stamp exists), and the data root.
 *  The signing lines say exactly what the artifact is: channel, mode, notarization. */
function AboutPane({ diagnostics }: {
  readonly diagnostics?: DesktopReadoutDiagnostics
}): ReactNode {
  const build = diagnostics?.build ?? null
  const buildLabel = build === null
    ? (diagnostics === undefined ? '未读到' : '开发构建')
    : build.distribution === 'internal'
      ? (build.trialBuild ? '内测试用版' : PRODUCT_CLAIMS.internalChannel)
      : build.distribution === 'release'
        ? PRODUCT_CLAIMS.releaseChannel
        : build.distribution
  const signingLabel = build === null
    ? null
    : build.notarized
      ? (build.signingMode === 'developer-id' ? PRODUCT_CLAIMS.notarizedDisclosure : '已公证')
      : build.signingMode === 'local-self-signed'
        ? PRODUCT_CLAIMS.signingDisclosure
        : build.signingMode === 'developer-id'
          ? PRODUCT_CLAIMS.developerIdDisclosure
          : build.signingMode
  return <section className="settings-pane" aria-label="关于 Sage">
    <h1>关于 Sage</h1>
    <p className="page-note">Sage 是面向跨境电商经营的桌面工作台。你的数据保存在这台电脑上。</p>
    <ul className="workspace-list" aria-label="版本信息">
      <li className="matter-row partition-row"><div className="partition-row-main"><strong>版本</strong><small>{diagnostics?.appVersion ?? '未读到'}</small></div></li>
      <li className="matter-row partition-row"><div className="partition-row-main"><strong>构建</strong><small>{buildLabel}</small></div></li>
      {signingLabel === null ? null : (
        <li className="matter-row partition-row"><div className="partition-row-main"><strong>签名</strong><small>{signingLabel}</small></div></li>
      )}
      <li className="matter-row partition-row"><div className="partition-row-main"><strong>数据位置</strong><small>{diagnostics?.dataRoot || '未读到'}</small></div></li>
    </ul>
    {build !== null && !build.notarized ? (
      <p className="page-note">{build.distribution === 'internal'
        ? `这是内测构建：${PRODUCT_CLAIMS.gatekeeperWarning}按 DMG 窗口里的说明操作即可。`
        : `${PRODUCT_CLAIMS.gatekeeperWarning}${PRODUCT_CLAIMS.gatekeeperReason}`}</p>
    ) : null}
  </section>
}
