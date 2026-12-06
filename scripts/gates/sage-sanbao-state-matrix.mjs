#!/usr/bin/env node

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { isAbsolute, join, resolve } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { RELEASE_MANIFEST_PATH } from '../../packaging-sage/scripts/promote-evidence.mjs'

import { verifiedServiceOverViolationRoutes } from './sage-sanbao-route-crosscheck.mjs'

export const MATRIX_REL_PATH = 'docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json'
export const TICKETS_REL_PATH = 'docs/plans/2026-10-05-sanbao-in-sage-integration-tickets.md'
export const ROUTE_MATRIX_REL_PATH = 'apps/sage-shell/src/appservice/route-authority-matrix.json'

export const PIN = Object.freeze({
  commit: '38d57f1f0e2287d0b121f32ccf80992efe696f15',
  catalogSha256: 'd9e99a570de6d86dc1404517d72b8dc6bc90b087afabc721df0c93943b1ef98a',
  ledgerSha256: 'd73e59491c761ba23afb7ee2b826bd11520c4506baa6e2929392fb4afffd129d',
  stateIdsSha256: 'a054b6702f2b7da09dd8efdad61cf21c561ed6d614aa10e313805480131b7afe',
  sourceRowsSha256: 'c900ebf0bcd49827ea1bb196b9e205554ac64f07088ac2c6505355ae49076d4d',
  prototypeRowsSha256: '824262501e30f5828f069fb016638571d37a05e2667b0de0cc81ae6392c3fb3b',
})

const SOURCE_KINDS = new Set(['observed', 'entry-observed', 'static-only'])
const APPLICABILITY = new Set(['unreviewed', 'required', 'not-applicable'])
const DIMENSION_STATUS = new Set(['pending', 'implementing', 'blocked', 'verified', 'not-applicable'])
const INTEGRATION_STATUS = new Set(['pending', 'blocked', 'integrated', 'not-applicable'])
const PROTOTYPE_NORMALIZED = new Set([
  'prototype-host-wired',
  'prototype-entry-verified',
  'honest-unwired',
  'prototype-not-applicable',
])
const REQUIRED_DIMENSIONS = [
  'ui',
  'applicationService',
  'hostIntegration',
  'electronAcceptance',
  'visualAcceptance',
]

export function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

export function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right))
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`).join(',')}}`
  }
  return JSON.stringify(value)
}

export function sourceRowsForDigest(states) {
  return states.map(row => ({ sourceStateId: row.sourceStateId, source: row.source }))
}

export function prototypeRowsForDigest(states) {
  return states.map(row => ({ sourceStateId: row.sourceStateId, prototype: row.prototype }))
}

export function routeKeysFromAuthorityMatrix(matrix) {
  if (!matrix || !Array.isArray(matrix.routes)) throw new Error('route authority matrix must contain routes')
  return new Set(matrix.routes.map(route => `${route.method} ${route.path}`))
}

// ADR-0427: the routes whose main-side implementation reaches the Host child-process bridge.
// ADR-0379 D2 lets a row mark hostIntegration=not-applicable only when every routeRef is an
// identity-exempt main-owned local projection. A row citing any route below is therefore NOT
// allowed to claim N/A — the state does touch Host somewhere on its delivery path.
//
// Deliberately a literal list, not a source scan. Two mechanical derivations were tried and both
// lied: matching provider names missed `/.sage/session/send` (its provider arrives via
// `...sessionWiring` spread) and matched `/.sage/collaboration` (local store, no bridge). The
// runtimeLevel prose is also unreliable — it omits credentials/search/artifacts-open.
// So the list is hand-verified against source, and `sage-sanbao-host-route-freshness` below keeps
// it from rotting silently.
export const HOST_BRIDGE_ROUTES = Object.freeze(new Set([
  '/.sage/search',                        // search.ts:113 callBridge('session/search')
  '/.sage/session/history',               // session-history.ts:257 callBridge('session/page')
  '/.sage/session/send',                  // session-channel.ts:821/886 bridgeCall
  '/.sage/session/stream',                // session-channel.ts:954 bridgeStream('session/follow')
  '/.sage/session/clarification-answer',  // clarifications.ts callBridge('session/answer')
  '/.sage/session/stop',                  // session-channel.ts callBridge('session/cancel')
  '/.sage/session/resume',                // session-channel.ts callBridge('session/prompt')
  '/.sage/session/anchors',               // session-anchors.ts bridge call
  '/.sage/workspace/files/candidates',    // workspace-files.ts:70 callBridge('workspaceFiles/list')
  '/.sage/model-config',                  // model-config.ts:199 settings/describe, :217 modelConfig/models
  '/.sage/credentials',                   // instance-credential.ts:79/84/89 callBridgeAnswer
  '/.sage/artifacts/open',                // artifacts.ts callBridge('workspaceFiles/stat')
]))

// Routes that are main-owned local stores. A row may claim N/A while citing these. Kept as a list
// for the same reason: the honest complement is small and readable.
export const MAIN_LOCAL_ROUTES = Object.freeze(new Set([
  '/.sage/state',
  '/.sage/settings',
  '/.sage/extensions',
  '/.sage/device-preferences',
  '/.sage/bootstrap',
  '/.sage/collaboration',
  '/.sage/matter-admin',
  '/.sage/matter-groups',
  '/.sage/knowledge/bases',
]))

function countBy(values) {
  const counts = {}
  for (const value of values) counts[value] = (counts[value] ?? 0) + 1
  return Object.fromEntries(Object.entries(counts).sort(([left], [right]) => left.localeCompare(right)))
}

export function deriveSummary(states) {
  return {
    rows: states.length,
    sourceKinds: countBy(states.map(row => row.source?.sourceKind ?? '<missing>')),
    sourceImplementedFlags: countBy(states.map(row => String(row.source?.implementedFlag))),
    prototype: {
      rawStatus: countBy(states.map(row => row.prototype?.rawStatus ?? '<missing>')),
      normalizedStatus: countBy(states.map(row => row.prototype?.normalizedStatus ?? '<missing>')),
    },
    legacyReview: {
      reviewStatus: countBy(states.map(row => row.legacyUi00Review?.reviewStatus ?? '<missing>')),
      disposition: countBy(states.map(row => row.legacyUi00Review?.disposition ?? '<missing>')),
    },
    delivery: {
      ownerTicket: countBy(states.map(row => row.delivery?.ownerTicket ?? '<missing>')),
      applicability: countBy(states.map(row => row.delivery?.applicability ?? '<missing>')),
      ui: countBy(states.map(row => row.delivery?.ui?.status ?? '<missing>')),
      applicationService: countBy(states.map(row => row.delivery?.applicationService?.status ?? '<missing>')),
      hostIntegration: countBy(states.map(row => row.delivery?.hostIntegration?.status ?? '<missing>')),
      electronAcceptance: countBy(states.map(row => row.delivery?.electronAcceptance?.status ?? '<missing>')),
      visualAcceptance: countBy(states.map(row => row.delivery?.visualAcceptance?.status ?? '<missing>')),
      integration: countBy(states.map(row => row.delivery?.integrationStatus ?? '<missing>')),
    },
  }
}

function push(issues, code, stateId, detail) {
  issues.push({ code, ...(stateId ? { stateId } : {}), detail })
}

function evidenceRefsFor(row) {
  return REQUIRED_DIMENSIONS.flatMap(dimension => row.delivery?.[dimension]?.evidenceRefs ?? [])
}

function forbiddenEvidenceRef(ref) {
  if (typeof ref !== 'string' || !ref) return 'empty evidence ref'
  if (isAbsolute(ref) || ref.startsWith('file:') || ref.startsWith('~')) return 'machine-local evidence ref'
  if (ref.startsWith('.birdview/') || ref.startsWith('.scratch/')) return 'ignored evidence ref'
  if (/(^|\/)fixtures?(\/|$)/i.test(ref)) return 'fixture evidence ref'
  if (/github\.io|pages/i.test(ref)) return 'Pages evidence ref'
  return null
}

// Evidence JSON declares its own schema; the gate reads that declaration instead of guessing from
// the ref's kind or extension. Guessing by extension would red the route authority registry, and
// guessing by the citing row's kind would check how the citer labelled the file rather than what
// the file says. A schema absent from this table is not judged here.
const EVIDENCE_VERDICT_SCHEMAS = new Map([
  ['sage.packaged-acceptance.v1', 'passed'],
  // host-turn evidence verdict rule: host-turn evidence declares its own verdict. Registering it here is what makes the
  // gate judge the turn rather than merely accept a tracked file: until now any tracked,
  // non-forbidden file with a non-empty kind satisfied hostIntegration.
  ['sage.host-turn-evidence.v2', 'passed'],
  // B1's DOM readings. Registering the kind is what makes the gate judge the document instead of
  // merely accepting a tracked file: an unregistered kind returns early above, so a `passed:false`
  // reading would satisfy electronAcceptance. That is the "declare it and it turns green" hole
  // this table exists to close.
  ['sage.b1-visual-readings.v1', 'passed'],
])

let cachedRepoRoot
function moduleRepoRoot() {
  if (cachedRepoRoot === undefined) {
    cachedRepoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()
  }
  return cachedRepoRoot
}

const SHA256_HEX = /^[a-f0-9]{64}$/u

export function readCurrentReleaseArtifactSha256(repoRoot) {
  const path = join(repoRoot, RELEASE_MANIFEST_PATH)
  if (!existsSync(path)) return undefined
  const parsed = JSON.parse(readFileSync(path, 'utf8'))
  const sha = parsed?.artifact?.sha256
  if (typeof sha !== 'string' || !SHA256_HEX.test(sha)) {
    throw new Error(`${RELEASE_MANIFEST_PATH}: artifact.sha256 must be 64 lowercase hex`)
  }
  return sha
}

function defaultEvidenceJsonReader(ref) {
  try {
    return JSON.parse(readFileSync(join(moduleRepoRoot(), ref), 'utf8'))
  } catch {
    return undefined
  }
}

function createMemoizedEvidenceJsonReader() {
  const cache = new Map()
  return (ref) => {
    if (cache.has(ref)) return cache.get(ref)
    const value = defaultEvidenceJsonReader(ref)
    cache.set(ref, value)
    return value
  }
}

function validateEvidenceFileVerdict(issues, stateId, dimension, evidence, options) {
  if (evidence.countsAsVerification !== true) return
  if (typeof evidence.ref !== 'string' || !evidence.ref.endsWith('.json')) return
  // A forbidden ref already has its own named failure; do not open it to add a second one.
  if (forbiddenEvidenceRef(evidence.ref)) return
  const read = typeof options.readEvidenceJson === 'function' ? options.readEvidenceJson : defaultEvidenceJsonReader
  const parsed = read(evidence.ref)
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    push(issues, 'unreadable-evidence-json', stateId, `${dimension}:${evidence.ref}`)
    return
  }
  const expected = options.currentReleaseArtifactSha256
  if (typeof expected === 'string'
    && parsed.artifact !== null && typeof parsed.artifact === 'object'
    && typeof parsed.artifact.sha256 === 'string'
    && parsed.artifact.sha256 !== expected) {
    push(issues, 'stale-evidence-artifact-hash', stateId, `${dimension}:${evidence.ref}`)
  }
  const verdictField = EVIDENCE_VERDICT_SCHEMAS.get(parsed.kind)
  if (verdictField === undefined) return
  if (parsed[verdictField] !== true) {
    push(issues, 'acceptance-evidence-not-passed', stateId, `${dimension}:${parsed.kind}:${evidence.ref}`)
  }
}

function validateEvidence(issues, row, dimension, options) {
  const stateId = row.sourceStateId
  const value = row.delivery?.[dimension]
  if (!value || typeof value !== 'object') {
    push(issues, 'missing-dimension', stateId, dimension)
    return
  }
  if (!DIMENSION_STATUS.has(value.status)) push(issues, 'invalid-dimension-status', stateId, `${dimension}:${value.status}`)
  if (!Array.isArray(value.evidenceRefs)) {
    push(issues, 'invalid-evidence-list', stateId, dimension)
    return
  }
  if (value.status === 'verified' && value.evidenceRefs.length === 0) {
    push(issues, 'verified-without-evidence', stateId, dimension)
  }
  // ADR-0283 bar for a dimension-level not-applicable. Before this, the only place these two
  // fields were checked was dimensionSatisfiesCompletion(), which runs solely for rows already
  // marked integrated — so any pending row could mark a dimension N/A with both fields empty and
  // the gate stayed silent. A whole-row not-applicable is exempt because there the dimension-level
  // N/A is derived from the row-level decision, which carries its own tracked ref and rationale.
  if (value.status === 'not-applicable' && row.delivery?.applicability !== 'not-applicable') {
    if (typeof value.notApplicableDecisionRef !== 'string' || !value.notApplicableDecisionRef) {
      push(issues, 'dimension-n-a-without-decision', stateId, dimension)
    } else if (typeof options.isTrackedEvidence === 'function' && !options.isTrackedEvidence(value.notApplicableDecisionRef)) {
      push(issues, 'dimension-n-a-with-untracked-decision', stateId, `${dimension}:${value.notApplicableDecisionRef}`)
    }
    if (typeof value.notApplicableRationale !== 'string' || !value.notApplicableRationale) {
      push(issues, 'dimension-n-a-without-rationale', stateId, dimension)
    }
  }
  for (const evidence of value.evidenceRefs) {
    if (!evidence || typeof evidence !== 'object') {
      push(issues, 'invalid-evidence', stateId, dimension)
      continue
    }
    const forbidden = forbiddenEvidenceRef(evidence.ref)
    if (evidence.countsAsVerification === true && forbidden) {
      push(issues, 'forbidden-verification-evidence', stateId, `${dimension}:${forbidden}:${evidence.ref}`)
    }
    if (value.status === 'verified' && evidence.countsAsVerification !== true) {
      push(issues, 'verified-with-candidate-evidence', stateId, `${dimension}:${evidence.ref ?? '<missing>'}`)
    }
    if (evidence.countsAsVerification === true && typeof options.isTrackedEvidence === 'function' && !options.isTrackedEvidence(evidence.ref)) {
      push(issues, 'untracked-verification-evidence', stateId, `${dimension}:${evidence.ref}`)
    }
    validateEvidenceFileVerdict(issues, stateId, dimension, evidence, options)
  }
  // ADR-0427 D2: a hostIntegration=verified row must be tied to a reading that observed one of
  // its own routes. ADR-0399 D3 states this in prose but nothing enforced it, so 16 rows cited a
  // document that only ever recorded the session stream while their own routeRefs said
  // GET /.sage/state. A reading that never names any of the row's routes is not that row's evidence.
  if (dimension === 'hostIntegration' && value.status === 'verified') {
    const routeRefs = row.delivery?.applicationService?.routeRefs
    if (Array.isArray(routeRefs) && routeRefs.length > 0) {
      const observed = new Set()
      for (const evidence of value.evidenceRefs) {
        if (!evidence || typeof evidence !== 'object' || evidence.countsAsVerification !== true) continue
        if (typeof evidence.ref !== 'string' || !evidence.ref.endsWith('.json')) continue
        const read = typeof options.readEvidenceJson === 'function' ? options.readEvidenceJson : defaultEvidenceJsonReader
        const parsed = read(evidence.ref)
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) continue
        // host-turn evidence names the stream route it watched; a streamed turn also proves the
        // send it belongs to, so both count as observed.
        if (typeof parsed.stream?.route === 'string') observed.add(parsed.stream.route)
        if (parsed.stream?.observed === true && typeof parsed.send?.state === 'string') observed.add('POST /.sage/session/send')
        if (typeof parsed.send?.route === 'string') observed.add(parsed.send.route)
        // The broad CDP observation: every /.sage/* route the same run saw a response for. This is
        // what lets one driver run support the rows whose routeRefs are GET /.sage/state.
        if (Array.isArray(parsed.observedRoutes)) {
          for (const entry of parsed.observedRoutes) {
            if (typeof entry?.route === 'string') observed.add(entry.route)
          }
        }
      }
      const intersects = routeRefs.some(routeRef => typeof routeRef === 'string' && observed.has(routeRef))
      if (!intersects) {
        push(issues, 'host-verified-evidence-observes-no-row-route', stateId,
          `routeRefs=${routeRefs.join(',')} observed=${[...observed].join(',') || '<none>'}`)
      }
    }
  }
}

function expectedPrototypeStatus(rawStatus) {
  if (rawStatus?.startsWith('wired(')) return 'prototype-host-wired'
  if (rawStatus === 'entry-verified') return 'prototype-entry-verified'
  if (rawStatus === 'honest') return 'honest-unwired'
  if (rawStatus?.startsWith('n/a(')) return 'prototype-not-applicable'
  return null
}

// ADR-0379 D5: a dimension satisfies the completion formula when it is verified, or when it is
// not-applicable with its own tracked decision ref and a non-empty rationale. The ref lives on
// the dimension, not on delivery: delivery.notApplicableDecisionRef belongs to
// applicability=not-applicable rows (ADR-0283), and an integrated row must be required.
function dimensionSatisfiesCompletion(value, options) {
  if (value?.status === 'verified') return true
  if (value?.status !== 'not-applicable') return false
  if (typeof value.notApplicableDecisionRef !== 'string' || !value.notApplicableDecisionRef) return false
  if (typeof options.isTrackedEvidence === 'function' && !options.isTrackedEvidence(value.notApplicableDecisionRef)) return false
  return typeof value.notApplicableRationale === 'string' && value.notApplicableRationale.length > 0
}

export function validateMatrix(matrix, rawOptions = {}) {
  const options = typeof rawOptions.readEvidenceJson === 'function'
    ? rawOptions
    : { ...rawOptions, readEvidenceJson: createMemoizedEvidenceJsonReader() }
  const issues = []
  if (!matrix || typeof matrix !== 'object') return [{ code: 'invalid-matrix', detail: 'matrix must be an object' }]
  if (matrix.schemaVersion !== 2) push(issues, 'schema-version', null, `expected 2, got ${matrix.schemaVersion}`)
  if (matrix.source?.commit !== PIN.commit) push(issues, 'source-commit', null, `${matrix.source?.commit ?? '<missing>'}`)
  if (matrix.source?.catalog?.sha256 !== PIN.catalogSha256) push(issues, 'catalog-digest', null, `${matrix.source?.catalog?.sha256 ?? '<missing>'}`)
  if (matrix.source?.prototypeLedger?.sha256 !== PIN.ledgerSha256) push(issues, 'ledger-digest', null, `${matrix.source?.prototypeLedger?.sha256 ?? '<missing>'}`)
  if (matrix.policy?.primaryKey !== 'sourceStateId') push(issues, 'primary-key', null, `${matrix.policy?.primaryKey ?? '<missing>'}`)
  if (matrix.policy?.prototypeWiringCountsAsSageIntegration !== false) push(issues, 'prototype-boundary', null, 'prototype wiring must never count as Sage integration')
  if (matrix.policy?.fixtureCountsAsVerification !== false) push(issues, 'fixture-boundary', null, 'fixtures must never count as verification')

  const states = Array.isArray(matrix.states) ? matrix.states : []
  if (states.length !== 237) push(issues, 'row-count', null, `expected 237, got ${states.length}`)
  const ids = states.map(row => row?.sourceStateId)
  const seen = new Set()
  for (const id of ids) {
    if (typeof id !== 'string' || !id) push(issues, 'invalid-state-id', null, `${id}`)
    else if (seen.has(id)) push(issues, 'duplicate-state-id', id, 'duplicate sourceStateId')
    else seen.add(id)
  }
  const idsDigest = sha256(JSON.stringify(ids))
  if (matrix.source?.catalog?.stateIdsSha256 !== idsDigest) push(issues, 'state-id-summary-drift', null, idsDigest)
  if (PIN.stateIdsSha256 !== idsDigest) push(issues, 'state-id-set-drift', null, idsDigest)

  const uniqueGroups = new Set()
  let explicitReview = 0
  let defaultReview = 0
  for (const row of states) {
    const stateId = row?.sourceStateId
    const source = row?.source
    if (!source || typeof source !== 'object') {
      push(issues, 'missing-source', stateId, 'source object is required')
      continue
    }
    for (const field of ['title', 'page', 'variant', 'sourceKind', 'trigger', 'exit', 'evidence', 'notes']) {
      if (typeof source[field] !== 'string' || !source[field]) push(issues, 'missing-source-field', stateId, field)
    }
    if (!SOURCE_KINDS.has(source.sourceKind)) push(issues, 'invalid-source-kind', stateId, `${source.sourceKind}`)
    if (source.implementedFlag !== false) push(issues, 'ambiguous-source-implemented', stateId, 'source implemented flag must remain false and non-authoritative')
    if (!Array.isArray(source.groupIds) || source.groupIds.length === 0) push(issues, 'missing-groups', stateId, 'groupIds')
    else for (const groupId of source.groupIds) uniqueGroups.add(groupId)
    if (!Array.isArray(source.observationIds)) push(issues, 'invalid-observation-ids', stateId, 'observationIds must be an array')

    const prototype = row.prototype
    if (!prototype || typeof prototype !== 'object') push(issues, 'missing-prototype', stateId, 'prototype object is required')
    else {
      const expected = expectedPrototypeStatus(prototype.rawStatus)
      if (!expected) push(issues, 'invalid-prototype-raw-status', stateId, `${prototype.rawStatus}`)
      if (!PROTOTYPE_NORMALIZED.has(prototype.normalizedStatus)) push(issues, 'invalid-prototype-status', stateId, `${prototype.normalizedStatus}`)
      if (expected && prototype.normalizedStatus !== expected) push(issues, 'prototype-normalization-drift', stateId, `${prototype.rawStatus} -> ${prototype.normalizedStatus}`)
      if (prototype.countsAsSageIntegration !== false) push(issues, 'prototype-promoted', stateId, 'countsAsSageIntegration must be false')
      for (const field of ['class', 'wireDepthTarget', 'rawStatus', 'evidence']) {
        if (typeof prototype[field] !== 'string' || !prototype[field]) push(issues, 'missing-prototype-field', stateId, field)
      }
    }

    const review = row.legacyUi00Review
    if (!review || typeof review !== 'object') push(issues, 'missing-legacy-review', stateId, 'legacyUi00Review')
    else if (review.reviewStatus === 'explicit') explicitReview += 1
    else if (review.reviewStatus === 'default-unreviewed') defaultReview += 1
    else push(issues, 'invalid-review-status', stateId, `${review.reviewStatus}`)

    const delivery = row.delivery
    if (!delivery || typeof delivery !== 'object') {
      push(issues, 'missing-delivery', stateId, 'delivery object is required')
      continue
    }
    if (!/^T\d{2}$/.test(delivery.ownerTicket ?? '')) push(issues, 'invalid-owner-ticket', stateId, `${delivery.ownerTicket}`)
    if (typeof delivery.ownerTicketRef !== 'string' || !delivery.ownerTicketRef.startsWith(`${TICKETS_REL_PATH}#`)) {
      push(issues, 'invalid-owner-ticket-ref', stateId, `${delivery.ownerTicketRef}`)
    }
    if (!APPLICABILITY.has(delivery.applicability)) push(issues, 'invalid-applicability', stateId, `${delivery.applicability}`)
    if (!INTEGRATION_STATUS.has(delivery.integrationStatus)) push(issues, 'invalid-integration-status', stateId, `${delivery.integrationStatus}`)
    for (const dimension of REQUIRED_DIMENSIONS) validateEvidence(issues, row, dimension, options)
    const routeRefs = delivery.applicationService?.routeRefs
    if (!Array.isArray(routeRefs)) push(issues, 'invalid-route-refs', stateId, 'applicationService.routeRefs must be an array')
    else {
      if (delivery.applicationService?.status === 'verified' && routeRefs.length === 0) {
        push(issues, 'verified-service-without-route', stateId, 'verified Application Service requires at least one route ref')
      }
      for (const routeRef of routeRefs) {
        if (typeof routeRef !== 'string' || !/^[A-Z]+ \/\.sage\//.test(routeRef)) {
          push(issues, 'invalid-route-ref', stateId, `${routeRef}`)
        } else if (options.routeKeys instanceof Set && !options.routeKeys.has(routeRef)) {
          push(issues, 'unknown-route-ref', stateId, routeRef)
        }
      }
    }
    if (!Array.isArray(delivery.blockers)) push(issues, 'invalid-blockers', stateId, 'blockers must be an array')

    // ADR-0427 D1: ADR-0379 D2 allows hostIntegration=not-applicable only when every routeRef is an
    // identity-exempt main-owned local projection. Without this check the N/A verdict was a
    // self-report: 20 rows claimed "no Host/capability call" while citing a route whose main-side
    // provider calls the bridge. The gate accepted them because it never compared the two fields.
    if (delivery.hostIntegration?.status === 'not-applicable' && Array.isArray(routeRefs)) {
      for (const routeRef of routeRefs) {
        if (typeof routeRef !== 'string') continue
        const path = routeRef.split(' ')[1]
        if (HOST_BRIDGE_ROUTES.has(path)) {
          push(issues, 'host-n-a-over-bridge-route', stateId, `${routeRef}`)
        }
      }
    }

    if (delivery.applicability === 'not-applicable') {
      if (delivery.integrationStatus !== 'not-applicable') push(issues, 'n-a-status-mismatch', stateId, 'not-applicable row must have not-applicable integration status')
      if (typeof delivery.notApplicableDecisionRef !== 'string' || !delivery.notApplicableDecisionRef) {
        push(issues, 'n-a-without-decision', stateId, 'tracked decision ref is required')
      } else if (typeof options.isTrackedEvidence === 'function' && !options.isTrackedEvidence(delivery.notApplicableDecisionRef)) {
        push(issues, 'n-a-with-untracked-decision', stateId, delivery.notApplicableDecisionRef)
      }
      if (typeof delivery.notApplicableRationale !== 'string' || !delivery.notApplicableRationale) {
        push(issues, 'n-a-without-rationale', stateId, 'rationale is required')
      }
    } else if (delivery.integrationStatus === 'not-applicable') {
      push(issues, 'unexpected-n-a-integration', stateId, `${delivery.applicability}`)
    }

    if (delivery.integrationStatus === 'integrated') {
      if (delivery.applicability !== 'required') push(issues, 'integrated-not-required', stateId, `${delivery.applicability}`)
      for (const dimension of REQUIRED_DIMENSIONS) {
        if (!dimensionSatisfiesCompletion(delivery[dimension], options)) push(issues, 'integrated-with-unverified-dimension', stateId, `${dimension}:${delivery[dimension]?.status}`)
      }
    }
    if (delivery.applicationService?.status === 'blocked' && delivery.integrationStatus === 'integrated') {
      push(issues, 'blocked-service-integrated', stateId, 'blocked Application Service cannot be integrated')
    }
  }

  if (uniqueGroups.size !== 59) push(issues, 'group-count', null, `expected 59, got ${uniqueGroups.size}`)
  if (explicitReview !== 16) push(issues, 'explicit-review-count', null, `expected 16, got ${explicitReview}`)
  if (defaultReview !== 221) push(issues, 'default-review-count', null, `expected 221, got ${defaultReview}`)

  const sourceDigest = sha256(stableJson(sourceRowsForDigest(states)))
  const prototypeDigest = sha256(stableJson(prototypeRowsForDigest(states)))
  if (matrix.source?.catalog?.normalizedRowsSha256 !== sourceDigest) push(issues, 'source-row-summary-drift', null, sourceDigest)
  if (PIN.sourceRowsSha256 !== sourceDigest) push(issues, 'source-row-drift', null, sourceDigest)
  if (matrix.source?.prototypeLedger?.normalizedRowsSha256 !== prototypeDigest) push(issues, 'prototype-row-summary-drift', null, prototypeDigest)
  if (PIN.prototypeRowsSha256 !== prototypeDigest) push(issues, 'prototype-row-drift', null, prototypeDigest)

  const derived = deriveSummary(states)
  if (stableJson(matrix.summary) !== stableJson(derived)) push(issues, 'summary-drift', null, 'summary must be derived from rows')
  if (derived.sourceKinds.observed !== 154 || derived.sourceKinds['entry-observed'] !== 28 || derived.sourceKinds['static-only'] !== 55) {
    push(issues, 'source-kind-counts', null, stableJson(derived.sourceKinds))
  }
  if (derived.prototype.normalizedStatus['prototype-host-wired'] !== 69
    || derived.prototype.normalizedStatus['honest-unwired'] !== 61
    || derived.prototype.normalizedStatus['prototype-not-applicable'] !== 105
    || derived.prototype.normalizedStatus['prototype-entry-verified'] !== 2) {
    push(issues, 'prototype-counts', null, stableJson(derived.prototype.normalizedStatus))
  }
  if (derived.legacyReview.disposition.adapt !== 13 || derived.legacyReview.disposition.defer !== 224) {
    push(issues, 'legacy-disposition-counts', null, stableJson(derived.legacyReview.disposition))
  }
  if ((derived.delivery.integration.integrated ?? 0) !== 0 && options.requireInitialZero === true) {
    push(issues, 'initial-integrated-count', null, `${derived.delivery.integration.integrated}`)
  }

  // T4: a verified Application Service cannot rest on a route the authority matrix calls a
  // violation. Both documents are read here so a contradiction between them is this gate's
  // failure too, not just the authority gate's.
  if (options.routeAuthority !== undefined) {
    for (const issue of verifiedServiceOverViolationRoutes(matrix, options.routeAuthority)) {
      push(issues, issue.code, issue.stateId, issue.detail)
    }
  }

  const serialized = JSON.stringify(matrix)
  for (const marker of ['/Users/', 'file://', '\"token\"', '\"rawSubject\"']) {
    if (serialized.includes(marker)) push(issues, 'forbidden-matrix-content', null, marker)
  }
  for (const ref of states.flatMap(evidenceRefsFor)) {
    if (ref?.countsAsVerification === true && !ref.kind) push(issues, 'untyped-verification-evidence', null, `${ref?.ref}`)
  }
  return issues
}

export function gitTrackedEvidenceChecker(repoRoot) {
  // Single `git ls-files -z` snapshot instead of spawning `git ls-files --error-unmatch`
  // per evidence ref (eliminates 1,000+ forks per run with identical tracked-file & dir-prefix semantics).
  let tracked = null
  const ensureTracked = () => {
    if (tracked !== null) return tracked
    const raw = execFileSync('git', ['-C', repoRoot, '-c', 'core.quotepath=false', 'ls-files', '-z'], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    })
    const files = new Set()
    const dirs = new Set()
    for (const entry of raw.split('\0')) {
      if (!entry) continue
      files.add(entry)
      let slash = entry.indexOf('/')
      while (slash !== -1) {
        dirs.add(entry.slice(0, slash))
        slash = entry.indexOf('/', slash + 1)
      }
    }
    tracked = { files, dirs }
    return tracked
  }
  return ref => {
    if (typeof ref !== 'string' || !ref) return false
    const path = ref.split('#')[0].replace(/\/+$/u, '')
    if (!path || forbiddenEvidenceRef(path)) return false
    try {
      const index = ensureTracked()
      return index.files.has(path) || index.dirs.has(path)
    } catch {
      return false
    }
  }
}

export function checkMatrixFile(repoRoot, options = {}) {
  const path = join(repoRoot, options.matrixPath ?? MATRIX_REL_PATH)
  let matrix
  try {
    matrix = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    return [{ code: 'matrix-read', detail: error instanceof Error ? error.message : String(error) }]
  }
  let authority
  try {
    authority = JSON.parse(readFileSync(join(repoRoot, ROUTE_MATRIX_REL_PATH), 'utf8'))
  } catch (error) {
    return [{ code: 'route-matrix-read', detail: error instanceof Error ? error.message : String(error) }]
  }
  let currentReleaseArtifactSha256 = options.currentReleaseArtifactSha256
  if (currentReleaseArtifactSha256 === undefined) {
    try {
      currentReleaseArtifactSha256 = readCurrentReleaseArtifactSha256(repoRoot)
    } catch (error) {
      return [{ code: 'release-manifest-invalid', detail: error instanceof Error ? error.message : String(error) }]
    }
  }
  return validateMatrix(matrix, {
    currentReleaseArtifactSha256,
    isTrackedEvidence: options.isTrackedEvidence ?? gitTrackedEvidenceChecker(repoRoot),
    readEvidenceJson: options.readEvidenceJson ?? createMemoizedEvidenceJsonReader(),
    requireInitialZero: options.requireInitialZero ?? false,
    routeKeys: routeKeysFromAuthorityMatrix(authority),
    // T4: the two gates were green at once while contradicting each other — the delivery
    // matrix cited routes that the route authority matrix calls violations. Read the same
    // authority document here so the contradiction is a failure at this gate too.
    routeAuthority: authority,
  })
}

function isMain() {
  return process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])
}

if (isMain()) {
  const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()
  const issues = checkMatrixFile(repoRoot, { requireInitialZero: process.argv.includes('--require-initial-zero') })
  if (issues.length) {
    console.error(`sage-sanbao-state-matrix: FAIL (${issues.length})`)
    for (const issue of issues) console.error(`${issue.code}${issue.stateId ? ` ${issue.stateId}` : ''}: ${issue.detail}`)
    process.exit(1)
  }
  const matrix = JSON.parse(readFileSync(join(repoRoot, MATRIX_REL_PATH), 'utf8'))
  console.log(`sage-sanbao-state-matrix: PASS (${matrix.states.length} rows; integrated ${matrix.summary.delivery.integration.integrated ?? 0})`)
}
