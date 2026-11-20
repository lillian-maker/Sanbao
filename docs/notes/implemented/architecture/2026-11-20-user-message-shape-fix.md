---
title: 运行详情缺用户输入修复——扁平 user/message 形状
doc_type: architecture
module: sage-shell
topic: user-message-shape
status: stable
created: 2026-11-20
updated: 2026-11-20
owner: self
source: human+ai
---

# 运行详情缺用户输入修复（ADR-0502）

- 日期：2026-11-20
- 状态：implemented
- 决策记录：[ADR-0502](../../../adr/ADR-0502.md)
- 来源：0.1.16 逐页验收发现

## Problem

0.1.16 实机验收时，所有真实回合的运行详情都显示「该运行没有记录用户输入」。根因：pin 的基座把 `user/message` 的消息本体平铺在 `event.data`，而 Sage 的三处读取器按 `data.message.content` 取文本——`textOf` 从未被调用。

- `session-history` 的 detail `userTexts`（本缺陷）。
- `runsOfRecords` 的 `firstUserText`（锚点预览恒空）。
- `session-channel-fold` 的 `user/message` 分支（重开会话的附件行缺失）。

测试 fixture 全部使用错误的嵌套形状，因此测试一直绿。

## Decision

1. 按事件类型取形状：`user/message` 读 `event.data.content`；assistant/system/tool 保持 `data.message`。不保留嵌套回退。
2. 人类消息判据 `source.kind === 'user'`：注入的 user/message（agent-instructions / runtime-context / skill-catalog）不显示为用户输入，也不占 4 条上限。
3. 折叠层同步修正附件行读取。
4. fixture 全部改为真实扁平形状，并新增注入过滤用例；修复以红绿证据留痕。
5. 不在范围：`turn/start` 之前的 mid-turn followup（ADR-0401）、纯附件消息文本、`agent/inbox/spliced` 回退。

## Alternatives considered

- **扁平 + 嵌套双读回退**：否决。基座从不产生嵌套形状，回退会让错误 fixture 继续成为唯一事实来源。
- **扩大运行窗口到 `turn/start` 之前**：否决。ADR-0401 已记录 followup 可能早于 turn/start 83 条事件，盲目扩窗会把其他 attempt 的消息算进本运行。
- **用 `agent/inbox/spliced` 兜底**：否决。它不在消息对齐分页的计数单位里，会重复计数并绕过窗口边界。
- **只修 detail**：否决。同根因的锚点预览与附件行会继续静默为空。

## Consequences

- 运行详情、锚点预览、重开会话附件行同时恢复。
- 真实日志回放：320 事件、22 条 user/message 的会话上，detail.userTexts 返回人类原文「回复一个字：好。」，runtime-context 与 skill-catalog 被排除。
- 红绿证据：回退读取器 → session-history 3 条、session-channel 1 条测试红；恢复即绿。
- 未覆盖的边界与 ADR 一致。
