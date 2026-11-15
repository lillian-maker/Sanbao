---
title: 事项行内开始动作、工作区徽标与关联管理折叠
doc_type: other
module: sage-shell
topic: matter-row-actions-and-sidebar-icons
status: implemented
created: 2026-11-16
updated: 2026-11-16
owner: self
source: human+ai
---

# 事项行内开始动作、工作区徽标与关联管理折叠

- ADR：[ADR-0491](../../../adr/ADR-0491.md) D9。
- 计划：[Sage 产品壳与桌面端 UI/UX 深度改良](../../../plans/2026-11-15-sage-shell-uiux-overhaul-plan.md) 的批次 B4 剩余项。

## Problem

工作区页的「事项」区块里，开始一个事项要先在折叠区外的三段表单里选事项、选工作区、点「关联、设为默认并选择」。已关联事项的日常动作（设为当前）和低频管理动作（解除关联、清除默认、改绑）混在同一组控件里，视觉权重相同。侧栏工作区树仍用统一文件夹图标，工作区页已保存的图标与颜色没有延伸到侧栏。

## Decision

1. 事项行直接给出意图动作，由 `matterStartAction` 按投影事实决定标签：
   - 当前事项：「当前事项」（禁用）。
   - 已有默认关联：「设为当前」，走 `context/select` + `expectedContextGeneration`。
   - 已有关联但无默认：「设为默认并开始」，走 `linkAndSelect`。
   - 未关联且只有一个工作区：「关联并开始」，走 `linkAndSelect`。
   - 未关联且多个工作区：行内出现「选择工作区」下拉 + 「开始」按钮；选择只写入本行 UI 状态，确认后仍走 `linkAndSelect`。
   - 归档事项、无有效 `matterRef`、上下文 `unavailable`：不渲染动作。
2. 事项行在标题旁显示「工作区 X」徽标，取自 `matterList` 投影的 `workspaceTitle`。
3. 原有关联表单（关联事项 / 关联工作区 / 关联并选择 / 解除关联 / 清除默认）整体收进默认折叠的 `<details>`「工作区关联管理」。`linkNote` 移出折叠区，拒绝原因保持可见。所有既有 `aria-label`、`select` 与按钮文案不变。
4. 新增 `workspace-appearance.ts` 作为图标/色调映射的唯一事实家：`方格/闪电/星标` → grid/bolt/star，`绿/蓝/橙` → success/brand/warning，缺省 → folder。工作区页行与侧栏工作区树共用。

## Alternatives considered

- **删除管理表单，只留行内动作**：否决。解除关联、清除默认、改绑仍是合法操作，且既有测试与 CAS 合同依赖这组控件；折叠保留 DOM 与选择器，零合同破坏。
- **行内直接放三个小按钮（关联/设默认/选择）**：否决。三个动作对用户是同一个意图「开始这个事项」，拆开会把内部步骤泄漏到界面。
- **多工作区未关联事项沿用表单**：否决。行内选择 + 开始与单工作区路径同构，表单留给改绑场景。

## Consequences

- `desktop-matter-admin.spec.tsx` 的行内断言从「选择事项」改为按状态的新标签；新增一条用例钉住行内快路径与表单路径产生完全相同的三步请求序列与 CAS 代次。
- 多工作区行内选择是纯 UI 状态（`rowWorkspacePicks`），不落库；写路径仍只有 `linkAndSelect` 一个入口。
- 侧栏树的 `data-tone` 与图标与工作区页一致；没有保存外观的工作区仍是中性 folder。
- 包体：渲染包 1,806,639 字节，远低于预算。
