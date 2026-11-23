---
title: 修复 dsh-app scheme 拒绝 /.sage/* 查询串的 404 根因（PM14 实测）
doc_type: architecture
module: sage-shell
topic: scheme-service-query-routing
status: stable
created: 2026-11-23
updated: 2026-11-23
owner: self
source: human+ai
---

# Note · dsh-app scheme 服务查询路由修复

- ADR：[ADR-0535](../../../adr/ADR-0535.md)
- 状态：implemented（2026-11-23）

## Problem

PM14 CDP 视觉走查（`tmp/probes/pm14-visual-walkthrough.mjs`，三视口 21 状态）在 r3/r4 两轮稳定复现：`/.sage/extensions/catalog?limit=24` 与 `?v=2&mode=sources` 返回 404，统一市场 v2 看似渲染实则数据面 unavailable。追查链：

1. renderer `fetch('dsh-app://app/.sage/extensions/catalog?v=2&mode=sources')`；
2. `protocol.handle` → `routeSchemeRequest(url)` → `isExactSageAppUrl` 要求 `url.search === ''` → `target:'reject'` → 404；
3. 请求到不了 `route-skeleton.ts`，更到不了 app-service runner。

该缺陷自 T16（ADR-0477）引入 catalog 查询语法起存在：服务路由按 searchParams 设计，scheme 门却按「文档 URL 无查询」执行——两层契约错位。旧市场以 unavailable-first 降级静默吞掉，故长期未暴露。

## Decision

按 ADR-0535：新增 `isSageServiceUrl`（与 `isSageServicePath` 同一 `/.sage/` 事实，放行 `search`、保留协议/hostname/port/credentials/hash 拒绝），`routeSchemeRequest` 与 `verifySageServiceCaller` 改用；文档面 `isExactSageAppUrl` 不变。

## Alternatives considered

- 全局放宽 `isExactSageAppUrl`：会把文档源也打开，违反 P0-2 契约。
- renderer 改 POST/path 编码：改动 91 路由权威表语法，收益为零。

## Consequences

- 所有查询驱动的 `/.sage/*` 服务读（catalog v1/v2、artifacts、inbox 等）在真实产品中首次可用。
- 验证：`route.spec.ts` + `appservice-binding.spec.ts` + `extensions-routes.spec.ts` + `wave-m3-market-routes.spec.ts` 31 项全绿；typecheck/build 通过；PM14 r5 三视口 21 状态 overflow=false、consoleErrors=0、pageErrors=0（`tmp/pm14-visual-r5/`）。
- 遗留：探针自身 `waitFor` 曾用顶层 `return`（CDP evaluate 语法错误导致假超时），已修正为 IIFE 包装——r3/r4 的 6 项 timeout 均为探针缺陷而非产品缺陷。
