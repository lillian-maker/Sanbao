---
name: b-tier-observation-s12
description: S12 失败可解释的源工作台观察记录，涵盖四个可读状态的原文、Sage 现状缺口与落地形态判断。当实现 S12 或复核其分类词汇时使用。
---

# S12 观察：配额、限流、许可证与网络

- 分流依据：[32 条零叶伞行分流](2026-10-26-zero-leaf-triage-and-deferral.md) B 档
- 源工作台：`vendor/sanbao-prototype/src/pages/SessionResilienceWorkbench.tsx`（135 行）
- 相关更正：[分流文档里「全部只有静态锚点」是错的](2026-10-26-zero-leaf-triage-and-deferral.md)，30/32 组有可读实现

## 源实现（可读，非静态锚点）

`SESSION_RESILIENCE_ENTRIES` 里 `group === 'S12'` 的四条：

| view | label | title | description（节选） |
| --- | --- | --- | --- |
| `quota-exhausted` | 配额耗尽 | 当前配额暂不可用 | 保留草稿与任务说明，等待可用条件恢复后再决定是否继续。 |
| `model-throttled` | 模型限制 | 模型请求暂受频率限制 | 任务没有被重新发送。界面把等待、取消和恢复路径留在同一处。 |
| `license-unavailable` | 许可证不可用 | 尚无可用的任务许可证 | 在确认可用权限前，不把任务继续、切换模型或生成产物写成已经完成。 |
| `network-offline` | 网络不可用 | 当前无法访问任务所需网络 | 草稿保留在当前原型内，可先返回任务摘要，不执行任何连接检测。 |

每条另有 `impact`（说明本原型没做什么：没读账号余额、没选模型、没访问网络）与 `action`（统一的「查看本地恢复方式」）。

## Sage 现状缺口

Sage 已有 `attempt-failed` 事件，带三个字段：

```ts
source: 'runtime' | 'tool' | 'profile-generation' | 'execution-snapshot-changed' | 'other'
reason: string
impact: string
```

缺口有三处：

1. **`source` 是内部归因，不是用户分类。** `runtime` 既可能是配额也可能是限流，用户看不出该怎么处理。
2. **UI 完全不展示 `reason` / `impact`。** 桌面只显示「尝试失败」四个字。
3. **没有恢复路径。** 源工作台每条都有 `action`，Sage 没有对应物。

## 判断：S12 该补什么

补的不是新模式，是**失败的用户可解释层**：

- 新增一个封闭的失败类别（`quota` / `throttled` / `license` / `network`），与现有 `source` 并存——`source` 答「谁出的问题」，类别答「用户能怎么办」。
- UI 用类别选文案与恢复动作，不是把 `reason` 原样抛给用户。
- **不编造恢复能力**：源工作台的 action 只是「查看本地恢复方式」。Sage 没有真实的额度查询或重连能力，那就如实说「本地没有可执行的恢复动作」，而不是画一个按钮。

最后一条是本组最容易被做错的地方：失败可解释 ≠ 失败可修复。

## 下一步

先确认 `attempt-failed` 的产生链路能否稳定拿到这四类信息，再决定类别是事件字段还是投影期派生。

## 数据源核实（决定 S12 能做到哪一步）

### 已有的

失败回合的 durability 里带 `reason.error: { code, message }`，`turnEndError()` 已能读出：

| 真实出现过的 code | 出处 |
| --- | --- |
| `TRANSPORT` | 消息传输失败（8 处） |
| `EPIPE` | 管道断开（6 处） |
| `TIMEOUT` | 流空闲超时 |
| `LLM_DOWN` | 模型不可用 |
| `MISSING_CREDENTIAL` | 缺凭证 |
| `EACCES` / `EROFS` | 文件权限 |
| `ASK_ABORTED` | 用户中止 |

### 没有的

`QUOTA_EXHAUSTED`、`RATE_LIMITED`、`LICENSE_UNAVAILABLE` 这三类在 Sage 的 code 集合里**不存在**。

唯一沾边的是 `sanbao-surface.ts` 的 `HostQuota { remaining, total }` 与 `readUsage()`，但它：

- 只在 `sanbao-surface` 内部声明；
- **没有接到任何 `/.sage/*` 路由**；
- `readUsage: 0` 在某个计数表里，说明它不在已接线的能力集合里。

也就是说：**「配额还剩多少」这个事实在 Sage 侧拿不到。**

## 结论：S12 不能照源工作台做四条

源工作台的四条是**静态 fixture 的文案**，不是从真实数据派生的。照抄会造出四种 Sage 无法判断的状态——正是 `fixture-not-business` 要消除的那类谎。

能如实做的是另外三件事：

1. **把已有的 `reason.error.code` 变成用户能读的分类。** `TRANSPORT` / `TIMEOUT` / `LLM_DOWN` / `MISSING_CREDENTIAL` / `EACCES` 是真实存在的，可以映射成「网络中断」「请求超时」「模型不可用」「缺少凭证」「本地文件不可写」。
2. **显示 `message` 与可执行的下一步。** 例如 `MISSING_CREDENTIAL` → 「去设置里配置凭证」；`EACCES` → 「检查本地目录权限」。这些都是 Sage 真实能指路的方向。
3. **对拿不到的四类如实说「不知道」**，而不是画一个假状态。

## 与分流文档的关系

分流把 S12 列为 B 档「失败可解释」。本次观察确认：**可解释的部分能做到；「配额/限流/许可证」三类做不到，因为没有数据源。**

这不是把 S12 降级，是把它的范围收窄到一个可验证的边界内——只解释 Sage 真的知道的失败。
