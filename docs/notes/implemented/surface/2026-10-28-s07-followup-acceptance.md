---
name: s07-followup-acceptance
description: S07 执行中追加输入三叶（compose / queued / delivered）的真机验收与 owner 签字记录。当复核 S07、追加输入或做该组签字时使用。
---

# S07 执行中追加输入 · 真机验收与签字

- 证据包：[读数](evidence/2026-10-28-s07-followup-readings.json)
- 队列截图：[2026-10-28-s07-queued.png](evidence/2026-10-28-s07-queued.png)
- 实现决策：[ADR-0401](../../../adr/ADR-0401.md)
- 前置记录：[执行中追加输入的路径不存在](../process/2026-10-28-mid-turn-input-path-absent.md)（ADR 之前的状态）

## 采集条件

| 项 | 值 |
| --- | --- |
| 应用 | `SAGE_TRIAL_MODE=1`，规范 `0700` 数据根 `sage-a3` |
| 表面 | 产品运行时页面（`product/app/session-view.tsx`） |
| 触发 | 长任务执行中，用 `/.sage/session/send` 追加一条 `mode: queue` |
| 对照 | `sage-a2` 上同一路径发 `mode: steer`，验证队列位置区分 |

## 逐叶读数

### compose · 运行中追加输入（编辑区）

| 读数 | 值 |
| --- | --- |
| 首条发送 | `accepted` |
| 追加时 execution | `executing` |
| composer 可用 | 是 |
| 追加发送 | `accepted`，`mode: queue` |

composer 未因 `execution=executing` 而禁用：`session-view.tsx:189` 的 `send()` 只校验文本非空，不看执行状态。

### queued · 追加输入排队（队列快照）

| 读数 | 值 |
| --- | --- |
| 队列 state | `read` |
| occurrences | 1 |
| position | `queued` |
| preview | 追加：请补充红字发票的开具场景与冲红流程。 |

界面原样（截图同框显示底部「运行中」）：

```
队列（1）
追加：请补充红字发票的开具场景与冲红流程。   排队  编辑  移除
```

### delivered · 追加输入已送达

| 读数 | 值 |
| --- | --- |
| 队列 | 1 → 0 |
| 回合 | 转 `idle` |
| 回复长度 | 1792 字 |
| 含追加要求的内容 | 是（「红字」一节） |

## steer 对照（sage-a2）

同一路径发 `mode: steer`：`accepted`，`position: steering`，与 `queue` 的 `queued` 明确区分，且同样被本回合消费。

## 同一 matter 上的并行事实

取证所在 matter 的**普通发送通道**当时被既有的未收口 attempt 缺陷锁死。两条事实互相独立，不得互相顶替：

- 追加路径不建 attempt，因此不受影响，取证有效
- 普通发送被拒是另一个缺陷，已单独记录并修复：[turn-close 越过 turn/start](../process/2026-10-28-turn-close-request-outside-turn.md)

## owner 签字

owner 于 2026-10-28 确认证据并签字，三条叶转 `integrated`。

签字范围：`ui`、`electronAcceptance`、`visualAcceptance` 三维；证据来源为本页引用的读数与截图。

## 未覆盖

- 队列满时的拒绝话术（未构造满队列）
- 追加输入在停止/中断下的行为
- Run History 里追加记录的展示（ADR-0401 已定为「单列一节」，本轮未做该 UI 改动）
