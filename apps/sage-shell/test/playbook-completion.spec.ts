/** ADR-0493 D12 (A01): a send ack is never completion.
 *
 *  These specs pin the one rule the Playbook runtime got wrong: `session.send` answers that the
 *  prompt entered the inbox, not that the turn ran. A step succeeds only after a NEW `turn/end`
 *  with a non-empty reply; every other ending is a named failure carrying its ack receipt.
 */
import { chmodSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import type { PlaybookOutcome, PlaybookRunStepRecord, SessionChannelStatus } from '../src/appservice/contracts.js'
import { createPlaybookWiring } from '../src/main/main-playbook-wiring.js'
import type { SagePaths } from '../src/profile/paths.js'

const roots: string[] = []
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }) })

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'sage-playbook-ack-'))
  chmodSync(root, 0o700)
  roots.push(root)
  return root
}

function status(overrides: Partial<SessionChannelStatus>): SessionChannelStatus {
  return {
    state: 'read', sessionId: 'session:one',
    reply: { text: null, endKind: null, failed: false, actions: [] },
    execution: 'idle', lastTurnEnd: null, lastTurnEndEdge: null,
    turnProcess: { durationMs: null, endedAt: null, iterations: null, fileWrites: [] },
    contextUsage: null, transcript: [], reconciled: false, streamBroken: false,
    code: null, records: 0, unapplied: 0, paused: false, pending: [],
    queue: { state: 'unavailable', occurrences: [], reason: 'test' },
    ...overrides,
  } as unknown as SessionChannelStatus
}

const accepted = { state: 'accepted', sessionId: 'session:one', requestId: 'request:one' } as const

async function runOneStep(options: {
  readonly send?: () => Promise<unknown>
  readonly reads?: readonly SessionChannelStatus[] | (() => SessionChannelStatus | undefined)
  readonly withRead?: boolean
}): Promise<PlaybookRunStepRecord> {
  const root = tempRoot()
  let readCalls = 0
  const reads = options.reads
  const readStatus = options.withRead === false
    ? undefined
    : async (): Promise<SessionChannelStatus> => {
        readCalls += 1
        const next = typeof reads === 'function'
          ? reads()
          : reads?.[Math.min(readCalls - 1, reads.length - 1)]
        return next ?? status({})
      }
  const wiring = createPlaybookWiring({ root } as SagePaths, {
    resolveWorkspaceRoot: () => root,
    turnTimeoutMs: 120,
    pollIntervalMs: 10,
    send: (options.send ?? (async () => accepted)) as never,
    ...(readStatus === undefined ? {} : { readStatus }),
  })
  const saved = wiring.playbookSave({ name: 'A01', steps: [{ instruction: 'do one thing' }] })
  if (saved.state !== 'saved') throw new Error('setup failed')
  const outcome = (await wiring.playbookRun({ playbookRef: saved.playbook.playbookRef })) as PlaybookOutcome
  if (outcome.state !== 'started') throw new Error('run did not start')
  return outcome.run.steps![0]!
}

describe('Playbook step completion (ADR-0493 D12)', () => {
  it('succeeds only after a new turn/end with a non-empty reply, keeping the ack separate', async () => {
    let call = 0
    const step = await runOneStep({
      reads: () => {
        call += 1
        // The first read is the pre-send baseline; every later read sees the finished turn.
        return call === 1 ? status({}) : status({ lastTurnEndEdge: '7:completed', lastTurnEnd: 'completed', reply: { text: '已完成', endKind: 'completed', failed: false, actions: [] } })
      },
    })
    expect(step.status).toBe('succeeded')
    expect(step.outputRef).toBe('session:one')
    expect(step.ackRef).toBe('request:one')
    expect(step.reason).toBeNull()
  })

  it('fails a turn that ended in error even though the send was accepted', async () => {
    let call = 0
    const step = await runOneStep({
      reads: () => {
        call += 1
        return call === 1 ? status({}) : status({ lastTurnEndEdge: '8:error', lastTurnEnd: 'error' })
      },
    })
    expect(step.status).toBe('failed')
    expect(step.reason).toBe('turn-error')
    expect(step.outputRef).toBeNull()
    expect(step.ackRef).toBe('request:one')
  })

  it('fails a completed turn whose reply is empty — an end is not proof of work', async () => {
    let call = 0
    const step = await runOneStep({
      reads: () => {
        call += 1
        return call === 1 ? status({}) : status({ lastTurnEndEdge: '9:completed', lastTurnEnd: 'completed', reply: { text: '   ', endKind: 'completed', failed: false, actions: [] } })
      },
    })
    expect(step.status).toBe('failed')
    expect(step.reason).toBe('turn-empty-reply')
  })

  it('fails with turn-timeout when no new turn end appears before the bound', async () => {
    const step = await runOneStep({ reads: () => status({}) })
    expect(step.status).toBe('failed')
    expect(step.reason).toBe('turn-timeout')
    expect(step.ackRef).toBe('request:one')
  })

  it('treats a deferred queue item as not started, never as success', async () => {
    const step = await runOneStep({
      send: async () => ({ state: 'deferred', itemId: 'item:one' }),
    })
    expect(step.status).toBe('failed')
    expect(step.reason).toBe('step-deferred')
    expect(step.ackRef).toBe('item:one')
  })

  it('fails closed with completion-unobservable when the wiring cannot read the session', async () => {
    const step = await runOneStep({ withRead: false })
    expect(step.status).toBe('failed')
    expect(step.reason).toBe('completion-unobservable')
    expect(step.ackRef).toBe('request:one')
  })
})
