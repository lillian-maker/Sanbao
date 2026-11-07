---
title: 回合 tokens 用量读数落地：把已存在的投影接到用量页
doc_type: note
module: sage-shell
topic: turn-token-usage-readout
status: implemented
created: 2026-11-06
updated: 2026-11-06
owner: self
source: human+ai
---

# 回合 tokens 用量读数落地

- 日期：2026-11-06
- 决策依据：[ADR-0439](../../../adr/ADR-0439.md) D1–D7
- 前序：[B2 Note](2026-11-06-figma-final-b2-notifications-usage.md)（`usage` 三态投影、未决「真实用量 provider 仍未接」）
- 方案依据：[凭据与 Provider 设计](../../../specs/2026-11-06-model-credential-provider-access-design.md) 6.9.4

## Problem

B2 把 `usage` 打通成三态，但只能填 `unavailable`：`plan` 与 `resources` 没有 provider。B2 Note 把「真实用量 provider 仍未接」记为未决。

2026-11-06 第四轮端到端验收改变了前提：真实 AI 回合跑通（`lastTurnEnd: completed`、`endKind: completed`、125 字符回复、2752ms、0 次重试）。同一份 `/.sage/state` 里同时存在两条读数：

```json
{"sessionChannel":{"state":"read",
  "contextUsage":{"pressureTokens":6335,"contextWindow":1000000}},
 "usage":{"state":"unavailable","reason":"usage-provider-unavailable"}}
```

即：**tokens 已经在投影里，只是没人接到用量页**。而 `usage` 仍不可用，证明二者是两件独立的事。

`session-channel-fold.ts:223` 的 `contextPressureOf` 已实现该投影解析，并留有实测教训：wire 形状是 `{asOfSeq, values}`，`values` 按投影名取值；曾读 `projections.contextPressure` 匹配不到任何宿主实际发送的内容，导致 chip 在每个真实回合都缺席，而 fixture 用同样扁平形状，测试替这个 bug 背书。该函数已是唯一形状、无 fallback。

因此本次改动不是「造一个新指标」，而是**把一条已有的真实读数接到唯一缺的那个出口**。

## Decision

1. `contracts.ts` 新增 `UsageTokensStatus`（`read` / `unavailable` 两态）与 state 字段 `usageTokens`。不扩展 `UsageStatus.plan`（ADR-0439 D1）。
2. `composition.ts` 从 `sessionChannel.contextUsage` 组装，与会话头上下文 chip 同源（D2）。缺读数给原因码，不给 `0`（D3）。
3. `client.ts` 加 `DesktopUsageTokens`；`client-readout-parsers.ts` 加 `parseUsageTokens`，非法形状返回 `null`（D6）。
4. `usage-billing-page.tsx` 新增「本回合消耗」卡片，显式声明不等于套餐额度、不代表账单金额（D5）。
5. `contextUsage` 按不可信外部投影处理（D7）。

实施中 `composition` 曾因只判 `null` 而崩：测试 fixture 没提供 `contextUsage`，运行时拿到的是 `undefined`，`usage.pressureTokens` 抛 `Cannot read properties of undefined`。这是**我的边界判断错**，不是测试错。修法是把 `undefined` / `null` / 非对象统一视为「宿主什么都没说」，同时把两个数字过一遍 `Number.isSafeInteger` 校验后才采信。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 写入 `usage.plan.remaining` | 否决 | 用消耗量伪造剩余额度，用户在真实耗尽时仍看到有余量 |
| `UsageStatus.read` 上加 `tokens` 字段 | 否决 | 让 tokens 依附「额度已读」前提，而额度恰读不到（本机正是此情形） |
| 窗口写死常见值 | 否决 | 窗口是厂商事实；1000000 来自宿主，写死即造假 |
| 两值缺一整体 `unavailable` | 否决 | 丢掉已拿到的真实数字，比部分可用更差 |
| 从 DeepSeek 响应体 `usage` 直读 | 否决（本刀） | 该字段未进入本机投影；本刀按既有投影接线，不新增网络侧解析 |
| 另建 token 存储 | 否决 | 与 `contextPressure` 形成第二事实家（P-07 形态） |
| 顺带算额度 | 否决 | 无计费端点，只能造假 |

## Consequences

- 正面：用量页从「全部不可用」变为「tokens 真实 + 额度诚实不可用」。无计费端的安装也有真实信息可显示。
- 正面：tokens 与会话 chip 同源，两个面不可能打架。
- 正面：`usage` 契约未动，B2 的三态语义与断言全部保留。
- 负面/代价：`desktop-client.spec.ts` 两处整对象断言增加 `usageTokens` 键。**封闭键集断言保留，只补 fixture，未放宽**。
- 负面/代价：`readAt` 取投影组装时刻，与 `usage` 同写法，不是回合结束时刻。
- 未决：`plan` / `resources` 仍无 provider。
- 未决：tokens 是**上下文占用量**，不是计费 token 数；按量计费仍需厂商账单面。

## 机器可读决策

```json
{
  "decisions": [
    {"id":"N1","text":"usageTokens 从 sessionChannel.contextUsage 组装，与上下文 chip 同源。","constraints":["单源","不新建存储"]},
    {"id":"N2","text":"contextUsage 按不可信外部投影处理：undefined/null/非对象统一视为未提供。","constraints":["不做 null 单值判断","数字过 Number.isSafeInteger 校验"]},
    {"id":"N3","text":"封闭键集断言保留，只补 fixture 中的 usageTokens 键。","constraints":["不放宽断言","不删除既有键"]}
  ]
}
```
