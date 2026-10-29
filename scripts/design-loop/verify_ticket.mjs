#!/usr/bin/env node
/** LOOP.md §1 的判据执行器：把"绿到可审"变成一条命令，判据本身不由实现者改。
 *  用法：node scripts/design-loop/verify_ticket.mjs --ticket 001 --specs "test/x.spec.ts" --mutation "H 清空 readiness 集 → 1 条具名红"
 *  退出码：0 = 五条判据全部满足（可交用户翻）；1 = 至少一条不满足或有人核项；2 = 仪器自身跑不动。
 *  来源：2026-10-06 收纳自 Sage-ui-wiring-design/tools/verify_ticket.mjs；
 *  原默认 worktree 是用户机器绝对路径（worktrees/sage-ui-wiring），已改为宿主仓相对入口。
 *
 *  ADR-0395：本脚本此前**没有自测**，于是它自己的路径死掉（指向一个不存在的目录与
 *  `tools/verify_ticket.mjs`）三周没人发现——合同看上去完整。现在拆成「可注入的判据核心 +
 *  只做 I/O 的壳」，由 `verify_ticket.test.mjs` 反向验证。**行为契约未变**，只把每个判定
 *  从调用点抽成具名函数，并修了自测证明必须修的六处假绿（见各函数注释）。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, renameSync, writeFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * 全量套件允许的跳过条数基线。
 *
 * 为什么需要它：两条 vitest 判据原先只要求 `total > 0` 且 `failed === 0`，**不拦跳过**。
 * 于是「把跑不过的断言改成 it.skip」与「删掉断言」都能拿到绿灯——这正是把缺陷伪装成
 * 覆盖率。但反过来要求 `skipped === 0` 又会误红：本仓今天就有 1 条合法 opt-in 跳过
 * （`test/runtime-inventory-consumption.spec.ts` 的 `itReal`，需 `SAGE_REAL_GENERATION=1`）。
 *
 * 所以判据是「不超过基线」：新增跳过判红，既有合法跳过不误伤。数字变了就是一次需要
 * 写进账本的变更——这是本仓对「只减不增」的一贯做法（ADR-0014）。
 */
export const KNOWN_FULL_SUITE_SKIPS = 1
export const JUDGE_MAX_BUFFER_BYTES = 64 * 1024 * 1024

/** 判者的默认仓根：脚本自身位置。ADR-0394 的修复点——写成机器绝对路径时它静默失效。 */
export function defaultRepoRoot(moduleUrl) {
  return fileURLToPath(new URL('../../', moduleUrl))
}

/**
 * 解析命令行。
 *
 * 修掉的假绿：原先 `flag()` 取 `argv[index + 1] ?? ''`，于是 `--worktree` 写在末尾（缺值）
 * 会静默退回 cwd——判者会对着**错误的仓**跑完一遍并给出读数。现在缺值进 `problems`，
 * 由调用方以 exit 2 拒绝。
 */
export function parseJudgeArgs(argv, { repoRoot, cwd }) {
  const problems = []
  const values = new Map()
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (typeof token !== 'string' || !token.startsWith('--')) continue
    const next = argv[i + 1]
    // 缺值 = 末尾，或下一个 token 又是一个 flag。两种都必须报，不能退回默认值。
    if (next === undefined || next.startsWith('--')) {
      problems.push(`参数 ${token} 缺值`)
      continue
    }
    if (!values.has(token)) values.set(token, [])
    values.get(token).push(next)
    i += 1
  }
  const first = (name, fallback = '') => (values.get(`--${name}`) ?? [])[0] ?? fallback
  const worktreeRaw = first('worktree', '')
  const worktree = resolve(cwd, worktreeRaw === '' ? repoRoot : worktreeRaw)
  const specs = first('specs').split(',').map((s) => s.trim()).filter(Boolean)
  return {
    worktree,
    shell: join(worktree, 'apps/sage-shell'),
    specs,
    mutation: first('mutation'),
    mutationSpecs: values.get('--mutate') ?? [],
    ticket: first('ticket', '?'),
    problems,
  }
}

/** vitest 汇总行：`      Tests  13 passed (13)`；失败是 `1 failed | 12 passed (13)`；跳过是 `637 passed | 1 skipped (638)`。
 *  读不到汇总行返回全 null（**不是** 0）——把「没跑到」当成「跑过且零失败」是最贵的一种假绿。 */
export function parseTotals(output) {
  const text = typeof output === 'string' ? output : ''
  const line = text.split('\n').filter((l) => /^\s*Tests\s/.test(l)).pop() ?? ''
  // 捕获组编号必须与这里的取值一一对应：1=failed 2=passed 3=skipped 4=todo 5=total。
  // 早先写成两组正则取 matched[4]，遇到 `1 passed | 1 skipped | 1 todo (3)` 时把 todo
  // 当成 total（读成 1 而不是 3）——一个「看起来读到了」的假绿。
  const matched = line.match(
    /(?:(\d+)\s+failed\s*\|\s*)?(\d+)\s+passed(?:\s*\|\s*(\d+)\s+skipped)?(?:\s*\|\s*(\d+)\s+todo)?\s+\((\d+)\)/u,
  )
  if (matched === null) return { failed: null, passed: null, skipped: null, total: null, line: line.trim() }
  return {
    failed: Number(matched[1] ?? 0),
    passed: Number(matched[2]),
    skipped: Number(matched[3] ?? 0),
    total: Number(matched[5]),
    line: line.trim(),
  }
}

export function namesOfFailures(output) {
  return (typeof output === 'string' ? output : '').split('\n')
    .filter((l) => l.trim().startsWith('FAIL'))
    .map((l) => l.trim().slice(4).trim())
}

/** 崩溃签名必须锚在"错误行"的形状上：早先的 /Unhandled|TypeError: / 会命中**测试名**里的
 *  "an unhandled route error"，把一条正确的具名红误判成崩溃。收窄后仍覆盖真崩溃的三种形状。 */
export function crashSign(text) {
  const value = typeof text === 'string' ? text : ''
  return /^\s*(?:TypeError|ReferenceError|RangeError|SyntaxError|EvalError|URIError): /mu.test(value)
    || /Cannot find module '/u.test(value)
    || /Unhandled (?:promise )?rejection/iu.test(value)
}

/**
 * 解析 gate 的聚合汇总行。
 *
 * 修掉的假绿：原先用未锚定的 `/expected=(\d+), .../gu` 加 `.pop()`。当汇总行格式漂移、
 * 而某条**单门禁**行恰好也含这个形状时，`.pop()` 会取到那条单门禁读数，于是判据 4 拿
 * 一个门禁的数字冒充全集。现在只认**汇总行**（以「项通过」结尾的那一行），一条都认不到
 * 就是 `undefined`——判红。
 */
export function parseGateAggregate(output) {
  const text = typeof output === 'string' ? output : ''
  const summary = text.split('\n').filter((l) => /项通过/u.test(l))
  const line = summary.pop()
  if (line === undefined) return undefined
  return line.match(/expected=(\d+), discovered=(\d+), checked=(\d+), skipped=(\d+), failed=(\d+)/u) ?? undefined
}

export function gateFailuresOf(output) {
  return (typeof output === 'string' ? output : '').split('\n')
    .filter((l) => /^(?:fail|FAIL)\s+contract/u.test(l))
    .map((l) => l.trim())
}

/** 判据 1+2：本票 spec 文件必须在盘上、是文件、且跑出来全绿。 */
export function specVerdict({ code, totals, specs }) {
  const missing = specs.filter((s) => !s.fileExists)
  if (missing.length > 0) return { ok: false, detail: `找不到 spec 文件：${missing.map((s) => s.path).join(', ')}` }
  const notFile = specs.filter((s) => s.fileExists && !s.isFile)
  if (notFile.length > 0) return { ok: false, detail: `spec 路径不是文件（目录或前缀不算）：${notFile.map((s) => s.path).join(', ')}` }
  const ok = code === 0 && totals.failed === 0 && totals.total !== null && totals.total > 0
  return { ok, detail: `exit=${code} ${totals.line}` }
}

/** 判据 3 的后半：全量套件。跳过数不得超过基线（见 KNOWN_FULL_SUITE_SKIPS）。 */
export function fullSuiteVerdict({ code, totals, knownSkips = KNOWN_FULL_SUITE_SKIPS }) {
  const withinBaseline = totals.skipped !== null && totals.skipped <= knownSkips
  const ok = code === 0 && totals.failed === 0 && totals.total !== null && totals.total > 0 && withinBaseline
  if (!ok && totals.skipped !== null && totals.skipped > knownSkips) {
    return { ok: false, detail: `跳过 ${totals.skipped} 条 > 基线 ${knownSkips}——新增跳过等于把没跑到的当成通过` }
  }
  return { ok, detail: `exit=${code} ${totals.line}` }
}

/** 判据 4：门禁全过且 skipped=0（聚合行必须是汇总行，且逐条列出 fail 项）。 */
export function gateVerdict({ code, aggregate, failures }) {
  const ok = code === 0
    && aggregate !== undefined
    && Number(aggregate[4]) === 0
    && Number(aggregate[5]) === 0
    && Number(aggregate[1]) === Number(aggregate[2])
  if (aggregate === undefined) return { ok: false, detail: `exit=${code} 没读到聚合行` }
  return {
    ok,
    detail: `exit=${code} expected=${aggregate[1]} discovered=${aggregate[2]} checked=${aggregate[3]} `
      + `skipped=${aggregate[4]} failed=${aggregate[5]} 明细=${failures.length ? failures.join(' | ').slice(0, 260) : '无'}`,
  }
}

/**
 * 一条突变是否「被抓住」。
 *
 * 修掉的假绿：原先接受 `code === 1 || code === 2`。但 code 2 是本脚本自己的「仪器跑不动」，
 * 子进程被信号杀死或超时时 `spawnSync` 也给 `status: null → 2`。于是**把测试进程搞崩**
 * 会被记成「抓住了一条变异」。现在信号与超时单独返回，且都不算抓住。
 */
export function mutationProbeVerdict({ code, out, timedOut = false, signal = null }) {
  if (timedOut) return { ok: false, detail: '超时被杀——不算抓住（先修探针的预算，不是加断言）' }
  if (signal !== null && signal !== undefined) return { ok: false, detail: `被信号 ${String(signal)} 杀死——不算抓住` }
  const names = namesOfFailures(out)
  const crashed = crashSign(out)
  const ok = code === 1 && names.length > 0 && !crashed
  return {
    ok,
    detail: `exit=${code} 具名红=${names.length}`
      + `${names.length ? `（${names[0].split(' > ').pop().slice(0, 52)}）` : ''}`
      + `${crashed ? ' 有崩溃签名=不算抓住' : ''}`
      + `${code === 2 ? ' 退出码 2 是仪器自身失败，不是判据红' : ''}`,
  }
}

export function needleCount(original, needle) {
  if (needle === '') return 0
  return String(original).split(needle).length - 1
}

/**
 * 突变目标守卫。
 *
 * 修掉的假绿/自伤：原先只查 `existsSync`。于是 `--mutate` 可以把**本票 spec 自己**改掉，
 * 让「红」变成「我把断言删了」；也可以用 `..` 逃出 shell 目录去改仓内任意文件。
 */
export function mutationTargetProblem(rel, specs) {
  if (typeof rel !== 'string' || rel === '') return '目标路径为空'
  if (rel.includes('..')) return '目标路径含 ..（不许逃出 apps/sage-shell）'
  if (/^([/\\]|[A-Za-z]:)/u.test(rel)) return '目标必须是 apps/sage-shell 下的相对路径'
  if (specs.includes(rel)) return '目标是本票 spec 自己——改断言不算抓住变异'
  if (rel.startsWith('test/')) return '目标落在 test/ 下——改测试不算抓住变异'
  return null
}

/**
 * 总判定。
 *
 * 修掉的契约矛盾：文件头写「0 = 五条判据全部满足」，而原先 `machinePass` 只要不是 FAIL
 * 就算过，MANUAL（变异项仅自报）也 exit 0。ADR-0394 D4 已经裁定「no-machine-evidence
 * 不计入绿到可审」，所以有人核项时必须是 1。
 */
export function overallVerdict(rows, { machineMutations }) {
  const failed = rows.filter((r) => r.verdict === 'FAIL')
  if (failed.length > 0) return { exitCode: 1, machinePass: false, note: '未达标，按 §4 停并回报。' }
  const manual = rows.filter((r) => r.verdict === 'MANUAL').map((r) => r.criterion)
  if (manual.length > 0) {
    return {
      exitCode: 1,
      machinePass: false,
      note: `no-machine-evidence：${manual.join('；')}——该票不计入「绿到可审」。`
        + '要计入就补一条机器可复跑的变异（或按 §1.5 的反向断言）。',
    }
  }
  return {
    exitCode: 0,
    machinePass: true,
    note: machineMutations > 0
      ? '五条判据全部机器判定通过（含变异电池），可交用户翻"已完成"。'
      : '机器判据无 FAIL，但变异项仅是自报——须人核后才可翻成"已完成"。',
  }
}

/** 判据核心：全部 I/O 由调用方注入，便于不跑子进程地验证每一条判定。 */
export function judge({ argv, run, fs, repoRoot, cwd = process.cwd() }) {
  const parsed = parseJudgeArgs(argv, { repoRoot, cwd })
  const rows = []
  const record = (criterion, ok, detail) => {
    rows.push({ criterion, verdict: ok === true ? 'PASS' : ok === false ? 'FAIL' : 'MANUAL', detail })
    return ok === true
  }

  if (parsed.problems.length > 0) {
    return { rows, mutationResults: [], exitCode: 2, problems: parsed.problems, parsed }
  }
  if (!fs.existsSync(parsed.shell)) {
    return { rows, mutationResults: [], exitCode: 2, problems: [`judge: 找不到 ${parsed.shell}（用 --worktree 指定隔离工作树）`], parsed }
  }
  if (parsed.specs.length === 0) {
    return { rows, mutationResults: [], exitCode: 2, problems: ['judge: --specs 至少要列出本票的测试文件（逗号分隔）'], parsed }
  }

  const shell = parsed.shell

  // 判据 3 的前半：类型
  const tsc = run(shell, 'npx', ['tsc', '--noEmit'])
  record('typecheck 退出 0', tsc.code === 0,
    `exit=${tsc.code}${tsc.code === 0 ? '' : ` — ${tsc.out.split('\n').filter((l) => l.includes('error')).slice(0, 3).join(' / ')}`}`)

  // 判据 1+2：本票 spec 必须存在且全绿
  const specRun = run(shell, 'node', ['scripts/test.mjs', 'run', ...parsed.specs])
  const specTotals = parseTotals(specRun.out)
  const specFacts = parsed.specs.map((path) => {
    const full = join(shell, path)
    const exists = fs.existsSync(full)
    let isFile = false
    // 必须走注入的 fs：直接用模块级 statSync 会让判据在测试里永远看不见真实文件，
    // 于是「spec 不是文件」这条守卫在自测中恒假——一个只有真机才触发的分支。
    try { isFile = exists && (fs.statSync ?? statSync)(full).isFile() } catch { isFile = false }
    return { path, fileExists: exists, isFile }
  })
  const specResult = specVerdict({ code: specRun.code, totals: specTotals, specs: specFacts })
  record('本票 spec 文件在盘上', specFacts.every((s) => s.fileExists), parsed.specs.join(', '))
  record('本票 spec 全绿且计数可信', specResult.ok,
    `${specResult.detail}${specTotals.skipped ? ` 其中跳过 ${specTotals.skipped} 条=没跑到，不计为通过` : ''}`)

  // 判据 3 的后半：全量套件
  const full = run(shell, 'node', ['scripts/test.mjs', 'run'])
  const fullTotals = parseTotals(full.out)
  const fullResult = fullSuiteVerdict({ code: full.code, totals: fullTotals })
  record('全量套件 0 失败', fullResult.ok,
    `${fullResult.detail} 具名红=${namesOfFailures(full.out).length}`)

  // 判据 4：门禁全过且 skip=0
  const gate = run(parsed.worktree, 'pnpm', ['run', 'gate'])
  const gateResult = gateVerdict({
    code: gate.code,
    aggregate: parseGateAggregate(gate.out),
    failures: gateFailuresOf(gate.out),
  })
  record('gate 全过且 skipped=0', gateResult.ok, gateResult.detail)

  // 判据 5：机器化变异电池
  const mutationResults = []
  for (const raw of parsed.mutationSpecs) {
    const parts = raw.split(':::')
    const label = parts[1] === undefined ? raw.slice(0, 40) : `${parts[0]} → ${parts[1].trim().slice(0, 34)}`
    if (parts.length !== 3) {
      mutationResults.push({ label, ok: false, detail: '格式必须是 file:::needle:::replacement' })
      continue
    }
    const [rel, needle, replacement] = parts
    const guard = mutationTargetProblem(rel, parsed.specs)
    if (guard !== null) {
      mutationResults.push({ label, ok: false, detail: guard })
      continue
    }
    const target = join(shell, rel)
    if (!fs.existsSync(target)) {
      mutationResults.push({ label, ok: false, detail: '文件不存在' })
      continue
    }
    const original = fs.readFileSync(target, 'utf8')
    const occurrences = needleCount(original, needle)
    if (occurrences !== 1) {
      mutationResults.push({ label, ok: false, detail: `needle 出现 ${occurrences} 次（要求恰好 1 次）` })
      continue
    }
    const backup = `${target}.judge-bak`
    if (fs.existsSync(backup)) {
      mutationResults.push({ label, ok: false, detail: '备份文件 .judge-bak 已存在（并发判者或上次未还原），拒绝覆盖源文件' })
      continue
    }
    let restored = true
    try {
      fs.writeFileSync(backup, original)
      fs.writeFileSync(target, original.replace(needle, replacement))
      const probe = run(shell, 'node', ['scripts/test.mjs', 'run', ...parsed.specs])
      const verdict = mutationProbeVerdict({
        code: probe.code, out: probe.out,
        timedOut: probe.timedOut === true, signal: probe.signal ?? null,
      })
      mutationResults.push({ label, ok: verdict.ok, detail: verdict.detail })
    } finally {
      if (fs.existsSync(backup)) {
        fs.renameSync(backup, target)
      } else {
        restored = false
      }
    }
    // 还原失败本身必须判红：原先只有「还原了但复跑不过」才记录，`restored === false`
    // 被静默吞掉——工作树会带着突变体继续活下去，而下一次运行把它当基线。
    if (!restored) {
      mutationResults.push({ label: `${label} ｜还原`, ok: false, detail: '备份不存在，源文件可能仍处于突变态——必须人工检查' })
    }
    const after = run(shell, 'node', ['scripts/test.mjs', 'run', ...parsed.specs])
    if (restored && after.code !== 0) {
      mutationResults.push({ label: `${label} ｜还原后复跑`, ok: false, detail: `exit=${after.code} — 还原未恢复原状，必须人工检查` })
    }
  }

  if (mutationResults.length > 0) {
    const caught = mutationResults.filter((m) => m.ok).length
    record('变异电池（机器复跑，每条都必须被抓住）', caught === mutationResults.length,
      `${caught}/${mutationResults.length} 条被抓；漏网：${mutationResults.filter((m) => !m.ok).map((m) => `${m.label}(${m.detail})`).join(' | ') || '无'}`)
  } else {
    record('至少一条变异红（自报，需人核）', parsed.mutation.trim() === '' ? false : null,
      parsed.mutation.trim() === '' ? '未提供 --mutation/--mutate；不接受口头通过' : parsed.mutation)
  }

  const verdict = overallVerdict(rows, { machineMutations: mutationResults.length })
  return { rows, mutationResults, ...verdict, parsed }
}

/** 只做 I/O 的壳：渲染报表、返回退出码。所有判定已在 `judge()` 里，便于反向测试。 */
export function runCli({ argv, run, fs, repoRoot, cwd, stdout = process.stdout, stderr = process.stderr, exit }) {
  const result = judge({ argv, run, fs, repoRoot, cwd })
  for (const problem of result.problems ?? []) stderr.write(`${problem}\n`)
  if (result.exitCode === 2) {
    exit(2)
    return result
  }
  stdout.write(`\n工单 ${result.parsed.ticket} · LOOP §1 判据读数\n`)
  for (const row of result.rows) stdout.write(`  ${row.verdict.padEnd(6)} ${row.criterion} — ${row.detail}\n`)
  for (const m of result.mutationResults) stdout.write(`  ${m.ok ? 'PASS' : 'FAIL'}   · 突变 ${m.label} — ${m.detail}\n`)
  const manual = result.rows.filter((r) => r.verdict === 'MANUAL').map((r) => r.criterion)
  if (manual.length > 0) stdout.write(`\n自报项（脚本不验证，须人核）：${manual.join('；')}\n`)
  stdout.write(`\n判定：${result.note}\n`)
  exit(result.exitCode)
  return result
}

export function realRun(cwd, command, args, spawn = spawnSync) {
  const result = spawn(command, args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: JUDGE_MAX_BUFFER_BYTES,
    env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
  })
  const timedOut = result.error?.code === 'ETIMEDOUT'
  if (result.error !== undefined && !timedOut) {
    throw Object.assign(new Error(`judge: 无法执行 ${command} ${args.join(' ')}: ${result.error.message}`), { instrument: true })
  }
  return {
    code: result.status ?? 2,
    out: `${result.stdout ?? ''}${result.stderr ?? ''}`,
    signal: result.signal ?? null,
    timedOut,
  }
}

const invokedDirectly = process.argv[1] !== undefined
  && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) {
  try {
    runCli({
      argv: process.argv.slice(2),
      run: realRun,
      fs: { existsSync, readFileSync, writeFileSync, renameSync, statSync },
      repoRoot: defaultRepoRoot(import.meta.url),
      cwd: process.cwd(),
      exit: (code) => process.exit(code),
    })
  } catch (error) {
    console.error(error?.instrument === true ? error.message : `judge: 仪器自身失败：${error?.message ?? error}`)
    process.exit(2)
  }
}
