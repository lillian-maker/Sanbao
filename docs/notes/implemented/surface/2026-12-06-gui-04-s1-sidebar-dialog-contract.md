---
title: GUI-04 S1 侧栏模态弹窗焦点契约实施记录
doc_type: architecture
module: sage-shell
topic: gui-04-s1-sidebar-dialog-contract
status: stable
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# GUI-04 S1 侧栏模态弹窗焦点契约实施记录

- 决策：[ADR-0622](../../../adr/ADR-0622.md)（accepted，D1–D5）。
- 规范：[§3.2.10](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#3210-gui-04-组件家族与页头切片2026-12-06)。
- 票据：[GUI-04](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-04--组件家族与页头切片)。
- 范围评估：[侧栏弹窗与菜单范围评估](../../proposed/surface/2026-12-06-gui-04-sidebar-dialogs-scope.md)。
- 状态：S1 已实施。S2 菜单与弹层未开始。
- 基线：`b2561211789af9466484b25f1a08f379a310f44f` 上的未提交工作树。

## Problem

侧栏 3 个自写模态外壳、5 种模式声明 `aria-modal=true`，但没有 Tab 循环，多数没有焦点进入与回焦，Escape 各自实现，busy 时背景关闭规则不一致。

工作区「…」菜单的外部点击谓词只认工作区行，不认菜单自身。指针先落在菜单项时会先关闭菜单。快捷外观子菜单的菜单方向键处理会拦截 select，改变值失效。

## Decision

按 [ADR-0622](../../../adr/ADR-0622.md) D1–D5 实施。

1. 关于 Sage 改用共享 `Modal`。删除自写 backdrop、Escape 监听与关闭按钮 ref。`restoreFocus={false}`，由 `closeAbout` 继续把焦点还给账号行。
2. 编辑工作区与重命名任务改用共享 `Modal`。`initialFocus='input'`，删除 `autoFocus`。关闭后显式回焦来源行；重命名成功回焦新标题。
3. 移除工作区与归档任务改用共享 `Modal`，`role=alertdialog`，初始焦点落在取消，危险操作禁止背景点击。`busy` 时禁止 Escape 与背景关闭。
4. 保留 `sidebar-ws-dialog` 类名，继续覆盖共享 `.sg-dialog` 的 560px 宽度。
5. 工作区菜单外部点击谓词增加 `.sidebar-tree-ws-menu`。菜单项上的 pointerdown 不再关闭菜单。
6. 账号菜单方向键只在焦点位于 `[role="menuitem"]` 时处理。外观子菜单的 select 不再被拦截。

## Alternatives considered

- 迁移全部侧栏菜单：拒绝。S2 需先决定 menu、非模态 dialog 与 disclosure 语义。
- 继续保留自写外壳：拒绝。`aria-modal` 与行为不符。
- 使用 `ConfirmDialog` 承载移除/归档：拒绝。两个弹窗需要 `role=status` 的拒绝说明；`ConfirmDialog` 没有该槽位。改用共享 `Modal` 加危险规则。
- 依赖 `Modal` 自动回焦：拒绝。菜单项与弹窗同批卸载，自动捕获的 opener 会退化为 body。

## Consequences

- 侧栏 5 种模态路径获得同一套焦点进入、Tab 循环、Escape 栈与显式回焦。
- 危险操作与 busy 规则与共享弹窗契约对齐。
- 工作区菜单项可以正常点击。外观 select 的键盘改值恢复。
- 已知限制：账号、外观、工作区、任务、用量与「等你处理」仍是自写菜单/弹层，焦点进入与方向键缺口留在 S2。删除工作区与归档任务成功后来源行消失，焦点不保证回到某个具体控件；后续[小收口批](2026-12-06-small-closure-batch.md)已补回焦。
- 视觉、导航、读取协议与业务写路径不变。

## Verification

### Red

新增 `desktop-sidebar-dialogs.spec.tsx` 6 个用例。实施前 5 红 1 绿：

1. 工作区重命名：焦点进入、Shift+Tab 循环、Escape 回焦全部失败。
2. 工作区移除：`alertdialog`、取消初始焦点、背景 inert、回焦失败。
3. 任务重命名：焦点进入与回焦失败。
4. 任务归档：`alertdialog`、取消初始焦点、回焦失败。
5. 外观 select 的 ArrowDown 被 `preventDefault`。
6. 关于 Sage：焦点进入与 Escape 回焦已通过，作为迁移回归守卫。

日志：`tmp/outputs/gui-04-c-20261206/s1-red.log`。

### Green

7 个相关 spec 共 306/306 通过，退出码 0。覆盖新侧栏弹窗 spec、侧栏树、侧栏页面、共享 Modal 契约、会话与登录引导。日志：`tmp/outputs/gui-04-c-20261206/s1-tests.log`。

### Typecheck 与 build

包根 `pnpm run typecheck` 退出 0。包根 `pnpm run build` 退出 0。`desktop-bundle.js` 为 3,286,199 B，低于 3,600,000 B。日志：`tmp/outputs/gui-04-c-20261206/s1-typecheck.log` 与 `s1-build.log`。

### 实窗

隔离实例使用本机 `tmp/outputs/gui-03-c-20261206/app-root`。实窗脚本报告 13/13 断言通过。报告：`tmp/outputs/gui-04-c-20261206/window/s1-report.json`。日志：`tmp/outputs/gui-04-c-20261206/s1-window-check.log`。

方法：真实 renderer 与真实轮询。为让隔离根出现工作区树，包装 `fetch` 在 `/.sage/state` 应答中补入一条 `matterList` 事项；其余字段保持真实投影。没有替换组件，没有直接改 DOM。

覆盖：

1. 关于 Sage：焦点进入关闭按钮；Escape 后回账号行。
2. 编辑工作区：输入框初始焦点；Shift+Tab 到取消；Escape 后回工作区操作按钮。
3. 移除工作区：取消初始焦点；背景点击不关闭；Escape 后回工作区操作按钮。
4. 重命名任务：输入框初始焦点；Escape 后回任务行。
5. 归档任务：取消初始焦点；Escape 后回任务行。
6. 快捷外观：ArrowDown 未被拦截，焦点仍在 select。

### 标准 gate

仓根 `pnpm run gate` 为 66/66，退出码 0。objects expected/discovered/checked 均为 1411，skipped=0，failed=0。日志：`tmp/outputs/gui-04-c-20261206/s1-standard-gate.log`。退出码：`tmp/outputs/gui-04-c-20261206/s1-standard-gate-exit.json`。

门禁前的 2 个源码与测试哈希在门禁后复算一致。清单：`tmp/outputs/gui-04-c-20261206/s1-pre-gate-hashes.txt`。

### 未运行

S2 菜单与弹层未实施。`gate:full` 两项未运行。真实宿主与安装未验收。未提交、未推送、未打包。

门禁后只更新本记录与状态链接。产品源码与测试未再修改。没有再次运行整套 gate；门禁后另跑文档链接、ADR 索引与账本检查。
