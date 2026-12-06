---
title: Sage 分支合并方案（2026-12-06 读数）
doc_type: workflow
module: process
topic: branch-merge-governance
status: proposed
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# Sage 分支合并方案

本文件是 2026-12-06 的分支现状读数与合并方案。它不改动任何代码。

- 规格面：[分支合并治理规格](../specs/2026-12-06-branch-merge-governance-spec.md)（下文简称「规格 §x」）。
- 票据面：[分支合并执行票据](2026-12-06-branch-merge-governance-tickets.md)（下文简称「票据 BM-xx」）。
- 决策面：[ADR-0624](../adr/ADR-0624.md)。
- 决策记录：[Note](../notes/proposed/process/2026-12-06-branch-merge-governance.md)。

## 1. 目标与授权边界

目标：让 `main` 重新成为当前事实的主干，并让 29 个分支引用有明确处置。

本轮授权只覆盖本方案文档的撰写。下列动作不在本轮授权内：

- 切换分支、合并、推送、删除分支、清理 worktree、丢弃 stash。
- 改动 `apps/sage-shell/`、`scripts/`、`packaging-sage/` 下的任何文件。
- 运行 `pnpm run gate:full`、打包、公证、安装。

上述动作需要单独授权，并且按票据 BM-01 起顺序执行。

## 2. 读数（2026-12-06）

所有读数取自本机命令输出。命令与其输出在本文件第 3 节逐条对应。

| 读数项 | 值 |
| --- | --- |
| 仓根 | `/Users/pray/project/Sage_hub/Sage`（`git rev-parse --show-toplevel`） |
| 远端 | `origin` = `https://github.com/zjgulai/Sanbao` |
| `main` | `6a519dc3a`，2026-11-26，`origin/main` 与之同 SHA |
| 当前分支 | `feat/sage-ui-admission-batches-20261206`，HEAD = `1f71cccdd`，2026-12-06 |
| `main` 与 HEAD 的关系 | `main` 是 HEAD 的祖先；ahead 162，behind 0 |
| 162 个提交的体量 | 1530 个文件，+101409 / −16012 行 |
| 本地分支数 | 23 |
| 远端分支数 | 6（不含 `origin/HEAD`） |
| worktree 登记数 | 18（其中 14 个 prunable，3 个活体） |
| stash 数 | 6 |
| 脏文件数 | 1 到 2（读数期间换了两次：`local-system-runners.ts` → `host/index.ts` → `mcp.ts` 与 `mcp.spec.ts`） |
| 门禁（quick）终态 | 退出码 1，61/66 项通过，5 项失败，2 项未覆盖 |

提交类型分布（162 个提交）：feat 53、docs 51、refactor 31、fix 15、chore 7、merge 3、wip 1、perf 1。涉及 ADR 编号 53 个，范围 ADR-0542 至 ADR-0609。

## 3. 逐层剖析

### 3.1 L1 提交层：主干落后，但不是分叉

`git rev-list --count main..HEAD` = 162，`git rev-list --count HEAD..main` = 0。`git merge-base --is-ancestor main HEAD` 成立。

这意味着两件事：

1. `main` 上没有任何 HEAD 不包含的提交。合并不存在「两边都改过同一处」的内容冲突面。
2. 162 个提交构成一条线性历史。任何保留这 162 个 SHA 的合并方式都能让发布证据链保持有效。

2026-11-13 的历史重写记录（[Note](../notes/implemented/process/2026-11-13-main-history-rewrite-and-force-push.md)）显示本仓已经因为大文件误提交重写过 main 历史，109 个提交的 SHA 因此改变。那次重写留下了旧新 SHA 映射表。此后的每次合并方式选择都会影响未来的重写成本。

### 3.2 L2 分支层：四类

按「是否已在 main」「是否已在当前分支」两个维度，23 个本地分支分成四类。

**第一类：已并入 main，落后 main 274 至 1198 个提交。13 个。**

`amber-lever`、`chore/release-blocking-b0-20261105`、`chore/release-blocking-b1-20261105`、`chore/release-blocking-b5b-20261105`、`codex/sage-clean-base`、`codex/sage-ui-wiring-convergence`、`codex/t04-custody-creation`、`composer-e136`、`feat/appearance-plugin-6themes`、`gilded-hopper`、`qoder/ui-wiring`、`worktree-agent-general-purpose-3bbee86f`、`worktree-agent-general-purpose-ddc7a3f1`。

它们的 tip 是 `main` 的祖先，没有任何独有内容。`git cherry main <branch>` 全部输出 `-`。

**第二类：未并入 main，但已被当前分支包含。2 个。**

| 分支 | 领先 main | 与 HEAD 的关系 |
| --- | --- | --- |
| `devin/arch-entropy-governance-20261129` | 113 | tip `1103135e4` 是 HEAD 的祖先 |
| `docs/billing-accounts-reuse-tickets-20261126` | 160 | tip `b25612117` 是 HEAD 的祖先 |

这两个分支的成果已经完整落在当前分支上。它们是「起跑线不同」的同一批工作，不是待合并的新内容。

**第三类：既不在 main 也不在当前分支，持有独有提交。6 个。**

| 分支 | 独有提交 | 独有内容 |
| --- | --- | --- |
| `archive/lute-200-pipeline` | 3 | DSH 2.0.5 流水线适配，改 `packaging/` |
| `archive/lute-200-research` | 4 | DSH 2.0.5 升级研究文档，改 `packaging/PLAN.md` |
| `archive/overseas-skills-files-manifest` | 1 | `dsh-overseas-skills/package.json` 补 files manifest |
| `archive/sage-p0-snapshot-5cdc6f5` | 1 | transient 工作树快照，266 个文件 |
| `archive/sage-pre-base-20260927` | 7 | ECC 隔离基线，新增 `scripts/ecc/` |
| `codex/sage-gate-hygiene` | 2 | 隔离 Sage P1 门禁执行，改 `scripts/lib/run-script.mjs` |

这六个分支的独有提交经 `git cherry` 核对，全部为 `+`，即 main 与当前分支都没有等价内容。

**第四类：当前工作分支 1 个。**

`feat/sage-ui-admission-batches-20261206` 领先 main 162 个提交。

**远端 6 个分支的处置面与本地不同。**

| 远端分支 | 状态 |
| --- | --- |
| `origin/main` | 与本地 `main` 同 SHA |
| `origin/feat/sage-ui-admission-batches-20261206` | 与本地当前分支同 SHA |
| `origin/docs/billing-accounts-reuse-tickets-20261126` | tip 已在 HEAD 内 |
| `origin/docs/chat-ui-business-ux` | 含 1 个未入 main 的提交（`f8ef82acc`），该提交已在 HEAD 内 |
| `origin/codex/sage-ui-wiring-convergence` | 300 个提交全部与 main patch 等价 |
| `origin/feat/appearance-plugin-6themes` | 300 个提交全部与 main patch 等价 |
| `origin/qoder/ui-wiring` | 452 个提交全部与 main patch 等价 |

三个远端分支的本地对应分支 tip 与远端 tip 不同，但内容相同。这是 2026-10-02 至 10-03 期间同一次工作被记录在两条 SHA 线上的痕迹。

### 3.3 L3 内容层：162 个提交的六个波次

按提交时间与主题，162 个提交分成六段。

| 波次 | 时间 | 内容 | 代表 ADR |
| --- | --- | --- | --- |
| W1 | 11-26 至 11-28 | 桌面复用边界、会话层业务化改版、OIDC scope 收紧、根守卫 BR-63/64/65 | ADR-0542、ADR-0546 |
| W2 | 11-29 至 11-30 | 架构降熵治理批 G-04 至 G-12：分层依赖方向、模块目录归一、单一源归一、原子写债务清零、环境变量账本、probe 日志归一 | ADR-0548 至 ADR-0584 |
| W3 | 12-01 至 12-03 | 产品波次 Wave 2B/2C/2E/2F：FeatureGate、workspace、MKB、session、SUI、WSX、CUX、E2E、NA、repoWiki | ADR-0591 至 ADR-0609 |
| W4 | 12-03 | 数据根归属 BR-66 至 BR-78：根锁、owner、drain、会话闸门、读守卫 | ADR-0543、ADR-0609 |
| W5 | 12-04 | 发布链：0.2.2 切 release 通道、App 与 DMG 公证、矩阵重指 237 项、登录收敛修复 | ADR-0538、ADR-0539 |
| W6 | 12-05 至 12-06 | UI 准入批次收口、侧栏 S1/S2、MCP 写工具逐次审批 | ADR-0611 至 ADR-0623 |

W2 与 W3 是体量最大的两段，也是门禁变化最密的两段。这两段的改动集中在 `apps/sage-shell/src` 与 `scripts/gates/`，直接影响合并后门禁的判定面。

W5 已经把 0.2.3 的发布证据晋级入库。发布证据清单记录 `source.commit` = `fb7f8bcb0`，该提交在 W5 内。

### 3.4 L4 工作面层：脏树、stash、worktree

**脏树只有 1 个文件，但脏文件集在读数期间换了两次。**

读数 A（首次读数）：`apps/sage-shell/src/main/local-system-runners.ts` 被改动，新增 29 行、删除 11 行。改动内容是 MCP 写路径的调试插桩：读取 `process.env.SAGE_DEBUG_MCP_WRITE`，并直接调用 `console.error`。

读数 B（同一会话稍后）：该文件已不脏，改为 `apps/sage-shell/src/host/index.ts` 被改动，新增 5 行。改动内容是同一形态的调试插桩：读取 `process.env.SAGE_DEBUG_MCP`，并直接调用 `console.error`。

读数 C（门禁跑完后）：`host/index.ts` 已不脏，改为 `apps/sage-shell/src/main/extensions/mcp.ts` 与 `apps/sage-shell/test/mcp.spec.ts` 被改动。

三次读数中的插桩都按现仓规则判红，各有两处：

1. `scripts/gates/sage-architecture-rules.mjs:653` 判未在 `SAGE_ENV_REGISTRY` 登记的环境变量。`SAGE_DEBUG_MCP_WRITE` 与 `SAGE_DEBUG_MCP` 都不在 `apps/sage-shell/src/base/env-registry.ts` 的 37 个键里。
2. `scripts/gates/sage-architecture-rules.mjs:660` 判运行面直接调用 `console` 输出 probe/debug 日志，要求走 `base/probe-log.ts` 的 `writeProbeStderr` / `emitProbeStderr`（ADR-0584）。

结论一：脏内容不能直接进 main。它是并发会话的调试工作，不是已收口产物。

结论二：脏文件集不是常量。三次读数之间它换了两次文件与变量名。因此票据 BM-02 的判据必须是「合并当刻的 `git status --porcelain` 输出为空」，不能是本文记录的文件清单。

**6 个 stash 的归属。**

| stash | 来源 | 内容归属 | 处置建议 |
| --- | --- | --- | --- |
| `stash@{0}` | `docs/billing-accounts-reuse-tickets-20261126` | 31 个文件全部与 HEAD 内容相同 | 可丢弃 |
| `stash@{1}` | WIP on main | ADR-0335 主题重定值 WIP；`docs/adr/decisions.json`、`docs/adr/README.md`、`src/profile/paths.ts` 等与 HEAD 不同 | 保留待裁定 |
| `stash@{2}` | qoder/ui-wiring | 引用 `src/product/renderer.ts`、`component-renderer.ts`，两者已随旧渲染栈退役从 HEAD 删除 | 可丢弃 |
| `stash@{3}` | qoder/ui-wiring | 同上 | 可丢弃 |
| `stash@{4}` | qoder/ui-wiring | 同上，另含 `src/main/host-process.ts` | 可丢弃 |
| `stash@{5}` | wip-concurrent-main-before-merge | 引用 `packages/surfaces/dsh-skill-center-local/`、`shared/client/`，均在 HEAD 中已不存在 | 可丢弃 |

`packages/` 已于 2026-11-14 整体退役删除。`shared/client/sanbao-tokens.ts` 与 `shared/client/sidebar-entry-core.ts` 在 HEAD 中也不存在。

**18 个 worktree，14 个 prunable，3 个活体。**

活体 worktree 占用 3 个分支：`amber-lever`、`devin/arch-entropy-governance-20261129`、`gilded-hopper`。前两个属第一类与第二类，`gilded-hopper` 属第一类。删除这 3 个分支必须先移除对应 worktree。

### 3.5 L5 仪器层：门禁与发布证据

本仓的门禁是 Sage 契约的判定器。合并方案必须说明合并动作对判定面的影响。

**`sage-release-evidence` 断言提交祖先关系。** `scripts/gates/sage-release-evidence.mjs:156` 执行 `git merge-base --is-ancestor manifest.source.commit HEAD`。当前 `manifest.source.commit` = `fb7f8bcb0`。

这条断言给出合并方式的硬约束：

- 快进合并保留全部 162 个 SHA，`fb7f8bcb0` 仍是 main 的祖先，门禁保持绿。
- 压平合并会丢掉 `fb7f8bcb0` 在 main 历史上的祖先关系，门禁在 main 上判红。

因此本方案排除压平合并。

**门禁文档面要求。** 新增一篇 ADR 会同时触发三项检查：

- `adr-index`：`docs/adr/README.md` 的索引行数必须与 ADR 文件数相等，且编号连续。
- `adr-note-links`：ADR 正文里的 `决策记录：[Note](路径)` 写法必须指向存在的 Note，且该 Note 正文回引该 ADR 编号。
- `adr-agent-records`：`docs/adr/decisions.json` 必须与 ADR 文件逐字段一致，重新生成命令是 `node scripts/gates/adr-agent-records.mjs --write`。

本轮已按此要求落 ADR-0624 与配套 Note，并更新索引与账本。

### 3.6 L6 并发层：同一工作树有并发写入者

读数期间，本机同时存在两个门禁进程：

- `scripts/gate.mjs --scope sage --mode full --require-no-skip --attest ... --json`，PID 13853。
- `scripts/gate.mjs --scope sage --mode quick`，PID 13693，本轮发起。

另有 `claude -p` 进程 PID 13613 在同一仓内跑 `sage-architecture-rules` 检查。

这解释了两件事：

1. 脏树里的 MCP 调试插桩属于另一个会话的工作，不属于本分支的已收口产物。
2. 合并必须避开并发写入。合并前需要确认没有其他进程在同一工作树写入。

`.kiro/plan/task_plan.md` 已记录 2026-12-03 的一次事故：切到落后 160 个提交的旧 main 造成 27 路冲突并已恢复原现场。该文件同时记录了约束「禁止 reset/clean、新 worktree、顺手整理」与「用户未授权本轮 commit/push/DMG/公证」。

## 4. 合并方案

方案分五段，顺序不可交换。前段是后段的前置。

### 第一段：合并前置（票据 BM-01 至 BM-04）

1. 停并发写入者。等 full 门禁进程退出，确认没有其他会话在同一工作树写入。
2. 处置脏树。以合并当刻 `git status --porcelain` 的读数为准，不以本文记录的文件清单为准。由该改动所有者二选一：按 ADR-0584 改造为 `base/probe-log` 调用并登记环境变量，或放弃该改动。处置后工作树必须干净。
3. 取门禁绿证据。在当前分支上跑 `pnpm run gate`，记录退出码。
4. 备份。合并前打 tag 或建 bundle，作为可回退点。

### 第二段：合并到 main（票据 BM-05）

- 动作：在干净工作树上把 `feat/sage-ui-admission-batches-20261206` 快进合入 `main`。`main` 是 HEAD 祖先，无内容冲突面。
- 方式：`git merge --ff-only`。排除压平合并，理由见 §3.5。排除 rebase，理由是 rebase 会改写 162 个 SHA，令发布证据的 `source.commit` 失去祖先关系。
- 合并后 main 的 HEAD = `1f71cccdd`。

### 第三段：分支清理（票据 BM-06 至 BM-08）

- 第一类 13 个分支：合并后删除本地分支。
- 第二类 2 个分支：合并后删除本地分支与对应远端分支。
- 第三类 6 个分支：一律不合并。保留分支引用作为历史入口，不删除。

第三类不合并的理由分三类：

| 类别 | 分支 | 理由 |
| --- | --- | --- |
| 退役路径复活类 | `archive/lute-200-pipeline`、`archive/lute-200-research`、`archive/overseas-skills-files-manifest`、`archive/sage-pre-base-20260927` | 目标路径 `packaging/`、`dsh-overseas-skills/`、`scripts/ecc/` 在 HEAD 已删除。合并会把退役面复活 |
| 快照类 | `archive/sage-p0-snapshot-5cdc6f5` | 提交信息自述为 transient 快照，266 个文件，无独立交付价值 |
| 可提炼项 | `codex/sage-gate-hygiene` | 见下 |

`codex/sage-gate-hygiene` 的 2 个独有提交里，唯一未被 main 吸收的代码是 `scripts/lib/run-script.mjs` 的环境变量清洗护栏：`extraEnv` 中值为 `undefined` 的键应被删除，而不是让受控子进程继承外部 target。当前 HEAD 的 `run-script.mjs` 没有这段护栏。

核对调用方后确认：`scripts/lib/real-node.mjs:86` 的 `nodeCommand()` 返回 `env: { ...process.env, ...electronNodeEnv() }`，全部是字符串；`scripts/gate.mjs` 的 3 处 `runScript` 调用传的都是这个 env。当前没有调用方会传 `undefined` 值。

结论：这段护栏是潜在硬化，不是现网缺陷。处置方式是不合并该分支。若需要这段硬化，按单提交移植到 main 并补一条覆盖 `undefined` 值的测试。

### 第四段：远端清理（票据 BM-09）

- 删除三个已并入 main 的远端分支：`origin/codex/sage-ui-wiring-convergence`、`origin/feat/appearance-plugin-6themes`、`origin/qoder/ui-wiring`。
- 删除 `origin/docs/billing-accounts-reuse-tickets-20261126`。它的 tip 在合并后已是 main 的祖先。
- `origin/docs/chat-ui-business-ux` 的唯一独有提交 `f8ef82acc` 在合并后也是 main 的祖先，可一并删除。
- `origin/feat/sage-ui-admission-batches-20261206` 在合并后与 main 同 SHA。可删除，也可保留作审计锚点。

### 第五段：工作面清理（票据 BM-10 至 BM-11）

- 移除三个活体 worktree（`amber-lever`、`devin/arch-entropy-governance-20261129`、`gilded-hopper`），它们占用待删分支。
- `git worktree prune` 清理 14 个失联登记。该命令只清理元数据，不删磁盘文件，但属清理类动作，需要授权。
- 丢弃 5 个已确认过时的 stash（`stash@{0}`、`stash@{2}`、`stash@{3}`、`stash@{4}`、`stash@{5}`）。保留 `stash@{1}`。
- `stash@{1}` 保留。它的内容与 HEAD 不同，包含 ADR-0335 的主题重定值改动与 `src/profile/paths.ts`、`src/profile/bundled-profile.ts` 的路径改动。裁定它是否已被后续 W2 降熵批取代，需要单独读数。

## 5. 风险登记

| 编号 | 风险 | 证据 | 处置 |
| --- | --- | --- | --- |
| R1 | 压平合并使发布证据门禁在 main 判红 | `scripts/gates/sage-release-evidence.mjs:156` 的 `--is-ancestor` 断言 | 强制快进合并 |
| R2 | 脏树调试插桩直接进 main 会使架构门禁判红 | `scripts/gates/sage-architecture-rules.mjs:653`、`:660`；2026-12-06 quick 门禁实测 `sage-architecture-rules` 与其 selftest 因 `SAGE_DEBUG_MCP` 未登记而红 | 合并前处置脏树 |
| R3 | 并发会话在同一工作树写入导致合并面污染 | PID 13853、13693、13613 同仓在跑；读数期间脏文件从 `local-system-runners.ts` 换成 `host/index.ts`；机器负载 20.26/23.87/22.03（8 核），3 项门禁因墙钟预算耗尽判红 | 合并前停并发 |
| R4 | 删分支时 worktree 仍占用会失败 | 3 个活体 worktree 持有待删分支 | 先移除 worktree 再删分支 |
| R5 | 丢弃 stash 造成不可恢复的内容损失 | `stash@{1}` 内容与 HEAD 不同 | 只丢已确认过时的 5 个 |
| R6 | 合并后 main 与 6 个待归档分支的内容关系无人复核 | 第三类 6 个分支的独有提交从未进入主干 | 保留分支引用，不删 |
| R7 | 合并后旧 SHA 映射再次失效 | 2026-11-13 历史重写已产生一次映射表 | 快进合并不改 SHA，避免新增映射 |

## 6. 验证方式

### 6.1 分支与分类读数（2026-12-06 已完成）

- 分支关系读数：`git rev-list --count main..HEAD` = 162、`git rev-list --count HEAD..main` = 0、`git merge-base --is-ancestor main HEAD` 成立。
- 分支分类读数：逐分支执行 `git merge-base --is-ancestor <branch> main`、`git merge-base --is-ancestor <branch> HEAD`、`git cherry main <branch>`。
- 远端等价读数：`git cherry main origin/<branch>` 的 `+` 计数为 0。
- 脏树判红依据：`scripts/gates/sage-architecture-rules.mjs:653` 与 `:660` 的规则原文。
- 发布证据判红依据：`scripts/gates/sage-release-evidence.mjs:156` 与 `docs/notes/implemented/packaging/evidence/current-release-manifest.json` 的 `source.commit`。
- 退役路径读数：`git cat-file -e HEAD:packaging`、`HEAD:dsh-overseas-skills`、`HEAD:scripts/ecc` 均不存在。

### 6.2 门禁实测（2026-12-06，quick 模式）

命令：`pnpm run gate`。退出码 1。结果 61/66 项通过，5 项失败，2 项未覆盖（`sage-release-worktree-clean`、`sage-idle-render`，仅 full/strict 模式跑）。

5 项失败分两类。

**真实红 2 项，同一根因：并发会话的脏文件。**

| 失败项 | 门禁输出 |
| --- | --- |
| `sage-architecture-rules` | `host/index.ts 读取了未在 base/env-registry.ts 的 SAGE_ENV_REGISTRY 登记的环境变量 SAGE_DEBUG_MCP——所有运行面环境变量须先入账（ADR-0583）` |
| `sage-architecture-rules-selftest` | 自测断言「当前仓库源码树满足全部架构规则（真实射程非空）」，被同一处违规打红 |

这两项由 `apps/sage-shell/src/host/index.ts` 的未提交改动引起。该改动读 `process.env.SAGE_DEBUG_MCP` 并直接调 `console.error`。处置后重跑即应转绿。

**墙钟预算耗尽 3 项，判定为负载假红。**

| 失败项 | 门禁输出 | 单跑复验 |
| --- | --- | --- |
| `sage-gate-scope-selftest` | 「strict 见证把 require-no-skip 传入真实子进程」耗时 765291.98ms | 未单独复跑 |
| `sage-sanbao-state-matrix-selftest` | 墙钟预算 180000ms 用尽（退出码 124）。当时读数 load 31.32/25.91/22.41（8 核），fseventsd 87%、Qoder 63%、Antigravity 58%、claude 42% | 未单独复跑 |
| `sage-shell-quality` | apps/sage-shell test 退出码 1，4 个用例失败，日志被门禁截断 | 全量单跑：453 个测试文件中 452 通过、1 失败；4598 个用例中 4596 通过、1 跳过、1 失败。失败项 `test/paper-tiger-census.spec.ts` 的 `role="option"` 普查用例报 `Test timed out in 5000ms`。该 spec 单跑 94/94 通过，该用例耗时 875ms |

门禁自身对这些红给出的判读是「未跑完不等于用例判红，这条红不能按代码缺陷读」。本方案采同一判读。机器负载读数：`load averages: 20.26/23.87/22.03`（8 核），读数期间有 2 个 `claude -p` 进程在同仓运行。

结论：当前分支上唯一真实的红是脏树引起的架构门禁红。其余 3 项在停并发、负载回落后需复跑确认。票据 BM-03 的验收因此要求两轮：先清脏树与停并发，再跑门禁。

### 6.3 文档面四项自检（2026-12-06 已完成）

| 检查 | 结果 |
| --- | --- |
| `adr-index` | 通过。索引行数与 ADR 文件数一致，编号连续到 ADR-0624 |
| `adr-note-links` | 通过。ADR-0624 的「决策记录」指向的 Note 存在且回引 `ADR-0624` |
| `adr-agent-records` | 通过。扫描 624 篇 ADR，有决策块 503 篇，豁免 121 篇，共 2435 条 machine-readable decision |
| `docs-link-integrity` | 通过。扫描 `docs/` 全树加根目录两份 Markdown，0 条不可达链接 |

同一轮门禁里 `sage-release-evidence` 也通过。它核对证据文件被 Git 跟踪、与 index 一致，并断言 `manifest.source.commit` = `fb7f8bcb0` 是 HEAD 的祖先。该通过确认了 §5.1 的前提：快进合并后 main 仍满足这条断言。

### 6.4 未执行与未验证项

- `pnpm run gate`：已跑 quick 模式，退出码 1，结果见 §6.2。full 模式未运行。
- `pnpm run gate:full`：未运行。
- 合并、推送、删分支、清 worktree、丢 stash：未执行。
- 打包、公证、安装验收：未运行，且不在本轮授权内。
- `sage-gate-scope-selftest` 与 `sage-sanbao-state-matrix-selftest` 的单跑复验：未做。票据 BM-03 补。
- `apps/sage-shell` 全量测试在低负载下的复跑：未做。本轮单跑结果为 1 项超时失败，见 §6.2。
