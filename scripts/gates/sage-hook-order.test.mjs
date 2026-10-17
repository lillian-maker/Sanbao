import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { nodeCommand } from '../lib/real-node.mjs'
import { checkSageHookOrder, parseSummary, readHookOrderScript } from './sage-hook-order.mjs'

const repoRoot = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..')
const scriptRel = 'apps/sage-shell/scripts/check-hook-order.mjs'

const GREEN_COMPONENT = `import { useState } from 'react'
export function Good() {
  const [value] = useState(0)
  if (value > 0) return null
  return <div>{value}</div>
}
`

const RED_COMPONENT = `import { useState } from 'react'
export function Bad() {
  if (Math.random() > 1) return null
  const [value] = useState(0)
  return <div>{value}</div>
}
`

/** 注入式运行器：让脚本扫描临时目录（argv[2]），不触碰 tracked sources。经 real-node
 *  起子进程——pnpm 下 process.execPath 是宿主 Electron（ADR-0040）。 */
function runAgainst(scanDir) {
  const { command, env } = nodeCommand()
  return spawnSync(command, [join(repoRoot, scriptRel), scanDir], {
    cwd: join(repoRoot, 'apps', 'sage-shell'),
    encoding: 'utf8',
    timeout: 120000,
    env,
  })
}

function freshFixture(componentText) {
  const dir = mkdtempSync(join(tmpdir(), 'sage-hook-order-'))
  const src = join(dir, 'src')
  mkdirSync(src, { recursive: true })
  writeFileSync(join(src, 'fixture.tsx'), componentText, 'utf8')
  return dir
}

test('parseSummary reads the contract line and rejects drift', () => {
  assert.deepEqual(
    parseSummary('noise\ncheck-hook-order: 84 components scanned in 57 files; 0 violation(s)\n'),
    { components: 84, files: 57, violations: 0 },
  )
  assert.equal(parseSummary('check-hook-order: 84 components'), undefined)
  assert.equal(parseSummary(''), undefined)
})

test('injected violation makes the script exit 1 and names the hook line (red)', () => {
  const dir = freshFixture(RED_COMPONENT)
  try {
    const result = runAgainst(dir)
    assert.equal(result.status, 1, result.stdout + result.stderr)
    const summary = parseSummary(result.stdout)
    assert.notEqual(summary, undefined)
    assert.equal(summary?.violations, 1)
    assert.equal(summary?.components, 1)
    assert.match(result.stdout, /Bad: useState\(\) after component-level return/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the same fixture without the violation exits 0 (green)', () => {
  const dir = freshFixture(GREEN_COMPONENT)
  try {
    const result = runAgainst(dir)
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.deepEqual(parseSummary(result.stdout), { components: 1, files: 1, violations: 0 })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the gate is red when the script reports violations, green on the real tree', () => {
  // 注入式运行器：把 check-hook-order 的扫描结果替换为「有违规」，gate 本身必须红。
  const injectedRed = checkSageHookOrder({
    repoRoot,
    run: () => ({ status: 1, stdout: 'check-hook-order: 84 components scanned in 57 files; 2 violation(s)\n', stderr: '' }),
  })
  assert.equal(injectedRed.passed, false)
  assert.ok(injectedRed.violations.some((violation) => violation.includes('报告违规')))

  // 退出码与总结行矛盾（退出 0 却报违规）也是红：读数不可信即判红（P-02）。
  const contradictory = checkSageHookOrder({
    repoRoot,
    run: () => ({ status: 0, stdout: 'check-hook-order: 84 components scanned in 57 files; 2 violation(s)\n', stderr: '' }),
  })
  assert.equal(contradictory.passed, false)
  assert.ok(contradictory.violations.some((violation) => violation.includes('退出码与读数矛盾')))

  // 射程为空（0 文件 / 0 组件）判红：没量到 ≠ 通过（P-02）。
  const empty = checkSageHookOrder({
    repoRoot,
    run: () => ({ status: 0, stdout: 'check-hook-order: 0 components scanned in 0 files; 0 violation(s)\n', stderr: '' }),
  })
  assert.equal(empty.passed, false)
  assert.ok(empty.violations.some((violation) => violation.includes('射程为空')))

  // 总结行格式漂移判红：读不出 ≠ 读到零（P-02）。
  const unreadable = checkSageHookOrder({
    repoRoot,
    run: () => ({ status: 0, stdout: 'something else entirely\n', stderr: '' }),
  })
  assert.equal(unreadable.passed, false)
  assert.ok(unreadable.violations.some((violation) => violation.includes('总结行缺失')))

  // 真实工作树当前绿（P1-T22 修复后的现状）。
  const real = checkSageHookOrder({ repoRoot })
  assert.deepEqual(real, { passed: true, violations: [] })
})

test('the script keeps its executable contract (scan root + typescript resolution)', () => {
  const text = readHookOrderScript(repoRoot)
  // argv[2] 覆盖扫描根：自测能注入 fixture 而不触碰 tracked sources。
  assert.match(text, /process\.argv\[2\]/u)
  // typescript 从脚本自身位置解析：gate（仓库根）与直接运行同结果。
  assert.match(text, /createRequire\(import\.meta\.url\)/u)
})
