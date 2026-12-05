---
title: GUI-04 组件家族分母与首片范围
doc_type: note
lifecycle: proposed
class: surface
status: proposed
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# GUI-04 组件家族分母与首片范围

- 日期：2026-12-06
- 状态：提案已获签认。GUI-04-A、B1、B2 已实施收口。GUI-04-C 审计完成；F02/F04/F07 与侧栏 S1/S2 已实施。实施记录见 [GUI-04-A Note](../../implemented/surface/2026-12-06-gui-04-a-page-header.md)、[GUI-04-B1 Note](../../implemented/surface/2026-12-06-gui-04-b1-settings-dialogs.md)、[GUI-04-B2 Note](../../implemented/surface/2026-12-06-gui-04-b2-knowledge-automation-dialogs.md)、[GUI-04-C1 Note](../../implemented/surface/2026-12-06-gui-04-c1-local-token-limits.md) 与 [C 审计](2026-12-06-gui-04-c-audit.md)。
- 对应决策：[ADR-0621](../../../adr/ADR-0621.md)（accepted）
- 规范：[§3.2.10](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#3210-gui-04-组件家族与页头切片2026-12-06)
- 票据：[GUI-04](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-04--组件家族与页头切片)
- 基线：`b2561211789af9466484b25f1a08f379a310f44f` 上的未提交工作树。本文只读核对。

## Problem

GUI-04 草案覆盖面很宽。历史数字不能直接当分母。共享原语已存在，但部分顶层页面和浮层仍在绕行。需要先固定分母与边界，再选一个可独立验收的首片。

## Decision

推荐以下五项，等待用户签认：

1. 分母：17 个顶层页面、2 个入口、15 个设置 pane。`协作` 归 `全部任务`。子视图不单独计数。
2. 首片 GUI-04-A 只做 F01：4 个仍使用自写页头的顶层页面迁到共享 `PageHeader`。
3. GUI-04-B 后续只做 F08：自写弹窗迁到共享 `Modal/ConfirmDialog`，补焦点契约。
4. GUI-04-C 后续只做 F02/F04/F07 审计与定向修复。
5. 不改形状、导航、`page.tsx`、Chat/SUI-11、MCP、IPC、基座与门禁豁免。

## 当前分母

17 个顶层页面：

1. 新任务（入口）
2. 专家
3. 专家团队
4. 专家协作网络
5. 新建专家
6. 编排视图
7. 扩展
8. 知识中心
9. 收件
10. 进行中
11. 成果
12. 全部任务（含 `协作` 别名）
13. 通知中心
14. 用量与账单
15. 自动化
16. 工作区
17. 账号与设置（入口与设置面）

2 个入口：新任务、账号与设置。

15 个设置 pane：个人资料、外观与显示、快捷键、通知、模型、记忆、扩展管理、工具目录、安全、帮助与诊断、关于 Sage、成员与部门、企业额度、策略与审计、办理离职。

子视图不单独计数：工作区详情、扩展详情与市场详情、专家资料、搜索覆层、预览、侧聊。

来源：`apps/sage-shell/src/product/app/desktop/page.tsx` 的页面分支；`settings-nav-schema.ts` 的 `SETTINGS_PANES`；`desktop-settings-nav-schema.spec.ts` 的 15 项断言。

## 家族与现状

| 家族 | 共享原语或现状 | 当前缺口 |
| --- | --- | --- |
| F01 页面框架 | `ui/page-header.tsx`；13 个顶层页面已使用 | 专家团队、专家协作网络、编排视图、新建专家仍用自写 `partition-header` |
| F02 导航与选择 | 侧栏、`page-tabs`、segmented | 至少 8 组自写 Tab；无统一方向键助手 |
| F03 操作控件 | `Button`、`IconButton` | 仍有 478 处裸按钮类名；多数是局部合法用法 |
| F04 输入表单 | `field-controls.tsx`、`form-field.tsx` | 216 处原生控件；共享控件只被 4 个页面文件使用 |
| F05 目录与列表 | `task-row.tsx`、专家卡 | 专家目录由 SUI-11 承接，本片只回归 |
| F06 数据与阅读 | Markdown、代码、表格 | 由 Chat 正式规格承接 |
| F07 反馈与状态 | `state-panel.tsx`；29 处使用 | 另有 16 处状态样式待审计 |
| F08 浮层 | `ui/dialog.tsx` 的 `Modal/ConfirmDialog` | 设置、知识、自动化、市场仍有自写弹窗，缺统一焦点契约 |

宽度职责已由 `styles-overhaul.ts` 与 `styles-static-surface.ts` 对齐：标准页 1040/1480，Chat 780/1080。本片不改。

形状沿用 ADR-0620 D5：没有直接组件节点时不改圆角。本片不改 `--sage-radius` 或字面圆角。

## 首片 GUI-04-A

- 范围：专家团队、专家协作网络、编排视图、新建专家。
- 做法：在保留 `section` 与 `aria-label` 的前提下，用 `PageHeader` 替换自写 `partition-header`。标题、副标题、返回动作与可访问名称保持不变。返回动作放在 `secondaryActions`，不新增主动作。
- 测试：在 `desktop-expert-teams.spec.tsx` 与编排页现有测试中断言 `.sg-page-header`，保留现有文案与回调断言。
- 验收：定向测试、构建、4 页面相关实窗、标准 gate。无横向溢出。返回动作可命中。
- 不做：不改 CSS、宽度、导航、`page.tsx`、形状、Chat 或设置 pane。

## Alternatives considered

- 一次完成 F01–F08：范围过大，无法独立验收。拒绝。
- 迁移全部 216 个原生控件：收益不清，风险高。拒绝。
- 批量替换 14px 圆角：违反 ADR-0620 D5。拒绝。
- 沿用历史页面数：分母不可靠。拒绝。
- 新建通用布局引擎：过度设计。拒绝。

## Consequences

- 首片小而可验收。剩余家族分批推进。
- 本记录不声称 GUI-04 全部完成。
- 形状、字体、密度与导航保持前序决定。

## 待签认

1. 分母：17 页面、2 入口、15 pane。
2. 首片只做 F01 的 4 个页头迁移。
3. F08 与 F02/F04/F07 分批推进，不一次性重写。
