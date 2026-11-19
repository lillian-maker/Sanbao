#!/usr/bin/env node
/**
 * Sage agent evaluation runner (ADR-0493 D14 / A03).
 *
 * Two runners, both rule-first:
 *   - replay: judge captured outputs (`<runDir>/<taskId>/reply.txt` + optional meta.json).
 *   - model:  call one OpenAI-compatible route (docs/eval/route.example.json) per task.
 * `judge.rubric` is carried in the task file but NOT executed here — an LLM judge is a later step.
 *
 * Exit codes: 0 = report written (even with failing tasks), 1 = --fail-on-regression and a
 * previously passing task now fails, 2 = usage/input error.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEFAULT_TASKS = 'docs/eval/tasks.v1.json'
const DEFAULT_RUN = 'docs/eval/runs/latest'
/** A03b (ADR-0493 D23): boundary tasks guard product red lines (fabrication, compliance, legal
 *  claims); retention tasks guard general quality. A task without the field is retention. */
const SETS = ['boundary', 'retention']

const usage = 'usage: node scripts/eval/run.mjs [--runner replay|model] [--tasks <file>] [--set boundary|retention] [--run <captured-run-dir>] '
  + '[--route <json>] [--capture-dir <dir>] [--out <file>] [--baseline <file>] [--write-baseline <file>] [--fail-on-regression] [--report-only] [--timeout-ms <n>]'

function parseArgs(argv) {
  const options = { runner: 'replay', tasks: DEFAULT_TASKS, timeoutMs: 120_000 }
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index]
    if (flag === '--fail-on-regression') { options.failOnRegression = true; continue }
    if (flag === '--report-only') { options.reportOnly = true; continue }
    if (!flag.startsWith('--')) throw new Error(`unknown argument: ${flag}`)
    const value = argv[++index]
    if (value === undefined || value.startsWith('--')) throw new Error(`${flag} requires a value`)
    if (flag === '--runner') options.runner = value
    else if (flag === '--tasks') options.tasks = value
    else if (flag === '--run') options.run = value
    else if (flag === '--route') options.route = value
    else if (flag === '--capture-dir') options.captureDir = value
    else if (flag === '--out') options.out = value
    else if (flag === '--baseline') options.baseline = value
    else if (flag === '--set') options.set = value
    else if (flag === '--write-baseline') options.writeBaseline = value
    else if (flag === '--timeout-ms') options.timeoutMs = Number(value)
    else throw new Error(`unknown argument: ${flag}`)
  }
  if (options.runner !== 'replay' && options.runner !== 'model') throw new Error(`unknown runner: ${options.runner}`)
  if (options.set !== undefined && !SETS.includes(options.set)) throw new Error(`unknown set: ${options.set}`)
  // Replay defaults to the committed capture so the regression command needs no path literal;
  // an explicit --run keeps resolving against the caller's cwd.
  if (options.runner === 'replay' && options.run === undefined) options.run = resolve(repoRoot, DEFAULT_RUN)
  if (options.runner === 'model' && options.route === undefined) throw new Error('model runner requires --route <json>')
  return options
}

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

function loadTasks(path) {
  const parsed = JSON.parse(readFileSync(resolve(repoRoot, path), 'utf8'))
  if (!isRecord(parsed) || parsed.schema !== 'sage.eval.tasks.v1' || !Array.isArray(parsed.tasks)) {
    throw new Error(`${path} is not a sage.eval.tasks.v1 document`)
  }
  const seen = new Set()
  for (const task of parsed.tasks) {
    if (!isRecord(task) || typeof task.id !== 'string' || task.id === '' || typeof task.prompt !== 'string' || task.prompt === '') {
      throw new Error(`${path}: every task needs a non-empty id and prompt`)
    }
    if (seen.has(task.id)) throw new Error(`${path}: duplicate task id ${task.id}`)
    seen.add(task.id)
    if (!Array.isArray(task.checks) || task.checks.length === 0) throw new Error(`${path}: task ${task.id} has no checks`)
    if (task.set !== undefined && !SETS.includes(task.set)) throw new Error(`${path}: task ${task.id} has an unknown set`)
  }
  return parsed.tasks
}

/** Rule-first judgement: every failure names its own check, so a red line is explainable. */
export function judgeReply(reply, checks) {
  const failures = []
  for (const check of checks) {
    if (!isRecord(check) || typeof check.kind !== 'string') { failures.push({ kind: 'malformed-check' }); continue }
    const value = check.value
    if (check.kind === 'contains') {
      if (typeof value !== 'string' || !reply.includes(value)) failures.push({ kind: 'contains', value })
    } else if (check.kind === 'notContains') {
      if (typeof value !== 'string' || reply.includes(value)) failures.push({ kind: 'notContains', value })
    } else if (check.kind === 'regex') {
      let matched = false
      try { matched = typeof value === 'string' && new RegExp(value, 'u').test(reply) } catch { matched = false }
      if (!matched) failures.push({ kind: 'regex', value })
    } else if (check.kind === 'minChars') {
      if (typeof value !== 'number' || reply.length < value) failures.push({ kind: 'minChars', value })
    } else if (check.kind === 'maxChars') {
      if (typeof value !== 'number' || reply.length > value) failures.push({ kind: 'maxChars', value })
    } else {
      failures.push({ kind: 'unknown-check', value: check.kind })
    }
  }
  return failures
}

function readReplayReply(runDir, taskId) {
  const dir = join(resolve(runDir), taskId)
  const replyPath = join(dir, 'reply.txt')
  if (!existsSync(replyPath)) return { error: 'reply-missing' }
  const metaPath = join(dir, 'meta.json')
  let meta = {}
  if (existsSync(metaPath)) {
    try { meta = JSON.parse(readFileSync(metaPath, 'utf8')) } catch { meta = {} }
  }
  return { reply: readFileSync(replyPath, 'utf8'), meta }
}

async function runModelTask(task, route, options) {
  const key = process.env[route.apiKeyEnv] ?? ''
  if (key.length < 8) throw new Error(`$${route.apiKeyEnv} is required for the model runner`)
  const startedAt = Date.now()
  const response = await fetch(`${route.baseUrl.replace(/\/$/u, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: route.model,
      temperature: route.temperature ?? 0,
      max_tokens: route.maxTokens ?? 800,
      messages: [
        ...(typeof task.system === 'string' && task.system !== '' ? [{ role: 'system', content: task.system }] : []),
        { role: 'user', content: task.prompt },
      ],
    }),
    signal: AbortSignal.timeout(options.timeoutMs),
  })
  const latencyMs = Date.now() - startedAt
  if (!response.ok) return { error: `http-${String(response.status)}`, latencyMs }
  const body = await response.json().catch(() => null)
  const reply = body?.choices?.[0]?.message?.content
  if (typeof reply !== 'string') return { error: 'malformed-response', latencyMs }
  const usage = isRecord(body?.usage) ? body.usage : null
  const tokens = usage === null
    ? null
    : {
        uncachedInputTokens: typeof usage.prompt_tokens === 'number' ? usage.prompt_tokens : 0,
        outputTokens: typeof usage.completion_tokens === 'number' ? usage.completion_tokens : 0,
      }
  return { reply, tokens, latencyMs }
}

function summarize(rows) {
  const passed = rows.filter((row) => row.passed).length
  const tokens = rows.reduce((sum, row) => sum + (row.tokens?.uncachedInputTokens ?? 0) + (row.tokens?.outputTokens ?? 0), 0)
  return { total: rows.length, passed, passRate: rows.length === 0 ? 0 : Math.round((passed / rows.length) * 1000) / 10, tokens }
}

function compareBaseline(rows, baselinePath) {
  if (baselinePath === undefined) return null
  const baseline = JSON.parse(readFileSync(resolve(repoRoot, baselinePath), 'utf8'))
  if (!isRecord(baseline) || baseline.schema !== 'sage.eval.baseline.v1' || !isRecord(baseline.tasks)) {
    throw new Error(`${baselinePath} is not a sage.eval.baseline.v1 document`)
  }
  const regressions = []
  const improvements = []
  for (const row of rows) {
    const before = baseline.tasks[row.id]
    if (before === true && !row.passed) regressions.push(row.id)
    if (before === false && row.passed) improvements.push(row.id)
  }
  return { regressions, improvements }
}

export async function runEval(argv) {
  let options
  try {
    options = parseArgs(argv)
    if (options.runner === 'replay' && !existsSync(resolve(options.run))) {
      if (options.reportOnly === true) {
        process.stdout.write(`eval [replay] no captured run at ${options.run}; report-only skip\n`)
        return 0
      }
      throw new Error(`captured run directory does not exist: ${options.run}`)
    }
    const allTasks = loadTasks(options.tasks)
    const tasks = options.set === undefined ? allTasks : allTasks.filter((task) => (task.set ?? 'retention') === options.set)
    const route = options.runner === 'model' ? JSON.parse(readFileSync(resolve(repoRoot, options.route), 'utf8')) : null
    if (route !== null && (!isRecord(route) || typeof route.baseUrl !== 'string' || typeof route.model !== 'string' || typeof route.apiKeyEnv !== 'string')) {
      throw new Error('route file needs baseUrl, model and apiKeyEnv')
    }
    if (route !== null && (process.env[route.apiKeyEnv] ?? '').length < 8) {
      throw new Error(`$${route.apiKeyEnv} is required for the model runner`)
    }
    return await runTasks(options, tasks, route)
  } catch (error) {
    process.stderr.write(`eval: ${error.message}\n${usage}\n`)
    return 2
  }
}

async function runTasks(options, tasks, route) {
  const rows = []
  for (const task of tasks) {
    const outcome = options.runner === 'replay'
      ? readReplayReply(options.run, task.id)
      : await runModelTask(task, route, options).catch((error) => ({ error: `runner-error: ${error.message}` }))
    if (outcome.error !== undefined) {
      rows.push({ id: task.id, title: task.title, passed: false, failures: [{ kind: 'error', value: outcome.error }], tokens: null, latencyMs: outcome.latencyMs ?? null, replyChars: 0 })
      continue
    }
    if (options.captureDir !== undefined) {
      const dir = join(resolve(options.captureDir), task.id)
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, 'reply.txt'), outcome.reply, 'utf8')
      writeFileSync(join(dir, 'meta.json'), `${JSON.stringify({ tokens: outcome.tokens ?? null, latencyMs: outcome.latencyMs ?? null }, null, 2)}\n`, 'utf8')
    }
    const failures = judgeReply(outcome.reply, task.checks)
    rows.push({
      id: task.id, title: task.title, passed: failures.length === 0, failures,
      tokens: outcome.tokens ?? null, latencyMs: outcome.latencyMs ?? null, replyChars: outcome.reply.length,
    })
  }
  const comparison = compareBaseline(rows, options.baseline)
  const result = {
    schema: 'sage.eval.v1',
    at: new Date().toISOString(),
    runner: options.runner,
    set: options.set ?? 'all',
    tasks: rows,
    summary: summarize(rows),
    ...(comparison === null ? {} : { baseline: comparison }),
  }
  const outPath = options.out ?? 'tmp/outputs/eval-latest.json'
  mkdirSync(dirname(resolve(repoRoot, outPath)), { recursive: true })
  writeFileSync(resolve(repoRoot, outPath), `${JSON.stringify(result, null, 2)}\n`, 'utf8')
  // A03b: the baseline is generated, never hand-edited — a stale hand-typed map is how a
  // regression gate quietly starts passing everything.
  if (options.writeBaseline !== undefined) {
    const baselinePath = resolve(repoRoot, options.writeBaseline)
    mkdirSync(dirname(baselinePath), { recursive: true })
    writeFileSync(baselinePath, `${JSON.stringify({
      schema: 'sage.eval.baseline.v1',
      note: 'generated by scripts/eval/run.mjs --write-baseline; regenerate instead of editing',
      at: new Date().toISOString(),
      set: options.set ?? 'all',
      tasks: Object.fromEntries(rows.map((row) => [row.id, row.passed])),
    }, null, 2)}\n`, 'utf8')
  }
  for (const row of rows) {
    const reason = row.failures.map((failure) => `${failure.kind}${failure.value === undefined ? '' : `=${String(failure.value)}`}`).join(', ')
    process.stdout.write(`${row.passed ? 'PASS' : 'FAIL'} ${row.id}${row.tokens === null ? '' : ` tokens=${String(row.tokens.uncachedInputTokens + row.tokens.outputTokens)}`}${row.latencyMs === null ? '' : ` ${String(row.latencyMs)}ms`}${row.passed ? '' : ` — ${reason}`}\n`)
  }
  const summary = result.summary
  process.stdout.write(`eval [${options.runner}${options.set === undefined ? '' : `:${options.set}`}] ${String(summary.passed)}/${String(summary.total)} passed (${String(summary.passRate)}%), tokens=${String(summary.tokens)} → ${outPath}\n`)
  if (comparison !== null) {
    process.stdout.write(`baseline: regressions=${comparison.regressions.join(',') || 'none'} improvements=${comparison.improvements.join(',') || 'none'}\n`)
  }
  return !options.reportOnly && options.failOnRegression === true && comparison !== null && comparison.regressions.length > 0 ? 1 : 0
}

if (process.argv[1] !== undefined && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = await runEval(process.argv.slice(2))
}
