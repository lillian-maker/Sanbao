---
title: 会话创建窗口内绑定表消失防护与设计判者备份冲突锁
doc_type: architecture
module: sage-shell
topic: bindings-vanished-guard-and-judge-backup-lock
status: stable
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# 会话创建窗口内绑定表消失防护与设计判者备份冲突锁

对应决策：[ADR-0415](../../../adr/ADR-0415.md)。

## Problem

1. **[ADR-0392](../../../adr/ADR-0392.md) 登记的遗留项：`create` 期间外部删除绑定表与并发落盘覆盖**（`apps/sage-shell/src/main/session-channel.ts:720-743`、`:804-830`）：
   - `ensureSessionOnce` 在调用异步 `await callBridge('session/create', ...)` 之前调用一次 `readBindings()`，在 `session/create` 返回之后再通过 `writeBinding(matterRef, sessionId)` 调用一次 `readBindings()`。
   - 若 `bindings.json` 在第一次读取时存在（含其他事项的既有绑定），而在 `await callBridge('session/create')` 窗口内被外部删除（第二次读取返回 `ENOENT` → `state: 'absent'`），原 `writeBinding` 会将 `absent` 视为 `{}` 并写入仅含当前事项的单行表，使原本应被发现的外部删除演变为用单条记录覆盖路径。
   - 若在 `await callBridge('session/create')` 窗口内已有另一个写入者为同一 `matterRef` 写入了绑定，`writeBinding` 原先会用后返回的 `sessionId` 覆盖已落盘的绑定。
2. **[ADR-0395](../../../adr/ADR-0395.md) 登记的遗留项：判者变异探针未防 `.judge-bak` 重入/残留覆盖**（`scripts/design-loop/verify_ticket.mjs:322-339`）：
   - `verify_ticket.mjs` 在对目标源文件注入突变前，直接调用 `fs.writeFileSync(backup, original)` 写 `${target}.judge-bak`。
   - 若另一个判者进程正在并发突变同一文件，或上一次判者异常退出留下了含真实源码的 `.judge-bak` 与处于突变态的 `target`，无条件 `writeFileSync(backup, original)` 会把突变态代码写进 `.judge-bak`，永久抹掉原始源码。

## Decision

1. **D1 · `writeBinding` 校验 `requireExistingFile` 并优先采纳窗口内已落盘的同事项绑定**：
   - `readBindings()` 保留 `hadFile: boolean`（`read.state === 'read'` 为 `true`，`absent` 为 `false`）。
   - `ensureSessionOnce` 将首读的 `read.hadFile` 作为 `requireExistingFile` 传给 `writeBinding`：若首读时文件存在而写回前文件消失（`!result.hadFile`），返回 `session-bindings-unreadable`，将新 `sessionId` 暂存进 `unrecordedSessionIds` 并回答 `session-binding-outcome-unknown`，不在消失路径上新建单条目文件。
   - 若写回前重读发现 `result.bindings[matterRef]` 已存在，直接采纳该已落盘 `sessionId`（`{ ok: true, bindings: result.bindings, sessionId: existing }`），不覆盖既有绑定。
2. **D2 · `verify_ticket.mjs` 在 `.judge-bak` 已存在时拒绝执行突变**：
   - 突变前检查 `if (fs.existsSync(backup))`；若已存在，记录失败项 `备份文件 .judge-bak 已存在（并发判者或上次未还原），拒绝覆盖源文件` 并跳过本次写盘，保护备份与源文件不被二次覆盖。

## Alternatives considered

- **在 `session/create` 前后不重读磁盘，直接用第一次读取的 `read.bindings` 写回**：否决。不重读会丢失 `await` 窗口内其他事项新增的绑定，且在文件被删除后重新把旧快照写回磁盘。
- **在 `verify_ticket.mjs` 中发现 `.judge-bak` 时自动将其还原到 `target`**：否决。若另一个判者进程正处于运行中，自动还原会破坏对方正在跑的突变探针；拒绝并显式报错是最安全的 fail-closed 行为。

## Consequences

- 闭合 `ADR-0392` 的「`create` 期间外部删除绑定表」与跨进程同事项落盘冲突。
- 闭合 `ADR-0395` 的 `.judge-bak` 并发/残留备份覆盖风险（`verify_ticket.test.mjs` 50/50 通过）。
