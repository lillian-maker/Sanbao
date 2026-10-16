---
title: 首条 idle 消息的同请求回合与持久回复收口
doc_type: architecture
module: sage-shell
topic: idle-send-durable-turn-admission
status: stable
created: 2026-10-14
updated: 2026-10-16
owner: self
source: human+ai
---

# 首条 idle 消息的同请求回合与持久回复收口

- 决策：[ADR-0349](../../../adr/ADR-0349.md)
- 主线：[P0 tickets](../../../plans/2026-10-14-sage-ai-session-and-rea-p0-tickets.md#p0-a2--一次-idle-queue-send-与-durable-reply-closure)

## Problem

`session/send accepted` 只证明入 Inbox。旧 observer 只看比 Attempt baseline 更新的 `turn/end` edge，就可能把另一条消息的完成误记为本次成功。它还在 closure 之前推进内存 cursor；写失败后不再核对同一 edge。

当前 DSH pin 的 Inbox 和 `session/page` 与旧 Sage parser 不同。Inbox 位于 `value.projections[sessionId].values.inbox`；请求 ID 是 user source 的 `rpcId`；page 接受 `throughSeq:-1`、`beforeSeq`，连续 assistant delta 可以压成 `type:'chunks'`。更关键的是 `session/page` 读 live-preferred `Session.snapshotEvents()`；它能看见还未 flush 的 `turn/end`。只读 page 不等于持久可读。

## Decision

1. P0 首条消息只允许 idle queue。Attempt append 前两次读取当前 channel 的 execution/pause/pending/queue；dispatch 前再次核对。executing、steer、未读到完整状态或已有待处理输入时不发送。
2. Channel requestId 从 service-issued Attempt ID 派生。accepted receipt 必须带相同 ID 和 `mode:'queue'`。post-persistence 确定性拒绝通过同一 `attempt-failed` 收口；写入不可证和 channel throw 保持 unknown 与 active Attempt，不自动重派。
3. `session/page` 按最多八页核对 bounded 原始 records。只有同一 `source.rpcId` 的 user/message、同一 turn 的 completed end、非空非 interrupted assistant/message 都成立，才可考虑成功。压缩 chunk run 只贡献序号范围，不冒充 assistant reply。缺页、坏序号、另一个 turn 或无回复均留 open。
4. Host 内部新增 `session/durable-end` 只读端口。它以当前 pin 的 `sessionPersistence.open(sessionId, 'read')` 取得读柄，再以 `handle.read(endSeq, 1)` 核查指定 seq/kind 的 turn end 是否在已持久化连续前缀，只回 `{persisted:true}`。它不 flush、不返回原始日志。`handle.close()` 在 `finally` 执行。（A2-T1/T2 实测：pin 0.2.0-rc.2 本次可用的读路径是 `open` → `handle.read`（→ `handle.close`）；不存在 `readFrom`。）Main 从既有 matter→session binding 获取 Session ID；page 与 proof 必须绑定同一 ID。写 `attempt-succeeded` 或 runtime failure 前，必须确认精确 `turn/end` seq/kind 已持久化。`close()` 只有在 domain append 证明成功后返回 true。Observer 只在 true 时推进内存 edge cursor。
5. 实际 provider/model 的证据来源是该 turn 的 `request/header`。当前 `attempt-started.executionSnapshot` 仍以静态 requirement 生成，不能宣称代表当次 effective model。P0 真实回合验收必须独立读取 header 并对账；若不相等，保留不一致且不冒充闭环。

## Alternatives considered

- 只看 `turn/end`：无法归属请求或证明回复。
- 把 live-preferred `session/page` 称为 durable：它不等待持久 flush。
- 在只读核对时强制 flush：会把观测操作变成写入，并掩盖落盘时机。
- 从 renderer streaming 文本或今天的模型默认值回填执行事实：两者均非本次持久回合证据。
- closure 失败后照常推进 observer cursor 或重发请求：会丢失核对机会或重复外部副作用。

## Consequences

- 没有持久化 end 或没有完整同请求 reply 时，Attempt 保持 open。后续重新读取可核对相同 edge；进程重启可按 store 与同一 session binding 重试核对。
- `session/durable-end` 的拒绝不泄漏会话文本、机器路径或 raw provider 错误。Host 缺 persistence/provider 时 fail closed。
- `accepted`、turn end、静态 requirement 和单元测试通过都不能单独宣告 P0-A2 的真实模型回合完成。installed Electron、有效模型凭据、实际 header 与第二进程读回仍待实测。

## Verification

- Red：旧代码把其他 rpcId、其他 turn、无 assistant 的 completed 误收口；缺 `readSendState` 时旧 accepted E2E 曾拒绝；pin 合法 packed chunk 阻断 closure；live-only end 即使未持久化也提前成功。新增负例逐项复现。
- Green：A2 与 Host focused 4 files / 102 tests；新增 `session/durable-end` 负例 3/3；当前源码 `pnpm --dir apps/sage-shell test` 为 248 files / 2372 passed / 1 skipped；`pnpm --dir apps/sage-shell typecheck` 通过。
- `pnpm run gate:strict` 从仓根返回 32/32、0 skipped、323/323 objects；`sage-route-authority.test.mjs` 60/60，含移除持久化 proof 与 Session binding 的变异。
- 上述是本地源码与假 Host 的测试证据。真实 pin Host 日志、同一安装副本的模型 completed turn、实际 request/header、第二进程回读、新 DMG 尚未验收。
