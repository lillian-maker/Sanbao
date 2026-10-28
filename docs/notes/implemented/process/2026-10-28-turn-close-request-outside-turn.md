---
name: turn-close-request-outside-turn
description: 未收口 attempt 的根因——hasMatchingTurn 只在 turn/start..turn/end 之间找 rpcId，而追加输入让 attempt 自己的 user/message 落在 turn 之外。当出现 protected-effect-unavailable / stage=persistence 或复核 turn-close 时使用。
---

# turn-close 找不到 attempt 的请求，因为它落在 turn 之外（2026-10-28）

- 症状：`refused / protected-effect-unavailable`，探针 `stage: persistence`；该 matter 此后永久不可发送
- 定位手段：`SAGE_TURN_CLOSE_PROBE=1`（本轮临时加的探针，7 处 return + 一次深扫）
- 代码：`apps/sage-shell/src/main/session-turn-close.ts` 的 `hasMatchingTurn`
- 前置记录：[未收口的 attempt 永久锁住 matter](2026-10-28-stuck-attempt-locks-matter.md)（那篇停在「未定位」，本篇补上根因）

## 根因（已实测确认，非推断）

`hasMatchingTurn` 的匹配窗口是 `turn/end` 往前翻到 `turn/start`。它要求：

1. 该 turn 的 `turn/end` 的 seq 等于 edge 的 seq
2. 往前遇到的 `user/message` 的 `source.rpcId` 等于 `req-${attemptId}`
3. 且存在 `assistant/message` 的 seq > 该 `user/message` 的 seq

**问题在第 2 条：它假定「本 turn 内的 user/message 就是建立 attempt 的那条请求」。**

实测日志（`sage-a3`，attempt `sage.64f30956`，edge `118:completed`）：

```
seq 118  turn/end            reason=completed
seq 115  assistant/message
seq  94  user/message        rpcId=req-0a28b403-...   ← 追加输入，不是 attempt 的请求
seq  92  agent/inbox/spliced
seq  91  turn/start          turn=2
...
seq   8  user/message        rpcId=req-sage.64f30956  ← attempt 真正的请求，在 turn 之外
```

深扫结论：**attempt 的 rpcId 确实存在（seq 8），但它在 `turn/start`（seq 91）之前 83 个事件。**

`hasMatchingTurn` 在 seq 91 就 `return` 了，永远走不到 seq 8。

## 为什么这是「语义假设失效」而不是「代码写错」

改动前，一次 turn 只消费一条 user 消息，且那条必然就是建立 attempt 的请求。匹配窗口和语义一致。

执行中追加输入（ADR-0401）打破了这个前提：

| 事实 | 变化 |
| --- | --- |
| turn 内的 user/message | 从「恰好一条，且是 attempt 的请求」变成「可能是追加输入」 |
| attempt 的请求位置 | 从「turn 内」变成「可能是更早的 turn 或同一 turn 之外」 |
| 收口依据 | 原假设下唯一，现在不唯一 |

所以 `hasMatchingTurn` 的**实现没错，前提错了**。

## 一个必须说清的点：这是 ADR-0401 引入的吗

**不是引入的，是被它暴露的。**

证据：这个卡死状态在 2026-10-27（`sage-o04`，`edge: 108:interrupted`）就已发生过，那时 ADR-0401 还不存在。当时的处置是换数据根绕开，没有查根因。

但 ADR-0401 **让它更容易命中**：追加让 turn 内出现不属于 attempt 的 user/message，直接踩中前提失效。所以：

- 根因：`hasMatchingTurn` 的前提假设（先于 ADR-0401 存在）
- 触发频率：ADR-0401 提高了它

两者都要写，不能只说一半。

## 修法方向（未实现，需 owner 决定）

有三条路，代价不同：

### 方案 A：把匹配范围从「turn 内」放宽到「整个会话日志」

`hasMatchingTurn` 不再遇到 `turn/start` 就返回，而是继续往前翻，直到找到该 attempt 的 `source.rpcId`。

- 代价：分页可能很深（本例 83 个事件），需要增大页数与上限
- 风险：如果同一个 rpcId 出现多次（重发），匹配会变歧义
- 好处：语义最直接——「这次 attempt 的请求在日志里存在过」就够

### 方案 B：建立 attempt 时把请求的 seq 记进 attempt

`attempt-started` 事件里已经有 `observedTurnEndEdge`。再加一个 `requestSeq`，收口时直接按 seq 定位，不做字符串匹配。

- 代价：改领域事件 schema，需要兼容已有记录
- 风险：中等（schema 变更）
- 好处：收口不再依赖分页扫描，最稳

### 方案 C：收口判定改用 attempt-status 已有的 `evidence: turn-ended`

`attempt-status` 路由已经能独立得出 `evidence: turn-ended`（实测有值），说明另一条判定路径存在。让 turn-close 用它，绕开 `hasMatchingTurn`。

- 代价：需要确认那条路径的判定是否同样严格（是否会误收口）
- 风险：如果它比 `hasMatchingTurn` 松，会把不该收口的 attempt 收掉
- 好处：改动最小

**我倾向 B**：它把「这次 attempt 对应哪条请求」在建立时就钉死，之后任何分页深度都不影响收口。A 只是把窗口开大，问题会在更长会话里重现。

但 B 要改领域事件，必须要 owner 拍板。

## 本轮做了什么、没做什么

做了：

- 加探针（`SAGE_TURN_CLOSE_PROBE`），7 处 return 各具名，能直接读出停在哪一关
- 用深扫证明 attempt 的 rpcId 确实存在
- 定位到具体关卡与具体 seq 差

没做：

- **没有修**。三条修法都涉及语义或 schema 变更，需要决策。
- **探针没有删**。它是诊断工具，默认关闭；留在代码里需要一次清理提交，或直接转成正式能力。

## 复现步骤（下一个人可以直接照做）

1. 全新 `SAGE_ROOT` + materialize
2. `SAGE_TURN_CLOSE_PROBE=1` 启动
3. 建 matter、激活上下文、发一条会执行较久的任务
4. 执行中追加一条（queue）
5. 等回合结束 → attempt 卡住，普通发送被拒
6. 再发一次 → 日志出现 `TURN-CLOSE-PROBE turn-start-veto`，`requestSeq: null`
