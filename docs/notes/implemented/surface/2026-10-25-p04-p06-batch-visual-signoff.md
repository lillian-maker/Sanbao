---
title: P04 扩展管理已安装 5 行与 P06 设置页 12 行视觉验收签字（owner，2026-10-25）
doc_type: workflow
module: sage-shell
topic: p04-p06-batch-visual-signoff
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human
---

# P04 扩展管理已安装 5 行与 P06 设置页 12 行视觉验收签字

- 证据包：[P04 扩展管理已安装 5 行与 P06 设置页 12 行真机验收记录](2026-10-25-p04-p06-batch-electron-acceptance.md)
- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D3（`visualAcceptance` 由 owner 逐行签字）

## Decision

**owner 于 2026-10-25 签字通过，覆盖 `QDR.P04.installed.{skills.empty,connectors.empty,agents.empty,plugins.add.open,skills.add.open}`（5 行）与 `QDR.P06.settings.{general.entry,mode.entry,mode.default,task-monitor.entry,task-monitor.default,shortcuts.entry,shortcuts.default,shortcuts.search.voice,shortcuts.search.empty,shortcuts.send-menu.open,shortcuts.edit.settings,voice.shortcut.edit}`（12 行）共 17 条状态行。**

owner 已阅读证据包的真机读数、截图与边界，确认：

1. 扩展管理已安装页的技能、连接器、智能体页签与插件/技能添加菜单的布局、计数徽标、状态说明与交互一致。
2. 设置页的常规入口、模式配置、任务监控、快捷键（默认页、语音过滤、无匹配搜索、发送消息组合框、设置快捷键弹窗）及实时语音快捷键弹窗的布局、顶栏状态说明、`Escape`/取消恢复一致。
3. 320px 窄宽零横向溢出（`scrollWidth = 320`）与真实进程重启恢复成立。

## 签字范围

- `QDR.P04.installed.plugins.add.open`
- `QDR.P04.installed.skills.empty`
- `QDR.P04.installed.skills.add.open`
- `QDR.P04.installed.connectors.empty`
- `QDR.P04.installed.agents.empty`
- `QDR.P06.settings.general.entry`
- `QDR.P06.settings.mode.entry`
- `QDR.P06.settings.mode.default`
- `QDR.P06.settings.task-monitor.entry`
- `QDR.P06.settings.task-monitor.default`
- `QDR.P06.settings.shortcuts.entry`
- `QDR.P06.settings.shortcuts.default`
- `QDR.P06.settings.shortcuts.search.voice`
- `QDR.P06.settings.shortcuts.search.empty`
- `QDR.P06.settings.shortcuts.send-menu.open`
- `QDR.P06.settings.shortcuts.edit.settings`
- `QDR.P06.settings.voice.shortcut.edit`

## 后果

矩阵中上列 17 行的 `visualAcceptance` 置 `verified`，`integrationStatus` 置 `integrated`。
summary 由 `deriveSummary()` 重算，`integrated` 从 68 升至 85。
