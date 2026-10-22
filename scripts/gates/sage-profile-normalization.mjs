/**
 * 安装后归一化必须只有一个实现，且每一条安装路径都必须执行它。
 *
 * ## 为什么需要这条
 *
 * 2026-10-22 修掉了一个**第四次复发**的故障：开发根（`materialize`）与打包根产出的
 * `node_modules` 字节不同 → `artifactSetDigest` 不同（`3520888f` vs `0a9a6e47`）→
 * `runtimeDescriptorDigest` 不同（`e2244f57` vs `c963bc16`）→ 发布的兼容矩阵钉的是
 * 打包根那一半 → 开发根 `POST /.sage/session/send` 恒答 `matrix-pair-not-found`。
 *
 * 四次的提交记录（`77c41ff1` → `492591cb` → `672c7099` → `754d061d`）显示同一形态：
 * 每次重发布把 pinned pair 在两个根之间搬一次，下一次依赖代变化又把另一个根弄坏。
 * 根因不是某一次搬错了，而是**归一化有两份实现、只在一侧执行**。
 *
 * ## 判据
 *
 * 1. **单一定义**：`projectKnownPlatformNativePayloads` / `removeExactPnpmInstallerArtifacts` /
 *    `normalizeInstalledProfile` 的 `function` 定义在射程内只允许出现在
 *    `apps/sage-shell/src/profile/installed-profile-normalization.ts`。任何别处再写一份即判红。
 * 2. **打包侧只引用不实现**：`packaging-sage/scripts/` 下不得存在旧的
 *    `native-projection.mjs` / `pnpm-install-artifacts.mjs`，也不得定义这些符号。
 * 3. **事务内执行**：`materialize.ts` 的 `materializeProfile` 必须在
 *    `await (input.install ?? defaultInstall)(stage)` 之后调用一次 `normalizeInstalledProfile(`，
 *    且**不得**只在 `defaultInstall` 内调用——打包链传自定义 `install`，那个分支根本不会跑。
 * 4. **射程非空**：找不到源文件、或一个符号都没找到，一律判红。空射程报 pass 会让这条
 *    检查在文件被改名后静默失效（P-11）。
 *
 * ## 这条检查**不**检查什么
 *
 * 它证明「只有一份实现，且两条安装路径都会执行它」。它**不**证明两次真实 install 产出的
 * 字节相等——那需要实际跑 `pnpm install`（实测单次物化 5-10 秒起，冷 store 更久），
 * 不进 pre-commit 门禁。字节层面的比对放在两个已经算过 `artifactSetDigest` 的地方
 * （`materializeProfile` 出证之后、`produce-inputs` 物化之后），增量≈0。
 *
 * 因此这条检查拦得住「两路径再次分家」「归一化退回 defaultInstall」「打包侧绕过共享实现」，
 * 拦不住「装配输入变了但没重发布」——后者由上述两处字节比对承担。
 */

/** 归一化三个符号的唯一定义位置。 */
export const NORMALIZATION_HOME = 'apps/sage-shell/src/profile/installed-profile-normalization.ts'

/** 归一化导出的符号名。 */
export const NORMALIZATION_SYMBOLS = Object.freeze([
  'projectKnownPlatformNativePayloads',
  'removeExactPnpmInstallerArtifacts',
  'normalizeInstalledProfile',
])

/** 已被合并进共享模块、不得再出现的旧打包侧文件。 */
export const RETIRED_PACKAGING_FILES = Object.freeze([
  'packaging-sage/scripts/native-projection.mjs',
  'packaging-sage/scripts/pnpm-install-artifacts.mjs',
])

/** 扫描射程（仓库根相对目录）。 */
export const NORMALIZATION_SCAN_ROOTS = Object.freeze([
  'apps/sage-shell/src',
  'packaging-sage/scripts',
  'packaging-sage/tests',
  'scripts',
])

/** 事务内必须出现归一化调用的文件。 */
export const MATERIALIZE_FILE = 'apps/sage-shell/src/profile/materialize.ts'

const SOURCE_SUFFIX = /\.(?:ts|tsx|mjs|js)$/u

/**
 * @param {{readFile: (path: string) => string | null, listFiles: () => readonly string[]}} input
 *   `listFiles` 返回仓库根相对路径；`readFile` 读不到时返回 null。
 * @returns {{status: string, expected: number, discovered: number, checked: number,
 *   skipped: number, failed: number, typedSkips: unknown[], reason: string, violations: string[]}}
 */
export function checkProfileNormalizationSingleSource({ readFile, listFiles }) {
  const violations = []
  const files = [...listFiles()].filter((path) => SOURCE_SUFFIX.test(path)).sort()

  // Scope must be non-empty: a renamed or moved tree must not read as "compliant".
  if (files.length === 0) {
    return result(0, 1, 'normalization scan scope is empty; the check cannot see any source', [
      'the scanned source roots produced no files — refusing to report a pass over an empty scope',
    ])
  }

  const homeText = readFile(NORMALIZATION_HOME)
  if (homeText === null) {
    return result(0, 1, `the single home is missing: ${NORMALIZATION_HOME}`, [
      `${NORMALIZATION_HOME} must exist and define the normalizations`,
    ])
  }

  // 1. The home must actually define every symbol.
  for (const symbol of NORMALIZATION_SYMBOLS) {
    if (!definesFunction(homeText, symbol)) {
      violations.push(`${NORMALIZATION_HOME} does not define ${symbol}`)
    }
  }

  // 2. No other file may define them.
  let checked = 0
  for (const path of files) {
    if (path === NORMALIZATION_HOME) continue
    const text = readFile(path)
    if (text === null) continue
    checked += 1
    for (const symbol of NORMALIZATION_SYMBOLS) {
      if (definesFunction(text, symbol)) {
        violations.push(`${path} defines ${symbol}; the normalization must have exactly one home (${NORMALIZATION_HOME})`)
      }
    }
  }

  // 3. The retired packaging-side copies must be gone.
  for (const path of RETIRED_PACKAGING_FILES) {
    if (readFile(path) !== null) {
      violations.push(`${path} still exists; it was merged into ${NORMALIZATION_HOME}`)
    }
  }

  // 4. The transaction must normalize, and must not leave it to defaultInstall alone.
  const materializeText = readFile(MATERIALIZE_FILE)
  if (materializeText === null) {
    violations.push(`${MATERIALIZE_FILE} cannot be read, so the in-transaction call cannot be verified`)
  } else {
    const installCall = materializeText.indexOf('await (input.install ?? defaultInstall)(stage)')
    const normalizeCall = materializeText.indexOf('normalizeInstalledProfile(join(stage, \'node_modules\'))')
    if (installCall < 0) {
      violations.push(`${MATERIALIZE_FILE} no longer calls the install hook with the known shape`)
    } else if (normalizeCall < 0) {
      violations.push(`${MATERIALIZE_FILE} must normalize inside the transaction (after the install hook)`)
    } else if (normalizeCall < installCall) {
      violations.push(`${MATERIALIZE_FILE} normalizes before the install hook runs, so an install would undo it`)
    }
  }

  const failed = violations.length
  return result(
    checked,
    failed,
    failed === 0
      ? `${files.length} source files scanned; the normalizations have exactly one home and the transaction applies them`
      : `${failed} violation(s) in the profile normalization contract`,
    violations,
  )
}

function definesFunction(text, symbol) {
  // Match a declaration, not a call or an import: `function name(`, `export function name(`,
  // `const name = (` / `const name = function` / `export const name =`.
  const escaped = symbol.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
  const declaration = new RegExp(
    `(?:^|[\\s;{}])(?:export\\s+)?(?:async\\s+)?function\\s+${escaped}\\s*\\(`,
    'u',
  )
  const binding = new RegExp(
    `(?:^|[\\s;{}])(?:export\\s+)?const\\s+${escaped}\\s*(?::[^=]+)?=\\s*(?:async\\s*)?(?:\\(|function)`,
    'u',
  )
  return declaration.test(text) || binding.test(text)
}

/**
 * Build a gate result. The contract requires `expected === checked + skipped + failed`; this
 * check never skips, so `expected` is derived rather than passed in — passing it separately is
 * how the two readings drift apart.
 */
function result(checked, failed, reason, violations) {
  const expected = checked + failed
  return {
    status: failed > 0 ? 'fail' : 'pass',
    expected,
    discovered: expected,
    checked,
    skipped: 0,
    failed,
    typedSkips: [],
    reason,
    violations,
  }
}
