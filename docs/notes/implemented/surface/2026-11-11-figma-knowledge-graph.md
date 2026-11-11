---
title: Figma 同步·知识图谱域（S042）实现记录
doc_type: knowledge
module: sage-shell
topic: figma-knowledge-graph
status: stable
created: 2026-11-11
updated: 2026-11-11
owner: self
source: human+ai
---

# Figma 同步·知识图谱域（S042）实现记录

- 日期：2026-11-11
- 关联：[ADR-0460](../../../adr/ADR-0460.md)、[backend-plan DB-9](../../../../.scratch/figma-sync/backend-plan.md)

## Problem

Figma S042「知识图谱」要求在知识中心内呈现实体关系图。设计稿展示业务实体族（市场/竞品/法规/产品/渠道/任务）；用户答复要求节点同时表达 53 个专家及其关系。需要真实持久化、可审计的存储与读路径，且不得把专家名册复制进图谱 store。

## Decision

按 ADR-0460：业务族双 store（`knowledge/graph-entities.json`、`graph-edges.json`）+ 单路由 `/.sage/knowledge/graph` + 读时物化专家节点与计算协作边 + S042 tab 前端。

## Alternatives considered

- **专家节点也落盘**：拒绝——会制造第二份专家名册，与 `expert-registry.generated.ts`/`custom-experts.json` 事实分叉。
- **协作边落盘**：拒绝——flow runs 与 review reports 已是事实家，落盘边会过期且不可重放；读时计算保证窗口语义单一。
- **图谱数据骑 `/.sage/state` 槽位**：采用路由直读——图谱是低频管理视图，state 轮询不需要每拍携带百级节点；与 `/.sage/knowledge/detail` 直读先例一致。

## Consequences

- route-authority 80→81 路径、local-system 22→24；新增 `knowledge-graph-unavailable` 准入码。
- 写约束：entity-in-use / edge-endpoint-unknown / edge-duplicate / 容量上限 500·2000。
- 前端确定性布局无物理引擎；73+ 节点规模下足够，后续如需力导向可换渲染层而不动契约。
- preview 像素证据并入共享组件收口批统一重采。
