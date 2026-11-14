---
title: B04 右栏标签与并行分支核销——标签集已对齐 Figma，并行分支无运行时事实记 deviation
doc_type: other
module: sage-shell
topic: artifact-rail-tabs-parallel-branches
status: implemented
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

## Problem

TODO-B04 票面要求两件事：「多专家并行分支状态卡片（`parallelBranches[]`）」与「右侧 ArtifactRail 多标签页切换（最多 6 个标签）」。核查发现两半的真实状态完全不同：标签集已在 S1 批次对齐 Figma；并行分支没有任何运行时事实可投影。

## Decision

**标签集半核销**：`5e70040b`（右栏 S1 标签集对齐 Figma，用户裁决 Option A）已交付——固定标签 进度/成果n/资料n，条件标签 参与者n（有真实投影才出现）与 artifact 预览 tab，`ARTIFACT_RAIL_TAB_LIMIT = 6`，计数只在投影读成功时显示，方向键/Home/End 键盘导航齐备。Figma 帧 13 的「已打开 artifact tab」由预览 tab 承载；单预览（一个非特权 WebContentsView）是既定架构，帧 13 设计稿本身只呈现一个预览区。

**并行分支半记 deviation，不实现**：`parallelBranches[]` 在 contracts/client/main 全仓零命中。Sage 会话是单 agent 执行——automation 调度器明确「never calls a model and never executes a Playbook」（`automation-scheduler.ts` 规则 6，due 触发只写 `skipped`/`executor-not-wired`）；PlaybookStep 是 `ordinal` 顺序步骤，`expertRef` 只是作者钉的 lane 标记，不产生并行运行；编排面板的诚实态即「本机没有多专家并行执行的运行时记录」（figma-session findings 已记 deviation）。渲染并行分支卡 = 虚构运行时事实，违反诚实原则。

**参与者 tab 保持诚实缺位**：`ArtifactRailParticipant` prop 与条件渲染已就位，但无会话级参与者投影源——会话不记录其运行于何种 expert/preset（`agentPresets` 只是能力清单条目），review 报告的 `expertIds` 是评审域事实、语义不等于「会话参与者」。无源不渲染。

## Alternatives considered

- **用 review expertIds 或 playbook expertRef 冒充会话参与者**：语义不符（评审参与者/编排 lane ≠ 会话执行者），且会话本身无 expert 绑定事实——否决。
- **为并行分支卡造投影**：需要先有并行专家执行运行时与会话投影，属新能力立项（与 kickoff 规划投影、follow-up suggestions 同类），不是 UI 批次能补的——否决本批实现，记为后续立项项。
- **多 WebContentsView 实现多 artifact 同开预览**：帧 13 证据只显示单预览区，现有单预览+预览 tab 已满足「已打开 artifact tab」语义；N 视图改造收益无设计依据——不做。

## Consequences

- TODO-B04 核销：可实现半已交付并验证；不可实现半以具名 deviation 收口，阻塞事实（无并行运行时）写入台账，后续若立项并行执行能力再回来接 `parallelBranches[]` 投影。
- 「多专家并行执行 + 会话级参与者投影」成为与 kickoff/follow-ups 并列的能力缺口清单项：三者都需要先有真实运行时/投影源，UI 侧已全部就位等数据。
- 右栏标签集即 Figma 终态形态：固定 3 + 条件 参与者 + 预览 tab，≤6 上限为常量契约。
