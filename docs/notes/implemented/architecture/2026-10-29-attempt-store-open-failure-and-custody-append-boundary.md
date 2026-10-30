---
title: Attempt 存储 openFailure 全链路消费接线与 Custody Append 边界错误透传
doc_type: note
lifecycle: implemented
class: architecture
status: implemented
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# Attempt 存储 openFailure 全链路消费接线与 Custody Append 边界错误透传

- 关联决策：[ADR-0424](../../../adr/ADR-0424.md)、[ADR-0390](../../../adr/ADR-0390.md)、[ADR-0392](../../../adr/ADR-0392.md)

## Problem

1. **`session-prompt-attempt-store.ts` 的 `openFailure()` 写了但从没被任何调用方读取（P-04），且 `load` / `readRevisionDigest` 裸 `catch` 吞掉边界错误（`2026-10-18-storage-boundary-reachability-on-create.md:59-60, 179-180`）**：
   - 提交 `1bbf6c55`（[ADR-0392](../../../adr/ADR-0392.md)）在 `apps/sage-shell/src/main/session-prompt-attempt-store.ts` 新增了 `openFailure: () => openFailure` 并在 `opened()` 捕获 `matterStoreFailureOf(error)`，同时在 `protected-effect-admission.ts` 转发了 `persistenceStep.code`。
   - 但全仓 grep `openFailure` 显示 `apps/sage-shell/src/` 没有任何消费者调用 `attempts.openFailure()`：`session-prompt-persistence.ts` 与 `session-prompt-prepare.ts` 在 `strictRehydrate` / `revisionDigest` / `readMatter` / `appendAttempt` / `appendRevision` 失败时仍固定返回无 `code` 的 `{ state: 'unavailable' }` 或 `FAILURE_CODES.unavailable`。
   - 此外，`session-prompt-attempt-store.ts` 的 `readMatter`、`strictRehydrate` 与 `revisionDigest` 仍使用裸 `catch { return undefined }`，当已打开的数据库在 `load` 或 `readRevisionDigest` 的 `assertStorageBoundary()` 抛出 `BusinessMatterEventStoreError`（如 `storage-boundary-violation`）时，错误原因未被记录到 `openFailure`。

2. **`matter-custody.ts` 在数据库已打开后的 `append` 阶段仍用裸 `catch` 吞掉边界错误（`2026-10-18-storage-boundary-reachability-on-create.md:88-95`）**：
   - [ADR-0390](../../../adr/ADR-0390.md) 在 `matter-custody.ts` 的 `opened()` 中接入了 `publicStoreFailure(error)`，但 `createMatter` 内 `database.append(...)` 的 `catch` 块仍为裸 `catch { return undefined }`。
   - 若 `store` 在首次创建时成功打开并缓存，此后数据根权限或路径边界发生变化（例如目录权限变为 `0755`），第二次 `createMatter` 在 `database.append` 内触发 `assertStorageBoundary()` 抛错，被裸 `catch` 吞为 `undefined` 并映射成可重试的 `persistence-unavailable`。

## Decision

1. **在 `session-prompt-attempt-store.ts` 全方法记录 `matterStoreFailureOf(error)`，并在 `session-prompt-persistence.ts` 与 `session-prompt-prepare.ts` 消费 `openFailure()`**：
   - `apps/sage-shell/src/main/session-prompt-attempt-store.ts` 导出 `matterStoreFailureOf`，并在 `opened`、`readMatter`、`strictRehydrate` 与 `revisionDigest` 的 `catch (error)` 中统一记录 `openFailure = matterStoreFailureOf(error) ?? openFailure`。
   - `apps/sage-shell/src/main/session-prompt-persistence.ts` 新增 `storeUnavailable(options.attempts, error)`，在 `reverified` 返回 `unavailable`、`appendAttempt` 抛错或返回 `blocked` 时携带 `matterStoreFailureOf(error) ?? attempts.openFailure?.()`。
   - `apps/sage-shell/src/main/session-prompt-prepare.ts` 在 `readMatter` 返回 `undefined` 以及 `appendRevision` 抛错或返回 `blocked` 时，优先返回 `matterStoreFailureOf(error) ?? options.attempts.openFailure?.()`。

2. **在 `matter-custody.ts` 的 `database.append` 阶段接入 `publicStoreFailure(error)`**：
   - `apps/sage-shell/src/main/matter-custody.ts` 的 `database.append` `catch (error)` 块调用 `publicStoreFailure(error)`，命中白名单时返回 `{ denied: code }`（不可重试的具名边界码），未命中时保持返回 `undefined`。

3. **在第 6 步 `session-prompt-compatibility.ts` 与 `main/index.ts` 的 `revisionDigestFor` 保留并透传存储边界错误（D3）**：
   - 十步受保护准入链中，第 6 步 `compatibility` 先于第 9 步 `persistence` 调用 `options.revisionDigest`；`main/index.ts` 的 `revisionDigestFor` 缓存并重抛 `openBusinessMatterEventStore` 抛出的异常，`session-prompt-compatibility.ts` 用 `try/catch (error)` 包裹 `options.revisionDigest(...)` 并通过 `matterStoreFailureOf(error)` 返回 `{ state: 'unavailable', code }`，防止异常被 `checkStep` 裸 `catch` 压平为通用 `protected-effect-unavailable`。

4. **门禁与测试锁死**：
   - `scripts/gates/sage-route-authority.mjs` 与 `scripts/gates/sage-route-authority.test.mjs` 新增源码契约断言与反向突变自测（`72/72` 通过）。
   - `test/matter-custody.spec.ts`、`test/session-prompt-compatibility.spec.ts`、`test/session-prompt-persistence.spec.ts` 与 `test/session-prompt-prepare.spec.ts` 新增边界错误透传单测（`42/42` 通过）。

## Alternatives considered

1. **在每次操作前关闭并重开 `BusinessMatterEventStore`**：
   - 拒绝。`database.load`、`database.readRevisionDigest` 与 `database.append` 内部已在每次调用时执行 `this.assertStorageBoundary()`，只需在 `catch` 处保留其抛出的 `BusinessMatterEventStoreError` 即可，无需承担每次重开 SQLite 的开销。
2. **仅保留 `openFailure()` 端口而不接线调用方**：
   - 拒绝。无调用方的端口是典型的 P-04（「写了但从没跑到」），具名边界原因永远无法到达路由响应。

## Consequences

- `session.prepare` 与 `session.send`（第 9 步 `persistence`）在事件库打开失败或运行期触发 `storage-boundary-violation` 时，具名原因（如 `storage-boundary-violation/non-canonical-root`）可穿透到准入结果。
- `createMatter` 在已打开的事件库上遇到运行期边界违规时，同样返回具名 `matter-store-*` 拒绝码且 `retryable: false`。
