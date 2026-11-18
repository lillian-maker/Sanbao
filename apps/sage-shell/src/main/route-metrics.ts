/**
 * A17 (ADR-0493 D23): per-route aggregation over the run telemetry ledger.
 *
 * The route is the default model selection observed at send time (A17 step 1), not a model's
 * self-report. A record without a route is left out of every bucket — an unattributed turn must
 * not be counted under a guessed route, and the number of such turns is reported as its own fact.
 */
import type { RunTelemetryRecord } from './run-telemetry.js'

export interface RouteMetrics {
  readonly route: string
  readonly turns: number
  /** Turns whose token projection was absent; they count as turns, never as zero tokens. */
  readonly turnsWithoutTokens: number
  readonly failedTurns: number
  readonly inputTokens: number
  readonly outputTokens: number
  readonly cacheReadTokens: number
  readonly cacheWriteTokens: number
  readonly firstAt: string
  readonly lastAt: string
}

export interface RouteMetricsReport {
  readonly routes: readonly RouteMetrics[]
  /** Rows the ledger holds without a route — reported, never folded into a route. */
  readonly unattributedTurns: number
}

export function aggregateRouteMetrics(records: readonly RunTelemetryRecord[]): RouteMetricsReport {
  const buckets = new Map<string, {
    turns: number
    turnsWithoutTokens: number
    failedTurns: number
    inputTokens: number
    outputTokens: number
    cacheReadTokens: number
    cacheWriteTokens: number
    firstAt: string
    lastAt: string
  }>()
  let unattributedTurns = 0
  for (const record of records) {
    if (record.route === null) { unattributedTurns += 1; continue }
    const bucket = buckets.get(record.route) ?? {
      turns: 0, turnsWithoutTokens: 0, failedTurns: 0,
      inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0,
      firstAt: record.at, lastAt: record.at,
    }
    bucket.turns += 1
    if (record.endKind !== 'completed') bucket.failedTurns += 1
    const tokens = record.tokens
    if (tokens === null) bucket.turnsWithoutTokens += 1
    else {
      bucket.inputTokens += tokens.uncachedInputTokens
      bucket.outputTokens += tokens.outputTokens
      // Cache counters are nullable per turn; an absent one adds nothing to the sum.
      bucket.cacheReadTokens += tokens.cacheReadTokens ?? 0
      bucket.cacheWriteTokens += tokens.cacheWriteTokens ?? 0
    }
    if (record.at < bucket.firstAt) bucket.firstAt = record.at
    if (record.at > bucket.lastAt) bucket.lastAt = record.at
    buckets.set(record.route, bucket)
  }
  const routes = [...buckets.entries()]
    .map(([route, bucket]) => ({ route, ...bucket }))
    .sort((left, right) => right.turns - left.turns || left.route.localeCompare(right.route))
  return { routes, unattributedTurns }
}
