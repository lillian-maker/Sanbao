# Session 历史读取恢复 latest cut：Host-owned observation seam

- 日期：2026-10-17
- 状态：implemented locally（A1a）；A1b target-run window 未实施
- 对应决策：[ADR-0365](../../../adr/ADR-0365.md)
- 范围：`src/host/session-page.ts`、`src/host/bridge-endpoints.ts`、`src/host/index.ts`、`src/profile/layout.ts` 与六个 latest 读取 store

## Problem

`session/page` 把 `throughSeq` 定为必填，Sage 的 latest 读取统一传 `-1`。当前 pin（`@deepseek-ai/dsh-api-session-controller@0.2.0-rc.2`）的 `paginate` 对 `throughSeq: -1` 计算 `end = min(0, beforeSeq ?? 0) = 0`，因此在非空日志上返回空页；`-1` 只对空日志成立。受影响的 latest 路径共六处：history list、anchors read、edits verify、approvals settlement、clarifications page facts、model queue。`side-chats` 对负 cursor 钳制到 `0`，同源地把“尚未观察”的 fold 读成空前缀。history detail 与 anchors locate 另以 `-1 + beforeSeq: runSeq` 试图读目标运行，同样恒空。

L2 复现证据（`a1b-current-negative-result.json`，编译产物直跑）显示四处行为错误：edits 把 unknown 判成 not-delivered；model queue 把后一 run 的消息当作前一 run 的 recovery；clarification 用旧 run 的 result 结算；approval receipt 永不转 effective。前两处属于本票的 latest 缺失；后两处另有身份关联缺陷，属 A1b。

`SessionPersistenceRevision`（JSONL 实现为 `dev:ino:size:mtimeNs:ctimeNs`）含机器文件系统元数据，不能跨 bridge；`source: 'live' | 'prepared'` 加 cursor 也不能证明 log incarnation。

## Decision

### D1 · 显式 cut 保留 controller，省略 cut 走公开 observation seam

`session/page` 输入改为 required `sessionId`，optional `throughSeq`、`beforeSeq`、`maxMessages`、`expectedSourceRef`。显式 cut 且无 `expectedSourceRef` 仍转发 `SessionController.page()`（`session-channel` follow cursor、`session-turn-close` endSeq 不动）。省略 cut 时调用 `ctx.get('sessionQuery').observeSession(sessionId, { signal, projectionMode: 'none' })` 取一份 immutable observation，在同一 lease 内分页。

### D2 · 分页语义按 pin 复刻，不发明第二套

`maxMessages` 只计 `surfaceOp === 'append'` 的 `user/message` / `assistant/message`；`sourceEventSeqs` 把 cut 前移到最小 source seq；`beforeSeq` 排他；`hasMore = cut > 0`；records 只发 `{ type: 'event', event }`。该实现直接对照 pin 的 `paginate()` / `pageRecords()`，不是重新设计。

### D3 · `sourceRef` 是 per-boot opaque header HMAC

Host 每次 boot 生成 32 随机字节，`sourceRef = base64url(HMAC-SHA-256(key, versioned tuple(header, inheritedEventCount)))`。header 含 `cwd` 与 lineage；raw revision、cwd、source、key 均不跨 bridge。显式 cut 加 `expectedSourceRef` 的续页必须匹配，否则 `bridge-session-page-source-mismatch`。append 不改 ref；header/cwd/lineage/inheritedEventCount 变化则拒绝。

### D4 · 六个 latest caller 同批切换，target 路径留给 A1b

history list、anchors read、edits verify、approvals settlement、clarifications page facts、model queue 改为省略 cut；`side-chats` 负 cursor 省略、非负 cursor 保留显式 cut。history detail 与 anchors locate 继续显式 `-1`（仍是已知缺失），A1b 以固定 source 的 target-run window 替换。

### D5 · 新 Host 文件进入 materialization 清单

`layout.spec` 要求 `lib/host/**` 全部登记在 `HOST_LIB_FILES`；新增 `host/session-page.js` 一行，避免 profile materialization 静默漏文件。

## Alternatives considered

- **放宽 `SessionControllerProvider.page()` 接受省略 cut**：拒绝。pinned public 方法拒绝缺省值，Sage 不能描述一个基座不存在的能力。
- **返回 raw `SessionPersistenceRevision`**：拒绝。含机器文件系统元数据。
- **用 `source + cursor` 当 source identity**：拒绝。它们只描述来源类别与 cut，不标识 incarnation。
- **每页哈希完整 event prefix**：拒绝。O(log) 每页重复计算，且在 append-only 合同下无新增保证。
- **跨请求保留 observation lease 注册表**：拒绝。需要 owner、release、TTL、eviction 状态，放弃分页会搁置容量。
- **把 `sourceRef` 或其 HMAC key 持久化以支持重启后续页**：拒绝。引入 durable cursor/key 生命周期，超出本批治理范围；Host 重启后 Main 丢弃旧 chain 重新 latest read。
- **detail/locate 在本批一并改字符串**：拒绝。目标运行需要固定 source 的多页窗口；单页替换只会把“恒空”换成“偶发可见”，把 A1b 的 Red 藏起来。

## Consequences

- latest 读取在非空日志上恢复正确；空日志仍解析为 `resolvedThroughSeq = -1`。
- Renderer DTO 未变：`sourceRef`/`resolvedThroughSeq` 只由 Main 私有消费。
- 已知残留：history detail、anchors locate 仍返回 missing（A1b）；edits 的 incomplete-page negative、model-queue 的跨 run recovery、clarification 与 approval 的身份关联仍错误（A1b）。
- `sourceRef` 不支持跨 Host boot；重启后分页链必须重开。
- 对空或畸形 observation、subagent 地址、past cut、not-found 与 provider 失败均具名拒绝，并保证 lease 恰释放一次。

## Verification

- `pnpm --dir apps/sage-shell typecheck`：exit 0。
- A1a 受影响 9 个 spec：`124 passed (124)`。
- 全量 `pnpm --dir apps/sage-shell test`：`2438 passed | 3 failed`。其中 `test/layout.spec.ts` 的 host-scope 登记缺失由 D5 修复并复跑 Green（6/6）；另 2 例在 `test/runtime-artifact-attestation.spec.ts`（并行会话 RD-6 的在途改动，本批不含该文件）。
- 未运行：真实 Electron 产品路径、真实会话日志、`pnpm run gate`（共享工作树含并行会话未提交改动，结果不可归因；提交前由各自会话分别运行）。
