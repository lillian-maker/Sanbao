---
title: 本机存储全量补齐 Buffer UTF-8 往返校验与 wx 随机临时文件原子写
doc_type: architecture
module: security
topic: store-utf8-roundtrip-and-wx-temp-writes
status: stable
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# 本机存储全量补齐 Buffer UTF-8 往返校验与 wx 随机临时文件原子写

对应决策：[ADR-0411](../../../adr/ADR-0411.md)。

## Problem

1. **ADR-0392 D1 的 UTF-8 往返校验在三处 JSON/JSONL 存储中遗漏**：
   - `apps/sage-shell/src/main/matter-workspace-links.ts` 的 `readPaths` 已做 `Buffer` UTF-8 往返校验，但同文件的 `readTrail` 仍使用 `readFileSync(trailFile, 'utf8')`（将非法 UTF-8 字节替换为 `U+FFFD` 后按合法 JSON 行折叠，且用解码后的 UTF-16 字符数而非字节数比较 `MAX_TRAIL_BYTES`）。
   - `apps/sage-shell/src/main/knowledge-store.ts` 的 `readKnowledgeBaseRecords` 与 `apps/sage-shell/src/persistence/collaboration-store.ts` 的 `readIndexFile` 均使用 `readFileSync(fd, 'utf8')`；索引文件含非法 UTF-8 字节时仍能通过 `JSON.parse`，下一笔 `createKnowledgeBase` 或 `addProject`/`addIssue`/`addDiscussion`/`addWorkItem` 会将替换后的 `U+FFFD` 写回磁盘，永久覆盖原始字节。
2. **TRT-2 的可预测 `.tmp` 名称在 `preferences.ts` 与 `settings.ts` 中残留**：
   - `apps/sage-shell/src/main/preferences.ts` 与 `apps/sage-shell/src/main/settings.ts` 的 `save()` 均使用固定 `${deps.file}.tmp` 且未传 `flag: 'wx'`，若预置同名符号链接会被默认 `w` 模式跟随写入；同时 `finally` 块清理临时文件时需捕获 `ENOTDIR`（父路径为普通文件时 `rmSync({ force: true })` 只压 `ENOENT` 不压 `ENOTDIR`）。

## Decision

1. **D1 · `matter-workspace-links.ts`（`readTrail`）、`knowledge-store.ts`（`readKnowledgeBaseRecords`）、`collaboration-store.ts`（`readIndexFile`）统一执行 `Buffer` UTF-8 往返相等性校验**：
   - 先读原始 `Buffer`，检查 `!Buffer.from(decoded, 'utf8').equals(bytes)`；不满足即判不可读（`matter-link-trail-unreadable` / `knowledge-store-unavailable` / `collaboration-store-unavailable`），写路径 fail closed 拒绝覆盖原字节。
   - `readTrail` 在解码前按原始 `Buffer.length` 检查 `MAX_TRAIL_BYTES`。
2. **D2 · `preferences.ts` 与 `settings.ts` 改用 `${deps.file}.${randomUUID()}.tmp` + `{ mode: 0o600, flag: 'wx' }` + `try { rmSync(temporary, { force: true }) } catch {}`**：
   - 消除可预测 `.tmp` 路径与符号链接跟随写入。
   - `finally` 块容忍 `ENOTDIR`，保持父路径非法时 `save()` 返回 `undefined` 而不抛未捕获异常。

## Alternatives considered

- **仅在写入时校验输入字符串**：否决。输入合法不代表磁盘既有文件未被截断或写坏，读-改-写路径必须在读取既有文件时识别非法 UTF-8 字节并拒绝覆盖。
- **在 `finally` 中裸调 `rmSync(temporary, { force: true })`**：否决。实测父路径为非目录文件时 `rmSync` 抛 `ENOTDIR`，破坏 `save()` 返回 `undefined` 的契约。

## Consequences

- 全仓 JSON/JSONL 本机存储（`session-bindings`、`matter-workspace-links`、`side-chats`、`knowledge-store`、`collaboration-store`）全部具备 `Buffer` UTF-8 往返校验与 fail-closed 写保护。
- `preferences.ts`、`settings.ts`、`side-chats.ts`、`trial-root-marker.ts` 全部采用 `randomUUID()` + `wx` 独占临时文件原子替换。
