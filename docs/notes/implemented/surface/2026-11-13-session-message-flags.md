---
title: A2 会话投影族 · 标为重要后端链 + kickoff/follow-ups 可行性裁决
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

# A2 会话投影族（第二批：标为重要 + 两项可行性裁决）

计划：`docs/plans/2026-11-12-figma-session-gap-implementation-plan.md` §7。
前置：`2026-11-13-session-projection-turn-sources.md`（回合边界/来源/尾栏/开工卡）。

## Problem

Figma 会话卡片要求「标为重要」真实可用——此前裁决为「无后端记 deviation、列入开发」。
本批补齐其完整后端链：消息级 flag 存储、写路由、protected-effect 准入、投影与 UI。
同时裁决 A2 剩余两项投影缺口（kickoff 四段计划卡、follow-up 建议 chips）是否有真实数据源，
无源则保持不渲染，不得虚构。

## Decision

### 标为重要（已实现）

1. **存储**：`src/main/message-flags.ts`，JSON 文件 `sessions/message-flags.json`，
   按 matterRef 分桶；键形如 `u:{requestId}`（用户消息）与 `a:{turn}`（assistant 回复，
   以产生它的回合号为标识——会话投影中 assistant 行没有独立持久 messageRef，
   回合号是唯一已验证的稳定身份，不虚构 assistant message id）。
2. **路由**：`POST /.sage/session/message-flags`，body 精确三键
   `{action:'flag'|'unflag', kind:'user-message'|'assistant-reply', ref}`，
   ref ≤200 字符；写动作映射 `session.message-flags.flag|unflag` 两个
   `ACTION_AUTHORITY_TABLE` 条目（role:owner / local-write / 无 decision）。
3. **准入**：复用 session-core protected-effect 五步链，candidate 为
   `active-session`；`run` 存在时走 precheck→dispatch，无 run 时回
   `protected-effect-unavailable`——unavailable-first 语义不变。
4. **投影**：会话状态载荷新增 `sessionMessageFlags`（`SessionMessageFlagsStatus`），
   `state:'read'` 携带 flags 数组；store 不可读时投影缺席而非空数组。
5. **UI**：`session-message-flag.tsx`（新文件）承载 `useSessionMessageFlags`、
   `MessageFlagBadge`、`MessageFlagMenuItem`；用户行在有 `messageRef` 时显示
   「标为重要/取消重要」文字钮+「重要」徽标；assistant 回复在 ⋯ 菜单提供同名项。
   控件只在 `messageFlags` 投影存在（store 读成功）且该行有真实 ref 时渲染——
   无身份不等于未标记，未读 store 不渲染任何 flag 控件。
6. **登记面同步**（与 b26d5733 附件 adopt 同一先例）：
   - `route-authority-matrix.json`：denominator 80→81、新增矩阵行、90 method records；
   - `sage-route-authority.mjs`：EXPECTED_ROUTES=81、protected-effect 44→45、
     admitted 35→36、note 文案 40→41；
   - `route-authority-matrix.spec.ts`、`sage-route-authority.test.mjs`、
     `appservice-composition.spec.ts`、`authorization-assembly.spec.ts` 同步；
   - `protected-session-effects.spec.ts` thirdBatchCases +2、rawEffects spy +1；
   - 授权样例三件套：note JSON +2 grant（79→81）、ADR-0352 D2 与 note 散文计数订正
     （表内 58→60、非读取 60→62）、`trial-organization-policy.template.json` +2、
     `organization-policy.spec.ts` 与 `sage-policy-grant-reconcile.test.mjs` 基线同步。

### kickoff 四段计划卡（裁决：不实现，记 deviation）

侦察结论：`draft/create → draft/update → draft/prepare-confirm → draft/convert`
链路产出的是 `ActionConfirmationCard` 动作级确认凭证（Ticket 025），其字段是
任务回显+主责/工作区+取消/开始执行。QUICK_START_FIELDS 的 deliverable/
responsibility 是固定字符串，不是计划内容。**不存在**能产出「确认问题 /
任务说明 / 验收清单 / 能力缺口」四段的投影源——四段需要 kickoff-prepare 阶段的
计划生成能力（编排运行时或 LLM 计划投影），属新功能而非投影接线。
在真实投影落地前，开工卡维持现状（确认卡+真实工作区），不渲染四段占位。

### follow-up 建议 chips（裁决：不实现，记 deviation）

侦察结论：会话状态载荷、toolResults、reply 域均无 suggestions/follow-ups 投影；
`reply.actions` 在本回合未产出任何建议源。Figma 的后续建议 chips 需要
reply 级建议投影（生成侧能力），无源不渲染。

## Alternatives considered

- **assistant 行用回合号做 flag 键**（采用）：turn 是 A2 已验证的投影事实；
  备选方案是先发明 assistant messageId——违反「不虚构身份」原则，否决。
- **flag 存储并入 session-edits.json**：两域生命周期不同（edits 是版本链，
  flags 是布尔集），并入会让 edits schema 为无关字段让路；独立文件更诚实。
- **kickoff 四段用 draft 字段硬凑**：deliverable/responsibility 是固定值，
  硬套等于伪造计划内容，否决。

## Consequences

- 「标为重要」端到端真实可用：写→持久化→投影→徽标，跨重启保留，按 matter 隔离。
- assistant 回复的 flag 粒度是「整回合」而非「单条消息」——同一回合多条
  assistant 消息共享一个标记，这是当前身份模型的诚实边界；若未来投影出
  assistant messageRef，可平滑迁移键形。
- 路由/权威/授权三条登记链完整对齐；81 路由、60 表内 operation 成为新基线。
- kickoff 四段与 follow-up 建议仍为缺口，需各自的生成侧投影立项；
  在此之前 Figma 对应区块保持缺席（unavailable-first）。
- `/Applications/Sage.app` 仍为 0.1.3，不含本批及此前 C1/S1/S2/A1/A2 各批源码。
