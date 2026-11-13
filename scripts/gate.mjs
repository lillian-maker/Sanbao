#!/usr/bin/env node
/**
 * Sage 门禁入口。退出码即契约（ADR-0014）：
 *   0 = 全部校验通过
 *   1 = 存在失败校验
 *   2 = 用法错误
 *
 * 用法：node scripts/gate.mjs [--scope sage] [--mode quick|full] [--list] [--json] [--require-no-skip]
 *   quick（默认）提交前使用；full 推送前使用（含变更包 typecheck/test，二期接入 git 钩子后启用）。
 *
 * `--require-no-skip` 是**发布前那一次运行**用的开关，两种语义分开说清：
 *   · 日常开发（不加开关）：skip 是宽容的第三态——「射程为空 / 环境读不到」不判红，
 *     否则断网环境里门禁直接不可用；但汇总行会独立成句地点名「未核对 N 项（不是通过）」，
 *     读的人不会把它与「都核对了」混同（P-17 / ADR-0075）。
 *   · 发布前 / 想拿严格结论时（`pnpm run gate:strict`）：skip 一律计为非零退出——
 *     「有一项没核对」不允许被写成「发布面合格」（P-17 的聚合层收口，ADR-0148）。
 */
import { existsSync, lstatSync, readFileSync, readlinkSync, readdirSync, rmSync, statSync } from 'node:fs'
import { execFileSync, execSync } from 'node:child_process'

import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkAdrIndex, checkAdrNoteLinks, checkGitignoreWhitelist, checkPinConsistency } from './gates/checks.mjs'
import { checkSageShellPin } from './gates/sage-shell-pin.mjs'
import { checkSageReleaseWorktreeClean } from './gates/sage-release-worktree-clean.mjs'
import { checkSageReleaseEvidence } from './gates/sage-release-evidence.mjs'
import { checkSageProductBoundary, collectSageProductBoundaryFiles } from './gates/sage-product-boundary.mjs'
import { checkSageAppServiceImportFirewall, collectSageAppServiceFiles } from './gates/sage-appservice-import-firewall.mjs'
import { checkSageRouteAuthority } from './gates/sage-route-authority.mjs'
import { checkSageHookOrder } from './gates/sage-hook-order.mjs'
import { checkPolicyGrantReconcile } from './gates/sage-policy-grant-reconcile.mjs'
import { MATRIX_REL_PATH as SAGE_SANBAO_MATRIX_PATH, checkMatrixFile as checkSageSanbaoStateMatrix } from './gates/sage-sanbao-state-matrix.mjs'
import { TAXONOMY_REL_PATH as SAGE_PROGRESS_TAXONOMY_PATH, validateTaxonomy as checkSageProgressTaxonomy } from './gates/sage-progress-taxonomy.mjs'
import {
  SAGE_PACKAGING_PURE_TEST_COUNT,
  checkSagePackagingContractManifest,
} from './gates/sage-packaging-contracts.mjs'
import { checkSageDataIsolation, collectSageDataIsolationFiles } from './gates/sage-data-isolation.mjs'
import { checkSageBasePathHygiene, collectSageBasePathFiles } from './gates/sage-base-path-hygiene.mjs'
import { ACTIVE_OBSERVER_FILES, checkProbeObserverReachability, collectProbeObserverSources } from './gates/probe-observer-reachability.mjs'
import { checkTestProbeScope } from './gates/test-probe-scope.mjs'
import {
  NORMALIZATION_SCAN_ROOTS,
  checkProfileNormalizationSingleSource,
} from './gates/sage-profile-normalization.mjs'
import { buildOutputRoot, packageScriptOrder } from './gates/dependency-reproducibility.mjs'
import { checkProfileBundleSync, checkProfileFilesSync, checkProfileMetadata } from './gates/sync-profile.mjs'
import { createFileSource, listPackageTree } from './gates/package-files-coverage.mjs'

import { checkServiceConsumption, collectConsumptionFiles } from './gates/service-consumption.mjs'
import { buildExpectedSet, readProfileManifest, summarizeTarget } from './gates/profile-coverage.mjs'

import { assertRemediationDeclared, computeNotCovered, isCheckActive, renderGateSummary, runGateChecks } from './gates/gate-result.mjs'
import { cleanupStaleAttestationDirs } from './gates/attestation-temp-janitor.mjs'
import { appResourcesRoot } from './lib/app-resources.mjs'

import { identical as snapshotIdentical, snapshotRepo } from './lib/repo-snapshot.mjs'

import {
  LEDGER_REL_PATH,
  checkAdrAgentRecords,
  readBaselineLedger,
} from './gates/adr-agent-records.mjs'

import { checkSageIdleRender } from './gates/sage-idle-render.mjs'

import { checkNodeInterpreter } from './gates/node-interpreter.mjs'

import { checkFigmaSurfaceAlignment } from './gates/figma-surface-alignment.mjs'
import {
  checkPitfallsPlaybook,
  PLAYBOOK_BACKLINK_PATHS,
  PLAYBOOK_REL_PATH,
} from './gates/pitfalls-playbook.mjs'
import { checkDocsLinkIntegrity } from './gates/docs-links.mjs'
import { checkManualStorageClaims } from './gates/sage-manual-storage-claims.mjs'
import { checkExpertRegistryAndBundles } from './gates/expert-registry-bundles.mjs'
import { checkLoopCommandPaths, LIVE_CONTRACT_SCOPE } from './gates/loop-command-paths.mjs'

import { selectAnchorTargets } from './gates/patch-anchor-scope.mjs'
import {
  ANCHOR_MANIFEST_FILENAME,
  extractModuleCss,
  judgeDeclaredAnchors,
  parseAnchorManifest,
} from './gates/plugin-ui-anchor-drift.mjs'

import { describeTestRunFailure, runScript } from './lib/run-script.mjs'
import { nodeCommand } from './lib/real-node.mjs'
import { collectManagedManifests } from './gates/package-collect.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const MODES = ['quick', 'full']
// legacy scope 已随 Tier E 退役：注册表只剩 Sage BASE allowlist，`--scope legacy`
// 落入「未知 scope」拒绝路径，不再静默回落或保留历史门禁。
const SCOPES = ['sage']

/** 不参与包身份校验的目录（无 package.json 或属外部依赖）。 */
const SCAN_SKIP = new Set(['node_modules', 'vendor', '.git', 'packaging', 'docs', '.scratch'])

/**
 * 会教用户授权 TCC 的出货面。清单本身也是判据：新增一处指引而没登记进来，
 * 等于新增一处「写错了也没人说」的地方（2026-09-13 实测：README 改对后，
 * 另外五处仍写着「自动化」，其中包括安装器最后一行提示）。
 */
const TCC_GUIDANCE_SURFACES = [
  'packaging/assemble.sh',
  'packaging/installer/install.sh',
  'packaging/installer/pkg-postinstall.sh',
  'packaging/INSTALL-CARD.md',
  'packaging/INSTALL-GUIDE.md',
  'packaging/README.md',
  'README.md',
]

/** 校验项注册表：新增校验在此登记，name 会出现在 --list 输出中。 */
const CHECKS = [
  {
    name: 'gate-result-selftest',
    remediation:
      '跑 node --test scripts/gates/gate-result.test.mjs；canonical/legacy 混用、计数不守恒、空射程 pass、throw 或 strict skip 任一反例都必须判红（ADR-0094）',
    run() {
      return runNodeTestFile('scripts/gates/gate-result.test.mjs', '统一 gate result schema 的反向自测失败')
    },
  },
  {
    name: 'sage-gate-scope-selftest',
    remediation:
      '跑 Sage scope 与 CI workflow 自测；裸 CLI 必须默认 Sage，Sage allowlist / CI 必须显式保持 Sage，CI 不得进入 legacy package，legacy scope 已退役必须被拒绝。',
    run() {
      // 见证类用例必须显式抬高预算（P-21：环境读数不得当成代码缺陷）。strict 见证用例
      // 会把 `--mode full` 的完整 gate 作为真实子进程跑一遍，实测空闲约 197s、高载超 120s；
      // 与 repo-attest-selftest 同一先例，取 20 分钟保证用例自己的判词先于墙钟出现。
      return runNodeTestFiles(
        ['scripts/gate-scope.test.mjs', 'scripts/gates/ci-workflow.test.mjs'],
        'Sage 门禁射程与 CI workflow 自测失败',
        20 * 60 * 1000,
      )
    },
  },
  {
    name: 'pin-consistency',
    remediation: '更新 vendor/dsh-desktop.pin 的 harness-submodule 为实际 HEAD（ADR-0008）',
    run() {
      return checkPinConsistency({
        pinText: readIfExists(join(repoRoot, 'vendor', 'dsh-desktop.pin')),
        submoduleSha: submoduleHead() ?? '<未初始化>',
      })
    },
  },
  {
    name: 'sage-release-worktree-clean',
    strictOnly: true,
    remediation:
      '按发布计划 B0 核对并提交 apps/sage-shell 的 tracked/untracked 文件；不得用 ignore、reset 或 clean 换取干净读数。',
    run() {
      return checkSageReleaseWorktreeClean(repoRoot)
    },
  },
  {
    name: 'sage-release-worktree-clean-selftest',
    remediation:
      '跑 node --test scripts/gates/sage-release-worktree-clean.test.mjs；未跟踪源码、暂存修改、未暂存修改与缺 Git/Sage 输入必须判红。',
    run() {
      return runNodeTestFile('scripts/gates/sage-release-worktree-clean.test.mjs', '发布工作树判据的反向自测失败')
    },
  },
  {
    name: 'sage-release-evidence',
    remediation:
      '通过 B1-5 真实验收后运行 promote-evidence.mjs 并纳入 current-release-manifest 与全部证据文件；缺输入必须保持失败，不得手工伪造 manifest。',
    run() {
      return checkSageReleaseEvidence(repoRoot)
    },
  },
  {
    name: 'sage-release-evidence-selftest',
    remediation:
      '跑 node --test scripts/gates/sage-release-evidence.test.mjs；缺 manifest、缺文件、hash/tree/source 漂移、非祖先、未跟踪与路径越界必须判红。',
    run() {
      return runNodeTestFile('scripts/gates/sage-release-evidence.test.mjs', '发布证据链门禁反向自测失败')
    },
  },
  {
    name: 'sage-shell-quality',
    remediation:
      '在 apps/sage-shell 依次修复 typecheck、build、test；本项只验证 Sage 壳。',
    run() {
      return runSageShellQuality()
    },
  },
  {
    name: 'sage-idle-render',
    // full-only: the measurement needs a real window left alone for 60 s. That is not the shape of
    // a pre-commit gate (P-04), so quick mode answers a typed skip with its reason visible.
    modes: ['full'],
    remediation:
      '跑 node apps/sage-shell/test/support/idle-render-probe.mjs <evidence-dir> <cdp-port> --seconds 60。'
      + '判据只有一条：空闲 60 秒内产品自己发起的 requestAnimationFrame 必须 ≤ 2 次。红了先看读数里的 '
      + '`productFrameStacks`——它点名前 5 个发起帧的调用栈，那就是轮询的落点。'
      + '常见三类：① setInterval/setTimeout 递归里调 rAF；② CSS 动画或 transition 未在空闲时停（animation-play-state）；'
      + '③ 组件用 rAF 自驱状态更新（时钟、进度条、光标闪烁）。'
      + '`styleDelta`/`layoutDelta`/`taskDeltaMs` 只报告不判红：实测 60 秒四轮里 style 读数为 0/92/85/122，'
      + 'productFrames 全为 0，说明这些写入被浏览器合并、没有排帧，把它们设成阈值会让门禁在正确的产品上判红。'
      + '不要为了让本项变绿去调 maxIdleFrames——「空闲无一帧」是不变量，不是可协商的性能目标。',
    run() {
      return checkSageIdleRender({ repoRoot })
    },
  },
  {
    name: 'sage-shell-pin',
    remediation: '把 apps/sage-shell 与 seed 两侧的 @deepseek-ai/* 对齐到同一精确版本；Sage Host IPC lifecycle protocol 独立固定为 v4；FD3/FD4 的六个 framing 常量冻结为既定值——上游 0.2.0 起已删除 wire 参照，改值或改写法须显式同步门禁表与 ADR-0192（ADR-0139 / ADR-0168）',
    run() {
      let trackedFixturePaths = null
      try {
        trackedFixturePaths = execSync('git ls-files apps/sage-shell/test/fixtures/', { cwd: repoRoot, encoding: 'utf8' })
          .split('\n').filter((line) => line !== '')
      } catch {
        trackedFixturePaths = null
      }
      return checkSageShellPin({
        shellManifestText: readRepoText('apps/sage-shell/package.json'),
        seedManifestText: readRepoText('apps/sage-shell/seed/package.json'),
        shellWorkspaceText: readRepoText('apps/sage-shell/pnpm-workspace.yaml'),
        seedWorkspaceText: readRepoText('apps/sage-shell/seed/pnpm-workspace.yaml'),
        protocolText: readRepoText('apps/sage-shell/src/protocol.ts'),
        vendorDesktopManifestText: readRepoText('vendor/dsh-desktop/dsh-plugin-desktop/package.json'),
        seedUserPatchText: readRepoText('apps/sage-shell/seed/cordis.patch.yml'),
        trackedFixturePaths,
      })
    },
  },
  {
    name: 'sage-shell-pin-selftest',
    remediation:
      '跑 node --test scripts/gates/sage-shell-pin.test.mjs 看红在哪条：本项必须能说「不」——seed 与壳 devDependencies 任一侧的 range 型 specifier、两侧同名包版本错位、任一侧没有任何 @deepseek-ai/* 依赖、'
      + 'Sage Host IPC lifecycle protocol 不是 v4、冻结 framing 常量被改值或改写表达式（FRAME_MAGIC 等 6 项）、electron 非精确 / 缺失 / 与 dsh-plugin-desktop 不一致、治理三字段缺失或取值非 self/lute/false、'
      + 'seed 用户层声明了 Sage 插件、fixture 掉出 git 跟踪，都必须判红；vendor electron 参照缺失是显式 skip note，不是通过（ADR-0139 / P-02）',
    run() {
      return runNodeTestFile('scripts/gates/sage-shell-pin.test.mjs', '薄壳 pin 判据的反向自测失败')
    },
  },
  {
    name: 'sage-product-boundary',
    remediation:
      'Sage renderer 只能访问固定 `/.sage/*` 合同；移除上游 frontend / Composer / raw stream / 通用 API 消费。'
      + 'ctx.get 只在 apps/sage-shell/src/host/（Cordis 宿主进程）允许，且该消费必须登记在 scripts/gates/sage-service-consumption.json（否则由 sage-service-consumption 判红）；'
      + '其余 src/ 子树一律词法禁 ctx.get。新建 source 文件未暂存时也在本项工作树射程内。',
    run() {
      return checkSageProductBoundary({ files: collectSageProductBoundaryFiles(repoRoot) })
    },
  },
  {
    name: 'sage-product-boundary-selftest',
    remediation:
      '跑 node --test scripts/gates/sage-product-boundary.test.mjs；缺自有 product、上游 token 回流、产品层或 main/appservice/profile 直读 ctx、host 侧消费被误判、Composer/stream 残留或空射程都必须判红。',
    run() {
      return runNodeTestFile('scripts/gates/sage-product-boundary.test.mjs', 'Sage 产品边界判据的反向自测失败')
    },
  },
  {
    name: 'sage-data-isolation',
    remediation:
      '恢复 Sage 独立数据根：apps/sage-shell/src/profile/paths.ts 必须拒绝 ~/.dsh，Host child 只能收到 Sage harnessHome 作为 DSH_HOME，Host 必须校验 active profile，且 Electron 的 userData/sessionData/crashDumps/logs 必须在 ready 前设为 Sage 路径。新建 source 文件未暂存时也在本项工作树射程内。',
    run() {
      return checkSageDataIsolation({ files: collectSageDataIsolationFiles(repoRoot) })
    },
  },
  {
    name: 'sage-data-isolation-selftest',
    remediation:
      '跑 node --test scripts/gates/sage-data-isolation.test.mjs；缺隔离源文件、lute-shell/lute-host/LUTE_SHELL_ 回流、默认 .dsh、继承 DSH_HOME、Host mkdir、未校验 active profile、child argv 漂移或 Electron 存储在 ready 后设置均必须判红。',
    run() {
      return runNodeTestFile('scripts/gates/sage-data-isolation.test.mjs', 'Sage 数据隔离判据的反向自测失败')
    },
  },
  {
    name: 'sage-base-path-hygiene',
    remediation:
      '用 import.meta.url、脚本目录或 git 根动态发现仓根；不得把当前 Sage、旧 iCloud、恢复集或 worktree 绝对路径写回活动入口。legacy Magpie-Horch 只可作为 packaging 兼容输入保留。',
    run() {
      return checkSageBasePathHygiene({ files: collectSageBasePathFiles(repoRoot) })
    },
  },
  {
    name: 'sage-base-path-hygiene-selftest',
    remediation:
      '跑 Sage 路径卫生反例、packaging file: 改写、profile / JEV 动态仓根测试与 bash -n packaging/assemble.sh；本项只校验路径卫生，不执行 DMG 装配。',
    run() {
      return runSageBasePathSelftests()
    },
  },
  {
    name: 'test-probe-scope',
    remediation:
      '把临时探针移出 apps/sage-shell/test/（vitest include=test/**/*.spec.ts(x) 会收集它，于是进全量 suite 与 gate 计数）。探针请放 tmp/probes/（.gitignore 已忽略）；注意 vitest 不收集 include 之外的路径，探针须以纯 node 脚本运行或显式 --config 覆盖 include。',
    run() {
      return checkTestProbeScope({ repoRoot })
    },
  },
  {
    name: 'test-probe-scope-selftest',
    remediation:
      '跑 node --test scripts/gates/test-probe-scope.test.mjs；本项只断言「探针落进测试射程」这一件事，不检查探针的读写副作用，也不检查硬编码机器路径（那是 sage-base-path-hygiene 的射程）。',
    run() {
      return runTestProbeScopeSelftest()
    },
  },
  {
    name: 'probe-observer-reachability',
    remediation: '支持探针注册 webRequest 观察器时，按 ACTIVE_OBSERVER_FILES 核对已登记文件至少一条带正向观察数断言的注册；表外真实注册或未知 webRequest 用法判红并点名文件与行号；注释与字符串不计。只守源码自断言，不能证明 Electron 实际调用回调（P-02）。',
    run() {
      return checkProbeObserverReachability({
        files: collectProbeObserverSources(repoRoot),
        activeObserverFiles: ACTIVE_OBSERVER_FILES,
      })
    },
  },
  {
    name: 'probe-observer-reachability-selftest',
    remediation: '跑 node --test scripts/gates/probe-observer-reachability.test.mjs；缺观察数断言、未知语法、新注册漏登记、唯一有效注册被删、注释诱饵与卸载、具名回调、空扫描面必须各有红绿对照。',
    run() {
      return runNodeTestFile('scripts/gates/probe-observer-reachability.test.mjs', 'probe observer 判据反向自测失败')
    },
  },
  {
    name: 'sage-profile-normalization',
    remediation:
      '安装后归一化必须只有一个实现，且由 materializeProfile 在事务内执行：把 packaging-sage/scripts 下的副本删掉、改为引用 apps/sage-shell/lib/profile/installed-profile-normalization.js，'
      + '并把 normalizeInstalledProfile 调用放在 `await (input.install ?? defaultInstall)(stage)` 之后。'
      + '只在 defaultInstall 里归一化会跳过打包链（它传自己的 install 回调）——那正是 2026-10-22 之前四次复发的形态（ADR-0391）',
    run() {
      return checkProfileNormalizationSingleSource({
        listFiles: () => collectProfileNormalizationSources(),
        // `readIfExists` answers '' for a missing file; this check needs the difference between
        // "absent" and "present but empty" (the retired-file assertion depends on it).
        readFile: (path) => (existsSync(join(repoRoot, path)) ? readFileSync(join(repoRoot, path), 'utf8') : null),
      })
    },
  },
  {
    name: 'sage-profile-normalization-selftest',
    remediation:
      '跑 node --test scripts/gates/sage-profile-normalization.test.mjs 看红在哪条：这条检查必须能对第二份实现、旧打包文件复活、事务内调用被删、调用早于 install、单一家缺失、空射程、以及「只调用不定义」七种情形判红；空射程判 pass 会让它在文件改名后静默失效（P-11）',
    run() {
      return runNodeTestFile(
        'scripts/gates/sage-profile-normalization.test.mjs',
        '安装后归一化单一定义的反向自测失败',
      )
    },
  },
  {
    name: 'sage-assets-generated',
    remediation:
      '运行 node scripts/generate-sage-assets.mjs --check，并按 manifest 修复 Sage 候选资产的字节或元数据漂移；本项不把 blocked release gate 误报为已获批准。',
    run() {
      return runSageAssetsCheck()
    },
  },
  {
    name: 'gitignore-whitelist',
    remediation: '删除 .gitignore 中指向不存在路径的白名单条目（ADR-0013）',
    run() {
      return checkGitignoreWhitelist({
        gitignoreText: readIfExists(join(repoRoot, '.gitignore')),
        exists: (path) => existsSync(join(repoRoot, path)),
      })
    },
  },
  {
    name: 'adr-index',
    remediation: '修正 docs/adr/README.md 索引与 docs/adr/ADR-NNNN.md 文件的一致性（ADR-0015）',
    run() {
      return checkAdrIndex({
        adrFiles: listAdrFiles(),
        indexText: readIfExists(join(repoRoot, 'docs', 'adr', 'README.md')),
      })
    },
  },
  {
    name: 'adr-note-links',
    remediation: '修正 ADR 的「决策记录」链接或在其 Note 正文回引 ADR 编号（ADR-0015）',
    run() {
      return checkAdrNoteLinks({
        adrDocs: listAdrFiles().map((path) => ({ path, text: readIfExists(join(repoRoot, path)) })),
        // 逐篇读该 ADR 自己指向的那篇 Note（不再写死单一路径）。
        readNote: (path) => readIfExists(join(repoRoot, path)),
        exists: (path) => existsSync(join(repoRoot, path)),
      })
    },
  },
  {
    name: 'sage-service-consumption',
    remediation:
      '只核对 apps/sage-shell 的 ctx.get() 与 scripts/gates/sage-service-consumption.json；'
      + 'WT-02D.1 起该 scope 真实为零消费，空登记已显式放行（allowEmptyRegistry），新增任何 ctx.get 消费仍须登记；'
      + '旧 packages 产品线已随 Tier E 退役，不再有 legacy scope 承接其消费漂移。',
    run() {
      const registryRelPath = 'scripts/gates/sage-service-consumption.json'
      return checkServiceConsumption({
        registryText: readRepoText(registryRelPath),
        registryRelPath,
        files: collectConsumptionFiles(repoRoot, ['apps/sage-shell']),
        allowEmptyRegistry: true,
      })
    },
  },
  {
    name: 'sage-service-consumption-selftest',
    remediation:
      '跑 node --test scripts/gates/sage-service-consumption.test.mjs；Sage 扫描不得进入 packages/，独立登记必须与当前壳逐项一致且射程非空。',
    run() {
      return runNodeTestFile('scripts/gates/sage-service-consumption.test.mjs', 'Sage 服务消费隔离自测失败')
    },
  },
  {
    name: 'sage-appservice-import-firewall',
    remediation:
      '移除 apps/sage-shell/src/appservice 内的禁入 import（electron、renderer 实现路径、@deepseek-ai/*、packages/、vendor/、node_modules/）；'
      + '空射程说明 appservice 目录被删，恢复或移除本 gate（WT-02D.0.1 D5 / P-02）。',
    run() {
      const result = checkSageAppServiceImportFirewall({ files: collectSageAppServiceFiles(repoRoot) })
      return {
        passed: result.ok,
        violations: result.violations,
        note: 'scanned apps/sage-shell/src/appservice/**/*.ts for forbidden imports',
      }
    },
  },
  {
    name: 'sage-appservice-import-firewall-selftest',
    remediation:
      '跑 node --test scripts/gates/sage-appservice-import-firewall.test.mjs；禁入 import 命中、空射程或合法类型合同误判红都必须判红。',
    run() {
      return runNodeTestFile('scripts/gates/sage-appservice-import-firewall.test.mjs', 'appservice import firewall 判据的反向自测失败')
    },
  },
  {
    name: 'sage-route-authority',
    remediation:
      '修正 route-authority-matrix.json 与 route-skeleton.ts、composition.ts、appservice-binding.ts、main/app-service.ts、main/index.ts 的事实漂移；'
      + '已登记的 authority violation 是事实状态，不得通过删除或改绿逃避。',
    run() {
      return checkSageRouteAuthority({
        matrixText: readRepoText('apps/sage-shell/src/appservice/route-authority-matrix.json'),
        routeSkeletonText: readRepoText('apps/sage-shell/src/appservice/route-skeleton.ts'),
        compositionText: readRepoText('apps/sage-shell/src/appservice/composition.ts'),
        callerBindingText: readRepoText('apps/sage-shell/src/main/appservice-binding.ts'),
        // app-service.ts was split for the line-count contract (ADR-0429): the service
        // assembly now spans app-service.ts plus the extracted effects/verdicts modules.
        mainAppServiceText: [
          'apps/sage-shell/src/main/app-service.ts',
          'apps/sage-shell/src/main/app-service-effects.ts',
          'apps/sage-shell/src/main/app-service-verdicts.ts',
        ].map(readRepoText).join('\n'),
        localSystemRunnersText: readRepoText('apps/sage-shell/src/main/local-system-runners.ts'),
        projectionReadAdmissionText: readRepoText('apps/sage-shell/src/appservice/projection-read-admission.ts'),
        hostProcessText: readRepoText('apps/sage-shell/src/main/host-process.ts'),
        hostEntryText: readRepoText('apps/sage-shell/src/host/index.ts'),
        // index.ts session-satellite wiring was extracted to main-session-satellites.ts
        // for the same line-count contract; the gate sees the assembled main() surface.
        mainIndexText: [
          'apps/sage-shell/src/main/index.ts',
          'apps/sage-shell/src/main/main-session-satellites.ts',
        ].map(readRepoText).join('\n'),
        matterCustodyText: readRepoText('apps/sage-shell/src/main/matter-custody.ts'),
        sessionCoreIdentityText: readRepoText('apps/sage-shell/src/main/session-core-identity.ts'),
        actionAuthorityTableText: readRepoText('apps/sage-shell/src/main/action-authority-table.ts'),
        capabilityRegistryProviderText: readRepoText('apps/sage-shell/src/security/capability-registry-provider.ts'),
        sessionPromptPublicationText: readRepoText('apps/sage-shell/src/main/session-prompt-publication.ts'),
        sessionPromptTargetText: readRepoText('apps/sage-shell/src/main/session-prompt-target.ts'),
        sessionPromptCompatibilityText: readRepoText('apps/sage-shell/src/main/session-prompt-compatibility.ts'),
        sessionPromptRegistryText: readRepoText('apps/sage-shell/src/main/session-prompt-registry.ts'),
        sessionPromptPreflightText: readRepoText('apps/sage-shell/src/main/session-prompt-preflight.ts'),
        sessionPromptPersistenceText: readRepoText('apps/sage-shell/src/main/session-prompt-persistence.ts'),
        sessionPromptAttemptStoreText: readRepoText('apps/sage-shell/src/main/session-prompt-attempt-store.ts'),
        sessionPromptEvaluationEvidenceText: readRepoText('apps/sage-shell/src/main/session-prompt-evaluation-evidence.ts'),
        sessionPromptReverifyText: readRepoText('apps/sage-shell/src/main/session-prompt-reverify.ts'),
        sessionPromptDispatchText: readRepoText('apps/sage-shell/src/main/session-prompt-dispatch.ts'),
        protectedEffectAdmissionText: readRepoText('apps/sage-shell/src/appservice/protected-effect-admission.ts'),
        sessionPromptPrepareText: readRepoText('apps/sage-shell/src/main/session-prompt-prepare.ts'),
        activeMatterSelectionText: readRepoText('apps/sage-shell/src/main/active-matter-selection.ts'),
        sessionTurnCloseText: readRepoText('apps/sage-shell/src/main/session-turn-close.ts'),
        sessionSendReconcileText: readRepoText('apps/sage-shell/src/main/session-send-reconcile.ts'),
        matterLinkAdmissionText: readRepoText('apps/sage-shell/src/main/matter-link-admission.ts'),
        protocolText: readRepoText('apps/sage-shell/src/protocol.ts'),
        sessionDispatchUnknownText: readRepoText('apps/sage-shell/src/main/session-dispatch-unknown.ts'),
        sessionControlCloseText: readRepoText('apps/sage-shell/src/main/session-control-close.ts'),
        matterGovernanceAdmissionText: readRepoText('apps/sage-shell/src/appservice/matter-governance-admission.ts'),
        runtimeInventoryCurrencyText: readRepoText('apps/sage-shell/src/main/runtime-inventory-currency.ts'),
        sageReadoutText: readRepoText('apps/sage-shell/src/main/sage-readout.ts'),
        sessionChannelText: readRepoText('apps/sage-shell/src/main/session-channel.ts'),
        capabilityEntryDerivationText: readRepoText('apps/sage-shell/src/main/capability-entry-derivation.ts'),
        runtimeInventoryProviderText: readRepoText('apps/sage-shell/src/main/runtime-inventory-provider.ts'),
        publicationBundleText: readRepoText('apps/sage-shell/src/main/publication-bundle.ts'),
      })
    },
  },
  {
    name: 'sage-route-authority-selftest',
    remediation:
      '跑 node --test scripts/gates/sage-route-authority.test.mjs；路由增删、method/provider/classification 漂移、'
      + 'projection-read wrapper/assembly/owner 漂移、runCommand 绕过、CB1 假升级与 mixed unsupported 漂移都必须判红。',
    run() {
      return runNodeTestFile(
        'scripts/gates/sage-route-authority.test.mjs',
        'Sage route authority truth matrix 判据的反向自测失败',
      )
    },
  },
  {
    name: 'sage-hook-order',
    remediation:
      '组件内第一个顶层 return 之后出现 hook 调用 = React #300/#310，树被卸载（P1-T22/P1-T39）。'
      + '跑 node apps/sage-shell/scripts/check-hook-order.mjs 看命中的组件与行号，把 hook 移到 early return 之前或收敛 return 形态；'
      + '不得用改扫描判据、删扫描目录或改输出格式的方式变绿。',
    run() {
      return checkSageHookOrder({ repoRoot })
    },
  },
  {
    name: 'sage-hook-order-selftest',
    remediation:
      '跑 node --test scripts/gates/sage-hook-order.test.mjs；注入违规组件必须红（脚本退出 1 并点名 hook 行）、'
      + '同一 fixture 去掉违规必须绿、退出码与总结行矛盾 / 射程为空 / 总结行格式漂移都必须判红（P-02）。',
    run() {
      return runNodeTestFile('scripts/gates/sage-hook-order.test.mjs', 'hooks 顺序判据的反向自测失败')
    },
  },
  {
    name: 'sage-sanbao-state-matrix',
    remediation:
      '运行 node scripts/gen-sage-sanbao-state-matrix.mjs --check 与 node scripts/gates/sage-sanbao-state-matrix.mjs；'
      + '修复 237 行主键、源 pin、summary、五维验证证据或 route ref 漂移，不得把 prototype/fixture/ignored/Pages 证据升格为 Sage 集成完成。',
    run() {
      const issues = checkSageSanbaoStateMatrix(repoRoot)
      let discovered = 0
      try {
        const matrix = JSON.parse(readRepoText(SAGE_SANBAO_MATRIX_PATH))
        discovered = Array.isArray(matrix.states) ? matrix.states.length : 0
      } catch {
        discovered = 0
      }
      const passed = issues.length === 0 && discovered === 237
      return {
        status: passed ? 'pass' : 'fail',
        expected: 237,
        discovered,
        checked: passed ? 237 : 0,
        skipped: 0,
        failed: passed ? 0 : 237,
        typedSkips: [],
        reason: passed ? 'Sanbao → Sage 237 行交付矩阵完整且证据边界合格' : `237 行交付矩阵不合格：${issues.length} 处`,
        violations: issues.map(issue => `${issue.code}${issue.stateId ? ` ${issue.stateId}` : ''}: ${issue.detail}`),
        note: `tracked matrix=${SAGE_SANBAO_MATRIX_PATH}；prototype、fixture、ignored、Pages 与旧 renderer 均不能充当 Sage 完成证据`,
      }
    },
  },
  {
    name: 'sage-sanbao-state-matrix-selftest',
    remediation:
      '跑 node --test scripts/gates/sage-sanbao-state-matrix.test.mjs；删除/重复/外部 ID、wired 伪升 integrated、'
      + 'ignored/fixture 伪 verified、blocked+integrated、summary 篡改、无决策 N/A 与未知 route 必须具名判红。',
    run() {
      return runNodeTestFile(
        'scripts/gates/sage-sanbao-state-matrix.test.mjs',
        'Sanbao → Sage 237 行矩阵反向自测失败',
        180000,
      )
    },
  },
  {
    name: 'sage-progress-taxonomy',
    remediation:
      '跑 node scripts/gates/sage-progress-taxonomy.mjs 看命中的 sourceStateId；'
      + 'docs/specs/sage-product-progress-taxonomy.json 是飞书读数投影的三级分类唯一来源，'
      + '矩阵增行时必须同步补分类（缺一行 sync-feishu-progress 就会 fail closed 整轮不同步），'
      + '不得为了变绿删行、改 kind/source、或把同一个 l2/l3 挂到两个上级。',
    run() {
      const issues = checkSageProgressTaxonomy({ repoRoot })
      let discovered = 0
      try {
        const ledger = JSON.parse(readRepoText(SAGE_PROGRESS_TAXONOMY_PATH))
        discovered = Object.keys(ledger.entries ?? {}).length
      } catch {
        discovered = 0
      }
      const passed = issues.length === 0 && discovered === 237
      return {
        status: passed ? 'pass' : 'fail',
        expected: 237,
        discovered,
        checked: passed ? 237 : 0,
        skipped: 0,
        failed: passed ? 0 : 237,
        typedSkips: [],
        reason: passed
          ? '进度分类台账覆盖 237 行且三级层级自洽'
          : `进度分类台账不合格：${issues.length} 处`,
        violations: issues.map(issue => `${issue.code}${issue.subject ? ` ${issue.subject}` : ''}: ${issue.detail}`),
        note: `台账=${SAGE_PROGRESS_TAXONOMY_PATH}；飞书表不持有原创事实，分类错不会在表里显形`,
      }
    },
  },
  {
    name: 'sage-progress-taxonomy-selftest',
    remediation:
      '跑 node --test scripts/gates/sage-progress-taxonomy.test.mjs；缺分类/外部分类/缺级/多级/空级/'
      + 'l2 跨 l1/l3 跨 l2/override 指向未知行/source 漂移/kind 漂移都必须具名判红。',
    run() {
      return runNodeTestFile(
        'scripts/gates/sage-progress-taxonomy.test.mjs',
        '进度分类台账一致性判据的反向自测失败',
      )
    },
  },
  {
    name: 'collaboration-wiring',
    remediation:
      '跑 node --test scripts/gates/collaboration-wiring.test.mjs；这一项守的是真机才暴露的断层：'
      + 'wiring 定义了但没 spread 进 providers（每次写都答 unavailable），'
      + '以及 wiring 返回 committed 信封而 validator 只认 saved（存储已提交但调用方被判失败）。'
      + '两件事单元测试都测不到——注入 port 的测试不能证明 port 被接线。',
    run() {
      return runNodeTestFile(
        'scripts/gates/collaboration-wiring.test.mjs',
        '协作 wiring 与 receipt 形状的接线自测失败',
      )
    },
  },
  {
    name: 'feishu-progress-scripts-selftest',
    remediation:
      '跑 node --test scripts/sync-feishu-progress.test.mjs scripts/notify-feishu-progress.test.mjs；'
      + '伞行必须记「待展开」且不得导入 blocker、integrated 必须优先于 blocked、'
      + '缺分类必须回传给调用方、最后同步 时间戳不得触发全量更新、富文本段数组必须按文本比较、'
      + 'required 分母必须排除伞行与 N/A 行、零 required 时必须走 0.0% 而不是除零。'
      + '这两个脚本一轮只写外部表与群消息、不写仓库文件，所以只能靠单测守住它们的投影语义。',
    run() {
      // runNodeTestFile 只接受单个路径：两个脚本的投影语义各自独立，分开跑才能点名到文件。
      const sync = runNodeTestFile('scripts/sync-feishu-progress.test.mjs', '飞书同步脚本（表投影）的反向自测失败')
      if (!sync.passed) return sync
      return runNodeTestFile('scripts/notify-feishu-progress.test.mjs', '飞书群推送脚本（消息投影）的反向自测失败')
    },
  },
  {
    name: 'sage-policy-grant-reconcile',
    remediation:
      '运行 node scripts/gates/sage-policy-grant-reconcile.mjs；'
      + '把 ACTION_AUTHORITY_TABLE 顶层键集、provisioning Note 的 grants 样例与 PROJECTION_READ_OPERATIONS 三方对齐。'
      + 'RD-1 的判据是集合而非计数：总数不变的分项漂移（29+10 → 31+8）也必须判红。',
    run() {
      const result = checkPolicyGrantReconcile(repoRoot)
      const counts = result.counts
      // One reconcile pass is one checkable object — the counts below are the reading, not
      // the denominator. `expected` must stay equal to checked + skipped + failed.
      return {
        status: result.passed ? 'pass' : 'fail',
        expected: 1,
        discovered: 1,
        checked: result.passed ? 1 : 0,
        skipped: 0,
        failed: result.passed ? 0 : 1,
        typedSkips: [],
        reason: result.passed
          ? `grant 三方对账通过：表内 ${counts.inTable} + 表外 ${counts.inert} + 读取 ${counts.read} = ${counts.grants}`
          : `grant 三方对账失败：${result.violations.length} 处`,
        violations: result.violations,
        note: `表内 ${counts.table} 条 operation；表外清单 ${result.outOfTable.length} 条（事实，不作断言）`,
      }
    },
  },
  {
    name: 'sage-policy-grant-reconcile-selftest',
    remediation:
      '跑 node --test scripts/gates/sage-policy-grant-reconcile.test.mjs；'
      + '缺失 grant、重复 grant、读取类别翻转、旧分项 29+10、凭空 read grant 与不可解析样例都必须判红。',
    run() {
      return runNodeTestFile(
        'scripts/gates/sage-policy-grant-reconcile.test.mjs',
        'grant 三方对账的反向自测失败',
      )
    },
  },
  {
    name: 'sage-packaging-contract-manifest',
    remediation:
      '运行 node --test scripts/gates/sage-packaging-contracts.test.mjs；packaging-sage 的机器发现测试入口必须全部登记且唯一归入 pure/platform/input/live。',
    run() {
      return checkSagePackagingContractManifest(repoRoot)
    },
  },
  {
    name: 'sage-packaging-contracts',
    remediation:
      '运行 pnpm run test:packaging-sage；默认只执行 pure 合同，不得调用 producer/assemble/真实 signing/DMG/live acceptance 或读取 staging/input。',
    run() {
      return runSagePackagingContractTests()
    },
  },
  {
    name: 'sage-packaging-contracts-selftest',
    remediation:
      '运行 node --test scripts/gates/sage-packaging-contracts.test.mjs；新增未登记测试、重复登记、未知层级或把 input/platform 测试伪装成 pure 必须判红。',
    run() {
      return runNodeTestFile(
        'scripts/gates/sage-packaging-contracts.test.mjs',
        'Sage packaging 测试分母与 quick 射程反向自测失败',
      )
    },
  },
  {
    name: 'adr-agent-records',
    remediation:
      '账本是**派生面**，源永远是 docs/adr/ADR-NNNN.md——不一致时不要手工改账本，重新生成：node scripts/gates/adr-agent-records.mjs --write。若红在「ADR 没有决策块」，就在该 ADR 的正文里补一节 `## 机器可读决策` + ```json 围栏（decisions 非空数组，每项含非空 id 与非空 text，可选 constraints）。若红在「新加进 legacyWithoutDecisions」，那是历史豁免，只减不增——不许把新编号塞进去，补决策块（ADR-0122）',
    run() {
      let ledger = null
      const text = readIfExists(join(repoRoot, LEDGER_REL_PATH))
      if (text !== '') {
        try {
          ledger = JSON.parse(text)
        } catch {
          ledger = null
        }
      }
      return checkAdrAgentRecords({ repoRoot, ledger, baseline: readBaselineLedger(repoRoot) })
    },
  },
  {
    name: 'adr-agent-records-selftest',
    remediation:
      '跑 node --test scripts/gates/adr-agent-records.test.mjs 看红在哪条：本项必须能说「不」——射程为空、账本读不出来、新 ADR 无决策块、账本落后/超前于源、title·status·decisions 与源不一致、把新编号塞进 legacyWithoutDecisions、豁免里的幽灵编号，都必须判红；「只有标题没有围栏」「围栏没闭合」「decisions 是空数组」三种「看起来有块其实没有」的形态必须判为缺失（这三条正是任何粗糙实现会静默放过的）；豁免能变短（补块后自动移出）与生成器幂等必须成立（ADR-0122 / P-02 / P-15）',
    run() {
      return runNodeTestFile(
        'scripts/gates/adr-agent-records.test.mjs',
        'ADR 决策账本门禁的反向自测失败',
      )
    },
  },
  {
    name: 'pitfalls-playbook',
    remediation:
      '按 docs/pitfalls-playbook.md 头部写明的契约补齐：每条 `## P-NN · 标题` 必须有「症状 / 根因类 / 已落地机制 / 下一版默认动作」四段；「已落地机制」必须点名真实存在的 `gate:<名字>`（见 node scripts/gate.mjs --list）或 `script:<路径>`——机制没有名字就等于自我安慰；编号自 P-01 起连续；正文相对链接可达（**逐字引用的坏链写进行内代码或代码块即可**——「哪段文字算链接」与 docs-link-integrity 共用同一份实现，不会因为没有第二份拷贝而冤枉引用缺陷原文的条目）；且 AGENTS.md 与 docs/README.md 都必须链接本账（没入口的总账等于不存在）',
    run() {
      return checkPitfallsPlaybook({
        playbookText: readIfExists(join(repoRoot, PLAYBOOK_REL_PATH)),
        // 注册表的**实时**名字列表：条目点名一个被改名或删掉的门禁，当场红灯。
        gateNames: CHECKS.map((check) => check.name),
        fileExists: (path) => existsSync(join(repoRoot, path)),
        backlinkTexts: Object.fromEntries(
          PLAYBOOK_BACKLINK_PATHS.map((path) => [path, readIfExists(join(repoRoot, path))]),
        ),
      })
    },
  },
  {
    name: 'sage-manual-storage-claims',
    remediation: '核对 docs/product/product-manual-sage-user-guide-and-closure-roadmap-stable.md 中标为 [可用] 的 $SAGE_ROOT 路径是否在 apps/sage-shell/src 中有真实实现证据',
    run() {
      const manualPath = join(repoRoot, 'docs', 'product', 'product-manual-sage-user-guide-and-closure-roadmap-stable.md')
      // Storage evidence may live in any main-side module — side-chats persists through
      // main-session-satellites.ts, billing/graph/inbox/memory through their own stores. Scan
      // the whole src tree, same as scripts/gates/sage-manual-storage-claims.mjs.
      const srcRoot = join(repoRoot, 'apps', 'sage-shell', 'src')
      const chunks = []
      const visit = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const full = join(dir, entry.name)
          if (entry.isDirectory()) visit(full)
          else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) chunks.push(readFileSync(full, 'utf8'))
        }
      }
      visit(srcRoot)
      const res = checkManualStorageClaims({
        manualText: readIfExists(manualPath) ?? '',
        sourceText: chunks.join('\n'),
      })
      return {
        passed: res.ok,
        note: 'verified [可用] $SAGE_ROOT storage paths in user manual against sage-shell source',
        violations: res.violations,
      }
    },
  },
  {
    name: 'expert-registry-bundles',
    remediation:
      '运行 node scripts/experts/build-expert-registry.mjs --check 与 node scripts/experts/build-skill-bundles.mjs --check；修复 expert-registry.json（12 处语义字段、MGT 12/12 sourceRefs、display_* 隔离、source_snapshot）或 expert-skill-bundles.ts（supply∩RA=251/251、生成器一致性、MGT coreSkills 为空）（ADR-0431）',
    run() {
      return checkExpertRegistryAndBundles()
    },
  },
  {
    name: 'expert-registry-bundles-selftest',
    remediation:
      '跑 node --test scripts/gates/expert-registry-bundles.test.mjs；确保 12 处手改漂移、MGT sourceRefs 越界、display_* 泄露、supply∩RA 缺口与 bundle 手改五类变异都能被门禁拦截（ADR-0431）',
    run() {
      return runNodeTestFile(
        'scripts/gates/expert-registry-bundles.test.mjs',
        '53 席专家注册表与技能包派生门禁反向自测失败',
      )
    },
  },
  {
    name: 'pitfalls-playbook-selftest',
    remediation:
      '跑 node --test scripts/gates/pitfalls-playbook.test.mjs 看红在哪条：总账校验必须能说「不」。缺段/空段/跳号/重号/链接不可达/缺入口各有一条反例，重点是「恒真桩突变」——把每条机制换成「有门禁守着」这类永远成立的免责话，校验必须失效；链接那半另有一对用例（行内代码里逐字引用的坏链不得判红、同段里真实的坏链仍必须判红——那条钉子防的是把「跳过行内代码」做成「跳过一切」）；只会判绿的清单校验比没有校验更坏（P-02 / P-03 / P-07）',
    run() {
      return runNodeTestFile('scripts/gates/pitfalls-playbook.test.mjs', '总账校验的反向自测失败')
    },
  },
  {
    name: 'docs-link-integrity',
    remediation:
      '按报错里的「链接 → 解析后的路径」改正层级：相对链接以**本文件所在目录**为基准。最常见的一种是 Note（住在 docs/notes/<lifecycle>/<class>/ 下）指向 docs/adr/ 的 ADR 时写成两层上溯——正确的三层是 ../../../adr/ADR-00XX.md；写错时它不会「点不开」，而是把「没有依据」伪装成「有依据」。代码块与行内代码里的链接不校验（模板占位符与示例不算链接）',
    run() {
      return checkDocsLinkIntegrity({
        docs: collectDocFiles(),
        fileExists: (path) => existsSync(join(repoRoot, path)),
      })
    },
  },
  {
    name: 'docs-link-integrity-selftest',
    remediation:
      '跑 node --test scripts/gates/docs-links.test.mjs 看红在哪条：文档链接校验必须能说「不」（层级少写一层要判红并报出解析后的错误路径），也必须不误报（代码块模板占位符、行内代码示例、外链、页内锚点、带锚点的相对链接都不该判红）——会误报的校验很快会被当成噪声关掉（P-02）；「哪段文字算链接」这条规则与 pitfalls-playbook 共用 `scripts/gates/checks.mjs` 的 `collectDocLinks`，本用例是它唯一的钉子（把规则改回「不跳行内代码」，这里必须红）',
    run() {
      return runNodeTestFile('scripts/gates/docs-links.test.mjs', '文档链接校验的反向自测失败')
    },
  },
  {
    name: 'loop-command-paths',
    remediation:
      '按报错改执行合同里的命令：`node <path>` 解析后的路径必须真实存在（注意 `cd <子包> && node scripts/x.mjs` 是相对子包，不是仓根）；`pnpm run <name>` 必须在对应 package.json 的 scripts 里；文档里不得出现 /Users/<name>/ 这类机器绝对路径——用 `git rev-parse --show-toplevel` 或脚本自身位置定位仓根。'
      + '本项存在的原因：LOOP.md §3 的判者命令曾指向一个作者机器上的绝对目录与 tools/verify_ticket.mjs，两者都不存在（脚本实际在 scripts/design-loop/），于是这套 loop 唯一的独立验收环节跑不起来，而合同看上去完整——P-01 的形态。'
      + '射程只含活合同（LIVE_CONTRACT_SCOPE），不含 docs/superpowers/plans 等历史证据：放开到全仓时误报 794 条/1060 篇，抽样后绝大部分是历史计划里的「当时怎么跑」，会误报的校验很快被当成噪声关掉（P-02 同族）',
    run() {
      const docs = LIVE_CONTRACT_SCOPE
        .filter((p) => existsSync(join(repoRoot, p)))
        .map((p) => ({ path: p, text: readFileSync(join(repoRoot, p), 'utf8') }))
      const scriptExists = (rel) => existsSync(join(repoRoot, rel))
      const pkgCache = new Map()
      const packageScriptsFor = (scope) => {
        if (pkgCache.has(scope)) return pkgCache.get(scope)
        const pkgPath = scope ? join(repoRoot, scope, 'package.json') : join(repoRoot, 'package.json')
        let scripts = null
        try {
          scripts = Object.keys(JSON.parse(readFileSync(pkgPath, 'utf8')).scripts ?? {})
        } catch {
          scripts = null
        }
        pkgCache.set(scope, scripts)
        return scripts
      }
      // Legacy shape only: the aggregate layer fills expected/discovered/checked and validates
      // the pair. Supplying `skipped: 0` here made it fail as "legacy skipped must be boolean".
      return checkLoopCommandPaths({ docs, scriptExists, packageScriptsFor })
    },
  },
  {
    name: 'loop-command-paths-selftest',
    remediation:
      '跑 node --test scripts/gates/loop-command-paths.test.mjs 看红在哪条：本项必须能说「不」（不存在的脚本、不存在的 package script、机器绝对路径都要判红），也必须不误报（`cd 子包 && node scripts/x.mjs` 要按子包解析、正文里的提及不算命令、历史证据目录不在射程内）。'
      + '会误报的校验很快会被当成噪声关掉，那比没有校验更坏（P-02 同族）；空射程与取不到 package.json 都必须判红，否则本项会真空绿',
    run() {
      return runNodeTestFile('scripts/gates/loop-command-paths.test.mjs', '执行合同命令路径校验的反向自测失败')
    },
  },
  {
    name: 'verify-ticket-selftest',
    remediation:
      '跑 node --test scripts/design-loop/verify_ticket.test.mjs 看红在哪条：判者（设计 loop 唯一的独立验收环节）必须能说「不」——'
      + '参数缺值要判红（原先静默退回 cwd，会对着错误的仓跑完并给读数）；汇总行读不到要判红（原先 total>0 把「没跑到」当「跑过」）；'
      + '全量套件跳过数超基线要判红（把跑不过的断言改 it.skip 曾能换绿灯）；gate 聚合行只认汇总行（未锚定正则加 .pop() 会取到单门禁行）；'
      + '变异探针退出码 2 不算抓住（那是仪器自身失败，含被信号杀死）；变异目标不许是本票 spec / test 下 / 含 ..（改断言不算抓住变异）；'
      + '还原失败必须留 FAIL 行（原先静默吞掉，工作树带着突变体继续活）；只有自报项时必须 exit 1（ADR-0394 D4：no-machine-evidence 不计入绿到可审）',
    run() {
      return runNodeTestFile('scripts/design-loop/verify_ticket.test.mjs', '判者的反向自测失败')
    },
  },
  {
    name: 'node-interpreter',
    remediation: '开发脚本起子进程一律走 scripts/lib/real-node.mjs 的 nodeCommand()——process.execPath 在 pnpm 下是宿主 Electron，子进程会「退出码 0 且没有输出」（ADR-0040）',
    run() {
      return checkNodeInterpreter({ repoRoot })
    },
  },
  {
    name: 'figma-surface-alignment',
    remediation:
      '桌面壳层（desktop-sidebar-shell / desktop-home-content / desktop-composer / page）必须与 '
      + 'docs/specs/2026-11-09-figma-final-surface-contract.json 一致：侧栏 navigation 定序逐项相同，'
      + 'forbidden 词（编程/通用 mode-tabs、站点、运行模式、工作区待接入、运行模式未知、模型凭据、对话就绪条件、从熟悉的同事开始）'
      + '不得出现在非注释源码，Page 联合不得含禁止值，首页必须含契约里的必备词。'
      + '红了就删渲染分支、退役 Page 值、改钉住这些文字的测试——不得把词加回契约换绿'
      + '（ADR-0438 D3/D4、ADR-0448；期望值只来自契约，不从实现生成，否则回到 all-pages-sweep 从实现抄清单的假绿形态，P-02）',
    run() {
      return checkFigmaSurfaceAlignment({ repoRoot })
    },
  },
  {
    name: 'figma-surface-alignment-selftest',
    remediation:
      '跑 node --test scripts/gates/figma-surface-alignment.test.mjs 看红在哪条：本项必须能说「不」——'
      + '侧栏多出 mode-tabs 必须判红、composer 多一枚「工作区待接入」chip 必须判红并点名行号、Page 联合多一个禁止值必须判红、'
      + '定序颠倒必须判红、缺契约入口必须判红、首页缺必备词必须判红、契约混进 figmaHits≠0 的禁止词必须判红（契约自洽）、'
      + '契约或壳层文件消失必须判红而不是报通过（P-02）、禁止词只在注释里不得误报（P-03）',
    run() {
      return runNodeTestFile('scripts/gates/figma-surface-alignment.test.mjs', 'Figma 壳层对齐判据的反向自测失败')
    },
  },
]

// Sage BASE 的射程是显式 allowlist：注册表已只剩 Sage 检查，legacy scope 退役。
// 任何删名/改名都会由 checksForScope() 响亮报错，不能静默缩小分母。
const SAGE_CHECK_NAMES = Object.freeze([
  'gate-result-selftest',
  'sage-gate-scope-selftest',
  'node-interpreter',
  'pin-consistency',
  'sage-release-worktree-clean',
  'sage-release-worktree-clean-selftest',
  'sage-release-evidence',
  'sage-release-evidence-selftest',
  'sage-shell-quality',
  'sage-idle-render',
  'sage-shell-pin',
  'sage-shell-pin-selftest',
  'sage-product-boundary',
  'sage-product-boundary-selftest',
  'sage-data-isolation',
  'sage-data-isolation-selftest',
  'sage-base-path-hygiene',
  'sage-base-path-hygiene-selftest',
  'test-probe-scope',
  'test-probe-scope-selftest',
  'probe-observer-reachability',
  'probe-observer-reachability-selftest',
  'sage-profile-normalization',
  'sage-profile-normalization-selftest',
  'sage-assets-generated',
  'gitignore-whitelist',
  'adr-index',
  'adr-note-links',
  'sage-service-consumption',
  'sage-service-consumption-selftest',
  'sage-appservice-import-firewall',
  'sage-appservice-import-firewall-selftest',
  'sage-route-authority',
  'sage-route-authority-selftest',
  'sage-hook-order',
  'sage-hook-order-selftest',
  'sage-policy-grant-reconcile',
  'sage-policy-grant-reconcile-selftest',
  'sage-sanbao-state-matrix',
  'sage-sanbao-state-matrix-selftest',
  'sage-progress-taxonomy',
  'sage-progress-taxonomy-selftest',
  'collaboration-wiring',
  'feishu-progress-scripts-selftest',
  'sage-packaging-contract-manifest',
  'sage-packaging-contracts',
  'sage-packaging-contracts-selftest',
  'adr-agent-records',
  'adr-agent-records-selftest',
  'docs-link-integrity',
  'docs-link-integrity-selftest',
  'loop-command-paths',
  'loop-command-paths-selftest',
  'verify-ticket-selftest',
  'pitfalls-playbook',
  'pitfalls-playbook-selftest',
  'sage-manual-storage-claims',
  'expert-registry-bundles',
  'expert-registry-bundles-selftest',
  'figma-surface-alignment',
  'figma-surface-alignment-selftest',
])

function checksForScope(scope) {
  const byName = new Map(CHECKS.map((check) => [check.name, check]))
  const missing = SAGE_CHECK_NAMES.filter((name) => !byName.has(name))
  if (missing.length > 0) {
    throw new Error(`Sage gate allowlist 指向不存在的检查：${missing.join('、')}`)
  }
  return SAGE_CHECK_NAMES.map((name) => byName.get(name))
}

// 注册表级自检（P-08）：每个注册项必须声明非空 remediation——第 87 条悄悄不写时，
// 摘要会静默少一行「怎么修」。此断言在任何模式启动前执行，违规即响亮退出，
// 不依赖任何测试去跑它（断言函数本身由 gate-result-selftest 守着）。
{
  const remediationCheck = assertRemediationDeclared(CHECKS)
  if (!remediationCheck.valid) {
    for (const message of remediationCheck.errors) {
      process.stderr.write(`gate 注册表缺 remediation：${message}\n`)
    }
    process.exit(1)
  }
}

/** 豁免登记文件（仓库根相对路径）。 */
const EXEMPTIONS_PATH = 'scripts/gates/exemptions.json'

/** 幻觉 token 基线（仓库根相对路径，只减不增）。 */
const THEME_TOKENS_BASELINE_PATH = 'scripts/gates/theme-tokens-baseline.json'

/** 扫描时不进入的目录：第三方源码、VCS 元数据与装配产物（本检查只针对仓库自有脚本）。 */
const SHELL_SCAN_SKIP_DIRS = new Set(['node_modules', '.git', 'vendor'])

/**
 * 收集全仓 shell 脚本供 `shell-var-multibyte` 校验（ADR-0064）。
 * 范围 = `*.sh`（排除 `.bak` 备份），跳过 node_modules / .git / vendor / packaging/staging。
 * 只扫 shell：本陷阱是 bash 词法问题，别的语言里同样两个相邻字面量不会出事。
 * @returns {Array<{relPath: string, text: string}>}
 */
function collectShellScripts() {
  const out = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      const rel = relative(repoRoot, full)
      if (entry.isDirectory()) {
        if (SHELL_SCAN_SKIP_DIRS.has(entry.name)) continue
        if (rel === join('packaging', 'staging')) continue
        walk(full)
        continue
      }
      if (!entry.name.endsWith('.sh') || entry.name.endsWith('.bak')) continue
      out.push({ relPath: rel, text: readFileSync(full, 'utf8') })
    }
  }
  walk(repoRoot)
  return out
}

/**
 * 列出 git 索引里的文件（仓库根相对路径）；git 不可用时返回 `null`。
 *
 * 为什么跟着 git 走而不是走磁盘：`packaging/staging/`、`release/`、`.dsh-types/` 这些
 * 产物/生成目录里有几千个同名文件（实测磁盘 4664 个 `*.md`，索引里只有 423 个），
 * 走磁盘会让射程被产物淹没；而「射程跟着 git 走，不跟着磁盘走」是本仓库既有的规矩
 * （ADR-0075 / P-11）。返回 `null` 而不是空数组：调用方必须能把「取不到射程」与
 * 「射程真的是空的」分开（P-02）。
 * @returns {string[]|null}
 */
function gitLsFiles() {
  try {
    const out = execFileSync('git', ['-C', repoRoot, 'ls-files', '-z'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64 * 1024 * 1024,
    })
    return out.split('\0').filter(Boolean)
  } catch {
    return null
  }
}

/**
 * 收集「判据面」文件供 `dead-instrument` 校验（ADR-0080）。
 *
 * 判据面 = 会被人**照着跑**的地方 = `*.md`（清单行 + 围栏代码块）与 `*.sh` / `*.bash`
 * （去掉注释后仍有内容的行）。射程取 git 索引（含已 `git add` 的），故草稿不扫。
 * @returns {Array<{relPath: string, text: string}>|null} git 不可用时返回 `null`
 */
function collectPrescriptionSurfaces() {
  const tracked = gitLsFiles()
  if (tracked === null) return null
  return tracked
    .filter((rel) => rel.endsWith('.md') || rel.endsWith('.sh') || rel.endsWith('.bash'))
    .map((rel) => ({ relPath: rel, text: readIfExists(join(repoRoot, rel)) ?? '' }))
}

/**
 * 跑一个 `node:test` 测试文件，把失败用例名抽成门禁的违规明细。
 *
 * 为什么不用 `process.execPath`：在 pnpm 生命周期脚本下它是**宿主 Electron 可执行文件**，
 * Electron 不认为自己在当 node 而是再开一个 app 实例，单实例锁之下立刻以 0 退出——
 * 父进程看到的是「退出码 0、stdout 空」，而 `runScript` 只读退出码，
 * 于是**测试一条都没跑也会判绿**（ADR-0040 / `scripts/lib/real-node.mjs`）。
 * 这正是总账 P-02「仪器假绿」的形状，所以这里必须走 `nodeCommand()`。
 * @param {string} relPath 测试文件的仓库根相对路径
 * @param {string} failureLabel 没有任何可解析失败行时的兜底说明
 * @param {number} [timeoutMs] 超时上限；默认 120s。**并发/见证类用例必须显式抬高**：
 *   QG-006B 的聚合并发一轮就是两次完整 gate，按住默认值会得到「超时判红」而不是
 *   「并发不安全」——那正是 P-21 的形态（环境读数与代码缺陷报成同一句话）。
 *   抬高预算不等于放弃信号：真超时由 `describeTestRunFailure` 单独判词，
 *   与「用例判红」在输出上长得不一样。
 * @returns {{passed: boolean, violations: string[]}}
 */
function runNodeTestFile(relPath, failureLabel, timeoutMs = 120000) {
  const { command, env } = nodeCommand()
  const script = join(repoRoot, relPath)
  const result = runScript(repoRoot, `"${command}" --test "${script}"`, timeoutMs, env)
  if (result.code === 0) return { passed: true, violations: [] }
  return { passed: false, violations: describeTestRunFailure({ result, scriptPath: relPath, failureLabel }) }
}

/**
 * 收集工作区里的 `ui-anchors.json`（声明侧）。
 *
 * 用「有就量」的约定而不是登记表：登记表会与包集合分叉，而分叉的那天没有人会知道——
 * 这正是本项要拦的那类问题，不能让它长在自己的入口上。代价是「清单被改名」会变成
 * 射程收缩，所以读数里必须报出**量到了几份清单**，而不是只说通过。
 */
function collectAnchorManifests() {
  const root = join(repoRoot, 'packages')
  const found = []
  if (!existsSync(root)) return found
  for (const group of readdirSync(root, { withFileTypes: true })) {
    if (!group.isDirectory()) continue
    const groupDir = join(root, group.name)
    for (const pkg of readdirSync(groupDir, { withFileTypes: true })) {
      if (!pkg.isDirectory()) continue
      const manifestPath = join(groupDir, pkg.name, ANCHOR_MANIFEST_FILENAME)
      if (!existsSync(manifestPath)) continue
      const origin = relative(repoRoot, manifestPath)
      let raw = null
      try {
        raw = JSON.parse(readFileSync(manifestPath, 'utf8'))
      } catch (error) {
        found.push({
          origin,
          anchors: [],
          errors: [
            `${origin}：不是合法 JSON（${error instanceof Error ? error.message : String(error)}）——读不出来的声明判红，不当作「没有锚」`,
          ],
        })
        continue
      }
      const parsed = parseAnchorManifest(raw, origin)
      found.push({ origin, anchors: parsed.anchors, errors: parsed.errors })
    }
  }
  return found
}

/** 产物侧射程：本机 /Applications ∪ 未打 tag 的 staging 树（与 patch-anchors 同一份决定）。 */
function anchorArtifactTargets() {
  const appDir = join('/', 'Applications', 'DSH Desktop.app')
  const appRoot = appResourcesRoot(appDir)
  const stagingRoot = join(repoRoot, 'packaging', 'staging')
  const stagingVersions = existsSync(stagingRoot)
    ? readdirSync(stagingRoot).filter(
        (version) => appResourcesRoot(join(stagingRoot, version, 'app', 'DSH Desktop.app')) !== null,
      )
    : []
  const scope = selectAnchorTargets({
    stagingVersions,
    taggedVersions: releasedVersions(),
    appInstalled: appRoot !== null,
  })
  const targets = [
    ...(scope.checkInstalledApp && appRoot !== null ? [{ label: '本机 /Applications', root: appRoot }] : []),
    ...scope.scanStaging.flatMap((version) => {
      const root = appResourcesRoot(join(stagingRoot, version, 'app', 'DSH Desktop.app'))
      return root === null ? [] : [{ label: `staging/${version}`, root }]
    }),
  ]
  return { targets, note: scope.note }
}

/**
 * 「按模块 id 取官方 CSS」的读取器（每份产物一个实例，不做跨产物缓存——app 可被替换）。
 *
 * 官方把一个包的模块 CSS 内联在它的 `lib/*.js` 里，所以这里在包目录下**逐个 js 文件**找
 * 模块 id 字面量，不假设入口文件名（`client.js` 与 `index.js` 都出现过）。
 * 读不到时返回**原因**而不是 `null`：三种原因（包不在 / 模块 id 不在 / CSS 常量读不出）
 * 修法完全不同，压成一句「没有这个锚」等于把定位工作丢给下一个读报错的人。
 */
function makeOfficialCssLoader(resourcesRoot) {
  const cache = new Map()
  return (moduleId) => {
    const cached = cache.get(moduleId)
    if (cached !== undefined) return cached
    const lastSlash = moduleId.lastIndexOf('/')
    if (lastSlash <= 0) {
      const bad = { reason: `模块 id 形态不合法：${moduleId}` }
      cache.set(moduleId, bad)
      return bad
    }
    const pkgName = moduleId.slice(0, lastSlash)
    const pkgDir = join(resourcesRoot, 'node_modules', pkgName)
    if (!existsSync(pkgDir)) {
      const missing = { reason: `产物里没有这个包（${pkgName}）——上游改名或换了包` }
      cache.set(moduleId, missing)
      return missing
    }
    const libDir = join(pkgDir, 'lib')
    const files = existsSync(libDir) ? readdirSync(libDir).filter((file) => file.endsWith('.js')) : []
    let sawModuleId = false
    for (const file of files) {
      let source
      try {
        source = readFileSync(join(libDir, file), 'utf8')
      } catch {
        continue
      }
      if (!source.includes(JSON.stringify(moduleId))) continue
      sawModuleId = true
      const css = extractModuleCss(source, moduleId)
      if (css !== null) {
        const hit = { css }
        cache.set(moduleId, hit)
        return hit
      }
    }
    const reason = sawModuleId
      ? `产物里有模块 id ${moduleId}，但它前面的 CSS 常量读不出来——上游改了产物形态`
      : `产物里没有任何 js 文件带模块 id ${moduleId}——上游搬走了这个模块`
    const result = { reason }
    cache.set(moduleId, result)
    return result
  }
}

/**
 * `plugin-ui-anchor-drift` 的编排：把**插件声明的官方类名依赖**对着出货产物核一遍。
 *
 * 记账单位是「一个待核对对象」= 一条 (声明 × 产物) 组合，外加每条清单结构错误算一个：
 * `expected = checked + skipped + failed`（ADR-0102）。射程为空时报 skip，不报通过。
 *
 * @returns {object} gate 读数（canonical 或 legacy 两种合同之一，一个对象只属于一份合同）
 */
function runPluginUiAnchorDriftCheck() {
  const manifests = collectAnchorManifests()
  const declared = manifests.flatMap((manifest) => manifest.anchors)
  const manifestErrors = manifests.flatMap((manifest) => manifest.errors)
  const { targets, note: scopeNote } = anchorArtifactTargets()

  if (targets.length === 0) {
    return {
      passed: true,
      skipped: true,
      violations: [],
      note: `${scopeNote}——本项本次**没有读到任何产物**（不是「锚都在」）`,
    }
  }
  const expected = declared.length * targets.length + manifestErrors.length
  if (expected === 0) {
    return {
      passed: true,
      skipped: true,
      violations: [],
      note: `没有包声明 ${ANCHOR_MANIFEST_FILENAME}（找过 packages/<组>/<包>/）：本项本次**没有量到任何锚**（不是「锚都没问题」）`,
    }
  }

  const violations = [...manifestErrors]
  let checked = 0
  let failed = manifestErrors.length
  const resolvedNames = []
  for (const target of targets) {
    const judged = judgeDeclaredAnchors(declared, makeOfficialCssLoader(target.root))
    checked += judged.checked
    failed += judged.failures.length
    for (const hit of judged.resolved) resolvedNames.push(`${hit.id}=${hit.className}`)
    for (const miss of judged.failures) {
      violations.push(
        `${miss.origin} → ${target.label}：${miss.id}（localName=${miss.localName}）${miss.reason}`,
      )
    }
  }

  const reason = `${scopeNote}；清单 ${manifests.length} 份（${manifests.map((manifest) => manifest.origin).join('、')}）× 产物 ${targets.length} 份`
  return {
    status: failed > 0 ? 'fail' : 'pass',
    expected,
    discovered: expected,
    checked,
    skipped: 0,
    failed,
    typedSkips: [],
    reason: failed > 0 ? `${reason}——解析失败 ${failed} 个` : `${reason}——全部解析出唯一类名`,
    note: `解析出的类名：${resolvedNames.join('，')}`,
    violations,
  }
}

/**
 * `preset-config-schema` 的编排：重活交给子进程（插件 `Config` 的 import 是异步的，
 * 而 `run()` 必须是同步的），本函数只搬读数。
 *
 * 判据自己跳过「已打 tag 的版本」（ADR-0067：已发布产物由归档负责）——不这么做，它对
 * 2.4.1 这类冻结产物会长期判红，而长期判红的下场是被关掉（P-02 的死法）。
 *
 * @returns {{passed: boolean, skipped?: boolean, violations: string[], note: string}}
 */
function runPresetConfigSchemaCheck() {
  const { command, env } = nodeCommand()
  const script = join(repoRoot, 'scripts/gates/preset-config-schema.mjs')
  const result = runScript(repoRoot, `"${command}" "${script}" --json`, 600000, env)
  const stdout = String(result.stdout ?? '').trim()
  // 从后往前找第一条能解析成读数的行：`runScript` 会把输出截到尾部 4000 字节，
  // 所以「最后一行就是 JSON」这个假设本身也要能失效得响亮（下面 parsed === null 那条）。
  let parsed = null
  const lines = stdout.split('\n').filter(Boolean)
  for (let i = lines.length - 1; i >= 0 && parsed === null; i -= 1) {
    const line = lines[i].trim()
    if (!line.startsWith('{')) continue
    try {
      const candidate = JSON.parse(line)
      if (candidate && typeof candidate === 'object' && 'violations' in candidate) parsed = candidate
    } catch {
      // 继续往前找
    }
  }
  if (parsed === null) {
    const text = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim()
    return {
      passed: false,
      violations: [
        `preset-config-schema 未给出可解析的读数（退出码 ${result.code ?? 'null'}）：${text.split('\n').slice(-6).join(' / ') || '（无输出）'}`,
      ],
      note: '判据没有产出读数——按失败处理（「读不到」不是「都合格」）',
    }
  }
  const note = typeof parsed.note === 'string' ? parsed.note : ''
  const violations = Array.isArray(parsed.violations) ? parsed.violations : []
  const total = typeof parsed.violationsTotal === 'number' ? parsed.violationsTotal : violations.length
  if (total > violations.length) {
    violations.push(
      `（另有 ${total - violations.length} 条同类违规未随读数带出——跑 node scripts/gates/preset-config-schema.mjs 看全量）`,
    )
  }
  return {
    passed: parsed.passed === true && violations.length === 0,
    skipped: parsed.skipped === true,
    violations,
    note,
  }
}

/** Run one node:test process over a related contract suite. */
function runNodeTestFiles(relPaths, failureLabel, timeoutMs = 120000) {
  const { command, env } = nodeCommand()
  const scripts = relPaths.map((relPath) => `"${join(repoRoot, relPath)}"`).join(' ')
  const result = runScript(repoRoot, `"${command}" --test ${scripts}`, timeoutMs, env)
  if (result.code === 0) return { passed: true, violations: [] }
  return {
    passed: false,
    violations: describeTestRunFailure({
      result,
      scriptPath: relPaths.join(' '),
      failureLabel,
    }),
  }
}

function commandFailure(label, result) {
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim().split('\n').slice(-8).join(' / ')
  const code = result.code === null ? '未给出退出码' : `退出码 ${result.code}`
  const note = result.note === undefined ? '' : `；${result.note}`
  return `${label} 失败（${code}${note}）${output === '' ? '' : `：${output}`}`
}

/**
 * Sage 默认门禁只跑自有壳的可构建性，不遍历 legacy packages。
 *
 * The test step is TWO segments with their own budgets (2026-10-23). Measured: the whole suite
 * took 227 s against a 300 s budget, and eleven of its specs each spawn a real Electron/Host/app
 * process for 30–180 s. One slow launch under load pushed the single step over budget and it then
 * reported all 2829 tests as failed — a granularity defect, not a code defect: a window probe
 * timing out says nothing about the 2782 unit tests beside it.
 *
 * Segment budgets are sized from measurement, not guessed: light 22 s (budget 180 s, 8x), electron
 * 277 s serialised (budget 600 s, 2x). A timeout in either still fails the gate; it just fails the
 * segment that actually ran out, under its own name.
 */
function runSageShellQuality() {
  const shellRoot = join(repoRoot, 'apps', 'sage-shell')
  const violations = []
  for (const step of ['typecheck', 'build']) {
    const result = runScript(shellRoot, `pnpm run ${step}`, 300000)
    if (result.code !== 0) violations.push(commandFailure(`apps/sage-shell ${step}`, result))
  }
  for (const [step, budget] of [['test', 180000], ['test:electron', 600000]]) {
    const result = runScript(shellRoot, `pnpm run ${step}`, budget)
    if (result.code !== 0) violations.push(commandFailure(`apps/sage-shell ${step}`, result))
  }
  return {
    passed: violations.length === 0,
    violations,
    note: '已依次执行 Sage Shell typecheck → build → test；未遍历 legacy packages',
  }
}

/** Sage packaging quick gate only executes manifest-declared pure contract tests. */
function runSagePackagingContractTests() {
  const manifest = checkSagePackagingContractManifest(repoRoot)
  if (manifest.status !== 'pass') {
    return {
      status: 'fail',
      expected: SAGE_PACKAGING_PURE_TEST_COUNT,
      discovered: SAGE_PACKAGING_PURE_TEST_COUNT,
      checked: 0,
      skipped: 0,
      failed: SAGE_PACKAGING_PURE_TEST_COUNT,
      typedSkips: [],
      reason: 'Sage packaging 测试分母无效，pure 合同未执行',
      violations: manifest.violations,
      note: manifest.note,
    }
  }
  const { command, env } = nodeCommand()
  const result = runScript(
    repoRoot,
    `"${command}" packaging-sage/tests/run-contract-tests.mjs`,
    120000,
    env,
  )
  const passed = result.code === 0
  return {
    status: passed ? 'pass' : 'fail',
    expected: SAGE_PACKAGING_PURE_TEST_COUNT,
    discovered: SAGE_PACKAGING_PURE_TEST_COUNT,
    checked: passed ? SAGE_PACKAGING_PURE_TEST_COUNT : 0,
    skipped: 0,
    failed: passed ? 0 : SAGE_PACKAGING_PURE_TEST_COUNT,
    typedSkips: [],
    reason: passed
      ? `Sage packaging pure 合同 ${SAGE_PACKAGING_PURE_TEST_COUNT}/${SAGE_PACKAGING_PURE_TEST_COUNT} 通过`
      : 'Sage packaging pure 合同失败',
    violations: passed ? [] : [commandFailure('Sage packaging pure 合同', result)],
    note: '只执行 pure 层；platform/input/live 均未进入 quick gate，且不读取 packaging-sage/staging/input',
  }
}

/** BASE-05 路径行为自测；不执行 assemble，不生成 DMG。 */
function runSageBasePathSelftests() {
  const suite = runNodeTestFiles([
    'scripts/gates/sage-base-path-hygiene.test.mjs',
    'packaging/scripts/rewrite-file-deps.test.mjs',
    'packaging/scripts/completeness-vendor.test.mjs',
    'scripts/gates/profile-coverage.test.mjs',
    'scripts/jev/egress-boundary.test.mjs',
  ], 'Sage BASE 动态仓根与 legacy packaging 路径卫生自测失败', 300000)
  const syntax = runScript(repoRoot, 'bash -n packaging/assemble.sh', 120000)
  const violations = [...suite.violations]
  if (syntax.code !== 0) violations.push(commandFailure('bash -n packaging/assemble.sh', syntax))
  return {
    passed: violations.length === 0,
    violations,
    note: '只验证动态仓根、file: 改写和 assemble 语法；没有执行 legacy 打包或 DMG 接线',
  }
}

/** 只跑探针射程自测；不检查探针的读写副作用，也不检查硬编码机器路径。 */
function runTestProbeScopeSelftest() {
  return runNodeTestFiles(
    ['scripts/gates/test-probe-scope.test.mjs'],
    '临时探针射程自测失败',
    120000,
  )
}

function runSageAssetsCheck() {
  const { command, env } = nodeCommand()
  const script = join(repoRoot, 'scripts', 'generate-sage-assets.mjs')
  const result = runScript(repoRoot, `"${command}" "${script}" --check`, 120000, env)
  return {
    passed: result.code === 0,
    violations: result.code === 0 ? [] : [commandFailure('Sage 候选资产一致性检查', result)],
    note: '只检查已生成资产与 manifest；资产 releaseGate 仍由 manifest 的 blocked 状态决定',
  }
}

/**
 * 收集 `docs-link-integrity` 要校验的文档：`docs/` 全部 Markdown + 仓库根的两份。
 *
 * 范围是刻意的：包内文档（各包的 `docs/`、`packaging/` 下的 Markdown）是另一个面，
 * 未纳入本项。边界写在 `scripts/gates/docs-links.mjs` 的模块注释里。
 * @returns {Array<{path: string, text: string}>}
 */
/**
 * 收集安装后归一化的扫描射程（仓库根相对路径）。
 *
 * 只收源码后缀、跳过 node_modules 与 .git：判据是「这些符号在源码里只有一个 function 定义」，
 * 编译产物（apps/sage-shell/lib）是同一份源码的派生物，把它们计入会让每个符号恒有多处定义。
 */
function collectProfileNormalizationSources() {
  const out = []
  const walk = (dir) => {
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full)
        continue
      }
      if (!/\.(?:ts|tsx|mjs|js)$/u.test(entry.name)) continue
      // Test files legitimately contain source-shaped fixture strings; counting them as a second
      // implementation would red the gate on its own fixtures and teach people to ignore it.
      if (/\.test\.(?:ts|tsx|mjs|js)$/u.test(entry.name)) continue
      out.push(relative(repoRoot, full).split(sep).join('/'))
    }
  }
  for (const root of NORMALIZATION_SCAN_ROOTS) walk(join(repoRoot, root))
  return out.sort()
}

function collectDocFiles() {
  const out = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.md')) out.push({ path: relative(repoRoot, full), text: readFileSync(full, 'utf8') })
    }
  }
  walk(join(repoRoot, 'docs'))
  for (const rel of ['AGENTS.md', 'README.md']) {
    if (existsSync(join(repoRoot, rel))) out.push({ path: rel, text: readFileSync(join(repoRoot, rel), 'utf8') })
  }
  return out
}

/**
 * 收集受管包 node_modules 顶层作用域内的符号链接及其可达性。
 * @returns {Array<{from: string, target: string, exists: boolean}>}
 */
function collectDependencyLinks() {
  const links = []
  for (const entry of collectManifests()) {
    if (entry.dir === '.') continue
    const modulesDir = join(repoRoot, entry.dir, 'node_modules')
    if (!existsSync(modulesDir)) continue
    for (const scope of readdirSync(modulesDir)) {
      if (!scope.startsWith('@')) continue
      const scopeDir = join(modulesDir, scope)
      if (!statSync(scopeDir).isDirectory()) continue
      for (const pkg of readdirSync(scopeDir)) {
        const linkPath = join(scopeDir, pkg)
        if (!lstatSync(linkPath).isSymbolicLink()) continue
        const target = readlinkSync(linkPath)
        links.push({
          from: `${entry.dir}/node_modules/${scope}/${pkg}`,
          target,
          exists: existsSync(linkPath),
        })
      }
    }
  }
  return links
}

/**
 * 判断仓库里某个路径有没有被 git 跟踪（至少一个文件）。
 * 用于 package-scripts 的顺序判据：产物入库与否决定 build 该在 test 之前还是之后。
 * @param {string} relPath 仓库相对路径
 * @returns {boolean} 是否有被跟踪的文件
 */
function isGitTracked(relPath) {
  try {
    const out = execFileSync('git', ['-C', repoRoot, 'ls-files', '--', relPath], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    return out.trim() !== ''
  } catch {
    return false
  }
}

/**
 * 逐个运行受管包声明的 typecheck / test / build 脚本，收集真实退出码。
 * 只用于 full 模式：逐包执行耗时较长，且需要各包 node_modules 已安装。
 *
 * 顺序不是固定的：产物（main 指向的根目录，通常 lib/）未入库时按
 * typecheck → build → test，已入库时按 typecheck → test → build。
 * 判据与实测见 ADR-0055 与 scripts/gates/dependency-reproducibility.mjs 的 packageScriptOrder。
 * @returns {Array<{relPath: string, scripts: Record<string, string>, results: Record<string, {code: number|null, stdout: string, stderr: string, note?: string}>}>}
 */
function runPackageScripts() {
  const timeoutMs = 180000
  return collectManifests()
    .filter((entry) => entry.dir !== '.')
    .map((entry) => {
      const scripts = entry.manifest.scripts ?? {}
      const results = {}
      const order = packageScriptOrder({
        hasBuild: Boolean(scripts.build),
        buildOutputTracked: isGitTracked(join(entry.dir, buildOutputRoot(entry.manifest))),
      })
      for (const key of order) {
        if (!scripts[key]) continue
        results[key] = runScript(join(repoRoot, entry.dir), scripts[key], timeoutMs)
      }
      return { relPath: entry.dir, scripts, results }
    })
    .filter((entry) => Object.keys(entry.results).length > 0)
}

/**
 * 判断某仓库相对路径的文件是否已存在于 git HEAD（未入库即处于初始登记引导期）。
 * @param {string} relPath 仓库根相对路径
 * @returns {boolean}
 */
function baselineFileExists(relPath) {
  try {
    execFileSync('git', ['-C', repoRoot, 'cat-file', '-e', `HEAD:${relPath}`], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

/**
 * 从 git HEAD 读取某个 JSON 基线文件；文件尚未入库或仓库尚无提交时返回空数组。
 *
 * 「冻结基线 = HEAD 版本，工作区比 HEAD 多即为新增」是 `exemptions-frozen` 与
 * `theme-tokens-baseline-frozen` 共用的口径——**不必另存一份快照文件**，也就不会
 * 出现「快照与基线各说一套」的第二个家（ADR-0009）。
 * @param {string} relPath 仓库根相对路径
 * @returns {Array<Record<string, unknown>>}
 */
function readBaselineFile(relPath) {
  try {
    const text = execFileSync('git', ['-C', repoRoot, 'show', `HEAD:${relPath}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    return JSON.parse(text)
  } catch {
    return []
  }
}

/** 列出 docs/adr 下的 ADR 文件（仓库根相对路径）。 */
function listAdrFiles() {
  const dir = join(repoRoot, 'docs', 'adr')
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((name) => /^ADR-\d{4}\.md$/.test(name))
    .sort()
    .map((name) => `docs/adr/${name}`)
}

/** 收集仓库根与全部受管包；实现位于可注入 repo root 的单一事实源。 */
function collectManifests() {
  return collectManagedManifests(repoRoot)
}

/**
 * 组装 `package-files-coverage` 的输入：受管包（根包不参与——它不是交付单位）
 * 的磁盘文件/目录清单，加上一个**注入**的文件读取器。
 *
 * 读取器由装配处提供而不是让判定器自己去读盘，是 QG-006A 的隔离契约：
 * 判定器保持纯函数，测试可以喂内存树，不必先造一棵真树。
 * @returns {Array<{relPath: string, manifest: Record<string, unknown>, files: Set<string>, dirs: Set<string>, readSource: (relPath: string) => string|null}>}
 */
function collectPackageTrees() {
  return collectManifests()
    .filter((entry) => entry.dir !== '.')
    .map((entry) => {
      const dir = join(repoRoot, entry.dir)
      const { files, dirs } = listPackageTree(dir)
      return {
        relPath: entry.dir,
        manifest: entry.manifest,
        files: new Set(files),
        dirs: new Set(dirs),
        readSource: createFileSource(dir),
      }
    })
}

/** 读取子模块实际 HEAD；未初始化或不可读时返回 undefined。 */
function submoduleHead() {
  const path = join(repoRoot, 'vendor', 'dsh-desktop', 'deepseek-harness')
  try {
    return execFileSync('git', ['-C', path, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  } catch {
    return undefined
  }
}

function readIfExists(path) {
  return existsSync(path) ? readFileSync(path, 'utf8') : ''
}

/**
 * 判定器读仓库相对路径文本；读不到返回 null（区别于空文件）。
 *
 * 判定器保持纯函数、读取器由装配处注入，是 QG-006A 的隔离契约：测试可以喂内存树，
 * 不必先造一棵真树。这里的 `null` 必须是「读不到」而不是「读到了空内容」——
 * 入口文件缺失与入口文件为空是两件事，前者要判红。
 */
function readRepoText(relPath) {
  try {
    const target = join(repoRoot, relPath)
    return existsSync(target) ? readFileSync(target, 'utf8') : null
  } catch {
    return null
  }
}

/** 读绝对路径文本；读不到返回 null（区别于空文件）。 */
function readAbsText(path) {
  try {
    return existsSync(path) ? readFileSync(path, 'utf8') : null
  } catch {
    return null
  }
}

/**
 * 跑一个 profile 断言面（QG-004）。
 *
 * 三个面（metadata / files / bundle）**共用同一个期望集**，各自结账、互不代替：
 * 「内嵌副本元数据一致」不能推出「装载点字节一致」，反过来也一样。
 * 期望集来自「这份 profile 声明了什么」而不是「目标目录里有什么」——后者会让
 * 缺件的包从分母里掉出去，那正是 QG-004 的 Red 形状。
 *
 * @param {'metadata'|'files'|'bundle'} target
 * @returns {object} 规范门禁结果
 */
function runProfileTarget(target) {
  const profileDir = join(process.env.HOME ?? '', '.dsh', 'profiles', 'desktop')
  if (!existsSync(profileDir)) {
    // 唯一允许的 skip：profile 根整体不存在。根在、node_modules 或 vendor 不在，
    // 都走 summaryTarget 的判红分支——那份清单声明了 file: 依赖，安装没落到位
    // 就意味着应用加载不到这些包。
    return {
      status: 'skip',
      expected: 1,
      discovered: 0,
      checked: 0,
      skipped: 1,
      failed: 0,
      typedSkips: [{
        type: 'profile-root-absent',
        count: 1,
        reason: `可选 profile 根不存在（${profileDir}）——本项未核对任何包`,
      }],
      reason: 'profile 根不存在',
      violations: [],
    }
  }

  const manifest = readProfileManifest({ readText: readAbsText, profileDir })
  const packages = collectManifests()
  const byRelPath = new Map(packages.filter((entry) => entry.relPath !== '.').map((entry) => [entry.relPath, entry]))
  const set = buildExpectedSet({
    profileDir,
    repoRoot,
    dependencies: manifest.ok ? manifest.dependencies : {},
    packages,
  })

  const judge = (item) => {
    const entry = byRelPath.get(item.relPath)
    const files = entry?.manifest.files ?? []
    if (target === 'metadata') {
      // 内嵌副本的 name 用**完整相对路径**：basename 在报错里认不出是哪个包。
      return checkProfileMetadata([{ name: item.relPath, sourceDir: item.sourceDir, targetDir: item.vendorDir }])
    }
    if (target === 'files') {
      return checkProfileFilesSync([{ name: item.name, sourceDir: item.sourceDir, targetDir: item.loadDir, files }])
    }
    return checkProfileBundleSync([{ name: item.name, sourceDir: item.sourceDir, targetDir: item.loadDir, files }])
  }

  return summarizeTarget({ target, profileDir, exists: existsSync, manifest, set, judge })
}

/**
 * 已打 tag 的版本号（去掉 `v` 前缀）。
 *
 * 这是「某版本已发布」的**权威家**（ADR-0058：清单入库 → 打 tag，tag 才担保得住字节），
 * 给 `patch-anchors` 定射程用：打过 tag 的版本不再由发布前门禁度量。
 *
 * 读不到 tag（浅克隆、新克隆、git 不可用）时返回空数组——**默认错误方向选「多量」**：
 * 判据宁可多量几棵已发布的树，也不能因为读不到 tag 而把一棵待发布的新树放行。
 *
 * @returns {string[]}
 */
function releasedVersions() {
  try {
    return execFileSync('git', ['-C', repoRoot, 'tag', '--list', 'v*'], { encoding: 'utf8' })
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((tag) => tag.replace(/^v/, ''))
  } catch {
    return []
  }
}

/**
 * 已入库的发布清单里的版本号（`release/<版本>.sha256`，进 git，ADR-0058）。
 * 缺失或不可读时返回空数组——调用方据此判「射程为空」（ADR-0076）。
 */
function publishedManifests() {
  try {
    const dir = join(repoRoot, 'release')
    if (!existsSync(dir)) return []
    return readdirSync(dir)
      .filter((name) => /^[0-9]+\.[0-9]+\.[0-9]+\.sha256$/.test(name))
      .map((name) => name.replace(/\.sha256$/, ''))
  } catch {
    return []
  }
}

/**
 * 递归列出目录下的文件（相对路径），供 `dmg-layout-doc` 的 R6 判嵌套链接是否随包。
 *
 * 深度上限 6 层：交付载荷最多两层（`tools/`、`LUTE Setup.app/Contents/…`），
 * 而挂载卷上不该有更深的树。读不到的那一支返回空数组——**不猜**，
 * 由判据那边如实计入「未核」，而不是拿「顶层目录在」冒充「里面的文件在」。
 * @param {string} root 目录（挂载卷或 payload 根）
 * @param {string} [relPrefix] 当前相对前缀
 * @param {number} [depth] 当前深度
 * @returns {string[]} 相对路径列表（文件，不含目录本身）
 */
function listFilesRecursive(root, relPrefix = '', depth = 0) {
  if (depth > 6) return []
  let entries
  try {
    entries = readdirSync(join(root, relPrefix), { withFileTypes: true })
  } catch {
    return []
  }
  const out = []
  for (const entry of entries) {
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name
    // 符号链接按文件算（`isDirectory()` 对链接返回 false）——交付载荷里没有链接目录。
    if (entry.isDirectory()) out.push(...listFilesRecursive(root, rel, depth + 1))
    else out.push(rel)
  }
  return out
}

/**
 * 读取 live profile 的已安装依赖表 —— **已删除**。
 *
 * 它曾经是三个 profile 门禁的唯一输入，而它的失败路径是
 * `catch { return {} }`：JSON 坏了与「没有 file: 依赖」返回同一个值。
 * 2026-09-17 实测（QG-004 的 Red）：把 profile package.json 写成截断的 JSON，
 * 三个 profile 门禁**全部绿**，`profile-bundle-sync` 的读数还是「对比 0/0 个
 * file: 依赖」。它的射程守卫（`fileDeps > 0`）防的是「声明了却一个都没对上」，
 * 防不住「声明本身就没了」。
 *
 * 现在由 `gates/profile-coverage.mjs` 的 `readProfileManifest()` 负责，解析失败
 * **直接判红**。这里刻意不留一个同名的「安全版本」——留着就会被下一次顺手用回去，
 * 而它的失败路径正是这轮要收掉的东西。
 */

function parseArgs(argv) {
  let mode = 'quick'
  let scope = 'sage'
  let list = false
  let json = false
  let requireNoSkip = false
  let attest = null
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--list') list = true
    else if (argv[i] === '--json') json = true
    else if (argv[i] === '--require-no-skip') requireNoSkip = true
    else if (argv[i] === '--attest') {
      // `--attest` 可带值（被见证的命令，默认 node scripts/gate.mjs）；
      // 不带值时也要能识别，所以先看下一个参数是不是另一个开关。
      if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) {
        attest = argv[i + 1]
        i += 1
      } else {
        attest = `${join(repoRoot, 'scripts', 'gate.mjs')}`
      }
    } else if (argv[i] === '--scope') {
      if (argv[i + 1] === undefined) return { error: '--scope 缺少值（sage）' }
      scope = argv[i + 1]
      i += 1
    } else if (argv[i] === '--mode') {
      if (argv[i + 1] === undefined) return { error: '--mode 缺少值（quick / full）' }
      mode = argv[i + 1]
      i += 1
    } else {
      return { error: `未知参数：${argv[i]}` }
    }
  }
  if (!SCOPES.includes(scope)) return { error: `未知 scope：${scope}（可用：${SCOPES.join(' / ')}）` }
  if (!MODES.includes(mode)) return { error: `未知模式：${mode}（可用：${MODES.join(' / ')}）` }
  return { mode, scope, list, json, requireNoSkip, attest }
}

/**
 * 某包入库的 lib/types 文件清单。
 * @param {string} dir 包相对路径
 * @returns {string[]}
 */
function trackedTypeFiles(dir) {
  const output = execFileSync('git', ['-C', repoRoot, 'ls-files', `${dir}/lib/types`], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  return output.split('\n').filter(Boolean)
}

/**
 * 跑一次只读保护面审计（QG-008）。
 *
 * 分三种结果，**不合并**：`ok`（与声明全等）、`mismatch`（拿得到读数但不符）、
 * `no-reading`（gh 不存在 / 未认证 / 网络不可用 / 声明读不到）。第三种必须能与前两种
 * 分开——把「没读到」混进「不符」会让人以为已经比对过，混进「通过」更糟（卡面负例）。
 *
 * @returns {{status: 'ok'|'mismatch'|'no-reading', exitCode: number, violations: string[], facts: object, authority: string, declarationPath: string, reason?: string}}
 */
function runRulesetAudit() {
  const script = join(repoRoot, 'scripts', 'gates', 'audit-rulesets.mjs')
  // 走 `nodeCommand()` 的 env 而不是裸 `process.execPath`：后者在 pnpm 下是宿主 Electron，
  // 子进程会「退出码 0 且没有输出」（ADR-0040 / P-02）。第一版就是这么写的，
  // 被门禁自己的 `node-interpreter` 判据当场抓住——判据拦住了它本来要拦的那种事故。
  const { command, env } = nodeCommand()
  const result = runScript(repoRoot, `"${command}" "${script}" --json`, 120000, env)
  let payload = null
  try {
    payload = JSON.parse(result.stdout ?? '')
  } catch {
    payload = null
  }
  const fallback = {
    authority: 'L2-readonly-api',
    declarationPath: 'scripts/gates/ruleset-declaration.json',
  }
  if (payload === null) {
    return {
      status: 'no-reading',
      exitCode: 2,
      violations: [],
      facts: {},
      ...fallback,
      reason: (result.stderr ?? '').trim().split('\n')[0] || `审计脚本没有输出可解析的 JSON（退出码 ${String(result.code)}）`,
    }
  }
  return {
    status: payload.exitCode === 0 ? 'ok' : payload.exitCode === 1 ? 'mismatch' : 'no-reading',
    exitCode: payload.exitCode,
    violations: payload.violations ?? [],
    facts: payload.facts ?? {},
    authority: payload.authority ?? fallback.authority,
    declarationPath: payload.facts?.declarationPath ?? fallback.declarationPath,
    reason: payload.exitCode === 2 ? (payload.violations ?? []).join('；') : undefined,
  }
}

/**
 * 量一量被见证仓库在一小段时间内是不是**没有别的写入者**（QG-006B 的前置判定）。
 *
 * 为什么需要它：并发稳定性读数只有在「这段时间没有别人在写」时才有意义，而本工作树
 * 长期有多个会话同时写（实测三次里两次命中：本会话、Codex 会话、另一个 agent 会话）。
 * 与其让读的人自己分辨「红的是门禁还是邻居」，不如先量一次安静度，把「无读数」与
 * 「读数为通过」分成两种结果（ADR-0102）。
 *
 * 探测刻意很短：4 次快照、间隔 3 秒。它只负责说「现在不干净」，不负责证明「接下来干净」——
 * 后者由 10 轮见证自己用 before/after 判。
 *
 * @param {string} repoRoot 被见证的仓库根
 * @returns {{quiet: boolean, probes: number, diffs: string[], witness: string}}
 */
function measureQuietWindow(repoRoot) {
  const probes = 4
  const gapMs = 3000
  let previous = snapshotRepo(repoRoot)
  const diffs = []
  for (let index = 1; index < probes; index += 1) {
    // 同步等待：门禁的校验循环是同步的，而探测必须夹在两次快照之间。
    // 用 `Atomics.wait` 而不是起 `sleep` 子进程——后者每轮要 fork 一次，
    // 在一个只为「量安静度」的探测里不值得。
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, gapMs)
    const current = snapshotRepo(repoRoot)
    const verdict = snapshotIdentical(previous, current)
    for (const diff of verdict.diffs) diffs.push(`${diff.kind}:${diff.path}`)
    previous = current
    if (diffs.length > 0) break
  }
  return {
    quiet: diffs.length === 0,
    probes,
    diffs: [...new Set(diffs)].slice(0, 5),
    witness: 'node scripts/gate.mjs --attest <目标> --mode full --json 可对同一副本复算同一份快照契约',
  }
}

/**
 * `--attest`：见证一次门禁运行，证明它没有改动被见证的仓库（QG-006B）。
 *
 * 为什么这个入口必须由门禁自己提供、而不是只存在于测试里：CI（QG-007）要在
 * **独立 runner** 上用同一份快照契约复算同一件事，而测试文件在 runner 上不是
 * 一个可调用的契约面。快照格式、声明根集合与差异类型都来自
 * `scripts/lib/repo-snapshot.mjs`，此处只负责「跑一次、比两次、说人话」。
 *
 * 证据写在见证者自己的临时根里，**不写回被见证的仓库**——否则见证本身就成了
 * 它要测的那种副作用。
 * @param {string} target 被见证的可执行文件
 * @param {string} mode quick/full，作为 `--mode` 传给被见证的命令
 * @param {boolean} json
 * @param {string} scope
 * @param {boolean} requireNoSkip
 * @returns {Promise<number>} 退出码
 */
async function runAttestation(target, mode, json, scope, requireNoSkip) {
  const { attestCommand } = await import('./lib/repo-attest.mjs')
  const { mkdtempSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')

  const witnessRoot = mkdtempSync(join(tmpdir(), 'gate-attest-'))
  const verdict = await attestCommand({
    repoRoot,
    command: process.execPath,
    args: [target, '--scope', scope, '--mode', mode, '--json', ...(requireNoSkip ? ['--require-no-skip'] : [])],
    tmpRoot: witnessRoot,
    timeoutMs: 30 * 60 * 1000,
  })
  const report = {
    schemaVersion: 1,
    kind: 'gate-attestation',
    scope,
    mode,
    target,
    witnessRoot,
    authority: 'L2-local',
    outcome: verdict.outcome,
    exitCode: verdict.exitCode,
    exitSignal: verdict.exitSignal,
    identical: verdict.identical,
    unexplained: verdict.unexplained,
    concurrentActivity: verdict.concurrentActivity,
    beforeDigest: verdict.beforeDigest,
    afterDigest: verdict.afterDigest,
    diffCount: verdict.diffCount,
    diffs: verdict.diffs,
    plan: verdict.plan,
  }
  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  } else {
    process.stdout.write(
      `${verdict.identical ? 'ok' : 'fail'} 见证 ${target}（mode=${mode}）：`
      + `before=${verdict.beforeDigest.slice(0, 16)} after=${verdict.afterDigest.slice(0, 16)} `
      + `identical=${verdict.identical} 差异=${verdict.diffCount}\n`,
    )
    for (const diff of verdict.diffs) {
      process.stdout.write(`     - ${diff.kind} ${diff.path}\n`)
    }
    process.stdout.write(`     见证者临时根（证据，不入库）：${witnessRoot}\n`)
  }

  // 通过时把见证者根收掉，判红时**留着**。
  //
  // 这条不是顺手加的：本卡在自己的结论里刚数过「2,066 个残留根来自从不清理的临时目录」，
  // 而 `--attest` 每次成功都会建一个空根——不清理就是同一个缺陷换了个地方复发。
  // 反向的那一半同样重要：判红时留下的证据是「为什么红」的唯一现场，删掉它等于
  // 把失败变成一句无法复查的话。
  if (verdict.identical) {
    try {
      rmSync(witnessRoot, { recursive: true, force: true })
    } catch { /* 删不掉不影响判定；临时目录不是判据面 */ }
  }
  report.witnessRootRetained = !verdict.identical
  return verdict.identical ? 0 : 1
}

/** 程序入口：解析参数、跑校验、按失败数设置退出码。 */
async function main() {
  const { mode, scope, list, json, requireNoSkip, attest, error } = parseArgs(process.argv.slice(2))
  if (error) {
    process.stderr.write(`${error}\n`)
    process.exitCode = 2
    return
  }
  let scopedChecks
  try {
    scopedChecks = checksForScope(scope)
  } catch (failure) {
    process.stderr.write(`${failure instanceof Error ? failure.message : String(failure)}\n`)
    process.exitCode = 2
    return
  }
  if (attest !== null) {
    // 异步入口：见证要等子进程真的结束（含信号路径），不能靠顶层 await 之外的
    // 同步流程。退出码由 runAttestation 决定，与门禁自身的失败数分开。
    runAttestation(attest, mode, json, scope, requireNoSkip).then((code) => {
      process.exitCode = code
    }, (failure) => {
      process.stderr.write(`见证失败：${failure?.message ?? String(failure)}\n`)
      process.exitCode = 2
    })
    return
  }
  if (list) {
    const checks = scopedChecks.map((check) => ({
      name: check.name, modes: check.modes ?? MODES,
      ...(check.strictOnly ? { strictOnly: true } : {}),
    }))
    process.stdout.write(json
      ? `${JSON.stringify({ schemaVersion: 1, kind: 'gate-list', scope, checks }, null, 2)}\n`
      : `${checks.map((check) => check.name).join('\n')}\n`)
    return
  }

  // A timeout or SIGKILL skips the `finally` in runtime-artifact-attestation.ts.
  // Sweep only roots older than any live run, before the checks start.
  const staleAttestationRoots = cleanupStaleAttestationDirs()
  if (staleAttestationRoots.removed.length > 0 || staleAttestationRoots.failed.length > 0) {
    process.stderr.write(
      `gate: attestation temp janitor removed ${staleAttestationRoots.removed.length} stale root(s)`
      + `${staleAttestationRoots.failed.length > 0 ? `, ${staleAttestationRoots.failed.length} failed` : ''}\n`,
    )
  }

  // 分母的两半由**同一个谓词**推出：跑哪些（`isCheckActive`）与哪些没跑
  // （`computeNotCovered` = 它的补集）。两者一旦各写各的，就会出现「既没跑、
  // 也没报未覆盖」的项，而守恒（跑到的 + 未覆盖的 = 注册表全量）正是这条读数
  // 唯一的判据（ADR-0102）。
  const active = scopedChecks.filter((check) => isCheckActive(check, mode, { requireNoSkip }))
  // 未被本模式覆盖的校验项（`scripts-runnable` 等 7 条是 full-only）。它们不进入分母，
  // 因此必须**在读数里被说出来**：否则「75/76 项通过」会被读成「门禁看过了 76 项，
  // 其余不存在」，而实际是这个模式根本没碰过它们。2026-09-16 的 typecheck 回归
  // （10 处 TS2339 + 6 处测试类型错）正是这样对提交前门禁隐形的——只跑了 quick 就
  // 声称通过，是 P-04 的变体。
  const notCovered = computeNotCovered(scopedChecks, mode, { requireNoSkip })
  const report = await runGateChecks(active, { requireNoSkip, notCovered })
  if (json) {
    process.stdout.write(`${JSON.stringify({
      schemaVersion: 1,
      kind: 'gate-report',
      scope,
      mode,
      requireNoSkip,
      summary: report.summary,
      results: report.results,
    }, null, 2)}\n`)
  } else {
    process.stdout.write(`gate scope=${scope} mode=${mode}\n`)
    for (const result of report.results) {
      const label = result.status === 'pass' ? 'ok  ' : result.status === 'skip' ? 'skip' : 'fail'
      const accounting = `expected=${result.expected}, discovered=${result.discovered}, checked=${result.checked}, skipped=${result.skipped}, failed=${result.failed}`
      process.stdout.write(`${label} contract ${result.name} [${accounting}]（${result.note ?? result.reason}）\n`)
      if (result.status === 'fail') {
        for (const violation of result.violations) process.stdout.write(`     - ${violation}\n`)
        if (result.remediation) process.stdout.write(`     → ${result.remediation}\n`)
      }
    }

    // 汇总行（含「未核对 N 项（不是通过）」的独立句）由 `gate-result.mjs` 渲染：
    // 写在本文件里的逻辑**没有任何门禁测得到**（导入即执行 `main()`），P-17 的
    // 修复必须由 `gate-result-selftest` 守着，否则下一次被顺手删掉时不会有红灯。
    // 分母的另一半（本模式没跑到的项）用 `MODES` 的反集算，而不是写死「full」——
    // 射程随模式集合变化，写死会在加第三个模式时静默说谎（P-06）。
    const otherModes = [
      ...MODES.filter((candidate) => candidate !== mode),
      ...(!requireNoSkip && scopedChecks.some((check) => check.strictOnly) ? ['strict'] : []),
    ].join('/')
    for (const line of renderGateSummary(report.summary, { mode, otherModes })) {
      process.stdout.write(`${line}\n`)
    }
  }
  process.exitCode = report.exitCode
}

main().catch((failure) => {
  // An awaited check can reject outside the per-check try/catch (e.g. the runner itself throws).
  // Exit non-zero: a gate that could not run must never read as a pass (P-01).
  process.stderr.write(`门禁运行失败：${failure?.message ?? String(failure)}\n`)
  process.exitCode = 2
})
