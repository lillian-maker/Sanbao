---
title: 未保存草稿状态不是 applicationService 维（ADR-0380）
doc_type: workflow
module: sage-matrix
topic: mcp-draft-not-applicable
status: draft
created: 2026-10-21
updated: 2026-10-21
owner: self
source: human+ai
---

# 未保存草稿状态不是 applicationService 维（ADR-0380）

- 对应决策：[ADR-0380](../../../adr/ADR-0380.md)
- 关联：[ADR-0379](../../../adr/ADR-0379.md)（维度适用范围裁决 D2）

## Problem

`QDR.O08.mcp.*` 11 行 applicationService 全 blocked，长期假设是「缺 `/.sage/mcp/draft` route」。
建了它就能闭合 11 行。

侦察后发现这个假设本身是错的，而且**建 route 会违反观测纪律**。

## Decision

三条独立证据指向同一结论：

1. **状态定义**：11 行 `source.notes` 共同句式是「只编辑未保存草稿并最终弃稿」。
   `discard.open` 这一行定义的就是「放弃」，它存在本身就是无持久化的证据。
2. **Sage 实现**：`mcp-form.tsx` 无任何写盘调用（grep localStorage/sessionStorage/
   indexedDB/fetch/invoke/写盘：零命中）。
3. **Qoder 实现**（asar 静态提取）：`emptyMcpFormDraft()` 返回内存对象，
   `useState` 持有，每次打开重置。只有显式提交才走 config mutate。

裁决：11 行 applicationService 记 `not-applicable`，不建 draft route。

## 关键取舍

**为什么建 route 是错的**：建一条 draft route 会把「未保存」变成持久化。用户关掉再打开
草稿消失，是这 11 个状态的定义性行为，不是缺陷。矩阵记的是产品事实，不是我们想让它
变成的样子。

**为什么不是「等 T10」**：它们的定义里根本没有服务事实。等 T10 也等不到——T10 提供的是
`Add MCP` 的保存/安装路径，那是另外的行。

## Consequences

- `applicationService`: `blocked 195 → 184`，`not-applicable 3 → 14`
- 不产生任何 `integrated`：这 11 行的 hostIntegration 与 visualAcceptance 仍未闭合
- 门槛逐行成立：`source.notes` 显示未保存语义 + 无写盘调用。某行一旦改成持久化，
  必须回到 blocked
