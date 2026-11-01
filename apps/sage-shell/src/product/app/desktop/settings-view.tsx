import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

import { submitDesktopFeedback } from './governance.js'
import { Icon } from './icons.js'
import type { DesktopSettingsLeaf } from './client.js'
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
import type { SettingsController, SettingsControllerSnapshot } from './settings-controller.js'
import type { InstanceCredentialController } from './instance-credential.js'
import type { ModelRoutesController } from './model-routes.js'
import {
  GENERAL_GROUPS,
  MODE_GROUPS,
  SETTINGS_MISSING_PAGES,
  SHORTCUT_GROUPS,
  TASK_MONITOR_GROUPS,
  VOICE_GROUPS,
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
  if (snapshot.read.kind !== 'read') return '本机显示设置当前未核验。'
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
      <p>主题与密度在保存并完成权威回读后立即生效；其余六项仅保存，尚未接入产品显示。</p>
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
                {OPTION_LABELS[value] ?? value}
              </option>)}
            </select>
          </label>
        })}
        <button type="submit" disabled={unavailable || snapshot.saving}>保存到本设备</button>
      </fieldset>
    </form>
    <p role="status" aria-live="polite">{statusText(snapshot)}</p>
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

const GENERAL_ROW_KEY_MAP: Readonly<Record<string, keyof import('../../../appservice/contracts.js').GeneralSettingsValues>> = {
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

const WINDOW_SETTINGS_PREFIX = "sage-settings-session:"
let observedSessionToggles: Record<string, boolean> = {}
let shortcutSessionCustom: Record<string, string> = {}

export function readSessionWindowBag(): Record<string, unknown> {
  try {
    if (typeof window !== "undefined" && typeof window.name === "string" && window.name !== "") {
      const raw = window.name.startsWith(WINDOW_SETTINGS_PREFIX)
        ? window.name.slice(WINDOW_SETTINGS_PREFIX.length)
        : window.name
      const parsed: unknown = JSON.parse(raw)
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    }
  } catch {}
  return {}
}

export function writeSessionWindowBag(patch: Record<string, unknown>): void {
  try {
    if (typeof window !== "undefined") {
      const prev = readSessionWindowBag()
      window.name = WINDOW_SETTINGS_PREFIX + JSON.stringify({ ...prev, ...patch })
    }
  } catch {}
}

function syncFromWindowName(): void {
  const parsed = readSessionWindowBag() as { observed?: Record<string, boolean>; shortcuts?: Record<string, string> }
  if (parsed.observed && typeof parsed.observed === "object") observedSessionToggles = { ...parsed.observed, ...observedSessionToggles }
  if (parsed.shortcuts && typeof parsed.shortcuts === "object") shortcutSessionCustom = { ...parsed.shortcuts, ...shortcutSessionCustom }
}

function flushToWindowName(): void {
  writeSessionWindowBag({ observed: observedSessionToggles, shortcuts: shortcutSessionCustom })
}

export function readPreferredSendShortcut(): 'Enter' | '⌘ Enter' {
  syncFromWindowName()
  return shortcutSessionCustom['发送消息'] === '⌘ Enter' ? '⌘ Enter' : 'Enter'
}

export function readGeneralToggle(label: string, defaultValue = true): boolean {
  syncFromWindowName()
  for (const [key, val] of Object.entries(observedSessionToggles)) {
    if (key.startsWith('常规:') && key.endsWith(`:${label}`)) return val
  }
  return defaultValue
}

function readLocalJsonMap<T>(kind: 'observed' | 'shortcuts'): Record<string, T> {
  syncFromWindowName()
  return (kind === 'observed' ? { ...observedSessionToggles } : { ...shortcutSessionCustom }) as Record<string, T>
}

function writeLocalJsonMap<T>(kind: 'observed' | 'shortcuts', map: Readonly<Record<string, T>>): void {
  if (kind === 'observed') {
    observedSessionToggles = { ...(map as Readonly<Record<string, boolean>>) }
  } else {
    shortcutSessionCustom = { ...(map as Readonly<Record<string, string>>) }
  }
  flushToWindowName()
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
  useEffect(() => {
    if (settings === undefined) return
    const unsubscribe = settings.subscribe((snapshot) => {
      if (snapshot.read.kind === 'read') {
        setReadKind('read')
        setRouteGeneral({ ...snapshot.read.value.general })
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
      void submitDesktopFeedback({ text: `sage-persist:rules:开关状态 ${ JSON.stringify(next) }` })
      return next
    })
  }
  const copy = settings === undefined
    ? note
    : readKind === 'pending'
      ? '设置项与说明来自产品观察记录。正在读取本机设置…'
      : readKind === 'read'
        ? '设置项与说明来自产品观察记录。本机设置已读取，可在下方直接切换本设备开关。'
        : '设置项与说明来自产品观察记录。本机设置读取不可用。'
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
          const generalKey = heading === '常规' ? GENERAL_ROW_KEY_MAP[row.label] : undefined
          const routeVal = generalKey !== undefined ? routeGeneral[generalKey] : undefined
          const enabled = localToggles[rowId] ?? (typeof routeVal === 'boolean' ? routeVal : false)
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
            {settings !== undefined && !isJumpExtension && !isJumpArchive
              ? <button type="button" role="switch"
                className={`switch-pill${enabled ? ' active' : ''}`}
                aria-label={`切换 ${group.group} ${row.label}`}
                aria-checked={enabled}
                onClick={() => toggleRow(rowId, enabled)} />
              : null}
            <span className="settings-observed-state">
              {settings === undefined
                ? '未接线'
                : (isJumpExtension || isJumpArchive) && onNavigatePage !== undefined
                  ? '已接通'
                  : enabled ? '已启用 · 本机保存' : '已关闭 · 本机保存'}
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

function formatKeyCombo(event: React.KeyboardEvent): string | null {
  if (['Meta', 'Control', 'Alt', 'Shift'].includes(event.key)) return null
  const parts: string[] = []
  if (event.metaKey) parts.push('⌘')
  if (event.ctrlKey) parts.push('Ctrl')
  if (event.altKey) parts.push('Option')
  if (event.shiftKey) parts.push('Shift')
  if (parts.length === 0) return null
  const key = event.key.length === 1 ? event.key.toUpperCase() : event.key
  parts.push(key)
  return parts.join(' + ')
}

/** R17-C: the observed shortcut-edit modal shell (QB18-04 / QB19-02). When `writable` is false
 *  (display-only consumers), recording and saving stay disabled with the honest note; when
 *  `writable` is true, key combinations can be recorded and saved. */
function ShortcutEditModal({ title, onClose, writable = false, initialShortcut = '', onSave }: {
  readonly title: string
  readonly onClose: () => void
  readonly writable?: boolean
  readonly initialShortcut?: string
  readonly onSave?: (shortcut: string) => void
}): ReactNode {
  const [recording, setRecording] = useState(false)
  const [draft, setDraft] = useState(initialShortcut)
  return <div className="settings-modal-backdrop" role="presentation"
    onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); return }
      if (!writable) return
      const combo = formatKeyCombo(event)
      if (combo !== null) {
        event.preventDefault()
        event.stopPropagation()
        setDraft(combo)
        setRecording(false)
      }
    }}>
    <div className="settings-modal" role="dialog" aria-modal="true" aria-label={title}>
      <h3>{title}</h3>
      <p>按下包含 ⌘/Ctrl、⌃ 或 Option/Alt 的新组合键。Escape 可取消修改。</p>
      <button type="button" className="text-button" disabled={!writable} aria-label="按下新快捷键"
        onClick={() => setRecording(true)}>
        {!writable ? '按下新快捷键' : recording ? '请直接按下组合键…' : (draft !== '' ? `当前录制：${draft}` : '按下新快捷键')}
      </button>
      <p className="settings-observed-note">
        {writable
          ? (draft !== '' ? `待保存组合键：${draft}` : '点击上方按钮或直接按下包含修饰键的组合键即可录制。')
          : '录制与保存未接线：本机不录制、不保存任何快捷键。'}
      </p>
      <div className="settings-modal-actions">
        <button type="button" className="text-button" aria-label="取消修改" onClick={onClose}>取消</button>
        <button type="button" className="text-button" disabled={!writable || draft.trim() === ''} aria-label="保存快捷键"
          onClick={() => { if (writable && draft.trim() !== '') { onSave?.(draft.trim()); onClose() } }}>保存快捷键</button>
      </div>
    </div>
  </div>
}

const SEND_SHORTCUT_OPTIONS = ['Enter', '⌘ Enter'] as const

function SendShortcutSelect({ value = 'Enter', onChange }: {
  readonly value?: string
  readonly onChange?: (next: string) => void
} = {}): ReactNode {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const current = SEND_SHORTCUT_OPTIONS.includes(value as typeof SEND_SHORTCUT_OPTIONS[number]) ? value : 'Enter'
  const close = (restore = true): void => {
    setOpen(false)
    if (restore) trigger.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent): void => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  const keys = (event: React.KeyboardEvent): void => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); return }
    if (event.key === 'Tab') { close(false); return }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const options = Array.from(list.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? [])
    if (options.length === 0) return
    const index = options.indexOf(document.activeElement as HTMLButtonElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
      : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
    options[next]?.focus()
  }
  return <div ref={root} className="settings-shortcuts-send">
    <button ref={trigger} id="settings-shortcuts-send-trigger" type="button" role="combobox"
      aria-label="发送消息" aria-expanded={open} aria-haspopup="listbox"
      aria-controls={open ? 'settings-shortcuts-send-options' : undefined}
      className="settings-basic-select"
      onClick={() => { if (open) close(true); else setOpen(true) }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return
        if (open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); return }
        if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); setOpen(true) }
      }}>
      <span>{current}</span><Icon name="down" size={12} />
    </button>
    {open ? <div ref={list} id="settings-shortcuts-send-options" role="listbox" aria-label="发送消息快捷键"
      data-focus-return="settings-shortcuts-send-trigger" className="settings-shortcuts-send-menu" onKeyDown={keys}>
      {SEND_SHORTCUT_OPTIONS.map((option) => <button type="button" role="option"
        aria-selected={option === current} tabIndex={option === current ? 0 : -1} key={option}
        onClick={() => { onChange?.(option); close(true) }}>
        <span>{option}</span>{option === current ? <span aria-hidden="true">✓</span> : null}
      </button>)}
    </div> : null}
  </div>
}

/** R17-C: the 快捷键 page — the 5 observed groups / 16 commands plus the REAL local search
 *  (QB18-01/02: filter over command or description; the no-match copy and clear are the
 *  observed interaction). When `settings` is supplied, custom shortcuts and the send shortcut
 *  persist locally on this device. */
function ShortcutsPane({ settings }: { readonly settings?: SettingsController } = {}): ReactNode {
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [customShortcuts, setCustomShortcuts] = useState<Record<string, string>>(() =>
    settings === undefined ? {} : readLocalJsonMap<string>('shortcuts'))
  const [readKind, setReadKind] = useState<'pending' | 'read' | 'unavailable'>(settings === undefined ? 'unavailable' : 'pending')
  useEffect(() => {
    if (settings === undefined) return
    const unsubscribe = settings.subscribe((snapshot) => {
      setReadKind(snapshot.read.kind === 'read' ? 'read' : 'unavailable')
    })
    void settings.refresh()
    return unsubscribe
  }, [settings])
  const saveCustomShortcut = (label: string, shortcut: string): void => {
    setCustomShortcuts((prev) => {
      const next = { ...prev, [label]: shortcut }
      writeLocalJsonMap('shortcuts', next)
      return next
    })
  }
  const headerNote = settings === undefined
    ? '搜索并查看内置命令的快捷键。本机尚未接入录制与保存。'
    : readKind === 'pending'
      ? '搜索并查看内置命令的快捷键。正在读取本机设置…'
      : readKind === 'read'
        ? '搜索并查看内置命令的快捷键。本机设置已读取，修改后保存在本设备。'
        : '搜索并查看内置命令的快捷键。本机设置读取不可用。'
  const q = query.trim()
  const total = SHORTCUT_GROUPS.reduce((count, group) => count + group.rows.length, 0)
  const customCount = Object.keys(customShortcuts).filter((k) => k !== '发送消息' && customShortcuts[k]).length
  const groups = SHORTCUT_GROUPS
    .map((group) => ({ group: group.group, icon: group.icon, rows: group.rows.filter((row) => row.label.includes(q) || row.note.includes(q)) }))
    .filter((group) => group.rows.length > 0)
  return <section className="settings-observed" aria-label="快捷键">
    <header>
      <h2>快捷键</h2>
      <p>{headerNote}</p>
    </header>
    <section className="settings-observed-group" aria-label="应用快捷键">
      <h3>应用快捷键</h3>
      <p className="settings-observed-note">
        {settings === undefined
          ? `共 ${total} 条观测命令，0 个已自定义（本机未接线）。`
          : `共 ${total} 条观测命令，${customCount} 个已自定义（本机保存）。`}
      </p>
      <label className="settings-search">
        <span>搜索快捷键</span>
        <input type="search" value={query} aria-label="搜索快捷键" placeholder="搜索命令、说明或组合键"
          onChange={event => setQuery(event.currentTarget.value)} />
      </label>
      {groups.length === 0
        ? <p className="settings-nav-empty">没有找到包含“{q}”的命令、说明或组合键。
          <button type="button" className="text-button" aria-label="清空搜索" onClick={() => setQuery('')}>清空搜索</button></p>
        : null}
    </section>
    {groups.map((group) => <section className="settings-observed-group" key={group.group} aria-label={group.group}>
      <h3>{group.group}</h3>
      <ul>
        {group.rows.map((row) => {
          const custom = customShortcuts[row.label]
          return <li className="settings-observed-row" key={row.label}>
            <span className="settings-row-tile" aria-hidden="true"><Icon name={group.icon} size={14} /></span>
            <span className="settings-row-text">
              <strong>{row.label}</strong>
              <small>{row.note}</small>
            </span>
            {row.label === '发送消息'
              ? <SendShortcutSelect
                value={customShortcuts['发送消息'] ?? 'Enter'}
                onChange={(opt) => { if (settings !== undefined) saveCustomShortcut('发送消息', opt) }} />
              : <button type="button" className="text-button" aria-label={`修改 ${row.label} 快捷键`}
                onClick={() => setEditing(row.label)}>{custom ? `快捷键：${custom}` : '修改快捷键'}</button>}
            <span className="settings-observed-state">
              {settings === undefined ? '未接线' : '本机保存'}
            </span>
          </li>
        })}
      </ul>
    </section>)}
    {editing !== null
      ? <ShortcutEditModal
        title={`修改“${editing}”快捷键`}
        writable={settings !== undefined}
        initialShortcut={customShortcuts[editing] ?? ''}
        onSave={(shortcut) => saveCustomShortcut(editing, shortcut)}
        onClose={() => setEditing(null)} />
      : null}
  </section>
}

const VOICE_SELECT_MENUS = {
  'input-device': {
    label: '输入设备',
    defaultDisplay: '自动',
    options: ['自动', 'Default - MacBook Pro麦克风 (Built-in)', 'MacBook Pro麦克风 (Built-in)'],
  },
  tone: {
    label: '播报音色',
    defaultDisplay: 'Amy',
    options: ['Amy', 'Siqi Liu （刘思齐）', 'Evan', 'Anna Su', 'Anna', 'Lily', 'Lufeng'],
  },
  speed: {
    label: '播报速度',
    defaultDisplay: '正常',
    options: ['慢速', '正常', '快速'],
  },
  duration: {
    label: '录音纪要最长时长',
    defaultDisplay: '5 分钟',
    options: ['5 分钟', '7 分钟', '10 分钟'],
  },
} as const

type VoiceSelectPanel = keyof typeof VOICE_SELECT_MENUS

const SPEED_FROM_STORE: Readonly<Record<'slow' | 'normal' | 'fast', string>> = {
  slow: '慢速',
  normal: '正常',
  fast: '快速',
}
const SPEED_TO_STORE: Readonly<Record<string, 'slow' | 'normal' | 'fast'>> = {
  '慢速': 'slow',
  '正常': 'normal',
  '快速': 'fast',
}

function voiceSelectDisplayValue(panel: VoiceSelectPanel, snapshot: SettingsControllerSnapshot | null): string {
  const meta = VOICE_SELECT_MENUS[panel]
  if (snapshot?.read.kind !== 'read') return meta.defaultDisplay
  const val = snapshot.read.value
  if (panel === 'input-device') {
    const raw = val.inputDevice
    return raw === undefined || raw === 'auto' ? '自动' : raw
  }
  if (panel === 'tone') {
    const raw = val.speakVoice
    return raw === undefined || raw === 'default' ? 'Amy' : raw
  }
  if (panel === 'speed') {
    const raw = val.speakSpeed
    return raw === undefined ? '正常' : (SPEED_FROM_STORE[raw] ?? '正常')
  }
  const raw = val.recordingMaxMinutes
  return raw === 7 ? '7 分钟' : raw === 10 ? '10 分钟' : '5 分钟'
}

function VoiceSelect({ panel, open, onToggle, onClose, displayValue, onPick, disabled }: {
  readonly panel: VoiceSelectPanel
  readonly open: boolean
  readonly onToggle: () => void
  readonly onClose: () => void
  readonly displayValue: string
  readonly onPick: (option: string) => void
  readonly disabled: boolean
}): ReactNode {
  const data = VOICE_SELECT_MENUS[panel]
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const triggerId = `voice-${panel}-trigger`
  const menuId = `voice-${panel}-options`
  const close = (restore = true): void => {
    onClose()
    if (restore) trigger.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent): void => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) onClose()
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open, onClose])
  const keys = (event: React.KeyboardEvent): void => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); return }
    if (event.key === 'Tab') { close(false); return }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const options = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? [])
    if (options.length === 0) return
    const index = options.indexOf(document.activeElement as HTMLButtonElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
      : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
    options[next]?.focus()
  }
  return <div className="settings-voice-select" ref={root}>
    <button type="button" ref={trigger} id={triggerId} role="combobox" aria-label={data.label}
      aria-expanded={open} aria-haspopup="listbox" aria-controls={open ? menuId : undefined}
      className="settings-basic-select" disabled={disabled}
      onClick={() => { if (open) close(true); else onToggle() }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return
        if (open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); return }
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) { event.preventDefault(); onToggle() }
      }}>
      <span>{displayValue}</span><Icon name="down" size={12} />
    </button>
    {open ? <div ref={menu} id={menuId}
      className={`settings-voice-options${panel === 'duration' ? ' settings-voice-options-up' : ''}${panel === 'input-device' ? ' settings-voice-device-options' : ''}`}
      role="listbox" aria-label={data.label} data-focus-return={triggerId} onKeyDown={keys}>
      {data.options.map((option) => <button type="button" key={option} role="option"
        aria-selected={option === displayValue} tabIndex={option === displayValue ? 0 : -1}
        onClick={() => { onPick(option); close(true) }}>
        <span>{option}</span>{option === displayValue ? <span aria-hidden="true">✓</span> : null}
      </button>)}
    </div> : null}
  </div>
}

const VOICE_ROW_PANEL: Readonly<Record<string, VoiceSelectPanel>> = {
  '输入设备': 'input-device',
  '播报音色': 'tone',
  '播报速度': 'speed',
  '录音纪要最长时长': 'duration',
}

type VoiceBooleanKey =
  | 'dictationEnabled'
  | 'dictationPolish'
  | 'dictationVoiceprint'
  | 'dictationAutoSend'
  | 'realtimeVoiceprint'
  | 'screenContext'

function voiceBoolKeyFor(group: string, label: string): VoiceBooleanKey | undefined {
  if (group === '语音输入') {
    if (label === '语音输入') return 'dictationEnabled'
    if (label === '语音识别润色') return 'dictationPolish'
    if (label === '声纹识别') return 'dictationVoiceprint'
    if (label === '自动发送') return 'dictationAutoSend'
  }
  if (group === '实时语音') {
    if (label === '声纹识别') return 'realtimeVoiceprint'
    if (label === '屏幕上下文') return 'screenContext'
  }
  return undefined
}

/** R17-C / wave voice: the 语音 page — the 4 observed groups / 13 rows. With the settings
 *  controller supplied, all 12 keys of the voice family (4 selects, 6 boolean switches, the
 *  realtime shortcut modal, and the correctionWords draft + chip removal) read and save through
 *  GET/POST /.sage/settings; without it the pane stays a display-only shell. */
function VoicePane({ settings }: { readonly settings?: SettingsController }): ReactNode {
  const [editing, setEditing] = useState(false)
  const [openMenu, setOpenMenu] = useState<VoiceSelectPanel | null>(null)
  const [draft, setDraft] = useState('')
  const [snapshot, setSnapshot] = useState<SettingsControllerSnapshot | null>(settings?.snapshot() ?? null)
  const [notice, setNotice] = useState<string | null>(null)
  useEffect(() => {
    if (settings === undefined) return
    const unsubscribe = settings.subscribe(setSnapshot)
    void settings.refresh()
    return unsubscribe
  }, [settings])
  // `correctionWords` is a WHOLE-LIST replacement key on the save side, so adding a word means
  // sending the complete new list. Building that list on an unread family would send "one word"
  // and silently delete every word the user had — the read failure would become data loss on the
  // very next add. So a word may only be added from a list that was actually read.
  const voiceVal = snapshot?.read.kind === 'read' ? snapshot.read.value : null
  const words = voiceVal !== null ? voiceVal.correctionWords : null
  const saving = snapshot?.saving ?? false
  const wordsReadable = words !== null
  const canAdd = settings !== undefined && draft.trim() !== '' && !saving && wordsReadable
  const add = (): void => {
    if (settings === undefined || !canAdd || words === null) return
    const word = draft.trim()
    setNotice(null)
    void settings.save({ correctionWords: [...words, word] }).then((result) => {
      if (result.outcome === 'saved') {
        setDraft('')
        setNotice('已保存到本机设置')
      } else {
        setNotice('保存未生效，请稍后再试')
      }
    })
  }
  const removeWord = (target: string): void => {
    if (settings === undefined || saving || words === null) return
    setNotice(null)
    void settings.save({ correctionWords: words.filter((w) => w !== target) }).then((result) => {
      setNotice(result.outcome === 'saved' ? '已保存到本机设置' : '保存未生效，请稍后再试')
    })
  }
  const toggleVoiceBool = (key: VoiceBooleanKey, next: boolean): void => {
    if (settings === undefined || saving || !wordsReadable) return
    setNotice(null)
    void settings.save({ [key]: next }).then((result) => {
      setNotice(result.outcome === 'saved' ? '已保存到本机设置' : '保存未生效，请稍后再试')
    })
  }
  const saveRealtimeShortcut = (shortcut: string): void => {
    if (settings === undefined || saving || !wordsReadable) return
    setNotice(null)
    void settings.save({ realtimeShortcut: shortcut }).then((result) => {
      setNotice(result.outcome === 'saved' ? '已保存到本机设置' : '保存未生效，请稍后再试')
    })
  }
  const pickVoiceOption = (panel: VoiceSelectPanel, option: string): void => {
    if (settings === undefined || saving || !wordsReadable) return
    setNotice(null)
    const patch = panel === 'input-device'
      ? { inputDevice: option === '自动' ? 'auto' : option }
      : panel === 'tone'
        ? { speakVoice: option }
        : panel === 'speed'
          ? { speakSpeed: SPEED_TO_STORE[option] ?? 'normal' }
          : { recordingMaxMinutes: option === '7 分钟' ? 7 : option === '10 分钟' ? 10 : 5 }
    void settings.save(patch).then((result) => {
      setNotice(result.outcome === 'saved' ? '已保存到本机设置' : '保存未生效，请稍后再试')
    })
  }
  const realtimeShortcutValue = voiceVal?.realtimeShortcut ?? ''
  return <section className="settings-observed" aria-label="语音">
    <header>
      <h2>语音</h2>
      <p>{settings === undefined
        ? '语音输入与实时语音设置。本机尚未接入录音与偏好保存。'
        : '语音输入与实时语音设置。录音尚未接入；常用词草稿由本机设置保存。'}</p>
    </header>
    {VOICE_GROUPS.map((group) => <section className="settings-observed-group" key={group.group} aria-label={group.group}>
      <h3 className="settings-group-label">{group.group}</h3>
      <ul>
        {group.rows.map((row) => {
          const selectPanel = VOICE_ROW_PANEL[row.label]
          const boolKey = voiceBoolKeyFor(group.group, row.label)
          const boolChecked = boolKey !== undefined && voiceVal !== null ? Boolean(voiceVal[boolKey]) : false
          const isHistoryRow = row.label === '暂无语音输入历史'
          const savedRow = settings !== undefined && (
            row.label === '常用词纠正'
            || row.label === '实时语音快捷键'
            || selectPanel !== undefined
            || boolKey !== undefined
          )
          return <li className="settings-observed-row" key={row.label}>
            <span className="settings-row-tile" aria-hidden="true"><Icon name={group.icon} size={14} /></span>
            <span className="settings-row-text">
              <strong>{row.label}</strong>
              <small>{row.note}</small>
              {row.label === '常用词纠正' && settings !== undefined && words !== null && words.length > 0
                ? <span className="settings-word-chips" aria-label="已保存常用词">
                  {words.map((word) => <span key={word} className="settings-word-chip">
                    <span>{word}</span>
                    <button type="button" className="text-button" disabled={saving}
                      aria-label={`移除词汇 ${word}`} onClick={() => removeWord(word)}>×</button>
                  </span>)}
                </span>
                : null}
            </span>
            {selectPanel !== undefined
              ? <VoiceSelect
                panel={selectPanel}
                open={openMenu === selectPanel}
                onToggle={() => setOpenMenu((current) => current === selectPanel ? null : selectPanel)}
                onClose={() => setOpenMenu(null)}
                displayValue={voiceSelectDisplayValue(selectPanel, snapshot)}
                onPick={(option) => pickVoiceOption(selectPanel, option)}
                disabled={saving} />
              : null}
            {boolKey !== undefined && settings !== undefined
              ? <button type="button" role="switch"
                className={`switch-pill${boolChecked ? ' active' : ''}`}
                aria-label={`切换 ${group.group} ${row.label}`}
                aria-checked={boolChecked}
                disabled={saving || !wordsReadable}
                onClick={() => toggleVoiceBool(boolKey, !boolChecked)} />
              : null}
            {row.label === '实时语音快捷键'
              ? <button type="button" className="text-button" aria-label="修改 实时语音快捷键 快捷键"
                onClick={() => setEditing(true)}>
                {settings !== undefined && realtimeShortcutValue !== '' ? `快捷键：${realtimeShortcutValue}` : '修改快捷键'}
              </button>
              : null}
            {row.label === '常用词纠正'
              ? <label className="settings-inline-input">
                <input type="text" value={draft} aria-label="添加词汇" placeholder="添加词汇"
                  onChange={event => setDraft(event.currentTarget.value)} />
                <button type="button" className="text-button" disabled={!canAdd} aria-label="添加词汇按钮" onClick={add}>添加</button>
              </label>
              : null}
            <span className="settings-observed-state">
              {savedRow ? '本机保存' : (settings !== undefined && isHistoryRow ? '暂无记录' : '未接线')}
            </span>
          </li>
        })}
      </ul>
    </section>)}
    {notice !== null ? <p role="status" className="settings-observed-note">{notice}</p> : null}
    {editing
      ? <ShortcutEditModal
        title={'修改“实时语音快捷键”快捷键'}
        writable={settings !== undefined && wordsReadable && !saving}
        initialShortcut={realtimeShortcutValue}
        onSave={saveRealtimeShortcut}
        onClose={() => setEditing(false)} />
      : null}
  </section>
}


type SettingsPane =
  | 'appearance' | 'profile' | 'general' | 'mode' | 'task-monitor' | 'shortcuts' | 'voice' | 'models'
  | 'pet' | 'memory' | 'import'
  | 'extensions' | 'hooks' | 'computer-control' | 'mobile'
  | 'git' | 'worktrees' | 'workspace-index' | 'connections' | 'security'
  | 'archived-tasks'
  | 'experiments' | 'network' | 'playground'

export type { SettingsPane }

type SettingsNavGroup = '个人' | '集成' | '编码' | '归档管理' | '其他'

const PANES: readonly { readonly pane: SettingsPane, readonly label: string, readonly group: SettingsNavGroup }[] = [
  { pane: 'profile', label: '个人资料', group: '个人' },
  { pane: 'general', label: '常规', group: '个人' },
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
]

const NAV_GROUPS: readonly SettingsNavGroup[] = ['个人', '集成', '编码', '归档管理', '其他']

/** R17-A (wave 1, QDR.P06): the settings surface — the observed navigation (返回应用 / 搜索设置 /
 *  24 个分组导航项) over the reproduced pages. The default pane stays 外观与显示 so every existing
 *  appearance acceptance (walkthrough / DMG-06 / specs) keeps its landing state. */
export function DesktopSettingsView({ controller, credential, modelRoutes, leaves, account, settings, onBack, onNavigatePage, initialPane }: DesktopSettingsViewProps): ReactNode {
  const [pane, setPane] = useState<SettingsPane>('appearance')
  // Deep-link: a caller (ModelSelector → 前往模型设置) may name the opening pane; ordinary
  // navigation keeps landing on 外观与显示 because it never passes the prop.
  useEffect(() => { if (initialPane !== undefined) setPane(initialPane) }, [initialPane])
  const [query, setQuery] = useState('')
  const visible = PANES.filter((entry) => entry.label.includes(query.trim()))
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
                        : extraPage !== undefined
                          ? <ObservedGroupsPane heading={extraPage.title} groups={extraPage.groups}
                            {...(settings === undefined ? {} : { settings })}
                            {...(onNavigatePage === undefined ? {} : { onNavigatePage })}
                            note={extraPage.note} />
                          : <VoicePane {...(settings === undefined ? {} : { settings })} />}
    </div>
  </div>
}
