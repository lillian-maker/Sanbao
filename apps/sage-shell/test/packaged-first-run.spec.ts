/**
 * Batch 4: packaged first-run acceptance wrapper.
 *
 * This spec is SKIPPED by default: it needs a packaged Sage.app built from the current HEAD, and
 * the packaging chain is not part of the ordinary CI path. It runs only when SAGE_PACKAGED_APP is
 * set, and it delegates everything to `test/support/packaged-first-run-probe.mjs` — the spec adds
 * no chain logic of its own, so a green here can never drift from the driver's evidence.
 *
 * Manual run (after `produce-inputs` → `assemble` produced a trial artifact):
 *
 *   SAGE_PACKAGED_APP=/abs/path/to/Sage.app \
 *   SAGE_PACKAGED_ROOT=$HOME/sage-first-run-root \
 *   SAGE_PACKAGED_WORKSPACE=$HOME/sage-first-run-workspace \
 *   SAGE_PACKAGED_EVIDENCE=$PWD/tmp/outputs/packaged-first-run \
 *   SAGE_PACKAGED_PORT=60999 \
 *   node scripts/test.mjs run test/packaged-first-run.spec.ts
 *
 * Exit code 0 requires: send `accepted`, turn end `completed`, a readable durable run with a
 * visible assistant reply, and a `succeeded` attempt. The driver writes
 * `packaged-first-run-result.json` into the evidence directory; read it before believing this
 * spec's green.
 */
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, describe, expect, it } from 'vitest'

import { nodeCommand } from '../../scripts/lib/real-node.mjs'
import { buildHostTurnEvidence, HOST_TURN_EVIDENCE_KIND, writeHostTurnEvidence } from './support/packaged-first-run-evidence.mjs'

const shellRoot = fileURLToPath(new URL('..', import.meta.url))
const probe = join(shellRoot, 'test', 'support', 'packaged-first-run-probe.mjs')
const configuredApp = process.env.SAGE_PACKAGED_APP

describe('packaged first-run (real trial artifact)', () => {
  it.skipIf(configuredApp === undefined)('drives adopt → draft → bind → select → send and settles the attempt', () => {
    for (const key of ['SAGE_PACKAGED_ROOT', 'SAGE_PACKAGED_WORKSPACE', 'SAGE_PACKAGED_EVIDENCE']) {
      expect(process.env[key], `${key} is required when SAGE_PACKAGED_APP is set`).toBeDefined()
    }
    const { command, env } = nodeCommand()
    const result = spawnSync(command, [
      probe,
      configuredApp as string,
      process.env.SAGE_PACKAGED_ROOT as string,
      process.env.SAGE_PACKAGED_WORKSPACE as string,
      process.env.SAGE_PACKAGED_EVIDENCE as string,
      process.env.SAGE_PACKAGED_PORT ?? '60999',
    ], {
      cwd: shellRoot,
      encoding: 'utf8',
      // The driver launches the packaged app process group itself; it must not inherit a
      // dev-Electron identity for its own interpreter. nodeCommand() supplies a real node.
      env: { ...process.env, ...env },
      timeout: 600_000,
    })
    // Both streams are surfaced on failure: a skip-shaped pass with no evidence is exactly what
    // this spec exists to prevent.
    expect(result.status, `driver exit=${String(result.status)}\n${result.stdout}\n${result.stderr}`).toBe(0)
  }, 610_000)
})

/**
 * The fresh-root precondition (#9). These tests need no packaged app: the driver decides
 * freshness before it launches anything, so a dummy app path proves the refusal came from the
 * precondition and not from the launch. The p4 run proved why this exists: its root had a
 * marker, `drifts/`, `harness/` and an `existing` bundled profile, so its readings were not
 * attributable to a first install.
 */
describe('packaged first-run driver: fresh-root precondition', () => {
  const roots: string[] = []
  afterEach(() => {
    while (roots.length > 0) rmSync(roots.pop() as string, { recursive: true, force: true })
  })

  it('refuses a non-empty root before launching anything', () => {
    const base = mkdtempSync(join(tmpdir(), 'sage-first-run-'))
    roots.push(base)
    const root = join(base, 'sage-root')
    mkdirSync(root)
    writeFileSync(join(root, 'leftover.txt'), 'x')
    const evidenceDir = join(base, 'evidence')
    const { command, env } = nodeCommand()
    const result = spawnSync(command, [
      probe,
      join(base, 'NoSuchApp.app'),
      root,
      join(base, 'workspace'),
      evidenceDir,
      '60997',
    ], { cwd: shellRoot, encoding: 'utf8', env: { ...process.env, ...env }, timeout: 60_000 })
    expect(result.status, `driver exit=${String(result.status)}\n${result.stdout}\n${result.stderr}`).toBe(2)
    expect(result.stderr).toContain('blocked precondition: root-not-fresh')
    const evidence = JSON.parse(readFileSync(join(evidenceDir, 'packaged-first-run-result.json'), 'utf8'))
    expect(evidence.rootFreshness).toEqual({ fresh: false, state: 'non-empty:1' })
    expect(evidence.blockers[0]).toMatchObject({ step: 'precondition', reason: 'root-not-fresh' })
    expect(evidence.launch.pid).toBeNull()
  })

  it('lets a nonexistent root pass the precondition', () => {
    const base = mkdtempSync(join(tmpdir(), 'sage-first-run-'))
    roots.push(base)
    const { command, env } = nodeCommand()
    // The app path does not exist either: the run is expected to die at the launch, which is
    // downstream of the precondition and not this test's subject.
    const result = spawnSync(command, [
      probe,
      join(base, 'NoSuchApp.app'),
      join(base, 'root-absent'),
      join(base, 'workspace'),
      join(base, 'evidence'),
      '60998',
    ], { cwd: shellRoot, encoding: 'utf8', env: { ...process.env, ...env }, timeout: 30_000 })
    expect(result.stderr).toContain('[first-run] root-freshness: absent')
    expect(result.stderr).not.toContain('root-not-fresh')
    expect(result.status).not.toBe(2)
  })

  it('writes no host-turn evidence when the turn never completed, and names why in the result', () => {
    // A real driver run whose turn cannot complete: the only honest outcome is "no document". The
    // refusal path (non-empty root) is used on purpose — it exits through cleanup, so the result
    // file it leaves behind proves the write path ran and declined, rather than never ran. The
    // redirect keeps the default repo target out of reach: a spec run must never dirty the
    // tracked evidence directory.
    const base = mkdtempSync(join(tmpdir(), 'sage-first-run-'))
    roots.push(base)
    const root = join(base, 'sage-root')
    mkdirSync(root)
    writeFileSync(join(root, 'leftover.txt'), 'x')
    const evidenceDir = join(base, 'evidence')
    const hostTurnDir = join(base, 'host-turn')
    const { command, env } = nodeCommand()
    const result = spawnSync(command, [
      probe,
      join(base, 'NoSuchApp.app'),
      root,
      join(base, 'workspace'),
      evidenceDir,
      '60996',
    ], {
      cwd: shellRoot, encoding: 'utf8', timeout: 60_000,
      env: { ...process.env, ...env, SAGE_FIRST_RUN_HOST_TURN_EVIDENCE_DIR: hostTurnDir },
    })
    expect(result.status, `driver exit=${String(result.status)}\n${result.stderr}`).toBe(2)
    // The directory not existing at all is the same fact as "no document": the write path only
    // creates it on a completed turn.
    const hostTurnNames = existsSync(hostTurnDir) ? readdirSync(hostTurnDir).filter((name) => name.endsWith('-host-turn.json')) : []
    expect(hostTurnNames).toEqual([])
    const evidence = JSON.parse(readFileSync(join(evidenceDir, 'packaged-first-run-result.json'), 'utf8'))
    expect(evidence.hostTurnEvidence).toEqual({ written: false, fileName: null, reason: 'turn-not-completed' })
  })
})

/**
 * The failure-of-the-failure: a probe that dies without writing its result file reads as "never
 * ran", which is the opposite of what happened. A bad app path used to kill the process on the
 * spawn's async error event before cleanup ever ran.
 */
describe('packaged first-run driver: a fatal launch still lands in the result file', () => {
  const fatalRoots: string[] = []
  afterEach(() => {
    while (fatalRoots.length > 0) rmSync(fatalRoots.pop() as string, { recursive: true, force: true })
  })

  it('writes a result with a non-null fatal when the app path does not exist', () => {
    const base = mkdtempSync(join(tmpdir(), 'sage-first-run-'))
    fatalRoots.push(base)
    const evidenceDir = join(base, 'evidence')
    const { command, env } = nodeCommand()
    const result = spawnSync(command, [
      probe,
      join(base, 'NoSuchApp.app'),
      join(base, 'root-absent'),
      join(base, 'workspace'),
      evidenceDir,
      '60993',
    ], { cwd: shellRoot, encoding: 'utf8', env: { ...process.env, ...env }, timeout: 30_000 })
    expect(result.status, `driver exit=${String(result.status)}\n${result.stderr}`).toBe(1)
    expect(result.stderr).toContain('spawn-failed')
    const evidence = JSON.parse(readFileSync(join(evidenceDir, 'packaged-first-run-result.json'), 'utf8'))
    expect(typeof evidence.fatal).toBe('string')
    expect(evidence.fatal).toContain('spawn-failed')
    expect(evidence.blockers.some((blocker: { reason?: string }) => blocker.reason?.startsWith('spawn-failed') === true)).toBe(true)
    // finishedAt proves the run went through cleanup — the thing the old crash skipped.
    expect(evidence.finishedAt).not.toBeNull()
  })
})

/**
 * The builder is pure, so the completed path is pinned with fake result objects: a real completed
 * turn needs a funded model credential, and an unpinned completed path is exactly the gap that let
 * `hostIntegration` sit at 0 verified rows.
 */
describe('packaged first-run host-turn evidence builder', () => {
  const scratch: string[] = []
  afterEach(() => {
    while (scratch.length > 0) rmSync(scratch.pop() as string, { recursive: true, force: true })
  })
  const PROBE_INPUTS = {
    appPath: '/Users/example/private/Sage.app',
    sageRoot: '/Users/example/private/root',
    workspace: '/Users/example/private/workspace',
    port: 60999,
  }
  const completedResult = () => ({
    inputs: PROBE_INPUTS,
    classification: 'accepted',
    requestId: 'req-sage.11111111-1111-4111-8111-111111111111',
    sourceRpcId: 'req-sage.11111111-1111-4111-8111-111111111111',
    turnEnd: '28:completed',
    attemptOutcome: 'succeeded',
    durable: { runReadable: true, runCompleted: true, assistantVisible: true },
    startedAt: '2026-10-22T12:00:00.000Z',
    finishedAt: '2026-10-22T12:01:00.000Z',
    steps: {
      send: { status: 200, body: { state: 'accepted', sessionId: 'session-11111111', requestId: 'req-sage.11111111-1111-4111-8111-111111111111', mode: 'queue' } },
      attempt: { state: 'read', active: null, last: { attemptId: 'attempt:sage.11111111-1111-4111-8111-111111111111', status: 'succeeded' } },
      history: {
        detail: {
          state: 'read', runSeq: 4, provider: 'deepseek-official', model: 'deepseek-flash',
          endSeq: 17, endReason: 'completed', outputPreview: '已完成。', outputTruncated: false,
        },
      },
    },
  })
  const source = { commit: '0f888b92aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', worktreeClean: true, trialBuild: true }
  const now = () => '2026-10-22T12:05:00.000Z'

  it('emits a complete, sanitized, passed document for a completed turn', () => {
    const built = buildHostTurnEvidence(completedResult(), source, { now })
    expect(built.ok).toBe(true)
    if (!built.ok) throw new Error(built.reason)
    expect(built.fileName).toBe('2026-10-22-packaged-first-run-host-turn.json')
    const document = built.value as unknown as {
      kind: string, passed: boolean, capturedAt: string,
      scope: { provesCurrentHead: boolean },
      artifact: { app: string, sourceCommit: string, worktreeClean: boolean },
      observed: { startedAt: string, finishedAt: string },
      send: { state: string, sessionId: string, requestId: string, mode: string },
      host: { sourceRpcId: string, receiptRequestId: string, rpcIdEqualsReceiptRequestId: boolean },
      turn: { lastTurnEnd: string, attempt: { attemptId: string, status: string }, durableRun: { endReason: string }, durableAssistant: { textLength: number, textSha256: string, truncated: boolean } },
      providerModel: { provider: string, model: string },
      desensitization: { assertion: string },
    }
    // The gate's machine criteria.
    expect(document.kind).toBe(HOST_TURN_EVIDENCE_KIND)
    expect(document.kind).toBe('sage.host-turn-evidence.v2')
    expect(document.passed).toBe(true)
    // The A2-T5 six items, one assertion each.
    expect(document.artifact).toEqual({ app: 'packaged Sage.app (trial build)', sourceCommit: source.commit, worktreeClean: true, trialBuild: true })
    expect(document.send).toMatchObject({ state: 'accepted', sessionId: 'session-11111111', requestId: 'req-sage.11111111-1111-4111-8111-111111111111' })
    expect(document.observed).toEqual({ startedAt: '2026-10-22T12:00:00.000Z', finishedAt: '2026-10-22T12:01:00.000Z' })
    expect(document.host).toMatchObject({ sourceRpcId: document.send.requestId, receiptRequestId: document.send.requestId, rpcIdEqualsReceiptRequestId: true })
    expect(document.turn.lastTurnEnd).toBe('28:completed')
    expect(document.turn.attempt).toEqual({ attemptId: 'attempt:sage.11111111-1111-4111-8111-111111111111', status: 'succeeded' })
    expect(document.turn.durableRun.endReason).toBe('completed')
    expect(document.turn.durableAssistant).toEqual({
      textLength: '已完成。'.length,
      textSha256: createHash('sha256').update('已完成。', 'utf8').digest('hex'),
      truncated: false,
    })
    expect(document.providerModel).toMatchObject({ provider: 'deepseek-official', model: 'deepseek-flash' })
    expect(document.desensitization.assertion).toContain('refuses the write')
    expect(document.scope.provesCurrentHead).toBe(true)
    // Sanitization, proven on the bytes that would be committed.
    const serialized = JSON.stringify(built.value)
    expect(serialized).not.toContain('/Users/')
    expect(serialized).not.toContain(PROBE_INPUTS.sageRoot)
    expect(serialized).not.toContain(PROBE_INPUTS.workspace)
    expect(() => JSON.parse(serialized)).not.toThrow()
  })

  it('never writes for a turn that did not complete, whatever the shape of the failure', () => {
    const variants: ReadonlyArray<{ readonly name: string, readonly mutate: (result: ReturnType<typeof completedResult>) => void }> = [
      { name: 'send refused', mutate: (r) => { r.classification = 'refused'; r.steps.send.body.state = 'refused' } },
      { name: 'turn end error', mutate: (r) => { r.turnEnd = '17:error' } },
      { name: 'attempt failed', mutate: (r) => { r.attemptOutcome = 'failed'; r.steps.attempt.last.status = 'failed' } },
      { name: 'durable run incomplete', mutate: (r) => { r.durable.runCompleted = false; r.steps.history.detail.endReason = 'error' } },
      { name: 'assistant not visible', mutate: (r) => { r.durable.assistantVisible = false } },
    ]
    for (const variant of variants) {
      const result = completedResult()
      variant.mutate(result)
      expect(buildHostTurnEvidence(result, source, { now }), variant.name).toEqual({ ok: false, reason: 'turn-not-completed' })
    }
  })

  it('refuses when the host attribution does not match, when the binding is unreadable, or when a leak is detected', () => {
    const mismatch = completedResult()
    mismatch.sourceRpcId = 'req-sage.22222222-2222-4222-8222-222222222222'
    expect(buildHostTurnEvidence(mismatch, source, { now })).toEqual({ ok: false, reason: 'host-attribution-mismatch' })

    expect(buildHostTurnEvidence(completedResult(), { commit: null, worktreeClean: null, trialBuild: true }, { now }))
      .toEqual({ ok: false, reason: 'source-binding-unavailable' })

    // A leak that the whitelist would otherwise carry through (an id field turn out to hold a
    // path): the pre-write scan must refuse the document, never redact it silently.
    const poisoned = completedResult()
    poisoned.steps.send.body.sessionId = '/Users/example/private/session'
    const refused = buildHostTurnEvidence(poisoned, source, { now })
    expect(refused.ok).toBe(false)
    if (refused.ok) throw new Error('expected refusal')
    expect(refused.reason.startsWith('sanitization-failed:')).toBe(true)
  })

  it('records a truncated assistant preview without minting a hash it cannot reproduce', () => {
    const truncated = completedResult()
    truncated.steps.history.detail.outputTruncated = true
    const built = buildHostTurnEvidence(truncated, source, { now })
    expect(built.ok).toBe(true)
    if (!built.ok) throw new Error(built.reason)
    const assistant = (built.value as { turn: { durableAssistant: unknown } }).turn.durableAssistant
    expect(assistant).toEqual({ textLength: null, textSha256: null, truncated: true, previewLength: '已完成。'.length })
  })

  it('computes provesCurrentHead from the worktree fact instead of claiming it', () => {
    const built = buildHostTurnEvidence(completedResult(), { ...source, worktreeClean: false }, { now })
    expect(built.ok).toBe(true)
    if (!built.ok) throw new Error(built.reason)
    const value = built.value as { scope: { provesCurrentHead: boolean }, artifact: { worktreeClean: boolean } }
    expect(value.scope.provesCurrentHead).toBe(false)
    expect(value.artifact.worktreeClean).toBe(false)
  })

  it('refuses a non-trial artifact and records a stale artifact as not proving HEAD', () => {
    expect(buildHostTurnEvidence(completedResult(), { ...source, trialBuild: false }, { now }))
      .toEqual({ ok: false, reason: 'artifact-not-trial' })
    // A trial artifact built from a different (older) commit is still a real artifact; it just
    // does not prove the repository HEAD. The document must say so via provesCurrentHead=false
    // and carry the artifact's own commit, not the repo HEAD an earlier builder copied.
    const headCommit = 'ffffffffbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
    const built = buildHostTurnEvidence(completedResult(), { ...source, headCommit }, { now })
    expect(built.ok).toBe(true)
    if (!built.ok) throw new Error(built.reason)
    const value = built.value as {
      scope: { provesCurrentHead: boolean },
      artifact: { sourceCommit: string, headCommit: string, trialBuild: boolean },
    }
    expect(value.scope.provesCurrentHead).toBe(false)
    expect(value.artifact).toMatchObject({ sourceCommit: source.commit, headCommit, trialBuild: true })
  })

  it('records the stream observation, and never invents one when the route was not seen', () => {
    const observed = Object.assign(completedResult(), {
      stream: {
        observed: true, requests: 1, responses: [{ status: 200, mimeType: 'text/event-stream', at: '2026-10-22T12:00:30.000Z' }],
        enabledAt: '2026-10-22T12:00:00.000Z', firstRequestAt: '2026-10-22T12:00:29.000Z',
        firstResponseAt: '2026-10-22T12:00:30.000Z', lastResponseAt: '2026-10-22T12:00:30.000Z', reason: null,
      },
    })
    const built = buildHostTurnEvidence(observed, source, { now })
    expect(built.ok).toBe(true)
    if (!built.ok) throw new Error(built.reason)
    const stream = (built.value as { stream: { observed: boolean, responseCount: number, responses: { status: number }[], reason: string | null } }).stream
    expect(stream).toMatchObject({ observed: true, responseCount: 1, reason: null })
    expect(stream.responses[0].status).toBe(200)

    const unseen = Object.assign(completedResult(), {
      stream: {
        observed: false, requests: 0, responses: [], enabledAt: '2026-10-22T12:00:00.000Z',
        firstRequestAt: null, firstResponseAt: null, lastResponseAt: null, reason: 'not-observed',
      },
    })
    const missing = buildHostTurnEvidence(unseen, source, { now })
    expect(missing.ok).toBe(true)
    if (!missing.ok) throw new Error(missing.reason)
    // "Not seen" stays a named reason; it must not be written as a zero that reads as a count.
    expect((missing.value as { stream: { observed: boolean, reason: string } }).stream)
      .toMatchObject({ observed: false, reason: 'not-observed' })
  })

  it('records every /.sage/* route the run saw a response for, not just the stream', () => {
    // ADR-0427 D2: a row whose routeRefs say GET /.sage/state needs a reading that observed that
    // route. Keeping only the stream here is what let 16 rows cite a stream reading for state rows.
    const withRoutes = Object.assign(completedResult(), {
      routeReadings: {
        routes: {
          'GET /.sage/state': { requests: 16, responses: 16, firstRequestAt: '2026-10-22T12:00:01.000Z', statuses: [200] },
          'POST /.sage/context/select': { requests: 1, responses: 1, firstRequestAt: '2026-10-22T12:00:02.000Z', statuses: [200] },
          // Requested but never answered: must not be reported as observed.
          'POST /.sage/session/send': { requests: 1, responses: 0, firstRequestAt: '2026-10-22T12:00:03.000Z', statuses: [] },
        },
      },
    })
    const built = buildHostTurnEvidence(withRoutes, source, { now })
    expect(built.ok).toBe(true)
    if (!built.ok) throw new Error(built.reason)
    const observedRoutes = (built.value as { observedRoutes?: { route: string, statuses: number[] }[] }).observedRoutes
    expect(observedRoutes).toBeDefined()
    expect(observedRoutes?.map(entry => entry.route)).toEqual([
      'GET /.sage/state',
      'POST /.sage/context/select',
    ])
    expect(observedRoutes?.[0].statuses).toEqual([200])
  })

  it('records additive turnProcess, artifacts, runningObserved, writingObserved, rowFacts and supports interrupted / ui-read outcomes', () => {
    const rich = Object.assign(completedResult(), {
      runningObserved: true,
      writingObserved: { name: 'write', file: 'demo.html', state: 'running' },
      turnProcess: {
        durationMs: 4200,
        iterations: 2,
        fileWrites: [{ name: 'write', file: 'demo.html', state: 'done', durationMs: 800, added: 10, removed: 0, hunks: [{ old: null, new: '<h1>纸飞机清单</h1>' }] }],
      },
      actions: ['copy', 'retry'],
      artifacts: { state: 'read', items: [{ artifactId: 'art-1', name: 'demo.html', kind: 'html', state: 'ready' }] },
      rowFacts: { stateId: 'QDR.S01.session.running', runningObserved: true },
    })
    const builtRich = buildHostTurnEvidence(rich, source, { now, slug: 's01-session-running' })
    expect(builtRich.ok).toBe(true)
    if (!builtRich.ok) throw new Error(builtRich.reason)
    expect(builtRich.fileName).toBe('2026-10-22-s01-session-running-host-turn.json')
    const val = builtRich.value as Record<string, unknown>
    expect((val.observed as Record<string, unknown>).runningObserved).toBe(true)
    expect((val.observed as Record<string, unknown>).writingObserved).toEqual({ name: 'write', file: 'demo.html', state: 'running' })
    expect((val.turn as Record<string, unknown>).turnProcess).toEqual({
      durationMs: 4200,
      iterations: 2,
      fileWrites: [{ name: 'write', file: 'demo.html', state: 'done', durationMs: 800, added: 10, removed: 0, hunkCount: 1 }],
    })
    expect((val.turn as Record<string, unknown>).actions).toEqual(['copy', 'retry'])
    expect(val.artifacts).toEqual({ state: 'read', count: 1, items: [{ artifactId: 'art-1', name: 'demo.html', kind: 'html', state: 'ready' }] })
    expect(val.rowFacts).toEqual({ stateId: 'QDR.S01.session.running', runningObserved: true })

    // Interrupted turn evidence (S08.reply.interrupted)
    const interrupted = buildHostTurnEvidence({
      inputs: PROBE_INPUTS,
      startedAt: '2026-10-22T12:00:00.000Z',
      finishedAt: '2026-10-22T12:00:10.000Z',
      paused: true,
      turnEnd: '15:aborted',
      attemptOutcome: 'failed',
      routeReadings: { routes: { 'POST /.sage/session/stop': { requests: 1, responses: 1, statuses: [200] } } },
      rowFacts: { stateId: 'QDR.S08.reply.interrupted', paused: true },
    }, source, { now, expectedOutcome: 'interrupted', slug: 's08-reply-interrupted' })
    expect(interrupted.ok).toBe(true)

    // UI-triggered host route read evidence (e.g. model-config, files menu, anchor, history)
    const uiRead = buildHostTurnEvidence({
      inputs: PROBE_INPUTS,
      startedAt: '2026-10-22T12:00:00.000Z',
      finishedAt: '2026-10-22T12:00:02.000Z',
      routeReadings: { routes: { 'POST /.sage/model-config': { requests: 1, responses: 1, statuses: [200] } } },
      rowFacts: { stateId: 'QDR.P06.settings.models.entry', dialog: 'models-entry' },
    }, source, { now, expectedOutcome: 'ui-read', slug: 'p06-settings-models-entry' })
    expect(uiRead.ok).toBe(true)
  })

  it('lands a completed document on disk under the dated name, and refuses to write anything else', () => {
    const base = mkdtempSync(join(tmpdir(), 'sage-first-run-evidence-'))
    scratch.push(base)
    const built = buildHostTurnEvidence(completedResult(), source, { now })
    expect(built.ok).toBe(true)
    if (!built.ok) throw new Error(built.reason)
    const target = writeHostTurnEvidence(join(base, 'evidence'), built)
    expect(target).toBe(join(base, 'evidence', '2026-10-22-packaged-first-run-host-turn.json'))
    const onDisk = JSON.parse(readFileSync(target, 'utf8'))
    expect(onDisk.kind).toBe(HOST_TURN_EVIDENCE_KIND)
    expect(onDisk.passed).toBe(true)
    // The writer is the last gate: a refused (or malformed) build must never reach the disk.
    // The assertion pins the guard's own named refusal — `path.join` would throw a TypeError of
    // its own for a missing name, and a message-less `toThrow(TypeError)` cannot tell the two
    // apart (the mutation proof caught exactly that weakness).
    expect(() => writeHostTurnEvidence(join(base, 'evidence'), { ok: false, reason: 'turn-not-completed' } as never)).toThrow(/ok build result/)
    expect(() => writeHostTurnEvidence(join(base, 'evidence'), null as never)).toThrow(/ok build result/)
  })
})
