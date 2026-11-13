---
title: A2 会话投影族 · 回合边界 / 来源 / 尾栏计数 / 开工卡工作区
doc_type: other
module: sage-shell
topic: session-projection
doc_status: implemented
status: implemented
created: 2026-11-13
updated: 2026-11-13
owner: self
source: ai
---

# A2 会话投影族（第一批）

计划：`docs/plans/2026-11-12-figma-session-gap-implementation-plan.md` §7 A1+A2。
前置：A1 会话过程装配层（`2026-11-13-session-process-assembly.md`）。

## Problem

A1 的 ProcessGroup 只能按工具类分组——toolResults 是有界窗口，没有回合边界，
「已工作 Xs · N 步」的回合级摘要无法诚实产出。Figma 会话卡片还要求来源列表、
尾栏成果/资料计数；开工确认卡把工作区写死为「未关联工作区」，用户在资料菜单
选过目录时是事实错误。

## Decision

1. **回合边界走 fold 事实**：`FoldTurnProcess` 增加 `turn`（`turn/start` 的
   `data.turn`）；tool/result 折叠记录在追加时盖 `fold.executingTurn` 章；
   `turnProcessView` 与 tool-results 声明同步透传。渲染端
   `groupResultsByTurn` 按结果自带 turn 戳分桶（first-seen 顺序，不发明排序），
   桶内沿用 A1 类分组；turn 为 null 的结果归「回合未记录」组。
   stats（耗时/步数）只对 turn-process 投影描述的那一个回合显示。
2. **来源 = 已验证 link 字段的折叠**：`collectProcessSources` 只收
   tool-result kernel 已验证的 `kind:'link'` 字段（label/host/url），按 url
   去重、封顶 chip 数、`total` 保留真实总数；无 link 字段不渲染来源块。
   不从原始文本猜 URL。
3. **尾栏计数接真实投影**：`TurnProcessFooter` 新增可选
   `artifactCount`/`materialCount`，仅当 `artifacts.state==='read'` /
   `attachments.state==='read'` 时由 session-view 供数；未读不显示 0，
   不虚构计数。
4. **开工卡工作区改真实值**：`QuickStartView.confirm` 增
   `workspaceTitle?`，page.tsx 传 `workspacePick.pendingWorkspace.title`；
   未选目录时仍显示「未关联工作区」（kickoff 会 adopt unassigned，桶名即此）。

## Alternatives considered

- **回合边界由 seq/时间戳推断**：否决——fold 已有 `executingTurn` 事实，
  推断会在 turn/end 缺失时给出假边界。
- **来源从 web_fetch 原始文本正则提取**：否决——typed kernel 已验证过
  link 字段，重解析原始文本会引入第二个真相源。
- **kickoff 卡直接渲染 ActionConfirmationCard 四段**：否决——该卡是
  Ticket 025 动作级确认凭证（对象/动作/资源/前提），不是 Figma 的
  开工规划卡（确认问题/任务说明/验收清单/能力缺口/执行计划）；硬套字段
  是语义造假。四段需要 kickoff prepare 投影产出计划内容，属后续批次。

## Consequences

- 会话尾与进度轨迹均按真实回合分组；「回合未记录」组承接 turn 戳缺失的
  旧 payload，不丢数据。
- `session-channel.ts` 触及 census 上限（<1060 行口径），declarations
  map 按仓内多字段同行惯例压缩，未动 fold 归属。
- 仍未做（诚实边界，记入计划 A2 剩余）：
  - kickoff 四段规划卡与执行计划——无 kickoff-prepare 计划投影；
  - follow-up 建议 chips——无 reply.actions 投影；
  - 「标为重要」——需消息级 flag 存储 + 新写路由 + 准入链 + 投影，
    独立批次实施，不做 UI 假开关；
  - artifacts 投影已存在（`DesktopArtifacts`），成果 tab 与尾栏计数已接。

## 验证

- `tsc --noEmit`：0 错误。
- 聚焦：`desktop-session-process` / `desktop-session-view` /
  `session-channel` / `tool-results` / `desktop-session` / `paper-tiger-census`
  全绿（desktop-session.spec 尾栏断言更新为含 `成果 1` 的真实计数）。
- 全量 vitest 与 `gate --scope sage --mode quick`：见提交说明。
