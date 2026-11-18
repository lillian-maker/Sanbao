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
