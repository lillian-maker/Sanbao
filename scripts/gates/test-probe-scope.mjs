/**
 * tmp 探针不得落进 vitest 的测试射程。
 *
 * ## 为什么需要这条
 *
 * `apps/sage-shell/vitest.config.ts` 的 `include` 是 `test/**\/*.spec.ts(x)`。
 * `pnpm run gate` 的 `sage-shell-quality` 项（`scripts/gate.mjs`）跑的就是全量 suite。
 * 所以任何落在 `apps/sage-shell/test/` 下的临时探针都会：
 *
 * 1. 进入全量 suite 与 gate 的计数（污染「全量 suite 读数」这个事实）；
 * 2. 在探针没有断言时仍然计为通过（`expect(` 计数为 0 也能绿）；
 * 3. 若探针写文件，还会往仓库追加产物。
 *
 * 2026-10-15 一天内同类问题复发两次（`tmp-zero-write-probe` /
 * `tmp-send-write-probe` / `tmp-canonical-root-probe` 一批，随后 `tmp-layer-probe`
 * 又一次）。两次都靠「人记得删」收场——按 `docs/pitfalls-playbook.md`，
 * 用纪律守只有机制能守住的东西本身就是一条复发故障。
 *
 * ## 判据
 *
 * 射程 = `apps/sage-shell/test/` 下**递归**匹配 `tmp-*.spec.ts` / `tmp-*.spec.tsx`
 * 的任何文件（含未跟踪文件——探针从来不会先提交再闯祸）。
 *
 * ## 分母必须恒非空（否则破坏 gate:strict）
 *
 * 射程**不是**「匹配 `tmp-*` 的那批文件」——那在健康仓里恒为空，会得到
 * `skipped=1`，而 `gate:strict`（`--require-no-skip`）据此判红。
 *
 * 射程是 `apps/sage-shell/test/` 下的**全部** `*.spec.ts(x)`。判据是「其中 0 个匹配
 * `tmp-*`」。这样每次都在真有分母的情况下报 pass（P-11 满足），且 `skipped=0`。
 *
 * 只有 `test/` 本身不存在或一个 spec 都没有时才 `skip`——那是真正的「无法核对」，
 * 此时 strict 判红是正确的。
 *
 * ## 这条门禁**不**检查什么
 *
 * 1. **探针的读写副作用**。它只拦「探针落进了测试射程」这一件事。
 * 2. **硬编码机器绝对路径**（`sage-base-path-hygiene` 的射程，且其
 *    `SAGE_BASE_PATH_FILES` 目前不含 `test/`——那是另一件事）。
 * 3. **`test/support/` 下的 `*-probe.mjs`**。那是**正式的** probe 支撑文件，
 *    不由 vitest 直接收集（`include` 只认 `*.spec.ts`），且历史上一直入库。
 *    本判据的模式 `tmp-*.spec.ts(x)` 与它们零交集。
 *
 * ## 探针该放哪
 *
 * `tmp/probes/`（已被 `.gitignore` 忽略）。代价是 `vitest` 不接受 `include`
 * 之外的路径——实测传 `../../tmp/probes/x.spec.ts` 会得到
 * `No test files found, exiting with code 1`。所以探针应当以**纯 node 脚本**
 * 运行，或显式传入 `--config` 覆盖 include，而不是指望默认配置收集它。
 */
import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'

/** 探针文件名的判据：`tmp-` 前缀 + `.spec.ts` / `.spec.tsx` 后缀。 */
export const TEST_PROBE_PATTERN = /^tmp-.*\.spec\.tsx?$/

/** 射程根（相对仓库根）。 */
export const TEST_PROBE_SCOPE = 'apps/sage-shell/test'

/**
 * 递归列出射程内的**全部** `*.spec.ts(x)`，以及与 `tmp-*` 模式匹配的那部分。
 *
 * 分母（`all`）恒非空是契约要求：见文件头的「分母必须恒非空」。
 *
 * @param {string} repoRoot
 * @returns {{all: string[], probes: string[]}} 均为仓库根相对路径，已排序
 */
export function listScopeSpecs(repoRoot) {
  const scopeRoot = join(repoRoot, TEST_PROBE_SCOPE)
  const all = []
  const probes = []
  const walk = (dir) => {
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules') continue
        walk(full)
        continue
      }
      if (!/\.spec\.tsx?$/.test(entry.name)) continue
      const rel = relative(repoRoot, full).split('\\').join('/')
      all.push(rel)
      if (TEST_PROBE_PATTERN.test(entry.name)) probes.push(rel)
    }
  }
  walk(scopeRoot)
  return { all: all.sort(), probes: probes.sort() }
}

/**
 * 兼容旧名：只返回 `tmp-*` 探针列表（测试与调用方沿用）。
 *
 * @param {string} repoRoot
 * @returns {string[]}
 */
export function listTestProbeFiles(repoRoot) {
  return listScopeSpecs(repoRoot).probes
}

/**
 * @param {{repoRoot: string, scopeSpecs?: {all: string[], probes: string[]}}} input
 *   `scopeSpecs` 可由测试注入；缺省时按射程实地扫描。
 * @returns {{passed: boolean, skipped?: boolean, violations: string[], note: string, scanned: number}}
 */
export function checkTestProbeScope({ repoRoot, scopeSpecs = null }) {
  const { all, probes } = scopeSpecs ?? listScopeSpecs(repoRoot)

  // 真正的「无法核对」：`test/` 不存在或一个 spec 都没有。此时 skip 是对的，
  // strict 判红也是对的（没有东西可核对，却声称查过，才是 P-11 要防的）。
  if (all.length === 0) {
    return {
      passed: true,
      skipped: true,
      violations: [],
      note:
        `射程 ${TEST_PROBE_SCOPE} 内一个 *.spec.ts(x) 都没有——本次**未核对任何文件**`
        + '（不是「都查过且合规」）。目录或配置若被移动，先修射程再读这条绿。',
      scanned: 0,
    }
  }

  if (probes.length === 0) {
    return {
      passed: true,
      violations: [],
      note:
        `核对 ${all.length} 个 ${TEST_PROBE_SCOPE} 下的 spec 文件；其中 0 个是 tmp-* 临时探针。`
        + '（探针请放 tmp/probes/，注意 vitest 不收集 include 之外的路径，'
        + '故探针须以纯 node 脚本运行或显式 --config 覆盖 include。）',
      scanned: all.length,
    }
  }

  return {
    passed: false,
    violations: probes.map(
      (path) => `${path}：临时探针落进了 vitest 测试射程（include=test/**/*.spec.ts(x)）——`
        + `它会进全量 suite 与 gate 计数。移到 tmp/probes/ 并从 include 外显式运行，或删除。`,
    ),
    note: `核对 ${all.length} 个 spec；其中 ${probes.length} 个是临时探针`,
    scanned: all.length,
  }
}
