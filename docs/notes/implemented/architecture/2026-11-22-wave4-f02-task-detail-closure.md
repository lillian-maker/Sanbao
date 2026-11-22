---
title: Wave 4 任务详情 69 帧全态收口：输入框三弹层与预览、并行子运行卡、估算授权、分叉与无缝上翻记录
doc_type: architecture
module: sage-shell
topic: wave4-f02-task-detail-closure
status: stable
created: 2026-11-22
updated: 2026-11-22
owner: self
source: human+ai
---

# Wave 4 任务详情 69 帧全态收口（F02）

- 日期：2026-11-22
- 对应 ADR：[ADR-0522](../../../adr/ADR-0522.md)
- 关联规格与票据：[架构规格](../../../specs/2026-11-22-agent-architecture-uiux-baseline-upgrade-spec.md)、[执行票据 F02](../../../plans/2026-11-22-agent-architecture-uiux-execution-tickets.md)

## Problem

对照 Figma 主稿任务详情分区 69 张帧（帧 05–13 及新增弹层/估算授权状态帧 `2520:43..591`、`2736:43..3433`），高频会话工作台仍存在四处交互断层：

1. **输入框弹层吞错误态、斜杠菜单混排、缺快捷上传与发送前上下文预览（F02a）**：`composer-expert-picker.tsx` 将 `fetchCustomExperts` 网络/读取失败静默吞为 `[]`，无法与真实空列表区分；`composer-inputs-entry.tsx` 失败态缺少一键重试；斜杠菜单把直接发往会话的命令与本地展开的模板混在同一平铺列表；用户发送前看不到本轮携带的专家/技能/附件汇总。
2. **并行子运行不可见、消息分叉缺快捷键、授权卡缺消耗与范围估算（F02b）**：`readDesktopSubRuns` 虽已存在但未在主对话流内渲染帧 06（`680:2`）并行工作卡；帧 10（`671:2`）「从这条消息新建任务」缺少 `⌘⇧F` 快捷键直达；帧 12（`672:2`）与 `2736:43..3433` 要求的工具范围与 token 消耗估算确认详情尚未接入 `ApprovalPendingCard`。
3. **长会话超 12 轮后主对话流无法向上翻页（F02c）**：`MAX_STREAM_TURNS = 12` 截断早期回合后，用户只能去右栏「档案」抽屉翻查，无法在主对话流顶部无缝加载更早对话并保持阅读滚动位置。
4. **右栏缺真实参与者派生且需刚性钉死 6 标签上限（F02d）**：会话已有协同审核报告专家参与记录时，右栏未自动派生真实「参与者」标签；标签数组需机械切片确保不超过帧 13（`683:2`）规定的 6 标签上限。

## Decision

1. **F02a 输入框三弹层四态、斜杠双分组与发送前预览**：`composer-expert-picker.tsx` 与 `composer-inputs-entry.tsx` 显式区分 `loading / empty / error` 并补齐单弹层内 `[重试]`；抽离 `composer-slash-and-preview.tsx`，将斜杠候选分为「会话命令」与「快捷模板」双组（保持连续选项下标兼容键盘导航），新增 `ComposerPreSendPreviewBar` 与工具栏一键「上传」入口，同时使 `desktop-composer.tsx` 行数降至 800 行以内。
2. **F02b 流内并行工作卡、`⌘⇧F` 分叉与范围/消耗估算授权**：新增 `session-parallel-subruns.tsx` 在会话流内按需读取 `/.sage/session/history`（`sub-runs`）渲染并行子任务与可展开输出；在 `session-fork-menu-item.tsx` 标注 `⌘⇧F` 并在 `session-view.tsx` 绑定全局 `⌘⇧F` 触发 `forkDesktopDraft`；在 `ApprovalPendingCard` 增加「范围与估算」展开区展示受控工作区边界与预计附加 token 区间。
3. **F02c 主对话流顶部无缝历史翻页并保持滚动锚**：新增 `session-history-banner.tsx`，当活跃窗口达到 12 轮上限时在 `.message-scroll` 顶部展示「↑ 加载更早对话记录」，按游标读取 `readDesktopRuns` 与 `readDesktopRunDetail` 并在 `useLayoutEffect` 中按 `scrollHeight` 增量补偿 `scrollTop`，杜绝视口跳动。
4. **F02d 右栏真实参与者派生与 6 标签硬上限**：`session-view.tsx` 在未显式传入 `participants` 且当前事项存在已读审核报告时，从真实 `expertIds` 派生参与者列表（无记录时保持缺席不渲染）；`session-artifact-rail.tsx` 对标签数组执行 `.slice(0, ARTIFACT_RAIL_TAB_LIMIT)` 并在产物卡透传 `preflight` 预检结论。

## Alternatives considered

- **在 `desktop-composer.tsx` 与 `session-view.tsx` 内直接内联新增全部状态逻辑**：否决。两文件原本已处于 798 行与 796 行临界点，内联必破 `ADR-0429 D69` 的 `< 800` 行零例外门禁；按职责抽离三个独立小组件使主文件反而净减行数。
- **长会话默认一次性拉取全部历史轮次**：否决。超长会话全量挂载会造成首屏卡顿与 DOM 膨胀；顶部按需游标加载兼顾首屏响应与完整可回溯性。

## Consequences

- 正面：主对话工作台闭合并行子任务可视化、消息一键分叉、授权范围与消耗预判、发送前上下文透明化及长会话原位回溯，完整对齐 Figma 主稿任务详情核心交互帧。
- 边界：不新增任何 `/.sage/*` 顶层路由（复用既有 `draft/create` 与 `session/history` 路由）；`desktop/` 全目录单文件严格 `< 800` 行。
