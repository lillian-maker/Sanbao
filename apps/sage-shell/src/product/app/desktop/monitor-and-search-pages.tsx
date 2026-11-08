import { useEffect, useRef, useState, type ReactNode } from 'react'
import { COMMAND_CANDIDATES, rankCommands, type CommandCandidate } from './command-score.js'
import { createDesktopKnowledgeBase, type DesktopArtifacts } from './client.js'
import type { ExtensionsController, ExtensionsControllerSnapshot } from './extensions-controller.js'
import { ExtensionsMarketView } from './extensions-market.js'
import { McpForm } from './mcp-form.js'
import { BUILTIN_MCP_TOOL_SCHEMAS } from './overseas-commerce-engine.js'
import { readSessionWindowBag, writeSessionWindowBag } from './settings-view.js'
import { acceptDesktopPlan, createDesktopPlan, executeDesktopPlanStep, prepareDesktopPlanStep, type DesktopPlanStepCard, type DesktopPlanStepOutcome } from './plans.js'
import { readDesktopRunLog, type DesktopRunLogOutcome } from './run-log.js'
import { formatRelativeTime } from './relative-time.js'
import { searchDesktop, SEARCH_MATCHED_FIELD_LABELS, type DesktopSearchOutcome, type DesktopSearchSessions } from './search.js'
import type { DesktopReadState } from './session-controller.js'
import { TurnProcessFooter } from './session-view.js'
import type { DesktopPlans, DesktopSession } from './session.js'

/** T03-D: an opaque base session id shown as a short, bounds-safe摘录 — never a substitute for the
 *  real snippet beside it. */
function shortSessionId(value: string): string {
  return value.length > 16 ? `${value.slice(0, 16)}…` : value
}

// T03-D: the sessions section keeps the base's own three states distinct. An unmounted query
// engine (`unavailable`) or a failed call (`failed`) is never rendered as "no hits"; only an
// `available` engine that returned zero items may say so.
function SearchSessions({ sessions, activeIndex, offset, onSelect, onOpenSession }: {
  readonly sessions: DesktopSearchSessions
  readonly activeIndex: number
  readonly offset: number
  readonly onSelect: (index: number) => void
  readonly onOpenSession?: (sessionId: string) => void
}): ReactNode {
  if (sessions.state === 'unavailable') return <p className="search-note" role="status">{`会话搜索不可用（${sessions.code}）`}</p>
  if (sessions.state === 'failed') return <p className="search-note" role="status">{`会话搜索失败（${sessions.code}）`}</p>
  if (sessions.items.length === 0) return <p className="search-note" role="status">没有会话命中。</p>
  return <>
    <ul className="search-sessions" role="listbox" aria-label="会话命中列表">
      {sessions.items.map((item, index) => {
        const optionIndex = offset + index
        const selected = optionIndex === activeIndex
        return <li key={`${item.sessionId}:${index}`} id={`search-option-${String(optionIndex)}`}
          role="option" aria-selected={selected} data-option-index={optionIndex}
          tabIndex={selected ? 0 : -1}
          className={selected ? 'search-session search-result-active' : 'search-session'}
          onMouseEnter={() => onSelect(optionIndex)}
          onClick={() => onOpenSession?.(item.sessionId)}>
          <code>{shortSessionId(item.sessionId)}</code><span>{item.snippet}</span>
        </li>
      })}
    </ul>
    {sessions.hasMore && <p className="search-note" role="status">还有更多会话命中；当前只显示本次返回的部分。</p>}
  </>
}

// T03-D: every rendered line comes from one real response. Unknown and refused show no rows at
// all; the two sections are rendered from the same validated read and never borrow each other's
// wording.
function SearchResult({ outcome, activeIndex, onSelect, onOpenMatter, onOpenSession, showMatters = true, showSessions = true }: {
  readonly outcome: DesktopSearchOutcome
  readonly activeIndex: number
  readonly onSelect: (index: number) => void
  readonly onOpenMatter?: (matterRef: string) => void
  readonly onOpenSession?: (sessionId: string) => void
  readonly showMatters?: boolean
  readonly showSessions?: boolean
}): ReactNode {
  if (outcome.kind === 'unknown') {
    return <p className="search-note" role="status">结果未知：未能确认搜索是否执行，可以重新尝试；没有显示任何结果。</p>
  }
  if (outcome.kind === 'refused') {
    return <p className="search-note" role="status">搜索不可用（<code>{outcome.code}</code>）；没有返回任何结果。</p>
  }
  // Frame 26 category pills hide one section at a time; the offset follows the visible rows so
  // the roving option indices stay contiguous.
  const offset = showMatters ? outcome.matters.length : 0
  return <>
    {showMatters
      ? <section className="search-section" aria-label="事项命中">
        <h2>事项命中</h2>
        {outcome.matters.length === 0
          ? <p className="search-note" role="status">没有事项命中。</p>
          : <ul className="search-hits" role="listbox" aria-label="事项命中列表">
            {outcome.matters.map((hit, index) => {
              const selected = index === activeIndex
              return <li key={`${hit.matterRef}:${index}`} id={`search-option-${String(index)}`}
                role="option" aria-selected={selected} data-option-index={index}
                tabIndex={selected ? 0 : -1}
                className={selected ? 'search-hit search-result-active' : 'search-hit'}
                onMouseEnter={() => onSelect(index)}
                onClick={() => onOpenMatter?.(hit.matterRef)}>
                <strong>{hit.title}</strong>
                <small>{`命中字段：${SEARCH_MATCHED_FIELD_LABELS[hit.matchedField]}`}</small>
                <code>{hit.matterRef}</code>
              </li>
            })}
          </ul>}
      </section>
      : null}
    {showSessions
      ? <section className="search-section" aria-label="会话">
        <h2>会话</h2>
        <SearchSessions sessions={outcome.sessions} activeIndex={activeIndex} offset={offset} onSelect={onSelect} onOpenSession={(sessionId) => { onSelect(activeIndex); onOpenSession?.(sessionId) }} />
      </section>
      : null}
  </>
}

// T03-D: the search page consumes the real `POST /.sage/search` route. A blank query is answered
// locally without a request; every submit replaces the previous result so no stale rows survive
// under a new query.
/** ADR-0304: the task monitor page — the steps axis, the honest unknown axes, and the review
 *  card (updated time from the log's own stamp; outputs/sources stay honest when empty). */
/** Loop-Q R11 line A: the installed-extension tabs (QDR.P04.installed.*). Counts stay "—" and
 *  the data area names the not-wired extension store — "no provider" is never rendered as an
 *  empty list ("暂无已安装…"), because those words claim a working store that does not exist. */
const EXTENSION_KINDS = ['插件', '技能', '连接器', '智能体'] as const
type ExtensionKind = (typeof EXTENSION_KINDS)[number]
const EXTENSION_ADD_MENUS: Partial<Record<ExtensionKind, { readonly trigger: string; readonly items: readonly [readonly [string, string], readonly [string, string]] }>> = {
  插件: {
    trigger: '添加插件',
    items: [
      ['通过 Qoder 创建', '在新任务中创建个性化 Plugin，并保存在本地使用。'],
      ['上传 Plugin', '导入 Plugin ZIP，仅安装到本机。'],
    ],
  },
  技能: {
    trigger: '添加技能',
    items: [
      ['通过 Qoder 创建', '在新任务中创建个性化 Skill，并保存在本地使用。'],
      ['上传 Skill', '导入 ZIP 或 SKILL.md，仅安装到本机。'],
    ],
  },
}
const EXTENSION_ADD_NOTE = '创建/上传尚未接通：扩展安装治理链未建立；不会创建或安装。'
/** The pane tab → the wire's category key, so the unavailable line can speak the code the
 *  category actually carried (extensions-controller keeps each category's code verbatim). */
const EXTENSION_CATEGORY_KEY: Record<ExtensionKind, 'plugins' | 'skills' | 'connectors' | 'agents'> = {
  插件: 'plugins', 技能: 'skills', 连接器: 'connectors', 智能体: 'agents',
}
/** P04 follow-up: the pane's unavailable line, per code. A broken plugin declaration FILE
 *  (unreadable / unparseable / unsupported-shape) needs a file fixed; saying "未接通" made users
 *  wait for an update that would never come. Unknown codes keep the generic sentence with the
 *  actual code echoed — never a manufactured one. */
const EXTENSIONS_UNAVAILABLE_TEXT: Readonly<Record<string, string>> = {
  'extensions-home-absent': '这一类扩展还没有本地存储（extensions-home-absent）——本版本未接通，不是读取失败',
  'extensions-plugins-unreadable': '插件声明文件不可读（extensions-plugins-unreadable）——请检查文件权限后重试',
  'extensions-plugins-unparseable': '插件声明文件解析失败（extensions-plugins-unparseable）——请修复或移除后重试',
  'extensions-plugins-unsupported-shape': '插件声明结构不支持（extensions-plugins-unsupported-shape）——按 insert 声明形状修正文件',
  'extensions-store-unavailable': '扩展服务未接通（extensions-store-unavailable）',
}

function extensionsUnavailableText(code: string | null): string {
  if (code !== null && EXTENSIONS_UNAVAILABLE_TEXT[code] !== undefined) return EXTENSIONS_UNAVAILABLE_TEXT[code]!
  return `扩展服务未接通（${code ?? 'extensions-store-unavailable'}）`
}

/** ADR-0306 + Loop-Q R11 line A: the extension-management page. ADR-0306's add-custom-MCP entry
 *  and form are preserved inside the connector tab; the form is a local unsaved draft (see
 *  mcp-form.tsx). The market button switches to the observed market shell (see
 *  extensions-market.tsx); 刷新 is local only — no provider is polled, no text changes. */
export function ExtensionsPage({ controller }: { readonly controller?: ExtensionsController } = {}): ReactNode {
  const [kind, setKind] = useState<ExtensionKind>('插件')
  const [market, setMarket] = useState(false)
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState('')
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [addNote, setAddNote] = useState('')
  const [localItems, setLocalItems] = useState<Readonly<Record<ExtensionKind, readonly { readonly id: string; readonly displayName: string; readonly version: string; readonly origin: 'user' }[]>>>(() => {
    const p = readSessionWindowBag() as { sageLocalExtensions?: Record<string, unknown> }
    if (p.sageLocalExtensions && typeof p.sageLocalExtensions === "object") {
      return { 插件: [], 技能: [], 连接器: [], 智能体: [], ...(p.sageLocalExtensions as Partial<Record<ExtensionKind, readonly { readonly id: string; readonly displayName: string; readonly version: string; readonly origin: 'user' }[]>>) }
    }
    return { 插件: [], 技能: [], 连接器: [], 智能体: [] }
  })
  const addLocalItem = (targetKind: ExtensionKind, entry: { readonly id: string; readonly displayName: string; readonly version: string; readonly origin: 'user' }) => {
    setLocalItems((prev) => {
      const next = { ...prev, [targetKind]: [...prev[targetKind].filter((x) => x.id !== entry.id), entry] }
      writeSessionWindowBag({ sageLocalExtensions: next })
      return next
    })
    const catKey = EXTENSION_CATEGORY_KEY[targetKind]
    if (catKey !== 'plugins') {
      void createDesktopKnowledgeBase({
        kind: 'install-extension',
        category: catKey,
        id: entry.id,
        displayName: entry.displayName,
        version: entry.version,
      }).then((outcome) => {
        if (!outcome.ok) {
          setAddNote(`扩展声明未写入（${outcome.code ?? 'knowledge-store-unavailable'}）。`)
        }
        void controller?.refresh()
      })
    } else {
      void controller?.refresh()
    }
  }
  const removeLocalItem = (targetKind: ExtensionKind, id: string) => {
    setLocalItems((prev) => {
      const next = { ...prev, [targetKind]: prev[targetKind].filter((x) => x.id !== id) }
      writeSessionWindowBag({ sageLocalExtensions: next })
      return next
    })
  }
  const [snapshot, setSnapshot] = useState<ExtensionsControllerSnapshot | null>(controller?.snapshot() ?? null)
  useEffect(() => {
    if (controller === undefined) return
    const unsubscribe = controller.subscribe(setSnapshot)
    void controller.refresh()
    return unsubscribe
  }, [controller])
  // The plugins tab's count is a real reading only when the store read it; every other tab
  // keeps the honest dash because its home does not exist yet.
  const pluginsCategory = snapshot !== null && snapshot.read.kind === 'read' ? snapshot.read.categories.plugins : null
  const pluginsCount = pluginsCategory?.state === 'read' ? pluginsCategory.count : null
  // The unavailable line's code comes from THIS tab's category first; only when the whole store
  // read failed (no categories at all) does the store-level code apply. Null means "no read at
  // all" and keeps the generic sentence.
  const activeCategory = snapshot !== null && snapshot.read.kind === 'read' ? snapshot.read.categories[EXTENSION_CATEGORY_KEY[kind]] : null
  const unavailableCode = activeCategory !== null && activeCategory.state === 'unavailable'
    ? activeCategory.code
    : snapshot !== null && snapshot.read.kind === 'unavailable' ? snapshot.read.code : null
  const setMarketKind = (next: ExtensionKind) => { setKind(next); setAdding(false); setAddMenuOpen(false); setAddNote('') }
  if (market) {
    return <section className="extensions-page" aria-label="扩展市场">
      <ExtensionsMarketView kind={kind === '智能体' ? '插件' : kind} onKind={setMarketKind}
        onBack={() => setMarket(false)}
        installedPluginsCount={pluginsCount}
        onAddConnector={() => { setMarket(false); setKind('连接器'); setAdding(true) }}
        onInstallExtension={(targetKind, entry) => addLocalItem(targetKind, entry)} />
    </section>
  }
  return <section className="extensions-page" aria-label="扩展管理">
    <div className="extensions-header">
      <div>
        <h1>扩展管理</h1>
        <p className="page-note">管理本机已安装的插件、技能、连接器和智能体。</p>
        <small className="page-note">候选与声明，本版本不装载。</small>
      </div>
      <div className="page-tools" aria-label="已安装工具">
        <button type="button" className="market-back" aria-label="市场" onClick={() => setMarket(true)}>市场</button>
      </div>
    </div>
    <div className="page-tools extensions-install-row">
      <div className="page-tabs" role="tablist" aria-label="扩展类型">
        {EXTENSION_KINDS.map((label) => <button key={label} type="button" role="tab" aria-label={label}
          aria-selected={kind === label} className={kind === label ? 'active' : ''}
          onClick={() => { setKind(label); setAdding(false); setAddMenuOpen(false); setAddNote('') }}>{label}
          <span className="extensions-count">{(() => {
            const cat = snapshot !== null && snapshot.read.kind === 'read' ? snapshot.read.categories[EXTENSION_CATEGORY_KEY[label]] : null
            const locals = localItems[label]
            if (cat?.state === 'read') {
              const extra = locals.filter((l) => !cat.items.some((b) => b.id === l.id)).length
              return String((cat.count ?? cat.items.length) + extra)
            }
            if (locals.length > 0) return String(locals.length)
            return '—'
          })()}</span></button>)}
      </div>
      <div className="extensions-install-tools">
        <button type="button" className="text-button" aria-label="刷新已安装项"
          onClick={() => { if (controller === undefined) setAddNote('刷新尚未接通；暂时没有可显示的读数。'); else void controller.refresh() }}>刷新</button>
        <input aria-label="搜索已安装项" placeholder="搜索已安装项" value={query}
          onChange={(event) => setQuery(event.target.value)} />
        {(EXTENSION_ADD_MENUS[kind] !== undefined) && <div className="page-tools" aria-label={`${kind}添加工具`}>
          <div className="relative">
            <button type="button" className="market-add" aria-label={EXTENSION_ADD_MENUS[kind]!.trigger}
              aria-haspopup="menu" aria-expanded={addMenuOpen} onClick={() => setAddMenuOpen(value => !value)}>添加</button>
            {addMenuOpen
              ? <div className="small-menu extensions-add-menu" role="menu" aria-label={`${kind}添加菜单`}>
                {EXTENSION_ADD_MENUS[kind]!.items.map(([label, hint]) => <button key={label} type="button"
                  role="menuitem" aria-label={`${kind}添加 ${label}`} onClick={() => { setAddNote(EXTENSION_ADD_NOTE); setAddMenuOpen(false) }}>
                  <strong>{label}</strong><small>{hint}</small>
                </button>)}
              </div>
              : null}
          </div>
        </div>}
        {kind === '连接器' && <div className="page-tools" aria-label="连接器添加工具">
          <button type="button" className="market-add" aria-label="添加 MCP" onClick={() => setAdding(true)}>添加 MCP</button>
        </div>}
      </div>
    </div>
    <p className="page-note extensions-section-label">已安装项</p>
    {addNote !== '' && <p className="extensions-note" role="status">{addNote}</p>}
    {activeCategory?.state === 'read' || localItems[kind].length > 0
      ? (() => {
        const baseItems = activeCategory?.state === 'read' ? activeCategory.items : []
        const locals = localItems[kind]
        const merged = [...baseItems, ...locals.filter((c) => !baseItems.some((b) => b.id === c.id))]
        const q = query.trim().toLowerCase()
        const visible = q === '' ? merged : merged.filter((e) => e.displayName.toLowerCase().includes(q) || e.id.toLowerCase().includes(q))
        return visible.length === 0
          ? <div className="extensions-empty" role="status"><strong>暂无已安装扩展</strong><small>从市场安装或本地上传的扩展会显示在这里。</small></div>
          : <ul className="extensions-list" aria-label={`已安装${kind}`}>
            {visible.map((entry) => {
              const mcpTools = BUILTIN_MCP_TOOL_SCHEMAS[entry.id]
              return <li key={entry.id} className="extensions-row" data-extension-id={entry.id}>
                <span className="extensions-row-name">{entry.displayName}</span>
                <span className="extensions-row-version">{entry.version}</span>
                <span className="extensions-row-origin">{entry.origin === 'user' ? '本机声明' : '本地上传'}</span>
                {mcpTools !== undefined && mcpTools.length > 0
                  ? <small className="control-item-badge" title={mcpTools.map((t) => `${t.name}: ${t.description}`).join(' | ')}>
                    MCP 工具：{mcpTools.map((t) => t.name).join(', ')}
                  </small>
                  : null}
                {locals.some((l) => l.id === entry.id)
                  ? <button type="button" className="text-button" aria-label={`移除扩展 ${entry.displayName}`} onClick={() => removeLocalItem(kind, entry.id)}>移除</button>
                  : null}
              </li>
            })}
          </ul>
      })()
      : <div className="extensions-empty" role="status">{extensionsUnavailableText(unavailableCode)}</div>}
    {kind === '连接器' && adding
      ? <McpForm onClose={() => setAdding(false)} onRegisterLocal={(entry) => addLocalItem('连接器', { ...entry, origin: 'user' })} />
      : null}
  </section>
}

/**
 * The plan write panel. Three acts and nothing more:
 *   create  — mints a draft; the service judges title/steps, so bounds are mirrored locally
 *   accept  — records a receipt; `accepted` is NOT execution, and the copy says so
 *   prepare — mints one confirmation card for a ready step; a card is not a run either
 *
 * `execute-step` dispatches the prepared confirmation card through `POST /.sage/plans`
 * (`executeDesktopPlanStep`) and records `lastStepRun` on completion.
 */
function PlanWritePanel({ matterRef, plans, onChanged, onPrepareStep }: {
  readonly matterRef?: string
  readonly plans?: DesktopPlans | null
  readonly onChanged?: () => void
  readonly onPrepareStep?: (planId: string, stepNo: number) => Promise<DesktopPlanStepOutcome>
}): ReactNode {
  const [title, setTitle] = useState('')
  const [steps, setSteps] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [card, setCard] = useState<{ readonly planId: string, readonly stepNo: number, readonly card: DesktopPlanStepCard } | null>(null)

  const submit = () => {
    if (busy) return
    if (matterRef === undefined) { setNote('尚未绑定事项——计划写在事项上，先选择或创建一个事项。'); return }
    const rows = steps.split('\n').map((line) => line.trim()).filter((line) => line !== '')
    if (title.trim() === '' || rows.length === 0) { setNote('标题与至少一步是必填的。'); return }
    setBusy(true); setNote('')
    void createDesktopPlan({ matterRef, title: title.trim(), steps: rows }).then((outcome) => {
      setBusy(false)
      if (outcome.kind === 'ok') {
        setNote(`已形成草稿计划（${outcome.planId}）；接受它只记回执，不等于执行。`)
        setTitle(''); setSteps('')
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setNote('形成计划未完成（网络或超时）——不要重复提交，先重新读取。')
      } else {
        setNote(`形成计划被拒绝（${outcome.code}）。`)
      }
    })
  }

  return <section className="plan-write" aria-label="计划编写">
    <h2>形成计划</h2>
    <label>标题<input type="text" aria-label="计划标题" value={title} disabled={busy}
      onChange={(event) => setTitle(event.target.value)} maxLength={200} /></label>
    <label>步骤（每行一步）<textarea aria-label="计划步骤输入" value={steps} disabled={busy}
      onChange={(event) => setSteps(event.target.value)} rows={3} /></label>
    <div className="plan-write-actions">
      <button type="button" className="text-button" aria-label="形成方案" disabled={busy || matterRef === undefined}
        onClick={submit}>{busy ? '提交中…' : '形成方案'}</button>
    </div>
    {plans !== undefined && plans !== null && plans.state === 'read' && plans.plans.length > 0
      ? <div className="plan-lifecycle" aria-label="计划方案操作">
        {plans.plans.map((plan) => <div key={plan.planId} className="plan-lifecycle-item" aria-label={`计划操作 ${plan.planId}`}>
          <strong>{plan.title}（{plan.state === 'accepted' ? '已接受' : '草稿'}）</strong>
          {plan.state === 'draft'
            ? <button type="button" className="text-button" aria-label={`接受方案 ${plan.planId}`} disabled={busy}
              onClick={() => {
                if (busy) return
                setBusy(true); setNote('')
                void acceptDesktopPlan(plan.planId).then((outcome) => {
                  setBusy(false)
                  if (outcome.kind === 'ok') {
                    setNote(`已接受计划（${outcome.planId}）；接受只记回执，不等于执行。`)
                    onChanged?.()
                  } else if (outcome.kind === 'unknown') {
                    setNote('接受计划未完成（网络或超时）。')
                  } else {
                    setNote(`接受计划被拒绝（${outcome.code}）。`)
                  }
                })
              }}>接受方案</button>
            : <ul>{plan.steps.filter((s) => s.readiness === 'ready').map((step) => <li key={step.stepNo}>
              <span>步骤 {String(step.stepNo)}：{step.title}</span>
              <button type="button" className="text-button" aria-label={`准备执行确认卡 ${plan.planId} 步骤 ${String(step.stepNo)}`} disabled={busy}
                onClick={() => {
                  if (busy) return
                  setBusy(true); setNote('')
                  const runPrepare = onPrepareStep ?? prepareDesktopPlanStep
                  void runPrepare(plan.planId, step.stepNo).then((outcome) => {
                    setBusy(false)
                    if (outcome.kind === 'prepared') {
                      setCard({ planId: outcome.planId, stepNo: outcome.stepNo, card: outcome.card })
                      setNote(`已生成步骤 ${String(outcome.stepNo)} 的确认卡（尚未发生，不自动派发）。`)
                      onChanged?.()
                    } else if (outcome.kind === 'unknown') {
                      setNote('准备步骤确认卡未完成（网络或超时）。')
                    } else {
                      setNote(`准备步骤确认卡被拒绝（${outcome.code}）。`)
                    }
                  })
                }}>准备执行确认卡</button>
            </li>)}</ul>}
        </div>)}
      </div>
      : null}
    {note !== '' ? <p className="control-note" role="status">{note}</p> : null}
    {card !== null
      ? <div className="plan-step-card" aria-label="步骤确认卡">
        <strong>步骤 {String(card.stepNo)} 的确认卡</strong>
        <p className="control-note">对象：{card.card.target.matterRef} · 修订 {card.card.target.revisionRef}</p>
        <p className="control-note">动作：{card.card.action.type}（范围 {card.card.action.scope}）</p>
        <p className="control-note">{card.card.resources.map((resource) => `资源 ${resource.kind}：${resource.state === 'selected' ? (resource.ref ?? '已选') : '未选'}`).join('；')}</p>
        <p className="control-note">{card.card.prerequisites.map((item) => `前提 ${item.name}：${item.state === 'met' ? '已满足' : '未知'}`).join('；')}</p>
        <p className="control-note">费用影响：{card.card.costEstimate.state === 'unavailable' ? '无法预估' : card.card.costEstimate.note}</p>
        {/* `effect: 'not-yet-happened'` is the service's own word: the card exists, the step did not run. */}
        <p className="control-note" role="status">此卡只表示「尚未发生」；点击下方「确认派发此步骤」后才将步骤发送至当前会话。</p>
        <div className="plan-write-actions">
          <button type="button" className="text-button" aria-label={`确认派发步骤 ${String(card.stepNo)}`} disabled={busy}
            onClick={() => {
              if (busy) return
              setBusy(true); setNote('')
              void executeDesktopPlanStep(card.planId, card.stepNo, card.card.confirmationId).then((res) => {
                setBusy(false)
                if (res.kind === 'settled') {
                  setCard(null)
                  setNote(`已派发计划步骤 ${String(card.stepNo)} 到当前会话（回执 ${res.receiptRef}）。`)
                  onChanged?.()
                } else if (res.kind === 'not-ready') {
                  setNote(`步骤执行未就绪（${res.code}）。`)
                } else if (res.kind === 'unknown') {
                  setNote(`步骤派发结果未知（${res.code ?? 'unknown'}）——请核对会话消息。`)
                } else {
                  setNote(`步骤执行被拒绝（${res.code}）。`)
                }
              })
            }}>确认派发此步骤</button>
        </div>
      </div>
      : null}
  </section>
}


function RunLogPanel({ workspaceRoot }: { readonly workspaceRoot?: string }): ReactNode {
  const [logPath, setLogPath] = useState('logs/run.log')
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<DesktopRunLogOutcome | null>(null)
  if (workspaceRoot === undefined || workspaceRoot === '') return null

  const loadPage = async (fromLine?: number, expectVersion?: string, expectBytes?: number) => {
    if (busy || logPath.trim() === '') return
    setBusy(true)
    try {
      const res = await readDesktopRunLog({
        workspaceRoot,
        path: logPath.trim(),
        ...(fromLine === undefined ? {} : { fromLine }),
        ...(expectVersion === undefined ? {} : { expectVersion }),
        ...(expectBytes === undefined ? {} : { expectBytes }),
      })
      setOutcome(res)
    } finally {
      setBusy(false)
    }
  }

  return <section className="run-log-panel" aria-label="运行日志读取">
    <h2>工作区运行日志</h2>
    <div className="plan-write-actions">
      <input type="text" aria-label="运行日志相对路径" value={logPath} disabled={busy} onChange={(e) => setLogPath(e.target.value)} />
      <button type="button" className="text-button" aria-label="读取运行日志" disabled={busy || logPath.trim() === ''} onClick={() => { void loadPage() }}>读取日志</button>
      {outcome !== null && outcome.kind === 'read' && !outcome.eof
        ? <button type="button" className="text-button" aria-label="继续读取后续日志" disabled={busy}
          onClick={() => { void loadPage(outcome.rotated ? 1 : outcome.nextLine, outcome.rotated ? undefined : outcome.version, outcome.rotated ? undefined : outcome.bytes) }}>继续读取</button>
        : null}
    </div>
    {outcome === null
      ? null
      : outcome.kind === 'read'
        ? <div className="run-log-output" aria-label="运行日志内容">
          <p className="control-note" role="status">
            路径 {outcome.path} · 第 {String(outcome.fromLine)} 行起（共 {String(outcome.lines.length)} 行）
            {outcome.rotated ? ' · 文件已轮转，游标已重置' : ''}
            {outcome.truncatedLines > 0 ? ` · ${String(outcome.truncatedLines)} 行超长已截断` : ''}
            {outcome.eof ? ' · 已到文件末尾' : ''}
          </p>
          <pre>{outcome.lines.map((l) => `${String(l.no)}: ${l.text}`).join('\n')}</pre>
        </div>
        : outcome.kind === 'unknown'
          ? <p className="control-note" role="status">读取运行日志未完成（网络或超时）。</p>
          : <p className="control-note" role="status">运行日志读取被拒绝（{outcome.code}）。</p>}
  </section>
}

export function MonitorPage({ state, session, artifacts, plans, navigate, onPlansChanged, onPrepareStep }: {
  readonly state: DesktopReadState
  readonly session?: DesktopSession
  readonly artifacts?: DesktopArtifacts
  readonly plans?: DesktopPlans | null
  readonly navigate: (page: any) => void
  readonly onPlansChanged?: () => void
  readonly onPrepareStep?: (planId: string, stepNo: number) => Promise<DesktopPlanStepOutcome>
}): ReactNode {
  const monitor = state.kind === 'read' ? state.monitor : undefined
  const stepsLabel = monitor === undefined || monitor.steps.state === 'unavailable'
    ? '步骤：不可读（' + (monitor?.steps.reason ?? 'monitor-not-read') + '）'
    : monitor.steps.state === 'running' ? '步骤：执行中' : '步骤：空闲'
  const turnProcess = session?.turnProcess
  const endedAt = turnProcess?.endedAt ?? null
  const endedAtIso = endedAt === null ? null : new Date(endedAt).toISOString()
  const updated = endedAtIso === null ? null : formatRelativeTime(endedAtIso)
  const lastStepRun = plans?.lastStepRun ?? null
  const lastStepRunAt = lastStepRun === null ? null : formatRelativeTime(lastStepRun.at)
  // The roster's copy speaks about accepted plans — drafts are counted, never readiness-judged.
  const acceptedPlans = plans !== undefined && plans !== null ? plans.plans.filter((plan) => plan.state === 'accepted') : []
  const draftPlans = plans !== undefined && plans !== null ? plans.plans.length - acceptedPlans.length : 0
  return <section className="monitor-page" aria-label="任务监控">
    <h1>任务监控</h1>
    <div className="monitor-axes">
      <p className="monitor-axis" data-monitor-step={monitor?.steps.state ?? 'unavailable'}>{stepsLabel}</p>
      {(monitor?.axes ?? []).map((axis) => <p className="monitor-axis" key={axis.name}>
        {axis.name}：{axis.state === 'unknown' ? `未知（${axis.reason}）` : `${axis.state}（${axis.reason}）`}
      </p>)}
    </div>
    <PlanWritePanel {...(session === undefined ? {} : { matterRef: session.context.matterRef })}
      {...(plans === undefined ? {} : { plans })}
      {...(onPlansChanged === undefined ? {} : { onChanged: onPlansChanged })}
      {...(onPrepareStep === undefined ? {} : { onPrepareStep })} />
    <RunLogPanel {...(session === undefined ? {} : { workspaceRoot: session.context.workspaceRoot })} />
    {plans !== undefined && plans !== null
      ? <section className="plans-roster" aria-label="计划步骤">
        <h2>计划步骤</h2>
        {plans.state !== 'read'
          ? <p className="monitor-empty">计划读取不可用——不据此断言无计划。</p>
          : acceptedPlans.length === 0
            ? <p className="monitor-empty">暂无已接受计划的步骤可供核验。</p>
            : acceptedPlans.map((plan) => <div className="plan-roster" key={plan.planId}>
              <p className="plan-roster-title">{plan.title}</p>
              <ul>{plan.steps.map((step) => <li key={step.stepNo} data-step-readiness={step.readiness}>
                <span>{step.stepNo}. {step.title}</span>
                <span className="plan-step-readiness">{step.readiness === 'ready' ? '就绪' : step.readiness === 'not-ready' ? '未就绪（阻断——不派发）' : '未知（阻断——不派发）'}</span>
                <small>{step.readinessNote}</small>
              </li>)}</ul>
            </div>)}
        {plans.state === 'read' && draftPlans > 0
          ? <p className="monitor-empty">另有 {draftPlans} 个未接受草稿计划（不判读步骤）。</p>
          : null}
        {lastStepRun !== null
          ? <p className="control-note" role="status">
            最近步骤执行：{lastStepRun.planId} 步骤 {String(lastStepRun.stepNo)} · 状态 {lastStepRun.state}
            {lastStepRun.code !== null ? `（${lastStepRun.code}）` : ''}
            {lastStepRunAt === null ? null : <> · <time dateTime={lastStepRun.at} title={lastStepRun.at}>{lastStepRunAt}</time></>}
          </p>
          : null}
      </section>
      : null}
    {session === undefined || session.lastTurnEnd === null
      ? <p className="monitor-empty">尚无已结束的回合可供回顾。</p>
      : <article className="review-card" aria-label="本轮回顾">
        <header className="review-card-header">
          <h2>本轮回顾</h2>
          <span className="review-updated">{updated === null || endedAtIso === null
            ? '更新时间未知'
            : <>更新于 <time dateTime={endedAtIso} title={endedAtIso}>{updated}</time></>}</span>
        </header>
        <TurnProcessFooter lastTurnEnd={session.lastTurnEnd} turnProcess={turnProcess ?? { durationMs: null, endedAt: null, iterations: null, fileWrites: [] }} />
        <div className="review-outputs">
          <strong>产出</strong>
          {artifacts !== undefined && artifacts.state === 'unavailable'
            ? <span>产出读取不可用。</span>
            : artifacts !== undefined && artifacts.cards.length > 0
              ? <ul>{artifacts.cards.map((card) => <li key={card.artifactId}>{card.name}</li>)}</ul>
              : <span>暂无观察到产出。</span>}
        </div>
        <div className="review-sources">
          <strong>来源</strong>
          <span>来源读数未接通。</span>
        </div>
        <details className="review-more">
          <summary>更多操作</summary>
          <div className="review-more-body">
            <button className="text-button" aria-label="返回任务输入" onClick={() => navigate('新任务')}>返回任务输入</button>
          </div>
        </details>
      </article>}
  </section>
}

/** Frame 26 category pills. Counts are shown only for a read outcome; a section whose engine is
 *  unavailable carries no count rather than a fabricated zero. */
type SearchFilter = 'all' | 'matter' | 'session' | 'page'

/**
 * ADR-0445 / BUI-II-2: the fourth channel is NAVIGATION, not another data search.
 *
 * `matter` and `session` ask the main process a question; `page` answers from a constant table and
 * jumps. Keeping them in one input is deliberate: ⌘K already opened this page, so a second palette
 * would be a second place to type the same word. What the page channel adds is the thing typing
 * cannot do — reaching a page whose name you cannot remember, by pinyin initials.
 */
const SEARCH_FILTERS: readonly { readonly id: SearchFilter, readonly label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'matter', label: '事项' },
  { id: 'session', label: '会话' },
  { id: 'page', label: '页面' },
]

export function SearchPage({ navigate, restoreFocus, onOpenMatter }: { readonly navigate: (page: any) => void; readonly restoreFocus?: () => void; readonly onOpenMatter?: (matterRef: string) => void }): ReactNode {
  const [query, setQuery] = useState('')
  const [outcome, setOutcome] = useState<DesktopSearchOutcome | undefined>(undefined)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [filter, setFilter] = useState<SearchFilter>('all')
  const composing = useRef(false)
  const queryRef = useRef<HTMLTextAreaElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)
  const readOutcome = outcome?.kind === 'read' ? outcome : null
  const matterCount = readOutcome === null ? null : readOutcome.matters.length
  const sessionCount = readOutcome !== null && readOutcome.sessions.state === 'available' ? readOutcome.sessions.items.length : null
  // The page channel is computed locally from the constant table: it needs no main-process read,
  // so it answers while the query is still being typed and never shows an "unavailable".
  const pageHits = rankCommands(query, COMMAND_CANDIDATES)
  const filterCount = (id: SearchFilter): number | null => id === 'page'
    ? pageHits.length
    : id === 'matter'
      ? matterCount
      : id === 'session'
        ? sessionCount
        : matterCount !== null && sessionCount !== null ? matterCount + sessionCount : null
  const optionCount = readOutcome === null
    ? 0
    : (filter === 'session' ? 0 : readOutcome.matters.length)
      + (filter !== 'matter' && readOutcome.sessions.state === 'available' ? readOutcome.sessions.items.length : 0)
  useEffect(() => {
    queryRef.current?.focus()
  }, [])
  const moveSelection = (key: string, fromIndex = activeIndex) => {
    if (optionCount === 0) return
    const nextIndex = key === 'Home' ? 0
      : key === 'End' ? optionCount - 1
      : key === 'ArrowDown' ? (fromIndex + 1) % optionCount
      : (fromIndex - 1 + optionCount) % optionCount
    setActiveIndex(nextIndex)
    resultsRef.current?.querySelector<HTMLElement>(`[data-option-index="${String(nextIndex)}"]`)?.focus()
  }
  const openPage = (candidate: CommandCandidate) => {
    if (candidate.page === undefined) return
    navigate(candidate.page)
    restoreFocus?.()
  }
  const submit = () => {
    if (busy) return
    if (query.trim() === '') { setOutcome(undefined); setNotice('请输入查询内容。'); return }
    // In the page channel, Enter means "go", not "search": there is nothing to ask the main
    // process, so waiting for a round trip would be a spinner with no work behind it.
    if (filter === 'page') {
      const top = pageHits[0]
      if (top === undefined) { setNotice('没有匹配的页面。'); return }
      openPage(top.candidate)
      return
    }
    setOutcome(undefined)
    setNotice('')
    setBusy(true)
    void searchDesktop(query).then(result => {
      setOutcome(result)
      setActiveIndex(0)
      setBusy(false)
      queryRef.current?.focus()
    })
  }
  return <section className="welcome-content search-page" aria-label="搜索" onKeyDown={event => {
    if (event.nativeEvent.isComposing || composing.current || event.keyCode === 229) return
    if (event.key === 'Escape') {
      event.preventDefault()
      navigate('新任务')
      restoreFocus?.()
    }
  }}>
    <h1>搜索</h1>
    <div className="search-form">
      <textarea ref={queryRef} aria-label="搜索查询" placeholder="输入查询内容…" rows={2} value={query}
        onChange={event => { setQuery(event.target.value); setActiveIndex(0) }}
        onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || composing.current || event.keyCode === 229) return
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
            if (optionCount === 0) return
            event.preventDefault()
            moveSelection(event.key)
            return
          }
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault(); submit()
          }
        }} />
      <button className="text-button" aria-label="执行搜索" disabled={busy} onClick={submit}>执行搜索</button>
    </div>
    <div className="page-tabs" role="tablist" aria-label="搜索分类">
      {SEARCH_FILTERS.map(entry => {
        const count = filterCount(entry.id)
        return <button key={entry.id} type="button" role="tab" aria-label={entry.label}
          aria-selected={filter === entry.id} className={filter === entry.id ? 'active' : ''}
          onClick={() => { setFilter(entry.id); setActiveIndex(0) }}>
          {entry.label}{count === null ? null : <span className="partition-row-note">{` ${String(count)}`}</span>}
        </button>
      })}
    </div>
    <p className="page-note"><kbd>↑↓</kbd> 选择 · <kbd>Esc</kbd> 返回</p>
    {notice !== '' && <p className="search-note" role="status">{notice}</p>}
    {/* Shown only in the page channel. Rendering it in `all` would put two lists with one
        `activeIndex` on screen at once, so ArrowDown would move a highlight that belongs to the
        other list — the arrow keys would appear broken in exactly the mode that shows most. */}
    {filter === 'page' && query.trim() !== '' && <div className="search-pages" aria-label="页面命中">
      {pageHits.length === 0
        ? <p className="search-pages-empty" role="status">没有匹配的页面。可以试拼音首字母，例如 <code>zszx</code> 找「知识中心」。</p>
        : <ul role="listbox" aria-label="页面命中列表">
          {pageHits.slice(0, 8).map((hit, index) => <li key={hit.candidate.id}
            id={`search-page-${String(index)}`} role="option" aria-selected={index === activeIndex}
            tabIndex={index === activeIndex ? 0 : -1} className="search-page-hit"
            onClick={() => openPage(hit.candidate)}>
            {hit.candidate.label}
            <span className="partition-row-note">{` ${hit.reason}`}</span>
          </li>)}
        </ul>}
    </div>}
    {filter !== 'page' && outcome !== undefined && <div ref={resultsRef} onKeyDown={event => {
      if (event.nativeEvent.isComposing || composing.current || event.keyCode === 229) return
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
        if (optionCount === 0) return
        event.preventDefault()
        const target = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[data-option-index]') : null
        const raw = target?.getAttribute('data-option-index')
        const current = raw !== null && raw !== undefined && !Number.isNaN(Number(raw)) ? Number(raw) : activeIndex
        moveSelection(event.key, current)
      }
    }}>
      <SearchResult outcome={outcome} activeIndex={activeIndex} onSelect={setActiveIndex}
        showMatters={filter !== 'session'} showSessions={filter !== 'matter'}
        {...(onOpenMatter === undefined ? {} : { onOpenMatter })} onOpenSession={(sid) => setNotice(`已选中会话命中记录（${shortSessionId(sid)}）。`)} />
    </div>}
    <button className="text-button" onClick={() => { navigate('新任务'); restoreFocus?.() }}>返回任务输入</button>
  </section>
}

