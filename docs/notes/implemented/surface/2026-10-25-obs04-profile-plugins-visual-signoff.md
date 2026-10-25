---
title: OBS04 账号菜单/快捷外观 + P06 个人资料 + P04 已安装插件 9 行视觉验收签字（owner，2026-10-25）
doc_type: workflow
module: sage-shell
topic: obs04-profile-plugins-visual-signoff
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human
---

# OBS04 + P06 + P04 9 行视觉验收签字

- 证据包：[OBS04 + P06 + P04 9 行 Electron 验收与视觉证据包](2026-10-25-obs04-profile-plugins-electron-acceptance.md)
- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D3（visualAcceptance 由 owner 逐行签字）

## Decision

**owner 于 2026-10-25 签字通过，覆盖 `QDR.OBS04.*`（6 行）、`QDR.P06.settings.profile.entry/default`（2 行）与 `QDR.P04.installed.plugins.empty`（1 行）共 9 条状态行。**

owner 已阅读证据包的七项读数、截图与边界。owner 接受证据包第 6 节列出的观察项，不要求先修：

1. 扩展管理页点击「添加插件 → 通过 Qoder 创建」触发拒绝提示后，下拉菜单保持展开。
2. 个人资料页内唯一可聚焦控件为「退出登录」，真实键盘 `Shift+Tab` 命中 `:focus-visible` 显示标准 `2px solid rgb(59, 129, 233)` 焦点环。
3. 账号菜单为侧栏锚定的 Popover 浮层，320px 窄宽在个人资料页与扩展管理页两个页面面断言 `scrollWidth = 320` 零横向溢出。
4. 快捷外观 4 个 `<select>` 为 macOS 原生菜单，通过真实键盘 typeahead 完成改值与权威回读验证。

签字对象是当前交付形态。上述事项记为 owner 已知并接受。

## 签字范围

- `QDR.OBS04.user.menu.open`
- `QDR.OBS04.appearance.menu.open`
- `QDR.OBS04.appearance.color-mode.open`
- `QDR.OBS04.appearance.language.open`
- `QDR.OBS04.appearance.font-style.open`
- `QDR.OBS04.appearance.content-width.open`
- `QDR.P06.settings.profile.entry`
- `QDR.P06.settings.profile.default`
- `QDR.P04.installed.plugins.empty`

## 后果

矩阵中上列 9 行的 `visualAcceptance` 置 `verified`，`integrationStatus` 置 `integrated`。
summary 由 `deriveSummary()` 重算，`integrated` 从 40 升至 49。
