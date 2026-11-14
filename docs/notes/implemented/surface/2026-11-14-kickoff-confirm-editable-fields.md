---
title: kickoff 确认卡交付物/责任方改可编辑——固定占位变用户声明，编辑走重指纹链
doc_type: other
module: sage-shell
topic: quick-start-kickoff
status: implemented
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

## Problem

TODO 评估项「kickoff 四段规划卡」：Figma 帧 04/节点 713:2 要求开工确认卡承载计划内容（目标/范围/交付物/约束/验收清单/能力缺口/执行计划）。现状 `quick-start.ts` 把 `deliverable:'会话产出'`、`responsibility:'Sage 助手（自动）'` 两个**固定值**写进 draft 并经 `draft/convert` 落成事项持久事实（`payload.deliverable`/`responsibleParty`）——固定占位冒充规格是残余不诚实；其余五段无生成侧投影源，已记 deviation。

## Decision

**本批只做可诚实落地的两段**：确认卡上「交付物」「责任方」改为可编辑输入（预填原固定默认值），用户键入的值即事项真实记录的 `deliverable`/`responsibleParty`。

**编辑的指纹语义**：确认卡按 intent 指纹签发（composition.ts:1274「a field change in between is a fingerprint change, not a silent swap」）。因此 `startQuickMatter` 在收到覆盖值时必须走 `draft/update` → `draft/prepare-confirm`（新 confirmationId）→ `draft/convert`（用新卡）——旧卡描述的是旧字段，不得静默覆盖新值。未编辑时零额外调用，链路与之前完全一致。

**空值**：页面在开始前 trim 校验，交付物/责任方为空则拒绝并提示（draft `isComplete` 本就要求三字段非空）。

## Alternatives considered

- **prepare 链加模型调用生成完整七段计划**：真实但属新后端能力（事项创建前的模型调用：成本/延迟/凭据依赖/失败态），立项项——七段其余部分继续 deviation。
- **确定性规则生成计划**：无事实源即虚构，否决。
- **编辑入口放事项创建后**：晚于指纹签发，语义更差，否决。

## Consequences

- 开工确认卡两段从「固定占位」变「用户声明」：默认值仍在（零摩擦），改与不改都真实。
- deviation 收窄：范围/约束/验收清单/能力缺口/执行计划五段仍待 kickoff-prepare 计划生成立项。
- `QuickStartView` confirm 变体新增 `deliverable`/`responsibility`/两个 onChange；`startQuickMatter` 新增可选第四参 `fieldOverrides`。
