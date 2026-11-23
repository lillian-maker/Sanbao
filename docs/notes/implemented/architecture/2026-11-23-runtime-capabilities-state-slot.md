---
title: 运行时能力 state 槽接入与产品层 localStorage 清零
doc_type: architecture
module: sage-shell
topic: runtime-capabilities-state-slot
status: stable
created: 2026-11-23
updated: 2026-11-23
owner: self
source: human+ai
---

# Note · 运行时能力 state 槽接入与产品层 localStorage 清零

- ADR：[ADR-0536](../../../adr/ADR-0536.md)
- 状态：implemented（2026-11-23）

## Problem

`sage-product-boundary` 门禁红：PM13 生成的注册表内嵌实测笔记触了 `ctx.get(`/`@deepseek-ai/` 词法；两个组件用 `localStorage` 存 UI 状态，其中伴随浏览器开关与 `$SAGE_ROOT/preferences/runtime-capabilities.json` 形成双事实家。

## Decision

按 ADR-0536：`runtimeCapabilities` 骑 `/.sage/state` 轮询（写仍走 `runtime-capabilities-update`），session 视图与安全设置页改从该槽消费；向导草稿回到文档声明的内存语义；注册表两条 `peerNote` 改写后重生成。

## Alternatives considered

见 ADR-0536（扩 device-preferences / 新增 GET 路由 / localStorage 缓存均否决）。

## Consequences

- 边界门禁 5 项违规清零；`/.sage/state` 新增 `runtimeCapabilities` 槽，旧端忽略未知字段。
- 安全设置页六个开关首次显示真实存储值。
- `desktop-client.spec.ts` 3 项失败为 Electron 43.3.0/Node 24.18 pin 环境预存，与本改动无关。
