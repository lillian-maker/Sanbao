---
title: B6 立项——多专家编排运行时与协作图谱读模型
doc_type: architecture
module: sage-shell
topic: orchestration-runtime
status: proposed
created: 2026-11-17
updated: 2026-11-17
owner: self
source: human+ai
---

# B6 立项：多专家编排运行时与协作图谱读模型

- 日期：2026-11-17
- 状态：立项（用户批准）。本 Note 是范围与阶段合同；实现按阶段各自出 Note 与门禁证据。
- 决策记录：[ADR-0493](../../../adr/ADR-0493.md)
- 前置评估：[B6 画布类界面立项评估](../surface/2026-11-16-b6-canvas-admission.md)
- 计划：[Sage 产品壳与桌面端 UI/UX 深度改良](../../../plans/2026-11-15-sage-shell-uiux-overhaul-plan.md) 批次 B6

## Problem

编排视图（`orchestration-page.tsx`）当前是诚实的说明页：Playbook 可以保存与发起运行，但运行只是记录（`PlaybookRunRecord` 的注释原文：「The run is a record, not a promise」），步骤不逐步执行，多专家协作没有运行时事实。泳道画布因此没有可画之物，`@xyflow/react` 依赖准入被评估为暂不采纳。

本次立项回答一个问题：把「Playbook 保存 → 发起运行 → 步骤执行 → 协作可视化」这条链补成真实闭环，需要哪些运行时与读模型，以及按什么顺序交付。

## Decision

### 范围

两个交付物，画布 UI 不在本立项内：

1. **多专家编排运行时（orchestration runtime）**：消费 `PlaybookRecord.steps`（`{ordinal, instruction, expertRef}`），把一次 `playbook.run` 从「写一条运行记录」变成「逐步骤执行并落步骤级结果」。步骤绑定 `expertRef` 时使用该专家的会话/回合通道执行 `instruction`；未绑定时走默认通道。步骤结果（状态、产出引用、失败原因、起止时间）写入领域存储，由运行时事件驱动。
2. **协作图谱读模型（collaboration read model）**：在现有 `graph-store` 投影之上新增运行时协作边——步骤交接（handoff）与共步协作（collaborates）的**执行事实**版本，与现有「声明语义」边分开命名（ADR-0493 D4）。

### 权威边界

- 运行时归 main 进程所有，经 Application Service 暴露端口；renderer 只发 `ActionIntent`、只消费 ViewState/投影，不得本地推断步骤状态。
- 步骤执行事实的唯一家是运行时写入的领域记录；图谱投影只读不写。
- `expertRef` 解析失败、专家不可用、步骤失败都必须落成带原因码的步骤结果，不得静默跳过。

### 阶段门（每阶段独立验收后才进下一阶段）

| 阶段 | 交付 | 验收 |
| --- | --- | --- |
| P1 读模型合同（已完成，[实现 Note](../../implemented/architecture/2026-11-17-b6-orchestration-runtime-p1-read-model.md)） | step 级状态字段 + 运行时协作边的投影合同；现有 Playbook/Run 数据的诚实投影（无执行事实则步骤状态如实为空/未执行） | 合同测试 + 编排页如实渲染既有数据 |
| P2 顺序执行（已完成，[实现 Note](../../implemented/architecture/2026-11-17-b6-orchestration-runtime-p2-sequential-execution.md)） | Playbook run 逐步骤执行，单专家或默认通道，步骤结果落库 | 一次真实 Playbook 运行产生完整步骤结果记录 |
| P3 多专家并行（已完成，[实现 Note](../../implemented/architecture/2026-11-17-b6-orchestration-runtime-p3-parallel-dag.md)） | 步骤依赖声明、并行调度、执行事实协作边进图谱投影 | 并行步骤的运行记录 + 图谱读模型含执行边 |
| P4 画布重估（已完成，[实现 Note](../../implemented/surface/2026-11-17-b6-orchestration-runtime-p4-swimlane-canvas.md)） | 泳道 UI 设计 + `@xyflow/react` 准入重评（否决第三方依赖，采用零依赖确定性 SVG 专家泳道画布） | 编排页真实渲染专家泳道与 DAG 拓扑 |

### 明确不做（本立项内）

- 不画泳道画布、不引入 `@xyflow/react`（触发条件未变，见前置评估）。
- 不改 Playbook 存储格式；`PlaybookRecord`/`PlaybookRunRecord` 只增不改语义。
- 不动 `collaborationEdges` 现有 `collaborates`/`handoff` kind 的语义（它们来自领域记录声明，保持原样）。
- 不做定时触发的自动编排执行——那是自动化域的事，运行时只管「一次 run 的步骤执行」。

## Alternatives considered

- **先做画布 UI 再补运行时**：否决。没有读模型的画布只能画假数据或空画布，违反诚实性约束（ADR-0448 D6 一脉）。
- **复用现有 `collaborationEdges` 承载执行边**：否决。现有边是「声明的协作」（ownerExpertIds 共属、handoffContract 字符串解析），与「执行的协作」语义不同；混用会让图谱读者分不清哪条边有运行时事实。
- **立项即准入 xyflow**：否决。P1–P3 落地前画布没有数据，依赖成本（约 3 MB 解压）与重写成本无收益。
- **运行时直接产出画布节点坐标**：否决。UI 布局是表现层职责，读模型只给事实（步骤、专家、依赖、状态），坐标由 UI 决定。

## Consequences

- 编排页「还需要什么」清单的泳道编排、步骤执行、运行结果三项进入正式排期；页面文案在 P1 落地后可改为如实描述已交付部分。
- `PlaybookRunRecord` 需要扩展步骤级明细（或新增步骤结果集合），这是 P1 合同的一部分，届时走 contracts 变更流程。
- 每阶段完成时出实现 Note 并更新本 Note 状态；P4 之前 `@xyflow/react` 不进入 `package.json`。
- 若 P2 发现单步执行的会话通道成本不可接受（例如每步都要新会话），需回到本 Note 修订阶段门，不得静默降级为「只写记录」。
