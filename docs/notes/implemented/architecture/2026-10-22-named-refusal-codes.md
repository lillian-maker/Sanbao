---
title: 拒绝原因必须到达用户面——两次通用码压平的修复
doc_type: architecture
module: sage-shell
topic: named-refusal-codes
status: stable
created: 2026-10-22
updated: 2026-10-22
owner: self
source: ai
---

# 拒绝原因必须到达用户面

对应 ADR：[ADR-0390](../../../adr/ADR-0390.md)。

## Problem

同一天在真实回合里撞到两次同一类缺陷：**真实原因在链路上被压平成通用码，用户看到的下一步是错的**。

### 案例 A：compatibility 静态失配

```
POST /.sage/session/send
→ {"state":"refused","code":"protected-effect-unavailable"}   retryable: true
   renderer 显示：「控制操作暂不可用——可稍后重试」
```

`COMPATIBILITY-PROBE` 给出的真实原因是 `matrix-pair-not-found`：发布矩阵钉的
runtime 半对是 `c963bc16…`（打包根），运行中观测到的却是 `e2244f57…`（开发根）。

链路：`session-prompt-compatibility.ts` 的 matrix 分支返回**裸** `{state:'unavailable'}`
（无 code）→ 准入层补通用码 → `retryable:true` → 文案说「稍后重试」。

静态失配重试永远不会成功。用户在按一个不存在的按钮。

### 案例 B：matter store 打开失败

`/tmp` 在 macOS 上是 `private/tmp` 的符号链接，而 store 的 `inspectStorageRoot` 要求
`realpathSync(root) === storageRoot`。不满足抛 `storage-boundary-violation / non-canonical-root`。

链路：`matter-custody.ts` 裸 `catch` 吞成 `undefined` → `command-pipeline.ts` 把任何
`undefined` 一律映射成 `persistence-unavailable` + `retryable:true` → 同样说「稍后重试」。

同一病理，两个不同的层。

## Decision

见 ADR-0390 D1–D6。要点：

1. 能产生确定性拒绝的每一层都命名原因，不压平。
2. `retryable` 按码判定，不是 `unavailable` 的常量属性。
3. 静态码集合只有一个家（`product/contracts.ts` 的 `SAGE_STATIC_REFUSAL_CODES`）。
4. 文案按确定性/暂时性分两类，确定性码不得出现「稍后重试」。
5. store 原因走 `as const` 白名单，运行时守卫，白名单外落回通用码。
6. `canSubmit` 只读已有槽；**槽缺失 ≠ 为假**。

## 改了什么

| 文件 | 改动 |
|---|---|
| `src/main/session-prompt-compatibility.ts` | matrix 分支原样转发 provider code |
| `src/appservice/protected-effect-admission.ts` | `retryable` 按共享静态码集定值 |
| `src/product/contracts.ts` | 新增 `SAGE_STATIC_REFUSAL_CODES`（两个消费者共用） |
| `src/product/app/desktop/session-controls.ts` | `retryableForRefusal` 读共享集；文案分两句 |
| `src/product/app/desktop/session.ts` | `DesktopSubmitGate` + 单一文案家；`canSubmit` 派生 |
| `src/product/app/desktop/session-controller.ts`、`page.tsx` | 具名 notice；Composer 纳入 `canSubmit` |
| `src/appservice/command-contracts.ts` | `MATTER_STORE_FAILURE_CODES`（`as const` 派生类型）+ 运行时守卫 |
| `src/main/matter-custody.ts`、`command-pipeline.ts` | store 失败原因透传，白名单外落回 |
| `src/product/renderer.ts`、`new-matter.tsx` | 新码文案 |

## 一个被收掉的重复

并行推进时，main 与 renderer 各写了一份相同的四码集合。内容当时一致，但**没有机制保证不分叉**。
分叉那天的表现是：同一个拒绝码在两个界面显示两个不同的下一步。

收成 `product/contracts.ts` 的一处。该文件已被 main 侧引用（`SAGE_APP_ORIGIN`、
`SAGE_PREVIEW_PANEL_WIDTH`），是现成的共享家，不需要新造。

## 为什么「槽缺失 ≠ 为假」要单独钉

`canSubmit` 读 `capability.observed` 与 `runtime.status`。实现里：

```ts
const capabilityVerified = capability === undefined
  || (isRecord(capability) && capability.observed === true)
```

一个早于该槽的 payload 什么也没说。把它当「假」会让每个早期 payload 都不可用，
且在测试里表现为一大片无法解释的红。

这条规则有一个显式用例钉住，因为下一个人很容易顺手改成「缺失=禁止」。

## 验证

| 层 | 证据 |
|---|---|
| 单测 | `session-compatibility-refusal.spec.ts` 11 例；compatibility / admission / desktop-session 共 110 例 |
| 真实 app | `matrix-pair-not-found` 在真机探针取得（改前是裸 `protected-effect-unavailable`） |
| store | 三个 boundary reason 走真实 `createMatter → runCommand` 公共缝；白名单外注入码落回用例 |
| 类型 | `pnpm run typecheck` 无输出；阴性对照（注入类型错误 → EXIT=2） |

## Consequences

- `session.send` 静态失配时答 `matrix-pair-not-found`，`retryable:false`，文案指向「更新或重发布」。
- store 的 8 个白名单码可从 create/persist 到达用户面，其余仍为 `persistence-unavailable`。
- Composer 在四类未就绪时置灰并说明原因。
- **仍未修**：静态失配本身。本 ADR 只保证「说真话」，不保证「能发出去」。
  打包根命中、开发根失配是环境事实。要让两者都能发，需按 ADR-0326 重发布，
  或在同一矩阵内并存两条 stable pair（内核允许）。
- 打包版真实回合确认准入全链通过（`state:"dispatched"`），
  终止于模型凭据余额（`error.code = QUOTA`），不是产品缺陷。
