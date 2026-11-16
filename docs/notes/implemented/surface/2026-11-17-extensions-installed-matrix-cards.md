---
title: 扩展管理矩阵卡片与整页详情（ADR-0491 D12）
doc_type: other
module: sage-shell
topic: extensions-installed-matrix-cards
status: stable
created: 2026-11-17
updated: 2026-11-17
owner: self
source: ai
---

# 扩展管理矩阵卡片与整页详情（ADR-0491 D12）

扩展管理页的「技能」「连接器」由行式列表改为矩阵卡片，卡片打开与市场详情同构的
整页详情。插件/智能体 tab 的已安装项共用同一卡片网格。

## Problem

- 预置技能是按业务组分节的行式列表，行内展开条只给摘要，放不下 SOP 与专家明细。
- 内置 MCP 连接器只有一行 id + 工具徽标（title 悬停），没有详情视图。
- 已保存的 MCP 服务器只在「添加 MCP」表单内以行显示，不在主清单。
- 本机声明/商店读项是 `extensions-list` 行，与卡片化的市场页视觉断层。

## Decision

- 一个 `ExtensionCard`（`extension-items.tsx`）复用市场卡类名
  `market-snapshot-card`/`market-card-head`/`market-badge`/`market-card-facts` 与
  `market-snapshot-grid` 网格；「查看详情」按钮是唯一键盘可达激活点。
- 详情为页面内整页替换（`useState`，与 `MarketDetailView` 同构），不引入路由；
  面包屑 `返回<类目>` 回列表，页签切换与进市场都会复位详情态。
- 技能 tab：`PresetSkillGroups` 按 8 个业务组分节成卡（保留
  `preset-skills`/`preset-skills-group`/`用于 N 位专家` 钉点）；
  `PresetSkillDetail` 展示 summary、使用专家（alias·title·group）、SOP 简报
  （`SKILL_SOP_BRIEFS[id].sop`，`<pre>` 原文）。
- 连接器 tab：`BuiltinConnectorGrid` 四张内置契约卡（显示名映射
  `BUILTIN_CONNECTOR_NAMES`，徽标「内置/未配置」）；`McpServerGrid` 已保存
  MCP 服务器卡（`readDesktopMcpServers`，徽标「已保存/已挂载·已保存·无工具」）；
  `BuiltinConnectorDetail` 给工具契约表（name/description/sampleArgs）+
  「添加 MCP」配置入口；`McpServerDetail` 给传输/状态/工具名列表。
- 本机安装项：`InstalledEntriesGrid` 服务全部四个 tab，徽标区分
  本机声明/本地上传，卡片与详情提供「移除」（仅 session-window 声明，
  写路径 `removeLocalItem` 不变）；`InstalledEntryDetail` 只展示声明字段
  id/version/origin。
- 搜索对全部四类卡片生效（名称/id/专家/工具名）；MCP catalog 读不可用时
  只出 `data-reason` 注记、不占 `role="status"`，保持本机安装项不可用态
  仍是页面唯一 status。

## Alternatives considered

- 行内展开详情（沿用旧 `preset-skill-detail`）：否决。SOP 简报与专家列表需要
  整页空间，且与市场详情两套范式并存违反 MECE。
- 整卡可点（article onClick）：否决。卡内含「移除」等次级按钮，嵌套交互有
  可访问性风险；与市场卡的「查看详情」按钮范式保持一致。
- 预置与本机安装项混排同一网格：否决。来源不同的条目混排会模糊 provenance；
  保留分区标题，卡片组件与网格样式仍统一。

## Consequences

- `monitor-and-search-pages.tsx` 的 ExtensionsPage 增加 `detail` 与
  `mcpCatalog` 两个状态；技能/连接器 tab 多一次 `/.sage/extensions/mcp` GET
  （仅进入连接器 tab 时）。
- `preset-skills-view.tsx` 的 `PresetSkillsSection` 与行内详情被
  `PresetSkillGroups`/`PresetSkillDetail` 取代；`preset-skill-card`、
  `preset-skill-detail`、`preset-skills-list` 类名退役（无样式残留）。
- `extensions-list`/`extensions-row` 样式保留：`mcp-form.tsx` 的已保存服务器
  管理列表仍在用。
- 插件/智能体 tab 的已安装项同样卡片化（同一组件），范围略超出「技能/连接器」
  原话但保持同页形态一致；插件安装链未建立的诚实说明保留。
- 测试：`desktop-extensions.spec.tsx` 新增 4 项（预置卡+技能详情、内置卡+
  工具契约详情+配置入口、MCP 服务器卡+详情、声明详情+移除），既有 15 项
  钉点（statusNote 次序、页签计数、分组结构、data-extension-id、市场流）
  全部保持。
