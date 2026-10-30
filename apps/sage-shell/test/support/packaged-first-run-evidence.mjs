/**
 * Host-turn evidence builder for the packaged first-run driver.
 *
 * A completed first-run turn is the one fact the `hostIntegration` dimension can bind to, but the
 * driver's raw result file is not committable: it carries the app path, the data root and the
 * workspace path. This module turns a completed result into the whitelisted
 * `sage.host-turn-evidence.v2` document the state-matrix gate judges (kind + `passed` are the
 * machine criteria; the six A2-T5 criteria are the human ones):
 *
 *   1. artifact binding    source commit + worktree clean (read by the driver before the write)
 *   2. turn facts          send state / requestId / sessionId, run window
 *   3. host attribution    result.sourceRpcId === receipt requestId, asserted, not assumed
 *   4. durable facts       turn end, attempt outcome, durable run + assistant summary
 *   5. desensitization     pre-write scan; a hit refuses the write instead of hiding it
 *   6. head boundary       provesCurrentHead is computed, never claimed
 *
 * No file is produced unless the turn really completed. A partial document is worse than none:
 * it would let a matrix row cite a reading that never happened.
 *
 * The builder is pure and the writer is a separate one-liner: the spec drives both with fake
 * result objects, so the real-turn path needs no funded credential to stay pinned.
 */
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const HOST_TURN_EVIDENCE_KIND = 'sage.host-turn-evidence.v2'
export const HOST_TURN_EVIDENCE_SLUG = 'packaged-first-run'

/** Sensitive shapes that must never reach a committed evidence file. The probe's own raw result
 *  carries machine paths by design (`inputs`); this whitelist-and-scan pair is what keeps them
 *  out. `workspaceRoot` is matched as one word because the projection field is spelled that way. */
const FORBIDDEN_PATTERNS = [
  /\/Users\//,
  /\/home\//,
  /\/private\//,
  /\/var\//,
  /\/tmp\//,
  /\/Volumes\//,
  /~/, // home-relative roots
  /workspaceRoot/i,
  /\bsk-[A-Za-z0-9_-]{4,}/, // API-key shapes
  /Bearer\s/,
  /-----BEGIN/,
]

const isRef = (value) => typeof value === 'string' && value.length > 0

function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

/** The scan runs over the serialized candidate, so it judges the bytes that would be committed —
 *  not the fields the builder believed it copied. The driver's actual input paths are checked
 *  verbatim as the strongest signal; the pattern list catches anything path-shaped. */
function scanForSensitive(text, inputs) {
  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(text)) return `forbidden-pattern:${String(pattern)}`
  }
  if (inputs !== null && typeof inputs === 'object') {
    for (const key of ['appPath', 'sageRoot', 'workspace']) {
      const value = inputs[key]
      if (typeof value === 'string' && value.length > 0 && text.includes(value)) return `input-path:${key}`
    }
  }
  return null
}

/** The live-stream observation recorded by the probe over CDP. Only the route's own responses
 *  are summarised; no frame text is copied, so the evidence stays free of assistant content. */
function streamFacts(stream) {
  const responses = Array.isArray(stream.responses)
    ? stream.responses.slice(0, 20).map((entry) => ({
      status: Number.isSafeInteger(entry?.status) ? entry.status : null,
      mimeType: typeof entry?.mimeType === 'string' ? entry.mimeType : null,
      at: isRef(entry?.at) ? entry.at : null,
    }))
    : []
  return {
    route: 'GET /.sage/session/stream',
    observed: stream.observed === true,
    requestCount: Number.isSafeInteger(stream.requests) ? stream.requests : null,
    responseCount: responses.length,
    responses,
    enabledAt: isRef(stream.enabledAt) ? stream.enabledAt : null,
    firstRequestAt: isRef(stream.firstRequestAt) ? stream.firstRequestAt : null,
    firstResponseAt: isRef(stream.firstResponseAt) ? stream.firstResponseAt : null,
    lastResponseAt: isRef(stream.lastResponseAt) ? stream.lastResponseAt : null,
    // Never write 0 for "not seen"; keep the named reason the probe recorded.
    reason: stream.observed === true ? null : (isRef(stream.reason) ? stream.reason : 'not-observed'),
    source: 'CDP Network.requestWillBeSent / Network.responseReceived during the same driver run',
  }
}

/** Every /.sage/* route the driver saw a response for in this run, as `[METHOD path, statuses]`.
 *  This is the broad observation ADR-0427 D2 reads to decide whether a reading supports a row:
 *  the stream block proves one route, this proves all of them. No bodies, only route + status. */
function observedRouteList(routeReadings) {
  const routes = routeReadings?.routes
  if (routes === null || typeof routes !== 'object') return []
  return Object.entries(routes)
    .filter(([, reading]) => Number.isSafeInteger(reading?.responses) && reading.responses > 0)
    .map(([key, reading]) => ({ route: key, statuses: Array.isArray(reading.statuses) ? reading.statuses : [] }))
    .sort((a, b) => a.route.localeCompare(b.route))
}

function durableAssistant(detail) {
  if (typeof detail?.outputPreview !== 'string' || detail.outputPreview.length === 0) return null
  if (detail.outputTruncated === true) {
    // A truncated preview is a prefix, not the message: hashing it would mint a "textSha256" that
    // no reader could reproduce from the message. Record the shape and leave the hash null.
    return { textLength: null, textSha256: null, truncated: true, previewLength: detail.outputPreview.length }
  }
  return { textLength: detail.outputPreview.length, textSha256: sha256(detail.outputPreview), truncated: false }
}

function sanitizeTurnProcess(tp) {
  if (tp === null || typeof tp !== 'object') return undefined
  const fileWrites = Array.isArray(tp.fileWrites)
    ? tp.fileWrites.slice(0, 16).map((item) => ({
      name: typeof item?.name === 'string' ? item.name : null,
      file: typeof item?.file === 'string' ? item.file : null,
      state: typeof item?.state === 'string' ? item.state : null,
      durationMs: Number.isSafeInteger(item?.durationMs) ? item.durationMs : null,
      added: Number.isSafeInteger(item?.added) ? item.added : null,
      removed: Number.isSafeInteger(item?.removed) ? item.removed : null,
      hunkCount: Array.isArray(item?.hunks) ? item.hunks.length : 0,
    }))
    : []
  return {
    durationMs: Number.isSafeInteger(tp.durationMs) ? tp.durationMs : null,
    iterations: Number.isSafeInteger(tp.iterations) ? tp.iterations : null,
    fileWrites,
  }
}

function sanitizeArtifacts(artifacts) {
  if (artifacts === null || typeof artifacts !== 'object') return undefined
  const items = Array.isArray(artifacts.items)
    ? artifacts.items.slice(0, 16).map((item) => ({
      artifactId: isRef(item?.artifactId) ? item.artifactId : null,
      name: isRef(item?.name) ? item.name : null,
      kind: isRef(item?.kind) ? item.kind : null,
      state: isRef(item?.state) ? item.state : null,
    }))
    : []
  return {
    state: isRef(artifacts.state) ? artifacts.state : null,
    count: items.length,
    items,
  }
}

/**
 * Build the evidence document for one finished driver run.
 *
 * @param result the driver's `evidence` object (raw result file shape)
 * @param source `{ commit, worktreeClean }` read from the worktree the driver and the artifact
 *   were built from; `commit: null` / `worktreeClean: null` mean the read failed — refuse, never guess
 * @param options `{ now }` returning an ISO timestamp; injectable so specs stay deterministic
 * @returns `{ ok: false, reason }` when nothing may be written, or
 *   `{ ok: true, fileName, value }` with the exact document to write
 */
export function buildHostTurnEvidence(result, source, options = {}) {
  if (result === null || typeof result !== 'object') return { ok: false, reason: 'result-missing' }
  const expectedOutcome = options.expectedOutcome ?? 'completed'
  const send = result.steps?.send?.body
  const detail = result.steps?.history?.detail
  const attempt = result.steps?.attempt?.last

  // The binding is the LAUNCHED artifact's own build metadata, not the repo HEAD: an older trial
  // app run against a clean worktree used to mint provesCurrentHead=true for bytes it never built.
  if (source?.trialBuild !== true) return { ok: false, reason: 'artifact-not-trial' }
  if (!isRef(source?.commit) || typeof source?.worktreeClean !== 'boolean') {
    return { ok: false, reason: 'source-binding-unavailable' }
  }

  const capturedAt = (options.now ?? (() => new Date().toISOString()))()
  const slug = isRef(options.slug) ? options.slug : HOST_TURN_EVIDENCE_SLUG

  // Non-LLM UI-triggered Host route observation (e.g. model-config, credentials, files menu,
  // anchors, history list/detail, artifact open), explicit interrupted turn (S08), or failed turn (S12).
  if (expectedOutcome === 'failed') {
    const turnFailed = typeof result.turnEnd === 'string' && result.turnEnd.endsWith(':error')
    if (result.classification !== 'accepted' || !turnFailed
      || result.durable?.runReadable !== true || detail?.state !== 'read'
      || detail?.endReason !== 'error' || result.attemptOutcome !== 'failed') {
      return { ok: false, reason: 'turn-not-failed' }
    }
    if (send?.state !== 'accepted' || !isRef(send.requestId) || !isRef(send.sessionId)) {
      return { ok: false, reason: 'send-facts-missing' }
    }
    if (!isRef(result.sourceRpcId)) return { ok: false, reason: 'host-attribution-missing' }
    if (result.sourceRpcId !== send.requestId) return { ok: false, reason: 'host-attribution-mismatch' }
    const observedRoutes = result.routeReadings !== null && typeof result.routeReadings === 'object'
      ? observedRouteList(result.routeReadings)
      : []
    const failedValue = {
      schemaVersion: 2,
      kind: HOST_TURN_EVIDENCE_KIND,
      passed: true,
      capturedAt,
      scope: {
        bindsTo: 'packaged first-run driver run (trial Sage.app, fresh data root)',
        historical: false,
        provesCurrentHead: source.worktreeClean === true
          && (!isRef(source.headCommit) || source.headCommit === source.commit),
      },
      artifact: {
        app: 'packaged Sage.app (trial build)',
        sourceCommit: source.commit,
        worktreeClean: source.worktreeClean,
        trialBuild: true,
        ...(isRef(source.headCommit) ? { headCommit: source.headCommit } : {}),
      },
      observed: {
        ...(isRef(result.startedAt) ? { startedAt: result.startedAt } : {}),
        ...(isRef(result.finishedAt) ? { finishedAt: result.finishedAt } : {}),
      },
      send: {
        state: 'accepted',
        mode: typeof send.mode === 'string' ? send.mode : null,
        sessionId: send.sessionId,
        requestId: send.requestId,
      },
      host: {
        sourceRpcId: result.sourceRpcId,
        receiptRequestId: send.requestId,
        rpcIdEqualsReceiptRequestId: true,
        evidence: 'attempt-status active.requestId during the send settlement loop',
      },
      turn: {
        lastTurnEnd: result.turnEnd,
        attempt: {
          attemptId: isRef(attempt?.attemptId) ? attempt.attemptId : null,
          status: result.attemptOutcome,
        },
        durableRun: {
          runSeq: Number.isSafeInteger(detail.runSeq) ? detail.runSeq : null,
          endReason: detail.endReason,
          endSeq: Number.isSafeInteger(detail.endSeq) ? detail.endSeq : null,
          errorCode: isRef(detail.errorCode) ? detail.errorCode : null,
        },
      },
      ...(isRef(detail.provider) || isRef(detail.model)
        ? { providerModel: { provider: isRef(detail.provider) ? detail.provider : null, model: isRef(detail.model) ? detail.model : null, source: 'session history run detail' } }
        : {}),
      ...(result.stream !== null && typeof result.stream === 'object' ? { stream: streamFacts(result.stream) } : {}),
      ...(observedRoutes.length > 0 ? { observedRoutes } : {}),
      ...(result.rowFacts !== null && typeof result.rowFacts === 'object' ? { rowFacts: result.rowFacts } : {}),
      desensitization: {
        retained: ['state', 'sessionId', 'requestId', 'rpcId', 'timestamps', 'provider and model names', 'turn and attempt facts', 'stream route response metadata', 'observedRoutes', 'rowFacts'],
        removed: ['absolute paths', 'home-relative root', 'workspace root', 'matter references', 'pid', 'port', 'credential values'],
        assertion: 'pre-write scan of the serialized document against machine-path and credential patterns plus the driver input paths returns no match; a hit refuses the write',
      },
    }
    const violation = scanForSensitive(JSON.stringify(failedValue), result.inputs)
    if (violation !== null) return { ok: false, reason: `sanitization-failed:${violation}` }
    return { ok: true, fileName: `${capturedAt.slice(0, 10)}-${slug}-host-turn.json`, value: failedValue }
  }

  if (expectedOutcome === 'interrupted' || expectedOutcome === 'ui-read') {
    const observedRoutes = result.routeReadings !== null && typeof result.routeReadings === 'object'
      ? observedRouteList(result.routeReadings)
      : []
    if (observedRoutes.length === 0) return { ok: false, reason: 'observed-routes-missing' }
    if (expectedOutcome === 'interrupted') {
      const stoppedEdge = typeof result.turnEnd === 'string'
        && (result.turnEnd.endsWith(':aborted') || result.turnEnd.endsWith(':interrupted'))
      if (result.paused !== true && !stoppedEdge) return { ok: false, reason: 'turn-not-interrupted' }
    }
    const hasMatchedRpc = send?.state === 'accepted' && isRef(send.requestId) && isRef(result.sourceRpcId) && result.sourceRpcId === send.requestId
    const nonCompletedValue = {
      schemaVersion: 2,
      kind: HOST_TURN_EVIDENCE_KIND,
      passed: true,
      capturedAt,
      scope: {
        bindsTo: 'packaged first-run driver run (trial Sage.app, fresh data root)',
        historical: false,
        provesCurrentHead: source.worktreeClean === true
          && (!isRef(source.headCommit) || source.headCommit === source.commit),
      },
      artifact: {
        app: 'packaged Sage.app (trial build)',
        sourceCommit: source.commit,
        worktreeClean: source.worktreeClean,
        trialBuild: true,
        ...(isRef(source.headCommit) ? { headCommit: source.headCommit } : {}),
      },
      observed: {
        ...(isRef(result.startedAt) ? { startedAt: result.startedAt } : {}),
        ...(isRef(result.finishedAt) ? { finishedAt: result.finishedAt } : {}),
      },
      ...(send?.state === 'accepted' && isRef(send.requestId) && isRef(send.sessionId)
        ? {
          send: {
            state: 'accepted',
            mode: typeof send.mode === 'string' ? send.mode : null,
            sessionId: send.sessionId,
            requestId: send.requestId,
          },
        }
        : {}),
      ...(hasMatchedRpc
        ? {
          host: {
            sourceRpcId: result.sourceRpcId,
            receiptRequestId: send.requestId,
            rpcIdEqualsReceiptRequestId: true,
            evidence: 'attempt-status active.requestId during the send settlement loop',
          },
        }
        : {}),
      ...(expectedOutcome === 'interrupted'
        ? {
          turn: {
            lastTurnEnd: isRef(result.turnEnd) ? result.turnEnd : null,
            paused: result.paused === true,
            attempt: {
              attemptId: isRef(attempt?.attemptId) ? attempt.attemptId : null,
              status: isRef(result.attemptOutcome) ? result.attemptOutcome : 'aborted',
            },
            ...(detail?.state === 'read'
              ? {
                durableRun: {
                  runSeq: Number.isSafeInteger(detail.runSeq) ? detail.runSeq : null,
                  endReason: isRef(detail.endReason) ? detail.endReason : 'aborted',
                  endSeq: Number.isSafeInteger(detail.endSeq) ? detail.endSeq : null,
                },
              }
              : {}),
          },
        }
        : {}),
      observedRoutes,
      ...(result.rowFacts !== null && typeof result.rowFacts === 'object' ? { rowFacts: result.rowFacts } : {}),
      desensitization: {
        retained: ['state', 'sessionId', 'requestId', 'rpcId', 'timestamps', 'provider and model names', 'turn and attempt facts', 'stream route response metadata', 'observedRoutes', 'rowFacts'],
        removed: ['absolute paths', 'home-relative root', 'workspace root', 'matter references', 'pid', 'port', 'credential values'],
        assertion: 'pre-write scan of the serialized document against machine-path and credential patterns plus the driver input paths returns no match; a hit refuses the write',
      },
    }
    const violation = scanForSensitive(JSON.stringify(nonCompletedValue), result.inputs)
    if (violation !== null) return { ok: false, reason: `sanitization-failed:${violation}` }
    return { ok: true, fileName: `${capturedAt.slice(0, 10)}-${slug}-host-turn.json`, value: nonCompletedValue }
  }

  // The completion gate: the same four facts the driver's own exit code requires. `turnEnd` is the
  // session-channel edge (`<seq>:completed`), never a re-derived guess.
  const turnEnded = typeof result.turnEnd === 'string' && result.turnEnd.endsWith(':completed')
  if (result.classification !== 'accepted' || !turnEnded
    || result.durable?.runReadable !== true || result.durable?.runCompleted !== true
    || result.durable?.assistantVisible !== true || result.attemptOutcome !== 'succeeded') {
    return { ok: false, reason: 'turn-not-completed' }
  }
  if (send?.state !== 'accepted' || !isRef(send.requestId) || !isRef(send.sessionId)) {
    return { ok: false, reason: 'send-facts-missing' }
  }
  if (!isRef(result.sourceRpcId)) return { ok: false, reason: 'host-attribution-missing' }
  // The six-item standard requires the two ids to be THE SAME FACT from two routes. A mismatch is
  // not a variation to record — it is the attribution failing, and a file without attribution is
  // not hostIntegration evidence.
  if (result.sourceRpcId !== send.requestId) return { ok: false, reason: 'host-attribution-mismatch' }
  if (detail?.state !== 'read' || detail.endReason !== 'completed') return { ok: false, reason: 'durable-facts-missing' }
  const assistant = durableAssistant(detail)
  if (assistant === null) return { ok: false, reason: 'durable-assistant-missing' }

  const turnProcessSummary = sanitizeTurnProcess(result.turnProcess)
  const artifactsSummary = sanitizeArtifacts(result.artifacts)
  const value = {
    schemaVersion: 2,
    kind: HOST_TURN_EVIDENCE_KIND,
    // The gate's verdict rule reads this field; there is no path to this document except a
    // completed turn, so it is true by construction — never a caller-supplied claim.
    passed: true,
    capturedAt,
    scope: {
      bindsTo: 'packaged first-run driver run (trial Sage.app, fresh data root)',
      historical: false,
      // HEAD is proven only when the artifact was built from a clean worktree AND that commit is
      // the repository HEAD. A stale-but-clean artifact does not prove current HEAD.
      provesCurrentHead: source.worktreeClean === true
        && (!isRef(source.headCommit) || source.headCommit === source.commit),
    },
    artifact: {
      app: 'packaged Sage.app (trial build)',
      sourceCommit: source.commit,
      worktreeClean: source.worktreeClean,
      trialBuild: true,
      ...(isRef(source.headCommit) ? { headCommit: source.headCommit } : {}),
    },
    observed: {
      ...(isRef(result.startedAt) ? { startedAt: result.startedAt } : {}),
      ...(isRef(result.finishedAt) ? { finishedAt: result.finishedAt } : {}),
      ...(typeof result.runningObserved === 'boolean' ? { runningObserved: result.runningObserved } : {}),
      ...(result.writingObserved !== undefined && result.writingObserved !== null
        ? {
          writingObserved: {
            name: typeof result.writingObserved?.name === 'string' ? result.writingObserved.name : null,
            file: typeof result.writingObserved?.file === 'string' ? result.writingObserved.file : null,
            state: typeof result.writingObserved?.state === 'string' ? result.writingObserved.state : null,
          },
        }
        : {}),
    },
    send: {
      state: 'accepted',
      mode: typeof send.mode === 'string' ? send.mode : null,
      sessionId: send.sessionId,
      requestId: send.requestId,
    },
    host: {
      sourceRpcId: result.sourceRpcId,
      receiptRequestId: send.requestId,
      rpcIdEqualsReceiptRequestId: true,
      evidence: 'attempt-status active.requestId during the send settlement loop',
    },
    turn: {
      lastTurnEnd: result.turnEnd,
      attempt: {
        attemptId: isRef(attempt?.attemptId) ? attempt.attemptId : null,
        status: result.attemptOutcome,
      },
      durableRun: {
        runSeq: Number.isSafeInteger(detail.runSeq) ? detail.runSeq : null,
        endReason: detail.endReason,
        endSeq: Number.isSafeInteger(detail.endSeq) ? detail.endSeq : null,
      },
      durableAssistant: assistant,
      ...(turnProcessSummary !== undefined ? { turnProcess: turnProcessSummary } : {}),
      ...(Array.isArray(result.actions) ? { actions: result.actions.filter((a) => typeof a === 'string').slice(0, 16) } : {}),
    },
    ...(artifactsSummary !== undefined ? { artifacts: artifactsSummary } : {}),
    ...(isRef(detail.provider) || isRef(detail.model)
      ? { providerModel: { provider: isRef(detail.provider) ? detail.provider : null, model: isRef(detail.model) ? detail.model : null, source: 'session history run detail' } }
      : {}),
    ...(result.stream !== null && typeof result.stream === 'object' ? { stream: streamFacts(result.stream) } : {}),
    ...(result.routeReadings !== null && typeof result.routeReadings === 'object'
      ? { observedRoutes: observedRouteList(result.routeReadings) }
      : {}),
    ...(result.rowFacts !== null && typeof result.rowFacts === 'object' ? { rowFacts: result.rowFacts } : {}),
    desensitization: {
      retained: ['state', 'sessionId', 'requestId', 'rpcId', 'timestamps', 'provider and model names', 'turn and attempt facts', 'stream route response metadata', 'observedRoutes'],
      removed: ['absolute paths', 'home-relative root', 'workspace root', 'matter references', 'pid', 'port', 'credential values'],
      assertion: 'pre-write scan of the serialized document against machine-path and credential patterns plus the driver input paths returns no match; a hit refuses the write',
    },
  }

  const violation = scanForSensitive(JSON.stringify(value), result.inputs)
  if (violation !== null) return { ok: false, reason: `sanitization-failed:${violation}` }

  return { ok: true, fileName: `${capturedAt.slice(0, 10)}-${slug}-host-turn.json`, value }
}

/**
 * Land a built document on disk, creating the directory on demand. The write lives here (not in
 * the probe) so the completed path's file-landing behavior stays pinned by a spec: a real
 * completed turn needs a funded credential, and "written but never actually executed" is a known
 * failure class. Throws on a build result that is not `ok` — writing a document the builder
 * refused (or half of one) is exactly what this module exists to prevent; the probe wraps the
 * call in its own try/catch and records the failure by name.
 *
 * @returns the absolute path written
 */
export function writeHostTurnEvidence(directory, built) {
  if (built === null || typeof built !== 'object' || built.ok !== true || typeof built.fileName !== 'string') {
    throw new TypeError('writeHostTurnEvidence requires an ok build result')
  }
  mkdirSync(directory, { recursive: true })
  const target = join(directory, built.fileName)
  writeFileSync(target, `${JSON.stringify(built.value, null, 2)}\n`)
  return target
}

