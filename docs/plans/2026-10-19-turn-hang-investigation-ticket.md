---
title: 回合挂起取证票（带凭据根，2026-10-19）
doc_type: workflow
module: sage-shell
topic: turn-hang-investigation
status: draft
created: 2026-10-19
updated: 2026-10-19
owner: self
source: human+ai
---

# 回合挂起取证票（带凭据根）

- 来源：2026-10-19 打包版首运探针在**带凭据根**上的真实回合。证据目录：`tmp/outputs/trial-cred-probe-20261019/`、`tmp/outputs/trial-hang-stack-20261019/`。
- 本票只登记问题边界与下一步取证。**Decision 段待定，不提供解决方案。**

## Problem

### 观测事实

| 读数 | 值 | 证据 |
|---|---|---|
| `classification` | `accepted` | `packaged-first-run-result.json` |
| `turn/start` 已落 | `execution: 'executing'`（fold 的 `executingTurn` 只由 `turn/start` 置位，`session-channel.ts:343`） | 同上 |
| `turn/end` | 无（`turnEnd: null`，`attemptOutcome: null`） | 同上 |
| 尝试状态 | `active.evidence = 'turn-running'`；`closureTriggerReads = 249` | 同上 |
| 回合耗时 | `490.85 s` 未结束 | 同上 |
| 300 s 看门狗 | 未触发。实物核验：新产物 `dsh-llm-deepseek/lib/index.js:17` = `3e5`；`util/timeout/src/index.ts:153` 在 `next()` 入口 arm（首字节前也生效） | 探针 + 产物解包 |
| host 进程栈 | 240 s 样本 2533 个：`uv_run → uv__io_poll → kevent` 2471 个（97.5%）；全部 15 线程无一个在跑 JS | `tmp/outputs/trial-hang-stack-20261019/sample-240.txt` |
| 出网 | `nettop` 窗口 15:22–15:23:30（90 s）内零 TCP socket；仪器有阳性对照 | 探针日志 |

### 对照证据：挂起不是必现（**一次**成功，不是稳定性结论）

`tmp/outputs/trial-fd-probe-20261019/packaged-first-run-result.json`（打包版首运闭环第一次通过）：

| 字段 | 值 |
|---|---|
| `turnEnd` | `248:completed` |
| `attemptOutcome` | `succeeded` |
| `durable` | 三项全 true |
| `blockers` | `[]` |
| `endReason` | `completed` |
| provider / model | `deepseek-official` / `deepseek-flash` |
| endSeq / messages | 248 / 42 |
| `outputPreview` | 1744 字符真实回复 |
| 时长 | 209.3 s |
| 探针退出码 | 0 |

**读法**：同一根、同一产物的相邻轮次可以成功 ⇒ 挂起不是必现。这是**一次**成功；稳定性结论需等 3 轮复测（进行中）的读数。它同时把「某个固定 await 永久挂」从定论降为候选之一。

### 问题边界

- [事实] `turn/start` 已 append，回合未结束，看门狗未触发。
- [推断，高置信] 请求从未进入 fetch/stream 层：看门狗在 `next()` 入口 arm，若已进入流读取，300 s 内必产生具名 `TIMEOUT` 与 `turn/end` error；全程两者皆无。栈空闲读数与该推断一致（没有 JS 在算）。
- 在**挂起的那两轮**（host pid `82984` / `85942`）里，挂点位于 **`turn/start` 之后、fetch 之前** 的某处 await。这是按轮次的边界，不是「永远挂在这一步」——成功轮（pid `87537`）证明同一步骤可以走通。

### 已排除的假设与证据

| 假设 | 排除证据 |
|---|---|
| 网络慢 | 看门狗未触发（见上）；栈 97.5% 空闲。`nettop` 零 socket 是**弱旁证**——窗口只覆盖前 90 s、被测回合 490 s（见坑点 P-72 实例 ②），不是唯一依据。 |
| CPU 饥饿 / 微任务级联（P-52 形态） | 栈样本 97.5% 停在 `kevent`；无线程在跑 JS；与 P-52 的四签名（CPU 100%、inspector 超时、console 零输出、rAF 不跑）不同形。 |
| 无凭据 | 用户经 GUI 写入，`harness/.credentials.yaml` 161 B → 223 B（与 p4 一致）。对照：fresh 无凭据根 5 秒内以 `MISSING_CREDENTIAL` 失败（p5 读数）；带凭据根 490 s 不结束——两条不同路径。 |
| 无模型路由 | 该判定已由提出者撤回。`routes: []` 只表示无自定义 provider（`model-config.ts:76-101` 只遍历 `llm-pi-ai` 命名空间）；默认模型 `deepseek-official / deepseek-flash` 由 profile 模板提供，p4 的 history（`runSeq:4`）实际跑过。 |

### 待验假设与判定手段

1. **假设 A**：`turn/start` 之后、fetch 之前的某个 await 依赖一个永不到来的事件。候选：preStep waterfall / `systemPrompt.assemble` / `prepareRequest` waterfall。
   - ~~判定手段 1：证据文件补 `turnProcess`。~~ **已结案（2026-10-19）：`turnProcess` 已进证据，读数排除 preStep。**
     两轮挂起的 `iterations` 分别为 **2**（`trial-flake-20261019-r1`，492.1 s）与 **3**（`trial-turnprocess-probe-20261019`）。`iterations` 的表达式是 `steps > 0 ? steps : null`（`session-channel.ts`），所以两者都意味着 `steps > 0`，即**已越过 preStep 进入 `step()`**。
     **结论：假设 A 的前半（preStep / `systemPrompt.assemble` / `prepareRequest` waterfall）被排除。** 挂点收敛到 `step()` 内部。
   - 判定手段 2：上述 waterfall 的每个入口/出口打点；进入而未返回的那一步即挂点。**范围收窄：现在只需在 `step()` 内打点，不再需要覆盖 preStep。**
   - 遗留问题（新）：`turn/start` 之后走过了 2–3 个 step 才永久挂起，且看门狗未触发。挂点具体在哪个 step、哪个 await，仍未定位。

1b. **假设 A′（已提出，待验）**：挂起来自上游长尾延迟落在宽松的 retry 与 heartbeat 预算内，被驱动 480 s ceiling 截断，而不是产品死锁。
   - 依据：`dsh-timeout/lib/index.js:74-115` 的定时器只在每次未完成的 `iterator.next()` 期间存在，`pulse()` 会从头重计时；SSE frame 与 heartbeat 都触发 `pulse()`（`dsh-llm-deepseek/lib/index.js:1768-1788`）；watchdog 每次 `generate()` 新建（`:2110-2125`）；retry delay 不受上一个 watchdog 约束（`dsh-llm-retry/lib/index.js:116-173`），默认 `maxRetries=5` / `maxDelayMs=10000`（`dsh-llm/lib/index.js:247-266`）。
   - **后果：只要相邻活动间隔 < 300 s，一个 step 可以合法地持续任意长时间。「480 s 不结束」不能证明死锁。**
   - 判定手段：ADR-0378 的 `turnProcess.retries` / `lastRetryAt`。挂起轮重试次数显著大于成功轮 ⇒ A′ 成立。**注意假阴性**：`llm/retry` 只在上游 provider 失败时产生；若挂起形态是「上游不返回也不抛错」，两轮 `retries` 都是 0，这不构成「没有重试」的证明，需另配 SSE pulse 间隔仪器。
2. **假设 B**：看门狗从未 arm（`next()` 从未被调用），因此「未触发」不能单独否证网络路径——它与假设 A 一致，是同一事实的另一读法，不是替代解释。
   - 判定手段：在 `next()` 入口打点，确认 arm 是否发生。
3. **假设 C**：挂起是间歇性的——同一根、同一产物、相邻轮次可以成功。**已验证成立（2026-10-19）。**
   - 读数：4 轮中 3 成 1 败。R1 492.1 s 挂起；R2 342.7 s `196:completed`；R3 176.8 s `129:completed`；fd-probe 轮 209.3 s `248:completed`。
   - **附带结论：480 s 驱动窗口是必要最小值。** R2 用时 342.7 s，若窗口仍是 240 s，R2 会被误判成挂起（坑点 P-72）。
   - 未解释：三次成功的 `endSeq` 递减（248 → 196 → 129），同根复用而回合反而更短，与「日志膨胀导致变慢」方向相反。

## Decision

**待定。** 待定条件：

1. ~~`turnProcess.steps` 读数到手（判定手段 1）。~~ **已到手：2 与 3，排除 preStep。**
2. `step()` 内部的打点结果到手，挂点收敛到单一 await。**仍未完成。**
3. ~~3 轮复测结果到手（判定间歇性 / 确定性）。~~ **已到手：4 轮 3 成 1 败，间歇性成立。**

**当前状态：条件 1 与 3 已解除，条件 2 仍在。** 剩余唯一未完成的是 `step()` 内部的定位。

**优先验证方向已改变**：据 `dsh-timeout` / `dsh-llm-deepseek` / `dsh-llm-retry` 源码，一个 step 合法地超过 480 s 是可能的（假设 A′）。因此「产品死锁」不再是默认读法，**当前应称为 working but slow，直到 A′ 被 `retries` 读数证伪**。

不得以「请求慢」「网络问题」结案——两者都需先有读数，不是先有结论。

## Alternatives considered

| 读法 | 为什么不成立为结论 |
|---|---|
| 「回合只是慢，继续等」 | 看门狗在首字节前已 arm；若已进入流读取，300 s 内必触发具名超时。490 s 无超时说明未进入该层。 |
| 「`nettop` 零 socket 证明没有出网」 | 采样窗口只覆盖前 90 s，被测回合 490 s——窗口窄于被测对象（P-72 实例 ②）。只能写成「窗口内未观测到」。 |
| 「fresh 根无凭据与本次挂起是同一问题」 | fresh 根 5 秒 `MISSING_CREDENTIAL` 快速失败；本回合是带凭据根的 490 s 挂起。两条路径不同。 |
| 「`llm/stream` 前 flush 阻塞是唯一挂点」 | 同一根、同一产物已有一轮成功（pid `87537`），固定唯一挂点无法解释轮间差异。该读法降级为候选之一，与间歇性假设并列，不再是结论。 |

## Consequences

- 打包版首运闭环的 `send → turnEnd → durable` 段在带凭据根上无法收口；当前唯一绿的是 `accepted`。
- 300 s 看门狗在真实挂起路径上未触发：无论根因在哪，产品目前没有自动恢复，只能等外层探针超时。
- 取证缺口在前置：不补 `turnProcess`，preStep 与 `step()` 无法二分。
- 未决期间不得把本票的排除项（网络 / CPU / 凭据 / 路由）当结论复用；每次复跑须重取读数。
