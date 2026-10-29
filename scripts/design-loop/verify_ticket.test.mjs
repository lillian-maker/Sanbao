/**
 * `verify_ticket.mjs`（设计 loop 的判者）的反向自测。
 *
 * ## 为什么它必须存在
 *
 * 判者是这套 loop **唯一的独立验收环节**。它此前指向一个不存在的目录与 `tools/verify_ticket.mjs`，
 * 于是三周里所有票据的「绿到可审」都没有机器证据——而人不会发现，因为合同看上去完整
 * （ADR-0394）。本文件是那条教训的完整闭环：不只保证「合同里的路径是对的」，还要保证
 * 「判者本身是活的」。
 *
 * ## 本文件能说「不」的清单（每条都对应一个真实的假绿形态）
 *
 * 1. 参数缺值 → 原先静默退回 cwd，判者会对**错误的仓**跑完并给出读数。
 * 2. 汇总行读不到 → 原先 `total > 0` 会把「没跑到」当成「跑过」。本项要求读不到即红。
 * 3. 全量套件跳过数超基线 → 把跑不过的断言改成 `it.skip` 曾能拿到绿灯。
 * 4. gate 聚合行认错 → 未锚定的正则加 `.pop()` 会取到单门禁行，用一个门禁的数字冒充全集。
 * 5. 变异探针退出码 2 → 原先算「抓住」，而 2 是仪器自身失败（含被信号杀死）。
 * 6. 变异目标是本票 spec 自身 / test/ 下 / 含 `..` → 改断言不算抓住变异。
 * 7. 还原失败 → 原先静默吞掉，工作树带着突变体继续活，下一次运行把它当基线。
 * 8. 有人核项（MANUAL）→ 原先 exit 0，而文件头写「0 = 五条全部满足」。
 * 9. `repoRoot` 默认值 → 写成机器绝对路径时它静默失效（ADR-0394 的原始缺陷）。
 *
 * ## 不误报（同样重要）
 *
 * 合法的 opt-in 跳过不得判红——本仓今天就有 1 条；正文里提到 `FAIL` 字样不算具名红；
 * 测试名里含 "unhandled" 不算崩溃签名。
 *
 * ## 边界（诚实写明，不假装全覆盖）
 *
 * - 不启动真实 vitest / gate：`run` 是注入的。样本格式若与真实输出漂移，本文件仍绿。
 *   样本取自 vitest 4.1.11 与本仓 `gate.mjs` 的真实输出（见各用例注释的日期）。
 * - 不测 `spawnSync` 本身（maxBuffer、超时）。那些属于适配器层，`realRun` 很薄且只在
 *   直接调用时使用。
 * - 不测「两个判者并发会互相看见突变体」。那需要文件锁，是独立议题。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { resolve as resolvePath } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  JUDGE_MAX_BUFFER_BYTES,
  KNOWN_FULL_SUITE_SKIPS,
  crashSign,
  defaultRepoRoot,
  fullSuiteVerdict,
  gateFailuresOf,
  gateVerdict,
  judge,
  mutationProbeVerdict,
  mutationTargetProblem,
  namesOfFailures,
  needleCount,
  overallVerdict,
  parseGateAggregate,
  parseJudgeArgs,
  parseTotals,
  realRun,
  specVerdict,
} from './verify_ticket.mjs'

const repoRoot = fileURLToPath(new URL('../../', import.meta.url))

/** 内存 fs：只认 `paths` 里的键。`files` 记录路径 → 内容，`isDir` 里的键按目录处理。 */
function memoryFs({ files = {}, dirs = [] } = {}) {
  const store = new Map(Object.entries(files))
  const directory = new Set(dirs)
  return {
    existsSync: (p) => store.has(p) || directory.has(p),
    readFileSync: (p) => {
      if (!store.has(p)) throw new Error(`ENOENT: ${p}`)
      return store.get(p)
    },
    writeFileSync: (p, v) => { store.set(p, v) },
    renameSync: (from, to) => {
      if (!store.has(from)) throw new Error(`ENOENT: ${from}`)
      store.set(to, store.get(from))
      store.delete(from)
    },
    statSync: (p) => {
      if (directory.has(p)) return { isFile: () => false, isDirectory: () => true }
      if (store.has(p)) return { isFile: () => true, isDirectory: () => false }
      throw new Error(`ENOENT: ${p}`)
    },
    _store: store,
  }
}

const SPEC = 'test/x.spec.ts'
const SHELL = fileURLToPath(new URL('../../apps/sage-shell', import.meta.url))

/** 默认：合法的判者输入（worktree = 仓根，spec 在盘上）。每个用例只改它关心的那一点。 */
function judgeInput({ argv = ['--specs', SPEC], run, fs, cwd = repoRoot } = {}) {
  const resolvedArgv = argv === null ? [] : argv
  const resolvedFs = fs ?? memoryFs({ files: { [`${SHELL}/${SPEC}`]: 'test' }, dirs: [SHELL] })
  // 让 mutationRun() 看见判者正在用的那个 fs：否则它无从判断源文件是否仍处于突变态。
  lastFs = resolvedFs
  return {
    argv: resolvedArgv,
    repoRoot,
    cwd,
    run: run ?? (() => ({ code: 0, out: '      Tests  3 passed (3)' })),
    fs: resolvedFs,
  }
}

/** 全绿基线：所有子进程都返回成功与可信读数。 */
function greenRun(overrides = {}) {
  return (cwd, command, args) => {
    const key = `${command} ${args.join(' ')}`
    if (overrides[key] !== undefined) return overrides[key](cwd)
    if (command === 'npx') return { code: 0, out: '' }
    if (command === 'pnpm') return { code: 0, out: 'ok 44/44 项通过（mode=quick；objects: expected=10, discovered=10, checked=10, skipped=0, failed=0）' }
    return { code: 0, out: '      Tests  3 passed (3)' }
  }
}

/**
 * 有状态的 run：判者会对本票 spec 跑两次（突变探针 + 还原后复跑）。
 * 用内存 fs 的当前内容判断「源文件是否还处于突变态」，据此给红或绿——
 * 一个恒返回红的假 run 会让「还原后复跑」永远失败，从而把正确实现误判成缺陷。
 */
let lastFs = null
function mutationRun() {
  return (cwd, command, args) => {
    if (command === 'npx') return { code: 0, out: '' }
    if (command === 'pnpm') return { code: 0, out: 'ok 44/44 项通过（mode=quick；objects: expected=10, discovered=10, checked=10, skipped=0, failed=0）' }
    const isSpecRun = args.includes('run') && args.includes(SPEC)
    const current = lastFs === null ? '' : String(lastFs._store.get(`${SHELL}/src/main/x.ts`) ?? '')
    if (isSpecRun && current.includes('noop')) {
      return { code: 1, out: 'FAIL test/x.spec.ts > guard holds\n      Tests  1 failed | 2 passed (3)' }
    }
    return { code: 0, out: '      Tests  3 passed (3)' }
  }
}

function rowOf(result, criterion) {
  const row = result.rows.find((r) => r.criterion.includes(criterion))
  assert.ok(row, `没有找到判据行：${criterion}；实际有 ${result.rows.map((r) => r.criterion).join(' | ')}`)
  return row
}

// ── 参数解析 ──────────────────────────────────────────────────────────

test('参数：未给 --worktree 时用默认仓根，不是 cwd', () => {
  const parsed = parseJudgeArgs(['--specs', SPEC], { repoRoot, cwd: '/somewhere/else' })
  // resolve() 会规范化（去尾斜杠），所以比较规范化后的仓根。
  assert.equal(parsed.worktree, resolvePath(repoRoot))
  assert.notEqual(parsed.worktree, '/somewhere/else')
  assert.equal(parsed.problems.length, 0)
})

test('参数：--worktree 有值时用该值', () => {
  const parsed = parseJudgeArgs(['--worktree', '/tmp/wt', '--specs', SPEC], { repoRoot, cwd: repoRoot })
  assert.equal(parsed.worktree, '/tmp/wt')
})

test('参数：--worktree 缺值必须报问题，不得静默退回仓根', () => {
  const parsed = parseJudgeArgs(['--specs', SPEC, '--worktree'], { repoRoot, cwd: repoRoot })
  assert.equal(parsed.problems.length, 1)
  assert.match(parsed.problems[0], /--worktree 缺值/u)
})

test('参数：--worktree 后跟另一个 flag 也算缺值', () => {
  const parsed = parseJudgeArgs(['--worktree', '--ticket', '001'], { repoRoot, cwd: repoRoot })
  assert.ok(parsed.problems.some((p) => p.includes('--worktree 缺值')))
})

test('参数：合法的逗号 specs 与缺省 ticket 不误报', () => {
  const parsed = parseJudgeArgs(['--specs', 'test/a.spec.ts, test/b.spec.ts'], { repoRoot, cwd: repoRoot })
  assert.deepEqual(parsed.specs, ['test/a.spec.ts', 'test/b.spec.ts'])
  assert.equal(parsed.ticket, '?')
  assert.equal(parsed.problems.length, 0)
})

test('参数：--mutate 可重复且全部保留', () => {
  const parsed = parseJudgeArgs(
    ['--specs', SPEC, '--mutate', 'a:::x:::y', '--mutate', 'b:::p:::q'],
    { repoRoot, cwd: repoRoot },
  )
  assert.deepEqual(parsed.mutationSpecs, ['a:::x:::y', 'b:::p:::q'])
})

// ── 汇总行解析（fail-closed）─────────────────────────────────────────

test('parseTotals：读不到汇总行返回全 null，不是 0（否则「没跑到」冒充「跑过」）', () => {
  const totals = parseTotals('some unrelated output\nno summary here')
  assert.equal(totals.total, null)
  assert.equal(totals.failed, null)
})

test('parseTotals：真实 vitest 行（4.1.11，2026-10-23 取证）', () => {
  assert.deepEqual(
    pick(parseTotals('      Tests  3 passed | 1 skipped (4)')),
    { failed: 0, passed: 3, skipped: 1, total: 4 },
  )
  assert.deepEqual(
    pick(parseTotals('      Tests  2 failed | 2 passed | 1 skipped (5)')),
    { failed: 2, passed: 2, skipped: 1, total: 5 },
  )
  assert.deepEqual(
    pick(parseTotals('      Tests  1 passed | 1 skipped | 1 todo (3)')),
    { failed: 0, passed: 1, skipped: 1, total: 3 },
  )
})

function pick(t) {
  return { failed: t.failed, passed: t.passed, skipped: t.skipped, total: t.total }
}

// ── 判据 1+2：本票 spec ─────────────────────────────────────────────

test('spec 判据：目录不是文件必须判红（前缀不算 spec）', () => {
  const verdict = specVerdict({
    code: 0,
    totals: { failed: 0, passed: 3, skipped: 0, total: 3, line: '' },
    specs: [{ path: 'test/x.spec.ts', fileExists: true, isFile: false }],
  })
  assert.equal(verdict.ok, false)
  assert.match(verdict.detail, /不是文件/u)
})

test('spec 判据：文件不在盘上必须判红', () => {
  const verdict = specVerdict({
    code: 0,
    totals: { failed: 0, passed: 3, skipped: 0, total: 3, line: '' },
    specs: [{ path: 'test/gone.spec.ts', fileExists: false, isFile: false }],
  })
  assert.equal(verdict.ok, false)
  assert.match(verdict.detail, /找不到 spec/u)
})

// ── 判据 3 的后半：全量套件跳过基线 ─────────────────────────────────

test('全量套件：跳过数等于基线时不判红（本仓有 1 条合法 opt-in 跳过）', () => {
  const verdict = fullSuiteVerdict({
    code: 0,
    totals: { failed: 0, passed: 637, skipped: KNOWN_FULL_SUITE_SKIPS, total: 638, line: '' },
  })
  assert.equal(verdict.ok, true, verdict.detail)
})

test('全量套件：跳过数超过基线必须判红（把断言改 skip 不能换绿灯）', () => {
  const verdict = fullSuiteVerdict({
    code: 0,
    totals: { failed: 0, passed: 636, skipped: KNOWN_FULL_SUITE_SKIPS + 1, total: 638, line: '' },
  })
  assert.equal(verdict.ok, false)
  assert.match(verdict.detail, /跳过/u)
})

test('全量套件：读不到汇总行必须判红', () => {
  const verdict = fullSuiteVerdict({
    code: 0,
    totals: { failed: null, passed: null, skipped: null, total: null, line: '' },
  })
  assert.equal(verdict.ok, false)
})

// ── 判据 4：gate 聚合行 ─────────────────────────────────────────────

test('gate 聚合行：只认汇总行，不认单门禁行', () => {
  const output = [
    'expected=1, discovered=1, checked=1, skipped=0, failed=0',
    'ok 44/44 项通过（mode=quick；objects: expected=10, discovered=10, checked=10, skipped=0, failed=0）',
  ].join('\n')
  const aggregate = parseGateAggregate(output)
  assert.ok(aggregate, '应当读到汇总行')
  assert.equal(aggregate[1], '10', '必须取汇总行的 10，不是单门禁行的 1')
})

test('gate 聚合行：只有单门禁行时必须读不到（判红），不能拿它冒充全集', () => {
  const output = 'expected=1, discovered=1, checked=1, skipped=0, failed=0'
  assert.equal(parseGateAggregate(output), undefined)
})

test('gate：skipped 非 0 判红', () => {
  const aggregate = ['', '44', '44', '44', '1', '0']
  const verdict = gateVerdict({ code: 0, aggregate, failures: [] })
  assert.equal(verdict.ok, false)
})

test('gate：读不到聚合行判红并说出来', () => {
  const verdict = gateVerdict({ code: 0, aggregate: undefined, failures: [] })
  assert.equal(verdict.ok, false)
  assert.match(verdict.detail, /没读到聚合行/u)
})

test('gateFailuresOf：只认 fail contract 行', () => {
  const output = [
    'ok   contract a [expected=1]',
    'fail contract b [expected=1]',
    '  some noise about fail',
  ].join('\n')
  assert.deepEqual(gateFailuresOf(output), ['fail contract b [expected=1]'])
})

// ── 判据 5：变异探针 ───────────────────────────────────────────────

test('变异探针：退出码 2 不算抓住（那是仪器自身失败）', () => {
  const verdict = mutationProbeVerdict({ code: 2, out: 'FAIL test/x.spec.ts > a' })
  assert.equal(verdict.ok, false)
  assert.match(verdict.detail, /仪器自身失败/u)
})

test('变异探针：被信号杀死不算抓住', () => {
  const verdict = mutationProbeVerdict({ code: 2, out: 'FAIL a', signal: 'SIGKILL' })
  assert.equal(verdict.ok, false)
  assert.match(verdict.detail, /信号/u)
})

test('变异探针：超时不算抓住', () => {
  const verdict = mutationProbeVerdict({ code: 2, out: 'FAIL a', timedOut: true })
  assert.equal(verdict.ok, false)
  assert.match(verdict.detail, /超时/u)
})

test('变异探针：exit 1 + 具名红 = 抓住', () => {
  const verdict = mutationProbeVerdict({ code: 1, out: 'FAIL test/x.spec.ts > the guard holds' })
  assert.equal(verdict.ok, true, verdict.detail)
})

test('变异探针：有崩溃签名的具名红不算抓住', () => {
  const verdict = mutationProbeVerdict({ code: 1, out: 'FAIL a\nTypeError: boom' })
  assert.equal(verdict.ok, false)
})

test('crashSign：测试名里的 "unhandled route error" 不算崩溃（历史误伤）', () => {
  assert.equal(crashSign("FAIL test/x.spec.ts > an unhandled route error is reported"), false)
})

test('crashSign：真崩溃的三种形状都认', () => {
  assert.equal(crashSign('TypeError: x is undefined'), true)
  assert.equal(crashSign("Error: Cannot find module 'y'"), true)
  assert.equal(crashSign('Unhandled promise rejection'), true)
})

test('namesOfFailures：正文提到 FAIL 不算具名红', () => {
  assert.deepEqual(namesOfFailures("  see the FAIL line above\nFAIL test/a.spec.ts > x"), ['test/a.spec.ts > x'])
})

// ── 变异目标守卫 ───────────────────────────────────────────────────

test('变异目标：本票 spec 自己不许改（删断言不算抓住）', () => {
  assert.match(mutationTargetProblem(SPEC, [SPEC]) ?? '', /本票 spec/u)
})

test('变异目标：test/ 下的任何文件不许改', () => {
  assert.match(mutationTargetProblem('test/other.spec.ts', [SPEC]) ?? '', /test\//u)
})

test('变异目标：不许用 .. 逃出 apps/sage-shell', () => {
  assert.match(mutationTargetProblem('../../AGENTS.md', [SPEC]) ?? '', /\.\./u)
})

test('变异目标：绝对路径不许', () => {
  assert.match(mutationTargetProblem('/etc/passwd', [SPEC]) ?? '', /相对路径/u)
})

test('变异目标：src 下的相对路径允许', () => {
  assert.equal(mutationTargetProblem('src/main/x.ts', [SPEC]), null)
})

test('needleCount：空 needle 记 0 次（不是无限次）', () => {
  assert.equal(needleCount('abc', ''), 0)
  assert.equal(needleCount('a-a-a', 'a'), 3)
})

// ── 总判定与退出码（LOOP 唯一消费的机器契约）──────────────────────

test('总判定：有 FAIL 时 exit 1', () => {
  const verdict = overallVerdict([{ criterion: 'x', verdict: 'FAIL', detail: '' }], { machineMutations: 1 })
  assert.equal(verdict.exitCode, 1)
  assert.equal(verdict.machinePass, false)
})

test('总判定：只有 MANUAL 时也必须 exit 1（no-machine-evidence 不计入绿到可审）', () => {
  const verdict = overallVerdict([{ criterion: '变异', verdict: 'MANUAL', detail: '' }], { machineMutations: 0 })
  assert.equal(verdict.exitCode, 1)
  assert.match(verdict.note, /no-machine-evidence/u)
})

test('总判定：全 PASS 且有机跑变异时 exit 0', () => {
  const verdict = overallVerdict([{ criterion: 'x', verdict: 'PASS', detail: '' }], { machineMutations: 2 })
  assert.equal(verdict.exitCode, 0)
  assert.equal(verdict.machinePass, true)
})

test('总判定：恒真桩对照——把 overallVerdict 换成恒返回 0 的实现，上面两条必须红', () => {
  // 这条用例证明「含 FAIL 必非 0」不是恒真断言：它同时钉住两个方向。
  const result = overallVerdict([{ criterion: 'x', verdict: 'FAIL', detail: '' }], { machineMutations: 0 })
  assert.notEqual(result.exitCode, 0)
  assert.equal(result.exitCode, 1, '必须是 1，不是任何非零值——exit 2 表示仪器跑不动，含义不同')
})

// ── 端到端：judge() 的接线 ─────────────────────────────────────────

test('judge：全绿基线（含一条被抓住的变异）给出五条 PASS 且 exit 0', () => {
  const target = `${SHELL}/src/main/x.ts`
  const result = judge(judgeInput({
    argv: ['--specs', SPEC, '--mutate', 'src/main/x.ts:::guard:::noop'],
    run: mutationRun(),
    fs: memoryFs({ files: { [`${SHELL}/${SPEC}`]: 'test', [target]: 'const guard = true' }, dirs: [SHELL] }),
  }))
  assert.equal(result.exitCode, 0, JSON.stringify(result.rows))
  assert.equal(result.rows.filter((r) => r.verdict === 'FAIL').length, 0)
  assert.ok(result.rows.length >= 5, `判据行应不少于 5 条，实际 ${result.rows.length}`)
})

test('judge：没给 --mutate 也没给 --mutation 时变异行是 FAIL，不是 MANUAL（不接受口头通过）', () => {
  const result = judge(judgeInput({ run: greenRun() }))
  const row = result.rows.find((r) => r.criterion.includes('变异'))
  assert.equal(row.verdict, 'FAIL')
  assert.equal(result.exitCode, 1)
})

test('judge：没有 --specs 时 exit 2 且给出口径', () => {
  const result = judge(judgeInput({ argv: [], run: greenRun() }))
  assert.equal(result.exitCode, 2)
  assert.ok(result.problems.some((p) => p.includes('--specs')))
})

test('judge：壳不存在时 exit 2，且与「specs 为空」的文案不同（两条 exit 2 必须可区分）', () => {
  const missingShell = judge(judgeInput({
    run: greenRun(),
    fs: memoryFs({ files: {} }),   // 什么都不存在
  }))
  const noSpecs = judge(judgeInput({ argv: [], run: greenRun() }))
  assert.equal(missingShell.exitCode, 2)
  assert.equal(noSpecs.exitCode, 2)
  assert.notEqual(missingShell.problems[0], noSpecs.problems[0])
  assert.match(missingShell.problems[0], /找不到/u)
  assert.match(noSpecs.problems[0], /--specs/u)
})

test('judge：全量套件红时 exit 1，且本票 spec 行仍是 PASS（交叉真值表）', () => {
  const result = judge(judgeInput({
    run: greenRun({
      'node scripts/test.mjs run': () => ({ code: 1, out: 'FAIL test/z.spec.ts > broke\n      Tests  1 failed | 2 passed (3)' }),
    }),
  }))
  assert.equal(rowOf(result, '本票 spec 全绿').verdict, 'PASS')
  assert.equal(rowOf(result, '全量套件').verdict, 'FAIL')
  assert.equal(result.exitCode, 1)
})

test('judge：本票 spec 红时全量行仍是 PASS（反向交叉，防两行共用读数）', () => {
  const shell = SHELL
  const result = judge(judgeInput({
    run: greenRun({
      [`node scripts/test.mjs run ${SPEC}`]: () => ({ code: 1, out: 'FAIL test/x.spec.ts > a\n      Tests  1 failed | 2 passed (3)' }),
    }),
    fs: memoryFs({ files: { [`${shell}/${SPEC}`]: 'test' }, dirs: [shell] }),
  }))
  assert.equal(rowOf(result, '本票 spec 全绿').verdict, 'FAIL')
  assert.equal(rowOf(result, '全量套件').verdict, 'PASS')
})

test('judge：只给 --mutation 自报时变异行是 MANUAL 且 exit 1（no-machine-evidence 不计入绿到可审）', () => {
  const result = judge(judgeInput({
    argv: ['--specs', SPEC, '--mutation', '手动撤掉守卫，10 条变红'],
    run: greenRun(),
  }))
  const row = result.rows.find((r) => r.criterion.includes('变异'))
  assert.equal(row.verdict, 'MANUAL')
  assert.equal(result.exitCode, 1, '自报项不计入绿到可审')
  assert.match(result.note, /no-machine-evidence/u)
})

test('judge：变异被抓住时该行 PASS', () => {
  const target = `${SHELL}/src/main/x.ts`
  const result = judge(judgeInput({
    argv: ['--specs', SPEC, '--mutate', 'src/main/x.ts:::guard:::noop'],
    // 有状态的 run：突变态下本票 spec 红，还原后复跑必须绿。恒红的假 run 会让
    // 「还原后复跑」永远失败，从而把正确实现误判成缺陷。
    run: mutationRun(),
    fs: memoryFs({ files: { [`${SHELL}/${SPEC}`]: 'test', [target]: 'const guard = true' }, dirs: [SHELL] }),
  }))
  const row = result.rows.find((r) => r.criterion.includes('变异电池'))
  assert.ok(row, '没有变异电池行')
  assert.equal(row.verdict, 'PASS', row.detail)
})

test('judge：还原失败必须留下 FAIL 行（原先静默吞掉）', () => {
  const shell = SHELL
  const target = `${shell}/src/main/x.ts`
  const fs = memoryFs({ files: { [`${shell}/${SPEC}`]: 'test', [target]: 'const guard = true' }, dirs: [shell] })
  // 让备份写不进去：rename 前把备份删掉，模拟「备份不存在」
  const sabotaged = {
    ...fs,
    writeFileSync: (p, v) => { if (p.endsWith('.judge-bak')) return; fs.writeFileSync(p, v) },
  }
  const result = judge(judgeInput({
    argv: ['--specs', SPEC, '--mutate', 'src/main/x.ts:::guard:::noop'],
    run: greenRun({
      [`node scripts/test.mjs run ${SPEC}`]: () => ({ code: 1, out: 'FAIL test/x.spec.ts > guard holds' }),
    }),
    fs: sabotaged,
  }))
  const restoreRow = result.mutationResults.find((m) => m.label.includes('还原'))
  assert.ok(restoreRow, `应当有还原失败行；实际 ${JSON.stringify(result.mutationResults)}`)
  assert.equal(restoreRow.ok, false)
})

test('judge：变异目标是本票 spec 时直接判红，不执行突变', () => {
  const shell = SHELL
  const result = judge(judgeInput({
    argv: ['--specs', SPEC, '--mutate', `${SPEC}:::x:::y`],
    run: greenRun(),
    fs: memoryFs({ files: { [`${shell}/${SPEC}`]: 'test' }, dirs: [shell] }),
  }))
  const row = result.mutationResults[0]
  assert.equal(row.ok, false)
  assert.match(row.detail, /本票 spec/u)
})

test('judge：当 .judge-bak 已存在时拒绝覆盖源文件与备份（防并发或上次异常残留被突变体覆盖）', () => {
  const shell = SHELL
  const target = `${shell}/src/main/x.ts`
  const backup = `${target}.judge-bak`
  const fs = memoryFs({
    files: {
      [`${shell}/${SPEC}`]: 'test',
      [target]: 'const guard = true',
      [backup]: 'const guard = "original-before-crash"',
    },
    dirs: [shell],
  })
  const result = judge(judgeInput({
    argv: ['--specs', SPEC, '--mutate', 'src/main/x.ts:::guard:::noop'],
    run: greenRun(),
    fs,
  }))
  const row = result.mutationResults[0]
  assert.equal(row.ok, false)
  assert.match(row.detail, /\.judge-bak 已存在/u)
  assert.equal(fs.readFileSync(backup), 'const guard = "original-before-crash"')
  assert.equal(fs.readFileSync(target), 'const guard = true')
})

// ── 默认仓根的回归守卫（ADR-0394 的原始缺陷）──────────────────────

test('defaultRepoRoot：从任意 cwd 出发都解析到真实仓根，不含机器绝对路径', () => {
  const root = defaultRepoRoot(new URL('file:///anywhere/scripts/design-loop/verify_ticket.mjs'))
  assert.equal(root, '/anywhere/')
  assert.equal(root.includes('/Users/'), false)
})

test('defaultRepoRoot：真实模块位置解析出的是本仓根（含 apps/sage-shell）', () => {
  const root = defaultRepoRoot(import.meta.url)
  assert.ok(root.endsWith('/'), `仓根应以斜杠结尾，实际 ${root}`)
  assert.equal(root.includes('/Users/lute/'), false)
})

test('realRun：向 spawnSync 传入 64 MiB maxBuffer，且 ETIMEDOUT 返回 timedOut:true 而非抛错吞掉超时判据', () => {
  let seenOptions = null
  const ok = realRun('/work', 'node', ['x.mjs'], (_cmd, _args, options) => {
    seenOptions = options
    return { status: 0, stdout: 'out', stderr: 'err', signal: null }
  })
  assert.equal(seenOptions?.maxBuffer, JUDGE_MAX_BUFFER_BYTES)
  assert.equal(JUDGE_MAX_BUFFER_BYTES, 64 * 1024 * 1024)
  assert.deepEqual(ok, { code: 0, out: 'outerr', signal: null, timedOut: false })

  const timedOut = realRun('/work', 'node', ['x.mjs'], () => ({
    status: null,
    stdout: 'partial',
    stderr: '',
    signal: 'SIGTERM',
    error: Object.assign(new Error('spawnSync ETIMEDOUT'), { code: 'ETIMEDOUT' }),
  }))
  assert.deepEqual(timedOut, { code: 2, out: 'partial', signal: 'SIGTERM', timedOut: true })

  assert.throws(
    () => realRun('/work', 'missing-bin', [], () => ({
      status: null,
      stdout: '',
      stderr: '',
      signal: null,
      error: Object.assign(new Error('spawnSync ENOENT'), { code: 'ENOENT' }),
    })),
    (error) => error?.instrument === true && /无法执行 missing-bin/u.test(error.message),
  )
})
