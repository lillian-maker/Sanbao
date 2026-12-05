---
title: GUI-04-A 顶层页头迁移实施记录
doc_type: architecture
module: sage-shell
topic: gui-04-a-page-header
status: stable
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# GUI-04-A 顶层页头迁移实施记录

- 决策：[ADR-0621](../../../adr/ADR-0621.md)（accepted）。
- 规范：[§3.2.10](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#3210-gui-04-组件家族与页头切片2026-12-06)。
- 票据：[GUI-04](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-04--组件家族与页头切片)。
- 准入记录：[Note](../../../notes/proposed/surface/2026-12-06-gui-04-component-family-admission.md)。
- 状态：GUI-04-A 已实施收口。F08 与 F02/F04/F07 未开始。
- 基线：`b2561211789af9466484b25f1a08f379a310f44f` 上的未提交工作树。

## Problem

GUI-04 覆盖面很宽。历史页面数不能直接当分母。

共享 `PageHeader` 已存在，13 个顶层页面已使用。专家团队、专家协作网络、编排视图、新建专家仍使用自写 `partition-header`。这 4 个页面缺少统一的页头结构、返回动作位置与可访问名称约定。

一次重写 F01–F08 会同时触及表单、按钮、Tab、浮层与状态。风险不可控。

## Decision

按 [ADR-0621](../../../adr/ADR-0621.md) D1/D2 实施 GU-04-A。

1. 分母取当前代码：17 个顶层页面、2 个入口、15 个设置 pane。`协作` 归 `全部任务`。子视图不单独计数。
2. 只迁移 4 个顶层页面到共享 `PageHeader`：专家团队、专家协作网络、编排视图、新建专家。
3. 保留标题、副标题、返回动作、段落 `aria-label`、内容宽度与业务回调。返回动作放在 `secondaryActions`，不新增主动作。
4. 不改 CSS、导航、对端 `page.tsx`、形状、Chat、设置 pane、MCP、IPC 与基座。

## Alternatives considered

- 一次完成 F01–F08：范围过大，无法独立验收。拒绝。
- 保留 4 个自写页头：与共享页头继续分叉。拒绝。
- 用 breadcrumb 替换右侧返回动作：会改变动作位置。本片保留位置，用 `secondaryActions`。
- 批量改圆角或宽度：违反 ADR-0620 D5 与宽度职责。拒绝。

## Consequences

- 4 个顶层页面使用同一页头组件。标题、副标题、返回动作与可访问名称保持。
- 页头下边框随 `partition-header` 移除；与已使用 `PageHeader` 的页面一致。
- F08 弹窗、F02/F04/F07 审计仍未开始。本片不声称 GUI-04 全部完成。

## Verification

### Red

包根运行 `node scripts/test.mjs run test/product-app/desktop-expert-teams.spec.tsx test/product-app/desktop-orchestration-breakpoints.spec.tsx`。

首轮为 2 文件失败、2 项失败、20 项通过。失败项是 4 个页面缺少 `.sg-page-header`。日志：`tmp/outputs/gui-04-a-20261206/red-tests-v2.log`。

### Green

同一组测试在迁移后 5 文件 41/41 通过，退出码 0。包含专家团队、专家协作网络、新建专家、编排页与既有专家页回归。日志：`tmp/outputs/gui-04-a-20261206/green-tests.log`。

### Typecheck 与 build

包根 `pnpm run typecheck` 退出 0。日志：`tmp/outputs/gui-04-a-20261206/typecheck.log`。

包根 `pnpm run build` 退出 0。`desktop-bundle.js` 为 3,279,871 B，低于 3,600,000 B。日志：`tmp/outputs/gui-04-a-20261206/build.log`。

### 实窗

隔离实例使用本机 `tmp/outputs/gui-03-c-20261206/app-root`。该根已完成首启，不触碰用户资料。

实窗脚本报告 40/40 断言通过。报告：`tmp/outputs/gui-04-a-20261206/window/report.json`。

覆盖：

1. 4 个页面在 1270 宽下挂载 `.sg-page-header`，标题与副标题正确。
2. 4 个页面的返回动作存在、可命中。专家团队、专家协作网络、新建专家返回专家目录；编排视图返回首页。
3. 页面无横向溢出：1270/1270。
4. 缩窗到请求 800 后，应用最小内容宽为 880。4 个页面仍无横向溢出（880/880），返回动作仍可命中。
5. 截图：`gui04a-team-1270px.png`、`gui04a-network-1270px.png`、`gui04a-wizard-1270px.png`、`gui04a-orchestration-1270px.png`、`gui04a-orchestration-800px.png`、`gui04a-team-800px.png`、`gui04a-network-800px.png`、`gui04a-wizard-800px.png`。

### 标准 gate

仓根 `pnpm run gate` 为 66/66，退出码 0。objects expected/discovered/checked 均为 1409，skipped=0，failed=0。日志：`tmp/outputs/gui-04-a-20261206/standard-gate.log`。退出码：`tmp/outputs/gui-04-a-20261206/standard-gate-exit.json`。

门禁前的 5 个源码与测试哈希在门禁后复算一致。清单：`tmp/outputs/gui-04-a-20261206/pre-gate-hashes.txt`。

### 未运行

`gate:full` 的两项 `sage-release-worktree-clean` 与 `sage-idle-render` 未运行。F08、F02/F04/F07 未开始。真实宿主、安装与发布未验收。未提交、未推送、未打包。

门禁后只更新本记录与状态链接。产品源码与测试未再修改。没有再次运行整套 gate；门禁后另跑文档链接、ADR 索引与账本检查。
