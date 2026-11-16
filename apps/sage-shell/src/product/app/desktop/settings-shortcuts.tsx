import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './icons.js'
import { readLocalJsonMap, writeLocalJsonMap } from './session-window-bag.js'
import type { SettingsController } from './settings-controller.js'
import { SHORTCUT_GROUPS } from './settings-observed.js'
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
        writeLocalJsonMap('shortcuts', saved)
      }
    })
    void settings.refresh()
    return unsubscribe
  }, [settings])
  const saveCustomShortcut = (label: string, shortcut: string): void => {
    const next = { ...customShortcuts, [label]: shortcut }
    setCustomShortcuts(next)
    writeLocalJsonMap('shortcuts', next)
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

