/**
 * `loop-command-paths.mjs` 的反向自测。
 *
 * 重点是三类用例，缺一不可：
 * - **能说「不」**：合同里写了一个不存在的脚本路径必须判红（2026-10-23 实测的真实形态：
 *   `tools/verify_ticket.mjs` 从来不存在，脚本实际住在 `scripts/design-loop/`）。
 * - **能说「不」**：用户机器绝对路径必须判红，且报出行号（`AGENTS.md` 禁止它，
 *   但那条规则只拦代码不拦文档——本用例是它在文档面上的钉子）。
 * - **不误报**：正文里的示例、已存在的脚本、合法的 package script 都不该判红。
 *   会误报的校验很快会被当成噪声关掉，那比没有校验更坏（P-02 的同族）。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  checkLoopCommandPaths,
  extractCommandTargets,
  extractCodeFragments,
  LIVE_CONTRACT_SCOPE,
  HISTORICAL_EVIDENCE_DIRS,
} from './loop-command-paths.mjs'

/** 存在性样本：只有这两处真实存在。 */
const EXISTING_SCRIPTS = new Set([
  'scripts/design-loop/verify_ticket.mjs',
  'scripts/gate.mjs',
  'apps/sage-shell/scripts/test.mjs',
])
const PACKAGE_SCRIPTS = ['gate', 'gate:strict', 'test:gate']
const SHELL_SCRIPTS = ['test', 'typecheck', 'build']

/**
 * 跑一次校验。
 * @param {Array<{path: string, text: string}>} docs 待校验文档
 * @param {{absolutePathAllowed?: (p: string) => boolean, missingRootPkg?: boolean}} [opts]
 */
function run(docs, opts = {}) {
  return checkLoopCommandPaths({
    docs,
    scriptExists: (path) => EXISTING_SCRIPTS.has(path),
    packageScriptsFor: (scope) => {
      if (scope === '') return opts.missingRootPkg ? null : PACKAGE_SCRIPTS
      if (scope === 'apps/sage-shell') return SHELL_SCRIPTS
      return null
    },
    absolutePathAllowed: opts.absolutePathAllowed ?? (() => false),
  })
}

/** 断言红，并断言违规文本里出现了预期片段。 */
function assertRed(result, needle) {
  assert.equal(result.passed, false, '本用例要求判红，实际判绿')
  assert.ok(
    result.violations.some((v) => v.includes(needle)),
    `违规文本里没有出现「${needle}」，实际为：\n${result.violations.join('\n')}`,
  )
}

test('命令路径：存在的脚本判绿', () => {
  const result = run([
    {
      path: 'docs/design-loop/tickets/LOOP.md',
      text: '```bash\nnode scripts/design-loop/verify_ticket.mjs --ticket 001\n```\n',
    },
  ])
  assert.deepEqual(result.violations, [])
  assert.equal(result.passed, true)
})

test('命令路径：不存在的脚本判红（2026-10-23 的真实形态）', () => {
  // 复现 LOOP.md §3 的实际写法：tools/ 下从来没有这个文件
  const result = run([
    {
      path: 'docs/design-loop/tickets/LOOP.md',
      text: '```bash\nnode tools/verify_ticket.mjs --ticket 001\n```\n',
    },
  ])
  assertRed(result, 'node tools/verify_ticket.mjs')
  assertRed(result, '判者跑不起来')
})

test('命令路径：不存在的 package script 判红', () => {
  const result = run([
    {
      path: 'docs/design-loop/tickets/LOOP.md',
      text: '```bash\npnpm run gate\npnpm run does-not-exist\n```\n',
    },
  ])
  assertRed(result, 'does-not-exist')
  // 存在的那个不该被报
  assert.ok(!result.violations.some((v) => v.includes('gate ——')))
})

test('命令路径：用户机器绝对路径判红，并报行号', () => {
  const result = run([
    {
      path: 'docs/design-loop/tickets/LOOP.md',
      text: '# t\n\n施工位：/Users/lute/.qoder/worktrees/x/Sage\n',
    },
  ])
  assertRed(result, '/Users/lute/')
  assertRed(result, 'LOOP.md:3')
})

test('命令路径：绝对路径可被显式放行（故意验证绝对路径的 fixture 文档）', () => {
  const result = run(
    [{ path: 'docs/fixtures/abs-path.md', text: '预期判红样本：/Users/lute/x\n' }],
    { absolutePathAllowed: (p) => p.startsWith('docs/fixtures/') },
  )
  assert.equal(result.passed, true)
})

test('命令路径：空射程判红（收集器失效必须说话）', () => {
  const result = run([])
  assertRed(result, '真空绿')
})

test('命令路径：取不到 package.json scripts 判红，而不是静默通过', () => {
  const result = run(
    [{ path: 'LOOP.md', text: '```bash\npnpm run gate\n```\n' }],
    { missingRootPkg: true },
  )
  assertRed(result, '无法核对')
})

test('命令路径：`cd <子包> && node scripts/x.mjs` 按子包解析，不误报', () => {
  // 这正是 verify_ticket.mjs 的真实形态：它以 apps/sage-shell 为 cwd 跑 node scripts/test.mjs
  const result = run([
    {
      path: 'LOOP.md',
      text: '```bash\ncd apps/sage-shell && node scripts/test.mjs run\n```\n',
    },
  ])
  assert.deepEqual(result.violations, [], '子包相对路径被判红 = 误报，会让人把整项关掉')
})

test('命令路径：子包内不存在的脚本仍然判红，且报出解析后的路径', () => {
  const result = run([
    {
      path: 'LOOP.md',
      text: '```bash\ncd apps/sage-shell && node scripts/nope.mjs run\n```\n',
    },
  ])
  assertRed(result, 'apps/sage-shell/scripts/nope.mjs')
})

test('命令路径：子包内的 package script 查子包，不查根', () => {
  const result = run([
    {
      path: 'LOOP.md',
      text: '```bash\ncd apps/sage-shell && pnpm run typecheck\n```\n',
    },
  ])
  assert.deepEqual(result.violations, [])
})

test('命令路径：行内代码里的命令也检查，正文普通文字不检查', () => {
  const result = run([
    {
      path: 'LOOP.md',
      text: '跑 `node scripts/nope.mjs` 即可；而正文里提到 node tools/x.mjs 不算命令。\n',
    },
  ])
  assertRed(result, 'scripts/nope.mjs')
  // 正文（非代码片段）里的提及不报
  assert.ok(!result.violations.some((v) => v.includes('tools/x.mjs')))
})

test('抽取：能取出 node 路径与 package script，且跳过安装类动词', () => {
  const { cwd, scriptPaths, packageScripts } = extractCommandTargets(
    'pnpm install && node scripts/a.mjs --x && pnpm run gate:strict',
  )
  assert.equal(cwd, '', '没有 cd 时 cwd 为空')
  assert.deepEqual(scriptPaths, ['scripts/a.mjs'])
  assert.ok(packageScripts.includes('gate:strict'))
  assert.ok(!packageScripts.includes('install'), 'install 不是要跑的脚本')
})

test('抽取：cd 目标成为 cwd；绝对 cd 不当作仓内 cwd', () => {
  assert.equal(extractCommandTargets('cd apps/sage-shell && node scripts/test.mjs run').cwd, 'apps/sage-shell')
  assert.equal(extractCommandTargets('cd /Users/lute/x && node a.mjs').cwd, '')
})

test('抽取：围栏代码块与行内代码都被收集', () => {
  const fragments = extractCodeFragments('```\nnode a.mjs\n```\n以及 `node b.mjs`\n')
  const joined = fragments.join('\n')
  assert.ok(joined.includes('node a.mjs'))
  assert.ok(joined.includes('node b.mjs'))
})

test('射程：LIVE_CONTRACT_SCOPE 只含活合同，不含历史证据目录', () => {
  // 本项的价值取决于射程。放开到全仓时误报率 21.6%（794/1060 篇），
  // 而抽样后绝大部分是历史实施计划里的「当时怎么跑」——那是事实记录，不是待执行的命令。
  assert.ok(LIVE_CONTRACT_SCOPE.length > 0, '射程不能为空，否则本项会真空绿')
  for (const p of LIVE_CONTRACT_SCOPE) {
    for (const hist of HISTORICAL_EVIDENCE_DIRS) {
      assert.ok(!p.startsWith(hist), `活合同射程里混进了历史证据目录：${p}（${hist}）`)
    }
  }
})

test('射程：LOOP.md 在射程内（否则这个门禁不解决它存在的理由）', () => {
  assert.ok(
    LIVE_CONTRACT_SCOPE.includes('docs/design-loop/tickets/LOOP.md'),
    'LOOP.md 是判者的执行合同，必须在射程内',
  )
})
