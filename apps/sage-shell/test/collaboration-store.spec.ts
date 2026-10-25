import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, symlinkSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, it } from 'vitest'

import {
  CollaborationEntityError,
  createIssue,
  createProject,
  filterProjects,
  issueCountByProject,
  transitionIssue,
  transitionProject,
} from '../src/domain/collaboration.js'
import {
  addIssue,
  addProject,
  collaborationIndexPath,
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
    assert.deepEqual(readCollaboration(root), { state: 'read', projects: [], issues: [] })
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
