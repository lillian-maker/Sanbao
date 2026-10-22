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
    activeObserverFiles: new Set([path]),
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
  const result = checkProbeObserverReachability({ files: [{ path, text: '// session.webRequest.onCompleted(() => {})\nconst example = "session.webRequest.onCompleted"\n' }] })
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
  const result = checkProbeObserverReachability({ files: [{ path, text: 'session.webRequest.onCompleted(null)\n' }] })
  assert.equal(result.status, 'pass', result.violations.join('\n'))
})

test('a split-line webRequest registration without a count guard cannot be skipped', () => {
  const source = webRequest.replace('session.webRequest.onCompleted', 'session\n  .webRequest.onCompleted')
  const result = run(source)
  assert.equal(result.status, 'fail')
  assert.match(result.violations.join('\n'), /web-request-probe\.mjs:\d+:.*unrecognized webRequest/u)
})

test('an optional-chain webRequest registration without a count guard cannot be skipped', () => {
  const source = webRequest.replace('session.webRequest.onCompleted', 'session?.webRequest?.onCompleted')
  const result = run(source)
  assert.equal(result.status, 'fail')
  assert.match(result.violations.join('\n'), /web-request-probe\.mjs:\d+:.*unrecognized webRequest/u)
})

test('a named function callback with a real positive guard is recognized', () => {
  const source = `const observed = []
session.webRequest.onCompleted({}, function (details) { observed.push(details) })
assert.ok(observed.length > 0)
`
  const result = run(source)
  assert.equal(result.status, 'pass', result.violations.join('\n'))
})

test('comments mentioning webRequest and its API are not counted as registrations', () => {
  const result = checkProbeObserverReachability({ files: [{ path, text: '// session.webRequest.onCompleted({}, () => {})\nconst message = "webRequest.onCompleted"\n' }] })
  assert.equal(result.status, 'pass', result.violations.join('\n'))
  assert.match(result.reason, /0 webRequest/u)
})

test('removing all recognized webRequest registrations cannot leave a checked-success denominator', () => {
  const result = run('const local = true\n')
  assert.equal(result.status, 'fail')
  assert.match(result.violations.join('\n'), /no active webRequest registration/u)
})

test('the token inversion catches unknown forms even when another observer is already guarded', () => {
  const source = webRequest + 'assert.ok(observed.length > 0)\n' + webRequest.replace('session.webRequest.onCompleted', 'session?.webRequest?.onCompleted')
  const result = run(source)
  assert.equal(result.status, 'fail')
  assert.match(result.violations.join('\n'), /unrecognized webRequest/u)
})


test('replacing the registered observer with an unregistered one fails even when total registrations stay one', () => {
  const registered = 'apps/sage-shell/test/support/electron-caller-binding-probe.mjs'
  const unregistered = 'apps/sage-shell/test/support/other-probe.mjs'
  const source = webRequest + 'assert.ok(observed.length > 0)\n'
  const result = checkProbeObserverReachability({
    files: [{ path: registered, text: 'const retired = true' }, { path: unregistered, text: source }],
    activeObserverFiles: new Set([registered]),
  })
  assert.equal(result.status, 'fail')
  assert.match(result.violations.join('\n'), /electron-caller-binding-probe\.mjs: no active/u)
  assert.match(result.violations.join('\n'), /other-probe\.mjs: webRequest registration is not registered/u)
})

test('a registered observer that disappears from the scan is a failure', () => {
  const registered = 'apps/sage-shell/test/support/electron-caller-binding-probe.mjs'
  const result = checkProbeObserverReachability({
    files: [{ path, text: 'const retained = true' }],
    activeObserverFiles: new Set([registered]),
  })
  assert.equal(result.status, 'fail')
  assert.match(result.violations.join('\n'), /electron-caller-binding-probe\.mjs.*missing from the scan scope/u)
})


test('an empty scan fails rather than reporting a vacuous pass', () => {
  const result = checkProbeObserverReachability({ files: [] })
  assert.equal(result.status, 'fail')
  assert.match(result.violations.join('\n'), /empty/u)
})

test('test files and non-probes stay outside the scan denominator', () => {
  const result = checkProbeObserverReachability({ files: [{ path, text: 'const harmless = true' },
    ...Object.entries({
      'apps/sage-shell/test/support/bad-probe.test.mjs': webRequest,
      'apps/sage-shell/test/support/other.mjs': webRequest,
    }).map(([name, text]) => ({ path: name, text }))] })
  assert.equal(result.status, 'pass', result.violations.join('\n'))
  assert.equal(result.expected, 1)
})
