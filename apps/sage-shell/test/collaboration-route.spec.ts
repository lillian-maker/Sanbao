import assert from 'node:assert/strict'
import { describe, it } from 'vitest'

import { parseCollaborationWrite } from '../src/appservice/route-skeleton.js'

const body = (value: unknown) => JSON.stringify(value)

describe('parseCollaborationWrite', () => {
  it('accepts a minimal project create and applies no default status itself', () => {
    assert.deepEqual(
      parseCollaborationWrite(body({ kind: 'project-create', projectId: 'p1', title: '发布前页面核对' })),
      { kind: 'project-create', projectId: 'p1', title: '发布前页面核对' },
    )
  })

  it('accepts project create with an explicit summary and status', () => {
    const parsed = parseCollaborationWrite(body({
      kind: 'project-create', projectId: 'p1', title: 't', summary: 's', status: 'active',
    }))
    assert.deepEqual(parsed, { kind: 'project-create', projectId: 'p1', title: 't', summary: 's', status: 'active' })
  })

  it('rejects a project create carrying a field from another kind', () => {
    // `issueId` belongs to issue-create: a body must not smuggle a foreign field.
    assert.equal(parseCollaborationWrite(body({
      kind: 'project-create', projectId: 'p1', title: 't', issueId: 'i1',
    })), undefined)
  })

  it('rejects a caller-supplied timestamp on any kind', () => {
    assert.equal(parseCollaborationWrite(body({
      kind: 'project-create', projectId: 'p1', title: 't', now: '2026-10-25T00:00:00.000Z',
    })), undefined)
    assert.equal(parseCollaborationWrite(body({
      kind: 'project-move', projectId: 'p1', status: 'active', now: '2026-10-25T00:00:00.000Z',
    })), undefined)
  })

  it('rejects an unknown status and an unknown kind', () => {
    assert.equal(parseCollaborationWrite(body({ kind: 'project-move', projectId: 'p1', status: 'shipped' })), undefined)
    assert.equal(parseCollaborationWrite(body({ kind: 'project-delete', projectId: 'p1' })), undefined)
  })

  it('rejects an id that does not match the store grammar', () => {
    for (const projectId of ['', ' spaced ', 'has space', 'bad!', 'x'.repeat(65)]) {
      assert.equal(
        parseCollaborationWrite(body({ kind: 'project-create', projectId, title: 't' })),
        undefined,
        projectId,
      )
    }
  })

  it('rejects an empty or over-long title and an empty summary', () => {
    assert.equal(parseCollaborationWrite(body({ kind: 'project-create', projectId: 'p1', title: '   ' })), undefined)
    assert.equal(parseCollaborationWrite(body({ kind: 'project-create', projectId: 'p1', title: 'x'.repeat(201) })), undefined)
    assert.equal(parseCollaborationWrite(body({ kind: 'project-create', projectId: 'p1', title: 't', summary: '' })), undefined)
  })

  it('accepts an issue create only with its own exact key set', () => {
    assert.deepEqual(
      parseCollaborationWrite(body({ kind: 'issue-create', issueId: 'i1', projectId: 'p1', title: 'a' })),
      { kind: 'issue-create', issueId: 'i1', projectId: 'p1', title: 'a' },
    )
    // project-create's key `summary` alone is allowed; a stray field is not.
    assert.equal(parseCollaborationWrite(body({
      kind: 'issue-create', issueId: 'i1', projectId: 'p1', title: 'a', status: 'active', summary: 's', extra: 1,
    })), undefined)
  })

  it('accepts both move kinds with exactly three keys', () => {
    assert.deepEqual(
      parseCollaborationWrite(body({ kind: 'project-move', projectId: 'p1', status: 'review' })),
      { kind: 'project-move', projectId: 'p1', status: 'review' },
    )
    assert.deepEqual(
      parseCollaborationWrite(body({ kind: 'issue-move', issueId: 'i1', status: 'done' })),
      { kind: 'issue-move', issueId: 'i1', status: 'done' },
    )
    assert.equal(parseCollaborationWrite(body({ kind: 'issue-move', issueId: 'i1', status: 'done', projectId: 'p1' })), undefined)
  })

  it('rejects non-object, array and malformed JSON bodies', () => {
    for (const raw of ['', 'null', '[]', '{', '"project"', '42']) {
      assert.equal(parseCollaborationWrite(raw), undefined, raw)
    }
  })
})

describe('parseCollaborationWrite — discussion kinds', () => {
  it('accepts a discussion create with its own three-state vocabulary absent', () => {
    assert.deepEqual(
      parseCollaborationWrite(body({ kind: 'discussion-create', discussionId: 'd1', title: '发布流程需要确认' })),
      { kind: 'discussion-create', discussionId: 'd1', title: '发布流程需要确认' },
    )
  })

  it('rejects a discussion create carrying a work-state status', () => {
    // 'active' belongs to project/issue; letting it through would make the store's graph meaningless.
    assert.equal(parseCollaborationWrite(body({
      kind: 'discussion-create', discussionId: 'd1', title: 't', status: 'active',
    })), undefined)
  })

  it('accepts only open/waiting/resolved on a discussion move', () => {
    for (const status of ['open', 'waiting', 'resolved']) {
      assert.deepEqual(
        parseCollaborationWrite(body({ kind: 'discussion-move', discussionId: 'd1', status })),
        { kind: 'discussion-move', discussionId: 'd1', status },
      )
    }
    assert.equal(parseCollaborationWrite(body({ kind: 'discussion-move', discussionId: 'd1', status: 'active' })), undefined)
    assert.equal(parseCollaborationWrite(body({ kind: 'discussion-move', discussionId: 'd1', status: 'done' })), undefined)
  })

  it('rejects a discussion move carrying a foreign field', () => {
    assert.equal(parseCollaborationWrite(body({
      kind: 'discussion-move', discussionId: 'd1', status: 'open', title: 't',
    })), undefined)
  })
})
