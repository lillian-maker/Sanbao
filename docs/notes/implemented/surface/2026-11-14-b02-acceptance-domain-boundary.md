---
title: B02 验收领域边界核销——设备本地验收账本与 BusinessMatter 正式回执保持分层
doc_type: other
module: sage-shell
topic: acceptance-domain-boundary
status: implemented
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

## Problem

TODO-B02 票面要求「验收领域事件（通过锁版本 / 退回必填原因）」。核查发现该能力已由 R5 在 `ad781c58`（MECE 收敛第 2 批，ADR-0442）完整交付：`acceptance-store.ts`（密封 `acceptance/decisions.v1`）→ `POST /.sage/acceptance/decide` → `DeliveryAcceptanceCard` 双动作。决策记录见 [MECE 批次 2 Note](2026-11-08-mece-cleanup-batch-2.md) R5-D1。

遗留一个架构问题需要裁决：验收决定是否必须同时写入 `BusinessMatter` 形式事件流（`decision-recorded` / `receipt-recorded`）？两套语义若不澄清，会出现「同一事项两处验收事实」的漂移风险。

## Decision

**验收账本保持设备本地单层，不桥接 BusinessMatter 事件流。** 三条理由：

1. **语义不同构**。`recordDecision` 只允许 `clarification` 阶段、由 `actionPolicies.requiresDecision` 门控的执行前批准（approved/rejected + actionScope + 角色）；`recordReceipt` 要求 matter 处于 `artifact-receipt` 阶段、存在经 `recordArtifact` 登记的正式 artifact、至少一条 evidenceRef、actor 与 `responsibleParty.roleRef` 结构匹配。验收卡操作的是**会话观测到的产物候选**（`DesktopArtifactCard.artifactId`），不走正式 artifact 登记链——三个前提都不满足。
2. **标识不同层**。验收卡的 `artifactVersion` 是会话 artifact id，不是 `ArtifactProjection.artifactId`；勉强写入会让回执指向一个领域里不存在的 artifact。
3. **职责不同**。验收账本回答「用户是否接受本轮交付物」（UI/应用层事实，契约注明 "acceptance dispatches nothing and approves no action"）；正式回执回答「正式交付物是否满足事项验收标准并有证据」。会话产出物未必是正式交付物。

**本批补齐的缺口**：store 级不变量比 route 级更严（route 解析器先拒，store 重复规则防未来旁路），此前只有经路由的用例。新增 `test/acceptance-store.spec.ts` 6 条：

- accepted+lock 落账且可重读；
- `returned` 空白原因直调 `decide` → `acceptance-reason-required`；
- `lock` 不带 accepted+version → `acceptance-invalid`（returned 带 lock、accepted 无 version 两种）；
- 锁后同事项拒新决定、异事项不受影响；
- 账本不可解密/损坏 → `unavailable`（snapshot 与 decide 同答，绝不回空账本）；
- 账本超 256 KiB 读取上限 → `unavailable`。

## Alternatives considered

- **验收决定桥接 `recordReceipt`**：matter 多数不在 `artifact-receipt` 阶段，session artifact 无 evidenceRefs/角色绑定——要写只能伪造阶段迁移或放宽领域不变量，否决。
- **新增 `acceptance-recorded` 领域事件类型**：会话产物候选不是正式 artifact，事件流里登记它等于给非正式事实发正式凭证；且 B4 时期「无写入路由不渲染按钮」的克制原则仍适用于领域层——没有真实投影源不发明事件，否决。
- **维持现状不补测试**：store 的防御性拒绝（reason-required/invalid/locked）此前无直接覆盖，注释明示「route 拒过不等于 store 拒过」——否决。

## Consequences

- TODO-B02 核销：功能链早已交付，本批补 store 级测试并把领域边界写成显式决策，防止后续把两套验收语义混为一谈。
- B4 Note（2026-11-06）「不渲染通过/退回按钮」的决定被 R5 正式取代——当时无写入路由故不渲染，R5 补上路由后按钮成为真实动作；历史 Note 不改写，取代关系记录于此与 MECE 批次 2 Note。
- 正式交付物的验收仍走 BusinessMatter `artifact-recorded` → `receipt-recorded` 链；会话产物候选的验收走设备本地账本。两者键空间不同（session artifactId vs formal artifactId），不会互相覆盖。
- 已知边界：验收账本是设备本地事实，不进事项事件溯源；如未来需要「验收决定进正式审计流」，应先解决 session artifact → formal artifact 的映射，而不是绕过 `recordReceipt` 前提。
