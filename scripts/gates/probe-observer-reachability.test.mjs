import assert from 'node:assert/strict'
import { test } from 'node:test'

import { checkProbeObserverReachability } from './probe-observer-reachability.mjs'

const path = 'apps/sage-shell/test/support/web-request-probe.mjs'
const webRequest = `const observed = []
session.webRequest.onCompleted({ urls: ['<all_urls>'] }, (details) => {
  observed.push(details)
})
`

function run(source, extra = {}) {
  return checkProbeObserverReachability({
    files: [{ path, text: source }, ...Object.entries(extra).map(([name, text]) => ({ path: name, text }))],
  })
}

test('an active webRequest callback with no positive observation assertion fails and names the probe', () => {
  const result = run(webRequest + 'if (observed.some((item) => item.status >= 400)) throw new Error("bad route")\n')
  assert.equal(result.status, 'fail')
  assert.match(result.violations.join('\n'), /web-request-probe\.mjs.*zero observations/u)
  assert.equal(result.expected, result.checked + result.skipped + result.failed)
})

test('the callback count must be checked against zero, not merely recorded', () => {
  const result = run(webRequest + 'const result = { observed: observed.length }\n')
  assert.equal(result.status, 'fail')
  assert.match(result.violations.join('\n'), /web-request-probe\.mjs/u)
})

test('the registered callback own count may be asserted positive', () => {
  const result = run(webRequest + 'assert.ok(observed.length > 0)\n')
  assert.equal(result.status, 'pass', result.violations.join('\n'))
  assert.equal(result.failed, 0)
})

test('a zero-count failure guard counts as a positive reachability assertion', () => {
  const result = run(webRequest + 'if (observed.length === 0) throw new Error("no observations")\n')
  assert.equal(result.status, 'pass', result.violations.join('\n'))
})

test('the positive assertion must refer to callback-owned observations, not an unrelated count', () => {
  const result = run(webRequest + 'const unrelated = 1\nassert.ok(unrelated > 0)\n')
  assert.equal(result.status, 'fail')
})

test('a webRequest mention only in a comment or string is not an observer', () => {
  const result = run('// session.webRequest.onCompleted(() => {})\nconst example = "session.webRequest.onCompleted"\n')
  assert.equal(result.status, 'pass', result.violations.join('\n'))
})

test('the existing callback-to-alias-to-exact-count pattern checks its observer', () => {
  const source = `const gateEvents = []
session.webRequest.onBeforeRequest({}, (details, callback) => {
  gateEvents.push(details)
  callback({})
})
function eventsFor(events, caseId) { return events.filter((event) => event.caseId === caseId) }
const gate = eventsFor(gateEvents, 'case')
requireFact(gate.length === 1, 'expected one callback')
`
  const result = run(source)
  assert.equal(result.status, 'pass', result.violations.join('\n'))
})

test('deleting callback-owned writes defeats a positive count assertion', () => {
  const result = run('session.webRequest.onCompleted({}, () => {})\nconst observed = []\nassert.ok(observed.length > 0)\n')
  assert.equal(result.status, 'fail')
})

test('a zero guard in a comment or string does not prove callback reachability', () => {
  const result = run(webRequest + '// if (observed.length === 0) throw new Error("blind")\nconst note = "assert.ok(observed.length > 0)"\n')
  assert.equal(result.status, 'fail')
})

test('unregistering a webRequest listener is not an active observer', () => {
  const result = run('session.webRequest.onCompleted(null)\n')
  assert.equal(result.status, 'pass', result.violations.join('\n'))
})

test('an empty scan fails rather than reporting a vacuous pass', () => {
  const result = checkProbeObserverReachability({ files: [] })
  assert.equal(result.status, 'fail')
  assert.match(result.violations.join('\n'), /empty/u)
})

test('test files and non-probes stay outside the scan denominator', () => {
  const result = run('const harmless = true', {
    'apps/sage-shell/test/support/bad-probe.test.mjs': webRequest,
    'apps/sage-shell/test/support/other.mjs': webRequest,
  })
  assert.equal(result.status, 'pass', result.violations.join('\n'))
  assert.equal(result.expected, 1)
})
