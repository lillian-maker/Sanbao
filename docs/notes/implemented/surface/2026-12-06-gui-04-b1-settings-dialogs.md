---
title: GUI-04-B1 设置弹窗共享焦点契约实施记录
doc_type: architecture
module: sage-shell
topic: gui-04-b1-settings-dialogs
status: stable
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# GUI-04-B1 设置弹窗共享焦点契约实施记录

- 决策：[ADR-0621](../../../adr/ADR-0621.md)（accepted）。
- 规范：[§3.2.10](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#3210-gui-04-组件家族与页头切片2026-12-06)。
- 票据：[GUI-04](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-04--组件家族与页头切片)。
- 准入记录：[Note](../../../notes/proposed/surface/2026-12-06-gui-04-component-family-admission.md)。
- 状态：GUI-04-B1 已实施收口。GUI-04-B2（知识/自动化）与侧栏弹窗未开始。
- 基线：`b2561211789af9466484b25f1a08f379a310f44f` 上的未提交工作树。

## Problem

设置区的三个遮罩弹窗仍使用自写外壳：

- 快捷键编辑弹窗。
- 添加/编辑模型表单。
- 放弃未保存模型配置的确认层。

三者都缺少焦点进入、Tab 循环、Escape 关闭与 opener 回焦。Escape 只挂在遮罩的 React onKeyDown 上，焦点在遮罩外时无效。

共享 `Modal` 已有焦点链、Esc 栈与回焦。它不能接收调用方的遮罩类名，`ConfirmDialog` 也不能接收内层类名。直接迁移会丢失 `.settings-modal` 与 `.settings-modal-backdrop` 的视觉。

共享 `Modal` 的 Escape 没有输入法组字守卫。

## Decision

按 [ADR-0621](../../../adr/ADR-0621.md) D3 实施 GUI-04-B1。

1. 共享 `Modal` 新增 `backdropClassName`。共享 `ConfirmDialog` 新增 `className` 与 `backdropClassName`，并给两个按钮补 `aria-label`。
2. 共享 `Modal` 的 Escape 增加 `isComposing` 守卫。
3. 新增样式：`.sg-dialog.settings-modal { width: auto; animation: none; }` 与 `.settings-modal-content { display: contents; }`。保留既有 `.settings-modal` / `.settings-modal-backdrop` 的宽度、内边距、背景与模糊。
4. 快捷键弹窗迁到 `Modal`：遮罩点击不关闭，初始焦点是录制按钮（只读时是取消按钮），录制键处理留在内容包装层，Escape 交给 Modal。
5. 模型表单迁到 `Modal`：`onClose={closeForm}` 保留脏检查，遮罩点击不关闭，初始焦点是表单内第一个控件。放弃确认迁到 `ConfirmDialog`，`variant="danger"`，初始焦点是「继续编辑」，遮罩点击不关闭。
6. 设置区的自写菜单与 popover 保持原样。侧栏 about/workspace/matter 三个真遮罩不在本片批准范围，未迁移。

## Alternatives considered

- 保留自写弹窗并加一个共用焦点 hook：继续维护第二套外壳。拒绝。
- 直接迁移并接受遮罩与宽度变化：与「不重做视觉」冲突。拒绝。
- 把设置区的 listbox/menu/popover 一起 Modal 化：会引入遮罩和模态语义，破坏既有键盘模型。拒绝。
- 把侧栏三个弹窗一起迁移：超出 ADR-0621 D3 的批准范围。拒绝。

## Consequences

- 设置区三个遮罩弹窗获得同一焦点进入、Tab 循环、Escape 与回焦契约。
- 放弃确认的 role 从 `dialog` 变为 `alertdialog`，命名从 `aria-label` 变为 `aria-labelledby`。相关测试已更新。
- 放弃按钮使用 `danger-button`，与既有纯文本按钮有可见差异；语义更明确。
- 设置弹窗保持既有宽度、背景与无入场动画。
- B2 知识/自动化弹窗与侧栏弹窗仍未迁移。

## Verification

### Red

包根运行 `node scripts/test.mjs run test/product-app/desktop-settings-r17c.spec.tsx test/product-app/desktop-settings-r17b.spec.tsx`。

结果为 2 文件失败、3 项失败、13 项通过。失败项是焦点未进入弹窗、Escape 未关闭、确认层未获得焦点。日志：`tmp/outputs/gui-04-b-20261206/red-tests.log`。

### Green

最终定向运行 5 文件 159/159 通过，退出码 0。包含共享 Modal/ConfirmDialog、快捷键、模型表单、模型路由与 800 行门禁。日志：`tmp/outputs/gui-04-b-20261206/green-tests-final.log`。

### Typecheck 与 build

包根 `pnpm run typecheck` 退出 0。日志：`tmp/outputs/gui-04-b-20261206/typecheck-final.log`。

包根 `pnpm run build` 退出 0。`desktop-bundle.js` 为 3,279,708 B，低于 3,600,000 B。日志：`tmp/outputs/gui-04-b-20261206/build-final.log`。

### 实窗

隔离实例使用本机 `tmp/outputs/gui-03-c-20261206/app-root`。该根已完成首启，不触碰用户资料。

最终构建上的实窗脚本报告 15/15 断言通过。报告：`tmp/outputs/gui-04-b-20261206/window/report.json`。

覆盖：

1. 快捷键弹窗：`.sg-dialog.settings-modal` 与 `.sg-dialog-backdrop.settings-modal-backdrop` 同时存在；焦点进入录制按钮；宽度 440；动画为 none；Escape 关闭；焦点回到「修改 打开设置 快捷键」。
2. 模型表单：焦点进入「供应商」控件；Escape 关闭干净表单；焦点回到「添加模型」。
3. 脏表单 Escape 打开 `alertdialog`；标题正确；焦点在「继续编辑」；Escape 返回表单并把焦点放回表单控件。
4. 遮罩类与内层类在三个弹窗上都保留。

截图：`gui04b-shortcut-dialog.png`、`gui04b-model-form.png`、`gui04b-discard-confirm.png`。

### 标准 gate

首轮仓根 `pnpm run gate` 为 65/66，退出码 1。唯一红项是 `settings-models-pane.tsx` 被 `paper-tiger-census` 判为 801 行（split 计数），越过 800 行硬门禁。日志：`tmp/outputs/gui-04-b-20261206/standard-gate.log`。

压缩弹窗 JSX 行后，文件为 792 行（split 793）。`paper-tiger-census` 定向 94/94 通过。

第二轮 `pnpm run gate` 为 66/66，退出码 0。objects expected/discovered/checked 均为 1409，skipped=0，failed=0。日志：`tmp/outputs/gui-04-b-20261206/standard-gate-v2.log`。退出码：`tmp/outputs/gui-04-b-20261206/standard-gate-v2-exit.json`。

门禁前的 8 个源码与测试哈希在门禁后复算一致。清单：`tmp/outputs/gui-04-b-20261206/pre-gate-hashes-final.txt`。

### 未运行

GUI-04-B2（知识/自动化弹窗）未开始。侧栏 about/workspace/matter 三个弹窗不在本片范围，未迁移。市场安装确认与 MCP 表单是内联面，保持原样。`gate:full` 的两项未运行。真实宿主、安装与发布未验收。未提交、未推送、未打包。

门禁后只更新本记录与状态链接。产品源码与测试未再修改。没有再次运行整套 gate；门禁后另跑文档链接、ADR 索引与账本检查。
