import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { DesktopInputPlugin, DesktopInputSelections, DesktopInputSkill } from './client.js'
import type { Page } from './desktop-home-content.js'
import { createDesktopEditDraft } from './edit-drafts.js'
import { createDesktopFileReference, listDesktopFileCandidates, useDesktopFileReference, type DesktopFileCandidate } from './files.js'
import { Icon } from './icons.js'
import { readSessionWindowBag } from './settings-view.js'

const contextItems = [
  { label: '目标', icon: 'bolt' }, { label: '计划', icon: 'file' },
  { label: '站点', icon: 'globe' }, { label: '工作区文件', icon: 'folder' },
  { label: '插件', icon: 'grid' }, { label: '技能', icon: 'bolt' },
] as const

/** ADR-0311: the observed file-candidates submenu state (O02.files.menu.open). */
type FilesMenuState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'read'; readonly entries: readonly DesktopFileCandidate[]; readonly truncated: boolean }
  | { readonly kind: 'refused'; readonly code: string }

export function ContextMenu({ notice, workspaceRoot, matterRef, inputSelections, navigate, onPickMode, onPickSite, onPickSkill, onPickPlugin, onInsertFileText, onRefreshState }: {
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

