---
name: stuck-attempt-locks-matter
description: 一条未收口的 attempt 会让整个 matter 永久不可发送，reconcile 四条件全满足仍不闭嘴。当出现 protected-effect-unavailable / stage=persistence、或复核 attempt 收口时使用。
---

# 未收口的 attempt 永久锁住 matter（2026-10-28，复发）

- 复现日期：2026-10-28（`sage-a2`），此前 2026-10-27 已发生过一次（`sage-o04`，`edge: 108:interrupted`）
- 症状码：`refused / protected-effect-unavailable`，探针 `stage: persistence`
- 相关：[ADR-0293](../../../adr/ADR-0293.md)（send-path reconcile）、[ADR-0296](../../../adr/ADR-0296.md)（turn-end edge 收口基线）、[ADR-0401](../../../adr/ADR-0401.md)（执行中追加，与本缺陷无关）

## 症状

一条 attempt 停在 open，之后该 matter 的**每一次**发送都被拒：

```
refused / protected-effect-unavailable
ADMISSION-PROBE { stage: "persistence" }
```

界面侧表现为发送按钮永远失败，没有可自愈的路径。

## 实测读数（sage-a2）

卡住的 attempt：

| 字段 | 值 |
| --- | --- |
| attemptId | `attempt:sage.e034b1a0-bd79-4931-af14-a45104b5ea39` |
| requestId | `req-sage.e034b1a0-bd79-4931-af14-a45104b5ea39` |
| observedTurnEndEdge（建立时基线） | `80:completed` |
| startedAt | `2026-10-28T11:49:35.971Z` |

同一时刻的通道状态：

| 字段 | 值 |
| --- | --- |
| execution | `idle` |
| lastTurnEnd | `completed` |
| lastTurnEndEdge | `175:completed` |
| reply.endKind | `completed` |
| reply 长度 | 1778 字 |

`attempt-status` 路由自己的读数也说这条该收口：

```json
{ "active": { "dispatchUnknown": false, "evidence": "turn-ended" } }
```

## reconcile 为什么没治好

`session-send-reconcile.ts:44-66` 的四个前置条件**全部满足**：

1. `attemptActive` = true ✓
2. `fold.state === 'read'`、`lastTurnEnd`、`lastTurnEndEdge` 都非空 ✓
3. `fold.execution !== 'executing'`（是 idle）✓
4. edge 比基线新：`turn-close.ts:179` 的 `endSeq > baselineSeq` → `175 > 80` = true ✓

它确实调用了 `close({ endKind: 'completed', edge: '175:completed' })`。

**close 内部仍然 return false。** 按 `session-turn-close.ts` 的顺序，剩下的关卡只可能是：

| 关卡 | 行 | 判据 | 本案例 |
| --- | --- | --- | --- |
| `attemptId` 存在且 edge 新 | 186 | — | 通过（已核算） |
| `SUCCESS_KINDS && reviewRequired` | 187 | 策略要求决策时成功收口被拒 | **未核实** |
| `hasMatchingTurn` | 190 | 按 requestId→rpcId→turn→durable assistant 匹配 | **未核实，最可疑** |
| `readPersistedTurnEnd` | 191 | 物理存储须含该 turn end | 未核实 |

**未定位到底哪一关。** 这是本记录最重要的一句：我停在了「四条件全满足但不收口」，没有继续钻 `hasMatchingTurn` 的匹配逻辑。不要把它写成「已定位到 hasMatchingTurn」——那是猜测。

## 为什么现在必须记下来

两个理由：

1. **复发**。2026-10-27 在 `sage-o04` 已发生过一次（当时留下 `edge: 108:interrupted`），当时的工作区是「换数据根绕开」。绕开不是修复，所以今天再犯。
2. **它会静默锁死用户**。没有 UI 提示「你的 matter 卡住了」，只有每次发送失败。用户无法自救，也无法理解。

## 与 ADR-0401 的关系

**无因果关系，但需要说清排除过程。**

ADR-0401 的追加分支**不建 attempt**（已取证：6 次发送 5 条 attempt-started，2 次发送 1 条）。它不会产生卡住的 attempt。

卡住的这条是 `req-sage.` 前缀，走的是原生 attempt 链。

**但仍不能完全排除**：我的改动是否影响了收口时机，证据不足。如实记为「不确定」，不写成「无关」。

## 下一步该做什么（未做）

要定位到具体关卡，需要：

1. 在干净根上复现（当前 `sage-a2` 已污染，不适合做根因实验）
2. 对 `hasMatchingTurn` 加临时探针，读出它停在哪一个 return
3. 若确认是 `hasMatchingTurn`，判断是分页上界不够、还是 rpcId 没有回填到 durable 记录
4. 修好后加一条回归测试：构造「turn 已结束但 attempt 未收口」的状态，断言下一次发送能自愈

## 第二次复现（sage-a3，2026-10-28 20:37）——决定性对照

同一个动作序列在全新数据根上再跑一遍，缺陷在**第一次回合结束后**立刻复现：

| 读数 | 值 |
| --- | --- |
| attemptId | `attempt:sage.64f30956-e53b-4989-9ec9-f24039af396e` |
| attempt-status.active | `{ dispatchUnknown: false, evidence: "turn-ended" }` |
| attempt-status.last | **null**（这一次从未收口成功过） |
| execution | idle |
| lastTurnEndEdge | `118:completed` |
| 事件库 | `attempt-started: 1`，**没有 attempt-succeeded** |

随后普通发送：

```
refused / protected-effect-unavailable
```

### 这次拿到了一组对照，它同时说明两件事

同一时刻、同一 matter：

| 动作 | 结果 | 原因 |
| --- | --- | --- |
| 普通发送（走 attempt 链） | **拒绝** | attempt 卡住，persist 阶段建不了新 attempt |
| 执行中追加（ADR-0401，不建 attempt） | **成功** | 不过 attempt 建立路径 |

所以：

1. **缺陷是稳定的，不是偶发。** 两次全新根、两次第一回合后即卡住。此前记的「复发」现在是「必现」。
2. **ADR-0401 恰好绕过了它。** 这不是设计目的，是副作用——但意味着用户至少有了一条不被锁死的输入路径。不要把这个副作用写成 ADR-0401 的功劳，它只是没踩进这个坑。

### 与 S07 取证的关系

S07 三叶的读数**不受这个缺陷影响**：追加路径不建 attempt，所以能正常排队、消费、送达。这一点在 `sage-a3` 上已完整验证（队列 1 → 0，回复含追加要求的内容）。

也就是说：取证有效，但取证所在 matter 的普通发送通道是坏的。两条事实要分开写，不能互相顶替。

## 已验证的绕开方式（不是修复）

换一个全新 `SAGE_ROOT` 与 workspace，重建 matter。代价是丢掉该 matter 的全部历史。

这条写在这里是为了让人知道现在能怎么办，不是为了让下一个人再绕一次。
