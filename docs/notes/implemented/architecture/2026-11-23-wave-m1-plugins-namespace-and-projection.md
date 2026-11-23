---
title: Wave M1（PM01–PM03）：本地补丁命名空间隔离、三层插件投影与「扩展 › 插件」页面重构记录
doc_type: architecture
module: sage-shell
topic: wave-m1-plugins-namespace-and-projection
status: stable
created: 2026-11-23
updated: 2026-11-23
owner: self
source: human+ai
---

# Wave M1（PM01–PM03）：补丁命名空间隔离、三层插件投影与「扩展 › 插件」重构

- 日期：2026-11-23
- 对应 ADR：[ADR-0531](../../../adr/ADR-0531.md)
- 关联规格：[扩展-插件与统一市场架构规格](../../../specs/2026-11-23-extensions-plugins-and-unified-market-spec.md)、[执行票据 PM01–PM15](../../../plans/2026-11-23-extensions-plugins-and-unified-market-tickets.md)

## Problem

1. `cordis.local.patch.yml` 同时被 MCP（`mcp-client-*`）、`0.2.2` 安全能力（`sandbox-policy` / `worktree` / `tool-worktree` / `tool-agent-team` / `session-query-sqlite`）与用户插件三类写者共用，但 `extensions.ts` 的 `readPluginsLayer()` 未过滤系统行，导致系统策略行被误报为用户已装插件。
2. `扩展 › 插件` 页面仅显示过时的「插件安装链尚未建立」提示与空态，未呈现随 `0.2.2-rc.5` 预装的 4 项核心插件，也未折叠 `GET /.sage/extensions/install` 社区安装台账。

## Decision

1. **PM01（补丁所有权分区与过滤）**：在 `apps/sage-shell/src/main/extensions.ts` 引入 `isReservedSystemPatchId`（隔离 `mcp-client-*` 与 5 项系统能力行），读取时过滤系统行，写入 `plugins` 时拒绝伪造系统 ID 并完整保留其他写者行。
2. **PM02（三层插件投影 `plugin-inventory-projection.ts`）**：建立单一纯投影函数 `buildPluginInventoryProjection`，把 4 项 Tier 0 预装插件（`Seller Protocol`、`Translator`、`Office 套件`、`跨境确定性核算算子`）、社区安装台账与实时 `job`、本机用户声明及 Host `listPlugins` 折叠为诚实生命周期态（`active / builtin-ready / installed-pending-restart / installing / disabled / error / unobserved`）。
3. **PM03（重构 `扩展 › 插件` 视图 `installed-plugins-section.tsx`）**：新增分区卡片与详情页组件，移除过时提示文案，并在返回市场/刷新时同步拉取 `readPluginInstallStatus()`；在 Host `runtime` 不可用时严格遵守 unavailable-first 不虚报计数。

## Alternatives considered

- **扩展 `GET /.sage/extensions` 顶层 JSON 字段破坏既有精确键校验**：否决。复用既有 `GET /.sage/extensions` + `GET /.sage/extensions/install` 与纯投影函数即可零破坏保持 91 条路由契约与全部既有测试绿灯。

## Consequences

- 正面：`扩展 › 插件` 首次呈现真实预装与社区已装状态，系统补丁行零串扰，从市场返回即刷新。
- 边界：`desktop/` 所有文件保持 `< 800` 行，91 条路由权威表零变动。
