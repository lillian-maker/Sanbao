---
title: TODO-B10 视觉矩阵与混合包核销——主题/F08 已在位，F10 接入，F13/F14 记 deviation
doc_type: other
module: sage-shell
topic: b10-visual-matrix-boundary
status: stable
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

# TODO-B10 视觉矩阵核销

## Problem

台账 TODO-B10 是混合包：4 命名主题×深色矩阵、收件唤醒策略、工作区规则、审核卡、成果版本 diff。逐项侦察后各自的真实投影源不同，不能按一张票整体实现或整体拒绝。

## Decision

逐项裁决如下：

| 子项 | 裁决 | 依据 |
|---|---|---|
| 4 命名主题×深色 | **已交付，核销** | ADR-0440/B7-3：4 套样式 overlay + `style` 设备偏好 + 设置选择器 + token 矩阵。`desktop-enterprise-style` / `desktop-settings-view` 28/28 通过复核 |
| F08 内容审核卡 | **已交付，核销** | `review-reports-section.tsx`（S023）：报告与发现走 state 投影，severity 三档、pending/applied/dismissed 处置、`POST /.sage/reviews`。`desktop-review-reports` 通过复核 |
| F10 成果版本 diff | **本批实现** | 后端 R13 路由（`/.sage/artifacts/versions` + `/.sage/artifacts/diff`，GET、具名 unavailable）此前零渲染消费。本批在 ArtifactRail 每张成果卡加「版本历史」入口，懒加载版本列表，双版本下拉 + 「查看差异」渲染只读 hunks（added/removed/unchanged 着色） |
| F13 收件唤醒策略 | **deviation** | Figma 帧 51/52 的三态是**投递策略**（实时/摘要/静默）；现有 `wakePolicy{poll/webhook,intervalSec}` + paused + 入站消息账本覆盖的是**轮询机制**。投递策略需要 inbox 消息的通知投递面（新生产者）与渠道 `deliveryMode` 字段——属新能力立项，不是缺陷修复 |
| F14 工作区规则 | **deviation** | Figma 证据（备注 + 正文残片：「工作区规则 v3」「回复按工作区规则使用德语」）显示规则是**工作区级约定文档**带版本历史；gap plan 的「命中拦截」语义在帧内无证据。现有 `.sage/rules/` 文件注入已覆盖文本约定。受管版本化规则域（账本+回滚+上下文注入）是独立立项 |

F10 实现约束：

- 浏览器组件仅在用户点开「版本历史」后挂载——未打开的卡零请求。
- `unavailable` 显示具名 reason，绝不渲染为空历史或空 diff。
- diff 只读：hunks 来自 store 已确认的两版本，不产生任何写回。
- 版本不足两版时不出示对比控件；`from === to` 时按钮禁用。

## Alternatives considered

- **F13 按字面实现投递策略**：需要给 inbox 入站消息新增通知生产者并扩展渠道 schema。规模中等但改变了「唤醒」语义边界，且 Figma 三态与现有 poll/webhook 机制的映射未经产品裁决——本批不动，记 deviation 待立项。
- **F14 按 gap plan 实现「命中拦截」**：帧内无可执行策略语义证据，实现即虚构。按 Figma 证据做受管规则文档域也可行，但与 `.sage/rules/` 现有注入链的关系需要单独设计——本批不动，记 deviation 待立项。
- **F10 版本入口放进「更多操作」菜单**：菜单是 `<details>` 原生折叠，面板无处安放；独立按钮 + 条件渲染更直接、可测。

## Consequences

- TODO-B10 核销：3 项在位核销（主题、F08）+ 1 项实现（F10）+ 2 项具名 deviation（F13、F14）。
- F13/F14 若日后立项，各自需要先裁决域定义（投递策略语义 / 规则文档域与 `.sage/rules/` 的关系），再动代码。
- P1 与 P2 台账全部核销；剩余事项只有 F13/F14 deviation 对应的潜在立项与 kickoff 七段计划投影（需模型调用立项）。
