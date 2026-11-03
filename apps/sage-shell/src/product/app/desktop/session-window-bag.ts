const WINDOW_SETTINGS_PREFIX = 'sage-settings-session:'
let observedSessionToggles: Record<string, boolean> = {}
let shortcutSessionCustom: Record<string, string> = {}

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
  return shortcutSessionCustom['发送消息'] === '⌘ Enter' ? '⌘ Enter' : 'Enter'
}

export function readGeneralToggle(label: string, defaultValue = true): boolean {
  syncFromWindowName()
  for (const [key, val] of Object.entries(observedSessionToggles)) {
    if (key.startsWith('常规:') && key.endsWith(`:${label}`)) return val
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
