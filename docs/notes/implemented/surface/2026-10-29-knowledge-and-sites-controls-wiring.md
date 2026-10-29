---
title: 知识中心与站点页惰性控件收口——搜索、工作区筛选、卡片/列表布局与死副本清理
doc_type: architecture
module: surface
topic: knowledge-and-sites-controls-wiring
status: stable
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# 知识中心与站点页惰性控件收口——搜索、工作区筛选、卡片/列表布局与死副本清理

对应决策：[ADR-0413](../../../adr/ADR-0413.md)。

## Problem

[ADR-0397](../../../adr/ADR-0397.md) 登记了三处未覆盖的惰性控件（当时只修了 Repo Wiki 的控件，未修同页的知识库与站点页）：

1. **知识中心（`KnowledgePage`）的 `kbQuery`、工作区 `filter` 与 `卡片/列表` `layout` 全部惰性**（`apps/sage-shell/src/product/app/desktop/observed-pages.tsx:21-34`、`:133-188`）：
   - `kbQuery`（`搜索知识库` 输入框）、`filter`（`工作区筛选` 菜单）与 `layout`（`卡片` / `列表` 按钮）各自持有 React state 并更新按钮的 `aria-pressed` 或文本，但 `knowledgeBasesView(readoutKnowledge)` 根本不接收这三个参数——列表始终全量渲染、无 `data-layout` 属性、无 `.knowledge-bases[data-layout="列表"]` 样式规则。
2. **站点页（`SitesPage`）的 `layout` 与 `query` 惰性**（`observed-pages.tsx:366-406`）：
   - `SitesPage` 的 `卡片` / `列表` 切换只改变按钮自身 `aria-pressed`，容器无 `data-layout`；`query` 输入不参与已读取 `siteTemplates` 条目的匹配计数展示。
3. **`page.tsx` 残留 `notWiredNote` 与 `knowledgeBasesView` 死副本**（`apps/sage-shell/src/product/app/desktop/page.tsx:1244-1270`）：
   - 拆出 `observed-pages.tsx` 后，`page.tsx` 仍保留了一份未被引用的 `notWiredNote` 与 `knowledgeBasesView` 副本（P-07 一条事实两个家）。

## Decision

1. **D1 · `knowledgeBasesView` 接入工作区筛选、搜索查询与 `data-layout` 布局切换**：
   - 工作区筛选：选定具体工作区时保留 `scope === 'user'`（全工作区共享）及 `workspaceRefs.includes(selectedWorkspaceId)` 的知识库；选 `全部工作区` 时不筛选。
   - 搜索查询：在工作区筛选结果集上按 `name` 或 `path`（大小写不敏感子串）求交集；查询未命中与筛选为空分别展示 `没有匹配的知识库` 与 `当前筛选下没有知识库`（与 `暂无知识库` 区分）。
   - 布局切换：`<ul className="knowledge-bases" data-layout={options.layout}>` 同步反映 `卡片` / `列表`，并在 `styles.ts` 补齐 `.sage-desktop .knowledge-bases[data-layout="列表"] .knowledge-base-row` 横向行布局规则。
2. **D2 · `SitesPage` 挂载 `data-layout={layout}` 并按 `query` 过滤已读 `siteTemplates` 计数**：
   - `section.sites-page` 携带 `data-layout={layout}`；当 `siteTemplates.state === 'read'` 且 `query` 非空时，展示 `起步模板目录已读取（匹配 M / N 项）`。
3. **D3 · 删除 `page.tsx` 中未被引用的 `notWiredNote` 与 `knowledgeBasesView` 死副本**：
   - `observed-pages.tsx` 成为唯一实现家。

## Alternatives considered

- **保持 `kbQuery` / `filter` / `layout` 仅改变 `aria-pressed`**：否决，违反 ADR-0397「控件必须改变被观察的东西，只改自己的 aria-pressed 等于向读屏软件声明不存在的视图」。
- **选定工作区时隐藏 `scope === 'user'` 的知识库**：否决，`CreateKnowledgeDialog` 明文声明「当前用户的所有现有及未来工作区均可使用此知识库」，故用户级知识库在任意工作区筛选下均可见。

## Consequences

- `ADR-0397` 登记的剩余惰性控件全部收口，并由 `test/product-app/desktop-knowledge-sites.spec.tsx` 断言钉住。
- `page.tsx` 消除死副本。
