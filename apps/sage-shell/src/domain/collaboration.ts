/**
 * Collaboration domain (QDR.P07 / P08 / P09 / O12): Project, Issue, Discussion, WorkItem.
 *
 * 这批对象是 Scope 零叶组里最小的一个切口——Project 与 Issue 只有「名称 + 状态 + 归属」
 * 三个事实，没有外部系统、没有远端同步、没有权限模型。先把它做通，再谈其余 29 组。
 *
 * 设计边界（与 fixture-not-business 的定义正面相对）：
 *  - 这个文件只定义对象与状态迁移，不定义存储、不定义路由、不定义 UI。
 *  - 状态迁移的合法性在域内判定；非法迁移抛 BusinessMatterStyle 的具名错误，不静默接受。
 *  - 没有「远端项目」「同步状态」字段：源产品里没有这些事实，编造字段等于发明需求。
 */

export type CollaborationEntityErrorCode =
  | 'invalid-input'
  | 'duplicate-id'
  | 'invalid-transition'
  | 'not-found'
  | 'reference-mismatch'

export class CollaborationEntityError extends Error {
  readonly code: CollaborationEntityErrorCode

  constructor(code: CollaborationEntityErrorCode, message: string) {
    super(message)
    this.name = 'CollaborationEntityError'
    this.code = code
  }
}

/** Project 状态与源工作台的筛选器一一对应（`FILTERS.projects`）。 */
export type ProjectStatus = 'active' | 'backlog' | 'review' | 'done'

/** Issue 状态与源工作台的筛选器一一对应（`FILTERS.issues`）。 */
export type IssueStatus = 'active' | 'backlog' | 'review' | 'done'

export const PROJECT_STATUSES: readonly ProjectStatus[] = ['active', 'backlog', 'review', 'done']
export const ISSUE_STATUSES: readonly IssueStatus[] = ['active', 'backlog', 'review', 'done']

const PROJECT_TRANSITIONS: Readonly<Record<ProjectStatus, readonly ProjectStatus[]>> = {
  backlog: ['active'],
  active: ['review', 'done', 'backlog'],
  review: ['active', 'done'],
  done: ['active'],
}

const ISSUE_TRANSITIONS: Readonly<Record<IssueStatus, readonly IssueStatus[]>> = {
  backlog: ['active'],
  active: ['review', 'done', 'backlog'],
  review: ['active', 'done'],
  done: ['active'],
}

export interface ProjectRecord {
  readonly projectId: string
  readonly title: string
  readonly summary: string
  readonly status: ProjectStatus
  readonly createdAt: string
  readonly updatedAt: string
}

export interface IssueRecord {
  readonly issueId: string
  readonly projectId: string
  readonly title: string
  readonly summary: string
  readonly status: IssueStatus
  readonly createdAt: string
  readonly updatedAt: string
}

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u
const MAX_TITLE = 200
const MAX_SUMMARY = 2000

function requireText(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string') throw new CollaborationEntityError('invalid-input', `${field} must be a string`)
  const trimmed = value.trim()
  if (trimmed === '') throw new CollaborationEntityError('invalid-input', `${field} must not be empty`)
  if (trimmed.length > max) throw new CollaborationEntityError('invalid-input', `${field} exceeds ${max} characters`)
  return trimmed
}

function requireId(value: unknown, field: string): string {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) {
    throw new CollaborationEntityError('invalid-input', `${field} must match ${ID_PATTERN.source}`)
  }
  return value
}

function requireTimestamp(value: unknown, field: string): string {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    throw new CollaborationEntityError('invalid-input', `${field} must be an ISO timestamp`)
  }
  return value
}

export interface CreateProjectInput {
  readonly projectId: string
  readonly title: string
  readonly summary?: string
  readonly status?: ProjectStatus
  readonly now: string
}

export function createProject(input: CreateProjectInput, existing: readonly ProjectRecord[]): ProjectRecord {
  const projectId = requireId(input.projectId, 'projectId')
  if (existing.some(project => project.projectId === projectId)) {
    throw new CollaborationEntityError('duplicate-id', `project ${projectId} already exists`)
  }
  const status = input.status ?? 'backlog'
  if (!PROJECT_STATUSES.includes(status)) {
    throw new CollaborationEntityError('invalid-input', `unknown project status ${String(status)}`)
  }
  return {
    projectId,
    title: requireText(input.title, 'title', MAX_TITLE),
    summary: input.summary === undefined ? '' : requireText(input.summary, 'summary', MAX_SUMMARY),
    status,
    createdAt: requireTimestamp(input.now, 'now'),
    updatedAt: requireTimestamp(input.now, 'now'),
  }
}

export function transitionProject(
  project: ProjectRecord,
  next: ProjectStatus,
  now: string,
): ProjectRecord {
  if (!PROJECT_STATUSES.includes(next)) {
    throw new CollaborationEntityError('invalid-input', `unknown project status ${String(next)}`)
  }
  if (project.status === next) return project
  if (!PROJECT_TRANSITIONS[project.status].includes(next)) {
    throw new CollaborationEntityError(
      'invalid-transition',
      `project ${project.projectId} cannot move ${project.status} -> ${next}`,
    )
  }
  return { ...project, status: next, updatedAt: requireTimestamp(now, 'now') }
}

export interface CreateIssueInput {
  readonly issueId: string
  readonly projectId: string
  readonly title: string
  readonly summary?: string
  readonly status?: IssueStatus
  readonly now: string
}

export function createIssue(
  input: CreateIssueInput,
  existing: readonly IssueRecord[],
  projects: readonly ProjectRecord[],
): IssueRecord {
  const issueId = requireId(input.issueId, 'issueId')
  const projectId = requireId(input.projectId, 'projectId')
  if (existing.some(issue => issue.issueId === issueId)) {
    throw new CollaborationEntityError('duplicate-id', `issue ${issueId} already exists`)
  }
  if (!projects.some(project => project.projectId === projectId)) {
    throw new CollaborationEntityError('reference-mismatch', `project ${projectId} does not exist`)
  }
  const status = input.status ?? 'backlog'
  if (!ISSUE_STATUSES.includes(status)) {
    throw new CollaborationEntityError('invalid-input', `unknown issue status ${String(status)}`)
  }
  return {
    issueId,
    projectId,
    title: requireText(input.title, 'title', MAX_TITLE),
    summary: input.summary === undefined ? '' : requireText(input.summary, 'summary', MAX_SUMMARY),
    status,
    createdAt: requireTimestamp(input.now, 'now'),
    updatedAt: requireTimestamp(input.now, 'now'),
  }
}

export function transitionIssue(issue: IssueRecord, next: IssueStatus, now: string): IssueRecord {
  if (!ISSUE_STATUSES.includes(next)) {
    throw new CollaborationEntityError('invalid-input', `unknown issue status ${String(next)}`)
  }
  if (issue.status === next) return issue
  if (!ISSUE_TRANSITIONS[issue.status].includes(next)) {
    throw new CollaborationEntityError(
      'invalid-transition',
      `issue ${issue.issueId} cannot move ${issue.status} -> ${next}`,
    )
  }
  return { ...issue, status: next, updatedAt: requireTimestamp(now, 'now') }
}

/** 项目列表按状态筛选。`all` 是源工作台 `FILTERS.projects[0].id` 的同名语义。 */
export function filterProjects(
  projects: readonly ProjectRecord[],
  filter: ProjectStatus | 'all',
  query?: string,
): readonly ProjectRecord[] {
  const needle = (query ?? '').trim().toLocaleLowerCase('zh-CN')
  return projects.filter(project => (
    (filter === 'all' || project.status === filter)
    && (needle === '' || `${project.title} ${project.summary}`.toLocaleLowerCase('zh-CN').includes(needle))
  ))
}

export function filterIssues(
  issues: readonly IssueRecord[],
  filter: IssueStatus | 'all',
  query?: string,
): readonly IssueRecord[] {
  const needle = (query ?? '').trim().toLocaleLowerCase('zh-CN')
  return issues.filter(issue => (
    (filter === 'all' || issue.status === filter)
    && (needle === '' || `${issue.title} ${issue.summary}`.toLocaleLowerCase('zh-CN').includes(needle))
  ))
}

/** 一个项目的 Issue 计数，供列表 meta 使用。源工作台 meta 是 `N 个本地工作项`。 */
export function issueCountByProject(issues: readonly IssueRecord[], projectId: string): number {
  return issues.filter(issue => issue.projectId === projectId).length
}

/** Discussion 状态与源工作台的筛选器一一对应（`FILTERS.discussions`）。
 *
 *  与 Project/Issue 的四个状态不同：讨论只有三个状态，且 `resolved` 是终态而非可回退状态。
 *  这是源产品的语义，不是本文件的选择。 */
export type DiscussionStatus = 'open' | 'waiting' | 'resolved'

export const DISCUSSION_STATUSES: readonly DiscussionStatus[] = ['open', 'waiting', 'resolved']

const DISCUSSION_TRANSITIONS: Readonly<Record<DiscussionStatus, readonly DiscussionStatus[]>> = {
  open: ['waiting', 'resolved'],
  waiting: ['open', 'resolved'],
  // 已解决可以重开——源工作台允许「已解决」的条目重新回到开放，
  // 但必须先经过 open，不能直接跳回 waiting。
  resolved: ['open'],
}

export interface DiscussionRecord {
  readonly discussionId: string
  readonly title: string
  readonly summary: string
  readonly status: DiscussionStatus
  /** 本地参与者数。源工作台的 meta 是「N 位本地参与者」，不是成员列表。 */
  readonly participantCount: number
  /** 本地消息数。源工作台的 meta 是「N 条消息」，本页不发送消息。 */
  readonly messageCount: number
  readonly createdAt: string
  readonly updatedAt: string
}

const MAX_PARTICIPANTS = 999
const MAX_MESSAGES = 99999

function requireCount(value: unknown, field: string, max: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > max) {
    throw new CollaborationEntityError('invalid-input', `${field} must be an integer in 0..${max}`)
  }
  return value
}

export interface CreateDiscussionInput {
  readonly discussionId: string
  readonly title: string
  readonly summary?: string
  readonly status?: DiscussionStatus
  readonly participantCount?: number
  readonly messageCount?: number
  readonly now: string
}

export function createDiscussion(
  input: CreateDiscussionInput,
  existing: readonly DiscussionRecord[],
): DiscussionRecord {
  const discussionId = requireId(input.discussionId, 'discussionId')
  if (existing.some(discussion => discussion.discussionId === discussionId)) {
    throw new CollaborationEntityError('duplicate-id', `discussion ${discussionId} already exists`)
  }
  const status = input.status ?? 'open'
  if (!DISCUSSION_STATUSES.includes(status)) {
    throw new CollaborationEntityError('invalid-input', `unknown discussion status ${String(status)}`)
  }
  return {
    discussionId,
    title: requireText(input.title, 'title', MAX_TITLE),
    summary: input.summary === undefined ? '' : requireText(input.summary, 'summary', MAX_SUMMARY),
    status,
    participantCount: input.participantCount === undefined ? 0 : requireCount(input.participantCount, 'participantCount', MAX_PARTICIPANTS),
    messageCount: input.messageCount === undefined ? 0 : requireCount(input.messageCount, 'messageCount', MAX_MESSAGES),
    createdAt: requireTimestamp(input.now, 'now'),
    updatedAt: requireTimestamp(input.now, 'now'),
  }
}

export function transitionDiscussion(
  discussion: DiscussionRecord,
  next: DiscussionStatus,
  now: string,
): DiscussionRecord {
  if (!DISCUSSION_STATUSES.includes(next)) {
    throw new CollaborationEntityError('invalid-input', `unknown discussion status ${String(next)}`)
  }
  if (discussion.status === next) return discussion
  if (!DISCUSSION_TRANSITIONS[discussion.status].includes(next)) {
    throw new CollaborationEntityError(
      'invalid-transition',
      `discussion ${discussion.discussionId} cannot move ${discussion.status} -> ${next}`,
    )
  }
  return { ...discussion, status: next, updatedAt: requireTimestamp(now, 'now') }
}

/** 讨论列表筛选。`all` 是源工作台 `FILTERS.discussions[0].id` 的同名语义。 */
export function filterDiscussions(
  discussions: readonly DiscussionRecord[],
  filter: DiscussionStatus | 'all',
  query?: string,
): readonly DiscussionRecord[] {
  const needle = (query ?? '').trim().toLocaleLowerCase('zh-CN')
  return discussions.filter(discussion => (
    (filter === 'all' || discussion.status === filter)
    && (needle === '' || `${discussion.title} ${discussion.summary}`.toLocaleLowerCase('zh-CN').includes(needle))
  ))
}

/** WorkItem 的种类与源工作台的筛选器一一对应（`FILTERS['my-work']`）。
 *
 *  与前两族不同：my-work 的筛选不是「状态」而是「种类」——待处理 / 澄清 / 动态。
 *  源工作台的条目同时带一个展示用 status 文案（待处理/需要澄清/动态），
 *  但筛选键是 kind。把 kind 当状态做迁移图会造出源产品没有的语义。 */
export type WorkItemKind = 'needs' | 'clarification' | 'updates'

export const WORK_ITEM_KINDS: readonly WorkItemKind[] = ['needs', 'clarification', 'updates']

export interface WorkItemRecord {
  readonly workItemId: string
  readonly title: string
  readonly summary: string
  readonly kind: WorkItemKind
  /** 源工作台的 meta 是「今天 · 设计评审」这类自由文本，不是时间戳字段。 */
  readonly meta: string
  readonly createdAt: string
  readonly updatedAt: string
}

export interface CreateWorkItemInput {
  readonly workItemId: string
  readonly title: string
  readonly summary?: string
  readonly kind: WorkItemKind
  readonly meta?: string
  readonly now: string
}

const MAX_META = 200

export function createWorkItem(
  input: CreateWorkItemInput,
  existing: readonly WorkItemRecord[],
): WorkItemRecord {
  const workItemId = requireId(input.workItemId, 'workItemId')
  if (existing.some(item => item.workItemId === workItemId)) {
    throw new CollaborationEntityError('duplicate-id', `work item ${workItemId} already exists`)
  }
  if (!WORK_ITEM_KINDS.includes(input.kind)) {
    throw new CollaborationEntityError('invalid-input', `unknown work item kind ${String(input.kind)}`)
  }
  return {
    workItemId,
    title: requireText(input.title, 'title', MAX_TITLE),
    summary: input.summary === undefined ? '' : requireText(input.summary, 'summary', MAX_SUMMARY),
    kind: input.kind,
    meta: input.meta === undefined ? '' : requireText(input.meta, 'meta', MAX_META),
    createdAt: requireTimestamp(input.now, 'now'),
    updatedAt: requireTimestamp(input.now, 'now'),
  }
}

/** my-work 没有状态迁移：源工作台的处置动作只产生日志式反馈，不改状态。
 *
 *  这不是遗漏。加一个迁移图会造出「这条工作项从待处理变成了已完成」的语义，
 *  而源产品明确写着「不会变更任务、审批或真实会话」。改 kind 是另一件事，
 *  需要先有「处置」这个域概念——不在本批范围。 */

export function filterWorkItems(
  items: readonly WorkItemRecord[],
  filter: WorkItemKind | 'all',
  query?: string,
): readonly WorkItemRecord[] {
  const needle = (query ?? '').trim().toLocaleLowerCase('zh-CN')
  return items.filter(item => (
    (filter === 'all' || item.kind === filter)
    && (needle === '' || `${item.title} ${item.summary} ${item.meta}`.toLocaleLowerCase('zh-CN').includes(needle))
  ))
}
