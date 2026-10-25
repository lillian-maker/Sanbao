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
