---
title: GUI-04-C1 本机 token 上限未读状态实施记录
doc_type: architecture
module: sage-shell
topic: gui-04-c1-local-token-limits
status: stable
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# GUI-04-C1 本机 token 上限未读状态实施记录

- 决策：[ADR-0621](../../../adr/ADR-0621.md)（accepted，D4）。
- 规范：[§3.2.10](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#3210-gui-04-组件家族与页头切片2026-12-06)。
- 票据：[GUI-04](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-04--组件家族与页头切片)。
- 审计：[GUI-04-C 审计](../../proposed/surface/2026-12-06-gui-04-c-audit.md)。
- 状态：F07-01 已修复。GUI-04-C 其余项未实施。
- 基线：`b2561211789af9466484b25f1a08f379a310f44f` 上的未提交工作树。

## Problem

`UsageBillingPage` 在 `localTokenLimits === undefined` 时仍渲染两个可编辑的空输入与可点击的「保存上限」。

空输入经 `parsePositiveLimitInput` 变成 `null`。`saveLocalTokenLimits` 会把 `null` 写回本机配置。这条路径可以清掉用户已保存的 token 上限。

`localTokenLimits === undefined` 表示 state 尚未 read 或 read 未携带该 slot。它不是「未设置上限」。

## Decision

按 [ADR-0621](../../../adr/ADR-0621.md) D4 做最小修复。

1. `undefined` 分支显示新文案「本机 token 上限尚未读取。」，不再显示 `unsetNote`。
2. 两个输入与「保存上限」在该分支禁用。
3. `saveLimits` 增加 `undefined` 守卫；即使被程序化调用也不会写入。
4. read、unset、unavailable、exceeded 分支保持原样。

## Alternatives considered

- 保留可编辑并只改文案：仍可清空已存上限。拒绝。
- 用 unavailable 文案：undefined 不是读失败，会误报。拒绝。
- 整张卡隐藏：丢失本机上限的可见位置。拒绝。

## Consequences

- 未读状态不再提供破坏性写入路径。
- 已读的空值仍显示 `unsetNote`，显式保存空值仍是用户的合法清除动作。
- 其余 F07/F02/F04 项未变。

## Verification

### Red

新增测试在 `desktop-notifications-usage` 的 token 上限 UI spec。修复前，undefined 卡片的输入仍可编辑，测试失败：1 failed / 2 passed，退出码 1。失败断言是 `inputs.every((input) => input.disabled)` 为 false。该次运行未单独保存日志。

### Green

同一文件 3/3 通过，退出码 0。日志：`tmp/outputs/gui-04-c-20261206/green-tests.log`。

### Typecheck 与 build

包根 `pnpm run typecheck` 退出 0。日志：`tmp/outputs/gui-04-c-20261206/typecheck.log`。

包根 `pnpm run build` 退出 0。`desktop-bundle.js` 为 3,279,620 B，低于 3,600,000 B。日志：`tmp/outputs/gui-04-c-20261206/build.log`。

### 标准 gate

仓根 `pnpm run gate` 为 66/66，退出码 0。objects expected/discovered/checked 均为 1409，skipped=0，failed=0。日志：`tmp/outputs/gui-04-c-20261206/standard-gate.log`。退出码：`tmp/outputs/gui-04-c-20261206/standard-gate-exit.json`。

门禁前的 3 个源码与测试哈希在门禁后复算一致。清单：`tmp/outputs/gui-04-c-20261206/pre-gate-hashes.txt`。

### 未运行

本修复没有单独实窗。未读状态是加载瞬态，正常启动很快进入 read；受控组件测试是稳定仪器。真实宿主与安装未验收。`gate:full` 两项未运行。未提交、未推送、未打包。

门禁后只更新记录与状态链接。产品源码与测试未再修改。没有再次运行整套 gate；门禁后另跑文档链接、ADR 索引与账本检查。
