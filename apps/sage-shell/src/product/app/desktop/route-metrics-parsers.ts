/** A17: the model-config slot's per-route aggregate — extracted from client-readout-parsers so
 *  that file stays under the 800-line census cap. */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export interface DesktopRouteMetrics {
  readonly routes: readonly {
    readonly route: string
    readonly turns: number
    readonly turnsWithoutTokens: number
    readonly failedTurns: number
    readonly inputTokens: number
    readonly outputTokens: number
    readonly cacheReadTokens: number
    readonly cacheWriteTokens: number
  }[]
  readonly unattributedTurns: number
}

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

export function parseModelConfigRouteMetrics(input: unknown): DesktopRouteMetrics | undefined {
  if (!isRecord(input) || !isRecord(input.routeMetrics)) return undefined
  const raw = input.routeMetrics
  if (!Array.isArray(raw.routes) || !isCount(raw.unattributedTurns)) return undefined
  const routes: DesktopRouteMetrics['routes'][number][] = []
  for (const bucket of raw.routes) {
    if (!isRecord(bucket) || typeof bucket.route !== 'string' || bucket.route === '') return undefined
    if (!isCount(bucket.turns) || !isCount(bucket.turnsWithoutTokens) || !isCount(bucket.failedTurns)) return undefined
    if (!isCount(bucket.inputTokens) || !isCount(bucket.outputTokens)) return undefined
    if (!isCount(bucket.cacheReadTokens) || !isCount(bucket.cacheWriteTokens)) return undefined
    routes.push({
      route: bucket.route, turns: bucket.turns, turnsWithoutTokens: bucket.turnsWithoutTokens,
      failedTurns: bucket.failedTurns, inputTokens: bucket.inputTokens, outputTokens: bucket.outputTokens,
      cacheReadTokens: bucket.cacheReadTokens, cacheWriteTokens: bucket.cacheWriteTokens,
    })
  }
  return { routes, unattributedTurns: raw.unattributedTurns }
}
