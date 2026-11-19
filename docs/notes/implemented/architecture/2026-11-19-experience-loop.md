---
title: A16 经验进化环——编排页失败聚类与带回归证据的提案晋级
doc_type: architecture
module: sage-shell
topic: experience-loop
status: stable
created: 2026-11-19
updated: 2026-11-19
owner: self
source: human+ai
---

# A16 经验进化环（ADR-0501）

- 日期：2026-11-19
- 状态：implemented
- 决策记录：[ADR-0501](../../../adr/ADR-0501.md)
- 来源：A16 票据（`docs/plans/agent-modules.json`），用户指令「做 A16」

## Problem

A16 要求「轨迹账本 → 失败聚类 → drafts 提案 → A03 回归 → 人工批准晋级」。链路逐段核对：

1. 轨迹账本已有多本（A02 遥测、Playbook 运行、Automation 运行、会话日志、反馈），但没有一本同时具备「失败 + 原因 + 设备级」。Playbook 运行账本是唯一既含 `status='failed'` 又含 `reason` 且已在 state 上的账本。
2. A03 是仓内 CLI：baseline 为空、任务集不经过 Sage 会话、runner 不随包、main 不能 import——应用内无法真实跑回归，只能要求人工回填 CLI 产物路径作为证据。
3. 召回链只读 `memory/items.json`：草案若写进 items，会在批准前被注入提示。
4. approval-grants、acceptance、action-confirmations 的语义都不匹配提案审批（工具等待 / matter 锁版本 / 单 run 内存态）。

## Decision

1. **不新建轨迹账本**：聚类读既有 Playbook 运行账本，覆盖窗口（保留最新 ≤512 条）在 UI 写明。
2. **聚类是渲染层纯函数**：仅 failed 步骤、按 reason 精确分组、无 reason 归「原因未记录」、20 类上限、每类 5 样本、省略数具名。
3. **提案落独立账本** `$SAGE_ROOT/memory/proposals.json`（0600、上限 200、同 clusterKey 仅一个草案）；草案不进 items.json、不进召回链；不可读返回具名不可用。
4. **人触发、人编辑**：编排页聚类行「生成提案」打开预填模板的编辑器，保存才创建；无后台自动生成或晋级。
5. **晋级门 = A03 回归证据引用**：`proposal-promote` 必须携带 `docs/eval/runs/*.json` 形态引用；晋级把 lesson 追加为 lessons 记忆（source=proposal），提案记录证据引用与 memoryId。应用不运行 A03，证据是人工 attestation（ADR 写明）。
6. **零新增路由**：三个 act 挂在既有 `/.sage/memory` POST；矩阵与门禁 operations 同步，分母 91 不变。
7. **先 lesson 后标记**：崩溃窗口可能重复追加一条 lesson；反向顺序会产生「已晋级但无 lesson」的假事实。

## Alternatives considered

- **应用内跑 A03**：runner 不随包、baseline 空、任务集不经过 Sage —— 会产出假分或假 skip 被当证据。
- **后台自动聚类并生成提案/自动晋级**：与「在线只记录、离线才进化」和「验证器与发布门槛对 Agent 只读」冲突。
- **提案写 items 或知识库**：批准前即进入 A05 召回，等于自动晋级。
- **复用 acceptance / approval-grants / action-confirmations**：三者语义分别是 matter 验收、工具等待、单 run 内存确认，都不承载提案生命周期。
- **跨源聚类（遥测 + 反馈）**：遥测无错误码/工具名；反馈无 run 关联键。第一版只聚 Playbook 步级失败并在 UI 明示。

## Consequences

- 正向验收成立：真实失败样本（Playbook 步级）→ 聚类 → 编辑后提案 → 无证据拒绝晋级 / 有证据晋级为 lessons 记忆。
- 局限：聚类只覆盖 Playbook 步级失败与保留窗口；回归证据是人工回填；promote 有一次重复追加窗口。
- 新增测试：账本与路由 6 条、聚类纯函数 3 条、界面 5 条；全量 334 文件 / 3729 通过。
