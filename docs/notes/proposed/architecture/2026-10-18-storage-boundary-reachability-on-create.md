---
title: create 路径上 storage-boundary-violation 与 non-canonical-root 的可达性
doc_type: architecture
module: persistence
topic: storage-boundary-reachability-on-create
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# create 路径上 storage-boundary-violation 与 non-canonical-root 的可达性（P1-T28）

只读调查。未改动 `src/**`。

## Problem

`matter-custody.ts` 的 `MatterCreationAnswer` 只有 `{ denied: 'custody-unavailable' }` 一个字面量，
且 `opened()` 用裸 `catch` 返回 `undefined`。问题是：store 抛出的具名 reason 在 create 路径上
**是否可达**，以及**在哪儿消失**。

**先纠正一处路径事实**：store 文件在 `apps/sage-shell/src/persistence/business-matter-event-store.ts`，
不在 `src/main/`。题面给的四个行号在该文件中准确存在。

## 结论摘要

| 项 | 判定 |
|---|---|
| `non-canonical-root`（`:1065`）在 create 路径上可达 | **是** |
| 它能否传到调用者 | **否**，被 `matter-custody.ts:138-141` 的裸 catch 吞掉 |
| `:2524` / `:2537` / `:2567` 的 `storage-boundary-violation` 在 create 路径上 | **否** —— 它们在 `readRevisionDigest` 里，不在 create 链上 |
| `MatterCreationAnswer` 能否承载 store 的 code/reason | **不能**，类型里没有该通道 |
| 最终调用者看到什么 | `persistence-unavailable`（`retryable: true`） |

## 逐条取证

### 1. `:2524` / `:2537` / `:2567` —— 不在 create 路径上

三处都在同一个方法内：

```
readRevisionDigest(matterId, revisionId): string | undefined   // :2512
  this.assertOpen()                                            // :2513
  this.assertStorageBoundary()                                 // :2514
  ...
  :2523  throw BusinessMatterEventStoreError('storage-boundary-violation', ...)  // result.kind === 'blocked'
  :2536  throw BusinessMatterEventStoreError('storage-boundary-violation', ...)  // JSON.parse 失败
  :2566  throw BusinessMatterEventStoreError('storage-boundary-violation', ...)  // digest 缺失或长度不符
```

三处**都没有传 `reason`**（构造函数 `:88-101`，reason 可选），所以 `.reason === undefined`。

`createMatter` 只触达 store 的三个入口：`openBusinessMatterEventStore`、`database.append`、
`database.load`。`readRevisionDigest` 不在其中。

**这三处不是「被吞掉」，而是「不在同一条路上」**。直接调用 store 的调用者能看到它们——
store `:2575` 对 `BusinessMatterEventStoreError` 原样 rethrow，`business-matter-event-store.spec.ts:994-997`
也验证了这一点。真正调用 `readRevisionDigest` 的是 `session-prompt-attempt-store.ts:141`，
它在 `:142-144` 裸 catch 吞掉。

### 2. `:1065` 的 `non-canonical-root` —— 可达，但被吞掉

抛出点：

```
inspectStorageRoot(storageRoot, uid): FileIdentity   // :1047，模块私有，未 export
  physicalRoot = realpathSync(storageRoot)           // :1059
  ...
  if (physicalRoot !== storageRoot) {                // :1063
    throw storageBoundaryViolation('non-canonical-root', ...)   // :1064-1067
  }
```

create 路径上的三条链路都能到达它：

| 链路 | 路径 |
|---|---|
| open | `createMatter` → `opened()` → `openBusinessMatterEventStore`（`:3478`）→ `prepareBusinessMatterStorage`（`:3487` → `:1289`）→ `inspectStorageRoot`（`:1295` / `:1300` / `:1336`） |
| append 前 | `append`（`:2966`）→ `assertStorageBoundary`（`:2968`）→ `assertPreparedStorageCurrent`（`:2054` → `:1346`）→ `inspectStorageRoot`（`:1349` / `:1359`） |
| load | `load`（`:2471`）→ `assertStorageBoundary`（`:2473`）→ 同 append 链 |

`resolveSagePaths` 不做 realpath（`paths.ts:92`、`:149-151`），所以 symlink 形式的 root 会保持
lexical 路径，直到 `inspectStorageRoot` 才被拒绝。

**它在四个地方消失**：

| 位置 | 形态 | 后果 |
|---|---|---|
| `matter-custody.ts:138-141` | `catch { return undefined }`，无 error 绑定 | open 段全部具名 reason 消失 |
| `matter-custody.ts:163-164` | `if (database === undefined) return undefined` | `createMatter` 返回 `undefined` |
| `matter-custody.ts:218-220` | `catch { return undefined }` | append 段全部具名 reason 消失 |
| `matter-custody.ts:151-152` | `catch { return undefined }` | load 段全部具名 reason 消失 |

### 3. 类型层没有承载通道

```
MatterCreationAnswer =                                    // matter-custody.ts:33-37
  | { receiptRef: string }
  | { unknown: true }
  | { denied: 'custody-unavailable' }
  | undefined
```

**没有 `code` 或 `reason` 字段。** 即使某条链路保住了具名 reason，也没有地方放它。

### 4. 最终映射

`command-pipeline.ts:41-43`：

```ts
if (created === undefined || 'denied' in created) {
  return denied(correlation, 'create', 'persistence-unavailable', { retryable: true })
}
```

`command-pipeline.ts:46`：`if ('unknown' in created) return denied(..., 'outcome-unknown', { retryable: false })`。

**所以 create 失败最终恒为 `persistence-unavailable`，且被标成可重试**——无论底层是
`symlink`、`wrong-owner`、`unsafe-mode` 还是 `non-canonical-root`。

### 5. 一处隐蔽改写：提交后复检

`business-matter-event-store.ts:2966-2977`：

```ts
append(input) {
  this.assertOpen()
  this.assertStorageBoundary()
  const result = this.appendWithinBoundary(input)
  if (!this.closed) {
    try {
      this.assertStorageBoundary()
    } catch (error) {
      if (result.kind === 'appended') return { kind: 'commit-unknown' }   // :2974
      throw error
    }
  }
  return result
}
```

提交已落地后边界复检失败时，**返回 `commit-unknown` 而不是抛出**。`matter-custody.ts:225-227`
把它映射为 `{ unknown: true }`，最终是 `outcome-unknown`（不可重试）。

即：**同一个 `non-canonical-root`，在提交前是 `persistence-unavailable`（可重试），
在提交后是 `outcome-unknown`（不可重试）**。两者的差别在代码里成立，但调用者无法从码上
分辨「原因是边界」还是「原因是别的什么」。

## 该文件全部 `storage-boundary-violation` 抛出点

工厂 `storageBoundaryViolation`（`:908-917`）产出 `code = 'storage-boundary-violation'`。
`grep -c 'storageBoundaryViolation('` 得 27，减去 `:908` 的定义，**26 处 throw 调用点**如下：

| 函数 | 行 | reason |
|---|---|---|
| `assertOwnedDirectory`（`:967`） | `:973` / `:979` / `:985` / `:991` | symbolic-link / not-directory / wrong-owner / unsafe-mode |
| `assertOwnedRegularFile`（`:998`） | `:1006` / `:1014` / `:1022` / `:1030` / `:1038` | symbolic-link / not-regular-file / wrong-owner / unsafe-mode / hard-linked-file；`sidecar=true` 时全部为 `untrusted-sidecar`（`:1004`） |
| `inspectStorageRoot`（`:1047`） | `:1050` / `:1064` / `:1079` | not-directory / **non-canonical-root** / path-replaced |
| `inspectExistingFile`（`:1112`） | `:1118` / `:1134` / `:1143` | path-replaced / path-replaced / symbolic-link |
| `inspectExistingSidecar`（`:1160`） | `:1194` | untrusted-sidecar |
| `createPrivateDatabase`（`:1216`） | `:1244` | path-replaced |
| `inspectExistingSidecars`（`:1265`） | `:1277` | untrusted-sidecar |
| `prepareBusinessMatterStorage`（`:1289`） | `:1302` / `:1331` / `:1338` | path-replaced |
| `assertPreparedStorageCurrent`（`:1346`） | `:1354` / `:1364` / `:1371` / `:1378` | path-replaced |
| `openBusinessMatterEventStore`（`:3478`） | `:3505` | path-replaced |

其中**只有 `inspectStorageRoot`、`prepareBusinessMatterStorage`、`assertPreparedStorageCurrent`、
`openBusinessMatterEventStore` 在 create 链上**。它们抛出的全部 reason 都经过上面四个吞错点。

## 对 P1-T27 的含义

1. 「create 失败」与「create 不可用」在码上不可区分，且都被标成可重试。若底因是
   `wrong-owner` / `unsafe-mode` / `non-canonical-root`，重试永远不会成功。
2. 要修，最小改动是给 `MatterCreationAnswer` 增加一个具名拒绝形态（例如
   `{ denied: 'custody-unavailable', reason?: string }`），并把四个裸 catch 改成绑定 error
   再判断类型。**已由 [ADR-0390](../../../adr/ADR-0390.md)（`opened` 段）、[ADR-0424](../../../adr/ADR-0424.md)（`append` 段）与 [ADR-0426](../../../adr/ADR-0426.md) D3（`provenReceipt` `load` 段及 `strictRehydrate` 第 3 步）完成收口**。
3. `readRevisionDigest` 的三处 `storage-boundary-violation` 与 create 无关；它们的吞错点是
   `session-prompt-attempt-store.ts:142-144`，是另一条独立线索。**已由 [ADR-0424](../../../adr/ADR-0424.md) 在 `session-prompt-attempt-store.ts`、`session-prompt-persistence.ts` 与 `session-prompt-prepare.ts` 打通 `openFailure()` / `matterStoreFailureOf(error)` 传播**。

## 未证明

- 未做真机验证。以上全部来自源码阅读，每条给到 file:line。
- 未验证「四个吞错点在运行时确实覆盖了全部 create 失败形态」——只验证了代码路径存在。
- 未统计 `path-replaced` 系列在 create 上的实际触发频率。

## References

- `apps/sage-shell/src/persistence/business-matter-event-store.ts`
- `apps/sage-shell/src/main/matter-custody.ts`
- `apps/sage-shell/src/appservice/command-pipeline.ts`
- `apps/sage-shell/src/main/session-prompt-attempt-store.ts`
