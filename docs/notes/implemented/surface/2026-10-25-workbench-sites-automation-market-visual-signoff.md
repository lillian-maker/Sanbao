---
title: 工作台、站点、自动化、搜索、用量、工作区与扩展市场默认页 16 行视觉验收签字（owner，2026-10-25）
doc_type: workflow
module: sage-shell
topic: workbench-sites-automation-market-visual-signoff
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human
---

# 工作台、站点、自动化、搜索、用量、工作区与扩展市场 16 行视觉验收签字

- 证据包：[工作台、站点、自动化、搜索、用量、工作区与扩展市场 16 行真机验收记录](2026-10-25-workbench-sites-automation-market-electron-acceptance.md)
- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D3（`visualAcceptance` 由 owner 逐行签字）

## Decision

**owner 于 2026-10-25 签字通过，覆盖 `QDR.P13.create.empty`、`QDR.P01.home.workspace`、`QDR.O01.context.menu.open`、`QDR.P14.terminal.entry`、`QDR.P14.sidepanel.entry`、`QDR.P02.search.empty`、`QDR.OBS01.usage.open`、`QDR.P03.list.empty`、`QDR.P03.create.empty`、`QDR.OBS03.sites.entry`、`QDR.OBS03.sites.empty`、`QDR.OBS03.sites.shared.empty`、`QDR.OBS03.sites.loading`、`QDR.P04.market.plugins.default`、`QDR.P04.market.skills.default`、`QDR.P04.market.connectors.default` 共 16 条状态行。**

owner 已阅读证据包的真机读数、截图与边界，确认：

1. 工作台新任务工作区绑定标签、上下文根菜单、终端与侧面板入口、新建工作区空表单、搜索无结果、用量浮层、自动化空列表与新建表单、站点四态（含切回加载态）及扩展市场三个默认页的布局与交互一致。
2. 320px 窄宽零横向溢出（`scrollWidth = 320`）与真实进程重启恢复成立。

## 签字范围

- `QDR.P13.create.empty`
- `QDR.P01.home.workspace`
- `QDR.O01.context.menu.open`
- `QDR.P14.terminal.entry`
- `QDR.P14.sidepanel.entry`
- `QDR.P02.search.empty`
- `QDR.OBS01.usage.open`
- `QDR.P03.list.empty`
- `QDR.P03.create.empty`
- `QDR.OBS03.sites.entry`
- `QDR.OBS03.sites.empty`
- `QDR.OBS03.sites.shared.empty`
- `QDR.OBS03.sites.loading`
- `QDR.P04.market.plugins.default`
- `QDR.P04.market.skills.default`
- `QDR.P04.market.connectors.default`

## 后果

矩阵中上列 16 行的 `visualAcceptance` 置 `verified`，`integrationStatus` 置 `integrated`。
summary 由 `deriveSummary()` 重算，`integrated` 从 102 升至 118。
