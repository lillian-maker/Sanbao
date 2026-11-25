---
title: 会话转录顺序修复——turn 内 user/message 认领、follow 窗口对齐、未覆盖 echo 按时间分置（A32）
doc_type: other
module: sage-shell
topic: session-transcript-turn-ordering
status: implemented
created: 2026-11-25
updated: 2026-11-25
owner: self
source: ai
---

## Problem

A32（[票据](../../../plans/2026-11-22-agent-architecture-uiux-execution-tickets.md)）：真实会话页中，所有助手回复聚合在顶部单一卡片下方，用户消息气泡全部堆在回答之后——「问答不相邻」。用户报告「用户的会话对应的回答不在紧跟那句话的下方」。

CDP 实证（packaged 0.2.1，既有会话）：DOM 只有 1 个 `.turn-stream`（内含唯一 assistant 正文）+ 3 个扁平 `.user-message` echo（`req-sage.791f…`、`req-sage.3f3e…`、`req-sage.d61b…`）。durable 日志（`session.v4.jsonl.zstd`）与 vendor `agent-loop` 源码（`agent.ts`）共同证明真实事件序为 `turn/start → step/start → user/message → … → turn/end`——prompt 落在自己 turn 窗口内。

三层结构性缺陷叠加：

1. **Fold 顺序假设错误**（`session-channel-fold.ts`）：实现假设 `user/message` 先于 `turn/start`（缓冲进 `pendingUserParts` 等下一 turn 认领）。真实序下 prompt 被错挂到下一个 turn 或在末位 turn 直接丢弃；注入的 `runtime-context`/`skill-catalog`/`time-context` user/message 也会变成伪用户气泡。
2. **follow 窗口过小**（`bridge-endpoints.ts`）：`turnWindow:{minMessages:1,minTurns:1}`（TB-03 最小修复遗留）→ 快照只携带最新 1 个 turn，更早 turn 的 prompt 永远无法被 turn part 覆盖。
3. **echo 永不覆盖 + uncovered 全部排在 turns 之后**（`session-view.tsx`）：发送消息恒产生 echo 行；未被任何 turn part 认领的 user 行一律渲染在所有 turn 之后——设计本意是「最新未落地事实」，但旧 echo 永远 uncovered → 全部堆到回答下方。

## Decision

按真实事件序修正三层，各自独立成立：

1. **Fold**（`session-channel-fold.ts` `user/message` 处理器）：turn 打开期间到达的 `source.kind==='user'` 消息直接追加为当前 turn 的 `user` stream part（`requestId=source.rpcId`，与 echo `messageRef` 对齐）；非 user 来源（runtime-context 等注入上下文）不再进入 user part 通道。`MAX_STREAM_TURNS=12` 窗口内多 turn 各自认领自己的 prompt。
2. **follow 窗口**（`bridge-endpoints.ts`）：`turnWindow:{minMessages:1,minTurns:12}`，与 `MAX_STREAM_TURNS` 及历史 banner 阈值对齐——窗口内所有 turn 的 prompt 都可被 part 覆盖。
3. **echo 时间分置**（`session.ts` + `session-view.tsx` + 新 `session-transcript-coverage.ts`）：transcript 条目 `at` 字段透传到 `DesktopSession.messages`；覆盖判定与时序分置抽为纯函数 `uncoveredUserRowSplit`（paper-tiger <800 行纪律逼出的抽取，覆盖逻辑只有一个家）——早于窗口首 turn `startedAt` 的 uncovered echo 渲染在 turn stream 之前（恢复时序），其余保持在后（最新未落地事实语义不变）。

效果（对该会话重折叠推演）：3 个 turn 各自的 user part 由窗口内 `user/message` 认领 → 3 个 echo 全部 covered → uncovered=0 → 渲染序 `[u1,a1,u2,a2,u3,a3]`。

## Alternatives considered

- **只扩大 turnWindow**：不解决 fold 错挂——prompt 仍会进错误的 turn 或变成伪气泡。
- **只修 fold 不动窗口**：窗口=1 时只有最新 turn 的 prompt 可覆盖，更早 echo 仍 uncovered 堆叠。
- **uncovered 全部移到 turns 之前**：会破坏「发送后 turn 未落地时 echo 应出现在末尾」的实时语义；时间分置保留两侧正确性。
- **echo 与 part 按文本匹配覆盖**：已有兜底（`unclaimedUserTexts`），但 `messageRef`/`requestId` 精确匹配为主，文本匹配仅兜底——未改动。

## Consequences

- 真实序、多 turn、注入上下文三类场景由 spec 钉死：`session-channel.spec.ts` 新增真实序用例（turn 内 user/message 认领 + 注入 context 排除），`desktop-session-turn-stream.spec.tsx` 新增窗口前 echo 置前用例，`host-bridge-endpoints.spec.ts` 断言 turnWindow 已更新。
- 中 turn steering（turn 执行中追加 user/message）自然落在该 turn 的 user part 位置——渲染在对应 assistant part 之间，语义正确。
- 超过 12 turn 的会话：窗口外 echo 按时间置前，历史加载（banner）覆盖更早 turn——分层一致。
- `session.ts` 消息模型新增可选 `at` 字段；wire 兼容（旧 payload 无 `at` 时视为 `null`，落入「之后」分支——与旧行为一致）。
- packaged 0.2.1 不含本修复；生效于下个 DMG 批次。A31 composer 聚焦修复同批提交，packaged 复验一并进行。
