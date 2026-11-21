---
title: 会话 turn 流投影与消息流重构 W8——turn/part 序列事实上 wire、parts 穿插、审批澄清内联、回复操作单实现、composer 六态视觉
doc_type: decision-record
module: sage-shell
topic: session-turn-stream-w8
date: 2026-11-20
status: implemented
author: devin
---

# 会话 turn 流投影与消息流重构 W8

- ADR：[ADR-0513](../../../adr/ADR-0513.md)
- 计划：[2026-11-20-sage-desktop-uiux-deep-optimization.md](../../../plans/2026-11-20-sage-desktop-uiux-deep-optimization.md) W1 未做清单

## Problem

W1 阶段一交付会话面骨架后，消息流仍是按 turn 聚合的平铺 transcript：assistant 多 step 的正文揉成一段、reasoning 与工具活动分列他处、审批与澄清只能挤在顶部 pending 条。W1 评审把两项收口暂缓，原因一致——「投影按 turn 聚合，穿插会发明顺序事实」。要让 parts 按真实时序穿插，必须先让投影层携带 turn/part 级序列事实；要让审批澄清落在流中对应位置，必须先有可信的锚点（callId / runSeq+turn）。

## Decision

按 ADR-0513 D1–D5 执行：

1. **投影层**（main）：`session-channel-fold.ts` 新增有界 `fold.turns`——`turn/start` 认领待归属 user parts、`turn/end` 闭合、`tool/call`/`tool/result` 逐 part 维护、`assistant/message` 按内容序出 reasoning+text、`user/message` 全部进 pending。上限 12 turn / 48 part / 4 pending user，截断以 `partsTruncated` 显式携带。`turns` 随 `SessionChannelStatus` 上 wire，`streamBroken` 时置空。
2. **解析层**（renderer）：`session-turns.ts` 容错解析为 `DesktopTurnStream[]`；缺席/畸形 → `[]`，平铺 transcript 继续作完整记录。
3. **渲染层**：`session-turn-stream.tsx` `TurnStreamView` 按 turn 穿插——user part 用 `UserMessageItem` 同款、assistant parts 收进单个 `.assistant-message.turn-stream-body`、reasoning 折叠、tool 行独立。审批按 `callId` 锚到对应 tool part 后（`callId === null` 留 pending 条）；澄清按 `runSeq`+`turn` 锚到对应 part 后。截断与错误各出具名 note。仅最后 turn 挂回复操作尾部。
4. **单实现收口**：`ApprovalPendingCard`/`ClarificationPendingCard` 抽到 `session-control-sections.tsx` 供 section 与流内复用；新建 `session-reply-actions.tsx` `SessionReplyActions`，flat 与 stream 两路共用回复操作行；`DesktopApprovalCard` 补 `callId`（wire 本已携带）；`useSessionMessageFlags` 增按 ref 取 props 的访问器。`session-view.tsx` 962 → 796 行，回到 800 行约定内。
5. **composer 六态视觉**：`composer-state.ts` 新增 `composerStatusLineOf`——六态各自的诚实状态行（blocked 具名 gate 原因 `暂不可发送：…`，uncertain 与 pre-session 保留既有文案）；`.composer-status-line` 带 `data-composer-status`，paused/blocked 上 warning 色描边。文案推导抽进纯函数，`desktop-composer.tsx` 回到 798 行。

## Alternatives considered

- **继续用平铺 transcript + 顶部 pending 条**：零成本但正是 W1 评审判定的体验缺口——审批/澄清与触发它们的工具调用分离，长会话里用户要自己对号。
- **renderer 侧从 messages 数组推断顺序**：messages 已是 turn 聚合投影，推断即发明顺序事实——正是暂缓原因，否决。
- **审批/澄清无条件插到 turn 末尾**：无锚点时位置是猜的；`callId === null` 与 `turn === null` 的诚实归宿是留在 pending 条。
- **turns 与 flat transcript 同时渲染**：durable parts 与 messages 同源会双渲染；定为 turns 优先、空则回落 flat。

## Consequences

- 会话流呈现真实时序：user 提问 → reasoning → 工具活动 → 审批/澄清 → 正文 → 回复操作，审批澄清出现在触发位置而非顶部堆叠。
- 投影截断（12 turn/48 part）对超长会话只渲染尾部窗口，`partsTruncated` 明示；平铺 transcript 兜底保证 turns 缺席时不丢记录。
- `session-view.tsx` 回到 800 行约定内；回复操作行单实现，后续改动只动一处。
- 遗留：真实后端全链路截图（需登录态）仍挂起；DMG 实机走查覆盖真实数据下的穿插效果与六态视觉。

## Verification

- `pnpm exec tsc --noEmit`：0 error。
- `vitest run test/product-app/`：68 文件 752 用例全绿（含新 `desktop-session-turn-stream.spec.tsx` 8 用例、`desktop-session-turns.spec.ts`）。
- 主侧 `session-channel.spec.ts` 等 fold 覆盖批次：111+15 用例绿。
- `pnpm exec vitest run test/product-app/desktop-composer-v2.spec.tsx`：21 用例绿（含 W8-C 六态 describe）。
- `pnpm run gate`（quick）：见提交记录。
