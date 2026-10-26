---
title: P07 建叶走上游 PR——零叶伞行的签字终于有了落点
doc_type: process
module: sanbao-integration
topic: p07-leaf-expansion-upstream-pr
status: stable
created: 2026-10-26
updated: 2026-10-26
owner: self
source: human+ai
---

# P07 建叶：走上游 PR

- 签字记录：[P07 视觉验收签字](../surface/2026-10-26-collaboration-visual-acceptance.md)
- 上游 PR：[zjgulai/sanbao_ui#1](https://github.com/zjgulai/sanbao_ui/pull/1)
- 范围裁决：[ADR-0379](../../../adr/ADR-0379.md) D1
- pin 契约：[ADR-0006](../../../adr/ADR-0006.md)、[ADR-0008](../../../adr/ADR-0008.md)

## Problem

owner 于 2026-10-26 签字通过 P07 视觉验收。但 `QDR.P07.scope.unexpanded` 是组级伞行，`applicability = unreviewed`，组内零叶——**签字成立，矩阵里没有一行可以承载它**。

按 ADR-0379 D1，伞行不承载自身 UI，核销只能由组内叶状态表达。要记账必须先建叶。

## 三条路径与选择

| 路径 | 内容 | 裁定 |
| --- | --- | --- |
| A. 上游 PR | 改 `sanbao_ui` 的 catalog + ledger，更新 Sage 的 vendor pin | **owner 选定** |
| B. Sage 侧叶台账 | 不动 vendor，另立台账 | 否决：矩阵看不到这些叶，等于两套事实，违反「一份事实一个家」 |
| C. 只记文档 | 等上游更新后一次性建叶 | 否决：不推进矩阵，只是延后 |

## Decision

### D1 · 三个叶，对应源工作台已有的三个视图

| 叶状态 | 视图 | ledger 写入深度 |
| --- | --- | --- |
| `QDR.P07.projects.list` | 列表 + 状态页签 + 搜索 + 空态 | read |
| `QDR.P07.projects.detail` | 项目详情 + 该项目的本地 Issue | read |
| `QDR.P07.projects.draft` | 新建表单 | write |

**证据来自源工作台本身**：`vendor/sanbao-prototype/src/pages/CollaborationCollectionWorkbench.tsx` 的 projects section 已有 `list` / `detail` / `project-draft` 三个 view。这不是从 Sage 侧倒推出来的状态，也不是发明的页面。

`implemented: false` 保持不变——源侧标记在矩阵里不具权威性（门禁 `ambiguous-source-implemented` 会判红）。

### D2 · catalog 与 ledger 同批改，计数同步 206 → 209

生成器与门禁里硬编码的四处期望值同批更新：`states.length`、`ledgerRows.length`、`defaultReview 191 → 194`、以及三类计数摘要（`observed 123 → 126`、`prototype-host-wired 44 → 47`、`defer 193 → 196`）。

这些是**显式登记制**：行数变化必须逐处改，不允许从数据自动推导。这样任何人加行时都会看到自己被要求确认什么。

### D3 · 矩阵里镜像 catalog/ledger，不写间接引用

第一版我在矩阵的 `source.trigger` 写了「见 catalog 对应行的 trigger」。生成器报 `source-row-drift`——因为同一事实被写在两个地方且内容不同。

这是「一份事实一个家」的直接违反。改为矩阵逐字镜像 catalog 的 `title`/`trigger`/`exit`/`evidence`/`notes`，与 ledger 的 `class`/`wire_depth_target`/`status`/`evidence`。

### D4 · pin 更新与行为变更分开提交

按 ADR-0006/0008：上游仓的 catalog 改动先单独提交并开 PR；Sage 侧的 pin 更新与之分离。两件事的影响面不同——一个是源事实，一个是 Sage 的消费契约。

## Verification

### 门禁与生成器

| 命令 | 结果 |
| --- | --- |
| `gen-sage-sanbao-state-matrix.mjs --check-source` | PASS（209 rows） |
| `gen-sage-sanbao-state-matrix.mjs --check` | PASS（209 rows；integrated 151） |
| `node --test scripts/gates/sage-sanbao-state-matrix.test.mjs` + `sage-progress-taxonomy.test.mjs` | 42/42 pass |
| `node scripts/gate.mjs --scope sage --mode quick` | **51/51**，objects 994/994 |

### 矩阵读数变化

| 项 | 之前 | 之后 |
| --- | --- | --- |
| rows | 206 | **209** |
| `required` | 148 | **151** |
| `integrated` | 148 | **151** |
| 组数 | 59 | 59（不变） |
| `sourceKinds.observed` | 123 | 126 |
| `prototype-host-wired` | 44 | 47 |
| `legacyReview.defer` | 193 | 196 |

三个新叶带着完整五维证据进入 `integrated`：`ui` + `applicationService` 有 tracked-test，`electronAcceptance` + `visualAcceptance` 有 owner 签字与真机读数，`hostIntegration` 按 ADR-0379 D2 记 `not-applicable`（数据全部来自 Sage 自有本地 store，交付路径不触发任何 Host 调用）。

## Consequences

- P07 的签字终于有了落点：三行 `integrated`。
- **`required` 分母从 148 涨到 151**——这是本轮最重要的副作用。今后「integrated 151/151」的描述与之前的「148/148」不是同一件事，不能混用。
- `QDR.P07.scope.unexpanded` 仍是 `unreviewed` / `pending`。组里现在有 3 个叶全部 integrated，按 2026-10-11 的迁移判据，该伞行的 `ui` 维可以派生了；但这属于下一批工作，本轮不动。
- 上游 PR 未合并前，Sage 的 vendor 是 `feat/p07-collaboration-leaves` 分支的 HEAD，不是 `main`。pin 记录的 `upstream-sha` 是分支提交，合并后需要再对齐一次。

## 未决

1. **上游 PR 待合并。** 合并后 `upstream-sha` 会变成 main 上的新提交（内容相同，SHA 不同），pin 需再更新一次。
2. **P07 伞行的 `ui` 维未派生。** 组内已有 3 个 integrated 叶，按迁移判据可以核销伞行的 `ui`；本轮只做完建叶与矩阵记账。
3. **其余 35 个零叶组未动。** 它们按差距码分类，前置是真实业务对象，不是建叶。
