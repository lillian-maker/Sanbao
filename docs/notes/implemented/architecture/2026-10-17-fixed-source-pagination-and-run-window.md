# 固定源分页与运行窗口：四条跨边界证据关联修复

- 日期：2026-10-17
- 状态：implemented locally（A1b）
- 对应决策：[ADR-0366](../../../adr/ADR-0366.md)
- 前置：[ADR-0365](../../../adr/ADR-0365.md)（latest cut seam）

## Problem

A1a 恢复了 latest cut，但目标运行与跨 run 的证据关联仍各自读一页、按数组位置或问题文本关联，产生四类可复现错误（L2 compiled negatives，`a1b-current-negative-result.json`）：

1. **history detail / anchors locate**：一页 message 预算不足以覆盖一个被切开的 target run（pin 实测 run@6 跨 3 页），单页读取把“没读到”当成“不存在”。
2. **edits verify**：`unknown` 提交在 `hasMore=true` 的页上无匹配即被判 `not-delivered`；不完整页面不能证明任何 negative。
3. **model queue**：`foldWindow` 只用数组位置判断 recovery，后一 run 的 `assistant/message` 能把前一 run 的 retry 标成 `ready`。
4. **clarifications**：relay 丢弃 pinned `wait.callId`，结算用 `questionId` 重叠匹配；旧 run 复用同一 `q1` 时新 call 被旧 result 错误结算为 `effective`。
5. **approvals**：`ApprovalService` 在 waterfall 前铸 durable id 并写 `approval/asked`，但 request 事件不携带该 id；Sage relay 另铸 requestId。结算直接比较两个域，receipt 永不转 `effective`（L2 复现为永久 `accepted`）。

共同根因：跨边界读取不完整 + 身份/边界不可比较。分页不全时“没找到”被当成“不存在”；跨 run 的文本/数组位置被当成身份。

## Decision

### D1 · 共享固定源 page chain

`src/main/session-page-chain.ts`：首请求省略 cut，其后固定 `throughSeq + expectedSourceRef + beforeSeq`，最多 8 页。每页严格递增、按 seq 合并、重复 seq 必须完全一致；零记录 `hasMore`、`firstSeq=0`、游标不前进、cut/ref 漂移、单页超过 4096 记录、预算耗尽仍 `hasMore` 一律具名拒绝。链绝不返回“部分结果当成完整结论”。target 读取用 `source + beforeSeq` 从缓存 cut/ref 打开，首屏漂移同样拒绝。

### D2 · 运行窗口与游标

`src/main/session-run-window.ts`：run = `[turn/start seq, next turn/start seq)`；`turn/end` 只是证据不是边界；`runSeq` 是 start seq，`data.turn` 是元数据。缺失 `turn/start` 的前导片段属于更老的不完整 run，必须丢弃。list 至少知道 `maxRuns+1` 个 start 才停；显示 newest 50；`nextBeforeSeq` 是最老已展示 run 的 start，不是页首记录。51-run pin 反例：错误 cursor 0，正确 cursor 4。

### D3 · target window

target 必须是当前缓存 rows 中的 run；upper bound 是 next newer run start（最新 run 用 cut+1）。从 upper 向旧回溯到 target start，合并后精确 slice `[target, upper)`；窗口内第二个 start、缺 target start、源漂移、预算耗尽都保持 missing，且不清空已有 rows。

### D4 · edits：negative 需要完整链

positive `rpcId` 命中立即 `effective`；`not-delivered` 只在固定源链走到 `hasMore=false` 且无命中后成立；预算/漂移/畸形页保持原状态并返回 `edit-verify-incomplete`。`accepted` 未可见仍是 `accepted`。

### D5 · model queue：recovery 限制在 retry 自己的 run

只在该 retry 所属 `[start,next)` 内寻找 `assistant/message`，且双方都携带 `data.turn` 时必须一致；后一 run 不能证明前一 retry 恢复。闭合 turn 无 recovery 仍为 `unknown` verify-only。

### D6 · clarifications：durable callId + run 绑定

relay 保留 pinned `wait.callId`（`durableCallId`，仅 main 可见）；receipt 记录 `durableCallId + runSeq`。结算在同一 run 内按精确 callId 找唯一 `tool/call`，再要求同 run 的 `tool/result.message.callId`；无 callId 时只允许同 run 内唯一精确 question 批次。`questionId` 只在单次 call 内标识 answer item。

### D7 · approvals：run 内反查 durable asked id

receipt 记录 relay card 的 `toolName/callId/reason` 与 read 时绑定的 `runSeq`。结算在该 run 内按 callId（优先）或精确 `toolName+reason` 找唯一 `approval/asked`，再用其 `id` 匹配同 run 的 `approval/decided`。零或多候选保持 `accepted/unknown`；renderer 仍只见 relay requestId。read 在存在 live card 或待结算 receipt 时多一次 fixed-source 读取以绑定 run。

## Alternatives considered

- **提高单页 `maxMessages` 到覆盖任意 run**：拒绝。pin 的页预算是 message 数，run 可任意长；这是把概率当保证。
- **用 `data.turn` 当分页/身份**：拒绝。它是元数据，跨 run 不唯一。
- **用 `questionId`/`toolName+reason` 做全局身份**：拒绝。文本可复用；只允许在其 run 内且唯一时作 fallback。
- **把 relay requestId 冒充 durable approval id**：拒绝。两个域由不同组件铸造，事件不携带 durable id。
- **让 detail/locate 继续单页、returns missing**：拒绝。会把“分页不足”伪装成“运行不存在”。
- **在链外做 false-on-partial 重试**：拒绝。negative 只能来自完整有界链。

## Consequences

- history list/detail、anchors read/locate、edits verify、model queue、clarifications、approvals 全部走同一固定源链与运行窗口。
- history detail 与 anchors locate 现在要求先有本 store 的列表状态（target 必须是已展示 run）；无列表时返回 `history-run-not-in-page`。
- 8 页预算仍可能不足以覆盖极长 run；此时返回具名拒绝而非部分证据。
- `readSessionPages` 的 `satisfied` 早停只用于 list/target 正向命中；negative 结论一律要求链走完。
- 新增私有状态（cut/ref/run 绑定）随 matter/session 重绑丢弃；renderer DTO 未变。

## Verification

- `pnpm --dir apps/sage-shell typecheck`：exit 0。
- A1b 受影响集合（13 个 spec）：`152 passed (152)`。
- 全量 `pnpm --dir apps/sage-shell test`：`2455 passed | 1 failed | 1 skipped`；唯一失败为 `test/runtime-artifact-attestation.spec.ts`（并行会话 RD-6 的已提交用例，本批未触碰）。
- 新增 pin 形状反例：target run 跨 3 页重建 `[6,13)`；51-run cursor=4。
- 未运行：真实 Electron 会话日志；真实 Logto/工作区；`pnpm run gate` 结果按混合/单会话状态另行记录。
