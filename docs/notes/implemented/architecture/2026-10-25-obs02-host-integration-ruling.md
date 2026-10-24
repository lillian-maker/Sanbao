---
title: OBS02 三条知识行 hostIntegration N/A 裁定（owner，2026-10-25）
doc_type: architecture
module: sage-shell
topic: obs02-host-integration-ruling
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human
---

# OBS02 三条知识行 hostIntegration N/A 裁定

- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D2（条件句前件为假时记 N/A，逐行判定）
- 证据包：[OBS02 知识中心证据包](../surface/2026-10-25-obs02-knowledge-visual-evidence.md)
- 范围：`QDR.OBS02.knowledge.entry`、`QDR.OBS02.knowledge.empty`、`QDR.OBS02.knowledge.create.open`

## Problem

OBS02 的知识中心与 Repo Wiki 行长期停在 `hostIntegration: pending`。本轮计划覆盖 12 行，
但 dev 实例的 `POST /.sage/workspace/adopt` 返回具名拒绝 `workspace-authority-unavailable`，
且 workspace store 为空。9 条依赖工作区的行本轮没有观测到，不能按组继承 N/A。

## Decision

**只对已观测的 3 行逐行裁定 `hostIntegration: not-applicable`。** 9 条工作区依赖行保持
`pending`。

前提口径：`GET /.sage/state` 是聚合路由。本裁定只主张这 3 行消费其中的
`readout.knowledge` 与 `workspaces` 本地槽位；数据来自 main 本地知识索引与工作区存储。
这些页面不触发 session / artifact / matter / capability。该口径不覆盖 `/.sage/state` 的
其它槽位，也不覆盖未观测的 9 行。

逐行理由（不得互相替代）：

- `QDR.OBS02.knowledge.entry`：侧栏入口只切换本地视图，进入后读 `GET /.sage/state` 的
  knowledge/workspace 本地槽位；入口本身不发请求，没有 Host 路径。
- `QDR.OBS02.knowledge.empty`：空索引由 `readout.knowledge` 的 `state=read` + `bases=[]`
  给出；页面只渲染 `暂无知识库`，不触发任何 Host/capability 调用。
- `QDR.OBS02.knowledge.create.open`：创建弹窗是 renderer 本地状态；本轮只打开、读控件、
  取消，没有点击「创建」，因此没有调用 `POST /.sage/knowledge/bases`，也没有 Host 路径。

## 不在本裁定范围

以下 9 行依赖至少一个工作区，本轮未观测：

`QDR.OBS02.knowledge.workspace-filter.open`、`QDR.OBS02.repo-wiki.default`、
`QDR.OBS02.repo-wiki.list`、`QDR.OBS02.repo-wiki.setup`、
`QDR.OBS02.repo-wiki.search.empty`、`QDR.OBS02.knowledge.create.workspace`、
`QDR.OBS02.knowledge.create.ready`、`QDR.OBS02.repo-wiki.knowledge-cards`、
`QDR.OBS02.repo-wiki.knowledge-cards.wide`。

它们的 blocker 写入本轮的实际拒绝：dev 实例
`POST /.sage/workspace/adopt → workspace-authority-unavailable`；`workspaces.entries=0`；
`repoWiki.projects=0`。在这些行被逐行观测前，不得记 N/A 或 verified。

## Consequences

- 3 行 `hostIntegration` 记 `not-applicable`，`notApplicableDecisionRef=docs/adr/ADR-0379.md`，
  每行 rationale 为本文件对应段落。
- 3 行仍需 `electronAcceptance` 与 owner 签字的 `visualAcceptance` 才能 integrated。
- 9 行保持 `pending`；C 批次目标从 12 行降为 3 行。该降级是产品运行面缺口，不是取证省略。
- summary 由 `deriveSummary()` 重算，不手写。
