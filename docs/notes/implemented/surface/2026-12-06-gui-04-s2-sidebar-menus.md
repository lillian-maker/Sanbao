---
title: GUI-04 S2 侧栏菜单与弹层实施记录
doc_type: architecture
module: sage-shell
topic: gui-04-s2-sidebar-menus
status: stable
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# GUI-04 S2 侧栏菜单与弹层实施记录

- 决策：[ADR-0623](../../../adr/ADR-0623.md)（accepted，D1–D5）。
- 规范：[§3.2.10](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#3210-gui-04-组件家族与页头切片2026-12-06)。
- 票据：[GUI-04](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-04--组件家族与页头切片)。
- 范围评估：[S2 评估](../../proposed/surface/2026-12-06-gui-04-s2-sidebar-menus-scope.md)。
- 前序：[S1 记录](2026-12-06-gui-04-s1-sidebar-dialog-contract.md)。
- 状态：S2 五片已实施。
- 基线：`b2561211789af9466484b25f1a08f379a310f44f` 上的未提交工作树。

## Problem

S1 后仍有 6 个非模态面语义与键盘模型不一致：账号弹层的 `role=menu` 包含状态与表单；外观在菜单里放 select；工作区与任务命令菜单没有焦点进入、方向键与回焦；任务菜单没有键盘打开路径；用量弹层 Escape 只在焦点位于面板内时生效；关注区的行按钮被 `role=listitem` 覆盖，行卸载后焦点落 body。

## Decision

按 [ADR-0623](../../../adr/ADR-0623.md) D1–D5 实施。

1. 账号弹层改 `role=dialog`，不设 `aria-modal`；触发器 `aria-haspopup=dialog`；打开时聚焦首个可用控件，没有时聚焦容器。删除 menuitem 与 roving。命令按钮保留原 aria-label。
2. 快捷外观改 disclosure：按钮只用 `aria-expanded`/`aria-controls`；面板 `role=group`，id 为 `sage-account-appearance`；四个 select 不变。
3. 新增 `ui/menu-surface.tsx`。只负责 `role=menu`、首项聚焦、ArrowUp/Down/Home/End 循环与 Escape/Tab 关闭回调。工作区与任务菜单接入；外部点击仍由调用方处理。
4. 工作区菜单外部点击收窄到本菜单与本组触发按钮；批量动作关闭后回焦触发按钮。
5. 任务行补 Shift+F10/ContextMenu 打开菜单，坐标取 `getBoundingClientRect`；批量与移动后回焦任务行。回焦按标题或「标题，徽标」前缀匹配。
6. 用量弹层保留非模态 dialog，补 `aria-modal=false`、容器焦点、document Escape（共享 Modal 打开时不响应）、`aria-controls`；详情先关闭再导航。
7. 关注区保留 disclosure：行按钮恢复 button 语义，`listitem` 移到包装；header 使用单一名；列表补 id/`aria-controls`；行卸载按 focus-within 回 header。
8. 任务行关注徽标并入行按钮名称；视觉不变。

## Alternatives considered

- 账号继续 `role=menu`：拒绝。内容模型不合法。
- 全部改 Modal：拒绝。会模态化侧栏。
- 外观改 menuitemradio：拒绝。select 不是菜单项。
- 逐面复制菜单键盘逻辑：拒绝。两处逐字相同。
- 建通用 popover：拒绝。只有两个菜单消费者。

## Consequences

- 六个非模态面获得与内容相符的语义和键盘模型。
- 账号角色改动同步到 spec、探针与 capture 脚本：统一改用 `#sage-account-menu`。
- 已知限制：任务菜单的「移动到工作区」仍是 group 内展开，方向键不进入子列表；关注区 total 归零与用量详情名称已由[小收口批](2026-12-06-small-closure-batch.md)处理。
- 视觉、导航、读取协议与业务写路径不变。

## Verification

### Red

S2-1 的账号语义断言与 S2-2/3 的菜单键盘断言在实施前失败；S1 遗留 spec 的账号取用因角色改变先红。S2-4/5 的新增断言未单独保存逐片 Red 日志，首次运行即绿；这一点不声称已做 Red 取证。

### Green

9 个相关 spec 共 285/285 通过，退出码 0。日志：`tmp/outputs/gui-04-c-20261206/s2-tests.log`。

覆盖：账号 dialog 语义与焦点、外观 group、工作区菜单方向键与回焦、任务菜单 Shift+F10/方向键/回焦、用量 aria-controls/容器焦点/document Escape/详情回焦、关注区 listitem 包装/名称/焦点回退、任务行徽标名称，以及既有侧栏、页面、共享 Modal 契约。

### Typecheck 与 build

包根 `pnpm run typecheck` 退出 0。包根 `pnpm run build` 退出 0。`desktop-bundle.js` 为 3,287,644 B，低于 3,600,000 B。日志：`tmp/outputs/gui-04-c-20261206/s2-build.log`。

### 实窗

隔离实例使用本机 `tmp/outputs/gui-03-c-20261206/app-root`。实窗脚本报告 13/13 断言通过。报告：`tmp/outputs/gui-04-c-20261206/window/s2-report.json`。日志：`tmp/outputs/gui-04-c-20261206/s2-window-check.log`。

方法：真实 renderer 与真实轮询。包装 `fetch` 在 `/.sage/state` 补一条 `matterList`，在 `/.sage/attention` 返回可控关注摘要；其余字段保持真实投影。

覆盖：

1. 账号弹层：`dialog`、无 `aria-modal`、无 menuitem、焦点进入、触发器 `aria-haspopup=dialog`。
2. 外观：`role=group` 与 `aria-controls`。
3. 工作区菜单：首项聚焦、ArrowDown、Escape 回触发按钮。
4. 任务菜单：行名称含「待确认」；Shift+F10 打开；首项聚焦；ArrowDown；Escape 回任务行。
5. 用量：非模态 dialog、容器焦点、`aria-controls`、焦点在面板外时 Escape 仍关闭。
6. 关注区：聚焦第二行后刷新删除该行，焦点回 header。

### 标准 gate

首次 gate 65/66：`docs-link-integrity` 因本记录尚未创建而红。创建记录后重跑，66/66，退出码 0。objects expected/discovered/checked 均为 1412，skipped=0，failed=0。日志：`tmp/outputs/gui-04-c-20261206/s2-standard-gate.log`。退出码：`tmp/outputs/gui-04-c-20261206/s2-standard-gate-exit.json`。

门禁前的 17 个源码、测试与脚本哈希在门禁后复算一致。清单：`tmp/outputs/gui-04-c-20261206/s2-pre-gate-hashes.txt`。

### 未运行

`gate:full` 两项未运行。真实宿主与安装未验收。未提交、未推送、未打包。

## 后续

S2 收口后，侧栏 GUI-04 范围全部完成。未签认的新工作不在本记录内。
