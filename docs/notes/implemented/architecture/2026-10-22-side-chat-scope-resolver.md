---
title: side-chat 归属解析——从「无主体的候选」到 main-owned resolver
doc_type: architecture
module: sage-shell
topic: side-chat-scope-resolver
status: stable
created: 2026-10-22
updated: 2026-10-22
owner: self
source: ai
---

# side-chat 归属解析

对应 ADR：[ADR-0389](../../../adr/ADR-0389.md)。本记录闭合 [ADR-0388](../../../adr/ADR-0388.md) 的 D4 缺口。

## Problem

ADR-0388 把 `/.sage/side-chats` 接回 session-core 准入后，仍留了一条已登记的缺口：

`send` / `read` / `return` 用 `{kind:'active-session'}` 作候选。这个 kind 在 kernel 里
**不产生任何 request-side 校验**——它不断言是哪一条会话，因此无法判断 `sideChatId` 属于谁。

后果：持有活跃会话的调用方可以用**其他事项**的 `sideChatId` 通过准入。四条命令当前恒拒
（未入 `ACTION_AUTHORITY_TABLE`），所以这个缺口今天不可执行；但一旦入表即可执行。

ADR-0388 D4 因此写死了约束：**resolver 落地前，这三条命令不得入表**。

## Decision

见 ADR-0389 的 D1–D6。要点：

1. 候选联合新增 `{kind:'side-chat', sideChatId}`——让候选携带被判归属的主体。
2. kernel 只证明 id 形状与 `candidate.sideChatId === payload.sideChatId`；不判归属。
3. 归属比对在 main-owned 的 candidate 端口：`sideChatScope(id)` 解析 owner，
   与 kernel 已绑定的 `context.matterRef` 相等才 `allowed`。
4. `scopeOf` 只返回 `{matterRef}`，不返回 `sessionId` 或正文。
5. 门禁钉 resolver 自身契约三条，且三条都做过变异验证。

## 改了什么

| 文件 | 改动 |
|---|---|
| `appservice/protected-effect-admission.ts` | 候选联合 +1；两处 kernel 分支加 `side-chat` 与载荷相等检查 |
| `main/side-chats.ts` | 新增 `SideChatScope`、`SideChats.scopeOf` 与其实现 |
| `main/app-service.ts` | 新增 `sideChatScope` 注入缝；candidate 端口接收 `intent` 并加 `side-chat` 分支 |
| `main/index.ts` | `sideChatWiring` 增加 `sideChatScope: sideChats.scopeOf` |
| `appservice/composition.ts` | 三条命令的候选改为 `side-chat` |
| `scripts/gates/sage-route-authority.mjs` | 新增 `SIDE_CHAT_PATH`、`sideChatAdmissionViolations`、分派链与 sourceActual |
| `route-authority-matrix.json` | `activeContext` 文案改为陈述解析链路 |

## 为什么归属不放在 composition

最省事的写法是在 provider 里准入后再查一次归属。不采用，原因有二：

1. 同一个判断会写成两处（kernel 之后、provider 之内），分叉时没人知道。
2. 留下 TOCTOU 窗口：准入比对的是 A 时刻的归属，provider 比对的是 B 时刻的。

放进 candidate 端口后，归属与其余五步共用同一份新鲜上下文，只有一次求值。

## 门禁变异验证

三条断言都单独验证过能判红。分别做三种回退：

| 变异 | 门禁答 |
|---|---|
| `read` 退回 `active-session` | `readSideChat admission candidate must be the request sideChatId` + `must not fall back to the ownerless active-session candidate` |
| 端口去掉归属比对 | `main's candidate port must answer the side-chat candidate kind` |
| 删除 resolver 注入 | `main must inject sideChatScope from the side-chat store` |

基线 `status=pass`，三路变异全部 `status=fail`。没有这一步，断言只是装饰。

## 测试分层

| 层 | 测什么 |
|---|---|
| kernel（`protected-effect-admission.spec.ts`） | `side-chat` 候选放行；载荷 id 不同判 `stale`；id 缺失或空串判 `stale` |
| store（`side-chats.spec.ts`） | `scopeOf` 返回 owner 且只含 `matterRef`；未知 id 与损坏文件同为 `undefined`；重启后仍答原 owner |
| 生产装配（`app-service-wiring.spec.ts`） | 完整前置下 candidate 步**确实调用** `sideChatScope`；无活跃上下文时**不调用** |

第三条是关键：只看线上答复分不清「resolver 说不是」与「resolver 根本没跑」，
所以必须有「调用过」与「没调用」的对照组。

## Consequences

- 三条 id 命令的跨事项寻址不再能通过准入。
- 矩阵计数不变（22 / 16 / 10）——路径集合与分类没变，变的是 resolver 的存在与强度。
- 仍然 unavailable-first。入表、真实 dispatch、执行前上下文复核都还没做。
- 启用执行路径时，应照 `session.send` 的 dispatch 先例再做一次执行时复核；
  归属不会漂移（记录创建后不可变），但上下文会。
