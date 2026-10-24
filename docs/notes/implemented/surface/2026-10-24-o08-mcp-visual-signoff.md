---
title: O08 MCP 11 行视觉验收签字（owner，2026-10-24）
doc_type: workflow
module: sage-shell
topic: o08-mcp-visual-signoff
status: stable
created: 2026-10-24
updated: 2026-10-24
owner: self
source: human
---

# O08 MCP 11 行视觉验收签字

- 证据包：[O08 MCP 11 行 Electron 验收与视觉证据包](2026-10-24-o08-mcp-electron-acceptance.md)
- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D3（visualAcceptance 由 owner 逐行签字）

## Decision

**owner 于 2026-10-24 签字通过，覆盖 11 条 `QDR.O08.mcp.*` 行。**

owner 已阅读证据包的七项读数、截图与边界。owner 接受证据包第 7 节列出的四条差异，不要求先修：

1. 页脚「添加 MCP」按钮为 29×29，文字 2 行。
2. 放弃确认的 blur 覆盖背景名称示例。
3. 打开表单后初始焦点留在触发按钮，不在表单。
4. 传输类型是原生 `select`，选项层只能用 OS 截图取证。

签字对象是当前交付形态。上述四条记为 owner 已知并接受，不记为缺陷已修复。

## 签字范围

- `QDR.O08.mcp.form.empty`
- `QDR.O08.mcp.json.default`
- `QDR.O08.mcp.transport.open`
- `QDR.O08.mcp.form.stdio`
- `QDR.O08.mcp.form.http`
- `QDR.O08.mcp.http.header-row`
- `QDR.O08.mcp.form.sse`
- `QDR.O08.mcp.name.preview`
- `QDR.O08.mcp.discard.open`
- `QDR.O08.mcp.stdio.argument-row`
- `QDR.O08.mcp.stdio.environment-row`

## 后果

矩阵中上列 11 行的 `visualAcceptance` 置 `verified`，`integrationStatus` 置 `integrated`。
summary 由 `deriveSummary()` 重算。

签字不等于「像素级一致已证明」。它等于「在上述证据范围内，这 11 行的视觉呈现可以接受」。
