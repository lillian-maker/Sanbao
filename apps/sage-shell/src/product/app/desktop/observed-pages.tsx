import { AutomationForm, BUILTIN_AUTOMATION_TEMPLATES } from './automation-form.js'
import { submitDesktopFeedback } from './governance.js'
/**
 * 观测页面的壳：站点、知识库、Repo Wiki、自动化，以及创建知识库对话框。
 *
 * 为什么单独成文件：这些页面与 DesktopPage 的组合根无关，各自只在路由选择处被引用一次；
 * 它们的变化原因是「源产品的某一页长什么样」，不是「壳如何装配页面」。混在同一个 2500 行
 * 文件里时，改一页的观察形状要在装配代码里翻找。
 */
import { useRef, useState, type ReactNode } from 'react'

import { Icon } from './icons.js'
import { createDesktopKnowledgeBase, type DesktopReadoutKnowledge, type DesktopSiteTemplates } from './client.js'
import { readDesktopKnowledgeBase, type DesktopKnowledgeBaseDetail, type DesktopKnowledgeEntry } from './lifecycle-actions.js'
import { buildCrossBorderLoopSchedule } from './overseas-commerce-engine.js'

function notWiredNote(slot: DesktopReadoutKnowledge | undefined, fallbackReason: string): ReactNode {
  if (slot !== undefined && slot.state === 'read') return null
  const reason = slot !== undefined && slot.state === 'unavailable' ? slot.reason : fallbackReason
  return <div className="empty-card"><p className="page-note" role="status">{`知识库服务未接通（${reason}）`}</p></div>
}

/** T09 knowledge list: `read` renders the real local bases; an empty index is its own honest
 *  phrase, not the unavailable note. `unavailable` keeps the named reason and zero rows. */
function knowledgeBasesView(
  slot: DesktopReadoutKnowledge | undefined,
  options: {
    readonly query: string
    readonly filter: string
    readonly workspaces: readonly KnowledgeWorkspaceOption[]
    readonly layout: '卡片' | '列表'
    /** R8: the whole row opens the base's own page; the row's action buttons do not. */
    readonly onOpenBase: (baseId: string) => void
    readonly onUseKnowledgeBase?: (base: { readonly name: string; readonly path: string; readonly notes?: readonly string[] }) => void
    readonly onAppendDiskCard?: (baseId: string, baseName: string) => void
  },
): ReactNode {
  if (slot === undefined || slot.state === 'unavailable') return notWiredNote(slot, 'knowledge-store-unavailable')
  if (slot.bases.length === 0) {
    return <div className="empty-card"><p className="page-note" role="status">暂无知识库</p></div>
  }
  const selectedWorkspaceId = options.filter === '全部工作区'
    ? null
    : options.workspaces.find((workspace) => workspace.title === options.filter)?.workspaceId ?? options.filter
  const workspaceFiltered = selectedWorkspaceId === null
    ? slot.bases
    : slot.bases.filter((base) => base.scope === 'user' || base.workspaceRefs.includes(selectedWorkspaceId))
  const needle = options.query.trim().toLowerCase()
  const visibleBases = needle === ''
    ? workspaceFiltered
    : workspaceFiltered.filter((base) => base.name.toLowerCase().includes(needle) || base.path.toLowerCase().includes(needle))
  if (visibleBases.length === 0) {
    return <div className="empty-card"><p className="page-note" role="status">{needle !== '' && workspaceFiltered.length > 0 ? '没有匹配的知识库' : '当前筛选下没有知识库'}</p></div>
  }
  return <ul className="knowledge-bases" aria-label="知识库列表" data-layout={options.layout}>
    {visibleBases.map((base) => (
      <li className="knowledge-base-row" key={base.baseId} data-knowledge-base-id={base.baseId}
        onClick={() => options.onOpenBase(base.baseId)}>
        <button type="button" className="knowledge-base-open" aria-label={`打开知识库 ${base.name}`}>
          <strong className="knowledge-base-name">{base.name}</strong>
          <span className="knowledge-base-path">{base.path}</span>
          <small className="control-item-badge">{String(base.documentCount)} 篇文档</small>
        </button>
        {options.onAppendDiskCard !== undefined
          ? <button type="button" className="text-button" aria-label={`沉淀知识卡片 ${base.name}`}
            onClick={(event) => { event.stopPropagation(); options.onAppendDiskCard!(base.baseId, base.name) }}>+沉淀卡片</button>
          : null}
        {options.onUseKnowledgeBase !== undefined
          ? <button type="button" className="text-button" aria-label={`带入知识库 ${base.name}`}
            onClick={(event) => { event.stopPropagation(); options.onUseKnowledgeBase!({ name: base.name, path: base.path, notes: [`已落盘文档数：${String(base.documentCount)}`] }) }}>带入会话</button>
          : null}
      </li>
    ))}
  </ul>
}

const KNOWLEDGE_SUMMARY_CHARS = 120

/** R8: each entry's own text is the only summary that exists — it is the head of the entry, never
 *  a generated blurb. */
function knowledgeEntrySummary(entry: DesktopKnowledgeEntry): string {
  const text = entry.content.trim()
  if (text === '') return '（本条没有正文）'
  return text.length > KNOWLEDGE_SUMMARY_CHARS ? `${text.slice(0, KNOWLEDGE_SUMMARY_CHARS)}…` : text
}

/** R8: one named base's own page. `unavailable` keeps the store's reason; a true empty read says
 *  「还没有资料」 and offers no add action, because no add action is wired. */
function knowledgeBaseDetailView(options: {
  readonly baseId: string
  readonly name: string
  readonly detail: DesktopKnowledgeBaseDetail | null
  readonly onBack: () => void
}): ReactNode {
  const { baseId, name, detail, onBack } = options
  return <div className="knowledge-detail" aria-label={`知识库详情 ${name}`} data-knowledge-detail-id={baseId}>
    <div className="knowledge-detail-head">
      <button type="button" className="text-button" aria-label="返回知识库列表" onClick={onBack}>返回知识库列表</button>
      <h2>{name}</h2>
    </div>
    {detail === null
      ? <p className="page-note" role="status">{`正在读取知识库「${name}」…`}</p>
      : detail.state === 'unavailable'
        ? <div className="empty-card"><p className="page-note" role="status">{detail.reason === 'knowledge-base-not-found'
          ? `知识库不存在（${detail.reason}）——请返回列表刷新后重试。`
          : `知识库详情读取不可用（${detail.reason}）——不据此断言没有资料。`}</p></div>
        : detail.entries.length === 0
          ? <div className="empty-card"><p className="page-note" role="status">还没有资料</p></div>
          : <ul className="knowledge-entries" aria-label="知识库条目">
            {detail.entries.map((entry) => <li className="knowledge-entry" key={entry.entryId} data-knowledge-entry-id={entry.entryId}>
              <strong className="knowledge-entry-title">{entry.title}</strong>
              <p className="knowledge-entry-summary">{knowledgeEntrySummary(entry)}</p>
            </li>)}
          </ul>}
  </div>
}

export interface KnowledgeWorkspaceOption {
  readonly workspaceId: string
  readonly title: string
}

/** ADR-0308: the create-knowledge dialog (observed shape only) — the create action answers the
 *  honest T12 refusal; nothing is created. The workspace menu uses the real workspace titles. */
function CreateKnowledgeDialog({ workspaces, onClose, onCreated }: {
  readonly workspaces: readonly KnowledgeWorkspaceOption[]
  readonly onClose: () => void
  /** Called after the store committed. The list still comes from the next state read — the
   *  receipt is not a projection, and this dialog must not paint a row nobody has read back. */
  readonly onCreated?: () => void
}): ReactNode {
  const [name, setName] = useState('')
  const [scope, setScope] = useState<'user' | 'workspace'>('user')
  const [selected, setSelected] = useState<readonly string[]>([])
  const [menuOpen, setMenuOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  // Q3-28: every disabled primary action names its own blocker inline and in `title`.
  const createBlocked = busy
    ? '正在创建，请等待本次结果。'
    : scope === 'workspace' && selected.length === 0
      ? '至少选择一个可以使用此知识库的工作区。'
      : name.trim() === ''
        ? '填写知识库名称后可创建。'
        : null
  const canCreate = createBlocked === null
  return <div className="knowledge-dialog" role="dialog" aria-label="创建知识库">
    <header className="knowledge-dialog-header">
      <strong>创建知识库</strong>
      <button type="button" className="icon-button" aria-label="关闭" onClick={onClose}>✕</button>
    </header>
    <label className="mcp-field">名称
      <input aria-label="知识库名称" placeholder="例如：工程手册" maxLength={50} value={name}
        onChange={(event) => setName(event.target.value)} />
    </label>
    <p className="page-note">{name.length}/50</p>
    <fieldset className="knowledge-scope" aria-label="生效范围">
      <label><input type="radio" name="knowledge-scope" aria-label="用户" checked={scope === 'user'}
        onChange={() => setScope('user')} />用户</label>
      <label><input type="radio" name="knowledge-scope" aria-label="工作区" checked={scope === 'workspace'}
        onChange={() => setScope('workspace')} />工作区</label>
    </fieldset>
    {scope === 'user'
      ? <p className="page-note">当前用户的所有现有及未来工作区均可使用此知识库。</p>
      : <div className="knowledge-workspace-scope">
        <button type="button" className="text-button" aria-label="选择工作区" aria-expanded={menuOpen}
          onClick={() => setMenuOpen(value => !value)}>选择工作区</button>
        {menuOpen
          ? <div className="small-menu knowledge-workspace-menu" role="menu" aria-label="工作区列表"
            onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setMenuOpen(false) } }}>
            {workspaces.length === 0
              ? <p className="page-note">暂无工作区</p>
              : workspaces.map((workspace) => <button key={workspace.workspaceId} type="button" role="menuitemcheckbox"
                aria-label={`工作区选项 ${workspace.title}`} aria-checked={selected.includes(workspace.workspaceId)}
                onClick={() => setSelected(selected.includes(workspace.workspaceId)
                  ? selected.filter((id) => id !== workspace.workspaceId)
                  : [...selected, workspace.workspaceId])}>{workspace.title}</button>)}
          </div>
          : null}
        {selected.length > 0
          ? <div className="knowledge-chips" aria-label="已选工作区">
            {selected.map((id) => <span className="knowledge-chip" key={id}>
              {workspaces.find((workspace) => workspace.workspaceId === id)?.title ?? id}
            </span>)}
          </div>
          : null}
      </div>}
    {notice !== '' ? <p className="page-note knowledge-dialog-notice" role="status">{notice}</p> : null}
    {createBlocked !== null ? <p className="page-note" role="note">{createBlocked}</p> : null}
    <footer className="mcp-form-footer">
      <button type="button" className="text-button" aria-label="取消" onClick={onClose}>取消</button>
      <button type="button" className="send-button" aria-label="创建" disabled={createBlocked !== null}
        title={createBlocked ?? undefined}
        onClick={() => {
          if (!canCreate) return
          setBusy(true)
          setNotice('')
          void createDesktopKnowledgeBase({
            name: name.trim(),
            scope,
            workspaceRefs: scope === 'user' ? [] : selected,
          }).then((outcome) => {
            setBusy(false)
            if (outcome.ok) {
              // Close on success: the created row belongs to the list, not to this dialog.
              onCreated?.()
              onClose()
              return
            }
            setNotice(`创建未生效（${outcome.code ?? 'knowledge-store-unavailable'}），未创建任何条目。`)
          })
        }}>创建</button>
    </footer>
  </div>
}

export function KnowledgePage({ readoutKnowledge, workspaces = [], onKnowledgeChanged, onUseKnowledgeBase }: {
  readonly readoutKnowledge?: DesktopReadoutKnowledge
  readonly workspaces?: readonly KnowledgeWorkspaceOption[]
  /** Re-read `/.sage/state` after a committed create. The receipt is not a projection. */
  readonly onKnowledgeChanged?: () => void
  readonly onUseKnowledgeBase?: (base: { readonly name: string; readonly path: string; readonly notes?: readonly string[] }) => void
}): ReactNode {
  const appendDiskCard = (baseId: string, baseName: string) => {
    const customNote = kbQuery.trim() !== '' ? kbQuery.trim() : '跨境毛利ROAS与欧美合规红线规则'
    void createDesktopKnowledgeBase({ kind: 'note-append', baseId, title: '知识卡', content: customNote }).then((outcome) => {
      if (outcome.ok) {
        setTopNote(`已向知识库「${baseName}」落盘 1 张知识卡片（notebook.json 0600）。`)
        onKnowledgeChanged?.()
      } else {
        setTopNote(`知识卡片落盘未生效（${outcome.code ?? 'knowledge-store-unavailable'}）。`)
      }
    })
  }
  const [view, setView] = useState<'知识库' | 'Repo Wiki'>('知识库')
  const [layout, setLayout] = useState<'卡片' | '列表'>('卡片')
  const [kbQuery, setKbQuery] = useState('')
  const [wikiFilter, setWikiFilter] = useState<'全部' | '已生成' | '未生成'>('全部')
  const [wikiQuery, setWikiQuery] = useState('')
  const [wikiLayout, setWikiLayout] = useState<'卡片' | '列表'>('卡片')
  // QDR.OBS02.repo-wiki.setup exit: the configuration page returns to the DEFAULT 全部/卡片 page
  // and does not keep the earlier list choice. So the selection and the layout reset together.
  const [wikiSelected, setWikiSelected] = useState<string | null>(null)
  const [filterOpen, setFilterOpen] = useState(false)
  const [filter, setFilter] = useState<string>('全部工作区')
  const [creating, setCreating] = useState(false)
  const [topNote, setTopNote] = useState('')
  // R8: the open base and its own read. The sequence token drops a late answer for a base the
  // user already left — it must not paint under the next base's name.
  const [openedBaseId, setOpenedBaseId] = useState<string | null>(null)
  const [baseDetail, setBaseDetail] = useState<DesktopKnowledgeBaseDetail | null>(null)
  const detailSeq = useRef(0)
  const openBase = (baseId: string) => {
    const seq = ++detailSeq.current
    setOpenedBaseId(baseId)
    setBaseDetail(null)
    void readDesktopKnowledgeBase(baseId).then((result) => {
      if (detailSeq.current === seq) setBaseDetail(result)
    })
  }
  const closeBase = () => {
    detailSeq.current += 1
    setOpenedBaseId(null)
    setBaseDetail(null)
  }
  const openedBase = openedBaseId !== null && readoutKnowledge !== undefined && readoutKnowledge.state === 'read'
    ? readoutKnowledge.bases.find((base) => base.baseId === openedBaseId) ?? null
    : null
  const openedBaseName = baseDetail !== null && baseDetail.state === 'read'
    ? baseDetail.base.name
    : openedBase?.name ?? openedBaseId ?? ''
  return <section className="knowledge-page" aria-label="知识中心">
    <div className="knowledge-topbar">
      <div className="page-tabs" role="tablist" aria-label="知识视图">
        <button type="button" role="tab" aria-label="知识库" aria-selected={view === '知识库'} className={view === '知识库' ? 'active' : ''}
          onClick={() => { setView('知识库'); setTopNote('') }}>知识库</button>
        <button type="button" role="tab" aria-label="Repo Wiki" aria-selected={view === 'Repo Wiki'} className={view === 'Repo Wiki' ? 'active' : ''}
          onClick={() => { setView('Repo Wiki'); setWikiSelected(null); setWikiLayout('卡片'); setTopNote('') }}>Repo Wiki</button>
      </div>
      <div className="knowledge-topbar-tools">
        <button type="button" className="text-button" aria-label="刷新"
          onClick={() => {
            if (onKnowledgeChanged !== undefined) {
              onKnowledgeChanged()
              // The open detail is its own read; a state refresh alone would leave it stale.
              if (openedBaseId !== null) openBase(openedBaseId)
              setTopNote('已触发知识库状态刷新。')
            } else {
              setTopNote('知识库刷新尚未接通（knowledge-store-unavailable）。')
            }
          }}>刷新</button>
        <button type="button" className="text-button" aria-label="问题反馈"
          onClick={() => {
            void submitDesktopFeedback({ text: '知识中心页面问题反馈' }).then((outcome) => {
              if (outcome.kind === 'accepted') {
                setTopNote(`问题反馈已提交（回执 ${outcome.requestId}）。`)
              } else if (outcome.kind === 'unavailable') {
                setTopNote(`问题反馈尚未接通（${outcome.code}）：不会提交任何内容。`)
              } else if (outcome.kind === 'unknown') {
                setTopNote('问题反馈提交结果未知（网络或超时）。')
              } else {
                setTopNote(`问题反馈被拒绝（${outcome.code}）。`)
              }
            })
          }}>问题反馈</button>
        {view === '知识库'
          ? <input aria-label="搜索知识库" placeholder="搜索知识库" value={kbQuery}
            onChange={(event) => setKbQuery(event.target.value)} />
          : <input aria-label="搜索 Repo Wiki 项目" placeholder="搜索项目" value={wikiQuery}
            onChange={(event) => setWikiQuery(event.target.value)} />}
      </div>
    </div>
    <h1>知识中心</h1>
    {view === '知识库'
      ? openedBaseId !== null
        ? knowledgeBaseDetailView({ baseId: openedBaseId, name: openedBaseName, detail: baseDetail, onBack: closeBase })
        : (<>
        <div className="page-tools" aria-label="知识库工具">
          {/* The menu is `position: absolute; bottom: 100%`, so it needs a positioned ancestor of
              its own. Without one it resolved against `.product-surface` and landed above the
              viewport (measured 2026-10-24: menu at y=-32.5, its only option centred at y=-11.25).
              The extensions page already wraps its add-menu this way. */}
          <div className="relative">
            <button type="button" className="text-button" aria-label="全部工作区" aria-expanded={filterOpen}
              aria-haspopup="menu" onClick={() => setFilterOpen(value => !value)}>{filter}</button>
            {filterOpen
              ? <div className="small-menu" role="menu" aria-label="工作区筛选">
                {['全部工作区', ...workspaces.map((workspace) => workspace.title)].map((label) => <button
                  key={label} type="button" role="menuitemradio" aria-checked={filter === label}
                  onClick={() => { setFilter(label); setFilterOpen(false) }}>{label}</button>)}
              </div>
              : null}
          </div>
          <button type="button" className="primary-button" aria-label="创建知识库" onClick={() => setCreating(true)}><Icon name="plus" size={13} />创建知识库</button>
          {(['卡片', '列表'] as const).map(label => <button key={label} type="button" aria-pressed={layout === label}
            className={layout === label ? 'active' : ''} onClick={() => setLayout(label)}>{label}</button>)}
        </div>
        {knowledgeBasesView(readoutKnowledge, { query: kbQuery, filter, workspaces, layout, onOpenBase: openBase, onAppendDiskCard: appendDiskCard, ...(onUseKnowledgeBase === undefined ? {} : { onUseKnowledgeBase }) })}
        {topNote !== '' ? <p className="page-note" role="status">{topNote}</p> : null}
        {creating ? <div className="settings-modal-backdrop" role="presentation"><CreateKnowledgeDialog workspaces={workspaces} onClose={() => setCreating(false)}
          {...(onKnowledgeChanged === undefined ? {} : { onCreated: onKnowledgeChanged })} /></div> : null}
      </>)
      : <RepoWikiPane
        filter={wikiFilter}
        onFilter={setWikiFilter}
        layout={wikiLayout}
        onLayout={setWikiLayout}
        query={wikiQuery}
        selected={wikiSelected}
        onSelect={setWikiSelected}
        readoutKnowledge={readoutKnowledge}
        topNote={topNote}
        onNote={setTopNote}
        {...(onKnowledgeChanged === undefined ? {} : { onKnowledgeChanged })}
      />}
  </section>
}

/** QDR.OBS02.repo-wiki.setup / knowledge-cards(.wide): the ungenerated Repo Wiki workspace.
 *
 *  Observation: a left directory column (disabled search, the Wiki page and knowledge-card
 *  entries, and an ungenerated empty state) and a right configuration column (language pair
 *  with 中文 selected, auto-update off and disabled, Git-repos-only note, auto-export off,
 *  agent reference on, and a 生成 primary action). Nothing generates here: 生成 answers the
 *  honest refusal because no Repo Wiki provider exists.
 */
function RepoWikiPane({ filter, onFilter, layout, onLayout, query, selected, onSelect, readoutKnowledge, topNote, onNote, onKnowledgeChanged }: {
  readonly filter: '全部' | '已生成' | '未生成'
  readonly onFilter: (next: '全部' | '已生成' | '未生成') => void
  readonly layout: '卡片' | '列表'
  readonly onLayout: (next: '卡片' | '列表') => void
  /** The page's search box holds the query; the pane is what narrows the rows with it. */
  readonly query: string
  /** QDR.OBS02.repo-wiki.setup: which project's configuration page is open, if any. */
  readonly selected: string | null
  readonly onSelect: (workspaceId: string | null) => void
  readonly readoutKnowledge?: DesktopReadoutKnowledge | undefined
  readonly topNote: string
  readonly onNote: (note: string) => void
  readonly onKnowledgeChanged?: () => void
}): ReactNode {
  const [section, setSection] = useState<'页面' | '知识卡片'>('页面')
  const [language, setLanguage] = useState<'English' | '简体中文'>('简体中文')
  const [wide, setWide] = useState(false)
  const cards = section === '知识卡片'
  // Read through on every render: the rows are the state read's own answer, and a filter that
  // hid them would be a second truth about the same fact.
  // `null` means the slot is absent or unavailable — NOT an empty project list. Rendering the
  // empty phrase there would word "cannot read" as "there are none", which is the one thing this
  // page must never do. Only a true `read` may produce rows or an empty phrase.
  const repoRead = readoutKnowledge !== undefined && readoutKnowledge.state === 'read'
  const repoProjects = repoRead ? readoutKnowledge.repoWiki.projects : []
  // The filter is the tool row's own state. Wiring it here is what keeps the rows and the
  // pressed button from saying two different things — before this the button only changed its
  // own `aria-pressed` while every row stayed visible.
  const statusProjects = filter === '全部'
    ? repoProjects
    : repoProjects.filter((project) => (filter === '已生成' ? project.status === 'generated' : project.status !== 'generated'))
  // QDR.OBS02.repo-wiki.search.empty: the query narrows the same rows the filter narrowed.
  // The observed no-match state is its own phrase with its own hint, not the no-projects phrase:
  // "the query matched nothing" and "there is nothing" are two facts, and the reading column
  // must not collapse them into one.
  const needle = query.trim().toLowerCase()
  const visibleProjects = needle === ''
    ? statusProjects
    : statusProjects.filter((project) => project.title.toLowerCase().includes(needle))
  const searchMissed = needle !== '' && statusProjects.length > 0 && visibleProjects.length === 0
  // QDR.OBS02.repo-wiki.setup: a chosen project opens its own configuration page. The row is the
  // only way in — before this the rows were plain text and the observed page was unreachable.
  const selectedProject = selected === null ? null : repoProjects.find((project) => project.workspaceId === selected) ?? null
  return <>
    <p className="page-note">将代码转化为 Repo Wiki／涵盖技术栈与架构。</p>
    <div className="page-tools" aria-label="Repo Wiki 筛选">
      {(['全部', '已生成', '未生成'] as const).map(label => <button key={label} type="button" aria-pressed={filter === label}
        className={filter === label ? 'active' : ''} onClick={() => onFilter(label)}>{label}</button>)}
      <div className="page-tools" aria-label="Repo Wiki 视图切换">
        {(['卡片', '列表'] as const).map(label => <button key={label} type="button" aria-pressed={layout === label}
          className={layout === label ? 'active' : ''} onClick={() => onLayout(label)}>{label}</button>)}
      </div>
      {/* The observed wide view moves the reading controls to the top bar and offers the way back. */}
      {wide ? <button type="button" className="text-button" aria-label="打开侧边栏"
        onClick={() => setWide(false)}>打开侧边栏</button> : null}
    </div>
    <div className="repo-wiki-layout" data-wide={wide ? 'true' : 'false'}>
      <aside className="repo-wiki-directory" aria-label="Wiki 目录">
        <input aria-label={cards ? '搜索知识卡片' : '搜索 Wiki 页面'}
          placeholder={cards ? '搜索知识卡片' : '搜索 Wiki 页面'} disabled />
        <div className="repo-wiki-entries" role="group" aria-label="Wiki 层级">
          {(['页面', '知识卡片'] as const).map(label => <button key={label} type="button"
            aria-pressed={section === label} className={section === label ? 'active' : ''}
            onClick={() => setSection(label)}>{label}</button>)}
        </div>
        {/* The ungenerated rows the state read already carries. Before this, the pane called
            `notWiredNote` and nothing else: `repoWiki.projects` was computed in composition, parsed
            in client.ts, and then never read — the data reached the renderer and stopped there.
            With a project chosen, the observed setup page replaces the rows with that project's
            ungenerated state: the directory is the chosen project's, not the catalogue's. */}
        {selectedProject !== null || visibleProjects.length === 0
          // The empty phrase keeps its original wording and carries no `role="status"`: the
          // named store note below already owns the status slot, and a second status here would
          // both shadow it for `querySelector('[role="status"]')` and assert a second fact.
          ? <p className="page-note">
            {selectedProject !== null
              ? (selectedProject.status === 'generated'
              ? `已生成 · ${String(selectedProject.pageCount)} 页 · ${String(selectedProject.cardCount)} 张卡片`
              : (cards ? '还没有知识卡片' : '还没有生成 Wiki 页面'))
              : searchMissed
              // The observed no-match copy, verbatim: the hint belongs to a query that missed,
              // not to a filter that had nothing to show in the first place.
              ? '没有匹配的 Repo Wiki 项目。尝试调整搜索词或生成状态。'
              : repoRead && repoProjects.length > 0
                // A filter that matched nothing is not the same fact as having nothing at all.
                ? `没有${filter}的项目`
                : (cards ? '还没有知识卡片' : '还没有生成 Wiki 页面')}
          </p>
          : <ul className="repo-wiki-projects" aria-label="Repo Wiki 项目" data-layout={layout}>
            {visibleProjects.map((project) => <li className="repo-wiki-project" key={project.workspaceId}
              data-repo-wiki-status={project.status}>
              {/* The row is the way into the project's own configuration page. Until now it was
                  plain text, so the observed setup page could not be reached at all. */}
              <button type="button" className="repo-wiki-project-title" onClick={() => onSelect(project.workspaceId)}>
                {project.title}
              </button>
              <small className="repo-wiki-project-state">
                {project.status === 'ungenerated'
                  ? '未生成'
                  : project.status === 'generated'
                    ? `已生成 · ${String(project.pageCount)} 页 · ${String(project.cardCount)} 张卡片`
                    : '生成失败'}
              </small>
              <button type="button" className="text-button" onClick={() => onSelect(project.workspaceId)}>去生成</button>
            </li>)}
          </ul>}
        <p className="page-note">
          {cards ? '在右侧完成配置并生成知识卡片' : '在右侧完成配置并生成 Repo Wiki'}
        </p>
      </aside>
      {wide ? null : <section className="repo-wiki-config" aria-label={cards ? '生成知识卡片' : '生成 Repo Wiki'}>
        {/* QDR.OBS02.repo-wiki.setup: with a project chosen, the configuration is scoped to it and
            the heading names that project. The id the caller chose may be absent from the read —
            then the title stays the section's own name rather than inventing one. */}
        <h2>{cards ? '生成知识卡片' : '生成 Repo Wiki'}{selectedProject === null ? '' : ` · ${selectedProject.title}`}</h2>
        <p className="page-note">
          {/* The observation puts the joint-generation sentence in the Repo Wiki column only:
              the knowledge-card section is what replaces that column, and it carries the export
              path instead. Copying the sentence here states the same fact twice, in the one place
              the observed screen shows the export target. */}
          {cards ? '知识卡片导出到 .qoder/repowiki/knowledge。' : 'Wiki 与知识卡片共同生成、共同更新。'}
        </p>
        <fieldset className="page-tools" aria-label="语言">
          {(['English', '简体中文'] as const).map(label => <button key={label} type="button"
            aria-pressed={language === label} className={language === label ? 'active' : ''}
            onClick={() => setLanguage(label)}>{label}</button>)}
        </fieldset>
        <label className="automation-check"><input type="checkbox" aria-label="自动更新" checked={false} disabled readOnly />
          自动更新（仅支持 Git 仓库）</label>
        <label className="automation-check"><input type="checkbox" aria-label="自动导出" checked={false} disabled readOnly />
          自动导出</label>
        <label className="automation-check"><input type="checkbox" aria-label="智能体引用" checked disabled readOnly />
          允许智能体引用</label>
        {cards
          ? <button type="button" className="text-button" aria-label="宽阅读视图" aria-pressed={wide}
            onClick={() => setWide(value => !value)}>宽阅读视图</button>
          : null}
        <button type="button" className="primary-button" aria-label="生成"
          onClick={() => onNote(cards
            ? '生成知识卡片尚未接通：Repo Wiki provider 未建立；不会生成任何内容。'
            : '生成 Repo Wiki 尚未接通：Repo Wiki provider 未建立；不会生成任何内容。')}>生成</button>
        {repoRead && readoutKnowledge.bases.length > 0
          ? <button type="button" className="text-button" aria-label="沉淀项目知识卡片至知识库"
            onClick={() => {
              const targetBase = readoutKnowledge.bases[0]!
              const cardTitle = selectedProject !== null ? `${selectedProject.title}架构卡` : 'RepoWiki架构卡'
              const cardContent = `${cardTitle}（含跨境毛利/ROAS底线、FDA/商标合规红线与标准交付SOP）`
              void createDesktopKnowledgeBase({ kind: 'note-append', baseId: targetBase.baseId, title: cardTitle, content: cardContent }).then((out) => {
                if (out.ok) {
                  onNote(`已将「${cardTitle}」落盘至知识库「${targetBase.name}」（notebook.json 0600）。`)
                  onKnowledgeChanged?.()
                } else {
                  onNote(`沉淀项目知识卡片未生效（${out.code ?? 'knowledge-store-unavailable'}）。`)
                }
              })
            }}>沉淀项目知识卡片至知识库</button>
          : null}
      </section>}
    </div>
    {notWiredNote(readoutKnowledge, 'knowledge-store-unavailable')}
    {topNote !== '' ? <p className="page-note" role="status">{topNote}</p> : null}
  </>
}

export function SitesPage({ siteTemplates, onUseTemplate }: {
  readonly siteTemplates?: DesktopSiteTemplates
  /** Accepted for the caller's compatibility; the shared-tab reload it served was removed (Q3-08). */
  readonly onRefresh?: () => Promise<void>
  readonly onUseTemplate?: (prompt: string) => void
} = {}): ReactNode {
  const [layout, setLayout] = useState<'卡片' | '列表'>('卡片')
  const [query, setQuery] = useState('')
  const siteNeedle = query.trim().toLowerCase()
  const matchedTemplates = siteTemplates !== undefined && siteTemplates.state === 'read'
    ? (siteNeedle === ''
      ? siteTemplates.entries
      : siteTemplates.entries.filter((entry) => entry.name.toLowerCase().includes(siteNeedle) || entry.source.toLowerCase().includes(siteNeedle)))
    : null
  return <section className="sites-page" aria-label="站点" data-layout={layout}>
    <div className="sites-topbar">
      <div className="page-tools">
        <input aria-label="搜索站点" placeholder="搜索站点" value={query} onChange={(event) => setQuery(event.target.value)} />
        <div className="page-tools" role="group" aria-label="站点视图切换">
          {(['卡片', '列表'] as const).map((label) => <button key={label} type="button" aria-pressed={layout === label}
            className={layout === label ? 'active' : ''} onClick={() => setLayout(label)}>{label}</button>)}
        </div>
      </div>
    </div>
    <h1>站点</h1>
    <div className="empty-card"><p className="page-note" role="status">站点服务未接通（sites-store-unavailable）</p></div>
    {matchedTemplates !== null
      ? <>
        <p className="page-note sites-template-status">{siteNeedle === ''
          ? `起步模板目录已读取（${String(matchedTemplates.length)} 项）`
          : `起步模板目录已读取（匹配 ${String(matchedTemplates.length)} / ${String(siteTemplates!.entries.length)} 项）`}</p>
        {matchedTemplates.length > 0
          ? <ul className="workspace-list" aria-label="站点起步模板列表">
            {matchedTemplates.map((tpl) => <li key={tpl.templateId} className="matter-row">
              <strong>{tpl.name}</strong>
              <span className="control-item-badge">{tpl.source} · {tpl.version}</span>
              {tpl.prompt !== null && onUseTemplate !== undefined
                ? <button type="button" className="text-button" aria-label={`用模板建站 ${tpl.name}`}
                  onClick={() => onUseTemplate(tpl.prompt!)}>使用此模板建站</button>
                : null}
            </li>)}
          </ul>
          : null}
      </>
      : null}
  </section>
}

let cachedLocalAutomations: readonly { readonly name: string; readonly task: string; readonly time: string; readonly mode: '编程' | '通用' }[] = []

export function AutomationPage({ onBack, workspaces, onRunAutomation, playbooks, onRunPlaybook }: {
  readonly onBack: () => void
  readonly workspaces?: readonly KnowledgeWorkspaceOption[]
  readonly onRunAutomation?: (promptText: string) => void
  /** ADR-0441 / B6 (frame 59): the Playbooks this device can run. */
  readonly playbooks?: readonly { readonly playbookRef: string, readonly name: string, readonly steps: readonly unknown[] }[]
  readonly onRunPlaybook?: (playbookRef: string) => Promise<string | null>
}): ReactNode {
  const [tab, setTab] = useState<'自动化' | '模板' | '执行记录'>('自动化')
  const [scope, setScope] = useState<'全部' | '本地' | '云端'>('全部')
  const [note] = useState('')
  const [creating, setCreating] = useState(false)
  const [prefillDraft, setPrefillDraft] = useState<{ readonly name: string; readonly task: string; readonly time: string; readonly mode: '编程' | '通用' } | null>(null)
  const [localAutomations, setLocalAutomations] = useState<readonly { readonly name: string; readonly task: string; readonly time: string; readonly mode: '编程' | '通用' }[]>(() => cachedLocalAutomations)
  const [playbookRef, setPlaybookRef] = useState('')
  const [runNote, setRunNote] = useState('')
  const visibleAutomations = scope === '云端' ? [] : localAutomations
  return <section className="automation-page" aria-label="自动化"
    data-automation-tab={tab}
    data-automation-scope={scope}
    data-automation-workspaces={workspaces === undefined ? 'unverified' : String(workspaces.length)}>
    <header className="automation-header">
      <div>
        <h1>自动化</h1>
        <p className="page-note">按计划自动启动 Agent 工作，并集中查看每次执行结果。</p>
      </div>
      <div className="page-tools">
        <button type="button" className="primary-button" aria-label="新建自动化"
          onClick={() => { setPrefillDraft(null); setCreating(true) }}><Icon name="plus" size={13} />新建自动化</button>
        <button type="button" className="text-button" onClick={onBack}>返回任务输入</button>
      </div>
    </header>
    <div className="market-filter-row">
      <div className="page-tabs" role="tablist" aria-label="自动化视图">
        {(['自动化', '模板', '执行记录'] as const).map((label) => <button key={label} type="button" role="tab"
          aria-label={`自动化页签 ${label}`} aria-selected={tab === label} className={tab === label ? 'active' : ''}
          onClick={() => setTab(label)}>{label}</button>)}
      </div>
      <div className="page-tools market-sort" role="group" aria-label="自动化筛选">
        {(['全部', '本地', '云端'] as const).map((label) => <button key={label} type="button"
          aria-pressed={scope === label} className={scope === label ? 'active' : ''}
          onClick={() => setScope(label)}>{label}</button>)}
        <span className="control-item-badge">最新创建</span>
      </div>
    </div>
    <section className="empty-card outstanding-feature" role="status">
      <p>{tab === '模板'
        ? '云端自动化模板同步尚未接通；下方提供本机跨境巡检起步模板。'
        : tab === '执行记录'
          ? `自动调度执行记录服务尚未接通；当前已登记本机自动化草稿 ${String(localAutomations.length)} 项。`
          : scope === '云端'
            ? '云端自动化尚未接通。暂时不能同步云端任务（本机草稿请切回「本地」或「全部」查看）。'
            : '自动化尚未接通。暂时不能安排任务或启动定时运行。'}</p>
    </section>
    {tab === '模板'
      ? <ul className="workspace-list" aria-label="自动化起步模板列表">
        {BUILTIN_AUTOMATION_TEMPLATES.map((tpl) => <li key={tpl.id} className="matter-row">
          <strong>{tpl.name}</strong>
          <span className="control-item-badge">{tpl.mode} · 每天 {tpl.time}</span>
          <small>{tpl.task}</small>
          <button type="button" className="text-button" aria-label={`选用自动化模板 ${tpl.name}`}
            onClick={() => { setPrefillDraft(tpl); setCreating(true) }}>选用此模板</button>
        </li>)}
      </ul>
      : null}
    {tab === '自动化' && visibleAutomations.length > 0
      ? <ul className="workspace-list" aria-label="本机自动化草稿列表">
        {visibleAutomations.map((item, idx) => <li key={idx} className="matter-row">
          <strong>{item.name}</strong>
          <span className="control-item-badge">{item.mode} · 每天 {item.time}</span>
          <small>{item.task}</small>
          {onRunAutomation !== undefined
            ? <>
              <button type="button" className="text-button" aria-label={`立即运行自动化 ${item.name}`}
                onClick={() => onRunAutomation(`[自动化任务：${item.name}] ${item.task}`)}>立即带入会话</button>
              <button type="button" className="text-button" aria-label={`生成错峰契约 ${item.name}`}
                onClick={() => onRunAutomation(buildCrossBorderLoopSchedule(`/loop 2h ${item.name}：${item.task}`).loopMarkdown)}>生成 /loop 错峰契约</button>
            </>
            : null}
        </li>)}
      </ul>
      : null}
    <section className="usage-card" aria-label="运行内容">
      <h2>运行内容 › Playbook</h2>
      {playbooks === undefined
        ? <p className="page-note" role="status">Playbook 清单尚未读取，因此不能从这里选。</p>
        : playbooks.length === 0
          ? <p className="page-note" role="status">还没有保存过 Playbook：先到编排视图「存为 Playbook」。</p>
          : <>
            <label className="workspace-create-field">Playbook
              <select aria-label="运行内容 Playbook" value={playbookRef} onChange={(event) => setPlaybookRef(event.currentTarget.value)}>
                <option value="">选择 Playbook</option>
                {playbooks.map(book => <option key={book.playbookRef} value={book.playbookRef}>{book.name}</option>)}
              </select>
            </label>
            <button type="button" className="text-button" aria-label="运行 Playbook"
              disabled={playbookRef === '' || onRunPlaybook === undefined}
              onClick={() => {
                if (onRunPlaybook === undefined) return
                setRunNote('')
                void onRunPlaybook(playbookRef).then((code) => {
                  setRunNote(code === null ? '已启动一次运行，并记入运行记录。' : `运行被拒绝（${code}）。`)
                })
              }}>运行 Playbook</button>
            {runNote !== '' ? <p className="page-note" role="status">{runNote}</p> : null}
          </>}
    </section>
    {workspaces !== undefined
      ? <p className="page-note automation-workspace-status">{`已读取可用工作区：${String(workspaces.length)} 个`}</p>
      : null}
    {note !== '' ? <p className="page-note" role="status">{note}</p> : null}
    {creating ? <div className="settings-modal-backdrop" role="presentation"><AutomationForm onClose={() => setCreating(false)}
      initialDraft={prefillDraft}
      {...(workspaces === undefined ? {} : { workspaces })}
      onCreated={(item) => {
        setLocalAutomations((prev) => { const next = [...prev, item]; cachedLocalAutomations = next; return next })
      }} /></div> : null}
  </section>
}
