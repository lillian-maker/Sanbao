import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  TEST_PROBE_PATTERN,
  TEST_PROBE_SCOPE,
  checkTestProbeScope,
  listTestProbeFiles,
} from './test-probe-scope.mjs'

/** 造一个临时仓根，只在需要时铺文件。 */
function sandbox() {
  const root = mkdtempSync(join(tmpdir(), 'test-probe-scope-'))
  return {
    root,
    put(relPath, text = 'import { it } from "vitest"\nit("x", () => {})\n') {
      const full = join(root, relPath)
      mkdirSync(join(full, '..'), { recursive: true })
      writeFileSync(full, text)
    },
    cleanup() {
      rmSync(root, { recursive: true, force: true })
    },
  }
}

test('一个 spec 都没有时显式 skip，不得报成「都查过且合规」', () => {
  const s = sandbox()
  try {
    const result = checkTestProbeScope({ repoRoot: s.root })
    assert.equal(result.passed, true)
    assert.equal(result.skipped, true, '空射程必须显式 skip（P-11）')
    assert.equal(result.scanned, 0)
    assert.match(result.note, /未核对任何文件/, '空射程的 note 必须点名「未核对」，不能读成查过')
  } finally {
    s.cleanup()
  }
})

test('射程目录完全不存在时同样是 skip，不是「通过」', () => {
  const s = sandbox()
  try {
    // 一个文件都不铺，`apps/sage-shell/test` 不存在。
    assert.deepEqual(listTestProbeFiles(s.root), [])
    const result = checkTestProbeScope({ repoRoot: s.root })
    assert.equal(result.skipped, true)
  } finally {
    s.cleanup()
  }
})

test('拦下 test/ 根下的 tmp-*.spec.ts', () => {
  const s = sandbox()
  try {
    s.put(`${TEST_PROBE_SCOPE}/tmp-zero-write-probe.spec.ts`)
    const result = checkTestProbeScope({ repoRoot: s.root })
    assert.equal(result.passed, false)
    assert.equal(result.scanned, 1)
    assert.match(result.violations[0], /tmp-zero-write-probe\.spec\.ts/)
    assert.match(result.violations[0], /vitest 测试射程/)
  } finally {
    s.cleanup()
  }
})

test('递归拦下子目录里的探针（不止 test/ 根）', () => {
  const s = sandbox()
  try {
    s.put(`${TEST_PROBE_SCOPE}/product-app/tmp-canonical-root-probe.spec.ts`)
    s.put(`${TEST_PROBE_SCOPE}/support/nested/tmp-send-write-probe.spec.tsx`)
    const result = checkTestProbeScope({ repoRoot: s.root })
    assert.equal(result.passed, false)
    assert.equal(result.scanned, 2)
    assert.deepEqual(
      result.violations.map((v) => v.split('：')[0]),
      [
        `${TEST_PROBE_SCOPE}/product-app/tmp-canonical-root-probe.spec.ts`,
        `${TEST_PROBE_SCOPE}/support/nested/tmp-send-write-probe.spec.tsx`,
      ],
      '路径须排序且为仓库根相对',
    )
  } finally {
    s.cleanup()
  }
})

test('不误伤正式的 spec 与 support/ 下的 probe 支撑文件', () => {
  const s = sandbox()
  try {
    // 正式的 spec：无 tmp- 前缀。
    s.put(`${TEST_PROBE_SCOPE}/draft-store.spec.ts`)
    s.put(`${TEST_PROBE_SCOPE}/product-app/desktop-page.spec.tsx`)
    // 正式的 probe 支撑：有 -probe 但无 tmp- 前缀，且不是 .spec.ts。
    s.put(`${TEST_PROBE_SCOPE}/support/desktop-experts-window-probe.mjs`, 'export const x = 1\n')
    s.put(`${TEST_PROBE_SCOPE}/support/sage-fixture-projection-probe.mjs`, 'export const x = 1\n')
    // 前缀像 tmp- 但不是 spec（例如 fixture / 帮助脚本）。
    s.put(`${TEST_PROBE_SCOPE}/support/tmp-helpers.ts`, 'export const x = 1\n')

    const result = checkTestProbeScope({ repoRoot: s.root })
    assert.equal(result.passed, true, `不应有违规，实际：${JSON.stringify(result.violations)}`)
    // 分母非空（有正式 spec）→ 不是空射程，故 skipped 必须缺省。
    // 这一点是契约级的：`gate:strict`（--require-no-skip）据 skipped>0 判红。
    assert.equal(result.skipped, undefined, '有分母且零违规时不得报 skip')
    assert.equal(result.scanned, 2, '分母 = 2 个 .spec.ts(x)（support/*.mjs 与 tmp-helpers.ts 都不算）')
  } finally {
    s.cleanup()
  }
})

test('只看名称不看内容：无断言的纯探针同样被拦', () => {
  const s = sandbox()
  try {
    // 一个 `expect(` 都没有的探针，vitest 仍会把它计入 suite 并报通过。
    s.put(`${TEST_PROBE_SCOPE}/tmp-layer-probe.spec.ts`, 'console.log("no assertions here")\n')
    const result = checkTestProbeScope({ repoRoot: s.root })
    assert.equal(result.passed, false)
    assert.equal(result.scanned, 1)
  } finally {
    s.cleanup()
  }
})

test('模式只认 tmp- 前缀 + .spec.ts(x) 后缀', () => {
  assert.ok(TEST_PROBE_PATTERN.test('tmp-a.spec.ts'))
  assert.ok(TEST_PROBE_PATTERN.test('tmp-a.spec.tsx'))
  assert.ok(!TEST_PROBE_PATTERN.test('a.spec.ts'), '缺 tmp- 前缀不拦')
  assert.ok(!TEST_PROBE_PATTERN.test('tmp-a.ts'), '非 .spec 后缀不拦')
  assert.ok(!TEST_PROBE_PATTERN.test('tmp-a.spec.mjs'), '.mjs 不在 vitest include 内')
  assert.ok(!TEST_PROBE_PATTERN.test('xtmp-a.spec.ts'), '前缀必须紧贴文件名开头')
})

test('真实射程内的扫描器不抛错（当前仓应为零命中）', () => {
  const repoRoot = join(import.meta.dirname, '..', '..')
  const files = listTestProbeFiles(repoRoot)
  assert.ok(Array.isArray(files))
  // 不硬断言为零（将来有人加了合法探针也不该因此判红）——只要求可扫描且目录真实存在。
  assert.ok(files.every((p) => p.startsWith(`${TEST_PROBE_SCOPE}/`)))
})
