---
title: 第三类 6 个分支归档登记与快进合并目标补充说明
doc_type: knowledge
module: process
topic: branch-merge-governance
status: stable
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# 第三类 6 个分支归档登记与快进合并目标补充说明

本记录落实 [分支合并执行票据](../../../plans/2026-12-06-branch-merge-governance-tickets.md) 的 BM-08 归档登记要求，依据 [ADR-0624](../../../adr/ADR-0624.md) 与 [分支合并治理规格](../../../specs/2026-12-06-branch-merge-governance-spec.md)（§4.3）冻结 L3 分支的保留边界。

## Problem

在 2026-12-06 的全仓库分支清点中，23 个本地分支中有 6 个 L3 分支既不在 `main`，也不在工作分支 `feat/sage-ui-admission-batches-20261206` 中，持有 `git cherry main <branch>` 判为 `+` 的独有提交。若直接合并它们会复活已退役目录或回退现有实现；若直接删除引用则会令这些历史记录不可达。

此外，在等待并行会话收口期间，`feat/sage-ui-admission-batches-20261206` 新增了 `bd0d1683c`（MCP 凭证模板修复）及 2026-12-06 批治理文档提交，因此按用户授权，快进合并 `main` 的最终目标包含 `bd0d1683c` 与本批文档提交（替代文档草拟时刻的快照 SHA `1f71cccdd`，同时完整保留 `fb7f8bcb0` 的祖先链）。

## Decision

1. **L3 分支一律不合并、不删除**：保留以下 6 个本地分支引用作为只读历史入口。
2. **目标路径退役核验**：在工作分支与合并后的 `main` 上确认 `HEAD:packaging`、`HEAD:dsh-overseas-skills`、`HEAD:scripts/ecc` 与 `HEAD:packages` 均不存在（`git cat-file -e` 全部失败）。

| 分支 | 完整 Tip SHA | 独有提交（`+`） | 不合并理由与目标路径退役事实 |
| --- | --- | --- | --- |
| `archive/lute-200-pipeline` | `5bf9abedfa0a49883453850157530490a75e1e04` | 3 | 仅修改已退役目录 ``packaging/``（DSH 2.0.5 流水线适配）；`HEAD:packaging` 已退役删除，合并会复活旧发布面。 |
| `archive/lute-200-research` | `0a480bb1148d32128cdf349d52fbc0791d3fad0f` | 4 | 仅修改已退役路径 ``packaging/PLAN.md``（升级研究文档）；`HEAD:packaging` 已退役删除。 |
| `archive/overseas-skills-files-manifest` | `4c60dd8bbac026db18f7a6cf4d43ebfece9c2a05` | 1 | 仅修改已退役目录 ``dsh-overseas-skills/`` 下的 `package.json`；`HEAD:dsh-overseas-skills` 已退役删除。 |
| `archive/sage-p0-snapshot-5cdc6f5` | `373e2c8fed475ae2236d74f78432ec873c03e169` | 1 | 提交信息自述为 transient 工作树快照，触及 266 个文件，无独立交付价值。 |
| `archive/sage-pre-base-20260927` | `4609c3990bb683f71e19fbfdb159d7bc02779734` | 7 | 属于 ECC 隔离基线，新增 ``scripts/ecc/``；`HEAD:scripts/ecc` 已退役删除。 |
| `codex/sage-gate-hygiene` | `5533e1ca75110899bda0af4c6c1e00a77ac861dc` | 2 | 落后主干千余提交，合并会回退 `scripts/lib/run-script.mjs`；其唯一未吸收的 `undefined` 环境变量清洗护栏若需采纳，须按单提交移植到 `main` 并补测试。 |

3. **快进目标授权重定**：经用户确认，`main` 的快进合并目标由快照 `1f71cccdd` 更新为包含 `bd0d1683c` 与 2026-12-06 文档提交的 `feat/sage-ui-admission-batches-20261206` 最新 tip，仍严格采用 `git merge --ff-only`，不重写任何历史 SHA。

## Alternatives considered

- **合并 L3 分支后手动删除复活目录**：拒绝。引入无意义的合并与回退提交，违背 [ADR-0624](../../../adr/ADR-0624.md) D2。
- **直接删除 L3 分支引用**：拒绝。会使未进入 `main` 的历史提交失去可达引用，且可能被后续 `git gc` 回收。
- **只合入 `1f71cccdd` 而剥离 `bd0d1683c` 与治理文档**：拒绝。`bd0d1683c` 已作为连续提交落在工作分支并推至远端，且用户已明确授权本批文档提交随快进合并一并进入 `main`。

## Consequences

- L3 6 个分支保持原状，合并前后 `git cherry main <branch>` 的 `+` 计数保持 `3, 4, 1, 1, 7, 2` 不变。
- 退役路径 ``packaging/``、``dsh-overseas-skills/``、``scripts/ecc/``、``packages/`` 在 `main` 上维持不存在状态。
- `main` 快进至包含 `bd0d1683c` 与本记录的提交后，`fb7f8bcb0` 依然作为 `main` 祖先保留，`sage-release-evidence` 保持通过。
