---
title: 回合失败原因的产品面投影——fold 保留 code/message 两个标量
doc_type: architecture
module: session
topic: turn-error-projection
status: stable
created: 2026-10-19
updated: 2026-10-19
owner: self
source: ai
---

# 回合失败原因的产品面投影（ADR-0377）

## Problem

打包版首运 p5 实证：回合以 `17:error` 结束，但产品面读不到任何原因。renderer 只有
`endKind === 'error'` 一个布尔面（`reply.failed`），`history.detail` 只有 `endReason:'error'`
字符串。排障时「为什么 error」只能去读 session 日志——那是消息正文所在地，被隐私边界挡住。

信息并非不存在：vendor 在 durable log 里记录了完整结构化失败
`agent.ts:385` append `{turn, reason}`；error 变体携带 `LlmFailure` 全字段
（`llm/src/types.ts:41-55`：`message` / `code` / `status?` / `providerRetryAfterMs?` /
`requestId?`）。丢失发生在 Sage 侧投影：

1. `session-channel.ts` fold 的 `turn/end` 分支只取 `turnEndKind(data)`（即 `reason.kind`
   字符串），`reason.error` 整个对象丢弃；`Fold` 接口无任何 error 字段。
2. `session-history.ts` 的 `RunAccumulator` 同样只留 `endReason` kind。
3. `SessionReplyView`（`contracts.ts:886-892`）与 `SessionRunDetailOutcome`
   （`contracts.ts:1032`）的契约只声明 kind。

`2026-10-03-reply-actions-and-suggestions.md` 裁定的是 reply 四字段与 actions 词表，
没有讨论 error 明细——属当时范围裁剪，不是有记录的拒绝。

## Decision

只透传**两个标量**：`code` 与 `message`。

1. fold 层：`Fold` 增加 `lastTurnError: {code, message} | null`；`turn/end` 分支经新导出
   `turnEndError(data)` 读取 `reason.error`，形状不符（非 error / 缺字段）一律 null，
   不猜测。非 error 的 turn/end 置 null。
2. 契约层：`SessionReplyView` 与 `SessionRunDetailOutcome` 各增加可选
   `error?: { code, message }`。只增不改：现有四字段与 `endKind` 分支语义全部不动。
3. 投影层：reply 组装与 `SessionRunDetailOutcome` 组装透传该字段。
4. history 层：`RunAccumulator` 增加 `errorCode` / `errorMessage`，`turn/end` 折叠时填充。

**明确不透传**：`status` / `requestId` / provider 原始响应。理由：`status` 与
`requestId` 是机器路径面（provider 侧诊断凭据），产品面只需要「发生了什么类别 + 人话描述」；
需要全字段时走运维路径（session 日志授权读取），不走 renderer。

**不动**：`lastTurnEnd` / `lastTurnEndEdge` 语义（ADR-0293 observer 依赖 edge key 的
`${cursor}:${kind}` 形状）；renderer 分支逻辑（`endKind` 仍是唯一分支依据）。

## Alternatives considered

| 方案 | 结论 |
| --- | --- |
| 透传完整 `LlmFailure`（含 status/requestId） | 否决：机器路径面与隐私面扩大；renderer 没有合法消费场景；diagnostics 属运维接点。 |
| 在 renderer 侧拼 reason 文案（本地映射 code→文案） | 否决：文案与 code 的映射属投影层职责，renderer 保持纯分支（与 2026-10-03 Note 的「渲染面只画清单按钮」同一原则）。 |
| 新增 `/.sage/session/error` 之类的独立 route | 否决：信息已随 `/.sage/state` 的 reply 与 history detail 在场，加 route 违反 route matrix 最小面。 |
| 改 vendor 让 turn/end 记录精简 | 否决：durable log 的全字段是排障资产，不该为投影面裁剪证据。 |

## Consequences

- 失败回合的产品面读数从「error」变为「error + TRANSPORT + DeepSeek Messages transport
  failed」级别的可读事实；首运闭环与日常排障不再依赖 session 日志授权。
- 契约只增可选字段：`toEqual` 全对象断言会红——`test/reply-actions.spec.ts:114/123/140`
  与 `test/session-history.spec.ts` 全部用 `toMatchObject` 或属性访问，已核实不受影响；
  `test/app-service-wiring.spec.ts:174` 的字面量是**输入 fixture**（组装入参），不是断言，
  同样不受影响。
- `turnEndError` 与 `turnEndKind` 一样对形状不符 fail-open 到 null/`'ended'`——旧证据、
  字符串 reason、形状漂移都不会让 fold 抛错。
- 已知边界：`code`/`message` 是 provider 中性化的顶层失败（最后一跳），中间 5 次
  `llm/retry` 的失败序列不在此字段里；需要重试链时仍走日志授权路径。

## 机器可读决策

```json
{
  "adr": "ADR-0377",
  "decisions": [
    {
      "id": "D1",
      "text": "fold 保留 failed turn 的 code/message 两个标量并透传到 reply 与 history detail 的可选 error 字段。",
      "constraints": ["only code+message cross the boundary", "status/requestId stay in the log", "endKind/lastTurnEndEdge semantics unchanged"]
    }
  ]
}
```
