---
title: Sage 分支合并执行票据
doc_type: workflow
module: process
topic: branch-merge-governance
status: proposed
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# Sage 分支合并执行票据

- 日期：2026-12-06
- 状态：proposed（票据定义于 2026-12-06，尚未执行）。
- 规格面：[分支合并治理规格](../specs/2026-12-06-branch-merge-governance-spec.md)（下文简称「规格 §x」）。
- 方案面：[分支合并方案](2026-12-06-branch-merge-governance-plan.md)（下文简称「方案 §x」）。
- 决策面：[ADR-0624](../adr/ADR-0624.md)。
- 路径缩写：`R/` = 仓库根；`D/` = `docs/`。

---

## BM-01 · 停并发写入者并建立回退点

- **状态**：未执行。
- **规范 / ADR**：[§5.3](../specs/2026-12-06-branch-merge-governance-spec.md#53-前置条件) / [ADR-0624](../adr/ADR-0624.md)。
- **触点**：本机 git 进程；`R/.git/worktrees/`；`R/.git/refs/heads/`。
- **执行**：确认 PID 13853（`gate.mjs --mode full --require-no-skip`）与 PID 13693（`--mode quick`）退出；确认 `claude -p` 会话 PID 13613 不再写入本仓；`git tag merge-baseline-20261206 1f71cccdd` 建立回退点；`git bundle create /tmp/sage-pre-merge-20261206.bundle --all` 备份全部引用。
- **验收**：门禁进程数为 0；`git rev-parse merge-baseline-20261206` = `1f71cccdd`；bundle 文件存在且 `git bundle verify` 退出码 0。
- **停止 / 回退**：检测到第三个写入者时停止。回退用 `git reset --hard merge-baseline-20261206`，但该命令属破坏类，需单独授权。

## BM-02 · 处置脏树

- **状态**：未执行。读数 A 的脏文件为 `R/apps/sage-shell/src/main/local-system-runners.ts`（新增 29 行、删除 11 行）；读数 B 的脏文件为 `R/apps/sage-shell/src/host/index.ts`（新增 5 行）；读数 C 的脏文件为 `R/apps/sage-shell/src/main/extensions/mcp.ts` 与 `R/apps/sage-shell/test/mcp.spec.ts`。前两处都是 MCP 调试插桩。
- **规范 / ADR**：[§6.1](../specs/2026-12-06-branch-merge-governance-spec.md#61-脏树) / [ADR-0624](../adr/ADR-0624.md)。
- **触点**：以合并当刻 `git status --porcelain` 的输出为准，不以本票据记录的清单为准；只读核对 `R/apps/sage-shell/src/base/env-registry.ts` 与 `R/apps/sage-shell/src/base/probe-log.ts`。
- **执行**：由该改动所有者二选一。路径 A：把 `process.env.SAGE_DEBUG_*` 换成 `isProbeEnabled` / `isAnyProbeEnabled`，把 `console.error` 换成 `writeProbeStderr` / `emitProbeStderr`，并按 ADR-0583 在 `SAGE_ENV_REGISTRY` 登记。路径 B：放弃该改动。两条路径都要求 `git status --porcelain` 输出为空。
- **验收**：`git status --porcelain` 为空；`node scripts/gates/sage-architecture-rules.mjs` 退出码 0；`git diff HEAD -- apps/sage-shell/src/main/local-system-runners.ts` 无输出或输出已登记为合规实现。
- **停止 / 回退**：改动归属不明时不丢弃也不提交。回退只撤销该文件的插桩段落，保留其余内容。

## BM-03 · 取得门禁绿证据

- **状态**：部分完成。2026-12-06 已跑 `pnpm run gate`（quick 模式），退出码 1，61/66 项通过。5 项失败中 2 项由脏树引起，3 项为负载下的墙钟预算耗尽。需在清脏树与停并发后重跑。
- **规范 / ADR**：[§5.3](../specs/2026-12-06-branch-merge-governance-spec.md#53-前置条件) / [ADR-0624](../adr/ADR-0624.md)。
- **触点**：`R/scripts/gate.mjs`；`R/scripts/gates/`。
- **执行**：第一轮在 BM-01 与 BM-02 之后跑 `pnpm run gate`，把完整输出存到 `R/tmp/outputs/gate-pre-merge-20261206.log`，记录退出码。把 `pnpm run gate:list` 的输出存到同目录，供合并后逐项比对。第二轮对第一轮的失败项逐条单跑复验，区分「真实红」与「墙钟预算耗尽」。判定口径按门禁自注：未跑完不等于用例判红。
- **验收**：退出码 0；报告中 `sage-architecture-rules`、`sage-release-evidence`、`adr-index`、`adr-note-links`、`adr-agent-records`、`docs-link-integrity` 六项全部为 pass；第一轮的红逐条有单跑复验结论。
- **停止 / 回退**：任一项为 fail 时停止合并，先修门禁。回退只撤销本票据产生的日志文件。

第一轮实测结果（2026-12-06）：

| 失败项 | 判定 | 复验结论 |
| --- | --- | --- |
| `sage-architecture-rules` | 真实红 | 根因是脏文件 `host/index.ts` 读未登记环境变量 `SAGE_DEBUG_MCP`（ADR-0583）。BM-02 处置后应转绿 |
| `sage-architecture-rules-selftest` | 真实红，同一根因 | 自测断言真实源码树满足全部架构规则 |
| `sage-gate-scope-selftest` | 墙钟预算耗尽 | 耗时 765291.98ms。需单跑复验 |
| `sage-sanbao-state-matrix-selftest` | 墙钟预算耗尽 | 预算 180000ms 用尽（退出码 124），当时 load 31.32/25.91/22.41。需单跑复验 |
| `sage-shell-quality` | 负载假红 | 全量单跑 4598 个用例中 1 个失败：`paper-tiger-census.spec.ts` 的 `role="option"` 普查报 `Test timed out in 5000ms`。该 spec 单跑 94/94 通过，该用例耗时 875ms |

## BM-04 · 合并前检查

- **状态**：未执行。
- **规范 / ADR**：[§5.1](../specs/2026-12-06-branch-merge-governance-spec.md#51-方式) / [ADR-0624](../adr/ADR-0624.md)。
- **触点**：`R/.git/`。
- **执行**：`git status --porcelain` 为空；`git merge-base --is-ancestor main feat/sage-ui-admission-batches-20261206` 退出码 0；`git rev-list --count main..feat/sage-ui-admission-batches-20261206` = 162；`git cat-file -e fb7f8bcb0` 成立；`git merge-base --is-ancestor fb7f8bcb0 feat/sage-ui-admission-batches-20261206` 成立；`git diff --stat main..feat/sage-ui-admission-batches-20261206` 的文件数 = 1530。
- **验收**：六条检查全部成立。
- **停止 / 回退**：`main` 不是 HEAD 祖先时停止，此时合并方式需重新裁定。回退只撤销本票据，无写操作。

## BM-05 · 快进合并到 main

- **状态**：未执行。
- **规范 / ADR**：[§5.1](../specs/2026-12-06-branch-merge-governance-spec.md#51-方式)、[§5.4](../specs/2026-12-06-branch-merge-governance-spec.md#54-目标状态) / [ADR-0624](../adr/ADR-0624.md)。
- **触点**：`R/.git/refs/heads/main`。
- **执行**：`git checkout main`；`git merge --ff-only feat/sage-ui-admission-batches-20261206`。禁止使用 `git merge`（不带 `--ff-only`）、`git merge --squash`、`git rebase`、`git cherry-pick`。
- **验收**：`git rev-parse main` = `1f71cccdd`；`git log --oneline -1 main` 与合并前的 HEAD 同一行；`git rev-list --count main..feat/sage-ui-admission-batches-20261206` = 0；`git merge-base --is-ancestor fb7f8bcb0 main` 成立；`git status --porcelain` 为空。
- **停止 / 回退**：`--ff-only` 报非快进时停止并回到 BM-04。回退用 `git reset --hard merge-baseline-20261206`，属破坏类，需单独授权。

## BM-06 · 删除第一类分支（13 个）

- **状态**：未执行。
- **规范 / ADR**：[§4.2](../specs/2026-12-06-branch-merge-governance-spec.md#42-处置矩阵) / [ADR-0624](../adr/ADR-0624.md)。
- **触点**：`R/.git/refs/heads/`。
- **执行**：删除 `amber-lever`、`chore/release-blocking-b0-20261105`、`chore/release-blocking-b1-20261105`、`chore/release-blocking-b5b-20261105`、`codex/sage-clean-base`、`codex/sage-ui-wiring-convergence`、`codex/t04-custody-creation`、`composer-e136`、`feat/appearance-plugin-6themes`、`gilded-hopper`、`qoder/ui-wiring`、`worktree-agent-general-purpose-3bbee86f`、`worktree-agent-general-purpose-ddc7a3f1`。其中 `amber-lever`、`gilded-hopper`、`codex/t04-custody-creation` 由 worktree 占用，须先执行 BM-10。
- **验收**：`git branch --list` 中这 13 个名字全部消失；`git cherry main <删除前 tip>` 仍全部为 `-`，证明删除前内容已在 main。
- **停止 / 回退**：删除前逐个记录 tip SHA。误删时用记录的 SHA 重建分支。

## BM-07 · 删除第二类分支（2 个）

- **状态**：未执行。
- **规范 / ADR**：[§4.2](../specs/2026-12-06-branch-merge-governance-spec.md#42-处置矩阵) / [ADR-0624](../adr/ADR-0624.md)。
- **触点**：`R/.git/refs/heads/`；远端 `origin`。
- **执行**：删除本地 `devin/arch-entropy-governance-20261129`（先执行 BM-10 移除其 worktree）与本地 `docs/billing-accounts-reuse-tickets-20261126`。远端删除并入 BM-09。
- **验收**：`git branch --list` 中这两个名字消失；`git merge-base --is-ancestor 1103135e4 main` 与 `git merge-base --is-ancestor b25612117 main` 均成立。
- **停止 / 回退**：删除前记录 tip SHA。误删时用记录的 SHA 重建分支。

## BM-08 · 第三类 6 个分支归档登记（不合并）

- **状态**：未执行。
- **规范 / ADR**：[§4.3](../specs/2026-12-06-branch-merge-governance-spec.md#43-l3-分支的逐条约束) / [ADR-0624](../adr/ADR-0624.md)。
- **触点**：`R/.git/refs/heads/archive/`、`R/.git/refs/heads/codex/sage-gate-hygiene`；只读核对 `R/packaging/`、`R/dsh-overseas-skills/`、`R/scripts/ecc/`、`R/packages/`。
- **执行**：不执行合并动作。在 `R/docs/notes/implemented/process/` 写一篇归档 Note，记录 6 个分支的 tip SHA、独有提交数、不合并理由与各自的目标路径退役事实。
- **验收**：Note 列出 6 个分支的 tip SHA 与唯一提交数；`git cherry main <branch>` 的 `+` 计数与合并前相同；`git cat-file -e HEAD:packaging`、`HEAD:dsh-overseas-skills`、`HEAD:scripts/ecc` 均失败。
- **停止 / 回退**：`codex/sage-gate-hygiene` 的 `undefined` 环境变量护栏若要采纳，按独立提交移植到 main 并补测试，不合并该分支。

## BM-09 · 远端分支清理

- **状态**：未执行。
- **规范 / ADR**：[§7](../specs/2026-12-06-branch-merge-governance-spec.md#7-远端契约) / [ADR-0624](../adr/ADR-0624.md)。
- **触点**：远端 `origin`。
- **执行**：删除 `origin/codex/sage-ui-wiring-convergence`、`origin/feat/appearance-plugin-6themes`、`origin/qoder/ui-wiring`、`origin/docs/billing-accounts-reuse-tickets-20261126`、`origin/docs/chat-ui-business-ux`。`origin/feat/sage-ui-admission-batches-20261206` 由用户裁定保留或删除。
- **验收**：`git branch -r --list 'origin/*' | grep -v HEAD | wc -l` = 1 或 2；保留项只有 `origin/main` 与用户裁定的审计锚点；`git ls-remote --heads origin` 与本地一致。
- **停止 / 回退**：远端删除后本地仍持有 SHA 时可重建。远端删除前先记录全部远端 tip SHA。

## BM-10 · worktree 清理

- **状态**：未执行。当前 18 个登记，其中 14 个 prunable，3 个活体。
- **规范 / ADR**：[§6.3](../specs/2026-12-06-branch-merge-governance-spec.md#63-worktree) / [ADR-0624](../adr/ADR-0624.md)。
- **触点**：`R/.git/worktrees/`；`/Users/pray/.windsurf/worktrees/Sage/Sage-amber-lever`、`/Users/pray/.windsurf/worktrees/Sage/Sage-arch-entropy`、`/Users/pray/.windsurf/worktrees/Sage/Sage-gilded-hopper`；`/Users/pray/.codex/worktrees/` 下的失联登记。
- **执行**：逐个检查活体 worktree 的 `git status --porcelain`，为空才 `git worktree remove <path>`。三个活体移除后执行 `git worktree prune` 清理 14 个失联登记。
- **验收**：`git worktree list | wc -l` = 1；`git worktree prune --dry-run` 输出为空；三个被移除目录的分支可正常删除。
- **停止 / 回退**：任一活体 worktree 内有未提交改动时停止，不删除该目录。`git worktree prune` 只清理元数据，不删磁盘文件。

## BM-11 · stash 清理

- **状态**：未执行。当前 6 个 stash。
- **规范 / ADR**：[§6.2](../specs/2026-12-06-branch-merge-governance-spec.md#62-stash) / [ADR-0624](../adr/ADR-0624.md)。
- **触点**：`R/.git/refs/stash`。
- **执行**：先记录 6 个 stash 的 `git stash show --stat` 输出到 `R/tmp/outputs/stash-inventory-20261206.md`。丢弃 `stash@{0}`、`stash@{2}`、`stash@{3}`、`stash@{4}`、`stash@{5}`。保留 `stash@{1}`。丢弃从大编号到小编号执行，避免编号位移。
- **验收**：`git stash list | wc -l` = 1；剩余条目是 VF-1 主题重定值那条；记录文件包含 6 条原始清单。
- **停止 / 回退**：`stash@{1}` 的内容与 HEAD 不同，任何情况下不丢弃。

## BM-12 · 合并后复核

- **状态**：未执行。
- **规范 / ADR**：[§3](../specs/2026-12-06-branch-merge-governance-spec.md#3-可验收成功标准s1s12) / [ADR-0624](../adr/ADR-0624.md)。
- **触点**：`R/.git/`；`R/scripts/gate.mjs`。
- **执行**：按规格 §3 的 S1 至 S12 逐条核对并把结果写入 `R/tmp/outputs/branch-merge-verify-20261206.md`。重跑 `pnpm run gate` 并记录退出码。用 `pnpm run gate:list` 的合并前后两份输出逐项比对检查项集合。
- **验收**：S1 至 S12 全部通过；`pnpm run gate` 退出码 0；检查项集合与合并前逐项相同。
- **停止 / 回退**：任一条不通过时停止后续动作并记录缺口，不用「基本通过」代替。

---

## 执行顺序依赖

```
BM-01 → BM-02 → BM-03 → BM-04 → BM-05 → BM-06 → BM-07 → BM-08 → BM-09 → BM-10 → BM-11 → BM-12
```

- BM-10 的活体 worktree 移除必须早于 BM-06 与 BM-07 中对应分支的删除。
- BM-09 的远端删除必须晚于 BM-05，否则远端分支与本地 main 短暂分叉。
- BM-12 是唯一关闭本批的票据。
