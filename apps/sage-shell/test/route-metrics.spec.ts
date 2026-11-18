import { describe, expect, it } from 'vitest'

import { aggregateRouteMetrics } from '../src/main/route-metrics.js'
import type { RunTelemetryRecord } from '../src/main/run-telemetry.js'

/** A17 step 2: buckets are per observed route; an unattributed row is counted as its own fact. */

const record = (over: Partial<RunTelemetryRecord> = {}): RunTelemetryRecord => ({
  schema: 'sage.run-telemetry.v1', at: '2026-11-18T00:00:00.000Z', matterRef: 'matter:1',
  sessionId: 's-1', route: 'deepseek/deepseek-chat', turnEndEdge: 'c1:completed', endKind: 'completed',
  tokens: { uncachedInputTokens: 10, outputTokens: 5, cacheReadTokens: 3, cacheWriteTokens: 1 },
  context: null, ...over,
})

describe('route metrics aggregation (A17)', () => {
  it('sums one route and counts its failures', () => {
    const report = aggregateRouteMetrics([record(), record({ turnEndEdge: 'c2:error', endKind: 'error' })])
    expect(report.routes[0]).toMatchObject({ route: 'deepseek/deepseek-chat', turns: 2, failedTurns: 1, inputTokens: 20, outputTokens: 10, cacheReadTokens: 6, cacheWriteTokens: 2 })
  })

  it('keeps an unattributed row out of every bucket and reports it', () => {
    const report = aggregateRouteMetrics([record(), record({ route: null, turnEndEdge: 'c9:completed' })])
    expect(report.unattributedTurns).toBe(1)
    expect(report.routes.reduce((sum, bucket) => sum + bucket.turns, 0)).toBe(1)
  })

  it('counts a turn with no token projection as a turn, never as zero tokens', () => {
    const report = aggregateRouteMetrics([record({ tokens: null })])
    expect(report.routes[0]).toMatchObject({ turns: 1, turnsWithoutTokens: 1, inputTokens: 0 })
  })

  it('orders by turn count, then route id', () => {
    const report = aggregateRouteMetrics([
      record({ route: 'b/one' }),
      record({ route: 'a/two' }), record({ route: 'a/two', turnEndEdge: 'c2:completed' }),
    ])
    expect(report.routes.map((bucket) => bucket.route)).toEqual(['a/two', 'b/one'])
  })
})

describe('reading the ledger (A17)', () => {
  it('aggregates the file and counts pre-A17 rows as unattributed', async () => {
    const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    const { readRouteMetrics } = await import('../src/main/run-telemetry.js')
    const dir = mkdtempSync(join(tmpdir(), 'sage-route-read-'))
    try {
      mkdirSync(join(dir, 'telemetry'), { recursive: true })
      const legacy = { schema: 'sage.run-telemetry.v1', at: '2026-11-01T00:00:00.000Z', matterRef: 'm', sessionId: 's',
        turnEndEdge: 'c1:completed', endKind: 'completed', tokens: null, context: null }
      writeFileSync(join(dir, 'telemetry', 'runs.jsonl'), [
        JSON.stringify({ ...legacy, route: 'deepseek/deepseek-chat' }),
        JSON.stringify(legacy),
        '{"broken":',
      ].join('\n') + '\n', 'utf8')
      const read = readRouteMetrics(dir)
      expect(read.state).toBe('read')
      if (read.state !== 'read') return
      expect(read.report.routes.map((bucket) => bucket.route)).toEqual(['deepseek/deepseek-chat'])
      expect(read.report.unattributedTurns).toBe(1)
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })

  it('answers an honest empty report when the ledger does not exist yet', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    const { readRouteMetrics } = await import('../src/main/run-telemetry.js')
    const dir = mkdtempSync(join(tmpdir(), 'sage-route-read-'))
    try {
      expect(readRouteMetrics(dir)).toEqual({ state: 'read', report: { routes: [], unattributedTurns: 0 } })
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })
})
