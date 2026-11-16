import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createUnavailableFirstService } from '../src/appservice/composition.js'
import { handleSageServiceRequest } from '../src/appservice/route-skeleton.js'
import type { ReadoutCollaboration } from '../src/appservice/contracts.js'
import { addIssue, addProject, collaborationIndexPath } from '../src/persistence/collaboration-store.js'
import { withProjectionReadTestAdmission } from './support/projection-read-test-runner.js'

const NOW = '2026-10-25T08:00:00.000Z'
const caller = { correlation: 'corr-collab-read', bindingRef: 'corr-collab-read' } as never

/** Assemble the real service with a readout carrying the collaboration block the main assembly
 *  would produce. The frame policy is the only test seam, exactly as the knowledge chain spec does. */
function assemble(collaboration: ReadoutCollaboration): ReturnType<typeof createUnavailableFirstService> {
  return withProjectionReadTestAdmission(createUnavailableFirstService(
    { status: 'ready', message: 'ready', retryable: false },
    {
      readout: () => ({
        visibility: { organizationRef: null, organizationNote: 'policy-unreadable', responsiblePartyRoleRef: null, matterNote: 'projection-absent' },
        plugins: { state: 'unavailable', code: 'inventory-not-read', components: [], observation: { loaderPhase: null, runtimeGeneration: null, bootIdShort: null } },
        knowledge: { state: 'unavailable', reason: 'knowledge-store-unavailable' },
        collaboration,
        diagnostics: { appVersion: null, build: null, harnessVersion: null, protocolVersion: null, profileGeneration: null, manifestSha256Short: null, manifestVerified: false, dataRoot: '', lastError: null },
      }),
    },
  ))
}

async function readThroughRoute(collaboration: ReadoutCollaboration): Promise<string> {
  const response = await handleSageServiceRequest(
    new Request('dsh-app://app/.sage/state', { method: 'GET' }),
    { callerBinding: caller, providers: assemble(collaboration) },
  )
  return await response.text()
}

describe('collaboration readout rides /.sage/state', () => {
  let root: string

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'sage-collab-read-'))
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('reads an absent index as a read with zero rows through the real store', async () => {
    const { readCollaboration } = await import('../src/persistence/collaboration-store.js')
    const read = readCollaboration(root)
    assert.ok(read.state === 'read')
    assert.equal(read.projects.length, 0)
    assert.equal(read.issues.length, 0)
  })

  it('carries real projects and issues in the route body', async () => {
    addProject(root, { projectId: 'p1', title: '发布前页面核对', now: NOW })
    addIssue(root, { issueId: 'i1', projectId: 'p1', title: '核对入口', now: NOW })
    const { readCollaboration } = await import('../src/persistence/collaboration-store.js')
    const read = readCollaboration(root)
    assert.ok(read.state === 'read')

    const body = JSON.parse(await readThroughRoute({
      state: 'read', projects: read.projects, issues: read.issues,
    })) as { readoutCollaboration?: { state: string, projects: unknown[], issues: unknown[], discussions: unknown[] } }
    const carried = body.readout?.collaboration
    assert.ok(carried, JSON.stringify(body).slice(0, 400))
    assert.equal(carried.state, 'read')
    assert.equal(carried.projects.length, 1)
    assert.equal(carried.issues.length, 1)
  })

  it('carries the named unavailable instead of an empty list when the index is malformed', async () => {
    mkdirSync(join(root, 'collaboration'), { recursive: true })
    // Valid JSON but the wrong schema: this is the branch that decides whether a foreign document
    // is read as "no store" or as "no projects". Unparseable JSON would trip the catch instead and
    // prove nothing about the schema rule.
    writeFileSync(collaborationIndexPath(root), JSON.stringify({ schema: 'some-other.v9', projects: [], issues: [], discussions: [] }), 'utf8')
    const { readCollaboration } = await import('../src/persistence/collaboration-store.js')
    // The store must NOT hand back a `read` here: a foreign schema is unavailable, and the only
    // shape that proves it is the one the route would actually receive.
    const read = readCollaboration(root)
    assert.equal(read.state, 'unavailable', `store returned ${read.state} for a foreign schema`)

    const body = JSON.parse(await readThroughRoute(read)) as { readout?: { collaboration?: { state: string, reason?: string, projects?: unknown[] } } }
    const carried = body.readout?.collaboration
    assert.ok(carried, JSON.stringify(body).slice(0, 400))
    assert.equal(carried.state, 'unavailable')
    assert.equal(carried.reason, 'collaboration-store-unavailable')
    // The critical negative: "no store" must not be worded as "no projects".
    expect(carried.projects).toBeUndefined()
  })
})

describe('discussion readout (QDR.P08)', () => {
  it('carries discussions through /.sage/state alongside projects and issues', async () => {
    const root = await import('node:fs').then(fs => fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'sage-disc-ro-')))
    try {
      const { addDiscussion, readCollaboration } = await import('../src/persistence/collaboration-store.js')
      addDiscussion(root, { discussionId: 'd1', title: '发布流程需要确认', now: '2026-10-25T08:00:00.000Z' })
      const read = readCollaboration(root)
      assert.ok(read.state === 'read')
      const payload = JSON.parse(await readThroughRoute({
        state: 'read', projects: read.projects, issues: read.issues, discussions: read.discussions,
      })) as { readout?: { collaboration?: { discussions?: { discussionId: string, status: string }[] } } }
      const carried = payload.readout?.collaboration?.discussions
      assert.ok(carried, JSON.stringify(payload).slice(0, 400))
      expect(carried.length).toBe(1)
      expect(carried[0]!.discussionId).toBe('d1')
      expect(carried[0]!.status).toBe('open')
    } finally {
      await import('node:fs').then(fs => fs.rmSync(root, { recursive: true, force: true }))
    }
  })
})

describe('work item readout (QDR.P09)', () => {
  it('carries workItems through /.sage/state with the kind intact', async () => {
    const fs = await import('node:fs')
    const path = await import('node:path')
    const os = await import('node:os')
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sage-work-ro-'))
    try {
      const { addWorkItem, readCollaboration } = await import('../src/persistence/collaboration-store.js')
      addWorkItem(root, { workItemId: 'w1', title: '审阅：侧聊', kind: 'needs', meta: '今天 · 设计评审', now: '2026-10-25T08:00:00.000Z' })
      const read = readCollaboration(root)
      assert.ok(read.state === 'read')
      const payload = JSON.parse(await readThroughRoute({
        state: 'read', projects: read.projects, issues: read.issues, discussions: read.discussions, workItems: read.workItems,
      })) as { readout?: { collaboration?: { workItems?: { workItemId: string, kind: string, status?: string }[] } } }
      const carried = payload.readout?.collaboration?.workItems
      assert.ok(carried, JSON.stringify(payload).slice(0, 400))
      expect(carried.length).toBe(1)
      expect(carried[0]!.workItemId).toBe('w1')
      expect(carried[0]!.kind).toBe('needs')
      // The absence must survive the JSON round-trip: no status is invented in transit.
      expect(carried[0]!.status).toBeUndefined()
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('reports an empty workItems array on an absent index, not an omitted key', async () => {
    const fs = await import('node:fs')
    const path = await import('node:path')
    const os = await import('node:os')
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sage-work-empty-'))
    try {
      const { readCollaboration } = await import('../src/persistence/collaboration-store.js')
      const read = readCollaboration(root)
      assert.ok(read.state === 'read')
      const payload = JSON.parse(await readThroughRoute(read)) as { readout?: { collaboration?: { workItems?: unknown[] } } }
      expect(payload.readout?.collaboration?.workItems).toEqual([])
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})
