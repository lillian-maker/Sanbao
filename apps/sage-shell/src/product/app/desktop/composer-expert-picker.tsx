import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { EXPERT_REGISTRY, type ExpertRecord } from '../../expert-registry.generated.js'
import { fetchCustomExperts, type CustomExpertEntry } from './expert-directory.js'
import { Icon } from './icons.js'

function customToRecord(entry: CustomExpertEntry): ExpertRecord {
  return {
    id: entry.expertId,
    roleKind: 'AGT',
    group: entry.group,
    alias: entry.name,
    title: entry.role,
    mission: entry.duty,
    personality: entry.style,
    avatar: '',
    designStatus: 'design_only',
  }
}

/** Shared roster: built-in registry plus self-built experts, loaded lazily on first open. */
function useExpertRoster(active: boolean): { readonly experts: readonly ExpertRecord[]; readonly loading: boolean } {
  const [custom, setCustom] = useState<readonly CustomExpertEntry[] | null>(null)
  useEffect(() => {
    if (!active || custom !== null) return
    let cancelled = false
    void fetchCustomExperts().then((rows) => { if (!cancelled) setCustom(rows) }).catch(() => { if (!cancelled) setCustom([]) })
    return () => { cancelled = true }
  }, [active, custom])
  return useMemo(() => ({
    experts: [...EXPERT_REGISTRY.experts, ...(custom ?? []).map(customToRecord)],
    loading: active && custom === null,
  }), [active, custom])
}

function ExpertMenu({ current, experts, loading, query, setQuery, onPick, onClose, menuRef }: {
  readonly current: ExpertRecord | null | undefined
  readonly experts: readonly ExpertRecord[]
  readonly loading: boolean
  readonly query: string
  readonly setQuery: (q: string) => void
  readonly onPick: (expert: ExpertRecord | null) => void
  readonly onClose: () => void
  readonly menuRef: React.RefObject<HTMLDivElement | null>
}): ReactNode {
  const q = query.trim().toLocaleLowerCase()
  const rows = q === '' ? experts : experts.filter((expert) =>
    [expert.alias, expert.title, expert.id, expert.group ?? ''].some((value) => value.toLocaleLowerCase().includes(q)))
  const pick = (expert: ExpertRecord | null) => { onPick(expert); onClose() }
  return <div className="small-menu context-menu composer-expert-menu" role="menu" aria-label="选择主责专家" ref={menuRef}>
    <input className="context-files-search" aria-label="搜索专家" placeholder="搜索专家" value={query}
      onChange={(event) => setQuery(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown') { event.preventDefault(); menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus() }
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose() }
      }} />
    <button type="button" role="menuitem" aria-label="主责：Sage 助手（自动）" aria-checked={current === null || current === undefined}
      onClick={() => pick(null)}>
      <span className="composer-context-item"><Icon name="expert" size={14} />Sage 助手（自动）</span>
      {current === null || current === undefined ? <span aria-hidden="true">✓</span> : null}
    </button>
    {loading ? <p className="context-files-note" role="status">正在读取自建专家……</p> : null}
    {rows.length === 0 && !loading
      ? <p className="context-files-note" role="status">没有匹配的专家</p>
      : <div role="group" aria-label="专家列表">
        {rows.map((expert) => <button type="button" role="menuitem" key={expert.id}
          aria-label={`选择专家 ${expert.alias}`}
          aria-checked={current?.id === expert.id}
          onClick={() => pick(expert)}>
          <span className="composer-context-item"><Icon name="expert" size={14} />{expert.alias}
            <small className="composer-expert-title">{expert.title}</small></span>
          {current?.id === expert.id ? <span aria-hidden="true">✓</span> : null}
        </button>)}
      </div>}
    <p className="context-files-note">选择后，本会话后续消息将使用该专家预设；不修改已发送的消息。</p>
  </div>
}

function usePickerDismiss(open: boolean, close: () => void, rootRef: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) close()
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
}

function menuKeys(event: KeyboardEvent, menuRef: React.RefObject<HTMLDivElement | null>, close: () => void) {
  if (event.nativeEvent.isComposing) return
  if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return }
  if (event.key === 'ArrowLeft') { event.preventDefault(); event.stopPropagation(); close(); return }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
  const target = event.target as HTMLElement
  if (target.tagName === 'INPUT') return
  const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])
  if (!items.length) return
  event.preventDefault()
  const index = items.findIndex(item => item === document.activeElement)
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
    : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
  items[next]?.focus()
}

/** Toolbar chip 「专家」: opens the same roster the bindings row uses. */
export function ComposerExpertEntry({ current, onPick, open, onOpenChange }: {
  readonly current: ExpertRecord | null | undefined
  readonly onPick: (expert: ExpertRecord | null) => void
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
}): ReactNode {
  const [query, setQuery] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const { experts, loading } = useExpertRoster(open)
  const close = () => { onOpenChange(false); setQuery(''); opener.current?.focus() }
  usePickerDismiss(open, () => { onOpenChange(false); setQuery('') }, root)
  useEffect(() => { if (open) menu.current?.querySelector<HTMLElement>('input')?.focus() }, [open])
  return <div className="relative" ref={root} onKeyDown={open ? (event) => menuKeys(event, menu, close) : undefined}>
    <button type="button" className="composer-entry" aria-label="专家" aria-haspopup="menu" aria-expanded={open}
      aria-controls={open ? 'composer-expert-menu' : undefined} ref={opener}
      onClick={() => { if (open) close(); else { setQuery(''); onOpenChange(true) } }}>
      <Icon name="expert" size={14} />专家
    </button>
    {open && <div id="composer-expert-menu"><ExpertMenu current={current} experts={experts} loading={loading}
      query={query} setQuery={setQuery} onPick={onPick} onClose={close} menuRef={menu} /></div>}
  </div>
}

/** Bindings-row 「主责：X▾」: same roster, self-managed open state. */
export function ComposerExpertBinding({ current, onPick }: {
  readonly current: ExpertRecord | null | undefined
  readonly onPick: (expert: ExpertRecord | null) => void
}): ReactNode {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const { experts, loading } = useExpertRoster(open)
  const close = () => { setOpen(false); setQuery(''); opener.current?.focus() }
  usePickerDismiss(open, close, root)
  useEffect(() => { if (open) menu.current?.querySelector<HTMLElement>('input')?.focus() }, [open])
  const label = current === null || current === undefined ? 'Sage 助手（自动）' : current.alias
  return <div className="relative composer-binding-host" ref={root} onKeyDown={open ? (event) => menuKeys(event, menu, close) : undefined}>
    <button type="button" className="composer-binding" aria-label={`主责：${label}`} aria-haspopup="menu" aria-expanded={open}
      aria-controls={open ? 'composer-expert-binding-menu' : undefined} ref={opener}
      onClick={() => { if (open) close(); else { setQuery(''); setOpen(true) } }}>
      主责：{label}<Icon name="down" size={11} />
    </button>
    {open && <div id="composer-expert-binding-menu"><ExpertMenu current={current} experts={experts} loading={loading}
      query={query} setQuery={setQuery} onPick={onPick} onClose={close} menuRef={menu} /></div>}
  </div>
}
