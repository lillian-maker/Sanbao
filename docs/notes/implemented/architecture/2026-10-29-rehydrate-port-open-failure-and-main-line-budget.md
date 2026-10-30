---
title: Rehydrate 端口 openFailure 边界原因记录对齐与主进程入口行数收敛
doc_type: note
lifecycle: implemented
class: architecture
status: implemented
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# Rehydrate 端口 openFailure 边界原因记录对齐与主进程入口行数收敛

- 关联决策：[ADR-0426](../../../adr/ADR-0426.md)、[ADR-0424](../../../adr/ADR-0424.md)、[ADR-0392](../../../adr/ADR-0392.md)

## Problem

1. **`matter-rehydrate-port.ts` 缺少与 `session-prompt-attempt-store.ts` 对齐的 `openFailure()` 边界错误记录**：
   - [ADR-0424](../../../adr/ADR-0424.md) 在 `session-prompt-attempt-store.ts` 与 `matter-custody.ts` 补齐了 `BusinessMatterEventStoreError` 的具名原因记录，但同一事件库的第三个主进程端口 `apps/sage-shell/src/main/matter-rehydrate-port.ts` 在 `opened()`、`strictRehydrate()` 与 `resolveCurrent()` 仍使用裸 `catch { return undefined }`，未暴露 `openFailure()`。
2. **增量巡检守卫报告 `apps/sage-shell/src/main/app-service.ts` 与 `apps/sage-shell/src/main/index.ts` 超过 2000 行阈值（`oversized-touched`）**：
   - 随着 `ADR-0417` ~ `ADR-0424` 的门禁与端口补齐，`app-service.ts`（2014 行）与 `index.ts`（2040 行）略超 2000 行巡检阈值。

## Decision

1. **在 `matter-rehydrate-port.ts` 补齐 `openFailure()` 端口方法并记录三处捕获点的 `BusinessMatterEventStoreError`**：
   - `apps/sage-shell/src/main/matter-rehydrate-port.ts` 新增 `rehydrateStoreFailureOf(error)` 辅助函数与 `openFailure: () => string | undefined`，在 `opened()`、`strictRehydrate()` 与 `resolveCurrent()` 的 `catch (error)` 中统一记录 `storage-boundary-violation/non-canonical-root`、`storage-boundary-violation/unsafe-mode` 等脱敏边界码。
2. **收敛 `app-service.ts` 与 `index.ts` 行数至 2000 行以内并加测试钉死**：
   - 在不改变任何运行时逻辑与 `sage-route-authority` 源码锚点的前提下，精简 `apps/sage-shell/src/main/app-service.ts` 与 `apps/sage-shell/src/main/index.ts` 的冗余多行注释与导入分行，并在 `test/matter-rehydrate-port.spec.ts` 增加 `< 2000` 行预算断言。
3. **`publicMatterStoreFailure` 单源化与 Step 3 `strictRehydrate` / `provenReceipt` 边界拒绝码透传（D3）**：
   - `matter-rehydrate-port.ts` 导出 `publicMatterStoreFailure` 作为 `STORAGE_BOUNDARY_CODES` 与 `STORAGE_OPEN_CODES` 的唯一事实源（P-07），由 `matter-custody.ts` 直接复用。
   - `strictRehydrate` 与 `command-pipeline.ts` 第 3 步 `rehydrate` 在命中白名单存储错误时返回并映射 `MatterStoreFailureCode`（防止第 3 步先于第 9 步将边界错误吞为可重试的 `identity-unavailable`），`matter-custody.ts` 的 `provenReceipt` `load` 捕获分支同样映射 `publicStoreFailure(error)`（`sage-route-authority` 自测增至 `73/73`）。
4. **未记录会话与侧聊分支防伪造守卫及幂等复用（D4）**：
   - `session-channel.ts` 在 `unrecordedSessions.has(matterRef)` 成立时令 `read`、`stop` 与 `queueItem` 返回 `session-binding-outcome-unknown`，不再伪造 `no-session` / `stopped` / `queue-no-session`，并对 `ensureSessionOnce` 的重试写盘加 `try/catch`。
   - `side-chats.ts` 对 `session/fork` 后落盘失败或文件并发消失的记录保存在 `unrecordedForks`，重试 `create` 时直接复用已 fork 的 `childId` 而不二次调用 `session/fork`。
5. **扩展层 UTF-8 往返校验与设备密封器只读 `open()` / 随机独占临时写（D5）**：
   - `extensions.ts` 的 `readPluginsLayer` 按 `Buffer` 读取并执行 UTF-8 字节往返校验（对齐 ADR-0392 D1），非法 UTF-8 字节返回 `extensions-plugins-unreadable`。
   - `draft-store.ts` 的 `createDeviceSealer.open()` 使用只读 `readExistingKey()`，在 `.device-key` 缺席时保持零磁盘写入并返回 `undefined`；草案 `write()` 改用 `${path}.${randomUUID()}.tmp` + `flag: 'wx'` + `finally` 清理（对齐 TRT-2）。
6. **待继续队列随机独占写、策略文件 UTF-8 往返校验与工作区路径表形状/归档防撞（D6）**：
   - `pending-inputs.ts` 的 `write()` 改用 `${path}.${randomUUID()}.tmp` + `flag: 'wx'` + `finally` 清理（防止可预测 `.tmp` 符号链接跟随）。
   - `organization-policy.ts` 的 `loadOrganizationPolicy` 在 `JSON.parse` 前执行 UTF-8 字节往返校验（对齐 ADR-0392 D1）。
   - `matter-workspace-links.ts` 的 `readPaths` 对空键、空串或非字符串值抛出异常进入归档与 `workspace-paths-unreadable` 分支（禁止静默丢弃损坏条目导致下次写回覆盖），并在 `.corrupt-` 归档文件名后追加 `-${deps.nextId()}` 防止同刻不同损坏载荷触发 `EEXIST`。
7. **更正发送 `unknown` 保真、协作索引可选集合形状校验与发布包 UTF-8 往返校验（D7）**：
   - `action-items.ts` 的 `submitCorrection` 将 `unknown` 发送结果与发送异常映射为 `{ state: 'pending-application', reason: 'unobserved' }`，不再压平为 `refused`（对齐 ADR-0392 D4）。
   - `collaboration-store.ts` 的 `readIndexFile` 在 `discussions` / `workItems` 键存在但非数组或集合内含非对象元素时返回 `collaboration-store-unavailable`（禁止静默折叠为 `[]` 后在下次写入时覆盖）。
   - `publication-bundle.ts` 的 `readJsonFile` 在 `JSON.parse` 前执行 UTF-8 字节往返校验。
8. **`callBridgeAnswer` 统一捕获文件读链 `BridgeCallError` 并映射具名拒绝码（D8）**：
   - `workspace-files.ts` 导出 `callBridgeAnswer` 捕获 `callBridge` 抛出的 `BridgeCallError` 并提取 `error.code` 返回 `{ ok: false, code }`（对齐 `artifact-preview.ts` 的 ADR-0403），由 `workspace-files.ts`、`run-logs.ts` 与 `edit-drafts.ts` 共用，使 `source-not-readable`、`source-unreadable` 等具名拒绝码在真实桥接抛错时可达。
9. **产物观察逐条 `stat` 与主/侧聊 `session/page` 对账循环的 `BridgeCallError` 容错（D9）**：
   - `artifacts.ts` 的 `observe()` 对逐条线索的 `workspaceFiles/stat` 改用 `callBridgeAnswer`，单条线索抛 `BridgeCallError` 时按 `stat.code` 标为 `absent`、跳过目录或记为 `unconfirmed`，继续确认剩余线索。
   - `session-channel.ts` 与 `side-chats.ts` 在 `session/page` 补读对账分支捕获 `BridgeCallError`，在 `session/follow` 流中断后补读失败时保留降级读状态与具名 `code`，不抛未捕获异常。

## Alternatives considered

1. **保持 `matter-rehydrate-port.ts` 裸 `catch`**：
   - 拒绝。同一 `BusinessMatterEventStore` 的三个主进程端口（`matter-custody.ts`、`session-prompt-attempt-store.ts`、`matter-rehydrate-port.ts`）应具备一致的边界错误可观测性。
2. **拆分 `app-service.ts` 与 `index.ts` 的核心函数到新文件**：
   - 拒绝。`scripts/gates/sage-route-authority.mjs` 对两个文件内的函数体与属性块做精确源码锚点检查，移动函数会破坏门禁契约；收敛冗余注释与导入即可消除超限且保持门禁零漂移。

## Consequences

- `MatterRehydratePort` 在首次打开或运行期 `load` 触发 `storage-boundary-violation` 时，通过 `openFailure()` 保留精确的脱敏边界码。
- `app-service.ts` 与 `index.ts` 均收敛至 2000 行以内，消除增量巡检 `oversized-touched` 告警，且与并行进行的矩阵证据修复会话保持零文件冲突。
