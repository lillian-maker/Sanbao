---
title: GUI-04 S2 侧栏菜单与弹层范围评估
doc_type: architecture
module: sage-shell
topic: gui-04-s2-sidebar-menus-scope
status: review
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# GUI-04 S2 侧栏菜单与弹层范围评估

- 决策基础：[ADR-0622](../../../adr/ADR-0622.md)（S1 已实施，S2 另签认）。
- 规范：[§3.2.10](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#3210-gui-04-组件家族与页头切片2026-12-06)。
- 票据：[GUI-04](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-04--组件家族与页头切片)。
- 前序评估：[S1 范围评估](2026-12-06-gui-04-sidebar-dialogs-scope.md)。
- 状态：S2 已签认并实施，见 [ADR-0623](../../../adr/ADR-0623.md) 与[实施记录](../../implemented/surface/2026-12-06-gui-04-s2-sidebar-menus.md)。
- 基线：`b2561211789af9466484b25f1a08f379a310f44f` 上的未提交工作树（含 S1）。

## Problem

S1 已把侧栏 5 种模态路径迁入共享 `Modal`，并修了工作区菜单外部点击与外观 select 方向键。剩余 6 个非模态面仍是自写实现：

1. 账号弹层用 `role=menu`，内容却包含资料块、套餐状态、`role=status` 与表单。
2. 快捷外观是 `role=menu` 内嵌 4 个 select。
3. 工作区「…」菜单与任务右键菜单保留 `role=menu`，但缺焦点进入、方向键、Escape 回焦与键盘打开路径。
4. 用量弹层是非模态 `role=dialog`，焦点与 Escape 只在局部生效。
5. 「等你处理」内联 disclosure 的行按钮被 `role=listitem` 覆盖。
6. 任务行关注徽标不在行按钮的可访问名称内。

## 逐面结论

| 面 | 推荐语义 | 主要缺口 | 修法 |
| --- | --- | --- | --- |
| 账号弹层 | 非模态 `dialog` | 菜单内容模型不合法；状态文本在菜单导航下不可读；busy 时首项禁用导致焦点不进入 | 容器改 `role=dialog`；触发器 `aria-haspopup=dialog`；焦点进入首个可用控件；删除 menuitem roving；保留 Escape、外部点击与回焦 |
| 快捷外观 | disclosure | `role=menu` 包表单；`aria-haspopup=menu` 是假承诺；无 `aria-controls` | 按钮删 menu 语义；面板改 `role=group` 并补 id/`aria-controls`；四个 select 不变 |
| 工作区「…」菜单 | menu | 无焦点进入/方向键/回焦；Tab 离开不关闭；外部点击谓词忽略任意工作区行 | 接入共享菜单壳；焦点进入首项；方向键循环；Escape/Tab 关闭并回焦；谓词收窄到本菜单与触发按钮 |
| 任务右键菜单 | menu | 无键盘打开路径；无焦点进入/方向键/回焦；批量与移动后不回焦 | 任务行补 Shift+F10/ContextMenu 打开；接入共享菜单壳；动作后回焦任务行 |
| 用量弹层 | 非模态 `dialog` | 禁用时焦点不进入；Escape 仅在面板内生效；无 `aria-controls`；详情后不回焦 | 保留 dialog；`aria-modal=false`；容器焦点；document Escape；条件回焦；详情先关闭再导航 |
| 等你处理 | disclosure | 行按钮被 `role=listitem` 覆盖；缺 `aria-controls`；计数名重复；行卸载焦点落 body | 行外包 `div role=listitem`；header 用单一名；列表 id/`aria-controls`；行卸载按 focus-within 回 header |
| 任务行关注徽标 | 状态并入名称 | 行按钮 `aria-label` 覆盖徽标状态 | 行名称追加徽标文案；视觉不变 |

## Decision

推荐签认 S2，按 5 片串行实施。同一文件只允许一个 writer。

1. **S2-1 账号弹层与外观**：改语义与焦点模型。同步更新 3 个 spec、2 个测试探针与 7 个 capture 脚本中对 `[role=menu][aria-label=账号菜单]` 的取用。先补 Red。
2. **S2-2 共享菜单壳 + 工作区菜单**：新增 `ui/menu-surface.tsx`（约 45–60 行），只负责 `role=menu` 容器、首项聚焦、方向键循环、Escape/Tab/外部关闭回调。接线工作区菜单，收窄外部点击谓词，批量动作回焦。
3. **S2-3 任务菜单**：任务行补 Shift+F10/ContextMenu 打开，接入同一菜单壳，动作与移动后回焦任务行。
4. **S2-4 用量弹层**：保留非模态 dialog，补容器焦点、document Escape、id/`aria-controls`、条件回焦与「详情先关闭再导航」。
5. **S2-5 等你处理与任务行徽标**：修 `role=listitem` 覆盖、`aria-controls`、名称重复与焦点回退；任务行名称并入徽标状态。

不改导航、视觉、宽度、读取协议与业务写路径。不新增依赖。

## 共享原语

只建菜单壳，不建通用 popover。消费者仅工作区菜单与任务菜单，两处行为逐字相同；共享壳可删掉现有两份 document 监听。账号弹层、外观、用量与关注区语义不同，不套该壳。等第二个非模态弹层出现再考虑共享 popover。

## Alternatives considered

- 账号弹层继续用 `role=menu`：拒绝。状态与表单不是菜单项，读屏无法按预期读取。
- 账号弹层改用共享 `Modal`：拒绝。会模态化并遮住工作上下文。
- 所有菜单面改成共享 Modal 或 popover 引擎：拒绝。语义与到达路径不同，抽象会长出 mode 开关。
- 不建菜单壳，逐面复制键盘逻辑：拒绝。两处逐字相同，复制会再留一份 document 监听。
- 外观保持 `role=menu` 并补 menuitemradio：拒绝。select 不是菜单项，假承诺不变。

## 风险

- 账号角色改动影响 17 个引用 `账号菜单` 的文件。spec、探针与 capture 脚本必须同片改，否则仪器假红（P-52）。
- 任务菜单的 Shift+F10 不能依赖浏览器 contextmenu 坐标，必须用任务行 `getBoundingClientRect` 定位。
- 置顶会移动任务行。回焦依赖行仍在 DOM；测试要覆盖置顶后的回焦。
- 关注区焦点回退若不在行点击时清标记，会从 Action Dock 抢回 header。必须与现有深链测试同批验证。
- `desktop-sidebar-shell.tsx` 当前 724 行。S2 必须净减或持平，不能复制第二套监听。
- 账号弹层改 `dialog` 后，`aria-modal` 必须缺省或为 false，不得变成模态。
- 静态 id 在同文档多实例时冲突。产品只有一个侧栏；需要更强隔离时改 `useId`。

## 验收要求

1. 每片先补 Red，再改源码；定向 spec 全绿。
2. 每片跑 typecheck 与 build；行数门禁保持绿。
3. 实窗覆盖：账号弹层焦点进入、工作区菜单方向键与回焦、任务菜单 Shift+F10、用量 Escape、关注区行卸载回退。
4. 全片完成后跑标准 gate 66/66，源码与测试哈希前后一致。
5. 文档记录实施 Note，更新 spec、ticket、plan 与本 Note 状态。

## 待签认

签认 S2 五片，或只签认其中一部分。推荐按 S2-1 → S2-2 → S2-3 → S2-4 → S2-5 顺序实施。
