---
title: 分支合并方案的读数与处置矩阵
doc_type: knowledge
module: process
topic: branch-merge-governance
status: proposed
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# 分支合并方案的读数与处置矩阵

本 Note 是 [ADR-0624](../../../adr/ADR-0624.md) 的决策记录。它保留读数与推导原文。

- 规格：[分支合并治理规格](../../../specs/2026-12-06-branch-merge-governance-spec.md)
- 票据：[分支合并执行票据](../../../plans/2026-12-06-branch-merge-governance-tickets.md)
- 方案：[分支合并方案](../../../plans/2026-12-06-branch-merge-governance-plan.md)

## Problem

2026-12-06 读数时，本仓的分支面有 23 个本地分支、6 个远端分支、18 个 worktree 登记、6 个 stash。`main` 停在 2026-11-26 的 `6a519dc3a`，落后当前分支 162 个提交、1530 个文件。

问题不是「有分支」，而是「分支没有处置口径」。逐条读数后浮现四个具体缺口：

1. **合并方式没有判据。** `main` 与当前分支无分叉，但合并方式仍可选择快进、压平、rebase 或 merge commit。其中压平与 rebase 会让 `scripts/gates/sage-release-evidence.mjs:156` 断言的 `manifest.source.commit`（`fb7f8bcb0`）失去祖先关系，发布证据门禁在 main 判红。这条约束写在门禁代码里，没有写进任何决策记录。
2. **13 个分支是纯残留。** 它们的 tip 是 `main` 的祖先，`git cherry` 全为 `-`，没有任何独有内容。它们占着分支列表，也让「当前有多少待合并工作」这个问题无法一眼读出。
3. **6 个分支持有真正独有的提交，但内容不可合入。** 其中 4 个指向主干已删除的 `packaging/`、`dsh-overseas-skills/`、`scripts/ecc/`；1 个是自述为 transient 的 266 文件快照；1 个（`codex/sage-gate-hygiene`）落后 main 1118 个提交，合入会把 `scripts/lib/run-script.mjs` 回退。
4. **工作树不干净，且脏内容会判红。** 唯一脏文件 `apps/sage-shell/src/main/local-system-runners.ts` 是 MCP 写路径的调试插桩，读未登记的环境变量并直接调 `console.error`，按 ADR-0583 与 ADR-0584 判红。它属于并发会话，不是已收口产物。该脏文件集在读数期间换了两次：先 `apps/sage-shell/src/host/index.ts`，再 `apps/sage-shell/src/main/extensions/mcp.ts` 与 `apps/sage-shell/test/mcp.spec.ts`。同时该仓当时有另一个会话在跑 full 门禁。

## Decision

1. 合并方式采用快进合并。`main` 是 HEAD 的祖先，`git merge --ff-only` 无内容冲突面，且 162 个 SHA 全部保留。合并后 `main` = `1f71cccdd`。
2. 排除压平、rebase、merge commit、cherry-pick 逐提交重放。前两者破坏发布证据的祖先断言；后两者要么引入无内容节点，要么无法表达 3 个历史 merge 提交的拓扑。
3. 分支按四层处置，判定用三条命令：`git merge-base --is-ancestor <branch> main`、`git merge-base --is-ancestor <branch> HEAD`、`git cherry main <branch>`。
   - L1 已并入 main，13 个。合并后删本地分支。
   - L2 已被当前分支包含，2 个（`devin/arch-entropy-governance-20261129` 领先 main 113 个提交，`docs/billing-accounts-reuse-tickets-20261126` 领先 160 个）。合并后删本地与远端分支。
   - L3 持有独有提交，6 个。保留引用，不合并不删除。
   - L4 当前工作分支 1 个。快进合入 main。
4. L3 的 6 个分支一律不合并，理由按退役路径复活、transient 快照、可提炼项三类分别记录在方案 §4.3。
5. `codex/sage-gate-hygiene` 里唯一未吸收的代码是 `run-script.mjs` 的 `undefined` 环境变量清洗护栏。核对 `scripts/lib/real-node.mjs:86` 的 `nodeCommand()` 与 `scripts/gate.mjs` 的 3 处调用后确认：当前没有调用方传 `undefined` 值。该护栏是潜在硬化。若要采纳，按单提交移植并补测试。
6. 合并前必须同时满足四条：并发写入者停止、工作树干净、`pnpm run gate` 退出码 0、回退点已建立。
7. 脏树的两条处置路径：按 ADR-0583 登记环境变量并按 ADR-0584 改用 `base/probe-log`，或者放弃该改动。不允许直接提交，也不允许用 stash 藏起来后合并。
8. 远端最终只保留 `origin/main`。三个远端分支的提交与 main patch 等价，两个远端分支的 tip 在合并后成为 main 的祖先。
9. stash 只丢弃 5 个：内容与 HEAD 相同的 1 个，引用已退役路径的 4 个。保留 `stash@{1}`。

## Alternatives considered

- **压平合并**：拒绝。发布证据门禁在 main 判红，且与 2026-11-13 已被否决的「压扁成一个快照提交」同型。
- **rebase 后合并**：拒绝。改写全部 SHA，新增一份旧新映射表。
- **merge commit**：拒绝。无分叉时树内容相同，只多一个 SHA。
- **合并 L3 的 6 个分支**：拒绝。4 个复活退役路径，1 个无交付价值，1 个回退现有实现。
- **合并 `codex/sage-gate-hygiene` 以保住护栏**：拒绝。落后 1118 个提交，合入回退 `run-script.mjs` 的机器读数附注。
- **用 stash 暂存脏树后合并**：拒绝。脏内容会重新出现在合并后的工作树里。
- **先合并再清理**：拒绝。3 个活体 worktree 持有待删分支，会让删除步骤失败。
- **同时删除 L3 的 6 个分支**：拒绝。独有提交从未进入主干，删除后任何地方都不可达。
- **再次重写 main 历史**：拒绝。2026-11-13 已重写过并留下映射表，本轮无大文件问题需要它。

## Consequences

- `main` 重新成为当前事实的家，162 个提交、1530 个文件进入主干。
- 全部 SHA 保留。`fb7f8bcb0` 仍是 main 的祖先，发布证据门禁在 main 保持绿。
- 本地分支 23 降到 8。远端 6 降到 1 或 2。worktree 18 降到 1。stash 6 降到 1。
- L3 的 6 个分支留在原地，内容仍可按 tip SHA 取回，但不在主干上。
- 合并动作被锁进前置链：并发停止、脏树清零、门禁绿、回退点，四条全满足才动合并。
- 本记录不含执行授权。执行由票据 BM-01 至 BM-12 逐条授权。

## 门禁实测（2026-12-06）

`pnpm run gate`（quick 模式）退出码 1，61/66 项通过，5 项失败。

真实红 2 项，同一根因：并发会话的脏文件 `apps/sage-shell/src/host/index.ts` 读未在 `SAGE_ENV_REGISTRY` 登记的环境变量 `SAGE_DEBUG_MCP`，门禁 `sage-architecture-rules` 与其 selftest 同时打红。

墙钟预算耗尽 3 项：`sage-gate-scope-selftest`（耗时 765291.98ms）、`sage-sanbao-state-matrix-selftest`（预算 180000ms 用尽，退出码 124）、`sage-shell-quality`（全量单跑 4598 个用例中仅 `paper-tiger-census.spec.ts` 的 `role="option"` 普查报 `Test timed out in 5000ms`，该 spec 单跑 94/94 通过、该用例耗时 875ms）。机器负载读数 `load averages: 20.26/23.87/22.03`（8 核），读数期间有 2 个 `claude -p` 进程在同仓运行。

文档面四项自检全绿：`adr-index`、`adr-note-links`、`adr-agent-records`（扫描 624 篇 ADR）、`docs-link-integrity`。`sage-release-evidence` 同轮通过，确认快进合并的前提成立。

## 未验证项

- `pnpm run gate:full`：未运行。
- `sage-gate-scope-selftest` 与 `sage-sanbao-state-matrix-selftest` 的单跑复验：未做。票据 BM-03 补。
- `apps/sage-shell` 全量测试在低负载下的复跑：未做。
- 合并、推送、删分支、清 worktree、丢 stash：未执行。
- 打包、公证、安装验收：未运行。
