/** A07: the renderer side of the compaction read. Display-only and tolerant (the session.ts
 *  convention): a malformed compaction is omitted, never guessed. Absence means "this read
 *  window carried none", never "never compacted" — the read window is bounded. */

export interface DesktopCompactionView {
  readonly at: number | null
  readonly trigger: 'auto' | 'manual'
  readonly kind: 'summary' | 'prune' | 'none'
  readonly shadowedTokens: number | null
  readonly provider: string | null
  readonly model: string | null
  readonly inputTokens: number | null
  readonly outputTokens: number | null
  readonly error: string | null
}

export interface DesktopContextUsage {
  readonly pressureTokens: number | null
  readonly contextWindow: number | null
  readonly compaction?: DesktopCompactionView
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const countOrNull = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null

const strOrNull = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null)

export function parseCompactionView(value: unknown): DesktopCompactionView | undefined {
  if (!isRecord(value)) return undefined
  if (value.trigger !== 'auto' && value.trigger !== 'manual') return undefined
  if (value.kind !== 'summary' && value.kind !== 'prune' && value.kind !== 'none') return undefined
  const at = value.at === null ? null : typeof value.at === 'number' && Number.isFinite(value.at) ? value.at : undefined
  if (at === undefined) return undefined
  return {
    at,
    trigger: value.trigger,
    kind: value.kind,
    shadowedTokens: countOrNull(value.shadowedTokens),
    provider: strOrNull(value.provider),
    model: strOrNull(value.model),
    inputTokens: countOrNull(value.inputTokens),
    outputTokens: countOrNull(value.outputTokens),
    error: strOrNull(value.error),
  }
}
