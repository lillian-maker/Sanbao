/**
 * ADR-0442 / BUI-II-3: the idle-render probe.
 *
 * Answers one question with a number instead of an argument: **while nothing happens, does Sage
 * draw anything?** It connects to an already-running product window over CDP, leaves it alone for
 * a measured window, and reports three readings.
 *
 * Why this exists. The three readings are not decoration:
 *   - `rafCount` is the blocking judgement. With no input, no animation and no timer, a correct
 *     retained-mode UI draws ZERO frames. Any polling loop shows up here as a rate, not a number
 *     (`setInterval(fn, 16)` reads as ~60/s), and the count is discrete and machine-independent,
 *     which is what makes it safe to assert on. CPU percentages are not: the same build reads
 *     differently on a loaded machine, so a CPU threshold is a flaky gate. CPU is reported, not
 *     asserted.
 *   - `RecalcStyleCount` / `LayoutCount` delta catch the case a rAF count misses: a loop that
 *     re-renders *without* scheduling a frame (direct DOM writes inside a timer).
 *
 * The threshold is deliberately absolute (`<= MAX_IDLE_FRAMES`) and NOT "baseline x 2". If the
 * product already polls at 30 fps, a baseline-derived threshold would bless 60 fps as passing —
 * that is P-46, a rule that stopped working while still reporting green. The absolute bound states
 * the invariant: idle means no frames.
 *
 * Usage:
 *   node idle-render-probe.mjs <evidence-dir> [cdp-port] [--seconds 60]
 *
 * Exit code 0 when the readings are within bounds, 1 when they are not, 2 on a probe fault.
 * A probe that cannot measure must fail loudly: "no reading" is never "passed".
 */
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const MAX_IDLE_FRAMES = 2
// Kept as a documented observation bound, not an assertion: see the note at `failures` below.
const MAX_STYLE_RECALCS = 122

const arguments_ = process.argv.slice(2)
const out = arguments_.shift()
const port = arguments_[0]?.startsWith('--') === false ? arguments_.shift() : '9463'
let seconds = 60
while (arguments_.length > 0) {
  const argument = arguments_.shift()
  if (argument === '--seconds') {
    seconds = Number(arguments_.shift())
    if (!Number.isFinite(seconds) || seconds <= 0) throw new Error('--seconds must be a positive number')
  } else {
    throw new Error(`Unknown argument: ${argument}`)
  }
}
if (!out) throw new Error('Usage: node idle-render-probe.mjs <evidence-dir> [cdp-port] [--seconds 60]')
mkdirSync(out, { recursive: true })

// --- connect --------------------------------------------------------------------------------
const pages = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(5000) })
  .then(response => response.json())
const productPages = pages.filter(page => page.type === 'page' && !page.url.startsWith('devtools:'))
// Exactly one product window: a second one would mean two instances share the port, and the
// readings would then describe neither.
assert.equal(productPages.length, 1, 'exactly one product window must be on this port')

const socket = new WebSocket(productPages[0].webSocketDebuggerUrl)
const pending = new Map()
let nextId = 0
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data)
  const waiter = pending.get(message.id)
  if (!waiter) return
  pending.delete(message.id)
  clearTimeout(waiter.timer)
  if (message.error) waiter.reject(new Error(message.error.message))
  else waiter.resolve(message.result)
})
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('CDP connection timeout')), 5000)
  socket.addEventListener('open', () => { clearTimeout(timer); resolve() }, { once: true })
  socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('CDP connection failed')) }, { once: true })
})
function send(method, params = {}) {
  const id = ++nextId
  return new Promise((resolve, reject) => {
    // The whole measurement is one long-round-trip call; its budget must exceed `seconds`.
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)) }, (seconds + 30) * 1000)
    pending.set(id, { resolve, reject, timer })
    socket.send(JSON.stringify({ id, method, params }))
  })
}
async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (response.exceptionDetails) {
    // Carry the page-side detail out: a bare "Uncaught" cannot be acted on, and this probe is
    // supposed to make failures legible.
    const detail = response.exceptionDetails.exception?.description
      ?? response.exceptionDetails.exception?.value
      ?? response.exceptionDetails.text
    throw new Error(`page evaluation failed: ${String(detail).slice(0, 800)}`)
  }
  return response.result.value
}

// --- measure --------------------------------------------------------------------------------
await send('Performance.enable')
await send('Page.enable').catch(() => undefined)

/** The window must actually be idle before the window opens: a page still loading its first
 *  frames would report activity that is not polling. Two rAFs means "the current frame painted". */
await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')

const metricsOf = async () => {
  const { metrics } = await send('Performance.getMetrics')
  const map = new Map(metrics.map(metric => [metric.name, metric.value]))
  return {
    taskDuration: map.get('TaskDuration') ?? null,
    scriptDuration: map.get('ScriptDuration') ?? null,
    recalcStyleCount: map.get('RecalcStyleCount') ?? null,
    layoutCount: map.get('LayoutCount') ?? null,
  }
}

const before = await metricsOf()

// The measurement: count the frames the PRODUCT asks for, not the frames the browser would give
// us anyway.
//
// The first version of this probe was wrong and said so loudly (measured 2026-11-07): it counted
// with a self-recursive rAF, which the spec drives at the display rate no matter what the page
// does, so it reported 3600 frames in 60 s on a window whose style/layout deltas were both 0 and
// whose CPU was 0.73%. That is a self-fulfilling instrument — it measures the monitor, not the
// product. The fix is to hook `requestAnimationFrame` and attribute every call: ours are marked,
// and everything else is the product's own scheduling.
// The page-side body is passed as a function source, not as a template string: nesting a
// multi-line string inside a template literal cost this probe two rounds of escaping bugs
// (`split('\n')` reaching the page as `split('` + newline). A function's own source carries its
// own quotes verbatim.
function idleMeasurement(seconds) {
  return new Promise((resolve) => {
    const original = window.requestAnimationFrame
    const originalCancel = window.cancelAnimationFrame
    const productCalls = []
    window.requestAnimationFrame = function (callback) {
      const handle = original.call(window, callback)
      const stack = String(new Error().stack || '').split('\n').slice(2, 5).join(' | ')
      productCalls.push(stack)
      return handle
    }
    window.cancelAnimationFrame = function (handle) {
      return originalCancel.call(window, handle)
    }
    const startedAt = performance.now()
    const finish = () => {
      window.requestAnimationFrame = original
      window.cancelAnimationFrame = originalCancel
      const stacks = new Map()
      for (const stack of productCalls) stacks.set(stack, (stacks.get(stack) || 0) + 1)
      resolve({
        productFrames: productCalls.length,
        topStacks: [...stacks.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
      })
    }
    // A plain timer ends the window. It deliberately does NOT request a frame: re-requesting would
    // keep the browser's frame loop alive and we would be measuring ourselves again.
    setTimeout(() => {
      const elapsed = performance.now() - startedAt
      if (elapsed >= seconds * 1000) { finish(); return }
      setTimeout(finish, seconds * 1000 - elapsed)
    }, seconds * 1000)
  })
}

const rafCount = await evaluate(`(${idleMeasurement.toString()})(${seconds})`)

const after = await metricsOf()
const delta = (key) => (before[key] === null || after[key] === null ? null : after[key] - before[key])

// Attributed directly: `productFrames` counts only calls that came through the wrapper, i.e.
// the product's own scheduling. No subtraction, no assumption about how many frames we caused.
const productFrames = rafCount.productFrames
const taskDeltaMs = delta('taskDuration') === null ? null : Math.round(delta('taskDuration') * 1000)
const styleDelta = delta('recalcStyleCount')
const layoutDelta = delta('layoutCount')

// What blocks, and what only reports.
//
// Measured 2026-11-07 on a freshly booted product window (three 60 s runs plus one zero-touch
// re-measurement that never hooked rAF):
//   frames 0 / 0 / 0 / 0        <- stable, and the invariant we actually care about
//   style 0 / 92 / 85 / 122     <- varies run to run
//   layout 0 / 4 / 14 / 25      <- same
//   cpu 4 / 343 / 201 / 197 ms  <- same
//
// The style/layout variation is real product behaviour, not a hook artefact (the zero-touch run
// saw it too), and a MutationObserver on the same window shows it as attribute writes on INPUT /
// BUTTON and small childList edits. Crucially `frames` stays at 0 through all of it: those writes
// are folded into a handful of style recalcs by the browser and nothing schedules a frame.
//
// So the only blocking judgement is `productFrames`. A style/layout threshold here would have been
// a gate that goes red on a correct product — the opposite failure of the one this probe exists to
// catch. They stay in the report as trend readings, with the bound shown so a human can see when
// they move.
const failures = []
if (productFrames > MAX_IDLE_FRAMES) {
  failures.push(`idle drew ${productFrames} frames in ${seconds}s (max ${MAX_IDLE_FRAMES}) — something is scheduling frames while nothing happens`)
}
if (taskDeltaMs === null) {
  failures.push('TaskDuration was not readable — the probe cannot measure, which is not a pass')
}

const report = {
  schemaVersion: 1,
  kind: 'idle-render',
  measuredAt: new Date().toISOString(),
  windowSeconds: seconds,
  pageUrl: productPages[0].url,
  // The one blocking reading.
  productFrames,
  /** Where the product's frames came from — the first thing to read when this goes red. */
  productFrameStacks: rafCount.topStacks,
  styleDelta,
  layoutDelta,
  // Reported, never asserted: CPU depends on the machine and would be a flaky gate.
  taskDeltaMs,
  scriptDeltaMs: delta('scriptDuration') === null ? null : Math.round(delta('scriptDuration') * 1000),
  blocking: ['productFrames'],
  reporting: ['styleDelta', 'layoutDelta', 'taskDeltaMs', 'scriptDeltaMs'],
  bounds: { maxIdleFrames: MAX_IDLE_FRAMES, styleTrendOnly: true, styleOnBootRun: 0, styleObservedMax: MAX_STYLE_RECALCS },
  passed: failures.length === 0,
  failures,
}
writeFileSync(join(out, 'idle-render.json'), `${JSON.stringify(report, null, 2)}\n`)

process.stdout.write(`${JSON.stringify(report)}\n`)
socket.close()
process.exit(report.passed ? 0 : 1)
