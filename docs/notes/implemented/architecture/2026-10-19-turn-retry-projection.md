---
title: 回合重试次数的产品面投影——fold 在 turnProcess 内保留 llm/retry 计数
doc_type: architecture
module: session
topic: turn-retry-projection
status: stable
created: 2026-10-19
updated: 2026-10-19
owner: self
source: ai
---

# 回合重试次数的产品面投影（ADR-0378）

## Problem

打包版首运闭环在同根、同产物、同驱动参数下跑 4 轮，3 成 1 败：成功轮 176.8 s / 209.3 s /
342.7 s，挂起轮 492.1 s 后仍未结束。挂起是间歇性的，不是确定性的。

源码核实后，最高概率的解释是「上游长尾延迟落在宽松的 retry 与 heartbeat 预算内，被驱动
480 秒 ceiling 截断」：`dsh-timeout/lib/index.js:74-115` 的定时器只在每次未完成的
`iterator.next()` 期间存在，SSE frame 与 heartbeat 都会 `pulse()` 重计时
（`dsh-llm-deepseek/lib/index.js:1768-1788`），且每次 `generate()` 新建 watchdog
（`:2110-2125`）。只要相邻活动间隔小于 300 秒，一个 step 可以合法地持续任意长时间。
**「480 秒不结束」不能证明死锁。**

判定这条解释需要一个读数：挂起轮的重试次数是否显著大于成功轮。

base 已经把重试写进 durable log——`dsh-llm-retry` 每次重试
`agent.session.append("llm/retry", {...})`（`lib/index.js:141`），随后 append
`"llm/retry-started"`（`:143`）。Sage 的 `foldSessionRecords` 已经收到全部事件，但
`applyEvent` 不处理这两个类型；它们走兜底分支静默穿过（只写 cursor，不增 `unapplied`）。

把打点直接塞进 `dsh-llm-deepseek` / `dsh-llm-retry` / `dsh-tool-skill` 不可行——它们在
`vendor/` 里，是只读 pin。

## Decision

在 `FoldTurnProcess` 内增加两个标量，随 `turnProcess` 一并投影。

1. `FoldTurnProcess` 增加 `retries: number` 与 `lastRetryAt: number | null`。
2. `applyEvent` 增加 `llm/retry` 分支：`retries + 1`；`lastRetryAt = eventTime(event)`。
3. **不折叠 `llm/retry-started`**：每次重试写两条记录，两条都计会让计数翻倍。
4. `turn/start` 处 `turnProcess` 整体重建（`session-channel.ts:373`），per-turn 归零免费。
5. 契约：`SessionChannelStatus.turnProcess` 增加可选 `retries?: number`、
   `lastRetryAt?: number | null`；`SessionRunDetailOutcome` 增加可选 `retries?: number`。
6. `retries` 缺省 `0`（不是 `null`），使成功轮与挂起轮可直接比较；`lastRetryAt` 缺省
   `null`，那是「没有重试」的有意义事实。
7. `session-history.ts` 的 `RunAccumulator` 同步计数，`detail` 组装处
   `...(run.retries > 0 ? { retries: run.retries } : {})` 透传——只在实际发生重试时出现。

**契约落位选择**：计数放 `turnProcess` 内，不放 `SessionChannelStatus` 顶层。顶层是整会话
累计值，会把健康轮与停滞轮平均成一个数，正好抹掉这个字段要携带的信号。

## Alternatives considered

| 方案 | 结论 |
| --- | --- |
| 放 `SessionChannelStatus` 顶层累计值 | 否决：跨轮平均，抹掉判别信号。 |
| 同时折叠 `llm/retry` 与 `llm/retry-started` | 否决：同一重试两条记录，计数翻倍。 |
| 在 vendor 的 adapter / retry / skill 包内插桩 | 否决：`vendor/` 只读 pin，改它破红线。 |
| 新增独立 route 暴露重试时间线 | 否决：信息已随 `/.sage/state` 与 history detail 在场。 |
| 读 `harness/sessions/` 原始日志取重试 | 否决：消息正文同处，被隐私边界挡住且不可自动化。 |
| 只改 `history.detail`，不动 live fold | 否决：挂起轮没有 `turn/end`，history 走不到；只有 live fold 能看见。 |

## Consequences

- 「挂起是否源于宽松重试」从推断变成可读读数。
- 契约只增可选字段；现有断言全部 `toMatchObject` 或属性访问，不受影响。
- **假阴性边界**：`llm/retry` 只在上游 provider 失败时产生。若挂起形态是「上游不返回、
  也不抛错」，两轮 `retries` 都是 0。这**不是**「没有重试」的证明，该情形需另配时间线仪器
  （SSE pulse 间隔）。
- `lastRetryAt` 来自日志自身的 `event.time`，不是本机时钟；跨进程比较时它才是可比事实。
- 不改变 `iterations` 语义（`steps > 0 ? steps : null`），不改变 `endKind` /
  `lastTurnEndEdge` 的 observer 合同。
