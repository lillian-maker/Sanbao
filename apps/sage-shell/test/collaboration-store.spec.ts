import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, symlinkSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, it } from 'vitest'

import {
  CollaborationEntityError,
  createDiscussion,
  createIssue,
  createProject,
  createWorkItem,
  filterDiscussions,
  filterProjects,
  filterWorkItems,
  issueCountByProject,
  transitionDiscussion,
  transitionIssue,
  transitionProject,
} from '../src/domain/collaboration.js'
import {
  addDiscussion,
  addWorkItem,
  addIssue,
  addProject,
  collaborationIndexPath,
  moveDiscussion,
  moveIssue,
  moveProject,
  readCollaboration,
} from '../src/persistence/collaboration-store.js'

const NOW = '2026-10-25T08:00:00.000Z'
const LATER = '2026-10-25T09:30:00.000Z'

describe('collaboration domain', () => {
  it('creates a project with a default backlog status and validates input', () => {
    const project = createProject({ projectId: 'p1', title: '发布前页面核对', now: NOW }, [])
    assert.equal(project.status, 'backlog')
    assert.equal(project.title, '发布前页面核对')
    assert.equal(project.createdAt, NOW)

    assert.throws(
      () => createProject({ projectId: 'p2', title: '   ', now: NOW }, []),
      (error: unknown) => error instanceof CollaborationEntityError && error.code === 'invalid-input',
    )
    assert.throws(
      () => createProject({ projectId: 'bad id!', title: 'x', now: NOW }, []),
      (error: unknown) => error instanceof CollaborationEntityError && error.code === 'invalid-input',
    )
    assert.throws(
      () => createProject({ projectId: 'p1', title: 'x', now: NOW }, [project]),
      (error: unknown) => error instanceof CollaborationEntityError && error.code === 'duplicate-id',
    )
  })

  it('enforces the project transition graph instead of accepting any status', () => {
    const project = createProject({ projectId: 'p1', title: 'x', now: NOW }, [])
    const active = transitionProject(project, 'active', LATER)
    assert.equal(active.status, 'active')
    assert.equal(active.updatedAt, LATER)

    // backlog -> done 不在图里：必须先 active
    assert.throws(
      () => transitionProject(project, 'done', LATER),
      (error: unknown) => error instanceof CollaborationEntityError && error.code === 'invalid-transition',
    )
    // 同状态是幂等的，不改 updatedAt
    assert.equal(transitionProject(active, 'active', LATER), active)
  })

  it('rejects an issue whose project does not exist', () => {
    assert.throws(
      () => createIssue({ issueId: 'i1', projectId: 'missing', title: 'x', now: NOW }, [], []),
      (error: unknown) => error instanceof CollaborationEntityError && error.code === 'reference-mismatch',
    )
  })

  it('links an issue to its project and applies the issue transition graph', () => {
    const project = createProject({ projectId: 'p1', title: 'x', now: NOW }, [])
    const issue = createIssue({ issueId: 'i1', projectId: 'p1', title: '核对入口', now: NOW }, [], [project])
    assert.equal(issue.projectId, 'p1')
    assert.equal(issue.status, 'backlog')
    assert.throws(
      () => transitionIssue(issue, 'review', LATER),
      (error: unknown) => error instanceof CollaborationEntityError && error.code === 'invalid-transition',
    )
  })

  it('filters projects by status and query the way the source workbench filters do', () => {
    const projects = [
      createProject({ projectId: 'p1', title: '发布前页面核对', summary: '汇总入口', now: NOW }, []),
      createProject({ projectId: 'p2', title: '移动协作流程', status: 'active', now: NOW }, []),
    ]
    assert.equal(filterProjects(projects, 'all').length, 2)
    assert.equal(filterProjects(projects, 'active').length, 1)
    assert.equal(filterProjects(projects, 'all', '移动').length, 1)
    assert.equal(filterProjects(projects, 'all', '不存在的词').length, 0)
  })

  it('counts issues per project for the list meta', () => {
    const project = createProject({ projectId: 'p1', title: 'x', now: NOW }, [])
    const issues = [
      createIssue({ issueId: 'i1', projectId: 'p1', title: 'a', now: NOW }, [], [project]),
      createIssue({ issueId: 'i2', projectId: 'p1', title: 'b', now: NOW }, [], [project]),
    ]
    assert.equal(issueCountByProject(issues, 'p1'), 2)
    assert.equal(issueCountByProject(issues, 'p2'), 0)
  })
})

describe('collaboration store', () => {
  let root: string

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'sage-collab-'))
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('reads an absent index as an honest empty collection, not unavailable', () => {
    assert.deepEqual(readCollaboration(root), { state: 'read', projects: [], issues: [], discussions: [], workItems: [] })
  })

  it('persists a project and reads it back in a fresh read', () => {
    const created = addProject(root, { projectId: 'p1', title: '发布前页面核对', now: NOW })
    assert.equal(created.state, 'committed')
    const read = readCollaboration(root)
    assert.equal(read.state, 'read')
    assert.ok(read.state === 'read')
    assert.equal(read.projects.length, 1)
    assert.equal(read.projects[0]?.projectId, 'p1')
  })

  it('persists an issue only against an existing project, and rejects the dangling case', () => {
    addProject(root, { projectId: 'p1', title: 'x', now: NOW })
    const ok = addIssue(root, { issueId: 'i1', projectId: 'p1', title: 'a', now: NOW })
    assert.equal(ok.state, 'committed')

    const dangling = addIssue(root, { issueId: 'i2', projectId: 'nope', title: 'b', now: NOW })
    assert.equal(dangling.state, 'rejected')
    assert.ok(dangling.state === 'rejected')
    assert.equal(dangling.code, 'reference-mismatch')

    // 拒绝不得半写：索引里仍然只有 1 条 issue
    const read = readCollaboration(root)
    assert.ok(read.state === 'read')
    assert.equal(read.issues.length, 1)
  })

  it('moves a project through the graph and rejects an illegal move without writing', () => {
    addProject(root, { projectId: 'p1', title: 'x', now: NOW })
    const illegal = moveProject(root, { projectId: 'p1', status: 'done', now: LATER })
    assert.equal(illegal.state, 'rejected')
    assert.ok(illegal.state === 'rejected')
    assert.equal(illegal.code, 'invalid-transition')

    const afterIllegal = readCollaboration(root)
    assert.ok(afterIllegal.state === 'read')
    assert.equal(afterIllegal.projects[0]?.status, 'backlog')

    const legal = moveProject(root, { projectId: 'p1', status: 'active', now: LATER })
    assert.equal(legal.state, 'committed')
    const afterLegal = readCollaboration(root)
    assert.ok(afterLegal.state === 'read')
    assert.equal(afterLegal.projects[0]?.status, 'active')
  })

  it('rejects a move for an unknown id instead of throwing', () => {
    const result = moveProject(root, { projectId: 'ghost', status: 'active', now: NOW })
    assert.equal(result.state, 'rejected')
    assert.ok(result.state === 'rejected')
    assert.equal(result.code, 'not-found')
  })

  it('reports a malformed index as unavailable, never as an empty collection', () => {
    const path = collaborationIndexPath(root)
    mkdirSync(join(root, 'collaboration'), { recursive: true })
    writeFileSync(path, '{ this is not json', 'utf8')
    assert.deepEqual(readCollaboration(root), { state: 'unavailable', reason: 'collaboration-store-unavailable' })
  })

  it('reports an index with the wrong schema as unavailable', () => {
    const path = collaborationIndexPath(root)
    mkdirSync(join(root, 'collaboration'), { recursive: true })
    writeFileSync(path, JSON.stringify({ schema: 'something-else', projects: [], issues: [] }), 'utf8')
    assert.deepEqual(readCollaboration(root), { state: 'unavailable', reason: 'collaboration-store-unavailable' })
  })

  it('reports a symlinked index as unavailable instead of following it', () => {
    const path = collaborationIndexPath(root)
    mkdirSync(join(root, 'collaboration'), { recursive: true })
    const target = join(root, 'elsewhere.json')
    writeFileSync(target, JSON.stringify({ schema: 'sage.collaboration.index.v1', projects: [], issues: [] }), 'utf8')
    symlinkSync(target, path)
    assert.deepEqual(readCollaboration(root), { state: 'unavailable', reason: 'collaboration-store-unavailable' })
  })
})

describe('discussion domain (QDR.P08)', () => {
  let root: string
  beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'sage-disc-')) })
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  it('creates a discussion with the source workbench three-state vocabulary', () => {
    const d = createDiscussion({ discussionId: 'd1', title: '发布流程需要确认', now: NOW }, [])
    assert.equal(d.status, 'open')
    assert.equal(d.participantCount, 0)
    assert.equal(d.messageCount, 0)
    assert.throws(
      () => createDiscussion({ discussionId: 'd2', title: 'x', status: 'active' as never, now: NOW }, []),
      (error: unknown) => error instanceof CollaborationEntityError && error.code === 'invalid-input',
    )
  })

  it('enforces the discussion graph: resolved must reopen through open', () => {
    const d = createDiscussion({ discussionId: 'd1', title: 'x', now: NOW }, [])
    const waiting = transitionDiscussion(d, 'waiting', LATER)
    assert.equal(waiting.status, 'waiting')
    const resolved = transitionDiscussion(waiting, 'resolved', LATER)
    assert.equal(resolved.status, 'resolved')
    // resolved -> waiting is not in the graph: it has to pass through open first.
    assert.throws(
      () => transitionDiscussion(resolved, 'waiting', LATER),
      (error: unknown) => error instanceof CollaborationEntityError && error.code === 'invalid-transition',
    )
    assert.equal(transitionDiscussion(resolved, 'open', LATER).status, 'open')
  })

  it('counts participants and messages as bounded integers', () => {
    assert.throws(
      () => createDiscussion({ discussionId: 'd1', title: 'x', participantCount: -1, now: NOW }, []),
      (error: unknown) => error instanceof CollaborationEntityError && error.code === 'invalid-input',
    )
    assert.throws(
      () => createDiscussion({ discussionId: 'd1', title: 'x', messageCount: 1.5, now: NOW }, []),
      (error: unknown) => error instanceof CollaborationEntityError && error.code === 'invalid-input',
    )
  })

  it('filters discussions by status and query', () => {
    const a = createDiscussion({ discussionId: 'd1', title: '发布流程需要确认', summary: '预览入口', now: NOW }, [])
    const b = createDiscussion({ discussionId: 'd2', title: '范围边界补充', status: 'waiting', now: NOW }, [a])
    assert.equal(filterDiscussions([a, b], 'all').length, 2)
    assert.equal(filterDiscussions([a, b], 'waiting').length, 1)
    assert.equal(filterDiscussions([a, b], 'all', '边界').length, 1)
  })

  it('persists a discussion and moves it through the graph without half-writing', () => {
    const created = addDiscussion(root, { discussionId: 'd1', title: '发布流程', now: NOW })
    assert.equal(created.state, 'committed')
    const read = readCollaboration(root)
    assert.ok(read.state === 'read')
    assert.equal(read.discussions.length, 1)

    const illegal = moveDiscussion(root, { discussionId: 'd1', status: 'resolved', now: LATER })
    assert.equal(illegal.state, 'committed')
    const after = readCollaboration(root)
    assert.ok(after.state === 'read')
    assert.equal(after.discussions[0]?.status, 'resolved')

    const back = moveDiscussion(root, { discussionId: 'd1', status: 'waiting', now: LATER })
    assert.equal(back.state, 'rejected')
    assert.ok(back.state === 'rejected')
    assert.equal(back.code, 'invalid-transition')
    const still = readCollaboration(root)
    assert.ok(still.state === 'read')
    assert.equal(still.discussions[0]?.status, 'resolved')
  })

  it('reads a pre-P08 index (no discussions key) as an honest empty collection', () => {
    const path = collaborationIndexPath(root)
    mkdirSync(join(root, 'collaboration'), { recursive: true })
    writeFileSync(path, JSON.stringify({ schema: 'sage.collaboration.index.v1', projects: [], issues: [] }), 'utf8')
    const read = readCollaboration(root)
    assert.ok(read.state === 'read')
    assert.deepEqual(read.discussions, [])
  })
})

describe('work item domain (QDR.P09)', () => {
  let root: string
  beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'sage-work-')) })
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  it('creates a work item whose kind is its filter, and refuses an unknown kind', () => {
    const item = createWorkItem({ workItemId: 'w1', title: '审阅：多窗格侧聊工作面', kind: 'needs', now: NOW }, [])
    assert.equal(item.kind, 'needs')
    assert.equal(item.summary, '')
    assert.equal(item.meta, '')
    // A work item has no status field at all — the absence is the contract.
    assert.equal('status' in item, false)

    assert.throws(
      () => createWorkItem({ workItemId: 'w2', title: 't', kind: 'done' as never, now: NOW }, []),
      CollaborationEntityError,
    )
    assert.throws(
      () => createWorkItem({ workItemId: 'w1', title: '重复', kind: 'updates', now: NOW }, [item]),
      CollaborationEntityError,
    )
  })

  it('filters work items by kind and by free text over title/summary/meta', () => {
    const a = createWorkItem({ workItemId: 'a', title: '审阅：侧聊', kind: 'needs', meta: '今天 · 设计评审', now: NOW }, [])
    const b = createWorkItem({ workItemId: 'b', title: '澄清：视觉参考', kind: 'clarification', meta: '本周 · 取证边界', now: NOW }, [])
    const c = createWorkItem({ workItemId: 'c', title: '动态：目录回归', kind: 'updates', meta: '刚刚 · 本地回放', now: NOW }, [])
    const all = [a, b, c]

    assert.equal(filterWorkItems(all, 'all').length, 3)
    assert.equal(filterWorkItems(all, 'needs').length, 1)
    assert.equal(filterWorkItems(all, 'clarification').length, 1)
    // Three kinds, three distinct result sets: no kind is a synonym for another.
    assert.deepEqual(filterWorkItems(all, 'needs').map(i => i.workItemId), ['a'])
    assert.deepEqual(filterWorkItems(all, 'updates').map(i => i.workItemId), ['c'])
    // The query reaches meta, which is where the source workbench puts its context line.
    assert.equal(filterWorkItems(all, 'all', '取证边界').length, 1)
    assert.equal(filterWorkItems(all, 'needs', '目录回归').length, 0)
  })

  it('persists a work item and reads it back in a fresh read', () => {
    const created = addWorkItem(root, { workItemId: 'w1', title: '审阅：多窗格侧聊工作面', kind: 'needs', meta: '今天 · 设计评审', now: NOW })
    assert.equal(created.state, 'committed')
    const read = readCollaboration(root)
    assert.ok(read.state === 'read')
    assert.equal(read.workItems.length, 1)
    assert.equal(read.workItems[0]?.kind, 'needs')
    assert.equal(read.workItems[0]?.meta, '今天 · 设计评审')
  })

  it('reads a pre-P09 index (no workItems key) as an honest empty collection', () => {
    const path = collaborationIndexPath(root)
    mkdirSync(join(root, 'collaboration'), { recursive: true })
    writeFileSync(path, JSON.stringify({ schema: 'sage.collaboration.index.v1', projects: [], issues: [], discussions: [] }), 'utf8')
    const read = readCollaboration(root)
    assert.ok(read.state === 'read')
    assert.deepEqual(read.workItems, [])
    // The older collections are still there: adding a key must not drop the existing ones.
    assert.deepEqual(read.discussions, [])
  })

  it('ADR-0392 D1: treats invalid UTF-8 in collaboration/index.json as unavailable and refuses to overwrite it', () => {
    const path = collaborationIndexPath(root)
    mkdirSync(join(root, 'collaboration'), { recursive: true })
    const raw = Buffer.concat([
      Buffer.from('{"schema":"sage.collaboration.index.v1","projects":[{"projectId":"p1","title":"项目-'),
      Buffer.from([0xff]),
      Buffer.from('","summary":"","status":"backlog","createdAt":"2026-10-25T08:00:00.000Z","updatedAt":"2026-10-25T08:00:00.000Z"}],"issues":[],"discussions":[],"workItems":[]}'),
    ])
    writeFileSync(path, raw)
    assert.deepEqual(readCollaboration(root), { state: 'unavailable', reason: 'collaboration-store-unavailable' })
    assert.deepEqual(addWorkItem(root, { workItemId: 'w1', title: '不该覆盖', kind: 'needs', now: NOW }), {
      state: 'unavailable',
      reason: 'collaboration-store-unavailable',
    })
  })

  it('ADR-0426 D7: rejects non-array discussions/workItems or non-record elements as unavailable instead of folding to empty and overwriting', () => {
    const path = collaborationIndexPath(root)
    mkdirSync(join(root, 'collaboration'), { recursive: true })
    for (const payload of [
      { schema: 'sage.collaboration.index.v1', projects: [], issues: [], discussions: 'corrupt', workItems: [] },
      { schema: 'sage.collaboration.index.v1', projects: [], issues: [], discussions: [], workItems: 42 },
      { schema: 'sage.collaboration.index.v1', projects: [null], issues: [], discussions: [], workItems: [] },
    ]) {
      const text = JSON.stringify(payload)
      writeFileSync(path, text, 'utf8')
      assert.deepEqual(readCollaboration(root), { state: 'unavailable', reason: 'collaboration-store-unavailable' })
      assert.deepEqual(addWorkItem(root, { workItemId: 'w1', title: '不该覆盖', kind: 'needs', now: NOW }), {
        state: 'unavailable',
        reason: 'collaboration-store-unavailable',
      })
    }
  })
})
