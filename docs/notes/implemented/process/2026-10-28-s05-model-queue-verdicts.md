---
name: s05-model-queue-verdicts
description: S05 三条模型排队状态的取证边界——waiting/retrying/ready 各自需要什么真实事实、为什么都构造不出来、以及原 blocker 的错误判断如何被纠正。当复核 S05 或判断模型排队裁决时使用。
---

# S05 模型排队三态：能证明什么，不能证明什么（2026-10-28）

- 受影响：`QDR.S05.queue.pending` / `QDR.S05.queue.retrying` / `QDR.S05.queue.ready`
- 代码：`apps/sage-shell/src/main/model-queue.ts:148-166`
- 界面文案：`apps/sage-shell/src/product/app/session-view.tsx:691-693`

## 先纠正一条错误的 blocker

`QDR.S05.queue.pending` 原 blocker 写：

> 执行中追加输入的产品路径不存在……`isIdleFirstSend` 要求 `execution==='idle'`

**这个判断是错的。** S05 三条读的是 `modelQueue.verdict`，它的产生条件与执行中追加毫无关系。

真实条件是 `foldWindow` 折出的两件事：

| 事实 | 来源事件 |
| --- | --- |
| `retries.length > 0` | 基座写下的 `llm/retry`（含 attempt/maxRetries、delayMs、provider、failureCode） |
| `folded.turnOpen` | 本轮 `turn/start` 未配对 `turn/end` |
| `last.started` | 基座写下的 `llm/retry-started`（等待成功，下一次尝试已开始） |
| `folded.recovered` | 重试之后该轮已有输出 |

三个 verdict 的真值表（`model-queue.ts:156-166`）：

| verdict | 条件 |
| --- | --- |
| `ready` | `last.started && recovered` |
| `retrying` | `last.started && turnOpen` |
| `waiting` | `!last.started && turnOpen` |
| `unknown` | 重试落在已关闭的轮里——结果未知，只核验，不声称失败、不给重试按钮 |
| `idle` | `retries.length === 0` |

## 为什么三条都构造不出来

**它们都需要一次真实的模型派发失败。** 正常 provider 不会失败，Sage 也没有「注入失败」的入口——这是对的，产品不该有这种开关。

本轮实测：`sage-a4` 上连续跑了 4 个真实回合（含长文生成、网页检索/抓取），`modelQueue` 始终是：

```json
{"state":"read","verdict":"idle","retries":[],"verifyOnly":false,"reason":null,"at":null}
```

`retries` 恒为空，因为基座没有理由写 `llm/retry`。

## 因此这三条的正确处置

不是「未取证」——是**「取证条件在产品里不可达」**。

区分很重要：

- 「未取证」暗示补一次真机读数就能收
- 「不可达」说明必须先有真实失败，而真实失败不可制造

按 ADR-0379 D2 的口径，这一组应判为 `not-applicable`（前件为假），而不是无限期 `pending`。

但本轮**没有**改 applicability：判 N/A 需要 owner 确认「产品不承担这条状态的取证责任」，我不替 owner 下这个结论。已把 blocker 改成准确的表述。

## 呈现机制是存在的

`sage-shell-quality` 的测试覆盖了 `model-queue.ts` 的三个 verdict 分支（单测可通过构造事件流驱动），`session-view.tsx:691-693` 有对应文案。所以：

- 判定逻辑：有测试
- 界面文案：有实现
- 真机读数：**没有，且构造不出来**

这三层要分开写，不能拿「有测试」冒充「真机验过」。

## 若要真正关掉这三条

两条路，都需要 owner 决定：

1. **判 N/A**：承认产品不承担「真实 provider 失败」的取证责任，前件为假。
2. **建受控失败通道**：在受控内测里允许指定一个会失败的 provider 路由，用它驱动真实重试。代价是产品多一个危险开关，且必须保证它不进公开构建。
