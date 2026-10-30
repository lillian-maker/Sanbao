---
title: 发送准入通道状态具名拒绝码全链路透传与 Note 结构事实门禁接线
doc_type: note
lifecycle: implemented
class: architecture
status: implemented
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# 发送准入通道状态具名拒绝码全链路透传与 Note 结构事实门禁接线

- 关联决策：[ADR-0423](../../../adr/ADR-0423.md)、[ADR-0392](../../../adr/ADR-0392.md)、[ADR-0357](../../../adr/ADR-0357.md)

## Problem

1. **`main/index.ts` 的 `readSendState` 在 `status.state === 'unavailable'` 时提前返回 `undefined`，吞掉 `session-bindings-unreadable`（P-20 / P-04）**：
   - [ADR-0392](../../../adr/ADR-0392.md) D5 为 `SessionSendState` 与 `session-prompt-persistence.ts` 的 `notIdle()` 增加了 `code: status.code` 转发，但 `apps/sage-shell/src/main/index.ts:258` 仍保留了 `if (status.state !== 'read' && status.state !== 'no-session') return undefined`。
   - 当 `bindings.json` 损坏（`sessionChannel.read` 返回 `state: 'unavailable', code: 'session-bindings-unreadable'`）时，`readSendState` 在第 258 行直接返回 `undefined`，使第 267 行的 `code: status.code` 在 `unavailable` 分支上永不可达。

2. **`isIdleFirstSend` 未拦截 `pending-store-*` 不可读码，且第 10 步 `dispatch` 将具名码覆盖为 `session-send-not-idle`**：
   - 当待继续存储文件（`.pending`）损坏不可读时，`sessionChannel.read` 返回 `state: 'no-session'` 或 `'read'`，附带 `code: 'pending-store-auth-failed'`（或其它 `pending-store-*`）以及惰性默认值 `paused: false, pending: []`。
   - `session-prompt-dispatch.ts` 的 `isIdleFirstSend` 未检查 `status.code` 是否为 `pending-store-*`，把惰性默认值当成空闲未暂停放行，导致第 9 步 `persist` 在 `.pending` 不可读时仍向事件库写入 `attempt-started`。
   - 此外，第 10 步 `session-prompt-dispatch.ts` 在 `!isIdleFirstSend(sendState)` 时固定调用 `failSendForRequest('session-send-not-idle')`，丢弃了 `sendState.code`。

3. **`scripts/check-note-facts.mjs` 未接入日常门禁执行链（`2026-10-18-note-numeric-drift.md` P1-T42）**：
   - `scripts/check-note-facts.mjs` 与三份试点 Note 的 `<!-- sage-facts -->` 块已就位，但未在 `pnpm run gate` 必跑的测试套件中调用 `validateNotes`。

## Decision

1. **打通 `readSendState` → `isIdleFirstSend` → Step 9 / Step 10 的具名拒绝码全链路**：
   - 移除 `apps/sage-shell/src/main/index.ts` 中 `readSendState` 的 `if (status.state !== 'read' && status.state !== 'no-session') return undefined` 早退分支，使 `unavailable` 状态及其 `status.code`（如 `session-bindings-unreadable`）如实进入 `SessionSendState`。
   - `apps/sage-shell/src/main/session-prompt-dispatch.ts` 的 `isIdleFirstSend(status)` 新增前置守卫：`if (typeof status?.code === 'string' && status.code.startsWith('pending-store-')) return false`，确保待继续存储不可读时在第 9 步零写拦截并返回该具名 `pending-store-*` 码。
   - 第 10 步 `session-prompt-dispatch.ts` 在 `!isIdleFirstSend(sendState)` 且非 `steer` 模式时，优先使用 `sendState.code` 调用 `failSendForRequest(nonIdleCode)`。
   - `scripts/gates/sage-route-authority.mjs` 与 `scripts/gates/sage-route-authority.test.mjs` 新增源码契约断言与 3 项反向突变自测（`70/70` 通过）。

2. **将 `validateNotes`（`scripts/check-note-facts.mjs`）接入 `test/app-service-wiring.spec.ts`**：
   - 在 `apps/sage-shell/test/app-service-wiring.spec.ts` 新增用例，对 `docs/notes` 运行 `validateNotes(notesDir)`，断言 `blocks >= 3` 且 `mismatches` 为空，使 `sage-facts` 校验随 `sage-shell-quality` 在每次 `pnpm run gate` 中自动执行。

## Alternatives considered

1. **仅在单元测试中 mock `readSendState`**：
   - 拒绝。此前 `session-prompt-persistence.spec.ts` 正是因为只测了 mock 的 `readSendState`，才漏掉了 `main/index.ts:258` 早退丢弃 `status.code` 的真实缺陷（P-20）。
2. **在 `session-channel.ts` 中当 `.pending` 不可读时把 `paused` 设为 `true`**：
   - 拒绝。`paused: true` 是另一个业务事实（界面会显示「已暂停」），而真实事实是「待继续文件损坏不可读」；用 `status.code` 判别能保持事实语义准确。

## Consequences

- `bindings.json` 或 `.pending` 损坏时，`/.sage/session/send` 在第 9 步 `persistence` 零写拒绝并原样返回 `session-bindings-unreadable` 或 `pending-store-*`；若在第 9 步与第 10 步之间损坏，第 10 步同样以该具名码收口 `Attempt`。
- `docs/notes` 中的 `sage-facts` 块在每次 `pnpm run gate` 中自动复算核验。
