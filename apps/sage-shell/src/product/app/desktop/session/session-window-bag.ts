const WINDOW_SETTINGS_PREFIX = 'sage-settings-session:'
let observedSessionToggles: Record<string, boolean> = {}
let authoritativeGeneralToggles: Record<string, boolean> = {}
let shortcutSessionCustom: Record<string, string> = {}

const GENERAL_KEY_TO_LABEL: Readonly<Record<string, string>> = {
  qaAutoSkip: '问答面板静默跳过',
  promptSuggestions: '提示建议',
  keepReadingAnchor: '新消息保持在阅读起点',
  showToolCallCount: '显示工具调用次数',
  expandToolCalls: '默认展开工具调用',
  foldReplyProcess: '折叠回复过程',
  notifyPermissionRequest: '权限请求通知',
  notifyWaitingAnswer: '等待回答通知',
  showMenuBarIcon: '显示菜单栏图标',
}

export function hydrateSessionWindowBagFromGeneral(general: object): void {
  for (const [key, val] of Object.entries(general as Record<string, unknown>)) {
    const label = GENERAL_KEY_TO_LABEL[key]
    if (label !== undefined && typeof val === 'boolean') {
      authoritativeGeneralToggles[label] = val
    }
  }
}

export function readSessionWindowBag(): Record<string, unknown> {
  try {
    if (typeof window !== 'undefined' && typeof window.name === 'string' && window.name !== '') {
      const raw = window.name.startsWith(WINDOW_SETTINGS_PREFIX)
        ? window.name.slice(WINDOW_SETTINGS_PREFIX.length)
        : window.name
      const parsed: unknown = JSON.parse(raw)
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    }
  } catch {}
  return {}
}

export function writeSessionWindowBag(patch: Record<string, unknown>): void {
  try {
    if (typeof window !== 'undefined') {
      const prev = readSessionWindowBag()
      window.name = WINDOW_SETTINGS_PREFIX + JSON.stringify({ ...prev, ...patch })
    }
  } catch {}
}

function syncFromWindowName(): void {
  const parsed = readSessionWindowBag() as { observed?: Record<string, boolean>; shortcuts?: Record<string, string> }
  if (parsed.observed && typeof parsed.observed === 'object') observedSessionToggles = { ...parsed.observed, ...observedSessionToggles }
  if (parsed.shortcuts && typeof parsed.shortcuts === 'object') shortcutSessionCustom = { ...parsed.shortcuts, ...shortcutSessionCustom }
}

function flushToWindowName(): void {
  writeSessionWindowBag({ observed: observedSessionToggles, shortcuts: shortcutSessionCustom })
}

export function readPreferredSendShortcut(): 'Enter' | '⌘ Enter' {
  syncFromWindowName()
  const preferred = shortcutSessionCustom['发送任务'] ?? shortcutSessionCustom['发送消息']
  return preferred === '⌘ Enter' ? '⌘ Enter' : 'Enter'
}

export const GENERAL_TOGGLE_DEFAULTS: Readonly<Record<string, boolean>> = {
  '提示建议': true,
  '新消息保持在阅读起点': false,
  '显示工具调用次数': false,
  '默认展开工具调用': false,
  '折叠回复过程': true,
}

export function generalToggleValue(label: string): boolean | null {
  if (!Object.prototype.hasOwnProperty.call(GENERAL_TOGGLE_DEFAULTS, label)) return null
  syncFromWindowName()
  for (const [key, val] of Object.entries(observedSessionToggles)) {
    if (key.startsWith('常规:') && key.endsWith(`:${label}`)) return val
  }
  if (typeof authoritativeGeneralToggles[label] === 'boolean') {
    return authoritativeGeneralToggles[label]!
  }
  return GENERAL_TOGGLE_DEFAULTS[label]!
}

export function readGeneralToggle(label: string, defaultValue = true): boolean {
  syncFromWindowName()
  for (const [key, val] of Object.entries(observedSessionToggles)) {
    if (key.startsWith('常规:') && key.endsWith(`:${label}`)) return val
  }
  if (typeof authoritativeGeneralToggles[label] === 'boolean') {
    return authoritativeGeneralToggles[label]!
  }
  if (Object.prototype.hasOwnProperty.call(GENERAL_TOGGLE_DEFAULTS, label) && arguments.length < 2) {
    return GENERAL_TOGGLE_DEFAULTS[label]!
  }
  return defaultValue
}

export function readLocalJsonMap<T>(kind: 'observed' | 'shortcuts'): Record<string, T> {
  syncFromWindowName()
  return (kind === 'observed' ? { ...observedSessionToggles } : { ...shortcutSessionCustom }) as Record<string, T>
}

export function writeLocalJsonMap<T>(kind: 'observed' | 'shortcuts', map: Readonly<Record<string, T>>): void {
  if (kind === 'observed') {
    observedSessionToggles = { ...(map as Readonly<Record<string, boolean>>) }
  } else {
    shortcutSessionCustom = { ...(map as Readonly<Record<string, string>>) }
  }
  flushToWindowName()
}

const DRAFT_RECOVERY_KEY = 'sageDraftRecovery'
const UI_CHROME_RECOVERY_KEY = 'sageUiChromeRecovery'
const MAX_RECOVERY_DRAFTS = 20
const MAX_RECOVERY_DRAFT_CHARS = 16_384

export interface PersistedUiChromeState {
  readonly sidebarCollapsed?: boolean
  readonly rightRailClosed?: boolean
  readonly expandedSidebarGroups?: readonly string[]
}

/**
 * UX-W3-1: flush per-matter draft text on pagehide/beforeunload so a window reload or crash
 * recovery never drops in-progress edits. Consumed once on restore so stale drafts cannot leak
 * across clean resets. Zero localStorage usage.
 */
export function writeDraftRecoveryBag(drafts: ReadonlyMap<string, string>): void {
  const entries: Record<string, string> = {}
  let count = 0
  for (const [key, text] of drafts.entries()) {
    if (key === '' || text === '') continue
    if (count >= MAX_RECOVERY_DRAFTS) break
    entries[key] = text.length > MAX_RECOVERY_DRAFT_CHARS ? text.slice(0, MAX_RECOVERY_DRAFT_CHARS) : text
    count += 1
  }
  writeSessionWindowBag({ [DRAFT_RECOVERY_KEY]: count > 0 ? entries : null })
}

export function consumeDraftRecoveryBag(): Record<string, string> {
  const bag = readSessionWindowBag()
  const raw = bag[DRAFT_RECOVERY_KEY]
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const restored: Record<string, string> = {}
  let count = 0
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= MAX_RECOVERY_DRAFTS) break
    if (key !== '' && typeof value === 'string' && value !== '') {
      restored[key] = value.length > MAX_RECOVERY_DRAFT_CHARS ? value.slice(0, MAX_RECOVERY_DRAFT_CHARS) : value
      count += 1
    }
  }
  writeSessionWindowBag({ [DRAFT_RECOVERY_KEY]: null })
  return restored
}

export function writeUiChromeRecoveryBag(patch: PersistedUiChromeState): void {
  const prevRaw = readSessionWindowBag()[UI_CHROME_RECOVERY_KEY]
  const prev = prevRaw !== null && typeof prevRaw === 'object' && !Array.isArray(prevRaw)
    ? prevRaw as Record<string, unknown>
    : {}
  const next: Record<string, unknown> = { ...prev }
  if (typeof patch.sidebarCollapsed === 'boolean') next.sidebarCollapsed = patch.sidebarCollapsed
  if (typeof patch.rightRailClosed === 'boolean') next.rightRailClosed = patch.rightRailClosed
  if (Array.isArray(patch.expandedSidebarGroups)) {
    next.expandedSidebarGroups = patch.expandedSidebarGroups.filter((id): id is string => typeof id === 'string' && id !== '').slice(0, 64)
  }
  writeSessionWindowBag({ [UI_CHROME_RECOVERY_KEY]: next })
}

export function consumeUiChromeRecoveryField<K extends keyof PersistedUiChromeState>(key: K): PersistedUiChromeState[K] | undefined {
  const bag = readSessionWindowBag()
  const raw = bag[UI_CHROME_RECOVERY_KEY]
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const record = raw as Record<string, unknown>
  const value = record[key]
  if (value === undefined) return undefined
  const next = { ...record }
  delete next[key]
  writeSessionWindowBag({ [UI_CHROME_RECOVERY_KEY]: Object.keys(next).length > 0 ? next : null })
  if (key === 'sidebarCollapsed' || key === 'rightRailClosed') {
    return (typeof value === 'boolean' ? value : undefined) as PersistedUiChromeState[K] | undefined
  }
  if (key === 'expandedSidebarGroups' && Array.isArray(value)) {
    return value.filter((id): id is string => typeof id === 'string' && id !== '').slice(0, 64) as unknown as PersistedUiChromeState[K]
  }
  return undefined
}
