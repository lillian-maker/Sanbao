---
title: 36 条零叶伞行的源产品观察结论——页面存在，缺的是业务对象不是入口
doc_type: analysis
module: sanbao-integration
topic: zero-leaf-scope-source-observation
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human+ai
---

# 36 条零叶伞行的源产品观察结论

- 矩阵：[tracked state matrix](../../../specs/2026-09-27-sanbao-to-sage-ui-state-map.json)
- 接线台账：[source-state-wiring.csv](../../../design-loop/source-state-wiring.csv)
- 判据原文：[ui-wiring-matrix.md](../../../design-loop/ui-wiring-matrix.md)（差距码表）
- 源副本：`vendor/sanbao-prototype/`（pin `879f1f14`；嵌套仓不入库，故以行内代码引用而非链接）
- 前批记录：[19 条伞行 ui 核销](2026-10-25-scope-rows-ui-migration-second-batch.md)

## Problem

上一轮的 Note 结论是「36 条零叶组是未核验入口，源产品静态证据里都还没确认这些入口存在」。owner 指示做源产品观察来确认。

观察完成后，**那个结论是错的**，必须纠正。

## 观察读数

### 36 组全部在接线台账里有 route_case

`docs/design-loop/source-state-wiring.csv` 共 206 行（与矩阵一一对应）。36 条零叶伞行 **36/36 都在表内**，每行都有 `route_case`、`initial_variant` 与 `open_gap`。

如果它们的入口未被确认存在，就不会有 route_case。

### 36 组对应的源工作台页面全部真实存在

| 组 | route_case | 源页面文件（`vendor/sanbao-prototype/src/pages/`） |
| --- | --- | --- |
| P07/P08/P09/O12 | `COLLABORATION` | `CollaborationCollectionWorkbench.tsx` |
| P10/P11/O06 | `AGENT-RUNTIME` | `AgentRuntimeWorkbench.tsx` |
| P05/O09 | `PLUGIN` | `SettingsExtensionWorkbench.tsx` |
| P12/O10/O11/A03/A04/A05 | `ARTIFACT` | `ArtifactWorkspaceWorkbench.tsx` |
| P15 | `MULTIPANE` | `WorkspaceMultipaneWorkbench.tsx` |
| P17/O13/O14 | `ENTRY-SYSTEM` | `EntrySystemWorkbench.tsx` |
| O03/O05/O07 | `COMPOSER` | `ComposerDesignWorkbench.tsx` |
| O04 | `TASK-WORKSPACE` | `TaskSearchWorkspaceWorkbench.tsx` |
| S03 | `APPROVAL` | `ApprovalPlanWorkbench.tsx` |
| S04 | `PLAN` | `ApprovalPlanWorkbench.tsx` |
| S05/S06/S07 | `EXECUTION` | `ExecutionLifecycleWorkbench.tsx` |
| S11/S12/S13 | `RESILIENCE` | `SessionResilienceWorkbench.tsx` |
| M03/M04/M05 | `TOOL-RESULT` | `ToolResultWorkbench.tsx` |
| S09 | `GENERIC` | `RemainingScopeWorkbench.tsx` |

我的上轮判断把「源副本的 `sourceKind` 字段是 `static-only`」误读成「源产品没有页面」。实际含义是：矩阵记录的是 Qoder 静态包线索，而 Sanbao 原型已经为这些范围**建好了可运行的工作台演示面**。

### 36 组的缺口是「无真实业务对象」，不是「无页面」

按 `ui-wiring-matrix.md` 的差距码表原文：

| 差距码 | 原文定义 | 36 组内计数 |
| --- | --- | --- |
| `fixture-not-business` | 组件存在且有本地回放，但无相应真实业务对象/命令/回执 | 30 |
| `scope-undecided` | 首版产品范围尚未决定；不因回放存在就实施，也不永久删除候选 | 2 |
| `deferred-real-integration` | 用户已决定真实接线后置，保留设计覆盖，不计作首版已实现能力 | 2 |
| `correction-ui-missing` | O12 实际实现为 IssueRun 记录，已发送要求更正仍需新增工作面 | 1 |
| `parameter-required` | 干净 state 直达落 GENERIC，只有合法同源参数才进专用回放 | 1 |

源工作台自己的文案也印证这一点。`CollaborationCollectionWorkbench.tsx` 的 `COPY.projects.description` 原文：

> 用项目分组查看当前演示任务，确认列表、状态筛选和详情回退之间的信息层级。

`COPY.issues.description` 原文：

> Issue 的状态、负责人和运行记录都只来自本地示例，用于验证任务定位与返回路径。

## Decision

### D1 · 36 条零叶组维持 `unreviewed`，不建叶、不改适用范围

理由：它们的缺口已被差距码分类裁定。`fixture-not-business` 的定义是「无相应真实业务对象/命令/回执」，`deferred-real-integration` 的定义是「用户已决定真实接线后置」，`scope-undecided` 的定义是「首版产品范围尚未决定」。

这三种都不是「Sage 侧还没接完」，而是「Sage 侧不该现在接」。

### D2 · 建叶的前提是业务对象存在，不是页面存在

页面已经在 Sanbao 原型里存在且可运行。建叶需要的是真实业务对象、命令与回执三元组：

- `fixture-not-business`（30 条）：需要真实的项目/讨论/Agent/Runtime/产物/工具结果数据模型与命令通道。
- `scope-undecided`（2 条，P17 / A06）：需要 owner 决定首版是否纳入（游乐场与新手引导、语音便签）。
- `deferred-real-integration`（2 条，O06 / O07）：用户已决定后置，不推进。
- `correction-ui-missing`（1 条，O12）：需要新增工作面，不只是补数据。
- `parameter-required`（1 条，S09）：需要合法同源参数的默认装配，不是无参可达。

### D3 · 纠正上轮 Note 的错误结论

[19 条伞行 ui 核销](2026-10-25-scope-rows-ui-migration-second-batch.md) 的 D3 与「未决 1」写着「36 条零叶组的 trigger 是待核验入口，源产品静态证据里都还没确认这些入口存在」。

这个结论已作废。正确结论是：**入口与页面都存在，缺的是真实业务对象**。该 Note 已加注纠正指向本页。

## Alternatives considered

| 方案 | 为什么不采用 |
|---|---|
| 给 36 组建叶并接线 | 页面已在原型里；建叶需要业务对象/命令/回执，伪造数据会违反 ADR-0283 D3 |
| 把 30 条 `fixture-not-business` 标 not-applicable | 差距码的定义不是「不需要」，是「还没有」。N/A 会被读成已裁决 |
| 把 P17/A06 的 `scope-undecided` 直接标 N/A | 需要 owner 决定首版范围，不是执行侧判断 |
| 参照 Sanbao 工作台在 Sage 复刻同一演示面 | Sanbao 工作台是设计演示面，不是 Qoder 原产品页面；在 Sage 复刻会同时制造「假的已接线」与「偏离原产品」两个问题 |

## Consequences

- 36 条零叶组的 blocker 需要更新为准确的差距码，不能再写「待核验入口」。
- 「做完产品每个页面的接线」的准确剩余边界 = 30 条需要业务对象 + 5 条需要裁定/新增/参数装配。
- 148 条 required 行不受影响，仍 100% integrated。
- 伞行 `ui` 维：19 verified + 36 pending，不变。

## 未决（需要 owner 决定）

1. **P17 游乐场与新手引导、A06 语音讨论摘要与便签**：`scope-undecided`，首版是否纳入需要你定。
2. **30 条 `fixture-not-business`**：它们需要真实业务对象。这批对象里哪些属于 Sage 首版范围，需要产品判断——不是执行侧能决定的。
3. **O12 `correction-ui-missing`**：需要新增工作面，可独立排期。
