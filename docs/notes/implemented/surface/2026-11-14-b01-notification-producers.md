---
title: TODO-B01 通知生产者接入——回合 adjudicated、审批等待、澄清等待
doc_type: other
module: notifications
topic: b01-producers
status: implemented
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

# TODO-B01 通知生产者接入

## Problem

TODO-B01 的持久化账本、未读计数、四过滤与投递通道在 ADR-0466/0467 批次已建成（`notification-store.ts` 密封账本、`notification-delivery.ts` 矩阵+DND、`notification-runtime.ts` Electron 推送与 dock badge）。当时唯一接入的生产者是 `billing-generate`；`needsAction`/`taskDone` 类别没有任何真实事件源，通知中心只会在账单生成时产生记录。

## Decision

在三个**已有真实权威源**上各加一个一次性观察点，全部经 `notificationDelivery.deliver` 走既有矩阵（inApp/push × DND × badge），不新增存储、不新增路由、不虚构事件：

1. **taskDone / needsAction（回合终态）**：`session-turn-close.ts` 新增 `onAdjudicated` 选项，仅在领域事件 `appended`（非 `replayed`）后触发，携带 `{matterRef, endKind, goal, attemptId}`。`index.ts` 映射：`completed`→`taskDone`「回复已完成」；`error`/`max-tokens`/`interrupted`→`needsAction`（失败需用户处理，且 needsAction 按矩阵设计穿透 DND）；`aborted`（用户自己停止）不通知。投递先于 `notificationRuntime` 创建，故用惰性引用 `deliverTurnAdjudicated` 在 462 行后赋值。
2. **needsAction（审批等待）**：`approvals.ts` 新增 `onNewPending` 选项。在 `read()` 内、`state.lastPending` 更新前，用「本次 boundCards − 上次 lastPending − 已结算 receipts」检测新等待。relay pending 列表即权威源——表是 poll 读到的真实等待，不是合成事件。同卡跨 poll 不重复触发；已答卡不触发。
3. **needsAction（澄清等待）**：`clarifications.ts` 同构接入 `onNewPending`（`{matterRef, requestId, question}`，取首问文本）。

`index.ts` 中：`clarifications`（532 行）与 `createSessionSatellitesWiring`（577 行）的 `onApprovalPending` 均在 `notificationDelivery` 创建之后，直接引用；通知文案只用 relay/领域真实字段（toolName、reason、question、matter goal），截断 200 字符。

## Alternatives considered

- **轮询 diff 检测 turn/end**：否决——session fold 会合成 interrupted closer，diff 信号不可信；turn-close 的领域 append 才是一次性裁决事件。
- **为 approvals/clarifications 建独立推送通道**：否决——relay 只提供 pull 读，`/.sage/state` 每次 poll 已对 scoped matter 调 `sessionApprovals`/`sessionClarifications`（composition.ts:957/960），在 store 的权威 diff 点挂观察是最小真实接入。
- **mention 类别**：无 @提及系统存在，不接入——诚实缺位。
- **email 通道**：无 SMTP 适配器，偏好只存不投（既有设计，不变）。

## Consequences

- 通知中心现在有四个真实生产者：billing-generate（既有）、回合完成/失败/中断、审批等待、澄清等待。
- 每类通知仍受用户矩阵控制：默认 inApp 开、push 关（ADR-0466 语义不变）；needsAction 穿透 DND。
- 观察点均为可选依赖，测试与无通知环境零行为变化；observer 抛错被吞，不破坏裁决/读取。
- 已知边界：审批/澄清检测只覆盖 `/.sage/state` poll 到的 scoped matter；后台 matter 的等待在切换前不产生通知（relay 本就按 session 绑定，pending 等待只活在活跃会话上）。
- `replayed` 裁决不重发通知——进程在 append 与通知之间崩溃时该次通知丢失，领域事件仍在（通知是尽力而为的 UX，账本是事实）。

## Verification

- `tsc --noEmit`：0 错。
- 聚焦测试 `session-turn-close`/`approvals`/`clarifications`/`notification-delivery`：55/55 通过（新增 4 例：onAdjudicated 单次触发+goal、observer 抛错不破坏 close、approvals/clarifications 新等待单次触发）。
- `pnpm -C apps/sage-shell test`：291 文件 / 3309 通过 / 1 跳过 / 0 失败。
- `pnpm run gate`（quick）：59/59 通过。
