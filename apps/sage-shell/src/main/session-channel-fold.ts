/** Wave 145 (ADR-0429 D70): Pure Event Frame & Turn Process Folding Helpers for SessionChannel. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** One durable event envelope (`{type:'event', event:{type,seq,...}}`). */
export function eventOf(record: unknown): Record<string, unknown> | undefined {
  if (!isRecord(record) || record.type !== 'event' || !isRecord(record.event)) return undefined
  return record.event
}

/** The text parts of one message-shaped payload; anything else yields no text (never a guess). */
export function textOf(content: unknown): string | undefined {
  if (!Array.isArray(content)) return undefined
  const parts: string[] = []
  for (const part of content) {
    if (!isRecord(part) || part.type !== 'text' || typeof part.text !== 'string') continue
    parts.push(part.text)
  }
  return parts.length === 0 ? '' : parts.join('\n')
}

/** Ticket 014: the durable file blocks of one message payload (`{type:'file', attachment}`). */
export function filesOf(content: unknown): Array<{ readonly attachmentId: string, readonly name: string, readonly bytes: number }> {
  if (!Array.isArray(content)) return []
  const files: Array<{ attachmentId: string, name: string, bytes: number }> = []
  for (const part of content) {
    if (!isRecord(part) || part.type !== 'file' || !isRecord(part.attachment)) continue
    const { attachmentId, name, bytes } = part.attachment
    if (typeof attachmentId === 'string' && attachmentId !== '' && typeof name === 'string' && typeof bytes === 'number') {
      files.push({ attachmentId, name, bytes })
    }
  }
  return files
}

/** One durable user message that carried attachments (its own request id when the base kept one). */
export interface FoldedUserMessage {
  readonly requestId: string | null
  readonly text: string
  readonly files: readonly { readonly attachmentId: string, readonly name: string, readonly bytes: number }[]
}

/** ADR-0301: one write/edit tool run inside the last turn (display facts only). ADR-0302 adds
 *  the bounded diff facts from the tool result's own presentation meta (or, for a created file,
 *  the call's own content) — display text only, capped, never a machine path. */
export interface FoldTurnHunk {
  readonly old: string | null
  readonly new: string | null
}

export interface FoldTurnItem {
  readonly callId: string
  readonly name: string
  readonly file: string | null
  readonly state: 'running' | 'done' | 'failed'
  readonly startedAt: number | null
  readonly endedAt: number | null
  readonly added: number | null
  readonly removed: number | null
  readonly hunks: readonly FoldTurnHunk[]
  /** ADR-0302: a write call's own content, stashed at call time for the create fallback. */
  readonly createContent: string | null
}

/** ADR-0301: the last turn's process facts the fold accumulates (reset on turn/start). */
export interface FoldTurnProcess {
  /** A2: the `turn/start` data.turn this process window belongs to (null before the first
   *  turn or when the record carried none). The tool-results projection stamps the same
   *  number on each result so the renderer can group by turn without inventing boundaries. */
  readonly turn: number | null
  readonly startedAt: number | null
  readonly endedAt: number | null
  readonly steps: number
  /** ADR-0378: how many `llm/retry` records this turn carried. Per-turn on purpose — the retry
   *  budget question is "did THIS turn retry more than a healthy one", not a session lifetime
   *  total that mixes both turns into one number. `llm/retry-started` is ignored: every retry
   *  appends both records, so counting both would double it. */
  readonly retries: number
  /** ADR-0378: the log's own stamp of the newest `llm/retry` in this turn (null when none). */
  readonly lastRetryAt: number | null
  readonly items: readonly FoldTurnItem[]
}

export const EMPTY_TURN_PROCESS: FoldTurnProcess = { turn: null, startedAt: null, endedAt: null, steps: 0, retries: 0, lastRetryAt: null, items: [] }
export const WRITE_LIKE_TOOLS = new Set(['write', 'edit', 'apply_patch'])
export const MAX_TURN_ITEMS = 12
// ADR-0302 diff bounds: at most 4 hunks per item, 60 lines per side.
export const MAX_ITEM_HUNKS = 4
export const MAX_HUNK_LINES = 60
// ADR-0314 (M05 session-log half): the non-write tool results retained for the typed tool-results
// view — text only (the log carries no artifact references; images stay under the 015 home), and
// the write family is excluded (its fact home is the turn process). Bounded both ways.
export const MAX_TOOL_RESULTS = 32
export const MAX_OPEN_TOOL_CALLS = 64
// Characters (UTF-16 units), matching the kernel's own text bound — not bytes.
export const MAX_TOOL_RESULT_TEXT = 8192
export const TOOL_TEXT_CUT = '\n…（已截断）'
export function boundToolText(text: string): string {
  return text.length <= MAX_TOOL_RESULT_TEXT ? text : text.slice(0, MAX_TOOL_RESULT_TEXT - TOOL_TEXT_CUT.length) + TOOL_TEXT_CUT
}

export interface FoldedToolResult {
  readonly resultId: string
  readonly tool: string
  readonly at: number | null
  /** A2: the executing turn's `data.turn` at append time (null when the result arrived
   *  outside a tracked turn). Lets the process view group by turn — the fold's own fact,
   *  never inferred from ordering. */
  readonly turn: number | null
  readonly type: string
  readonly text: string
}

/** Extract the declared result type from `tool/result`: explicit `meta.resultType`, a non-text
 *  content block type, or a `sage.tool-result.v1` JSON envelope; plain text outputs default to `'text'`. */
export function declaredToolResultType(message: unknown, meta: unknown, text: string): string {
  if (isRecord(meta) && typeof meta.resultType === 'string' && meta.resultType.trim() !== '') {
    return meta.resultType.trim()
  }
  if (isRecord(message) && Array.isArray(message.content)) {
    for (const part of message.content) {
      if (isRecord(part) && typeof part.type === 'string' && part.type.trim() !== '' && part.type !== 'text') {
        return part.type.trim()
      }
    }
  }
  const trimmed = text.trim()
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed: unknown = JSON.parse(trimmed)
      if (isRecord(parsed) && parsed.schema === 'sage.tool-result.v1' && typeof parsed.type === 'string' && parsed.type.trim() !== '') {
        return parsed.type.trim()
      }
    } catch {
      // Not JSON — keep default text type.
    }
  }
  return 'text'
}

export function boundLines(text: string): string {
  const lines = text.split('\n')
  if (lines.length <= MAX_HUNK_LINES) return text
  return [...lines.slice(0, MAX_HUNK_LINES), '…'].join('\n')
}

export function countLines(text: string): number {
  return text === '' ? 0 : text.split('\n').length
}

/** The tool result's presentation diffs, bounded and validated; malformed pieces are dropped. */
export function hunksFromMeta(meta: unknown): { readonly hunks: readonly FoldTurnHunk[], readonly added: number, readonly removed: number } | undefined {
  if (!isRecord(meta) || !Array.isArray(meta.diffs)) return undefined
  const hunks: FoldTurnHunk[] = []
  let added = 0
  let removed = 0
  for (const entry of meta.diffs) {
    if (hunks.length >= MAX_ITEM_HUNKS) break
    if (!isRecord(entry)) continue
    const oldText = typeof entry.oldText === 'string' ? entry.oldText : null
    const newText = typeof entry.newText === 'string' ? entry.newText : null
    if (oldText === null && newText === null) continue
    if (oldText !== null) removed += countLines(oldText)
    if (newText !== null) added += countLines(newText)
    hunks.push({ old: oldText === null ? null : boundLines(oldText), new: newText === null ? null : boundLines(newText) })
  }
  // An empty (or unparsable) diff set is "no diff facts": the create fallback may still apply.
  if (hunks.length === 0 && added === 0 && removed === 0) return undefined
  return { hunks, added, removed }
}

/** ADR-0301: the status face of the fold's turn process (bounded, display-only). */
export function turnProcessView(process: FoldTurnProcess): {
  readonly turn: number | null
  readonly durationMs: number | null
  readonly endedAt: number | null
  readonly iterations: number | null
  /** ADR-0378: this turn's `llm/retry` count (0 when the log carried none). */
  readonly retries: number
  /** ADR-0378: the log's own stamp of the newest retry, or null. */
  readonly lastRetryAt: number | null
  readonly fileWrites: readonly {
    readonly name: string
    readonly file: string | null
    readonly state: 'running' | 'done' | 'failed'
    readonly durationMs: number | null
    readonly added: number | null
    readonly removed: number | null
    readonly hunks: readonly {
      readonly old: string | null
      readonly new: string | null
    }[]
  }[]
} {
  const durationMs = process.startedAt !== null && process.endedAt !== null && process.endedAt >= process.startedAt
    ? process.endedAt - process.startedAt
    : null
  return {
    turn: process.turn,
    durationMs,
    endedAt: process.endedAt,
    iterations: process.steps > 0 ? process.steps : null,
    retries: process.retries,
    lastRetryAt: process.lastRetryAt,
    fileWrites: process.items.map((item) => ({
      name: item.name,
      file: item.file,
      state: item.state,
      durationMs: item.startedAt !== null && item.endedAt !== null && item.endedAt >= item.startedAt
        ? item.endedAt - item.startedAt
        : null,
      added: item.added,
      removed: item.removed,
      hunks: item.hunks,
    })),
  }
}

/** The log's own millisecond stamp, or null when the record carries none. */
export function eventTime(event: Record<string, unknown>): number | null {
  return typeof event.time === 'number' && Number.isSafeInteger(event.time) && event.time >= 0 ? event.time : null
}

/** ADR-0303: the snapshot's context-pressure projection, validated; null when absent or malformed
 *  (the host may carry none at all — the surface then simply has no occupancy figure).
 *
 *  The wire nests it one level down: `projectionBlock()` (session-controller/history.ts) emits
 *  `{asOfSeq, values}`, and `values` is keyed by projection name. Reading `projections.contextPressure`
 *  matched nothing the host ever sends, so the chip stayed absent on every real turn — and the
 *  tracked fixture used the same flat shape, so the suite agreed with the bug. One shape, no
 *  fallback: a second accepted shape would let a broken wire keep looking healthy. */
export function contextPressureOf(projections: unknown): { readonly pressureTokens: number | null, readonly contextWindow: number | null } | null {
  if (!isRecord(projections)) return null
  const values = projections.values
  if (!isRecord(values)) return null
  const pressure = values.contextPressure
  if (!isRecord(pressure)) return null
  const tokens = typeof pressure.pressureTokens === 'number' && Number.isSafeInteger(pressure.pressureTokens) && pressure.pressureTokens >= 0
    ? pressure.pressureTokens : null
  const window = typeof pressure.contextWindow === 'number' && Number.isSafeInteger(pressure.contextWindow) && pressure.contextWindow > 0
    ? pressure.contextWindow : null
  if (tokens === null && window === null) return null
  return { pressureTokens: tokens, contextWindow: window }
}

/** Display basename only — a machine path never crosses this fold. */
export function baseNameOf(value: unknown): string | null {
  if (typeof value !== 'string' || value === '') return null
  const parts = value.split(/[\\/]/u)
  const name = parts[parts.length - 1]
  return name === undefined || name === '' ? null : name
}

/** Parse tool/call `arguments`: the base log stores either a plain object or a JSON-encoded string. */
export function toolArgumentsOf(raw: unknown): Record<string, unknown> | undefined {
  if (isRecord(raw)) return raw
  if (typeof raw === 'string' && raw !== '') {
    try {
      const parsed: unknown = JSON.parse(raw)
      return isRecord(parsed) ? parsed : undefined
    } catch {
      return undefined
    }
  }
  return undefined
}

/** Extract the call id from a `tool/result` message: the base writes `toolCallId` (and `source.callId`), while older fixtures use `callId`. */
export function toolResultCallIdOf(message: unknown): string | null {
  if (!isRecord(message)) return null
  if (typeof message.callId === 'string' && message.callId !== '') return message.callId
  if (typeof message.toolCallId === 'string' && message.toolCallId !== '') return message.toolCallId
  const source = message.source
  if (isRecord(source) && typeof source.callId === 'string' && source.callId !== '') return source.callId
  return null
}

export interface Fold {
  readonly assistantText: string | null
  readonly cursor: number
  readonly executingTurn: number | null
  readonly lastTurnEnd: string | null
  /** ADR-0293: `${cursor}:${kind}` of the last turn end — the observers' edge key. */
  readonly lastTurnEndEdge: string | null
  /** ADR-0377: the failed turn's two readable scalars from `reason.error` (the durable
   *  `LlmFailure` carries message/code/status/requestId — only code+message cross here). */
  readonly lastTurnError: FoldedTurnError | null
  readonly records: number
  readonly unapplied: number
  /** Only attachment-bearing user messages are folded: plain text history rows stayed hidden (005). */
  readonly userMessages: readonly FoldedUserMessage[]
  readonly turnProcess: FoldTurnProcess
  /** ADR-0303: the newest snapshot's context-pressure projection (null until the host carries
   *  one). Fields stay independent — a fresh capacity may pair with an older pressure. */
  readonly contextPressure: { readonly pressureTokens: number | null, readonly contextWindow: number | null } | null
  /** ADR-0314: non-write tool results retained for the typed view (bounded, text only). */
  readonly toolResults: readonly FoldedToolResult[]
  /** ADR-0314: callId → tool name for calls whose result has not arrived yet; the result record
   *  itself carries no name. Bounded by insertion order. */
  readonly openToolCalls: ReadonlyMap<string, string>
}

/** ADR-0377: the two scalars the product surface may read from a failed turn. */
export interface FoldedTurnError {
  readonly code: string
  readonly message: string
}

export const EMPTY_FOLD: Fold = { assistantText: null, cursor: -1, executingTurn: null, lastTurnEnd: null, lastTurnEndEdge: null, lastTurnError: null, records: 0, unapplied: 0, userMessages: [], turnProcess: EMPTY_TURN_PROCESS, contextPressure: null, toolResults: [], openToolCalls: new Map() }

/** Fold the session log: an open turn is the only "executing" evidence; the final text is the last
 *  `assistant/message`. Unknown frames are counted, never interpreted. */
/** Ticket 037: the base writes `turn/end` reasons as objects (`{kind: 'completed'|'blocked'|
 *  'max-tokens'|'aborted'|'error'}`); older evidence and fakes use plain strings. Normalize both
 *  to the kind string so "determinate failure" is judgeable (`kind === 'error'`). */
export function turnEndKind(data: unknown): string {
  if (!isRecord(data)) return 'ended'
  const reason = data.reason
  if (typeof reason === 'string' && reason !== '') return reason
  if (isRecord(reason) && typeof reason.kind === 'string' && reason.kind !== '') return reason.kind
  return 'ended'
}

/** ADR-0377: read the failed turn's two scalars from `reason.error` (the durable `LlmFailure`).
 *  Absent, non-error, or shapeless reasons fold to null — never a guessed message. */
export function turnEndError(data: unknown): FoldedTurnError | null {
  if (!isRecord(data) || !isRecord(data.reason)) return null
  const error = data.reason.error
  if (!isRecord(error)) return null
  if (typeof error.code !== 'string' || typeof error.message !== 'string') return null
  return { code: error.code, message: error.message }
}


/** Append page-folded attachment messages the stream fold has not already seen (same event, one row). */
export function appendUserMessages(
  base: readonly FoldedUserMessage[],
  extra: readonly FoldedUserMessage[],
): readonly FoldedUserMessage[] {
  const seen = new Set(base.map((message) => message.requestId
    ?? (message.text + '|' + message.files.map((file) => file.attachmentId).join(','))))
  const out = [...base]
  for (const message of extra) {
    const key = message.requestId ?? (message.text + '|' + message.files.map((file) => file.attachmentId).join(','))
    if (seen.has(key)) continue
    seen.add(key)
    out.push(message)
  }
  return out
}

