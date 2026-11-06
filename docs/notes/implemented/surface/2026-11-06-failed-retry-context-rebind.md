---
title: 失败后重发的新 revision 绑定回活动上下文落地记录
doc_type: architecture
module: sage-shell
topic: failed-retry-context-rebind
status: stable
created: 2026-11-06
updated: 2026-11-06
owner: self
source: human+ai
---

# 失败后重发的新 revision 绑定回活动上下文落地记录

关联决策：[ADR-0435](../../../adr/ADR-0435.md) · 前置：[ADR-0433](../../../adr/ADR-0433.md)、[ADR-0434](../../../adr/ADR-0434.md)

## Problem

用候选包 `4e412f91`（DMG `728706d6…36cb`）跑 `verify-candidate.mjs --phases cold-start,refusal,real-turn`，
`real-turn` 阶段退出码 1。前 13 项断言全绿，失败在第 14 项：配好 Key 后第一次发送被拒。

原始回执（CDP Network 域直接抓取，未经理赔层折叠）：

```
第一次发送(无凭据) -> {"state":"accepted","sessionId":"session-…"}
第二次发送(已填 Key) -> {"state":"refused","code":"protected-effect-stale"}
之后 /.sage/state    -> {"state":"stale","code":"projection-read-stale","stage":"fresh-scope"}
```

发送前一刻上下文健康：`active / cg=1 / fg=1 / ch=read`。点击后立刻失效。

### 事件流确证

隔离根 `tmp/outputs/stale-network/sage-root` 的 matter 事件库：

```
v1  matter-created
v2  revision-entered   (R2)
v4  attempt-started
v5  attempt-failed     <- 缺凭据回合
v6  revision-entered   <- 第二次发送的 prepare 写入 R3
```

`attempt-failed` 之后确实出现新的 `revision-entered`。快照仍指 R2，current 已是 R3。

### 两个被排除的假设

- **身份 token 刷新触发 invalidate**：实测 `contextGeneration` 全程为 1。若发生过 `invalidate`，
  它会 `generation += 1` 并把快照置空，届时返回的应是 `unavailable` 而非 `stale`。
- **渲染进程崩溃导致 frame 污染**：`frame policy contaminated generation 1: render-process-gone:killed`
  这一行在**通过的** `cold-start,refusal` 运行里逐字相同，无区分力；且污染态返回 `unavailable`。

## Decision

见 [ADR-0435](../../../adr/ADR-0435.md) D1-D3。

### 改动文件

| 文件 | 改动 |
| --- | --- |
| `apps/sage-shell/src/main/session-prompt-prepare.ts` | `SessionPrepareResult.prepared` 携带 `revisionId`；`writeRunRevision:233` 返回它 |
| `apps/sage-shell/src/appservice/composition.ts` | `prepareSessionPrompt` 选项类型同步 |
| `apps/sage-shell/src/main/app-service.ts` | 构造处包一层：`prepared` 时用 `replace` 以七字段 CAS 重绑 revision |
| `apps/sage-shell/test/session-prompt-prepare.spec.ts` | 新增回归用例 + 既有断言同步新形状 |

### 为什么用 `replace` 而不是 `select`

`select` 只以 `expectedContextGeneration` 做 CAS，且可以更换 matter/workspace 元组 —— 那是
用户显式选择才有的权力。`replace` 的 `expected` 是七字段全等 CAS，且显式禁止
`matter-mismatch` / `workspace-mismatch` / `actor-scope-mismatch`，只允许改 revision。
本次要做的正是「同一 matter、同一工作区、同一身份，只把修订推进到刚写入的那个」。
`replace` 在此之前零生产调用方。

### 为什么重绑失败不吞掉

若 CAS 失配（竞争），紧接的准入步骤会读到同样事实并返回 `protected-effect-stale` —— 那是
诚实答案。在重绑处把它改写成别的码，会藏住真实原因，重演 2026-10-28 那次「原因不可读」的问题。

## Alternatives considered

1. **失败收口后主动把新代际推给 renderer**：拒绝。要动 renderer 状态机，而权威 revision
   在 main 的活动上下文里，不在渲染层。
2. **放宽 `app-service.ts:619` 的 stale 判据**：拒绝。那会允许「发送到已失效的修订」，
   正是该检查存在的理由。
3. **只修文案让用户自己重选**：拒绝。UI 里没有可用入口（见下），等于把缺陷转嫁用户。

## Consequences

### 已验证

| 命令 | 结果 |
| --- | --- |
| `cd apps/sage-shell && pnpm run typecheck` | 退出码 0 |
| `node scripts/test.mjs run test/session-prompt-prepare.spec.ts` | `5 passed` |
| 6 个受影响 spec（prepare / selection-ensure / dispatch / dispatch-e2e / persistence / active-matter-context） | `40 passed` |
| `pnpm run gate` | `57/57 项通过`，退出码 0 |

### 新回归用例钉住什么

用真实域事件序列构造 `failed-retry` matter（`revision-entered` → `attempt-started` → `attempt-failed`），
断言：

1. `prepared` 返回的 `revisionId` 匹配 `^revision:sage\.[0-9a-f-]{36}$`。
2. 它**不等于**原 revision id。
3. 它与落盘事件的 `revision-entered:` 前缀一致 —— 防止返回一个虚构 id。

第 3 条是关键：只断言「有个 id」不能防住「绑到一个不存在的修订」。

### 未修的第二缺陷（诚实边界）

`desktop-sidebar-shell.tsx:24` 在 `projection-read-stale` 时提示
「请在左侧事项列表重新选择该事项，再继续操作」，但：

- 侧边栏没有事项列表；
- 唯一入口 `MatterSection` 在 `state.kind !== 'read'` 时 `return null`
  （`workspace-and-matter-pages.tsx:103,132`），而阻塞态正是 `blocked`。

实测：stale 后进工作区页查找「选择事项」按钮 -> `{"found": false}`。

**本次未修这条文案。** 理由：本修复消除的是「正常路径进入阻塞」，这条文案只在真正的
stale（如竞争）下出现；改文案需要先决定阻塞态要不要保留一个可用的重选入口，那是独立决策。
已登记为待办。

### 其他

- 候选 DMG `728706d6…36cb` **仍是修复前构建**。需重新打包并重跑 `real-turn`
  才能声称该候选的对话闭环通过。
- `packaging-sage/release/Sage-0.1.0-internal-arm64.dmg`（`f89db337…`）未覆盖。
