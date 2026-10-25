---
title: O02 输入区上下文菜单 5 行与 P06 语音下拉菜单 4 行视觉验收签字（owner，2026-10-25）
doc_type: workflow
module: sage-shell
topic: o02-voice-visual-signoff
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human
---

# O02 + P06 语音下拉菜单 9 行视觉验收签字

- 证据包：[O02 输入区上下文菜单与 P06 语音下拉菜单真机验收记录](2026-10-25-o02-voice-electron-acceptance.md)
- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D3（`visualAcceptance` 由 owner 逐行签字）

## Decision

**owner 于 2026-10-25 签字通过，覆盖 `QDR.O02.goal.mode.active`、`QDR.O02.plan.mode.active`、`QDR.O02.sites.templates.open`、`QDR.O02.skills.menu.open`、`QDR.O02.plugins.menu.open`（5 行）与 `QDR.P06.settings.voice.tone.open`、`QDR.P06.settings.voice.speed.open`、`QDR.P06.settings.voice.duration.open`、`QDR.P06.settings.voice.input-device.open`（4 行）共 9 条状态行。**

owner 已阅读证据包的真机读数、截图与边界，确认：

1. 输入区上下文菜单 5 个状态（目标模式胶囊、计划模式胶囊、站点起步模板面板、技能选择子菜单、插件选择子菜单）的布局、焦点、键盘 `Escape` 退出恢复与状态投影一致。
2. 语音设置页 4 个下拉菜单（播报音色 7 项、播报速度 3 项、录音纪要最长时长向上展开 3 项、输入设备 3 项）的布局、默认值、`Escape` 恢复、320px 窄宽零横向溢出（`scrollWidth = 320`）与进程重启恢复成立。

## 签字范围

- `QDR.O02.goal.mode.active`
- `QDR.O02.plan.mode.active`
- `QDR.O02.sites.templates.open`
- `QDR.O02.skills.menu.open`
- `QDR.O02.plugins.menu.open`
- `QDR.P06.settings.voice.tone.open`
- `QDR.P06.settings.voice.speed.open`
- `QDR.P06.settings.voice.duration.open`
- `QDR.P06.settings.voice.input-device.open`

## 后果

矩阵中上列 9 行的 `visualAcceptance` 置 `verified`，`integrationStatus` 置 `integrated`。
summary 由 `deriveSummary()` 重算，`integrated` 从 49 升至 58。
