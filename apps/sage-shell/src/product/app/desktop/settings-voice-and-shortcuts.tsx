import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './icons.js'
import { readLocalJsonMap } from './session-window-bag.js'
import type { SettingsController, SettingsControllerSnapshot } from './settings-controller.js'
import { SHORTCUT_GROUPS, VOICE_GROUPS } from './settings-observed.js'
import type { ShortcutBinding } from '../../../appservice/contracts.js'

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
export function ShortcutsPane({ settings }: { readonly settings?: SettingsController } = {}): ReactNode {
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  // R6: the controller's shortcuts family is the source of truth once it exists. The window-name
  // map stays only as the seam for display-only fakes (settings === undefined).
  const [customShortcuts, setCustomShortcuts] = useState<Record<string, string>>(() =>
    settings === undefined ? {} : readLocalJsonMap<string>('shortcuts'))
  const [saveNotice, setSaveNotice] = useState<string | null>(null)
  const [readKind, setReadKind] = useState<'pending' | 'read' | 'unavailable'>(settings === undefined ? 'unavailable' : 'pending')
  useEffect(() => {
    if (settings === undefined) return
    const unsubscribe = settings.subscribe((snapshot) => {
      setReadKind(snapshot.read.kind === 'read' ? 'read' : 'unavailable')
      if (snapshot.read.kind === 'read') {
        const saved: Record<string, string> = {}
        for (const binding of snapshot.read.value.shortcuts.bindings) saved[binding.command] = binding.keys
        setCustomShortcuts(saved)
      }
    })
    void settings.refresh()
    return unsubscribe
  }, [settings])
  const saveCustomShortcut = (label: string, shortcut: string): void => {
    const next = { ...customShortcuts, [label]: shortcut }
    setCustomShortcuts(next)
    if (settings === undefined) return
    if (settings.saveShortcuts === undefined) {
      // No persistence seam: write nothing and say so, rather than claim a device save.
      setSaveNotice('这个构建没有接线快捷键保存；改动只在当前窗口内有效。')
      return
    }
    const bindings: ShortcutBinding[] = Object.entries(next)
      .filter(([, keys]) => keys.trim() !== '')
      .map(([command, keys]) => ({ command, keys }))
    void settings.saveShortcuts(bindings).then((result) => {
      // A duplicate key combination is refused by the wire parser; name the cause, do not drop it.
      setSaveNotice(result.outcome === 'saved' ? '已保存到本机设置' : '保存未生效：同一按键不能绑定两个命令')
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
      {saveNotice !== null ? <p className="settings-observed-note" role="status">{saveNotice}</p> : null}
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
export function VoicePane({ settings }: { readonly settings?: SettingsController }): ReactNode {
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


