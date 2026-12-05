---
title: GUI-04-C4 F07 未读取状态实施记录
doc_type: architecture
module: sage-shell
topic: gui-04-c4-never-read-states
status: stable
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# GUI-04-C4 F07 未读取状态实施记录

- 决策：[ADR-0621](../../../adr/ADR-0621.md)（accepted，D4）。
- 规范：[§3.2.10](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#3210-gui-04-组件家族与页头切片2026-12-06)。
- 票据：[GUI-04](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-04--组件家族与页头切片)。
- 审计：[GUI-04-C 审计](../../proposed/surface/2026-12-06-gui-04-c-audit.md)。
- 状态：F07 剩余五处已修复。GUI-04-C 的 F02/F04/F07 全部收口。
- 基线：`b2561211789af9466484b25f1a08f379a310f44f` 上的未提交工作树。

## Problem

F07 审计发现 5 个不得合并的状态被合并。数据尚未读取（`undefined`）时，界面显示读失败句、伪造原因码、提供重试，或显示「还没有…」空态。用户无法区分「没读到」「读取失败」「读取成功且确实为空」。这违反本项目「未验证事实不得被画成结论」的既有约束。

## Decision

按 [ADR-0621](../../../adr/ADR-0621.md) D4 做定向修复。只拆状态分支与文案。没有新增请求，没有改读取协议，没有新增原因码或重试能力。

1. 全部任务：拆成三支。`list === undefined` 显示 `role=status` 的「任务列表尚未读取。」，无 `StatePanel`、无 `data-reason`、无重试。`unavailable` 保留 `StatePanel`、真实原因码与重试。`read` 的空列表与筛选空态不变。
2. 自动化：`copy-catalog` 新增 `automation.pendingNote`。规则与运行记录在 `automation === undefined` 时显示「自动化列表尚未读取。」。模板页签的静态引导句保持不动。
3. 知识库列表：删除 `notWiredNote`。`undefined` 显示「知识库列表尚未读取。」，无原因码、无按钮。`unavailable` 保留真实 `data-reason` 与既有失败句。
4. 产物资产：`artifacts === undefined` 显示「产物资产尚未读取。」。`read` 空列表保留「还没有产物资产。」与下一步按钮。`unavailable` 仍由资产库组件呈现。
5. 修改草稿：`slot === undefined` 显示「修改草稿尚未读取。这不代表没有草稿。」，无按钮。`read` 空列表保留带下一步的文案。`edit-drafts.ts` 的接口注释补上 absent 第三态。

## Alternatives considered

- 把 `undefined` 画成骨架屏：五处都是小面板，骨架屏会暗示即将到达，而 slot 可能永久缺席。拒绝。
- 沿用读失败句：会伪造原因码与重试能力。拒绝。
- 给 `undefined` 加刷新按钮：槽位随 `/.sage/state` 返回，没有独立读取接口；按钮会伪造能力。拒绝。
- 把 `undefined` 并入空态：把「没读到」说成「确实没有」。拒绝。

## Consequences

- 五个面现在能区分未读取、读取失败与真实空态。未读取状态不带原因码、重试或空态下一步。
- 加载瞬态会多显示一行「尚未读取」文字，不再闪失败句。
- 同文件的收件/进行中/成果名册仍是 `undefined || unavailable` 合并。它不在 F07 五处清单内，本片未扩大射程。后续[小收口批](2026-12-06-small-closure-batch.md)已拆三态。
- 工作区文件页的实窗未到达：隔离根没有工作区。该分支由 jsdom 用例覆盖。
- 视觉、导航、读取协议与业务回调不变。

## Verification

### Red

审计逐项确认五处把 `undefined` 与 `unavailable` 或 read-empty 合并。见[C 审计](../../proposed/surface/2026-12-06-gui-04-c-audit.md#f07--反馈与状态)。实施前的只读复核再次确认缺口仍在，并核对了每个 slot 的真实类型与来源。

### Green

8 个相关 spec 共 314/314 通过，退出码 0。覆盖全部任务三态、自动化三页签、知识库三态、产物资产两态、修改草稿两态、client 解析与行数硬上限。日志：`tmp/outputs/gui-04-c-20261206/f07-tests.log`。

新增或翻转断言：

1. 全部任务：`undefined` 显示「任务列表尚未读取」，无 `.state-panel`、无 `[data-reason]`、无重试；`unavailable` 保留真实原因码与重试；read-empty 不借用未读句。
2. 自动化：`undefined` 的规则与运行记录显示未读句；模板页签仍显示静态引导；`unavailable` 的失败句与原因码不变。
3. 知识库：`undefined` 无原因码与按钮；`unavailable` 的 DOM `data-reason` 为 `knowledge-store-unavailable`；read-empty 不变。
4. 产物资产：`undefined` 显示未读句，不出现空态标题与 `.state-panel`；read-empty 仍显示「还没有产物资产。」
5. 修改草稿：无 slot 时显示未读句且无按钮；read-empty 仍显示带下一步的文案。

### Typecheck 与 build

包根 `pnpm run typecheck` 退出 0。包根 `pnpm run build` 退出 0。`desktop-bundle.js` 为 3,286,065 B，低于 3,600,000 B。日志：`tmp/outputs/gui-04-c-20261206/f07-typecheck.log` 与 `f07-build.log`。

### 实窗

隔离实例使用本机 `tmp/outputs/gui-03-c-20261206/app-root`。实窗脚本报告 10/10 断言通过。报告：`tmp/outputs/gui-04-c-20261206/window/f07-report.json`。日志：`tmp/outputs/gui-04-c-20261206/f07-window-check.log`。

方法：在真实 renderer 中包装 `fetch`，只从 `/.sage/state` 应答中删除五个被测槽位，其余字段保持真实投影；等待真实轮询把状态带回界面。没有替换组件，没有直接改 DOM。

覆盖：

1. 全部任务：显示未读句；无失败句、无 `data-reason`、无重试。
2. 自动化：规则与运行记录显示未读句；模板页签显示静态引导。
3. 知识中心：显示未读句；无失败句与原因码。
4. 成果 › 产物资产库：显示未读句；不显示空态。
5. 工作区 › 文件与草稿：隔离根没有工作区，实窗未到达。报告 `skipped` 记录了该限制。

### 标准 gate

仓根 `pnpm run gate` 为 66/66，退出码 0。objects expected/discovered/checked 均为 1411，skipped=0，failed=0。日志：`tmp/outputs/gui-04-c-20261206/f07-standard-gate.log`。退出码：`tmp/outputs/gui-04-c-20261206/f07-standard-gate-exit.json`。

门禁前的 12 个源码与测试哈希在门禁后复算一致。清单：`tmp/outputs/gui-04-c-20261206/f07-pre-gate-hashes.txt`。

### 未运行

工作区文件页的真实窗口验收未运行（隔离根无工作区）。侧栏弹窗未迁移。`gate:full` 两项未运行。真实宿主与安装未验收。未提交、未推送、未打包。

门禁后只更新本记录与状态链接。产品源码与测试未再修改。没有再次运行整套 gate；门禁后另跑文档链接、ADR 索引与账本检查。
