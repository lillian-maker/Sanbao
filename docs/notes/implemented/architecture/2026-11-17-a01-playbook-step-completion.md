---
title: A01——Playbook 步骤完成判定：ack 与 completion 分离
doc_type: architecture
module: sage-shell
topic: playbook-step-completion
status: stable
created: 2026-11-17
updated: 2026-11-17
owner: self
source: human+ai
---

# A01：Playbook 步骤完成判定：ack 与 completion 分离（ADR-0493 D12）

- 日期：2026-11-17
- 状态：implemented
- 决策记录：[ADR-0493](../../../adr/ADR-0493.md)
- 票据：[Agent 模块缺口票据](../../../plans/2026-11-17-agent-module-gap-tickets.md) A01

## Problem

`sessionChannel.send` 的 `accepted` 只证明 prompt 进入了 inbox，不证明回合执行完成（`session-channel.ts` 文件头原文：ack ≠ execution）。但 Playbook 的 `executeStep` 在 `accepted`/`deferred` 时直接返回 `succeeded`（`main-playbook-wiring.ts:55,58`），Domain Ticket dispatch 同样把 accepted 记为成功。结果是「投递成功」被展示为「步骤完成」，违反 P0 票据 A01 的验收条件。

## Decision

1. **完成判定读会话日志，不由回执推断**：`createPlaybookWiring` 新增 `readStatus` 依赖（`sessionChannel.read`）。发送前读取基线 `lastTurnEndEdge`；发送后轮询，直到出现**新的** `turn/end` 边。
2. **只有「新回合结束 + `lastTurnEnd === 'completed'` + 回复非空」才写 `succeeded`**；`outputRef` 记会话 id 作为完成证据。其余结局全部写 `failed` 并带原因码：
   - `turn-error` / `turn-aborted` / `turn-interrupted` / `turn-max-tokens`（按 endKind）；
   - `turn-empty-reply`（回合结束但回复为空）；
   - `turn-timeout`（默认 600s，可按步注入）；
   - `step-deferred`（进入队列未执行，不再当成功）；
   - `completion-unobservable`（未接 `readStatus`，fail closed）。
3. **回执与完成分字段存储**：`PlaybookRunStepRecord` 新增可选 `ackRef`（`requestId`/`sessionId`/`itemId`），与 `outputRef`（完成证据）分开落盘；编排页把失败步骤显示为「失败 · 原因 · 已投递 <ackRef>」，不显示「已完成」。
4. **一次真实运行产出六种结局的单测**：`test/playbook-completion.spec.ts` 覆盖 completed / error / empty-reply / timeout / deferred / unobservable。

## Alternatives considered

- **继续把 `deferred` 当成功**：否决。排队项尚未执行，没有完成证据。
- **在 `session-channel` 内部同步等待回合结束再返回**：否决。会把「发送」与「回合执行」耦合，影响所有会话路径；完成判定属于 Playbook 运行时。
- **只加一个 `completedAt` 时间戳**：否决。时间戳不能证明回合真的结束，仍可从 ack 伪造。

## Consequences

- Playbook 与真实回合的完成语义一致；失败步骤保留投递回执，便于定位「已送达但未完成」。
- 默认每步最长等待 600s；超时写 `turn-timeout`，不会静默成功。
- 未接 `readStatus` 的装配（目前只有测试）会 fail closed，提示 `completion-unobservable`。
- 后续 A03 评测基座可直接以 `status/ackRef/reason` 作为机器断言输入。
