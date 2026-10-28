---
name: mid-turn-input-path-absent
description: 执行中追加输入为何在 Sage 不存在——三次误判的经过、isIdleFirstSend 的真实约束与 S07 三条叶的处置。当复核 S07、追加输入或 send 拒绝码时使用。
---

# 执行中追加输入在 Sage 不存在（2026-10-28）

- 受影响：`QDR.S07.followup.compose` / `.queued` / `.delivered`
- 关键代码：`apps/sage-shell/src/main/session-prompt-persistence.ts:86`
- 已登记行为：`apps/sage-shell/test/session-prompt-dispatch-e2e.spec.ts:324`

## 结论先行

**执行中发第二条消息一定被拒，这是设计，不是缺陷。**

```
refused / protected-effect-unavailable
```

空闲时发第二条可以成功（真机 2026-10-28 验证：`accepted`）。差别只在 `execution`。

因此 S07 三条叶——compose / queued / delivered——**在当前产品里无法出现**：它们都要求“回合执行中追加输入”，而那条路径不存在。

## 真实约束

`session-prompt-persistence.ts:86`：

```ts
if (!isIdleFirstSend(sendState)) return notIdle(sendState)
```

`isIdleFirstSend`（`session-prompt-dispatch.ts:54`）要求：

```ts
status.execution === 'idle'
  && status.paused === false
  && status.pending.length === 0
  && status.queue.occurrences.length === 0
```

执行中 → 四个条件之一不满足 → persist 拒绝。

测试文件里早已写明这条行为：

> The attempt stays open until the turn-close flow lands (registered follow-up): a second send fails closed at persist and never reaches the channel.

## 我在这轮里错了三次

如实记录，因为这三次都属于同一类错误：**把症状当根因**。

### 误判一：以为是 `bridge-stream-closed` 竞态

第一次真机取证时，探针给出 `bridge-stream-closed / stage: persistence`。我据此认定是并发流 abort 竞态。

**错。** `bridge-stream-closed` 是 `readQueue` 与 `session/follow` 各自读流时的附带现象；真正拦住发送的是 `isIdleFirstSend`，它跟流无关。

### 误判二：把 main 端 512 帧对齐成 256

我以为是两边常量不一致。改成 256 后**连第一次发送都被拒**——冷读需要更多帧才能 fold 出 `lastTurnEndEdge`。

已回退。

### 误判三：把 `bridge-stream-closed` 当成“正常结束”

改完后 fold 不完整却当作完整，`lastTurnEndEdge` 变成 undefined，**所有**发送被拒。

这是三次里最糟的：我把“失败”读成了“成功”。已回退。

三次之后按 AGENTS.md 的规矩停下来，重新从测试文件反查，才找到 `isIdleFirstSend`。

## 这一轮真正修好的只有一处

`composition.ts:1083` 的裸 `catch` 会把任何 prepare 异常压成 `protected-effect-unavailable`。现在加了探针（沿用 `SAGE_DISPATCH_PROBE`）：

```ts
} catch (error) {
  if (process.env.SAGE_DISPATCH_PROBE === '1') {
    console.error('PREPARE-PROBE', ...)
  }
  prepared = { state: 'refused', code: 'protected-effect-unavailable' }
}
```

**行为没变，只是原因可读了。** 正是靠它才排除掉 prepare 抛异常这条线。

## 那么缺的是什么

`session-turn-close` 已经实现并接线（`index.ts:886`），按 `attemptId` 收口，每次 attempt 独立。测试注释里说的 “registered follow-up” 其实已经落地。

**但 `isIdleFirstSend` 没有跟着放宽。**

因此现状是：回合结束后可以连发，回合执行中不行。源工作台 S07 承诺的正是后者。

## 若要补这条路径（未做）

方向是让执行中且 `mode === 'queue'` 的发送跳过 persist 的 idle 前置——这一轮不写新 revision，只把输入投进队列。

风险点已查清：`session-turn-close` 按 `attemptId` 绑定与收口，多 attempt 不会互相覆盖。所以技术上可行。

但那要改发送准入链的骨架，必须单独一轮做，并且需要真机验证「执行中追加不破坏 turn-close 对号」。本轮不做。

## S07 三条的处置

保持 `integrationStatus: pending`，blocker 写明：**产品路径不存在**，不是「待取证」，也不是「竞态」。

这个词的差别很重要：「待取证」暗示功能已在、只差证据；实际是功能没有。
