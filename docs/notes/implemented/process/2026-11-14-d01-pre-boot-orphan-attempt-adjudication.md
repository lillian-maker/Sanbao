---
name: d01-pre-boot-orphan-attempt-adjudication
description: 回合中进程被杀且 turn/end 未持久化时，attempt 的基线 edge 与 fold 相同，close runner 按设计拒绝，旧代码没有任何兜底——matter 永久锁死。send-path reconcile 现在对「attempt 早于本进程启动」的孤儿做失败裁决。与 2026-10-28 stuck-attempt 记录是同症状不同根因。
---

# TODO-D01：崩溃窗口孤儿 attempt 的裁决（2026-11-14）

- 关联：[ADR-0293](../../../adr/ADR-0293.md)（send-path reconcile）、[ADR-0296](../../../adr/ADR-0296.md)（edge 基线）、[ADR-0347](../../../adr/ADR-0347.md)（turn 收口）、[2026-10-28-stuck-attempt-locks-matter](2026-10-28-stuck-attempt-locks-matter.md)（同症状前案）
- 证据：`.scratch/d01-repro/`（未跟踪）+ `packaging-sage/staging/verify-0.1.5-r5/`（verify-candidate 实跑）

## Problem

verify-candidate r5 实跑发现：回合执行中 `SIGKILL` 进程 → 重启后该 matter 的每次发送被 `protected-effect-unavailable`（stage=persistence）永久拒绝，composer 显示「控制操作暂不可用」。

实机复现（`SAGE_ROOT=/private/tmp/sage-d01-root`，真实 API 回合，`SAGE_TURN_CLOSE_DEBUG=1`）定位到具体关卡：

| 事实 | 读数 |
| --- | --- |
| attempt | `attempt:sage.28e27c56-…`，`observedTurnEndEdge` 基线 `27:completed` |
| fold | `lastTurnEndEdge: 27:completed`（被杀回合未产生任何新 edge） |
| close runner | 反复拒绝于 `attempt-edge`：`edge=27:completed baseline=27:completed` |
| dispatchUnknown | **无**——`attempt-dispatch-unknown` 事件从未写入（写它的进程先死了） |

根因：被杀回合若死在 turn/end 持久化之前，重启后 fold 仍显示**基线 edge**。close runner 的 stale-edge 守卫（ADR-0296，正确设计）拒绝闭合；旧 reconcile 只在 `dispatchUnknown` 标记存在时走孤儿裁决，而该标记的写入同样死于进程——**两个兜底都不存在时，attempt 永远 active**。

与 2026-10-28 前案的区别：那次 fold 有更新 edge（`175:completed > 80:completed`），runner 被调用但死于 `hasMatchingTurn`（已由 `558d14c6` 修复）。本次 fold 无新 edge，runner 根本走不到内部关卡——是**裁决路径缺失**，不是 runner 缺陷。

## Decision

`session-send-reconcile` 新增 `processStartedAt`（接线时取一次进程启动时刻）：

- attempt `startedAt < processStartedAt` ⇒ 该 attempt 的 dispatch 必然随旧进程死亡，结果不可证实——与 `dispatchUnknown` 同级的孤儿。
- fold 可读且 runner 拒绝 edge（无新 turn end 可观察）时，走 `closeOrphanUnknown` 写 `attempt-failed`，`source: 'runtime'`、reason「操作在持久化终态前随进程终止，结果无法证实」。
- `execution === 'executing'` 仍在最前返回：活回合绝不被裁决。
- `attemptStartedAt` 缺失或不早于启动时刻 ⇒ fail-closed，不裁决。
- `session-control-close` 的失败 outcome 增加 `source/reason/impact` 可选覆盖，默认文案不变。

`session-turn-close` 增加 `SAGE_TURN_CLOSE_DEBUG=1` 门控探针：每个 `return false` 报关卡名与关键值。本次定位全靠它，保留作同类缺陷的取证仪器，默认关闭零行为变化。

## Alternatives considered

- **启动时全量扫描孤儿 attempt**：更早自愈，但引入启动路径新写入时机；send-path 已是 ADR-0293 批准的修复点，复用其时机与幂等语义，爆炸半径更小。
- **给 interrupted evidence 加 predatesBoot 守卫**：方向相反——interrupted closer 只在重启后合成，本就隐含 pre-boot；本次缺口不在 runner 内部关卡，加守卫解决不了「无 edge 可 close」。
- **删除 stale-edge 守卫让 runner 强收**：违反 ADR-0296，会把「别的回合的 end」误记到本 attempt 名下，伪造证据。

## Consequences

- SIGKILL/断电/崩溃发生在回合中（无论 turn/end 是否持久化）后，下一次发送前 reconcile 自愈：孤儿 attempt 记 `attempt-failed`，发送放行。
- 实机验证（run5/phase5）：matter 打开即闭合孤儿（`attempt-failed` stream_version=10，reason 与裁决文案一致），随后真实 API 回合 `attempt-started`→`attempt-succeeded`，edge `37:completed`。
- 回归测试 2 条：pre-boot 孤儿被裁决失败；same-boot attempt 在 stale edge 下保持开启（fail-closed 不破）。
- 局限：fold 持续 `unavailable` 时不裁决——此时发送本身也不可用，锁死不造成额外伤害。
