---
title: Wave M2（PM04–PM06）：多源扩展目录引擎、SSRF 防护与两阶段一次性 previewId 预检后端记录
doc_type: architecture
module: sage-shell
topic: wave-m2-market-engine-and-preview
status: stable
created: 2026-11-23
updated: 2026-11-23
owner: self
source: human+ai
---

# Wave M2（PM04–PM06）：多源扩展目录引擎、SSRF 防护与一次性 `previewId` 预检后端

- 日期：2026-11-23
- 对应 ADR：[ADR-0532](../../../adr/ADR-0532.md)
- 关联规格：[扩展-插件与统一市场架构规格](../../../specs/2026-11-23-extensions-plugins-and-unified-market-spec.md)、[执行票据 PM01–PM15](../../../plans/2026-11-23-extensions-plugins-and-unified-market-tickets.md)

## Problem

Sage 原先的插件市场后端（`plugin-catalog.ts`）只支持单一硬编码 CDN 索引，没有多目录源管理、无 SSRF 守卫、无 `1024Store v2` / `dshfind` / 社区技能源适配器，也缺少 `dsh-community-market` 的两阶段零信任安装预检（npm `latest` + `dsh.bundle.patch` + 一次性 `previewId` + 世代防漂移）。

## Decision

在 `apps/sage-shell/src/main/market/` 建立 4 个解耦的 Main 进程模块：

1. **`safe-fetch.ts`（PM04）**：仅允许 `https://`、拒绝内嵌凭据、阻断私网/回环/云元信息 IP（IPv4 & IPv6）、手动重验每跳重定向（最多 3 跳）、强制 8s 超时与 4 MB 响应体上限。
2. **`market-sources-store.ts`（PM04）**：在 `$SAGE_ROOT/extensions/market-sources.json`（`0600` 原子写入）持久化插件 4 源（`sage-curated-plugins`、`dsh-1024store`、`dsh-plugin-catalog`、`dshfind`）与技能 3 源（`sage-curated-skills`、`installed-plugin-skills`、`community-skill-index`）及自定义 HTTPS 源的增删排序切换，损坏文件 fail closed。
3. **`catalog-service.ts`（PM05）**：统一标准化插件与技能目录条目；`1024Store` 严格正则抽取纯 npm 包名并彻底丢弃任何带 shell 元字符的命令；内置 6 项 Sage 产品主权黑名单（如 `DSH-better-sidebar`、`dsh-cordis-mcp`、`dsh-meow-memory`）与 3 项单一 Owner 互斥警示（`dsh-dcp`、`dsh-mnemon`、`dsh-memoir`）；扫描活跃世代已装插件贡献的真实 `SKILL.md`。
4. **`install-preview-service.ts` + `market-controller.ts`（PM06）**：只凭 Main 自己观测到的 `(sourceId, itemId)` 查 npm `latest`（核验精确稳定版本、相对路径 `dsh.bundle.patch`、`0.2.2-rc.5` 兼容与非宿主自研包），铸造 5 分钟一次性 `previewId`（绑定 `activeGeneration`），消费即焚毁并拒绝世代漂移 `stale-preview`。

## Alternatives considered

- **让 Renderer 直接 fetch 外部目录或直接把 npm 包名/命令传给 Main**：否决。存在命令注入、篡改版本与绕过兼容/黑名单门的风险。

## Consequences

- 正面：完全落地 `dsh-community-market` 同源的零信任多源发现与预检内核，并原生扩展支持技能板块，为 Wave M3 四视图 UI 做好即插即用底座。
- 边界：路由暴露与四视图 UI 装配在 Wave M3（`PM07`–`PM09`）一次性联通。
