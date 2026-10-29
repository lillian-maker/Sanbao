---
title: 会话队列更新传入准入事项上下文与主进程受控工作区根收敛
doc_type: security
module: sage-shell
topic: queue-matter-context-and-trusted-workspace-root
status: stable
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# 会话队列更新传入准入事项上下文与主进程受控工作区根收敛

对应决策：[ADR-0418](../../../adr/ADR-0418.md)。

## Problem

1. **`/.sage/session/queue` 的 `scopedMatterRef()` 错位导致队列编辑/移除恒落 `outcome-unknown`**（`apps/sage-shell/src/main/index.ts:1030-1035`、`apps/sage-shell/src/main/session-prompt-dispatch.ts:89-92`、`:397-406`，登记于 [路由可达性审计](../../proposed/architecture/2026-10-18-route-reachability-in-fresh-trial-root.md)）：
   - `session.queue.edit` 与 `session.queue.remove` 是受保护副作用操作（走 `admitSessionCoreProtectedEffect` 而非投影读 `admitProjectionRead`），执行时 `projectionReadScope.current()` 恒为 `undefined`。
   - `session-prompt-dispatch.ts` 对 `pendingUpdate` 传入了第 2 参数 `context.matterRef`，但对 `queueItemUpdate` 只传了 `request`；`main/index.ts:1031` 的 `queueItemUpdate` 因此调用 `scopedMatterRef()`，必抛 `Error('sage shell: projection read ran without an admitted matter scope')`，被 `session-prompt-dispatch.ts:404` 捕获并转为 `outcome-unknown` 及持久化 `dispatch-unknown` 标记。
2. **主进程装配层潜伏的 `workspaceRoot` 直传与空 `cwd` 回退**（`apps/sage-shell/src/main/index.ts:682`、`:712`、`:813-820`、`:1250`，登记于 [路由可达性审计](../../proposed/architecture/2026-10-18-route-reachability-in-fresh-trial-root.md)）：
   - `attachments` 的 `ensureSession`、`sessionEdits` 的 `send` 与 `actionItems` 的 `send` 直接将调用方传入的 `workspaceRoot` 转发给 `sessionChannel.ensureSession` / `sessionChannel.send`。
   - `sideChats` 的 `ensureMainSession` 与 `sendToMain` 在找不到默认工作区关联时以 `link?.workspacePath ?? ''` 将空字符串传给 `sessionChannel`，未在缺失唯一默认关联时 fail closed。

## Decision

1. **D1 · `QueueItemUpdatePort` 显式接收准入复核后的 `context.matterRef`**：
   - `session-prompt-dispatch.ts`、`app-service.ts` 与 `appservice/composition.ts` 将 `queueItemUpdate` 签名对齐 `pendingUpdate`：`(request, matterRef: string) => QueueItemOutcome | Promise<QueueItemOutcome>`。
   - `main/index.ts` 的 `queueItemUpdate` 直接消费传入的 `matterRef`，移除在受保护副作用路径中必抛的 `scopedMatterRef()`。
2. **D2 · `main/index.ts` 以 `trustedDefaultWorkspaceRoot(matterRef)` 统一解析唯一默认工作区根**：
   - 新增 `trustedDefaultWorkspaceRoot(matterRef)`：仅当 `matterLinks.snapshot().state === 'read'` 且该事项存在唯一非空 `isDefault` 关联时返回其 `workspacePath`，否则返回 `undefined`。
   - `attachments.ensureSession`、`sessionEdits.send`、`actionItems.send`、`sideChats.ensureMainSession` 与 `sideChats.sendToMain` 全部经 `trustedDefaultWorkspaceRoot(matterRef)` 取可信根；缺失或不可读时立即返回 `session-workspace-unavailable` 拒绝，忽略调用方自报的 `workspaceRoot`。

## Alternatives considered

- **在 `session-prompt-dispatch.ts` 中临时包一层 `projectionReadScope.run` 给 `queueItemUpdate` 用**：否决。`projectionReadScope` 是只读投影的专用上下文，写路径应与 `pendingUpdate`、`approvalAnswer` 一样显式传递已重验的 `context.matterRef`。
- **保持 `attachments`/`sessionEdits`/`actionItems` 的 `workspaceRoot` 直传，等未来开放路由时再改**：否决。潜伏旁路在未来开放路由时会直接生效，提前在 `main/index.ts` 收敛到 `trustedDefaultWorkspaceRoot` 可在源头消除不可信 `cwd`。

## Consequences

- 修复 `/.sage/session/queue` 在 `main/index.ts` 因 `scopedMatterRef()` 必抛而误落 `outcome-unknown` 的缺陷。
- 消除 `main/index.ts` 中 3 处 `workspaceRoot` 潜伏直传与 `sideChats` 空路径回退；`test/session-prompt-dispatch.spec.ts` 与 `test/app-service-wiring.spec.ts` 新增断言通过。
