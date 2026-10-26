/**
 * QDR.P07 协作工作面：项目 / Issue 的列表、详情与新建。
 *
 * 为什么单独成文件：这些页面与 DesktopPage 的组合根无关，只在路由选择处被引用一次；
 * 它的变化原因是「项目与 Issue 怎么呈现」，不是「壳如何装配页面」。
 *
 * 三条不能折扣的规则，逐条对应前面几轮踩过的坑：
 *
 *  1. 空态与不可用必须分开说。`read` + 0 行 = 「还没有项目」；`unavailable` = 「存储读不出」。
 *     把后者写成前者，就是 fixture-not-business 要消除的那类谎。
 *  2. 写成功后重读，不拿 receipt 当列表画。receipt 是 store 的回执，不是投影。
 *  3. 状态迁移只走域内自己的命令。UI 不能把任何状态直接写进 create。
 *
 * 数据来源是 `readoutCollaboration`（真实 store），不是常量。这一点是本文件与 Sanbao 原型
 * `CollaborationCollectionWorkbench` 的根本差异——那边 `ITEMS` 是写死的演示数据。
 */
import { useState, type ReactNode } from 'react'

import { Icon } from './icons.js'
import {
  postDesktopCollaboration,
  type DesktopCollaborationDiscussion,
  type DesktopCollaborationProject,
  type DesktopCollaborationIssue,
  type DesktopReadoutCollaboration,
} from './client.js'

const DISCUSSION_STATUS_LABEL: Record<'open' | 'waiting' | 'resolved', string> = {
  open: '开放',
  waiting: '等待',
  resolved: '已解决',
}

const DISCUSSION_FILTERS = ['all', 'open', 'waiting', 'resolved'] as const
type DiscussionFilter = (typeof DISCUSSION_FILTERS)[number]
const DISCUSSION_FILTER_LABEL: Record<DiscussionFilter, string> = {
  all: '全部',
  open: '开放',
  waiting: '等待',
  resolved: '已解决',
}

const STATUS_LABEL: Record<'backlog' | 'active' | 'review' | 'done', string> = {
  backlog: '待排期',
  active: '进行中',
  review: '待审阅',
  done: '已完成',
}

const STATUS_ORDER = ['all', 'active', 'backlog', 'review', 'done'] as const
type Filter = (typeof STATUS_ORDER)[number]

const FILTER_LABEL: Record<Filter, string> = {
  all: '全部',
  active: '进行中',
  backlog: '待排期',
  review: '待审阅',
  done: '已完成',
}

type View = 'list' | 'detail' | 'draft'
/** 源工作台的 section 维度：项目/Issue 一族，与讨论一族。 */
type Section = 'projects' | 'discussions'

/** 提交态：UI 只区分「还没提交」「提交中」「被拒绝」，不猜原因。 */
type SubmitState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'busy' }
  | { readonly kind: 'refused'; readonly code: string }

function statusClass(status: string): string {
  if (status === 'active') return 'active'
  if (status === 'backlog' || status === 'review') return 'waiting'
  return 'done'
}

/** 空态与不可用分开渲染。这条是本页最重要的一条：见文件头规则 1。 */
function collaborationBody(
  readout: DesktopReadoutCollaboration | undefined,
  view: View,
  filter: Filter,
  query: string,
  selected: { readonly kind: 'project' | 'issue' | 'discussion', readonly id: string } | null,
  onSelect: (target: { readonly kind: 'project' | 'issue', readonly id: string }) => void,
  issueCountOf: (projectId: string) => number,
): ReactNode {
  if (readout === undefined) {
    return <div className="collaboration-pending" role="status"><p className="page-note">协作数据尚未读取。</p></div>
  }
  if (readout.state === 'unavailable') {
    // 具名不可用：不显示 0 行，也不显示「还没有项目」。它也不穿空态的虚线外衣——
    // 虚线卡片在视觉上读作「这里什么都没有」，而这里是「读不到」。
    return <div className="collaboration-unavailable" role="alert"><p className="page-note">{`协作存储不可用（${readout.reason}）`}</p></div>
  }

  if (view === 'detail' && selected !== null) {
    const project = selected.kind === 'project'
      ? readout.projects.find((row) => row.projectId === selected.id)
      : undefined
    const issue = selected.kind === 'issue'
      ? readout.issues.find((row) => row.issueId === selected.id)
      : undefined
    const discussion = selected.kind === 'discussion'
      ? readout.discussions.find((row) => row.discussionId === selected.id)
      : undefined
    if (project !== undefined) return projectDetail(project, readout.issues)
    if (issue !== undefined) return issueDetail(issue, readout.projects)
    if (discussion !== undefined) return discussionDetail(discussion)
    // 选中项已不在读取结果里（例如被别处改动）：说清事实，不静默显示空详情。
    return <div className="empty-card"><p className="page-note" role="status">选中的条目已不在当前协作数据中。</p></div>
  }

  const needle = query.trim().toLocaleLowerCase('zh-CN')
  const matches = (title: string, summary: string): boolean =>
    needle === '' || `${title} ${summary}`.toLocaleLowerCase('zh-CN').includes(needle)
  const byFilter = (status: string): boolean => filter === 'all' || status === filter

  const projects = readout.projects.filter((row) => byFilter(row.status) && matches(row.title, row.summary))
  const issues = readout.issues.filter((row) => byFilter(row.status) && matches(row.title, row.summary))

  if (projects.length === 0 && issues.length === 0) {
    // 真实空态：store 可用，只是没有匹配的行。
    return <div className="empty-card"><p className="page-note" role="status">当前筛选下没有本地项目或 Issue。</p></div>
  }

  return <>
    {projects.length > 0
      ? <ul className="collaboration-list" aria-label="项目列表">
        {projects.map((row) => <li key={row.projectId} className="collaboration-row">
          <button type="button" className="collaboration-row-main" onClick={() => onSelect({ kind: 'project', id: row.projectId })}>
            <strong>{row.title}</strong>
            <span>{row.summary === '' ? '—' : row.summary}</span>
            <span className={`collaboration-status ${statusClass(row.status)}`}>{STATUS_LABEL[row.status]}</span>
            <span className="collaboration-meta">{`${issueCountOf(row.projectId)} 个本地 Issue`}</span>
          </button>
        </li>)}
      </ul>
      : null}
    {issues.length > 0
      ? <ul className="collaboration-list" aria-label="Issue 列表">
        {issues.map((row) => <li key={row.issueId} className="collaboration-row">
          <button type="button" className="collaboration-row-main" onClick={() => onSelect({ kind: 'issue', id: row.issueId })}>
            <strong>{row.title}</strong>
            <span>{row.summary === '' ? '—' : row.summary}</span>
            <span className={`collaboration-status ${statusClass(row.status)}`}>{STATUS_LABEL[row.status]}</span>
            <span className="collaboration-meta">{row.projectId}</span>
          </button>
        </li>)}
      </ul>
      : null}
  </>
}

function projectDetail(project: DesktopCollaborationProject, issues: readonly DesktopCollaborationIssue[]): ReactNode {
  const own = issues.filter((row) => row.projectId === project.projectId)
  return <section className="collaboration-detail" aria-label="项目详情">
    <strong>{project.title}</strong>
    <p className="page-note">{project.summary === '' ? '无摘要' : project.summary}</p>
    <p className="page-note" role="status">{`状态：${STATUS_LABEL[project.status]} · 更新于 ${project.updatedAt}`}</p>
    <p className="page-note">{`本地 Issue ${own.length} 条`}</p>
    {own.length > 0
      ? <ul aria-label="该项目下的 Issue">{own.map((row) => <li key={row.issueId}>{`${row.title}（${STATUS_LABEL[row.status]}）`}</li>)}</ul>
      : <p className="page-note" role="status">该项目下还没有 Issue。</p>}
  </section>
}

function issueDetail(issue: DesktopCollaborationIssue, projects: readonly DesktopCollaborationProject[]): ReactNode {
  const project = projects.find((row) => row.projectId === issue.projectId)
  return <section className="collaboration-detail" aria-label="Issue 详情">
    <strong>{issue.title}</strong>
    <p className="page-note">{issue.summary === '' ? '无摘要' : issue.summary}</p>
    <p className="page-note" role="status">{`状态：${STATUS_LABEL[issue.status]} · 更新于 ${issue.updatedAt}`}</p>
    <p className="page-note">{`所属项目：${project?.title ?? issue.projectId}`}</p>
  </section>
}

function discussionDetail(discussion: DesktopCollaborationDiscussion): ReactNode {
  return <section className="collaboration-detail" aria-label="讨论详情">
    <strong>{discussion.title}</strong>
    <p className="page-note">{discussion.summary === '' ? '无摘要' : discussion.summary}</p>
    <p className="page-note" role="status">{`状态：${DISCUSSION_STATUS_LABEL[discussion.status]} · 更新于 ${discussion.updatedAt}`}</p>
    <p className="page-note">{`${discussion.participantCount} 位本地参与者 · ${discussion.messageCount} 条消息`}</p>
  </section>
}

/** 讨论列的三种状态：与项目族同一套诚实规则，说三句不同的话。 */
function discussionBody(
  readout: DesktopReadoutCollaboration | undefined,
  view: View,
  filter: DiscussionFilter,
  query: string,
  selected: { readonly kind: 'project' | 'issue' | 'discussion', readonly id: string } | null,
  onSelect: (id: string) => void,
): ReactNode {
  if (readout === undefined) {
    return <div className="collaboration-pending" role="status"><p className="page-note">协作数据尚未读取。</p></div>
  }
  if (readout.state === 'unavailable') {
    return <div className="collaboration-unavailable" role="alert"><p className="page-note">{`协作存储不可用（${readout.reason}）`}</p></div>
  }
  if (view === 'detail' && selected !== null) {
    const found = selected.kind === 'discussion'
      ? readout.discussions.find((row) => row.discussionId === selected.id)
      : undefined
    if (found !== undefined) return discussionDetail(found)
    return <div className="empty-card"><p className="page-note" role="status">选中的条目已不在当前协作数据中。</p></div>
  }
  const needle = query.trim().toLocaleLowerCase('zh-CN')
  const rows = readout.discussions.filter((row) => (
    (filter === 'all' || row.status === filter)
    && (needle === '' || `${row.title} ${row.summary}`.toLocaleLowerCase('zh-CN').includes(needle))
  ))
  if (rows.length === 0) {
    return <div className="empty-card"><p className="page-note" role="status">当前筛选下没有本地讨论。</p></div>
  }
  return <ul className="collaboration-list" aria-label="讨论列表">
    {rows.map((row) => <li key={row.discussionId} className="collaboration-row">
      <button type="button" className="collaboration-row-main" onClick={() => onSelect(row.discussionId)}>
        <strong>{row.title}</strong>
        <span>{row.summary === '' ? '—' : row.summary}</span>
        <span className={`collaboration-status ${statusClass(row.status)}`}>{DISCUSSION_STATUS_LABEL[row.status]}</span>
        <span className="collaboration-meta">{`${row.participantCount} 位本地参与者 · ${row.messageCount} 条消息`}</span>
      </button>
    </li>)}
  </ul>
}

export function CollaborationPage({ readoutCollaboration, onChanged }: {
  readonly readoutCollaboration?: DesktopReadoutCollaboration
  /** 写成功后重读 `/.sage/state`。receipt 不是投影。 */
  readonly onChanged?: () => void
}): ReactNode {
  const [section, setSection] = useState<Section>('projects')
  const [view, setView] = useState<View>('list')
  const [filter, setFilter] = useState<Filter>('all')
  const [discussionFilter, setDiscussionFilter] = useState<DiscussionFilter>('all')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<{ readonly kind: 'project' | 'issue' | 'discussion', readonly id: string } | null>(null)
  const [submit, setSubmit] = useState<SubmitState>({ kind: 'idle' })
  const [draftTitle, setDraftTitle] = useState('')
  const [draftSummary, setDraftSummary] = useState('')
  const [draftProject, setDraftProject] = useState<string | null>(null)

  const projects = readoutCollaboration?.state === 'read' ? readoutCollaboration.projects : []
  const discussions = readoutCollaboration?.state === 'read' ? readoutCollaboration.discussions : []
  const issueCountOf = (projectId: string): number =>
    readoutCollaboration?.state === 'read'
      ? readoutCollaboration.issues.filter((row) => row.projectId === projectId).length
      : 0

  const reset = (): void => {
    setView('list')
    setFilter('all')
    setDiscussionFilter('all')
    setQuery('')
    setSelected(null)
    setSubmit({ kind: 'idle' })
    setDraftTitle('')
    setDraftSummary('')
    setDraftProject(null)
  }

  const submitDraft = async (): Promise<void> => {
    if (submit.kind === 'busy') return
    const title = draftTitle.trim()
    if (title === '') return
    setSubmit({ kind: 'busy' })
    // id 由 UI 铸造前缀 + 时间戳：域内要求 id 匹配 `[A-Za-z0-9][A-Za-z0-9._-]{0,63}`，
    // 且 store 拒绝重复。这是本地对象，不是服务端签发的身份。
    const stamp = Date.now().toString(36)
    const result = section === 'discussions'
      ? await postDesktopCollaboration({
        kind: 'discussion-create',
        discussionId: `discussion-${stamp}`,
        title,
        ...(draftSummary.trim() === '' ? {} : { summary: draftSummary.trim() }),
      })
      : draftProject === null
      ? await postDesktopCollaboration({
        kind: 'project-create',
        projectId: `project-${stamp}`,
        title,
        ...(draftSummary.trim() === '' ? {} : { summary: draftSummary.trim() }),
      })
      : await postDesktopCollaboration({
        kind: 'issue-create',
        issueId: `issue-${stamp}`,
        projectId: draftProject,
        title,
        ...(draftSummary.trim() === '' ? {} : { summary: draftSummary.trim() }),
      })
    if (!result.ok) {
      setSubmit({ kind: 'refused', code: result.code ?? 'collaboration-store-unavailable' })
      return
    }
    // 成功后才回到 list 并重读；失败留在 draft，用户能看到自己输入的内容。
    setSubmit({ kind: 'idle' })
    setView('list')
    setDraftTitle('')
    setDraftSummary('')
    onChanged?.()
  }

  return <section className="collaboration-page" aria-label="协作">
    <div className="collaboration-topbar">
      <div className="page-tabs" role="tablist" aria-label="对象类型">
        {(['projects', 'discussions'] as const).map((value) => <button key={value} type="button" role="tab"
          aria-label={value === 'projects' ? '项目与 Issue' : '讨论'}
          aria-selected={section === value}
          className={section === value ? 'active' : ''}
          onClick={() => { setSection(value); setView('list'); setSelected(null) }}>
          {value === 'projects' ? '项目与 Issue' : '讨论'}
        </button>)}
      </div>
      <div className="page-tabs" role="tablist" aria-label="协作筛选">
        {section === 'projects'
          ? STATUS_ORDER.map((value) => <button key={value} type="button" role="tab"
            aria-label={FILTER_LABEL[value]} aria-selected={filter === value}
            className={filter === value ? 'active' : ''}
            onClick={() => { setFilter(value); setView('list'); setSelected(null) }}>{FILTER_LABEL[value]}</button>)
          : DISCUSSION_FILTERS.map((value) => <button key={value} type="button" role="tab"
            aria-label={`讨论 ${DISCUSSION_FILTER_LABEL[value]}`} aria-selected={discussionFilter === value}
            className={discussionFilter === value ? 'active' : ''}
            onClick={() => { setDiscussionFilter(value); setView('list'); setSelected(null) }}>
            {DISCUSSION_FILTER_LABEL[value]}
          </button>)}
      </div>
      <div className="collaboration-topbar-tools">
        <input aria-label={section === 'projects' ? '搜索项目或 Issue' : '搜索讨论'}
          placeholder={section === 'projects' ? '搜索项目或 Issue' : '搜索讨论'} value={query}
          onChange={(event) => setQuery(event.target.value)} />
        {section === 'discussions'
          ? <button type="button" className="primary-button" aria-label="新建讨论"
            onClick={() => { setDraftTitle(''); setDraftSummary(''); setView('draft'); setSubmit({ kind: 'idle' }) }}>
            <Icon name="plus" size={13} />新建讨论
          </button>
          : null}
        <button type="button" className={section === 'discussions' ? 'text-button' : 'primary-button'} aria-label="新建项目"
          onClick={() => { setDraftProject(null); setDraftTitle(''); setDraftSummary(''); setView('draft'); setSubmit({ kind: 'idle' }) }}>
          <Icon name="plus" size={13} />新建项目
        </button>
        {projects.length > 0
          ? <button type="button" className="text-button" aria-label="新建 Issue"
            onClick={() => { setDraftProject(projects[0]?.projectId ?? null); setDraftTitle(''); setDraftSummary(''); setView('draft'); setSubmit({ kind: 'idle' }) }}>
            新建 Issue
          </button>
          : null}
        {view !== 'list'
          ? <button type="button" className="text-button" aria-label="返回列表" onClick={() => { setView('list'); setSelected(null); setSubmit({ kind: 'idle' }) }}>返回列表</button>
          : null}
      </div>
    </div>
    <h1>{section === 'discussions' ? '讨论' : '项目与 Issue'}</h1>

    {view === 'draft'
      ? <section className="collaboration-draft" aria-label="新建表单">
        <p className="page-note" role="status">{section === 'discussions' ? '新建本地讨论' : draftProject === null ? '新建本地项目' : `在 ${draftProject} 下新建本地 Issue`}</p>
        <input aria-label="标题" placeholder="标题" value={draftTitle} maxLength={200}
          onChange={(event) => setDraftTitle(event.target.value)} />
        <textarea aria-label="摘要" placeholder="摘要（可留空）" value={draftSummary} maxLength={2000}
          onChange={(event) => setDraftSummary(event.target.value)} />
        {submit.kind === 'refused'
          ? <p className="page-note" role="status">{`提交被拒绝（${submit.code}）`}</p>
          : null}
        <button type="button" className="primary-button" aria-label="提交"
          disabled={submit.kind === 'busy' || draftTitle.trim() === ''}
          onClick={() => { void submitDraft() }}>{submit.kind === 'busy' ? '提交中…' : '提交'}</button>
      </section>
      : section === 'discussions'
        ? discussionBody(readoutCollaboration, view, discussionFilter, query, selected, (id) => {
          setSelected({ kind: 'discussion', id })
          setView('detail')
        })
        : collaborationBody(readoutCollaboration, view, filter, query, selected, (target) => {
          setSelected(target)
          setView('detail')
        }, issueCountOf)}

    {view === 'list' && readoutCollaboration?.state === 'read'
      ? <p className="page-note" role="status">
        {section === 'discussions'
          ? `本地讨论 ${readoutCollaboration.discussions.length} 条`
          : `本地项目 ${readoutCollaboration.projects.length} 条 · 本地 Issue ${readoutCollaboration.issues.length} 条`}
      </p>
      : null}
    {/* 重置筛选 只在「有筛选可重置」时出现。存储不可用或还没读取时，重置筛选既无效又误导：
        它暗示当前无结果与筛选有关，而实际是读不到。 */}
    {view === 'detail' || (view === 'list' && readoutCollaboration?.state === 'read')
      ? <button type="button" className="text-button" aria-label="重置筛选" onClick={reset}>重置筛选</button>
      : null}
  </section>
}
