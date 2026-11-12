---
title: WP22 删除批：Figma 无面的 17 项能力面整批下线（ADR-0474）
doc_type: architecture
module: sage-shell
topic: figma-wp22-deletion-batch
status: stable
created: 2026-11-11
updated: 2026-11-11
owner: self
source: human+ai
---

# Note · WP22 删除批执行记录

## Problem

MECE 全帧盘点（W1–W5，157 面）在 WP22「Sage 有 Figma 无」分区登记了 17 个删除候选。ADR-0442 的保留规则是「入口背后有接线控件或真实事实即保留」，逐项核查证实 17 项全部满足该规则——它们不是死代码，而是一批真实能力（常规设置持久化、语音快捷键、站点模板投影、事项分组/行动项/项目归属读写、设备草案管理面、领域账本诊断）。按 Figma 最终版为唯一权威的原则，这些面必须整批下线，包括其后端接线；保留规则对本批显式失效，需要一条新 ADR 记录取代关系与执行边界。

## Decision

按 `docs/plans/2026-11-11-figma-final-gap-implementation-plan.md` G1 批执行，范围 = WP22 矩阵 17 个「删除（候选）」项：

- **G1a 设置面**：常规、任务监控、语音、工作区索引、连接、已归档、审计与账本 7 个 pane 删除；语音快捷键、常规开关写路径（`saveGeneral`/voice save）随 controller 一并移除；`settings-observed.ts` 仅剩 shortcuts 与 extensions/security 两个 extraPage。`settings-voice-and-shortcuts.tsx` 更名 `settings-shortcuts.tsx`。
- **G1b composer/模板**：站点 chip、起步模板面板、草稿字节提示删除；`siteTemplates` 全链路移除（contracts → composition → app-service → route-skeleton → renderer → `scripts/experts/build-skill-bundles.mjs` 输入）。4096 字节发送上限本身保留，仅删提示文案。
- **G1c 工作区治理面**：事项分组（`matter-groups.ts`/`matter-groups-dispatch.ts`/`matter-groups-actions.ts`）、行动项（`action-items.ts`）、项目归属（`matter-projects.ts`）、设备草案管理面（`desktop-draft-section.tsx` → `matter-admin-actions-view.tsx`）删除；`projectRef` 从 `new-matter` Fields、draft convert payload、matter custody scope、`MatterSearchFact` 中移除；`ACTION_AUTHORITY_TABLE` 70→57（删 `session.correction.submit`、`matter.groups.*`×4、`draft.cancel`、`action-item.*`×4、`project.*`×3 共 13 条）；organization-policy 样例 91→78 grant 同步订正。
- **保留边界**：draft custody 协议（`draft/{create,update,reconcile,prepare-confirm,convert}`）是新建事项既有管线（`quick-start.ts`/`new-matter.tsx`），不是被删面；matter-admin 家族（archive/restore/batch/rename）保留；协作（collaboration）项目/议题/讨论是另一条 `/.sage/collaboration` 链路，不在删除范围；知识库「卡片/列表」切换经复核为 Figma 已有控件（W4 D14），W5 D16 系分区重叠误记，保留。

## Alternatives considered

- **只删 UI 留后端**：否决。用户裁决为「按 Figma 全删」，WP22 项的判定依据是产品能力存在性而非死代码；留后端等于保留未授权能力面。
- **整条 draft custody 链删除**：否决。设备草案*管理面*（列表/续编/取消）是 WP22 项；custody 协议是新建事项管线的承重墙，删除会拆掉 quick-start 与 new-matter。
- **迁移已持久化设置**：否决。常规/语音设置的旧键留在本机 store 不再被读写，无迁移成本也无数据丢失风险（下次写入自然覆盖）；不做导出工具。

## Consequences

- `ACTION_AUTHORITY_TABLE` 57 条、provisioning 样例 78 grant、路由矩阵与 authority gate 同步收敛；测试期望值全部按删除后事实更新，未放宽判据。
- 已安装用户的常规/语音设置、站点模板、分组/行动项/项目归属数据在本机残留但不再被产品读写——诚实下线，不做静默清理也不做迁移。
- WP22 矩阵 17 项中 16 项标记「删除（已执行）」、D16 修正为「保留（误判修正）」；实施方案 G1 状态收口。
- 真机验收项：设置导航无 7 pane、composer 无站点 chip/模板入口与字节提示、工作区页无分组/行动项/项目/设备草案区、新建事项链路（draft custody）与 matter-admin 归档/重命名不回归。
