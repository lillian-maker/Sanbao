---
title: GUI-04 侧栏弹窗与菜单范围评估
doc_type: architecture
module: sage-shell
topic: gui-04-sidebar-dialogs-scope
status: review
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# GUI-04 侧栏弹窗与菜单范围评估

- 决策：[ADR-0621](../../../adr/ADR-0621.md)（accepted；D3 明确排除侧栏弹窗）。
- 规范：[§3.2.10](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#3210-gui-04-组件家族与页头切片2026-12-06)。
- 票据：[GUI-04](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-04--组件家族与页头切片)。
- 状态：S1 已签认并实施，见 [ADR-0622](../../../adr/ADR-0622.md) 与[实施记录](../../implemented/surface/2026-12-06-gui-04-s1-sidebar-dialog-contract.md)。S2 菜单与弹层未开始。
- 方法：只读审计 5 个面，逐面核对焦点、Escape、Tab、外部点击、ARIA 与现有测试。

## Problem

GUI-04-B1/B2 已迁移设置、知识、自动化与市场弹窗。侧栏仍保留自写弹窗与自写菜单。它们不在已签认范围内，缺陷数量与迁移适配度未知。直接批量迁移会把模态弹窗、非模态菜单与内联 disclosure 混成一片。

## 现状

### 模态弹窗（3 个外壳，5 种模式）

| 面 | 文件 | 当前实现 | 主要缺口 |
| --- | --- | --- | --- |
| 关于 Sage | `desktop-sidebar-shell.tsx:252` | 自写 backdrop + dialog | 无 Tab 循环；无共享 Esc 栈；无测试 |
| 编辑工作区 | `desktop-sidebar-shell.tsx:614` | 自写 dialog；输入 `autoFocus` | 无回焦；无 Tab 循环；`aria-modal` 与行为不符；busy 时背景仍可关 |
| 移除工作区 | 同上 | 自写 dialog；危险操作用 `role=dialog` | 无初始焦点；无回焦；无 Tab 循环；背景点击未按 busy 门控 |
| 重命名任务 | `desktop-sidebar-shell.tsx:671` | 自写 dialog；输入 `autoFocus` | 无回焦；无 Tab 循环；标题未关联 |
| 归档任务 | 同上 | 自写 dialog；带单选依据 | 无初始焦点；无回焦；破坏性操作未用 `ConfirmDialog` 语义 |

三个外壳结构相同：`.sg-dialog-backdrop > .sg-dialog.sidebar-ws-dialog`。共享 `Modal`/`ConfirmDialog` 的类名与结构可直接承接，但必须保留 `sidebar-ws-dialog` 的 320px 宽度覆盖。

### 菜单与弹层（5 个面加 1 个内联区段）

| 面 | 文件 | 当前实现 | 主要缺口 |
| --- | --- | --- | --- |
| 账号菜单 | `desktop-sidebar-shell.tsx:207` | 自写 `role=menu` | 首项禁用时焦点不进入；菜单内含非 menuitem 内容；无子菜单方向键 |
| 快捷外观 | `desktop-sidebar-shell.tsx:230` | `role=menu` 内放 4 个 select | 菜单内容模型不合法；方向键处理拦截 select，改变值失效 |
| 工作区「…」菜单 | `desktop-sidebar-shell.tsx:576` | 自写 `role=menu` | 外部点击谓词漏掉菜单自身，推断真实浏览器中菜单项点不动；无焦点进入/回焦/方向键 |
| 任务右键菜单 | `desktop-sidebar-shell.tsx:643` | 自写 `role=menu` | 无键盘打开路径；无焦点进入/回焦/方向键；Tab 离开不关闭 |
| 用量弹层 | `ui/sidebar-usage-entry.tsx` | 自写非模态 `role=dialog` | 禁用时焦点不进入；Escape 仅在焦点位于 root 时生效；无 `aria-controls` |
| 等你处理 | `ui/sidebar-attention.tsx` | 内联 disclosure | 行按钮带 `role=listitem` 覆盖按钮语义；缺 `aria-controls` |

工作区菜单的外部点击缺陷是功能级风险，不只是可访问性缺口。现有测试只用 `.click()`，无法发现 pointerdown 先关闭菜单的路径。

## Decision

推荐把侧栏范围拆成两片。不把菜单塞进共享 Modal。

1. **S1 侧栏模态外壳（建议先签认）**：把 3 个外壳、5 种模式迁到共享 `Modal`/`ConfirmDialog`。保留 `sidebar-ws-dialog` 类名与 320px 宽度。打开弹窗前显式记录来源行；关闭后显式回焦该行。归档使用 `ConfirmDialog` 的危险语义，busy 时禁止背景与 Escape 关闭。补焦点、Escape、Tab 与背景点击测试。
2. **S1 附带的功能修复**：修工作区菜单的外部点击谓词；修外观子菜单对 select 方向键的拦截。两项都先补 Red 测试。
3. **S2 侧栏菜单与弹层（另签认）**：账号、外观、工作区、任务、用量、等你处理。先决定每个面是 menu、非模态 dialog 还是 disclosure；再决定是否新增共享非模态 popover 原语。不在 S1 内顺手重写。

## Alternatives considered

- 一次迁移全部侧栏：菜单与弹窗的焦点模型不同，混在一片会放大回归面。拒绝。
- 保留全部自写实现：`aria-modal` 与实际行为不符，键盘用户可进入背景。拒绝。
- 把菜单改成共享 Modal：模态化侧栏菜单会遮住工作上下文，改变产品行为。拒绝。
- 只修可访问性属性，不修外部点击与方向键：会留下功能缺陷。拒绝。

## Consequences

- S1 可复用已验收的共享焦点契约，改动集中、测试面清楚。
- 工作区菜单与外观子菜单的功能缺陷在 S1 内先修，避免迁移后仍不可用。
- S2 需要独立设计决定：共享菜单原语或逐面对齐。它不与 S1 同批实施。
- 侧栏弹窗的宽度覆盖必须显式保留，否则共享 `.sg-dialog` 的 560px 会改变视觉。

## 验收要求（S1 签认后）

1. Red：先补菜单外部点击、外观方向键、弹窗焦点进入/回焦/Tab 的失败断言。
2. Green：定向 spec 全绿；共享 Modal 契约 spec 保持绿。
3. 实窗：关于、编辑/移除工作区、重命名/归档任务五条路径；焦点进入、Tab 循环、Escape、回焦。
4. 标准 gate 66/66；哈希前后一致。

## 待签认

请签认 S1 范围：3 个模态外壳、5 种模式、两项功能修复。S2 菜单与弹层另行评估。
