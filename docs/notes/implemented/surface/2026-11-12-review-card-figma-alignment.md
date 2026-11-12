---
title: 审核结果卡 Figma 对齐——分类计数、改写建议、复制、导出报告
doc_type: other
module: sage-shell
topic: review-reports-section
status: stable
created: 2026-11-12
updated: 2026-11-12
owner: self
source: ai
---

# 审核结果卡 Figma 对齐（Frame 23 / S023 增强）

## Problem

Figma Frame 23 `679:2` 内容审核结果卡含五项能力，现有 `ReviewReportsSection` 只实现了核心链路：分类计数头、「改为」改写块、复制、导出报告、应用全部改写均缺。

## Decision

本批只落地四项纯 UI 增强，全部渲染/导出 store 中的真实数据：

- 分类计数头：从 findings 按 `category` 聚合计数（只显示实际出现的分类，不虚构 Figma 示例中的固定四类）。
- 「建议：」改标为「改写建议：」——`suggestion` 字段的既有语义即改写提案（fixture 与生产约定均写「改为…」内容）。
- 每条 finding 增加「复制」：写 `quote + 改写建议` 到剪贴板，带 已复制/复制失败 反馈；非 pending 条目也可复制。
- 报告头部增加「导出报告」：客户端生成 markdown（判定/时间/成果/专家/发现明细）经 Blob 下载，文件名 `review-report-{id}.md`。

未做项及理由：

- 「应用全部改写」：需批量写事务；当前仅单条 `finding-apply`，且无真实报告生产者，批量按钮暂无可服务对象。
- finding 独立 title 字段与 `rewrite` 字段：「改为」文本块由 suggestion 承载；新增 schema 字段在无生产者定义语义前属猜测。
- Figma 示例四分类固定列表：category 是自由字符串，固定枚举会虚构分类法。

## Alternatives considered

- B（加批量应用）/ C（加 title+rewrite schema）：均依赖尚不存在的审核运行时产出语义，推迟到生产者落地时按真实契约设计。
- D（整体挂起）：卡片已可用，但四项 UI 增强零成本且消除可见 Figma 差异。

## Consequences

- `review-reports-section.tsx` 新增 `reportMarkdown`/`downloadReport` 与 FindingRow 剪贴板状态；样式加 `.review-report-side`/`.review-category-counts`/`.review-category-count`。
- spec 新增 3 例：分类计数+标签、剪贴板写入、markdown 导出内容。
- 同批：`expert-skill-bundles.ts` 超 800 行门禁（Wave 144）——`SKILL_DISPLAY_TITLES` 拆出为独立生成文件 `skill-display-titles.ts`，bundles 文件 re-export 保持单一 import 面；`build-skill-bundles.mjs` 与 gate `expert-registry-bundles.mjs` 同步支持双文件校验。
