#!/usr/bin/env node
/**
 * Batch 4: packaged first-run CDP driver.
 *
 * Drives a REAL packaged Sage.app (trial artifact) through the first-run product loop and records
 * what actually happened:
 *   bootstrap → adopt (trial workspace env, no native dialog) → draft create/update/prepare/
 *   convert → matter link + set-default → context/select → session send → attempt/history reads.
 *
 * Why not an existing probe:
 *   - `accept-dmg.mjs` only mounts/launches a DMG and runs the read-only live check.
 *   - the dev probes import `lib/main/index.js`, so `app.isPackaged === false` and the trial
 *     artifact gate never runs.
 *   - `desktop-live-check.mjs` never sends.
 *
 * This driver attaches over CDP to the packaged renderer and calls the real `/.sage/*` routes from
 * inside it. It never mocks a route, never serves a fixture document, and never treats `blocked`
 * as a pass. The only seam it does not touch is the native picker: trial mode supplies the
 * workspace path through the environment, which is exactly the path under test.
 *
 * Usage:
 *   node packaged-first-run-probe.mjs <Sage.app> <SAGE_ROOT> <workspace> <evidence-dir> <port>
 *
 * Exit code 0 only when the send is `accepted`, the turn reached `completed`, the durable run is
 * readable, and the attempt settled `succeeded`. Everything else exits non-zero and names why.
 *
 * A completed turn additionally writes a whitelisted `sage.host-turn-evidence.v2` document (the
 * A2-T5 six-item shape) for the state matrix to cite — default target
 * `docs/notes/implemented/packaging/evidence/`, overridable with
 * SAGE_FIRST_RUN_HOST_TURN_EVIDENCE_DIR (tests redirect it to a temp directory). An incomplete
 * turn writes nothing; the raw result file's `hostTurnEvidence` field names the reason.
 */
import { execFileSync, spawn } from 'node:child_process'
import { closeSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

import { buildHostTurnEvidence, writeHostTurnEvidence } from './packaged-first-run-evidence.mjs'

const argv = process.argv.slice(2)
const [appArgument, rootArgument, workspaceArgument, evidenceArgument, portArgument] = argv
if ([appArgument, rootArgument, workspaceArgument, evidenceArgument, portArgument].some((value) => value === undefined)) {
  process.stderr.write('usage: node packaged-first-run-probe.mjs <Sage.app> <SAGE_ROOT> <workspace> <evidence-dir> <port> [--root-mode fresh|prepared]\n')
  process.exit(2)
}
/** `fresh` (default) keeps the first-install claim honest: the root must be absent or empty.
 *  `prepared` is an explicit opt-in for a root that was set up on purpose — a fresh root cannot
 *  carry a credential a human wrote through the app, and verifying a real turn needs one. It is
 *  never inferred from the root's contents: reading a non-empty root as "prepared" would turn
 *  every stale root into a silent first-run reading again. */
const rootModeIndex = argv.indexOf('--root-mode')
const rootMode = rootModeIndex === -1 ? 'fresh' : argv[rootModeIndex + 1]
if (rootMode !== 'fresh' && rootMode !== 'prepared') {
  process.stderr.write(`invalid --root-mode: ${String(rootMode)} (expected fresh or prepared)\n`)
  process.exit(2)
}
const appPath = resolve(appArgument)
const sageRoot = resolve(rootArgument)
const workspace = resolve(workspaceArgument)
const evidenceDir = resolve(evidenceArgument)
const port = Number(portArgument)
if (!Number.isSafeInteger(port) || port <= 0 || port > 65535) {
  process.stderr.write(`invalid CDP port: ${String(portArgument)}\n`)
  process.exit(2)
}
if (!isAbsolute(sageRoot) || !isAbsolute(workspace)) {
  process.stderr.write('SAGE_ROOT and workspace must resolve to absolute paths\n')
  process.exit(2)
}
mkdirSync(evidenceDir, { recursive: true })

/** The settlement window must clear the harness's own stream-idle watchdog before it can claim
 *  "hung": `llm-deepseek/src/defaults.ts` sets DEFAULT_STREAM_IDLE_TIMEOUT_MS = 300_000, and the
 *  watchdog arms at `next()` entry (before the first byte), so a 240 s window ends inside the
 *  harness's own timeout and cannot distinguish a hang from a not-yet-fired idle timeout. */
const SEND_TIMEOUT_MS = 480_000
const CHAIN_TIMEOUT_MS = 60_000
const READY_TIMEOUT_MS = 120_000
/** The runtime-inventory scan is the slowest thing on the first-run path: measured 8.8 s on a
 *  warm root and still unfinished after 24 s on a cold packaged root. The driver waits for it
 *  before sending, because "the user waited for the environment check" is what a first-run
 *  closure claims — sending earlier only proves the backend refuses by the right name.
 *  Same order of magnitude as SEND_TIMEOUT_MS: the scan is local I/O plus one Host round trip. */
const READINESS_TIMEOUT_MS = 120_000
/** 500 ms keeps the wait cheap (the whole scan is seconds, not milliseconds) while still catching
 *  the settlement promptly once it lands. A fixed sleep would not. */
const READINESS_POLL_MS = 500

const evidence = {
  kind: 'sage.packaged-first-run.v1',
  startedAt: new Date().toISOString(),
  inputs: { appPath, sageRoot, workspace, port },
  /** The root-freshness fact the run was admitted on (`absent` / `empty-directory`), or the
   *  deviation that refused it. Declared up front so a refusal still shows what it saw. */
  rootFreshness: null,
  launch: { pid: null, pgid: null, command: null, exit: null },
  bootstrap: null,
  steps: { adopt: null, draft: null, link: null, select: null, send: null, attempt: null, history: null },
  classification: null,
  admissionStage: null,
  compatibilityBranch: null,
  probeReadout: null,
  /** Milliseconds spent waiting for the runtime-inventory scan to settle. Declared up front (not
   *  only assigned on success) so the key is always present: an assignment-only field disappears
   *  from the result file when the run never reaches it, and "missing" reads as "not measured". */
  readinessWaitMs: null,
  /** How many `/.sage/state` reads the settlement loop made. That read is what fires the
   *  post-turn observer which closes the attempt, so this number is the loop's own activity
   *  proof — zero would mean the closure could never have been triggered. */
  closureTriggerReads: 0,
  code: null,
  requestId: null,
  sourceRpcId: null,
  turnEnd: null,
  /** ADR-0377 era instrumentation: the session-channel turnProcess fold at hang time — the only
   *  observable that bisects "stuck before the first step" (steps: 0, endedAt: null) from
   *  "stuck inside a step". Declared up front so the key survives any hang path. */
  turnProcess: null,
  durable: { runReadable: false, runCompleted: false, assistantVisible: false },
  attemptOutcome: null,
  /** The run's fatal error, when one killed it before any step could answer. Declared up front:
   *  a probe that dies without a result file reads as "never ran", so every fatal path must still
   *  land here and in the written result. */
  fatal: null,
  /** The host-turn evidence write outcome: null until the write path runs, then
   *  `{ written, fileName, reason }` — a not-written run keeps its named reason instead of
   *  leaving "no file" ambiguous. */
  hostTurnEvidence: null,
  blockers: [],
  cleanup: { termSent: false, killSent: false, groupAlive: false, cdpClosed: false },
  finishedAt: null,
}

const blocked = (step, reason, detail = null) => {
  evidence.blockers.push({ step, reason, detail })
  process.stderr.write(`[first-run] blocked ${step}: ${reason}\n`)
}

/** The two bodies a stuck settlement loop must report, stripped to the fields that tell the three
 *  failure shapes apart. Neither carries message text: the attempt body is ids and statuses, and
 *  the session-channel body is reduced to its edge/execution facts. An unavailable answer keeps
 *  its own code so "endpoint down" is not reported as "still running". */
function sanitizeAttemptStatus(body) {
  if (body === null || typeof body !== 'object') return null
  if (body.state !== 'read') return { state: body.state ?? null, code: body.code ?? null }
  const active = body.active
  return {
    state: body.state,
    active: active === null || active === undefined
      ? null
      : {
          requestId: typeof active.requestId === 'string' ? active.requestId : null,
          evidence: active.evidence ?? null,
          dispatchUnknown: active.dispatchUnknown === true,
        },
    last: body.last === null || body.last === undefined
      ? null
      : { attemptId: body.last.attemptId ?? null, status: body.last.status ?? null },
  }
}

function sanitizeSessionChannel(body) {
  const channel = body?.sessionChannel
  if (channel === null || channel === undefined) return null
  return {
    state: channel.state ?? null,
    execution: channel.execution ?? null,
    lastTurnEnd: channel.lastTurnEnd ?? null,
    lastTurnEndEdge: channel.lastTurnEndEdge ?? null,
    turnProcess: channel.turnProcess ?? null,
  }
}

/** Same shape as accept-dmg's buildLaunchEnvironment, plus the three trial variables. */
function launchEnvironment(source, root, trialWorkspace) {
  const environment = {
    PATH: '/usr/bin:/bin:/usr/sbin:/sbin',
    SAGE_ROOT: root,
    SAGE_TRIAL_MODE: '1',
    SAGE_TRIAL_BUILD: '1',
    SAGE_TRIAL_WORKSPACE: trialWorkspace,
    // The packaged app emits its own branch-level diagnosis on stderr when this is on:
    // `ADMISSION-PROBE` (the full admission result) and `COMPATIBILITY-PROBE` (one line per
    // unavailable branch). Without it a `protected-effect-unavailable` carries no stage in the
    // HTTP body, so the driver can only report the generic code.
    SAGE_DISPATCH_PROBE: '1',
  }
  for (const key of ['HOME', 'TMPDIR', 'USER', 'LOGNAME', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TZ', '__CF_USER_TEXT_ENCODING']) {
    if (typeof source[key] === 'string' && source[key] !== '') environment[key] = source[key]
  }
  return environment
}

/** Set when the spawn itself failed (most often ENOENT: the app path does not exist). Without a
 *  listener, that async 'error' event is an uncaughtException: the process dies before `cleanup`,
 *  and a run with no result file reads as "the probe never ran" — the failure-of-the-failure this
 *  driver must not have. Recorded, then surfaced by `waitForPage` so the run reaches cleanup. */
let launchFailure = null

function startApp() {
  const executable = join(appPath, 'Contents', 'MacOS', 'Sage')
  const stdoutFd = openSync(join(evidenceDir, 'launch-stdout.log'), 'w')
  const stderrFd = openSync(join(evidenceDir, 'launch-stderr.log'), 'w')
  const child = spawn(executable, [`--remote-debugging-port=${String(port)}`], {
    cwd: join(appPath, 'Contents', 'MacOS'),
    env: launchEnvironment(process.env, sageRoot, workspace),
    detached: true,
    stdio: ['ignore', stdoutFd, stderrFd],
  })
  closeSync(stdoutFd)
  closeSync(stderrFd)
  child.unref()
  evidence.launch.pid = child.pid ?? null
  evidence.launch.pgid = child.pid ?? null
  evidence.launch.command = executable
  child.once('error', (error) => {
    launchFailure = `spawn-failed:${String(error?.code ?? error?.message ?? error).slice(0, 200)}`
    blocked('launch', launchFailure)
  })
  child.once('exit', (code, signal) => { evidence.launch.exit = { code, signal } })
  return child.pid
}

function groupAlive(pgid) {
  try {
    process.kill(-pgid, 0)
    return true
  } catch (error) {
    if (error !== null && typeof error === 'object' && error.code === 'ESRCH') return false
    throw error
  }
}

function signalGroup(pgid, signal) {
  try {
    process.kill(-pgid, signal)
    return true
  } catch (error) {
    if (error !== null && typeof error === 'object' && error.code === 'ESRCH') return false
    throw error
  }
}

async function waitForPage(deadlineMs) {
  const end = Date.now() + deadlineMs
  while (Date.now() < end) {
    // A failed spawn means the page can never appear; without this check the wait would burn the
    // whole deadline before failing, and a killed run loses the result file to a timeout instead
    // of naming the launch error.
    if (launchFailure !== null) throw new Error(`app launch failed: ${launchFailure}`)
    try {
      const response = await fetch(`http://127.0.0.1:${String(port)}/json/list`, { signal: AbortSignal.timeout(2000) })
      const targets = await response.json()
      const page = Array.isArray(targets)
        ? targets.find((target) => typeof target?.url === 'string' && target.url.startsWith('dsh-app://app/index.html'))
        : undefined
      if (page?.webSocketDebuggerUrl !== undefined) return page
    } catch {
      // The port is not listening yet; retry until the deadline.
    }
    await delay(250)
  }
  throw new Error('CDP page did not appear within the deadline')
}

async function connect(webSocketDebuggerUrl) {
  const socket = new WebSocket(webSocketDebuggerUrl)
  const pending = new Map()
  let nextId = 0
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(String(event.data))
    const waiter = pending.get(message.id)
    if (waiter === undefined) return
    pending.delete(message.id)
    clearTimeout(waiter.timer)
    if (message.error) waiter.reject(new Error(message.error.message))
    else waiter.resolve(message.result)
  })
  await new Promise((resolveOpen, rejectOpen) => {
    const timer = setTimeout(() => rejectOpen(new Error('CDP connection timeout')), 10_000)
    socket.addEventListener('open', () => { clearTimeout(timer); resolveOpen() }, { once: true })
    socket.addEventListener('error', () => { clearTimeout(timer); rejectOpen(new Error('CDP connection failed')) }, { once: true })
  })
  const send = (method, params = {}) => new Promise((resolveSend, rejectSend) => {
    const id = ++nextId
    const timer = setTimeout(() => { pending.delete(id); rejectSend(new Error(`CDP timeout: ${method}`)) }, 15_000)
    pending.set(id, { resolve: resolveSend, reject: rejectSend, timer })
    socket.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async (expression) => {
    const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (response.exceptionDetails !== undefined) throw new Error(`evaluate failed: ${String(response.exceptionDetails.text)}`)
    return response.result.value
  }
  return { socket, send, evaluate }
}

/** One real `/.sage/*` call from inside the packaged renderer. */
function routeCall(evaluate) {
  return async (path, body) => evaluate(`fetch(${JSON.stringify(path)}, ${JSON.stringify({
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: 'no-store',
  })}).then(async (response) => ({ status: response.status, body: await response.json().catch(() => null) }))`)
}

/** Poll `readout.plugins` until the runtime-inventory scan settles. Returns the last read body on
 *  success, `undefined` after writing the named blocker on timeout.
 *
 *  `read` is the only settled-and-usable state (a current observation exists). Every other value
 *  is a distinct fact in the readout (`inventory-not-read` while the scan runs, the scan's own
 *  code when it failed, `host-epoch-unavailable` / `inventory-epoch-stale` when the epoch moved)
 *  and none of them is worth waiting longer for — so a timeout reports whatever the last read was
 *  instead of guessing which one it should have been. */
async function waitForReadiness(call) {
  const end = Date.now() + READINESS_TIMEOUT_MS
  let last = null
  while (Date.now() < end) {
    const state = await call('/.sage/state').catch(() => ({ body: null }))
    const plugins = state?.body?.readout?.plugins ?? null
    last = plugins
    if (plugins?.state === 'read') return state.body
    await delay(READINESS_POLL_MS)
  }
  blocked('readiness', 'runtime-inventory-not-settled', last)
  return undefined
}

async function waitFor(probe, deadlineMs, label) {
  const end = Date.now() + deadlineMs
  while (Date.now() < end) {
    const value = await probe().catch(() => undefined)
    if (value !== undefined && value !== null && value !== false) return value
    await delay(200)
  }
  throw new Error(`timed out waiting for ${label}`)
}

function failureCodeOf(body, fallback) {
  if (body !== null && typeof body === 'object') {
    if (typeof body.code === 'string' && body.code !== '') {
      evidence.code = body.code
      // 能力探测：当前 `SessionSendOutcome`（contracts.ts:966）只有 `{state, code}`，不含
      // `stage`，所以这一行当前恒不命中。契约扩展后自动生效，不需要再改这里。
      if (typeof body.stage === 'string' && body.stage !== '') evidence.admissionStage = body.stage
      return body.code
    }
    // 同上：契约扩展后自动生效，当前恒不命中。
    if (typeof body.stage === 'string' && body.stage !== '') return `${fallback}:${body.stage}`
  }
  return fallback
}

async function runChain(call, evaluate) {
  // 1. Bootstrap: trial mode signs the ordinary vault in with synthetic facts.
  const bootstrap = await call('/.sage/bootstrap')
  evidence.bootstrap = bootstrap.body
  const auth = bootstrap.body?.auth?.status ?? 'unavailable'
  if (auth !== 'signed-in') {
    blocked('bootstrap', 'trial-mode-not-active', { auth, status: bootstrap.status })
    blocked('bootstrap', `identity-${String(auth)}`)
    return false
  }

  // 2. Adopt: SAGE_TRIAL_WORKSPACE feeds the picker, so no native dialog is needed.
  const adopt = await call('/.sage/workspace/adopt', {})
  evidence.steps.adopt = adopt.body
  if (adopt.body?.state !== 'adopted') {
    blocked('adopt', 'no-trusted-workspace', adopt.body)
    return false
  }
  const workspaceId = adopt.body.workspaceId
  const workspaceRoot = typeof adopt.body.path === 'string' ? adopt.body.path : workspace

  // 3. Draft chain: create → update → prepare-confirm → convert.
  const created = await call('/.sage/draft/create', { rawInput: 'P2 打包版首运闭环事项' })
  const draft = Array.isArray(created.body?.drafts) ? created.body.drafts[0] : undefined
  evidence.steps.draft = { create: { status: created.status, state: created.body?.state }, draftId: draft?.draftId ?? null }
  if (created.body?.state !== 'unlocked' || draft?.draftId === undefined) {
    blocked('draft', `draft-create-refused:${failureCodeOf(created.body, 'draft-create-failed')}`, created.body)
    return false
  }
  const draftId = draft.draftId
  const updated = await call('/.sage/draft/update', {
    draftId,
    fields: { goal: 'P2 打包版首运闭环事项', deliverable: '一页闭环读数', responsibility: '探针操作员' },
  })
  evidence.steps.draft.update = { status: updated.status, state: updated.body?.state }
  if (updated.body?.state !== 'unlocked') {
    blocked('draft', `draft-update-refused:${failureCodeOf(updated.body, 'draft-update-failed')}`, updated.body)
    return false
  }
  const prepared = await call('/.sage/draft/prepare-confirm', { draftId })
  evidence.steps.draft.prepare = { status: prepared.status, state: prepared.body?.state, confirmationId: prepared.body?.card?.confirmationId ?? null }
  if (prepared.body?.state !== 'prepared') {
    blocked('draft', `draft-prepare-refused:${failureCodeOf(prepared.body, 'draft-prepare-failed')}`, prepared.body)
    return false
  }
  const convert = await call('/.sage/draft/convert', {
    draftId,
    ...(typeof prepared.body?.card?.confirmationId === 'string' ? { confirmationId: prepared.body.card.confirmationId } : {}),
  })
  evidence.steps.draft.convert = convert.body
  if (convert.body?.state !== 'converted' || typeof convert.body?.matterRef !== 'string') {
    blocked('draft', `draft-convert-${String(convert.body?.state ?? 'failed')}:${failureCodeOf(convert.body, 'draft-convert-failed')}`, convert.body)
    return false
  }
  const matterRef = convert.body.matterRef

  // 4. Bind the matter to the workspace, then select it as the active context.
  const link = await call('/.sage/matter/link', { action: 'link', matterRef, workspaceRef: workspaceId })
  const setDefault = await call('/.sage/matter/link', { action: 'set-default', matterRef, workspaceRef: workspaceId })
  evidence.steps.link = { link: link.body, setDefault: setDefault.body }
  // `/.sage/matter/link` answers 200 for a domain refusal too; the body's `state` is the only
  // success signal (`MatterLinkState.state === 'read'`, contracts.ts). A status-only check let a
  // refused link through and the chain then failed later on an unrelated step.
  if (link.body?.state !== 'read') {
    blocked('link', `matter-link-refused:${failureCodeOf(link.body, 'matter-link-failed')}`, link.body)
    return false
  }
  if (setDefault.body?.state !== 'read') {
    blocked('link', `matter-link-default-refused:${failureCodeOf(setDefault.body, 'matter-link-failed')}`, setDefault.body)
    return false
  }
  const state = await call('/.sage/state')
  const generation = Number(state.body?.activeContext?.contextGeneration ?? 0)
  const select = await call('/.sage/context/select', { matterId: matterRef, expectedContextGeneration: generation })
  evidence.steps.select = select.body
  if (select.body?.state !== 'selected' || select.body?.context?.state !== 'active') {
    blocked('select', `context-select-refused:${failureCodeOf(select.body, 'context-select-failed')}`, select.body)
    return false
  }
  evidence.steps.select.contextGeneration = select.body?.context?.contextGeneration ?? null

  // 4b. Wait for the runtime-inventory scan to settle before sending. `readout.plugins` is the
  // observable surface of that scan (`/.sage/state` → `readout.plugins`, ReadoutState in
  // appservice/contracts.ts): it reads `unavailable/inventory-not-read` until the scan settles and
  // `read` once a current observation exists. A first-run closure means the user waited for the
  // environment check; sending earlier would only exercise the refusal path.
  const readinessStarted = Date.now()
  const readiness = await waitForReadiness(call)
  evidence.readinessWaitMs = Date.now() - readinessStarted
  if (readiness === undefined) return false

  // 4c. Supply the model credential through the product's own write route.
  //
  // A `fresh` root cannot carry a credential a human typed through the app, so without this step
  // the send is accepted and the turn dies at the model call — an accepted-then-error turn that
  // says nothing about whether the product works. The value comes from this process's
  // environment and is deliberately NEVER recorded: the evidence keeps only the route's answer
  // (state + name), never the secret, so the JSON stays safe to commit.
  const credentialSecret = process.env.DEEPSEEK_API_KEY
  if (typeof credentialSecret === 'string' && credentialSecret !== '') {
    const described = await call('/.sage/credentials', { action: 'describe', name: 'DEEPSEEK_API_KEY' })
    const written = described.body?.state === 'present'
      ? described
      : await call('/.sage/credentials', { action: 'set', name: 'DEEPSEEK_API_KEY', value: credentialSecret })
    evidence.steps.credential = {
      describeState: described.body?.state ?? null,
      wrote: described.body?.state !== 'present',
      state: written.body?.state ?? null,
      code: written.body?.code ?? null,
      name: 'DEEPSEEK_API_KEY',
    }
    if (written.body?.state === 'refused') {
      blocked('credential', `credential-refused:${failureCodeOf(written.body, 'credential-refused')}`, { state: written.body?.state, code: written.body?.code })
      return false
    }
  } else {
    evidence.steps.credential = { describeState: null, wrote: false, state: 'absent-from-environment', name: 'DEEPSEEK_API_KEY' }
    blocked('credential', 'model-credential-absent')
    return false
  }

  // 5. Send once, idle queue mode. The request body is recorded verbatim.
  //
  // The prompt must be answerable WITHOUT any context from this repository. The previous text was
  // an internal ticket name from October ("P2 打包版首运闭环发送"); the model did the right thing
  // and asked which phase was meant, which this probe has no way to answer — so the turn sat in
  // `executing` forever, 20 iterations deep, and every reading said "attempt not settled".
  // That is the probe's defect, not the product's: a trial turn must be self-contained.
  const send = await call('/.sage/session/send', {
    matterRef,
    workspaceRoot,
    text: '算一下 17 乘以 23 等于多少，只回答数字。',
  })
  evidence.steps.send = { status: send.status, body: send.body }
  const sendState = send.body?.state
  evidence.classification = ['accepted', 'deferred', 'refused', 'unknown'].includes(sendState) ? sendState : 'unrecognised'
  if (sendState !== 'accepted') {
    // A named stage is required for refusals; `protected-effect-unavailable` without one is not
    // reportable evidence.
    blocked('send', sendState === 'refused'
      ? `send-refused:${failureCodeOf(send.body, 'send-refused')}`
      : `send-${String(sendState)}`, send.body)
    return false
  }
  evidence.requestId = typeof send.body?.requestId === 'string' ? send.body.requestId : null
  return { matterRef, workspaceRoot, requestId: evidence.requestId }
}

async function collectOutcome(call) {
  // Attempt status: the reconciliation read for this send. Poll until the attempt CLOSES.
  //
  // Two facts make this loop non-obvious:
  //
  // 1. `/.sage/session/attempt-status` is READ-ONLY — it closes nothing (index.ts
  //    `sessionAttemptStatus`). The only writer is the observer behind `/.sage/state`'s
  //    `sessionChannel` provider, which calls `observePostTurn()`, and that is what appends
  //    `attempt-succeeded` / `attempt-failed`. So a loop that polls attempt-status alone can
  //    never see `active` become null: it deadlocks against the very thing it waits for.
  //    Every iteration therefore reads `/.sage/state` too, BEFORE judging this iteration.
  // 2. `last` is the most recently CLOSED attempt. Reading it while `active` is still set can
  //    return null (or an older attempt) and settle the driver on the wrong record, so the only
  //    honest terminal state is `active === null` — the same form the renderer uses
  //    (session-controller.ts resolveUncertainty). Reaching for `evidence === 'turn-ended'`
  //    instead would skip the domain closure and leave `attemptSucceeded` permanently false.
  const end = Date.now() + SEND_TIMEOUT_MS
  let lastAttempt = null
  let lastSession = null
  let settle
  while (Date.now() < end) {
    const attempt = await call('/.sage/session/attempt-status', {}).catch(() => ({ body: null }))
    lastAttempt = attempt.body
    if (lastAttempt?.state === 'read' && lastAttempt.active != null) {
      evidence.sourceRpcId = typeof lastAttempt.active.requestId === 'string'
        ? lastAttempt.active.requestId
        : evidence.sourceRpcId
    }
    // The closure trigger. This ordering is the fix: the state read must happen after this
    // iteration's attempt read and before this iteration's judgement, so the observer it fires
    // gets a chance to land before the next poll.
    const state = await call('/.sage/state').catch(() => ({ body: null }))
    lastSession = state.body
    evidence.closureTriggerReads += 1
    if (lastAttempt?.state === 'read' && lastAttempt.active === null
      && lastAttempt.last !== null && lastAttempt.last !== undefined) {
      settle = lastAttempt
      break
    }
    await delay(READINESS_POLL_MS)
  }
  if (settle === undefined) {
    // Report which of the three states the loop was actually stuck in. Without both bodies the
    // name `attempt-not-settled` cannot tell "endpoint unavailable" from "still running" from
    // "turn ended but closure never fired" — the three need different fixes.
    const channel = sanitizeSessionChannel(lastSession)
    evidence.turnProcess = channel?.turnProcess ?? null
    blocked('attempt', 'attempt-not-settled', {
      attemptStatus: sanitizeAttemptStatus(lastAttempt),
      sessionChannel: channel,
    })
    return false
  }
  evidence.steps.attempt = settle
  evidence.attemptOutcome = settle.last?.status ?? null

  // `lastTurnEndEdge` lives on the session-channel projection, not at the state root
  // (contracts.ts `SessionChannelStatus.lastTurnEndEdge`). Reading the root answered null on
  // every run, which made the `:completed` check below unreachable.
  evidence.turnEnd = lastSession?.sessionChannel?.lastTurnEndEdge ?? null

  // Durable run: list, then read the newest run's detail. A blank page is not a durable reply.
  const list = await call('/.sage/session/history', { action: 'list' })
  const run = Array.isArray(list.body?.runs) ? list.body.runs[0] : undefined
  evidence.steps.history = { list: list.body }
  if (list.body?.state !== 'read' || run === undefined) {
    blocked('history', `history-run-missing:${failureCodeOf(list.body, 'history-unavailable')}`)
    return false
  }
  const detail = await call('/.sage/session/history', { action: 'detail', runSeq: run.runSeq })
  evidence.steps.history.detail = detail.body
  evidence.durable.runReadable = detail.body?.state === 'read'
  evidence.durable.runCompleted = detail.body?.endReason === 'completed'
  evidence.durable.assistantVisible = typeof detail.body?.outputPreview === 'string' && detail.body.outputPreview.length > 0

  const turnEnded = typeof evidence.turnEnd === 'string' && evidence.turnEnd.endsWith(':completed')
  const attemptSucceeded = evidence.attemptOutcome === 'succeeded'
  if (!turnEnded) blocked('turn', `turn-end-not-completed:${String(evidence.turnEnd)}`)
  if (!evidence.durable.runCompleted) blocked('history', `run-not-completed:${String(detail.body?.endReason)}`)
  if (!evidence.durable.assistantVisible) blocked('history', 'durable-assistant-empty')
  if (!attemptSucceeded) blocked('attempt', `attempt-${String(evidence.attemptOutcome)}`)
  return turnEnded && evidence.durable.runCompleted && evidence.durable.assistantVisible && attemptSucceeded
}

/** #9: a first-run reading is only attributable to a first install when the root is fresh.
 *  "No marker" is NOT fresh — the p4 root (`sage-cred-KQkUip`) carried `drifts/`, `harness/`
 *  and an `existing` bundled profile while having no marker, so every refusal or success on it
 *  could have come from the old contents. Only two states are fresh: the path is absent, or it
 *  is an empty directory. This is a contents fact, not a heuristic. */
function checkFreshRoot(root) {
  let entry
  try {
    entry = lstatSync(root)
  } catch (error) {
    if (error?.code === 'ENOENT') return { fresh: true, state: 'absent' }
    return { fresh: false, state: `unreadable:${String(error?.code ?? error?.message ?? error)}` }
  }
  if (!entry.isDirectory()) return { fresh: false, state: 'not-a-directory' }
  try {
    const entries = readdirSync(root)
    return entries.length === 0
      ? { fresh: true, state: 'empty-directory' }
      : { fresh: false, state: `non-empty:${String(entries.length)}` }
  } catch (error) {
    return { fresh: false, state: `unreadable:${String(error?.code ?? error?.message ?? error)}` }
  }
}

async function main() {
  // `prepared` is opt-in only (see the --root-mode note at the top): the freshness check stays
  // exactly as strict for every default run.
  if (rootMode === 'prepared') {
    evidence.rootFreshness = { fresh: false, state: 'prepared-resume', optedIn: true }
    process.stderr.write('[first-run] root-mode: prepared-resume (explicit opt-in; readings are not a first-install baseline)\n')
  } else {
    const freshness = checkFreshRoot(sageRoot)
    evidence.rootFreshness = freshness
    process.stderr.write(`[first-run] root-freshness: ${freshness.state}\n`)
    if (!freshness.fresh) {
      blocked('precondition', 'root-not-fresh', { sageRoot, state: freshness.state })
      return 2
    }
  }
  if (evidence.launch.pid === null) startApp()
  const page = await waitForPage(READY_TIMEOUT_MS)
  const client = await connect(page.webSocketDebuggerUrl)
  await client.send('Runtime.enable')
  const call = routeCall(client.evaluate)
  try {
    const ready = await waitFor(async () => {
      const bootstrap = await call('/.sage/bootstrap')
      return bootstrap.status === 200 ? true : undefined
    }, CHAIN_TIMEOUT_MS, 'bootstrap route')
    if (!ready) return 1
    const chain = await runChain(call, client.evaluate)
    if (chain === false) return 1
    const outcomeOk = await collectOutcome(call)
    return outcomeOk ? 0 : 1
  } finally {
    try { client.socket.close() } catch { /* already closed */ }
  }
}

/** Read back the two probe lines the packaged app writes to stderr when SAGE_DISPATCH_PROBE=1.
 *  The HTTP body of a refusal carries only `{state, code}`, so without this the driver cannot say
 *  WHICH admission step refused. Parsing happens after the child is gone: the file is complete.
 *
 *  Nothing here may throw. This runs inside `cleanup()`, which runs inside the top-level
 *  `finally`; an exception escaping it would skip both the result write and `process.exit`,
 *  leaving a finished run with no evidence file at all — worse than a wrong exit code.
 *
 *  `probeReadout` keeps two different facts apart: 'absent' means no probe line was found (the
 *  file is missing, or the switch did not take effect), 'partial' means a probe line was found
 *  but did not parse — the signature of a log truncated mid-write. Reading `admissionStage` alone
 *  cannot tell those apart, and they mean opposite things about the run. */
function collectProbeLines() {
  try {
    let text
    try {
      // No `existsSync` pre-check: a check-then-read pair can still lose the file in between and
      // throw ENOENT unguarded. Reading directly folds ENOENT and EISDIR into one handled path.
      text = readFileSync(join(evidenceDir, 'launch-stderr.log'), 'utf8')
    } catch {
      evidence.probeReadout = 'absent'
      return
    }
    let markerCount = 0
    let parsedCount = 0
    for (const line of text.split('\n')) {
      const admission = line.indexOf('ADMISSION-PROBE ')
      if (admission !== -1) {
        markerCount += 1
        try {
          const parsed = JSON.parse(line.slice(admission + 'ADMISSION-PROBE '.length))
          parsedCount += 1
          if (typeof parsed?.stage === 'string') evidence.admissionStage = parsed.stage
        } catch { /* a line cut off mid-write is not evidence; `probeReadout` records that it happened */ }
        continue
      }
      const compatibility = line.indexOf('COMPATIBILITY-PROBE ')
      if (compatibility !== -1) {
        markerCount += 1
        try {
          const parsed = JSON.parse(line.slice(compatibility + 'COMPATIBILITY-PROBE '.length))
          parsedCount += 1
          // The first non-`enter` branch is the one that answered unavailable.
          if (typeof parsed?.branch === 'string' && parsed.branch !== 'enter' && evidence.compatibilityBranch === null) {
            evidence.compatibilityBranch = parsed.branch
          }
        } catch { /* see above */ }
      }
    }
    evidence.probeReadout = markerCount === 0 ? 'absent' : parsedCount === markerCount ? 'present' : 'partial'
  } catch {
    // Unknown-unexpected: still must not reach the caller.
    evidence.probeReadout = 'absent'
  }
}

async function cleanup() {
  // Every teardown step below can throw (a signal against a reaped pgid, a fetch against a dead
  // port). The result file is the whole point of the run, so it is written by the `finally`
  // whatever the teardown did — and `writeResultFile` itself never throws.
  try {
    const pgid = evidence.launch.pgid
    if (typeof pgid === 'number') {
      evidence.cleanup.termSent = signalGroup(pgid, 'SIGTERM')
      const end = Date.now() + 15_000
      while (Date.now() < end && groupAlive(pgid)) await delay(200)
      if (groupAlive(pgid)) {
        evidence.cleanup.killSent = signalGroup(pgid, 'SIGKILL')
        const killEnd = Date.now() + 5000
        while (Date.now() < killEnd && groupAlive(pgid)) await delay(100)
      }
      evidence.cleanup.groupAlive = groupAlive(pgid)
    }
    try {
      const response = await fetch(`http://127.0.0.1:${String(port)}/json/list`, { signal: AbortSignal.timeout(1000) })
      evidence.cleanup.cdpClosed = !response.ok
    } catch {
      evidence.cleanup.cdpClosed = true
    }
  } finally {
    evidence.finishedAt = new Date().toISOString()
    collectProbeLines()
    // Host-turn evidence first: its outcome must land in the raw result file, which is written
    // last. Both writers can fail; neither may take the other (or process.exit) down.
    writeHostTurnEvidenceFile()
    writeResultFile()
  }
}

/** The worktree the driver and the trial artifact are built from. Found dynamically (git, from
 *  this file's own location) — a hardcoded machine path would violate the rule the evidence file
 *  itself is scanned for. An unreadable binding refuses the write, never guesses. */
function readSourceBinding() {
  try {
    const root = fileURLToPath(new URL('../../../../', import.meta.url))
    const commit = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
    const status = execFileSync('git', ['-C', root, 'status', '--porcelain'], { encoding: 'utf8' })
    return { commit: /^[0-9a-f]{7,40}$/u.test(commit) ? commit : null, worktreeClean: isClean(status, root) }
  } catch {
    return { commit: null, worktreeClean: null }
  }
}

/**
 * Cleanliness, minus this probe's OWN output.
 *
 * Writing a completed run's evidence into the tracked evidence directory made every subsequent
 * run dirty by exactly one untracked file — the one the previous run had just written. So
 * `provesCurrentHead` could never be true, and the evidence it protects could never be cited.
 * A self-referential dirtiness check is not a safety property; it is a guaranteed false negative.
 *
 * Only the evidence directory is excluded. Any other untracked or modified path still counts.
 */
function isClean(porcelain, root) {
  // Normalise: `fileURLToPath(new URL('../../../../', ...))` keeps a trailing separator, and a
  // double slash makes every prefix comparison fail. That silently broke an earlier version of
  // this function — it answered "clean" for a worktree with real uncommitted edits.
  const base = root.endsWith('/') ? root.slice(0, -1) : root
  const evidenceDir = `${join(base, 'docs', 'notes', 'implemented', 'packaging', 'evidence')}/`
  return porcelain.split('\n').every((line) => {
    if (line.trim() === '') return true
    const path = line.slice(3).trim()
    // Ignorable = this probe's own output. Everything else means the worktree is not the commit.
    return `${base}/${path}`.startsWith(evidenceDir)
  })
}

/** Where a completed run's host-turn evidence lands. Default: this repo's tracked evidence
 *  directory — the point of the output is a committable file. The environment override exists so
 *  a test run can redirect it and never dirty the repo. */
function hostTurnEvidenceDirectory() {
  const override = process.env.SAGE_FIRST_RUN_HOST_TURN_EVIDENCE_DIR
  if (typeof override === 'string' && override !== '') return resolve(override)
  return join(fileURLToPath(new URL('../../../../', import.meta.url)), 'docs', 'notes', 'implemented', 'packaging', 'evidence')
}

/** Build and write the host-turn evidence document, or record by name why not. Never throws: it
 *  runs inside `cleanup()`'s finally, next to the result write that must survive it. */
function writeHostTurnEvidenceFile() {
  try {
    const built = buildHostTurnEvidence(evidence, readSourceBinding())
    if (!built.ok) {
      evidence.hostTurnEvidence = { written: false, fileName: null, reason: built.reason }
      // `turn-not-completed` is the normal path (most runs end in a refusal or a model error);
      // only the unexpected refusals deserve a stderr line.
      if (built.reason !== 'turn-not-completed') {
        process.stderr.write(`[first-run] host-turn evidence not written: ${built.reason}\n`)
      }
      return
    }
    writeHostTurnEvidence(hostTurnEvidenceDirectory(), built)
    evidence.hostTurnEvidence = { written: true, fileName: built.fileName, reason: null }
    process.stderr.write(`[first-run] host-turn evidence written: ${built.fileName}\n`)
  } catch (error) {
    evidence.hostTurnEvidence = { written: false, fileName: null, reason: `write-failed:${String(error?.message ?? error).slice(0, 200)}` }
    process.stderr.write(`[first-run] host-turn evidence write failed: ${String(error?.message ?? error)}\n`)
  }
}

/** Write the evidence file, or at worst report why not. Never throws: it is the last thing the
 *  driver does, and a throw here (or after it) would take `process.exit` down with it. */
function writeResultFile() {
  try {
    writeFileSync(join(evidenceDir, 'packaged-first-run-result.json'), `${JSON.stringify(evidence, null, 2)}\n`)
  } catch (error) {
    process.stderr.write(`[first-run] result write failed: ${String(error?.message ?? error)}\n`)
  }
}

let exitCode = 1
try {
  exitCode = await main()
} catch (error) {
  // The fatal fact lands in the evidence, not only in a blocker: a result file that cannot say
  // the run died has to be read as "completed with no findings", which is the opposite.
  evidence.fatal = String(error?.message ?? error).slice(0, 300)
  blocked('driver', `fatal:${evidence.fatal}`)
  exitCode = 1
} finally {
  await cleanup()
  process.exit(exitCode)
}
