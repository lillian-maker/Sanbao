---
name: mid-turn-send-blocked-by-stream-close
description: 回合执行中追加输入被 bridge-stream-closed 拒绝的真机发现，涵盖兜底码吞因、并发流竞态与三条取证受阻记录。当复核 S07 追加输入或排查 send 拒绝时使用。
---

# 执行中追加输入被流关闭拒绝（2026-10-28）

- 相关组：`QDR.S07.followup.*`（3 叶）、`QDR.S05.queue.pending`
- 取证轮次：第 1 批会话执行面取证
- 代码位置：`apps/sage-shell/src/host/bridge-endpoints.ts:1783`、`appservice/composition.ts:1078`

## 现象

回合执行中发送第二条消息（`mode: 'queue'`），被拒绝：

```
200 {"state":"refused","code":"protected-effect-unavailable"}
```

同一时刻 `sessionChannel` 读数：`execution: executing`，`pending: []`，`queue.occurrences: []`。

**结果**：S07 的 compose / queued / delivered 三条叶在真机上永远无法出现，`pending[]` 与 `queue.occurrences[]` 恒为空。

## 真实原因（兜底码掩盖的三层）

### 第一层：`protected-effect-unavailable` 是兜底

`composition.ts:1078` 的 `prepareSessionPrompt` 调用被裸 `catch` 包住：

```ts
try {
  prepared = await options.prepareSessionPrompt({ matterRef, text })
} catch {
  prepared = { state: 'refused', code: 'protected-effect-unavailable' }
}
```

任何异常都变成同一个码。**真实原因不可读。**

### 第二层：准入链路的 persistence 阶段拒绝

打开探针（`SAGE_DISPATCH_PROBE=1`）后拿到：

```json
{"state":"unavailable","code":"bridge-stream-closed","stage":"persistence","retryable":true}
```

不是策略拒绝，是**流已关闭**。

### 第三层：并发流的 abort 竞态

`bridge-endpoints.ts:1783` 在 `emit(frame)` 失败时答 `bridge-stream-closed`。该函数用 `finally { cancellation.abort() }` 收尾。

第一次 send 建立流并开始消费；第二次 send 并发订阅同一 follow 源时，第一次的 `finally` 已经 `abort()` 掉共享迭代器，第二次 `emit` 必然失败。

**这不是等待窗口太短**：轮询确认第一回合仍在 `executing` 时发第二条，仍然被拒。

## 本轮修了什么

只加了**探针**，没有改行为：

```ts
} catch (error) {
  if (process.env.SAGE_DISPATCH_PROBE === '1') {
    console.error('PREPARE-PROBE', error instanceof Error ? `${error.name}: ${error.message}` : String(error))
  }
  prepared = { state: 'refused', code: 'protected-effect-unavailable' }
}
```

沿用既有的 `SAGE_DISPATCH_PROBE` 开关（`composition.ts:1098` 的 `ADMISSION-PROBE` 同款）。

**为什么不在本轮修竞态**：改的是流生命周期（谁拥有迭代器、何时 abort），影响所有并发 send 与 SSE 订阅。这类改动必须单独一个任务、单独一轮真机验证，不能夹在取证里做。

## 受影响的三条叶

| 叶 | 为什么无法取证 |
| --- | --- |
| `S07.followup.compose` | 输入进不了 `pending[]` |
| `S07.followup.queued` | 进不了 `queue.occurrences[]` |
| `S07.followup.delivered` | 没有输入可被送达 |

`S05.queue.pending` 也受阻：排队需要 >1 个并发请求。

## 这与 P-52 是同一类

兜底码 `protected-effect-unavailable` 把「流被并发 abort」说成「保护效果不可用」。用户与维护者都读不出该做什么。

`protected-effect-admission.ts:604` 已经为此留了口子——persist 步骤可以带自己的具名 code：

> The persist step can carry its own named cause … Forwarding it keeps "your data root is wrong" from arriving as a generic retryable unavailable.

但 `bridge-stream-closed` 是从 provider 层抛上来的，没有走这条具名通道。

## 下一步

1. **单独任务修竞态**：让并发的 send 各自持有一个独立的 follow 迭代器，或把 `abort()` 收窄到只关闭自己那一份。
2. 修好后 S07 三条叶才能取证。
3. 在那之前，这三条叶保持 `integrationStatus: pending`，blocker 写明真实原因。
