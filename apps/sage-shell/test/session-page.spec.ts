import { describe, expect, it, vi } from 'vitest'

import { resolveBridgeCall } from '../src/host/bridge-endpoints.js'
import { createSessionPageSource } from '../src/host/session-page.js'

const event = (seq: number, type: string, extra: Record<string, unknown> = {}) => ({
  seq,
  type,
  data: {},
  ...extra,
})

describe('the Sage-owned session page source', () => {
  it('reads the latest cut from one immutable observation and releases it once', async () => {
    const dispose = vi.fn()
    const events = [
      event(0, 'turn/start'),
      event(1, 'user/message', { surfaceOp: 'append' }),
      event(2, 'assistant/message', { surfaceOp: 'append' }),
    ]
    const observeSession = vi.fn(async () => ({
      source: 'live' as const,
      header: {
        version: 4,
        id: 'session:one',
        createdAt: 1,
        cwd: '/synthetic/workspace',
        isSeeded: false,
      },
      inheritedEventCount: 0,
      events,
      cursor: 2,
      retain: () => { throw new Error('not used') },
      [Symbol.dispose]: dispose,
    }))
    const source = createSessionPageSource(Buffer.alloc(32, 7))
    const signal = new AbortController().signal

    const outcome = await source.read(
      { observeSession },
      { sessionId: 'session:one', maxMessages: 50 },
      signal,
    )

    expect(outcome).toMatchObject({
      ok: true,
      result: {
        records: events.map((entry) => ({ type: 'event', event: entry })),
        hasMore: false,
        resolvedThroughSeq: 2,
      },
    })
    expect(outcome.ok && outcome.result.sourceRef).toMatch(/^[A-Za-z0-9_-]{43}$/u)
    expect(observeSession).toHaveBeenCalledOnce()
    expect(observeSession).toHaveBeenCalledWith('session:one', {
      signal,
      projectionMode: 'none',
    })
    expect(dispose).toHaveBeenCalledOnce()
  })

  it('keeps one sourceRef across an append and refuses a changed header', async () => {
    const observation = (cwd: string, events: ReturnType<typeof event>[]) => ({
      source: 'live' as const,
      header: { version: 4, id: 'session:one', createdAt: 1, cwd, isSeeded: false },
      inheritedEventCount: 0,
      events,
      cursor: events.length - 1,
      retain: () => { throw new Error('not used') },
      [Symbol.dispose]: vi.fn(),
    })
    const source = createSessionPageSource(Buffer.alloc(32, 3))
    const signal = new AbortController().signal
    const first = [
      event(0, 'turn/start'),
      event(1, 'user/message', { surfaceOp: 'append' }),
      event(2, 'assistant/message', { surfaceOp: 'append' }),
    ]
    const opening = await source.read({ observeSession: async () => observation('/synthetic/workspace', first) },
      { sessionId: 'session:one', maxMessages: 50 }, signal)
    expect(opening.ok).toBe(true)
    if (!opening.ok) return
    const continued = await source.read(
      { observeSession: async () => observation('/synthetic/workspace', [...first, event(3, 'turn/end')]) },
      { sessionId: 'session:one', throughSeq: 2, expectedSourceRef: opening.result.sourceRef, beforeSeq: 3, maxMessages: 50 },
      signal,
    )
    expect(continued).toMatchObject({ ok: true, result: { resolvedThroughSeq: 2, sourceRef: opening.result.sourceRef } })

    const moved = await source.read(
      { observeSession: async () => observation('/synthetic/other', [...first]) },
      { sessionId: 'session:one', throughSeq: 2, expectedSourceRef: opening.result.sourceRef, maxMessages: 50 },
      signal,
    )
    expect(moved).toEqual({ ok: false, code: 'bridge-session-page-source-mismatch' })
  })

  it('names every refusal and releases the lease once on each path', async () => {
    const dispose = vi.fn()
    const source = createSessionPageSource(Buffer.alloc(32, 5))
    const signal = new AbortController().signal
    const observation = (cursor: number, events: ReturnType<typeof event>[]) => ({
      source: 'live' as const,
      header: { version: 4, id: 'session:one', createdAt: 1, isSeeded: false },
      inheritedEventCount: 0,
      events,
      cursor,
      retain: () => { throw new Error('not used') },
      [Symbol.dispose]: dispose,
    })
    const at = (value: unknown) => ({ observeSession: async () => value })
    // A cut past the observation cursor is its own refusal.
    expect(await source.read(at(observation(0, [event(0, 'turn/start')])),
      { sessionId: 'session:one', throughSeq: 4 }, signal)).toEqual({ ok: false, code: 'bridge-session-page-cut-invalid' })
    // A contradictory cursor is not repaired.
    expect(await source.read(at(observation(2, [event(0, 'turn/start')])),
      { sessionId: 'session:one' }, signal)).toEqual({ ok: false, code: 'bridge-session-page-invalid' })
    // A10: a subagent child is readable by id — its header names the parent it came from, and
    // its events are read exactly like a root session's.
    expect(await source.read(at({ ...observation(0, [event(0, 'turn/start')]), header: {
      version: 4, id: 'session:one', createdAt: 1, isSeeded: false, origin: 'subagent', parentSession: 'session:parent',
    } }), { sessionId: 'session:one' }, signal)).toMatchObject({ ok: true })
    // The pinned query's not-found code keeps its identity.
    const notFound = Object.assign(new Error('session "session:one" not found'), { code: 'SESSION_QUERY_SESSION_NOT_FOUND' })
    expect(await source.read({ observeSession: async () => { throw notFound } },
      { sessionId: 'session:one' }, signal)).toEqual({ ok: false, code: 'bridge-session-unknown' })
    // Any other query failure is the generic provider failure.
    expect(await source.read({ observeSession: async () => { throw new Error('boom') } },
      { sessionId: 'session:one' }, signal)).toEqual({ ok: false, code: 'bridge-provider-failed' })
    // An empty log resolves to -1 and releases the lease.
    const empty = await source.read(at(observation(-1, [])), { sessionId: 'session:one' }, signal)
    expect(empty).toMatchObject({ ok: true, result: { records: [], hasMore: false, resolvedThroughSeq: -1 } })
    // Exactly one release per observation that was actually obtained (5 here: cut, invalid,
    // subagent, empty; the two thrown queries never produced an observation).
    expect(dispose).toHaveBeenCalledTimes(4)
  })

  it('routes an omitted cut through sessionQuery instead of the explicit-cut controller', async () => {
    const dispose = vi.fn()
    const observeSession = vi.fn(async () => ({
      source: 'prepared' as const,
      header: {
        version: 4,
        id: 'session:one',
        createdAt: 1,
        cwd: '/synthetic/workspace',
        isSeeded: false,
      },
      inheritedEventCount: 0,
      events: [event(0, 'turn/start')],
      cursor: 0,
      retain: () => { throw new Error('not used') },
      [Symbol.dispose]: dispose,
    }))
    const controllerPage = vi.fn()
    const ctx = {
      get(name: string) {
        if (name === 'sessionQuery') return { observeSession }
        if (name === 'sessionController') return { page: controllerPage }
        return undefined
      },
    }
    const pageSource = createSessionPageSource(Buffer.alloc(32, 9))

    const outcome = await resolveBridgeCall(
      ctx,
      'session/page',
      [{ sessionId: 'session:one', maxMessages: 50 }],
      { pageSource },
    )

    expect(outcome).toMatchObject({
      ok: true,
      result: { resolvedThroughSeq: 0, hasMore: false },
    })
    expect(observeSession).toHaveBeenCalledOnce()
    expect(controllerPage).not.toHaveBeenCalled()
    expect(dispose).toHaveBeenCalledOnce()
  })
})
