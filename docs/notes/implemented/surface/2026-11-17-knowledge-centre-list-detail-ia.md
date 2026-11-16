# 知识中心列表/详情信息架构（K1–K4，ADR-0491 D13）

- 日期：2026-11-17
- 状态：已实现
- 决策记录：[ADR-0491](../../../adr/ADR-0491.md) D13
- 计划：[Sage 产品壳与桌面端 UI/UX 深度改良](../../../plans/2026-11-15-sage-shell-uiux-overhaul-plan.md) 纵深面「知识中心列表/详情 IA」

## Problem

知识中心列表是行式卡片与「卡片/列表」双布局切换；详情把条目正文截到 120 字符且无全文入口；`readoutKnowledge.repoWiki.projects` 是真实投影但 UI 完全不渲染；「+沉淀卡片」借用搜索框文字、为空时写入硬编码串「跨境毛利ROAS与欧美合规红线规则」——捏造内容进真实存储。

## Decision

1. **K1 列表层**：`knowledgeBasesView` 改用 `ExtensionCard` 矩阵网格（复用市场卡类名）。徽标示 scope（我的/工作区），facts 示条目数/更新时间/关联工作区数，note 示路径。`repoWiki.projects` 新增「仓库 Wiki」只读分区：状态徽标（未生成/已生成/生成失败）+ 页数/卡数，无写路由不加动作。卡片/列表双布局切换与 `data-layout` 属性移除。
2. **K2 详情层**：`knowledgeBaseDetailView` 改为 `KnowledgeBaseDetail` 组件 + `ExtensionDetailShell` 整页详情。头部 meta 合并 scope/关联工作区/路径/更新时间；操作行含「沉淀卡片」「带入会话」。条目区新增搜索框（标题+正文过滤）；每条 entry 的标题按钮行内展开读全文 `content`。
3. **K3 沉淀卡片**：新增 `AppendKnowledgeCardDialog`（标题+正文必填校验），走既有 `note-append` 写路由；删除 `appendDiskCard` 的搜索框借用与硬编码兜底。
4. **K4 清理**：页签切换调用 `closeBase()` 关闭详情态；「N 篇文档」改「N 条」；旧 `.knowledge-base-row`/`.knowledge-base-open`/`.knowledge-detail*`/`data-layout` 样式删除，新增 `.knowledge-wiki-*`/`.knowledge-entry-*`/`.knowledge-detail-actions` 规则（尺度值合规）。

## Alternatives considered

- **详情用行内展开而非整页**：否决。详情需要放元信息+操作+可搜索条目列表，整页与扩展管理详情一致。
- **repoWiki 做成第三页签**：否决。它是工作区级派生视图，与知识库列表同上下文，底部分区足够且不增加导航项。
- **条目详情独立子页**：否决。单条 entry 的信息（标题/正文/来源/时间）行内展开即可覆盖，无需再深一层。

## Consequences

- `ExtensionCard`/`ExtensionDetailShell` 成为跨页面共享件；knowledge 复用其类名与结构。
- 「沉淀卡片」写路径不变（`createDesktopKnowledgeBase` note-append），但内容来源从「搜索框/硬编码」变为用户显式填写——行为变化已由 spec 钉住。
- `data-knowledge-base-id`/`data-knowledge-entry-id`/`data-reason`/`aria-label` 选择器保持稳定；`data-knowledge-detail-id` 与 `.knowledge-detail-head` 随旧结构移除，spec 已同步。
- 知识图谱页签、`/.sage/knowledge/*` 路由、`readoutKnowledge` 投影结构均未改。

## 验证

- `desktop-knowledge-sites.spec.tsx` + `desktop-knowledge-graph.spec.tsx`：26 项全过（新增 repoWiki 分区用例、条目展开用例；更新打开入口/返回/沉淀卡片断言）。
- `test/product-app/`：57 文件 664 项全过；`tsc --noEmit` 退出码 0。
- `pnpm run gate`：见提交记录。
