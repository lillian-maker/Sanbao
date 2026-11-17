/** ADR-0493 D13 (A02): run metrics from the host projections, recorded once per turn.
 *
 *  The projection parse is closed-world (a malformed block is null, never zero), the JSONL ledger
 *  writes exactly one row per turn-end edge, and the run monitor only turns `read` when a record
 *  actually carried tokens or a context breakdown.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import type { SessionChannelStatus } from '../src/appservice/contracts.js'
import { contextBreakdownOf, tokenUsageOf } from '../src/main/session-channel-fold.js'
import { shapeRunMonitor } from '../src/main/run-monitor.js'
import { createRunTelemetry } from '../src/main/run-telemetry.js'

const roots: string[] = []
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }) })

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'sage-telemetry-'))
  roots.push(root)
  return root
}

const projections = (values: Record<string, unknown>): unknown => ({ asOfSeq: 9, values })

function status(overrides: Partial<SessionChannelStatus>): SessionChannelStatus {
  return {
    state: 'read', sessionId: 'session:one', execution: 'idle', lastTurnEnd: 'completed',
    lastTurnEndEdge: '7:completed', transcript: [], reconciled: false, streamBroken: false,
    code: null, records: 4, unapplied: 0, paused: false, pending: [],
    contextUsage: { pressureTokens: 900, contextWindow: 64000 },
    tokenUsage: { uncachedInputTokens: 1200, outputTokens: 340, cacheReadTokens: 8000, cacheWriteTokens: 500 },
    contextBreakdown: { systemTokens: 300, toolsTokens: 200, messageTokens: 700 },
    ...overrides,
  } as unknown as SessionChannelStatus
}

describe('token and context projections (ADR-0493 D13)', () => {
  it('reads the tokenUsage and contextBreakdown projections from the nested snapshot block', () => {
    const block = projections({
      tokenUsage: { uncachedInputTokens: 1200, outputTokens: 340, cacheReadTokens: 8000, cacheWriteTokens: 500 },
      contextBreakdown: { systemTokens: 300, toolsTokens: 200, messageTokens: 700 },
    })
    expect(tokenUsageOf(block)).toEqual({ uncachedInputTokens: 1200, outputTokens: 340, cacheReadTokens: 8000, cacheWriteTokens: 500 })
    expect(contextBreakdownOf(block)).toEqual({ systemTokens: 300, toolsTokens: 200, messageTokens: 700 })
  })

  it('returns null for a missing or malformed projection — never zero', () => {
    expect(tokenUsageOf(undefined)).toBeNull()
    expect(tokenUsageOf(projections({}))).toBeNull()
    expect(tokenUsageOf(projections({ tokenUsage: { uncachedInputTokens: -1, outputTokens: 2 } }))).toBeNull()
    expect(contextBreakdownOf(projections({ contextBreakdown: { systemTokens: 1, toolsTokens: 2 } }))).toBeNull()
    expect(contextBreakdownOf(projections({ contextBreakdown: 'nope' }))).toBeNull()
  })
})

describe('run telemetry ledger (ADR-0493 D13)', () => {
  it('appends one row per new turn end and returns its facts', () => {
    const root = tempRoot()
    const telemetry = createRunTelemetry(root, { now: () => '2026-11-17T08:00:00.000Z' })
    const first = telemetry.factsFor('matter:one', status({}))
    expect(first).toEqual({
      tokens: { uncachedInputTokens: 1200, outputTokens: 340, cacheReadTokens: 8000, cacheWriteTokens: 500 },
      context: { systemTokens: 300, toolsTokens: 200, messageTokens: 700 },
      at: '2026-11-17T08:00:00.000Z',
    })
    // A repeated poll for the same turn writes nothing.
    expect(telemetry.factsFor('matter:one', status({}))).toEqual(first)
    // A new edge is a new row.
    telemetry.factsFor('matter:one', status({ lastTurnEndEdge: '8:error', lastTurnEnd: 'error' }))
    const lines = readFileSync(telemetry.filePath, 'utf8').trim().split('\n')
    expect(lines).toHaveLength(2)
    const rows = lines.map((line) => JSON.parse(line) as Record<string, unknown>)
    expect(rows.map((row) => row.turnEndEdge)).toEqual(['7:completed', '8:error'])
    expect(rows[0]?.schema).toBe('sage.run-telemetry.v1')
    expect(rows[1]?.endKind).toBe('error')
  })

  it('writes no row and returns no facts when the projection carried nothing', () => {
    const root = tempRoot()
    const telemetry = createRunTelemetry(root)
    expect(telemetry.factsFor('matter:one', status({ tokenUsage: null, contextBreakdown: null }))).toBeUndefined()
    expect(telemetry.factsFor('matter:one', status({ state: 'unavailable' }))).toBeUndefined()
    // A turn with no numbers is still a durable turn fact.
    expect(readFileSync(telemetry.filePath, 'utf8').trim().split('\n')).toHaveLength(1)
  })
})

describe('run monitor reads the recorded facts (ADR-0493 D13)', () => {
  it('turns consumed/context to read only when facts exist', () => {
    const facts = {
      tokens: { uncachedInputTokens: 1200, outputTokens: 340, cacheReadTokens: 8000, cacheWriteTokens: 500 },
      context: { systemTokens: 300, toolsTokens: 200, messageTokens: 700 },
      at: '2026-11-17T08:00:00.000Z',
    }
    const monitor = shapeRunMonitor('matter:one', status({}), facts)
    expect(monitor.budget.consumed).toMatchObject({ state: 'read', at: facts.at, tokens: facts.tokens })
    expect(monitor.context).toMatchObject({
      state: 'read',
      breakdown: facts.context,
      pressure: { pressureTokens: 900, contextWindow: 64000 },
      compaction: 'unknown',
    })
    // Reserved and billed stay unknown: an estimate is not a bill.
    expect(monitor.budget.reserved.state).toBe('unknown')
    expect(monitor.budget.billed.state).toBe('unknown')
  })

  it('keeps both axes unknown when no facts were recorded', () => {
    const monitor = shapeRunMonitor('matter:one', status({}))
    expect(monitor.budget.consumed).toEqual({ state: 'unknown', reason: 'usage-provider-unavailable' })
    expect(monitor.context).toEqual({ state: 'unknown', reason: 'context-usage-unavailable', compaction: 'unknown' })
  })
})
