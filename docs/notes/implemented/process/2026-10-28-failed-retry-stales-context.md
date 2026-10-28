---
name: failed-retry-stales-context
description: 失败后重发会新建 revision，使 renderer 的上下文代际过期，所有投影读被判 stale；给出真实机制、误判经过与已落地的可操作提示。当出现 projection-read-stale / active-context-stale，或复核失败重试路径时使用。
---

# 失败后重发会让上下文代际过期（2026-10-28）

- 症状码：`projection-read-stale`（`stage: fresh-scope`）、`active-context-stale`
- 代码：`projection-read-admission.ts:377-383`、`session-prompt-prepare.ts:108-120`
- 相关：[ADR-0328](../../../adr/ADR-0328.md)（failed-retry 需重新确认）、[ADR-0401](../../../adr/ADR-0401.md)（暴露该状态的改动）
- 前置记录：[turn-close 找不到 request](2026-10-28-turn-close-request-outside-turn.md)（另一个锁死形态，已修）

## 机制（实测闭环）

```
1. 回合失败                     -> attempt-failed 写入
2. matter 进入 failed-retry     -> ADR-0328：该修订不可运行
3. 用户再次发送                 -> prepare 判定 needed
4. 新建一条 revision            -> changeReason「失败修订后的再次确认：用户显式选择/输入即见证。」
5. contextGeneration 前进       -> 新修订对应新代际
6. renderer 仍持旧代际          -> 投影读的 fresh-scope 校验不通过
7. 所有投影读返回 stale         -> 界面看起来「什么都点不动」
```

事件库实证（matter `8bb042e9`，`sage-f1` 根）：

| 时间 | 事件 |
| --- | --- |
| 16:34:48.992 | matter-created |
| 16:34:48.992 | revision-entered |
| 16:34:49.839 | revision-entered |
| 16:34:50.398 | attempt-started |
| 16:34:53.530 | **attempt-failed** |
| 16:35:17.917 | **revision-entered**（changeReason = 失败修订后的再次确认） |
| 16:38:12.121 | attempt-started（重新选择之后） |

第 6 步之后，`/.sage/state`、`/.sage/session/attempt-status` **全部**返回
`projection-read-stale` —— 不只是发送，是整条读通道。

## 关键区分：stale 不是「失败必现」，而是「失败后重发」必现

同一根上的对照（matter `cf97bfa1`）：

- 第一回合正常，第二回合被 fixture 用 500 打失败
- attempt 正常收口（`active: null`、`last: failed`）
- **但失败之后没有再发**，所以没有新 revision、代际没动、投影读**正常**

所以触发条件是「**失败之后又发了一次**」，不是「失败本身」。
这一点必须先说清，否则会把它误记成「失败会锁死」。

## 恢复方式（已验证）

用正确代际重新选择即可，一次成功：

```
POST /.sage/context/select { matterId, expectedContextGeneration: 1 }
-> { state: 'selected', ... }
```

之后 attempt-status 恢复正常（`active: null`、`last: failed`），发送 `accepted`。

代价：用户必须知道「重新选择事项」这个动作。**而这正是原来的界面没说的事。**

## 我在这条上误判了两次

如实记录，因为两次都是同一类错误——**先下结论，后验证**。

### 误判一：说它「锁死 matter，比 S05 更值得修」

实测：attempt 正常收口，重选即恢复。不是锁死。

真正的锁死是 [`turn-close` 那条](2026-10-28-turn-close-request-outside-turn.md)
（attempt 永不收口、换根才能解），与这条不同。我把两者混为一谈。

### 误判二：以为「失败必现 stale」

实测：不重发就不 stale（matter `cf97bfa1` 的反例）。
触发条件是「失败 + 再发一次」。

两次都是拿单个样本外推成规律。第一条样本（`sage-s05`）恰好两条都撞上，
看起来像「失败即锁死」；对照样本一跑就破了。

## 已落地的修复（最小、文案层）

`product/app/desktop/page.tsx` 的 `ReadStatus`：`projection-read-stale` 不再落进
通用「读取被拒绝 + 显示 code」，而是给一句可执行的话：

> **事项已更新，需要重新选择**
> 本轮的修订已变化（失败后重新确认会产生新修订），当前页面持有的上下文已过期。
> 请在左侧事项列表重新选择该事项，再继续操作。

为什么只改文案不做自动重选：

- 「重新读取」按钮治不了它——代际是过期的那部分，重读还是旧代际
- 自动重选要动 renderer 的状态机（推断该选哪个代际），风险高于收益
- 用户知道发生了什么、该点哪里，就已经脱困

回归测试钉住这句话（`desktop-page.spec.tsx` 的
`names the recoverable action for projection-read-stale`），并断言它**不再**显示
「读取被拒绝」与裸 code。反证过：把条件改成永不命中，该用例即红。

## 未做

- **自动代际同步**：失败收口后主动把新代际推给 renderer。这才是根治，但要动状态机。
- **S05 三态取证**：它卡在同一个点上（每次制造失败都要手动重选），本轮的提示让这件事
  可做，但没有做。
