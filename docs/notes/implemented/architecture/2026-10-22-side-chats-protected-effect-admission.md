---
title: side-chats 接入 session-core 准入——从直连到 unavailable-first
doc_type: architecture
module: sage-shell
topic: side-chats-protected-effect-admission
status: stable
created: 2026-10-22
updated: 2026-10-22
owner: self
source: ai
---

# side-chats 接入 session-core 准入

对应 ADR：[ADR-0388](../../../adr/ADR-0388.md)。

## Problem

`/.sage/side-chats` 在路由矩阵里记 `violation / direct-provider-bypass`。同族的
`attachments`、`corrections`、`session/edits`、`session/plan-mode` 都记 `compliant`。

源码实测：`composition.ts` 的四个 side-chat provider 直接调 `options.sideChat*`，
不经过 `admitSessionCoreProtectedEffect`，也不求值 identity / policy grant。

后果不是「少一道形式检查」。`route-skeleton.ts` 的 side-chat 分支在 identity gate 之后
直接分派，因此持有有效 frame 与身份会话的调用方可以：

1. `create` 任意 `matterRef` 的侧聊并落盘 `side-chats.json`；
2. `send` / `read` / `return` 只吃裸 `sideChatId`，store 按 id 查记录、不校验事项归属。

第 2 条可以读写**其他事项**的侧聊。

## Decision

见 ADR-0388 的 D1–D5。要点：

1. 四条命令进入 `SessionCoreProtectedEffectOperation`，provider 改为准入后恒拒。
2. `create` 用 `kind:'matter'`，`matterRef` 由 kernel 与 active context 相等比对。
3. `send` / `read` / `return` 用 `kind:'active-session'`，`sideChatId` 只进 payload。
4. 四条 operation 不入 `ACTION_AUTHORITY_TABLE`，因此恒答 `protected-effect-unavailable`。
5. 门禁以源码集合 `PROTECTED_ADMISSION_PATHS` 判定，三处硬计数 21/17/11 → 22/16/10。

## 改了什么

| 文件 | 改动 |
|---|---|
| `composition.ts` | operation 联合类型 +4；四个 provider 改走 `admitSessionCoreProtectedEffect` |
| `route-authority-matrix.json` | side-chats 行：violation → compliant；`runCommand.required` true → false |
| `scripts/gates/sage-route-authority.mjs` | `PROTECTED_ADMISSION_PATHS` +1；三处计数；note 文案 |
| `scripts/gates/sage-route-authority.test.mjs` | 三条数字正则 + 一条新断言 |
| `test/app-service-wiring.spec.ts` | 原用例断言端口直连可达，改为断言恒拒且端口未被调用 |

## 门禁纠正了我一次

改完源码与矩阵后 selftest 判红：`/.sage/side-chats: runCommand.required must be false`。

原因：门禁的 `expectedRunCommandRequired` 是推导出来的——
`protected-effect && !PROTECTED_ADMISSION_PATHS.has(path) && !CONTEXT_SELECTION_PATHS.has(path)`。
一旦路由进入准入集合，`runCommand.required: true` 就与它不相容。

这不是门禁过严。它在拦「同一个路由同时声明两条不相容的执行路径」。我按推导值改了矩阵，
没有改推导规则。

## 仍存在的缺口

`send` / `read` / `return` 的 candidate 是 `active-session`，kernel 对它**不做任何** request-side 校验。
持有活跃会话的调用方仍可以用别的 `sideChatId` 通过准入。

本轮不修，因为闭合它需要 main-owned 的 `sideChatScope(sideChatId) → matterRef` resolver，
并新增候选 kind——那是设计变更。ADR-0387 的 `editDraftScope` 是同类问题的既有解法。

关键约束写进了 ADR-0388 D4：**这三条命令在 resolver 落地前不得入表**。
入表意味着可授权，而一旦可授权，这个缺口就从「多一道门缺归属」变成「可执行的跨事项读写」。

## Consequences

- side-chats 不再直连端口；准入未过时端口不被调用（有断言钉住）。
- 侧聊在产品上仍不可用。本轮不改变这一点。
- 矩阵的 `activeContext` 文案改为区分 create 与三条 id 命令，避免把两种不同强度的保证写成一句。

## 方法

本轮用了五路并行只读调查（准入契约 / 授权登记清单 / 门禁断言 / 测试范式 / 渲染消费面），
写入仍由单一写者完成。调查里最有价值的一条是「按 opaque id 寻址的兄弟命令全部用
`active-session`，id 进 payload」——它给出了成例，也同时暴露了成例本身的强度上限。
