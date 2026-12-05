---
title: GUI-04-C2 Tab 键盘与 roving 实施记录
doc_type: architecture
module: sage-shell
topic: gui-04-c2-tablist-keyboard
status: stable
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# GUI-04-C2 Tab 键盘与 roving 实施记录

- 决策：[ADR-0621](../../../adr/ADR-0621.md)（accepted，D4）。
- 规范：[§3.2.10](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#3210-gui-04-组件家族与页头切片2026-12-06)。
- 票据：[GUI-04](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-04--组件家族与页头切片)。
- 审计：[GUI-04-C 审计](../../proposed/surface/2026-12-06-gui-04-c-audit.md)。
- 状态：F02 键盘、roving 与 Tab panel 关系已实施。F04 与 F07 其余项未开始。
- 基线：`b2561211789af9466484b25f1a08f379a310f44f` 上的未提交工作树。

## Problem

审计发现 13 个真实 Tab 组缺完整键盘与焦点模型：所有 tab 都在普通 Tab 顺序中，没有 ArrowLeft/ArrowRight/Home/End，没有 roving `tabIndex`。MCP 表单的 `tablist` 还没有可访问名称，实际是二选一编辑器。

## Decision

按 [ADR-0621](../../../adr/ADR-0621.md) D4 做定向修复。

1. 新增共享 `ui/tablist.ts` 的 `handleTablistKeyDown`：ArrowLeft/ArrowRight 循环移动，Home/End 跳到两端，移动焦点并激活目标 tab。
2. 接线 11 个真实 Tab 组：工作区详情、成果双 Tab、市场四视图、市场扩展类型、知识视图、自动化视图、协作对象、扩展管理类型、Repo Wiki、专家资料、全部任务/协作模式。每组加 `onKeyDown` 与 `selected ? 0 : -1` 的 roving `tabIndex`。
3. 工作区详情补齐 `id`、`aria-controls` 与 `tabpanel` 的 `aria-labelledby`。
4. MCP 表单改用现有 `SegmentedControl`（`role=radiogroup`、方向键与 roving 内建），标签为「配置方式」。
5. `filter chip`、布局切换与设置导航保持 `no-change`，不套 tabpanel。右栏已有自写 roving/方向键实现；本片只把其六个 section 的 `role` 从 `region` 改为 `tabpanel`。
6. 新增 `ui/tab-panel.tsx`（`display: contents`）。为 11 个真实 Tab 组补 `id`/`aria-controls` 与 panel 包装。成果组只在 `acceptance` 设置 panel role。Repo Wiki 的 article 使用固定 panel id。

## Alternatives considered

- 新建通用 `TabBar` 组件替换全部 Tab 标记：视觉与测试改动过大，本片只做键盘模型。拒绝。
- 只做键盘、不补 panel：`aria-controls` 会指向不存在的面板；改为与键盘同片完成、独立验证。拒绝。
- 把 filter chip 也改成 tabs：会错误描述交互。拒绝。
- MCP 表单继续用 tablist：它不是 tab panel。拒绝。

## Consequences

- 11 个真实 Tab 组现在支持方向键、Home/End 与 roving Tab 顺序。MCP 表单使用 radiogroup。
- 11 个真实 Tab 组现在有 `id`/`aria-controls` 与对应 `tabpanel`。Chromium AX 实窗显示 tabpanel 不被忽略。
- 已知限制：知识库列表 panel 包含 `topNote` 与 3 个内联对话框；市场与扩展 panel 包含 kind 相关内容；成果 panel 只在 `acceptance` 有 role；filter chip 保持 `no-change`。这些限制不改变 tabpanel 关系。
- 视觉、导航、形状、宽度与业务回调不变。

## Verification

### Red

审计逐组确认没有 ArrowLeft/ArrowRight/Home/End 与 roving `tabIndex`：`tmp/outputs/w22f5vmsz` 的 F02 结果。新增的 `tablist-keyboard.spec.tsx` 在 helper 缺失或行为回退时会失败。

### Green

共享 helper 单测 2/2 通过。12 个相关 spec 共 236/236 通过，退出码 0。日志：`tmp/outputs/gui-04-c-20261206/f02-tests.log`。

知识视图的代表组断言与 MCP 表单测试 3 文件 28/28 通过。日志：`tmp/outputs/gui-04-c-20261206/f02-tests-v2.log`。

### Typecheck 与 build

包根 `pnpm run typecheck` 退出 0。包根 `pnpm run build` 退出 0。`desktop-bundle.js` 为 3,280,276 B，低于 3,600,000 B。日志：`tmp/outputs/gui-04-c-20261206/f02-build.log`。

### 实窗

隔离实例使用本机 `tmp/outputs/gui-03-c-20261206/app-root`。实窗脚本报告 19/19 断言通过。报告：`tmp/outputs/gui-04-c-20261206/window/f02-report.json`。

覆盖：

1. 知识视图：ArrowRight 从「知识库」移到「知识图谱」，焦点、选中与 roving `tabindex` 同步。
2. 自动化视图：ArrowRight 从「规则」移到「运行记录」。
3. 成果视图：ArrowRight 从「待验收事项」移到「产物资产库」。
4. 扩展类型：ArrowRight 从「插件」移到「技能」，计数保留。

### Panel 关系

11 文件 235/235 通过，退出码 0。日志：`tmp/outputs/gui-04-c-20261206/panel-tests-v2.log`。

Panel 实窗 32/32 通过。报告：`tmp/outputs/gui-04-c-20261206/window/panel-report.json`。

覆盖：

1. 知识、自动化、成果、扩展四组：`aria-controls` 指向的 panel 存在且 `role=tabpanel`，`aria-labelledby` 等于当前 tab id。
2. Chromium AX 树中每组恰有一个未忽略的 tabpanel，名称等于当前 tab。
3. ArrowRight 后当前 tab 改变，panel 的 `aria-labelledby` 与 AX 名称同步改变。
4. 页面无横向溢出。

`display: contents` 的 AX 暴露在实窗中已单独探测：显式 role 的 wrapper 不被忽略。门禁前的 14 个面板相关源码与测试哈希在门禁后一致。清单：`tmp/outputs/gui-04-c-20261206/panel-pre-gate-hashes.txt`。

### 标准 gate

键盘片：仓根 `pnpm run gate` 为 66/66，退出码 0。objects expected/discovered/checked 均为 1410，skipped=0，failed=0。日志：`tmp/outputs/gui-04-c-20261206/f02-standard-gate.log`。退出码：`tmp/outputs/gui-04-c-20261206/f02-standard-gate-exit.json`。

Panel 片：仓根 `pnpm run gate` 为 66/66，退出码 0。objects expected/discovered/checked 均为 1411，skipped=0，failed=0。日志：`tmp/outputs/gui-04-c-20261206/panel-standard-gate.log`。退出码：`tmp/outputs/gui-04-c-20261206/panel-standard-gate-exit.json`。

键盘片哈希在键盘门禁后复算一致。随后 panel 片改动其中 10 个文件，差异符合预期。Panel 门禁后，panel 清单的 14 个文件哈希全部复算一致。清单：`tmp/outputs/gui-04-c-20261206/f02-pre-gate-hashes.txt` 与 `panel-pre-gate-hashes.txt`。

### 未运行

F04 与 F07 其余项未开始。侧栏弹窗未迁移。`gate:full` 两项未运行。真实宿主与安装未验收。未提交、未推送、未打包。

门禁后只更新本记录与状态链接。产品源码与测试未再修改。没有再次运行整套 gate；门禁后另跑文档链接、ADR 索引与账本检查。
