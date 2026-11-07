import { existsSync, readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { writeAtomicJson0600, type WriteResult } from './atomic-json-store.js'
import type { PlaybookOutcome, PlaybookRecord, PlaybookRunRecord, PlaybookStep } from '../appservice/contracts.js'

/**
 * ADR-0441 / B6: the Playbook store (frames 22 and 59).
 *
 * Constraints that shaped this file:
 *   - A Playbook owns only what the author approved: name, ordered steps, provenance. It copies no
 *     matter, expert or delivery fact — those keep their own owners (P-07: one fact, one home).
 *   - Nothing here schedules anything. Frame 59 is "run a Playbook now"; turning a Playbook into a
 *     cron entry is `automations/schedules.json`'s job and is deliberately NOT done here, because a
 *     schedule record cannot carry instructions and would silently drop them.
 *   - A run is a durable record of "this was started", not a claim that it finished. The product has
 *     no multi-expert execution runtime, so `started` is the honest terminal answer.
 */

const MAX_NAME = 100
const MAX_STEPS = 64
const MAX_INSTRUCTION = 4000
const MAX_PLAYBOOKS = 256
const MAX_RUNS = 512

export interface PlaybookStoreDeps {
  readonly filePath?: string
  readonly runsFilePath?: string
  readonly now: () => string
  readonly nextId?: () => string
}

export interface PlaybookStore {
  readonly list: () => { readonly state: 'read' | 'unavailable', readonly playbooks: readonly PlaybookRecord[], readonly reason: string | null }
  readonly runs: () => readonly PlaybookRunRecord[]
  readonly save: (request: unknown) => PlaybookOutcome
  readonly run: (request: unknown) => PlaybookOutcome
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Read steps strictly: a malformed step is a malformed Playbook, never a silently shorter one. */
function parseSteps(value: unknown): readonly PlaybookStep[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_STEPS) return undefined
  const steps: PlaybookStep[] = []
  for (const [index, entry] of value.entries()) {
    if (!isRecord(entry)) return undefined
    const instruction = entry.instruction
    if (typeof instruction !== 'string' || instruction.trim() === '' || instruction.length > MAX_INSTRUCTION) return undefined
    const expertRef = entry.expertRef
    if (expertRef !== null && expertRef !== undefined && typeof expertRef !== 'string') return undefined
    steps.push({
      ordinal: index + 1,
      instruction: instruction.trim(),
      expertRef: typeof expertRef === 'string' && expertRef !== '' ? expertRef : null,
    })
  }
  return steps
}

function parseStored(value: unknown): PlaybookRecord | undefined {
  if (!isRecord(value)) return undefined
  const { playbookRef, name, savedFrom, createdAt } = value
  if (typeof playbookRef !== 'string' || playbookRef === '') return undefined
  if (typeof name !== 'string' || name === '' || name.length > MAX_NAME) return undefined
  if (savedFrom !== 'delivery' && savedFrom !== 'orchestration') return undefined
  if (typeof createdAt !== 'string' || createdAt === '') return undefined
  const steps = parseSteps(value.steps)
  if (steps === undefined) return undefined
  return { playbookRef, name, steps, savedFrom, createdAt }
}

function loadArray<T>(filePath: string | undefined, parse: (value: unknown) => T | undefined): T[] {
  if (filePath === undefined || !existsSync(filePath)) return []
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath).toString('utf8'))
    if (!Array.isArray(parsed)) return []
    const out: T[] = []
    for (const entry of parsed) {
      const item = parse(entry)
      if (item !== undefined) out.push(item)
    }
    return out
  } catch {
    // A corrupt file reads as empty, and every write goes through the atomic path, so this cannot
    // half-adopt a broken record. It is reported upstream as an empty list, not as "you have none".
    return []
  }
}

export function createPlaybookStore(deps: PlaybookStoreDeps): PlaybookStore {
  const books = loadArray(deps.filePath, parseStored)
  const runs = loadArray<PlaybookRunRecord>(deps.runsFilePath, (value) => {
    if (!isRecord(value)) return undefined
    const { runRef, playbookRef, playbookName, stepCount, startedAt } = value
    if (typeof runRef !== 'string' || runRef === '') return undefined
    if (typeof playbookRef !== 'string' || playbookRef === '') return undefined
    if (typeof playbookName !== 'string' || playbookName === '') return undefined
    if (typeof stepCount !== 'number' || !Number.isSafeInteger(stepCount) || stepCount < 0) return undefined
    if (typeof startedAt !== 'string' || startedAt === '') return undefined
    return { runRef, playbookRef, playbookName, stepCount, startedAt }
  })

  const persistBooks = (): boolean => {
    if (deps.filePath === undefined) return false
    const result: WriteResult = writeAtomicJson0600(deps.filePath, books.slice(-MAX_PLAYBOOKS))
    return result.ok
  }
  const persistRuns = (): boolean => {
    if (deps.runsFilePath === undefined) return false
    const result: WriteResult = writeAtomicJson0600(deps.runsFilePath, runs.slice(-MAX_RUNS))
    return result.ok
  }

  return {
    list: () => ({
      state: deps.filePath === undefined ? 'unavailable' as const : 'read' as const,
      playbooks: books.map((book) => ({ ...book, steps: book.steps.map((step) => ({ ...step })) })),
      reason: deps.filePath === undefined ? 'playbook-store-unavailable' : null,
    }),
    runs: () => runs.map((run) => ({ ...run })),
    save: (request) => {
      if (!isRecord(request)) return { state: 'refused', code: 'invalid-playbook' }
      const name = typeof request.name === 'string' ? request.name.trim() : ''
      if (name === '' || name.length > MAX_NAME) return { state: 'refused', code: 'invalid-playbook-name' }
      const steps = parseSteps(request.steps)
      if (steps === undefined) return { state: 'refused', code: 'invalid-playbook-steps' }
      const savedFrom = request.savedFrom === 'orchestration' ? 'orchestration' as const : 'delivery' as const
      if (books.length >= MAX_PLAYBOOKS) return { state: 'refused', code: 'playbook-limit-reached' }
      const nextId = deps.nextId ?? (() => `playbook-${randomUUID()}`)
      const playbook: PlaybookRecord = {
        playbookRef: nextId(),
        name,
        steps,
        savedFrom,
        createdAt: deps.now(),
      }
      books.push(playbook)
      if (!persistBooks()) {
        books.pop()
        return { state: 'refused', code: 'playbook-write-failed' }
      }
      return { state: 'saved', playbook: { ...playbook, steps: playbook.steps.map((step) => ({ ...step })) } }
    },
    run: (request) => {
      if (!isRecord(request)) return { state: 'refused', code: 'invalid-playbook-run' }
      // An empty or non-string ref is a malformed request, not a missing Playbook: answering
      // `not-found` for `{}` would tell the caller its shape was acceptable when it was not.
      const playbookRef = request.playbookRef
      if (typeof playbookRef !== 'string' || playbookRef === '') return { state: 'refused', code: 'invalid-playbook-run' }
      const playbook = books.find((book) => book.playbookRef === playbookRef)
      // An unknown ref is refused exactly like a malformed one: "I cannot find it" is not a run.
      if (playbook === undefined) return { state: 'refused', code: 'playbook-not-found' }
      if (runs.length >= MAX_RUNS) return { state: 'refused', code: 'playbook-run-limit-reached' }
      const nextId = deps.nextId ?? (() => `playbook-run-${randomUUID()}`)
      const record: PlaybookRunRecord = {
        runRef: nextId(),
        playbookRef: playbook.playbookRef,
        playbookName: playbook.name,
        stepCount: playbook.steps.length,
        startedAt: deps.now(),
      }
      runs.push(record)
      if (!persistRuns()) {
        runs.pop()
        return { state: 'refused', code: 'playbook-run-write-failed' }
      }
      return { state: 'started', run: { ...record } }
    },
  }
}
