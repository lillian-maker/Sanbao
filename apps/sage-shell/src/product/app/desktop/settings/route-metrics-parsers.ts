/** A17: the model-config slot's per-route aggregate — extracted from client-readout-parsers so
 *  that file stays under the 800-line census cap. */
import { isNonEmptyString, isRecord, isSafeCount, parseArrayStrict } from '../../../../base/record.js'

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
    /** ADR-0504: raw failure codes, top 5. Absent in older payloads → empty. */
    readonly failuresByCode: readonly { readonly code: string, readonly turns: number }[]
    readonly failureCodesOmitted: number
  }[]
  readonly unattributedTurns: number
}

export interface DesktopAgentPresetMetrics {
  readonly presets: readonly {
    readonly agentPreset: string
    readonly turns: number
    readonly turnsWithoutTokens: number
    readonly failedTurns: number
    readonly inputTokens: number
    readonly outputTokens: number
    readonly cacheReadTokens: number
    readonly cacheWriteTokens: number
    readonly failuresByCode: readonly { readonly code: string, readonly turns: number }[]
    readonly failureCodesOmitted: number
  }[]
  readonly unattributedTurns: number
}

function parseMetricsBuckets(
  rawBuckets: unknown,
  keyField: 'route' | 'agentPreset',
): readonly ({
  readonly key: string
  readonly turns: number
  readonly turnsWithoutTokens: number
  readonly failedTurns: number
  readonly inputTokens: number
  readonly outputTokens: number
  readonly cacheReadTokens: number
  readonly cacheWriteTokens: number
  readonly failuresByCode: readonly { readonly code: string, readonly turns: number }[]
  readonly failureCodesOmitted: number
})[] | null {
  return parseArrayStrict(rawBuckets, (bucket) => {
    if (!isRecord(bucket) || !isNonEmptyString(bucket[keyField])) return null
    if (!isSafeCount(bucket.turns) || !isSafeCount(bucket.turnsWithoutTokens) || !isSafeCount(bucket.failedTurns)
      || !isSafeCount(bucket.inputTokens) || !isSafeCount(bucket.outputTokens)
      || !isSafeCount(bucket.cacheReadTokens) || !isSafeCount(bucket.cacheWriteTokens)) return null
    const omitted = bucket.failureCodesOmitted === undefined ? 0 : bucket.failureCodesOmitted
    if (!isSafeCount(omitted)) return null
    const failuresByCode = parseArrayStrict(bucket.failuresByCode ?? [], (entry) =>
      isRecord(entry) && isNonEmptyString(entry.code) && isSafeCount(entry.turns) ? { code: entry.code, turns: entry.turns } : null)
    if (failuresByCode === null) return null
    return {
      key: bucket[keyField], turns: bucket.turns, turnsWithoutTokens: bucket.turnsWithoutTokens,
      failedTurns: bucket.failedTurns, inputTokens: bucket.inputTokens, outputTokens: bucket.outputTokens,
      cacheReadTokens: bucket.cacheReadTokens, cacheWriteTokens: bucket.cacheWriteTokens,
      failuresByCode, failureCodesOmitted: omitted,
    }
  })
}

export function parseModelConfigRouteMetrics(input: unknown): DesktopRouteMetrics | undefined {
  if (!isRecord(input) || !isRecord(input.routeMetrics)) return undefined
  const raw = input.routeMetrics
  if (!isSafeCount(raw.unattributedTurns)) return undefined
  const parsed = parseMetricsBuckets(raw.routes, 'route')
  if (parsed === null) return undefined
  return {
    routes: parsed.map(({ key, ...rest }) => ({ route: key, ...rest })),
    unattributedTurns: raw.unattributedTurns,
  }
}

export function parseModelConfigAgentPresetMetrics(input: unknown): DesktopAgentPresetMetrics | undefined {
  if (!isRecord(input) || !isRecord(input.agentPresetMetrics)) return undefined
  const raw = input.agentPresetMetrics
  if (!isSafeCount(raw.unattributedTurns)) return undefined
  const parsed = parseMetricsBuckets(raw.presets, 'agentPreset')
  if (parsed === null) return undefined
  return {
    presets: parsed.map(({ key, ...rest }) => ({ agentPreset: key, ...rest })),
    unattributedTurns: raw.unattributedTurns,
  }
}

/** A17 ①: the per-preset routing rules as the status carries them. `unavailable` is a distinct
 *  answer from "no rules", so it survives parsing. */
export interface DesktopRoutingRule {
  readonly preset: string
  readonly primary: { readonly provider: string, readonly model: string }
  readonly fallbacks: readonly { readonly provider: string, readonly model: string }[]
}

export type DesktopRoutingPolicy =
  | { readonly state: 'read', readonly rules: readonly DesktopRoutingRule[] }
  | { readonly state: 'unavailable' }

const parseRouteChoice = (value: unknown): { readonly provider: string, readonly model: string } | null =>
  isRecord(value) && isNonEmptyString(value.provider) && isNonEmptyString(value.model)
    ? { provider: value.provider, model: value.model }
    : null

export function parseRoutingPolicy(input: unknown): DesktopRoutingPolicy | undefined {
  if (!isRecord(input)) return undefined
  if (input.state === 'unavailable') return { state: 'unavailable' }
  if (input.state !== 'read') return undefined
  const rules = parseArrayStrict(input.rules, (entry) => {
    if (!isRecord(entry) || !isNonEmptyString(entry.preset)) return null
    const primary = parseRouteChoice(entry.primary)
    const fallbacks = primary === null ? null : parseArrayStrict(entry.fallbacks, parseRouteChoice)
    return primary !== null && fallbacks !== null ? { preset: entry.preset, primary, fallbacks } : null
  })
  return rules === null ? undefined : { state: 'read', rules }
}
