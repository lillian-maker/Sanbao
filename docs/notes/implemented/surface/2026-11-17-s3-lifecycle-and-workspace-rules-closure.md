---
title: S3 任务生命周期闭环——成果验收状态机、工作区规则注入、通知同步与归档恢复
doc_type: architecture
module: sage-shell
topic: shell-uiux-overhaul-s3
status: stable
created: 2026-11-17
updated: 2026-11-17
owner: self
source: human+ai
---

# S3 任务生命周期闭环（ADR-0491 D18）

- 日期：2026-11-17
- 状态：已实现
- 决策记录：[ADR-0491](../../../adr/ADR-0491.md) D18
- 计划：[Sage 产品壳与桌面端 UI/UX 深度改良](../../../plans/2026-11-15-sage-shell-uiux-overhaul-plan.md)

## Problem

Dimension 3 深度审计发现了任务生命周期中的四处跨层断路：

1. **成果验收状态机死循环与 `DeliveryAcceptanceCard` 失忆**：`main/index.ts:639` 在装配 `matterList` 时将 `acceptanceCandidateCount` 硬编码为 `(matterRef) => artifacts.cardsFor(matterRef).length`，完全未读取 `acceptance` 账本（`$SAGE_ROOT/acceptance/decisions.v1`），导致用户点击「验收通过」锁定版本后，事项永远停留在「成果（待验收）」分区；且 `page.tsx` 未把 `state.acceptance` 传入 `DesktopSessionView` 和 `DeliveryAcceptanceCard`，刷新或切页后卡片丢失「已验收锁定」状态。
2. **工作区规则「只存不用」且活动会话下无法点击切换工作区编辑外观**：用户在工作区页保存的 `workspace-rules/rules.json` 从未被 `commerce-session-bridge.ts` 读取注入会话上下文；当 `activeContext.state === 'active'` 时，工作区列表行失去 `onClick`，无法点击第 2 个工作区修改图标、颜色与描述。
3. **通知中心标记已读后顶栏铃铛红点不减且「通知设置」深链错位**：`NotificationCenterPage` 完成 `mark-read` / `mark-all-read` / `decideTicket` 后未触发 `page.tsx` 的 `refreshNow`，且点击「通知设置」未传 `'notifications'` 导致跳到「外观与显示」面板。
4. **「全部任务」页已归档行无恢复入口，搜索会话命中无法直达唯一匹配事项**：`AllTasksPage` 对 `lifecycle === 'archived'` 的行仅显示灰字「已归档，不可进入」而无行内恢复按钮；搜索会话命中点击恒只弹提示而不打开匹配事项。

## Decision

1. **闭合成果验收状态机与持久态投影**（`main/acceptance-wiring.ts`, `main/index.ts`, `delivery-acceptance-card.tsx`, `session-view.tsx`, `page.tsx`）：在 `createAcceptanceWiring` 新增 `pendingCandidateCount(matterRef, rawCount)`——当该事项在 `acceptance` 账本已存在 `locks` 或最新一条 `decisions` 为 `accepted` 时，待验收候选数归零；`page.tsx` 将 `state.acceptance` 与 `onAcceptanceChanged={refreshNow}` 传入 `DesktopSessionView` 与 `DeliveryAcceptanceCard`，卡片在挂载与刷新后持久反映锁定与决定状态。
2. **打通工作区规则注入会话上下文与工作区行常驻可选**（`commerce-session-bridge.ts`, `session-message-items.tsx`, `workspace-and-matter-pages.tsx`）：`resolveEffectiveContext` 读取 `readWorkspaceRules(paths.root)` 的 `active` 规则（最多 5 条）生成 `【工作区规则 标题：正文】` 注入 `allMetaLines`，并在 `stripInjectedUserContext` 中剥离显示；`WorkspacePage` 工作区列表行在任何 `activeContext` 状态下均支持点击调用 `selectWorkspaceInfo(entry)` 编辑图标、颜色与描述。
3. **修复通知中心未读同步与设置深链**（`notification-center-page.tsx`, `page.tsx`）：标记已读、全部已读与工单决策成功后调用 `onRefresh?.()` 实时更新顶栏未读角标；「通知设置」按钮改为 `navigate('账号与设置', 'notifications')`。
4. **补齐「全部任务」行内归档恢复与搜索会话直达**（`all-tasks-page.tsx`, `monitor-and-search-pages.tsx`, `page.tsx`）：在 `AllTasksPage` 的已归档行提供「恢复」按钮（调用 `restoreDesktopMatter` 并刷新）；当搜索结果中存在唯一匹配事项时，点击会话命中直接调用 `onOpenMatter` 进入该事项会话。

## Alternatives considered

- **在 `DeliveryAcceptanceCard` 内部自行 `fetch('/.sage/state')`**：否决。`page.tsx` 已经持有最新的 `state.acceptance` 投影，直接下传即可保持单一数据源（P-07）。
- **在 `main/index.ts` 内联写 `acceptance.snapshot()` 过滤**：否决。`main/index.ts` 行数受 1680 行门禁约束，放在 `acceptance-wiring.ts` 的 `pendingCandidateCount` 中既保持高内聚又零增 `index.ts` 行数。

## Consequences

- 用户点击「验收通过」后，卡片立即锁定并触发 `refreshNow`，事项自动退出「成果（待验收）」分区，侧栏与成果页计数实时扣减。
- 工作区规则在会话发送时真实注入上下文并记录 `rule:WR-XXXX` 来源。
- 全部 57 个 `product-app` 测试文件（674 项测试）与后端验收/规则测试全绿通过。
