---
title: Wave M3（PM07–PM09）：统一四视图扩展市场 UI（插件 + 技能双板块）与「市场 → 扩展插件」实时打通记录
doc_type: architecture
module: sage-shell
topic: wave-m3-unified-market-ui-and-sync
status: stable
created: 2026-11-23
updated: 2026-11-23
owner: self
source: human+ai
---

# Wave M3（PM07–PM09）：统一四视图扩展市场 UI 与「市场 → 扩展插件」实时打通

- 日期：2026-11-23
- 对应 ADR：[ADR-0533](../../../adr/ADR-0533.md)
- 关联记录：[ADR-0531](../../../adr/ADR-0531.md)（Wave M1）、[ADR-0532](../../../adr/ADR-0532.md)（Wave M2）

## Problem

Wave M2 建成了多源目录引擎与两阶段 `previewId` 后端，但尚未挂载至 `/.sage/extensions/catalog` 与 `/.sage/extensions/install` 路由，前端 `扩展 › 市场` 仍缺少与 `dsh-community-market` 一致的「发现 / 可安装 / 已安装 / 来源」四视图壳层与技能同构板块，市场安装后也未实时联动刷新「扩展 › 插件」。

## Decision

1. **后端零新增路由接线（PM07-backend）**：
   - 在既有 `GET /.sage/extensions/catalog` 上以 `?v=2` 支持 `mode=page|sources`、`kind=plugin|skill`、`sourceId`、`view=discover|installable`、`category`、`offset`，保留无 `v=2` 时的旧 v1 行为零回归。
   - 在既有 `POST /.sage/extensions/install` 上以封闭 `action` 联合支持 `preview`、`confirm`、`sources-select`、`sources-add`、`sources-remove`、`sources-reorder`，全部经 `admitLocalSystemRead` / `admitLocalSystemWrite` 校验，维持 91 条顶层路由不变。
   - 在 `main-session-satellites.ts` 装配 `createMarketController`（`main/index.ts` 零增行）。
2. **统一四视图市场 UI（PM07 + PM08-UI）**：
   - 新增 `market-v2-client.ts`、`market-sources-panel.tsx`、`market-install-confirm-dialog.tsx` 与 `unified-market-board.tsx`，让「插件」与「技能」两板块完全共享 `发现 / 可安装 / 已安装 / 来源` 四视图框架；「已安装」视图直接复用 `InstalledPluginsSection` 杜绝双真相源。
3. **打通「市场安装 → 扩展 › 插件即时显示」（PM09）**：
   - 市场中点选安装先触发 `preview` 弹出精确 `pkg@version` + `dsh.bundle.patch` + 兼容结论确认框，确认后消费一次性 `previewId` 并触发 `onMarketInstalled` 回调立即刷新 `ExtensionsPage` 的 `pluginInstallStatus` 与 `extensions-controller`。

## Alternatives considered

- **为市场 v2 新增 6 条独立 HTTP 路由**：否决。扩大 `route-authority-matrix.json` 审查面；扩展既有 `/.sage/extensions/catalog` 与 `/.sage/extensions/install` 封闭参数/动作更收敛且完全向后兼容。

## Consequences

- 正面：从「市场发现 → 预检确认 → 确认安装 → 切回扩展 › 插件立即展示新插件卡片（待重启生效）」及「技能同构安装」全链路贯通。
- 边界：打包态 `Sage.app` 世代安装（解除 `plugin-install-packaged-unsupported`）与启停/更新/卸载将在 Wave M4（`PM10`–`PM12`）闭环。
