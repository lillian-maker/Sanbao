---
title: Executor 绑定事实归属层裁决（automation / watch / schedule）
module: sage-shell
topic: executor-binding-ownership
status: proposed
created: 2026-11-15
updated: 2026-11-15
owner: self
source: human+ai
---

# Executor 绑定事实归属层裁决

- 上游域模型参照：`docs/notes/proposed/architecture/2026-11-14-event-driven-domain-layer.md`（T9 域层契约）。
- 对应 ADR：[ADR-0485](../../../adr/ADR-0485.md)（schedule/webhook Source 与崩溃缝隙 reconcile 同批落地）。

## Problem

T9 域层的 Executor 绑定事实是 `{workspaceRoot, expertRef, matterRef?}` 三元组，缺一即 `executor-unbound`。三个 Source 的事实载体现状不一：

- **automation 定义**：`executor` 字段已端到端落地（`automation-store.ts` 校验、contracts route/parser、scheduler→scope 映射），无 UI 入口是已知缺口。
- **fs-watch 规则**：`watch-sources.json` 规则内联携带三元组，已实证。
- **`ctx.schedule` 提醒**：上游 `ScheduleTask` 记录只有 `id/kind/title/prompt/时序字段/sessionId/lastDelivery`，**无绑定字段**，且 pin 只读不可扩展。

T15a（schedule→Trigger 桥）需要回答：schedule 触发的 Ticket 从哪拿绑定事实。

## Decision

**绑定事实按 Source 分层携带，schedule 用 Sage 自有映射表**：

1. automation / watch：维持现状——声明方即事实持有方（定义内 / 规则内），不引入第二份事实。
2. schedule：新增 `domain/schedule-bindings.json`（schema `sage.domain.schedule-binding.v1`），键 = schedule `id`，值 = `{workspaceRoot, expertRef, matterRef?}`。与 `watch-sources.json` 同级、同为设备本地声明文件。
3. 桥的触发面：main 侧轮询 `schedule/catalog`（T4 已有 bridge 读面），以 `lastDelivery` receipt 的稳定身份去重（复用 engine `processedKeys` 幂等），命中绑定的 task 才产 Trigger；未绑定 task 保持现有「回投原 Session」行为不变。
4. Trigger scope：`kind: 'schedule'`，`scheduleId` 为 Thread 键，`matterRef` 缺省派生 `domain:schedule:<scheduleId>`。

## Alternatives considered

- **扩展上游 ScheduleTask 模型**：pin 只读（ADR-0008），不可行。
- **schedule 创建时同步建 automation 定义**：两个定时器各自触发，会重复投递且语义混淆（automation 是 Sage 自有调度，schedule 是上游 agent 提醒），否决。
- **绑定写进 schedule prompt 文本**：非结构化、不可校验、注入风险，否决。
- **无绑定表、schedule 一律 executor-unbound**：等于放弃 T15a 的执行闭环，否决。

## Consequences

- `domain/` 目录新增一个声明文件；写入面暂不做 UI，先支持文件声明 + 后续 route（与 watch-sources.json 同一管理模式）。
- 桥是**有界轮询**（catalog 读 + receipt 去重），不是事件订阅——上游无 delivery 事件面；轮询间隔取分钟级即可，幂等保证不重放。
- schedule 的原 Session 回投**保持不变**：桥只为「声明了绑定」的 task 追加域层 Ticket，两条路径并存、互不替代。
- 待 ADR 登记与实现批次一并提交。
