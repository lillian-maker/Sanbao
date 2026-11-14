---
title: 工作区规则域（Figma 帧 17）——设备本地版本化规则账本
doc_type: other
module: sage-shell
topic: workspace-rules
status: implemented
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

# 工作区规则域（Figma 帧 17）

## Problem

TODO-B10 的 F14 子项此前记为 deviation：Figma 帧 17 的「工作区页 → 规则」要求工作区级约定文档列表 + 版本历史 + 回滚，而当时仓内没有任何对应域。「命中拦截」语义在帧内无证据，gap plan 的该解读不作为实现依据。立项后按 Figma 证据实现真实文档域：规则是用户声明的约定（帧内示例「竞品数据只用近 90 天」「回复按工作区规则使用德语」均为声明式约定，非可执行策略）。

## Decision

新增 `/.sage/workspace-rules` 路由（local-system 家族，GET read + POST 四个具名动作 `rule-create|rule-update|rule-remove|rule-rollback`）：

- **存储**：`$SAGE_ROOT/workspace-rules/rules.json`（0600、原子写、`WR-` id 铸造、schema `sage.workspace-rules.v1`），与 memory/review 同级的设备本地密封账本。
- **版本**：append-only 快照，上限 50 版/规则，截断不复用版本号；rollback 是把旧正文追加为**新版本**，历史永不改写。
- **准入**：复用 `admitLocalSystemRead/Write` 内核——caller 绑定、ready 未污染 frame、generation 复查、写后新鲜度；store 损坏或写失败一律具名 `unavailable`，绝不渲染为空列表。
- **UI**：工作区页每行新增「规则」开关，展开 `WorkspaceRulesSection`——列表、新建、编辑、删除、历史查看、回滚，全部经真实路由往返。
- **边界**：规则是**声明式文档**。本批不做会话上下文注入、不做命中拦截/策略执行——两者都需要独立的投影/执行面证据，继续记为 deviation。

## Alternatives considered

- **复用 `.sage/rules/` 文件机制**：该机制是向会话注入文本上下文的文件约定，没有版本历史、回滚、准入与 UI 读面；把 Figma 的「版本历史可回滚」塞进文件机制需要发明第二套账本，不采用。
- **规则直接写进工作区目录**：Sage main 没有工作区写动词（edit-drafts.ts 先例），且规则是 Sage 侧元数据而非用户文件，不采用。
- **实现「命中拦截」**：帧内无策略命中/拦截 UI 或执行语义证据，gap plan 解读不采信；伪造拦截违反诚实性红线，不采用。

## Consequences

- 路由权威矩阵 82→83 路径、91→93 方法记录；`sage-route-authority.mjs` 新增 `workspaceRulesAdmissionViolations` 契约检查。
- 新增测试：store 级 12 例（含损坏文件→unavailable、版本截断不复用编号）、路由级 5 例（真实 runner+路由+接线端到端）、UI 级 5 例（空态/unavailable 具名/按 workspaceRef 过滤/创建往返/回滚动作）。
- 遗留 deviation：规则→会话上下文注入、命中拦截/执行语义、F13 收件投递策略、kickoff 七段计划投影与 follow-up chips（均需独立立项与证据）。
