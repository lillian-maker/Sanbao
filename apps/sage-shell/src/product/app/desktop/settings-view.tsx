import { ShortcutsPane, VoicePane } from './settings-voice-and-shortcuts.js'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

import { Icon } from './icons.js'
import type { DesktopReadoutDiagnostics, DesktopReadoutDomainStores, DesktopSettingsLeaf } from './client.js'
import { EnterprisePane } from './enterprise-pane.js'
import { LedgerPane } from './ledger-pane.js'
import {
  DEVICE_PREFERENCE_KEYS,
  DEVICE_PREFERENCE_OPTIONS,
  createDevicePreferencesController,
  isDevicePreferenceValue,
  type DevicePreferenceKey,
  type DevicePreferenceValues,
  type DevicePreferencesController,
  type DevicePreferencesControllerSnapshot,
} from './device-preferences.js'
import type { SettingsController } from './settings-controller.js'
import type { GeneralSettingsValues } from '../../../appservice/contracts.js'
import type { InstanceCredentialController } from './instance-credential.js'
import type { ModelRoutesController } from './model-routes.js'
import {
  GENERAL_GROUPS,
  MODE_GROUPS,
  SETTINGS_MISSING_PAGES,
  TASK_MONITOR_GROUPS,
  type SettingsObservedGroup,
} from './settings-observed.js'
import { MobilePage } from './mobile-page.js'
import { ModelsPane } from './settings-models-pane.js'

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
  /** Wave voice: the local settings controller. Supplying it makes the voice pane's word-draft
   *  save real (GET/POST /.sage/settings) and reads the family on open; absent keeps the pane a
   *  display-only shell with the honest disabled state. */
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
  /** Cross-page navigation from settings entries that point to top-level desktop pages (扩展 / 工作区 / 运行模式). */
  readonly onNavigatePage?: (page: '扩展' | '工作区' | '运行模式') => void
  /** Deep-link pane: the ModelSelector's 前往模型设置 entry opens Settings directly on 模型;
   *  absent keeps the observed default landing pane (外观与显示). */
  readonly initialPane?: SettingsPane
  readonly domainStores?: DesktopReadoutDomainStores
  readonly diagnostics?: DesktopReadoutDiagnostics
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
 * ADR-0440: the style option labels are a separate table on purpose.
 *
 * `OPTION_LABELS` is keyed by bare value and shared by every preference, so `dark` already means
 * 「深色」 for the theme. The style value `dark` means 「深色模式」 — the whole dark surface family
 * from frames 96-98. One flat table would make one of the two silently wrong, so the ambiguity is
 * removed by key rather than papered over with a duplicate entry.
 */
const STYLE_OPTION_LABELS: Readonly<Record<string, string>> = {
  sage: '标准（Sage）',
  'sharp-electric': '新锐 · 电光',
  'fashion-editorial': '时尚 · 编辑',
  'comfortable-legible': '舒适 · 易读',
  'minimal-focus': '极简 · 专注',
  dark: '深色模式',
}

const OPTION_LABELS: Readonly<Record<string, string>> = {
  light: '浅色',
  dark: '深色',
  system: '跟随系统',
  zh: '中文',
  en: 'English',
  comfortable: '舒适',
  compact: '紧凑',
  sans: '无衬线',
  serif: '衬线',
  standard: '标准',
  wide: '宽',
  follow: '跟随应用',
  manual: '手动',
  product: 'Sage',
  material: 'Material',
}

function draftFrom(snapshot: DevicePreferencesControllerSnapshot): DevicePreferenceValues | null {
  return snapshot.read.kind === 'read' ? { ...snapshot.read.value.requested } : null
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

  useEffect(() => {
    const unsubscribe = controller.subscribe((next) => {
      setSnapshot(next)
      setDraft(current => (current !== null && dirty.current) ? current : draftFrom(next))
    })
    void controller.refresh()
    return unsubscribe
  }, [controller])

  const update = (key: DevicePreferenceKey, value: string): void => {
    if (!isDevicePreferenceValue(key, value)) return
    dirty.current = true
    setDraft(current => current === null ? null : ({ ...current, [key]: value } as DevicePreferenceValues))
  }

  const save = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (draft === null || snapshot.saving) return
    // The submitted values are now the candidate authority: re-arm adoption so the read-back
    // (saved → the sent values; refused → the previous authority) lands on the form.
    dirty.current = false
    void controller.save(draft)
  }

  const unavailable = draft === null

  return <section className="settings-appearance" aria-labelledby="device-preferences-title">
    <header>
      <h2 id="device-preferences-title">外观与显示</h2>
      <p>主题、密度与视觉风格在保存并完成权威回读后立即生效；其余六项仅保存，尚未接入产品显示。</p>
      {snapshot.read.kind === 'read' ? <small className="settings-language-note" data-sage-language={snapshot.read.value.requested.language}>{snapshot.read.value.requested.language === 'en' ? 'Active locale: English (UI bilingual hints enabled)' : '当前界面语言：简体中文（zh-CN）'}</small> : null}
    </header>
    <form onSubmit={save} aria-busy={snapshot.saving}>
      <fieldset disabled={unavailable || snapshot.saving}>
        <legend>本设备设置</legend>
        {DEVICE_PREFERENCE_KEYS.map((key) => {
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
                {(key === 'style' ? STYLE_OPTION_LABELS[value] : OPTION_LABELS[value]) ?? value}
              </option>)}
            </select>
          </label>
        })}
        <button type="submit" disabled={unavailable || snapshot.saving}>保存到本设备</button>
      </fieldset>
    </form>
    <p role="status" aria-live="polite">{statusText(snapshot)}</p>
    {/* Frame 80/81 is a design reference sheet, not an App control (its own note says
        「设计说明（不在 App 中）」). The product's appearance model is parameter-based
        (theme / density / fontStyle / contentWidth), not a set of named preset styles, so the
        matrix is shown read-only to explain the difference instead of offering four presets that
        no code path can render (ADR-0438 D5 defers the style matrix). */}
    <section className="style-matrix" aria-label="风格矩阵说明">
      <h3>风格矩阵（设计参考，尚未接入）</h3>
      <ul className="style-matrix-list">
        <li>设计稿的四种预置风格：新锐 · 电光 / 时尚 · 编辑 / 舒适 · 易读 / 极简 · 专注，另有深色模式。</li>
        <li>当前产品用参数组合表达外观：颜色模式（浅色 / 深色 / 系统）、密度（舒适 / 紧凑）、字体风格（无衬线 / 衬线）、内容宽度（标准 / 宽）。</li>
        <li>两套模型不通用：预置风格需要单独的主题包，本轮不实现。</li>
      </ul>
    </section>
    {leaves !== undefined
      ? <section className="settings-leaves" aria-label="本机设置叶">
        <h3>本机设置叶</h3>
        <ul>
          {leaves.map((leaf) => <li key={leaf.leafId} className="settings-leaf" data-leaf-state={leaf.state}>
            <strong>{leaf.title}</strong>
            <span className="settings-leaf-state">{leaf.state === 'read' ? '已读' : '未核验'}</span>
            <small>来源：{leaf.source} · {leaf.note}</small>
          </li>)}
        </ul>
      </section>
      : null}
  </section>
}

const GENERAL_ROW_KEY_MAP: Readonly<Record<string, keyof GeneralSettingsValues>> = {
  '问答面板静默跳过': 'qaAutoSkip',
  '提示建议': 'promptSuggestions',
  '新消息保持在阅读起点': 'keepReadingAnchor',
  '显示工具调用次数': 'showToolCallCount',
  '默认展开工具调用': 'expandToolCalls',
  '折叠回复过程': 'foldReplyProcess',
  '权限请求通知': 'notifyPermissionRequest',
  '等待回答通知': 'notifyWaitingAnswer',
  '显示菜单栏图标': 'showMenuBarIcon',
}

import {
  generalToggleValue,
  hydrateSessionWindowBagFromGeneral,
  readGeneralToggle,
  readLocalJsonMap,
  readPreferredSendShortcut,
  readSessionWindowBag,
  writeLocalJsonMap,
  writeSessionWindowBag,
} from './session-window-bag.js'
export {
  generalToggleValue,
  hydrateSessionWindowBagFromGeneral,
  readGeneralToggle,
  readPreferredSendShortcut,
  readSessionWindowBag,
  writeSessionWindowBag,
}

/** R17-A (wave 1): one observed page reproduced as structure. Every row carries its observed
 *  label and description verbatim; when `settings` is absent (display-only specs), a row answers
 *  the honest 未接线 state and offers no action entry. When `settings` is supplied, rows expose
 *  real local toggles and cross-page navigation actions. */
function ObservedGroupsPane({ heading, note, groups, extraRows, settings, onNavigatePage }: {
  readonly heading: string
  readonly note: string
  readonly groups: readonly SettingsObservedGroup[]
  readonly extraRows?: readonly { readonly group: string, readonly label: string }[]
  readonly settings?: SettingsController
  readonly onNavigatePage?: (page: '扩展' | '工作区' | '运行模式') => void
}): ReactNode {
  const extras = extraRows ?? []
  const [readKind, setReadKind] = useState<'pending' | 'read' | 'unavailable'>(settings === undefined ? 'unavailable' : 'pending')
  const [routeGeneral, setRouteGeneral] = useState<Partial<Record<string, boolean | null>>>({})
  const [localToggles, setLocalToggles] = useState<Record<string, boolean>>(() => readLocalJsonMap<boolean>('observed'))
  const [rowSaves, setRowSaves] = useState<Record<string, 'saving' | 'saved' | 'failed'>>({})
  useEffect(() => {
    if (settings === undefined) return
    const unsubscribe = settings.subscribe((snapshot) => {
      if (snapshot.read.kind === 'read') {
        setReadKind('read')
        setRouteGeneral({ ...snapshot.read.value.general })
        hydrateSessionWindowBagFromGeneral(snapshot.read.value.general)
      } else {
        setReadKind('unavailable')
      }
    })
    void settings.refresh()
    return unsubscribe
  }, [settings])
  const toggleRow = (rowId: string, current: boolean): void => {
    setLocalToggles((prev) => {
      const next = { ...prev, [rowId]: !current }
      writeLocalJsonMap('observed', next)
      return next
    })
  }
  /** R2: the row persists through the general family. The save's own authoritative GET (inside
   *  `saveGeneral`) republishes the store, so no second refresh is sent here. The session bag
   *  keeps its in-window feedback, but only this result may claim 已保存到本机. */
  const saveGeneralRow = (rowId: string, label: string, next: boolean): void => {
    const key = GENERAL_ROW_KEY_MAP[label]
    const saveGeneral = settings?.saveGeneral
    if (key === undefined || saveGeneral === undefined) return
    setRowSaves(prev => ({ ...prev, [rowId]: 'saving' }))
    void saveGeneral({ [key]: next }).then((result) => {
      setRowSaves(prev => ({ ...prev, [rowId]: result.outcome === 'saved' ? 'saved' : 'failed' }))
    })
  }
  const generalBadge = (rowId: string, label: string, enabled: boolean): string => {
    const phase = rowSaves[rowId]
    if (phase === 'saving') return '正在保存…'
    if (phase === 'failed') return '保存未完成'
    const key = GENERAL_ROW_KEY_MAP[label]
    const persisted = phase === 'saved' || (key !== undefined && typeof routeGeneral[key] === 'boolean')
    const value = enabled ? '已启用' : '已关闭'
    return persisted ? `${value} · 已保存到本机` : value
  }
  const hasWiredToggles = heading === '常规'
  const copy = settings === undefined
    ? note
    : readKind === 'pending'
      ? '设置项与说明来自产品观察记录。正在读取本机设置…'
      : readKind === 'read'
        ? (hasWiredToggles
          ? '设置项与说明来自产品观察记录。本机设置已读取，可在下方直接切换本设备开关。'
          : '设置项与说明来自产品观察记录。本机设置已读取；本页观察项尚未接线，仅展示结构。')
        : '设置项与说明来自产品观察记录。本机设置读取不可用（若本地配置损坏已自动备份至 .corrupt-*）。'
  return <section className="settings-observed" aria-label={heading}>
    <header>
      <h2>{heading}</h2>
      <p>{copy}</p>
    </header>
    {groups.map((group) => <section className="settings-observed-group" key={group.group} aria-label={group.group}>
      <h3>{group.group}</h3>
      <ul>
        {group.rows.map((row) => {
          const rowId = `${heading}:${group.group}:${row.label}`
          const wiredVal = heading === '常规' ? generalToggleValue(row.label) : null
          const isWiredToggle = wiredVal !== null
          const enabled = localToggles[rowId] ?? (wiredVal ?? false)
          const isJumpExtension = heading === '扩展管理' && row.label === '已安装扩展'
          const isJumpArchive = heading === '已归档' && row.label === '已归档任务记录'
          const hasExtraButton = extras.some((extra) => extra.group === group.group && extra.label === row.label)
          return <li className="settings-observed-row" key={row.label}>
            <span className="settings-row-tile" aria-hidden="true"><Icon name={group.icon} size={14} /></span>
            <span className="settings-row-text">
              <strong>{row.label}</strong>
              <small>{row.note}</small>
            </span>
            {hasExtraButton
              ? <button type="button" className="text-button"
                disabled={settings === undefined}
                aria-label={`设置${row.label}`}
                onClick={() => {
                  if (onNavigatePage !== undefined) onNavigatePage('运行模式')
                  else toggleRow(rowId, enabled)
                }}>设置</button>
              : null}
            {isJumpExtension && onNavigatePage !== undefined
              ? <button type="button" className="text-button" aria-label="前往扩展页"
                onClick={() => onNavigatePage('扩展')}>前往扩展页</button>
              : null}
            {isJumpArchive && onNavigatePage !== undefined
              ? <button type="button" className="text-button" aria-label="前往工作区事项管理"
                onClick={() => onNavigatePage('工作区')}>前往工作区</button>
              : null}
            {settings !== undefined && isWiredToggle && !isJumpExtension && !isJumpArchive
              ? <button type="button" role="switch"
                className={`switch-pill${enabled ? ' active' : ''}`}
                aria-label={`切换 ${group.group} ${row.label}`}
                aria-checked={enabled}
                onClick={() => {
                  toggleRow(rowId, enabled)
                  saveGeneralRow(rowId, row.label, !enabled)
                }} />
              : null}
            <span className="settings-observed-state">
              {settings === undefined
                ? '未接线'
                : (isJumpExtension || isJumpArchive) && onNavigatePage !== undefined
                  ? '已接通'
                  : isWiredToggle
                    ? generalBadge(rowId, row.label, enabled)
                    : '未接线'}
            </span>
          </li>
        })}
      </ul>
    </section>)}
  </section>
}

/** R17-A: the profile pane keeps only real facts — the identity session state and the real
 *  login/logout action. Account metering, subscription, editing and the credential buttons are
 *  named as unwired rather than reproduced with fabricated readings. */
function ProfilePane({ account }: {
  readonly account: DesktopSettingsViewProps['account']
}): ReactNode {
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
  | 'appearance' | 'profile' | 'general' | 'mode' | 'task-monitor' | 'shortcuts' | 'voice' | 'models'
  | 'pet' | 'memory' | 'import'
  | 'extensions' | 'hooks' | 'computer-control' | 'mobile'
  | 'git' | 'worktrees' | 'workspace-index' | 'connections' | 'security'
  | 'archived-tasks'
  | 'experiments' | 'network' | 'playground' | 'audit-ledger'
  | 'notifications' | 'diagnostics'
  | 'enterprise-members' | 'enterprise-quota' | 'enterprise-policy' | 'enterprise-offboarding'

export type { SettingsPane }

type SettingsNavGroup = '个人' | '集成' | '编码' | '企业管理' | '归档管理' | '其他'

const PANES: readonly { readonly pane: SettingsPane, readonly label: string, readonly group: SettingsNavGroup }[] = [
  { pane: 'profile', label: '个人资料', group: '个人' },
  { pane: 'general', label: '常规', group: '个人' },
  { pane: 'notifications', label: '通知', group: '个人' },
  { pane: 'mode', label: '模式配置', group: '个人' },
  { pane: 'task-monitor', label: '任务监控', group: '个人' },
  { pane: 'shortcuts', label: '快捷键', group: '个人' },
  { pane: 'appearance', label: '外观与显示', group: '个人' },
  { pane: 'voice', label: '语音', group: '个人' },
  { pane: 'models', label: '模型', group: '个人' },
  { pane: 'pet', label: '桌面宠物', group: '个人' },
  { pane: 'memory', label: '记忆', group: '个人' },
  { pane: 'import', label: '数据导入', group: '个人' },
  { pane: 'extensions', label: '扩展管理', group: '集成' },
  { pane: 'hooks', label: '钩子', group: '集成' },
  { pane: 'computer-control', label: '电脑操控', group: '集成' },
  { pane: 'mobile', label: '移动端', group: '集成' },
  { pane: 'git', label: 'Git', group: '编码' },
  { pane: 'worktrees', label: 'Worktrees', group: '编码' },
  { pane: 'workspace-index', label: '工作区索引', group: '编码' },
  { pane: 'connections', label: '连接', group: '编码' },
  { pane: 'security', label: '安全', group: '编码' },
  { pane: 'archived-tasks', label: '已归档', group: '归档管理' },
  { pane: 'experiments', label: '实验功能', group: '其他' },
  { pane: 'network', label: '网络', group: '其他' },
  { pane: 'playground', label: 'QQQ 游乐场', group: '其他' },
  { pane: 'diagnostics', label: '帮助与诊断', group: '其他' },
  { pane: 'enterprise-members', label: '成员与部门', group: '企业管理' },
  { pane: 'enterprise-quota', label: '企业额度', group: '企业管理' },
  { pane: 'enterprise-policy', label: '策略与审计', group: '企业管理' },
  { pane: 'enterprise-offboarding', label: '办理离职', group: '企业管理' },
]

const NAV_GROUPS: readonly SettingsNavGroup[] = ['个人', '集成', '编码', '企业管理', '归档管理', '其他']

/** R17-A (wave 1, QDR.P06): the settings surface — the observed navigation (返回应用 / 搜索设置 /
 *  24 个分组导航项) over the reproduced pages. The default pane stays 外观与显示 so every existing
 *  appearance acceptance (walkthrough / DMG-06 / specs) keeps its landing state. */
export function DesktopSettingsView({ controller, credential, modelRoutes, leaves, account, settings, onBack, onNavigatePage, initialPane, domainStores, diagnostics }: DesktopSettingsViewProps): ReactNode {
  const [pane, setPane] = useState<SettingsPane>('appearance')
  // Deep-link: a caller (ModelSelector → 前往模型设置) may name the opening pane; ordinary
  // navigation keeps landing on 外观与显示 because it never passes the prop.
  useEffect(() => { if (initialPane !== undefined) setPane(initialPane) }, [initialPane])
  const [query, setQuery] = useState('')
  const qTrim = query.trim().toLowerCase()
  const PANE_KEYWORDS: Partial<Record<SettingsPane, string>> = {
    general: '开机自启 语言 通知 更新',
    voice: '唤醒词 麦克风 实时语音 播报',
    models: 'api key 中转站 magpie deepseek 路由 endpoint',
    appearance: '主题 深色 浅色 密度 紧凑 字体 宽度',
    shortcuts: '快捷键 发送 enter',
    security: '权限 策略 审计 账本',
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
          return <div className="settings-nav-group" key={group}>
            <p className="settings-nav-group-label">{group}</p>
            <ul>
              {items.map((entry) => <li key={entry.pane}>
                <button type="button" className="text-button" aria-current={pane === entry.pane ? 'page' : undefined}
                  aria-label={`设置项 ${entry.label}`} onClick={() => setPane(entry.pane)}>{entry.label}</button>
              </li>)}
            </ul>
          </div>
        })}
      <div className="settings-nav-group" aria-label="本机领域账本">
        <button type="button" className="text-button" aria-current={pane === 'audit-ledger' ? 'page' : undefined} aria-label="设置项 审计与账本" onClick={() => setPane('audit-ledger')}>审计与账本</button>
      </div>
    </nav>
    <div className="settings-pane">
      {pane === 'appearance'
        ? <AppearancePane {...(controller === undefined ? {} : { controller })} {...(leaves === undefined ? {} : { leaves })} />
        : pane === 'profile'
          ? <ProfilePane account={account} />
          : pane === 'general'
            ? <ObservedGroupsPane heading="常规" groups={GENERAL_GROUPS}
              {...(settings === undefined ? {} : { settings })}
              {...(onNavigatePage === undefined ? {} : { onNavigatePage })}
              note="设置项与说明来自产品观察记录。本页只展示结构，不保存任何设置。" />
            : pane === 'mode'
              ? <ObservedGroupsPane heading="模式配置" groups={MODE_GROUPS}
                {...(settings === undefined ? {} : { settings })}
                {...(onNavigatePage === undefined ? {} : { onNavigatePage })}
                note="设置项与说明来自产品观察记录。本页只展示结构，不保存任何设置。" />
              : pane === 'task-monitor'
                ? <ObservedGroupsPane heading="任务监控" groups={TASK_MONITOR_GROUPS}
                  {...(settings === undefined ? {} : { settings })}
                  {...(onNavigatePage === undefined ? {} : { onNavigatePage })}
                  extraRows={[{ group: '进度与上下文', label: '任务回顾' }]}
                  note="设置项与说明来自产品观察记录。本页只展示结构，不保存任何设置。" />
                : pane === 'shortcuts'
                  ? <ShortcutsPane {...(settings === undefined ? {} : { settings })} />
                  : pane === 'models'
                    ? <ModelsPane
                        {...(credential === undefined ? {} : { credential })}
                        {...(modelRoutes === undefined ? {} : { modelRoutes })} />
                    : pane === 'voice'
                      ? <VoicePane {...(settings === undefined ? {} : { settings })} />
                      : pane === 'mobile'
                        ? <MobilePage onBack={() => setPane('appearance')} {...(settings === undefined ? {} : { settings })} />
                      : pane === 'audit-ledger'
                        ? <LedgerPane {...(domainStores === undefined ? {} : { domainStores })} {...(diagnostics === undefined ? {} : { diagnostics })} />
                      : pane === 'notifications'
                        ? <NotificationsPane />
                      : pane === 'enterprise-members'
                        ? <EnterprisePane id="members" />
                      : pane === 'enterprise-quota'
                        ? <EnterprisePane id="quota" />
                      : pane === 'enterprise-policy'
                        ? <EnterprisePane id="policy" />
                      : pane === 'enterprise-offboarding'
                        ? <EnterprisePane id="offboarding" />
                      : pane === 'diagnostics'
                        ? <DiagnosticsPane {...(diagnostics === undefined ? {} : { diagnostics })} {...(onNavigatePage === undefined ? {} : { onNavigatePage })} />
                        : extraPage !== undefined
                          ? <ObservedGroupsPane heading={extraPage.title} groups={extraPage.groups}
                            {...(settings === undefined ? {} : { settings })}
                            {...(onNavigatePage === undefined ? {} : { onNavigatePage })}
                            note={extraPage.note} />
                          : <VoicePane {...(settings === undefined ? {} : { settings })} />}
    </div>
  </div>
}

/** Frame 69. The three reminder switches exist today only as static copy (settings-observed); this
 *  pane names that instead of showing toggles that write nowhere. */
function NotificationsPane(): ReactNode {
  return <section className="settings-pane" aria-label="通知设置">
    <h1>通知</h1>
    <p className="workspace-note" role="status">
      轮次完成、权限请求、等待回答三类提醒尚未接通：本机没有通知投递通道，开关不会写任何配置。
    </p>
    <ul className="workspace-list" aria-label="通知项">
      <li className="matter-row partition-row"><div className="partition-row-main"><strong>轮次完成通知</strong><small>Agent 完成一轮后提醒</small></div><span className="control-item-badge">未接通</span></li>
      <li className="matter-row partition-row"><div className="partition-row-main"><strong>权限请求通知</strong><small>需要授权才能继续时提醒</small></div><span className="control-item-badge">未接通</span></li>
      <li className="matter-row partition-row"><div className="partition-row-main"><strong>等待回答通知</strong><small>Agent 等待你回答时提醒</small></div><span className="control-item-badge">未接通</span></li>
    </ul>
  </section>
}

/** Frame 79. Diagnostics already has a real read behind it (`readoutDiagnostics`); this pane
 *  surfaces those values and the route into the run monitor instead of inventing a copy action. */
function DiagnosticsPane({ diagnostics, onNavigatePage }: {
  readonly diagnostics?: DesktopReadoutDiagnostics
  readonly onNavigatePage?: (page: '扩展' | '工作区' | '运行模式') => void
}): ReactNode {
  return <section className="settings-pane" aria-label="帮助与诊断">
    <h1>帮助与诊断</h1>
    <ul className="workspace-list" aria-label="诊断读数">
      <li className="matter-row partition-row"><div className="partition-row-main"><strong>Harness 版本</strong><small>{diagnostics?.harnessVersion ?? '尚未读取'}</small></div></li>
      <li className="matter-row partition-row"><div className="partition-row-main"><strong>Profile 代次</strong><small>{diagnostics?.profileGeneration ?? '尚未读取'}</small></div></li>
      <li className="matter-row partition-row"><div className="partition-row-main"><strong>清单摘要</strong><small>{diagnostics?.manifestSha256Short ?? '尚未读取'}</small></div></li>
    </ul>
    {onNavigatePage === undefined ? null
      : <p className="workspace-note" role="status">
        <button type="button" className="text-button" aria-label="查看运行监控" onClick={() => onNavigatePage('运行模式')}>查看运行监控</button>
      </p>}
  </section>
}
