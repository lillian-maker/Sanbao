---
title: GUI-04-B2 知识与自动化弹窗共享焦点契约实施记录
doc_type: architecture
module: sage-shell
topic: gui-04-b2-knowledge-automation-dialogs
status: stable
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# GUI-04-B2 知识与自动化弹窗共享焦点契约实施记录

- 决策：[ADR-0621](../../../adr/ADR-0621.md)（accepted）。
- 规范：[§3.2.10](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#3210-gui-04-组件家族与页头切片2026-12-06)。
- 票据：[GUI-04](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-04--组件家族与页头切片)。
- 前置：[GUI-04-B1 Note](2026-12-06-gui-04-b1-settings-dialogs.md)。
- 状态：GUI-04-B2 已实施收口。GUI-04-C（F02/F04/F07）与侧栏弹窗未开始。
- 基线：`b2561211789af9466484b25f1a08f379a310f44f` 上的未提交工作树。

## Problem

知识中心与自动化页的弹窗仍使用自写外壳：

- 创建知识库。
- 创建外部 MCP 知识库。
- 沉淀知识卡片。
- 新建/编辑自动化表单。
- 放弃未保存自动化修改的确认层。

前四个是真实遮罩，但缺焦点进入、Tab 循环、Escape 与 opener 回焦。确认层是表单内联卡片，没有独立焦点。知识与自动化的挂载点还各自包了一层 `.settings-modal-backdrop`，与共享 `Modal` 的遮罩重复。

`.sg-dialog` 基类固定 `width: 560px`。直接迁移会把 `.knowledge-dialog` 与 `.automation-dialog` 的 auto 宽度变成固定 440/520。

MCP 连接器列表异步读取。打开瞬间首个可聚焦的 select 可能被后续空态替换，焦点落到 body。

## Decision

按 [ADR-0621](../../../adr/ADR-0621.md) D3 实施 GUI-04-B2。

1. 创建知识库、创建外部 MCP 知识库、沉淀知识卡片、自动化表单迁到共享 `Modal`。保留内层 `.knowledge-dialog` / `.automation-dialog` 与遮罩 `settings-modal-backdrop`。
2. 移除知识与自动化挂载点的重复遮罩包装。
3. 新增 `.sg-dialog.knowledge-dialog, .sg-dialog.automation-dialog { width: auto; }`，保留既有 auto 宽度与既有入场动画。
4. 初始焦点选择稳定控件：创建知识库指向名称输入；MCP 知识库指向外部知识库名称输入，不选异步连接器 select；沉淀卡片指向标题输入；自动化表单指向自动化名称输入。
5. 脏表单 Escape 打开 `ConfirmDialog`：标题「放弃未保存的修改？」，焦点在「继续编辑」，`variant="danger"`，遮罩点击不关闭。确认层加入 `knowledge-dialog automation-unsaved-confirm` 类。
6. 市场安装确认与 MCP 表单是内联面，不是遮罩，保持原样。侧栏 about/workspace/matter 三个真遮罩不在 ADR-0621 D3 范围，未迁移。

## Alternatives considered

- 保留自写弹窗并加焦点 hook：继续维护第二套外壳。拒绝。
- 把市场安装确认与 MCP 表单一起 Modal 化：它们是页面内联面，会改变交互。拒绝。
- 侧栏三个弹窗一起迁移：超出批准范围。拒绝。
- MCP 初始焦点继续指向连接器 select：异步空态会清掉焦点。实窗已复现，改为名称输入。

## Consequences

- 知识三处弹窗与自动化表单获得同一焦点进入、Tab 循环、Escape 与回焦契约。
- 自动化未保存确认从内联卡片变为堆叠 `alertdialog`。`data-modal-size="296x200"` 不再存在。按钮可访问名称改为「继续编辑」与「放弃修改」。
- 知识/自动化弹窗保留 auto 宽度与既有动画。
- 市场安装确认与 MCP 表单保留内联语义。
- 侧栏弹窗仍未迁移。

## Verification

### Red

迁移前，审计确认 5 个面均无焦点进入、Tab 循环、Escape 与回焦。首个定向运行中，旧的自动化确认断言因 `data-modal-size` 与旧 aria-label 不存在而失败：`tmp/outputs/gui-04-b-20261206/b2-tests.log`。

实窗首轮 MCP 知识库为 12/13：初始焦点指向异步连接器 select，空态替换后焦点落到 body。改为名称输入后复跑 13/13。首轮日志：`tmp/outputs/gui-04-b-20261206/b2-window-check-v2.log`。

### Green

最终定向运行 8 文件 234/234 通过，退出码 0。覆盖知识中心、MCP 知识库、自动化表单、自动化运行、知识读取链、桌面页、行数门禁与既有回归。日志：`tmp/outputs/gui-04-b-20261206/b2-tests-v2.log`。

### Typecheck 与 build

包根 `pnpm run typecheck` 退出 0。日志：`tmp/outputs/gui-04-b-20261206/b2-typecheck-final.log`。

包根 `pnpm run build` 退出 0。`desktop-bundle.js` 为 3,279,537 B，低于 3,600,000 B。日志：`tmp/outputs/gui-04-b-20261206/b2-build.log`。

### 实窗

隔离实例使用本机 `tmp/outputs/gui-03-c-20261206/app-root`。该根已完成首启，不触碰用户资料。

最终实窗脚本报告 13/13 断言通过。报告：`tmp/outputs/gui-04-b-20261206/window/b2-report.json`。

覆盖：

1. 创建知识库：焦点进入名称输入；`.knowledge-dialog` 与 `settings-modal-backdrop` 保留；Escape 关闭；焦点回到「创建知识库」。
2. 创建外部 MCP 知识库：焦点进入外部知识库名称输入；类名保留；Escape 关闭；焦点回到入口。
3. 自动化表单：焦点进入「自动化名称」；Escape 关闭干净表单；焦点回到「新建自动化」。
4. 脏表单 Escape 打开 `alertdialog`；标题正确；焦点在「继续编辑」；Escape 返回表单并把焦点放回名称输入。
5. 页面无横向溢出。

截图：`gui04b2-knowledge-create.png`、`gui04b2-mcp-create.png`、`gui04b2-automation-form.png`、`gui04b2-automation-confirm.png`。

### 标准 gate

仓根 `pnpm run gate` 为 66/66，退出码 0。objects expected/discovered/checked 均为 1409，skipped=0，failed=0。日志：`tmp/outputs/gui-04-b-20261206/standard-gate.log`。退出码：`tmp/outputs/gui-04-b-20261206/standard-gate-exit.json`。

门禁前的 8 个源码与测试哈希在门禁后复算一致。清单：`tmp/outputs/gui-04-b-20261206/pre-gate-hashes.txt`。

### 未运行

GUI-04-C（F02/F04/F07）未开始。市场安装确认与 MCP 表单保持内联，未迁移。侧栏 about/workspace/matter 未迁移。`gate:full` 两项未运行。真实宿主、安装与发布未验收。未提交、未推送、未打包。

门禁后只更新本记录与状态链接。产品源码与测试未再修改。没有再次运行整套 gate；门禁后另跑文档链接、ADR 索引与账本检查。
