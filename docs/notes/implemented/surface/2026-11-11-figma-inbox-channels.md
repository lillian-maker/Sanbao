---
title: 收件渠道域——inbox/channels.json、/.sage/inbox/channels 单路由、S047 渠道区
doc_type: architecture
module: sage-shell
topic: figma-inbox-channels
status: stable
created: 2026-11-11
updated: 2026-11-11
owner: self
source: human+ai
---

# 收件渠道域——inbox/channels.json、/.sage/inbox/channels 单路由、S047 渠道区

对应 [ADR-0461](../../../adr/ADR-0461.md)。

## Problem

Figma 收件域（S047–S053）要求接入消息渠道。已批准决策（`.scratch/figma-sync/backend-plan.md` DB-5、`questions.md` Q-H2/Q-H3、`approval.json`）：

- 渠道 = 飞书 + 企业微信（微信即企业微信）。
- 唤醒 = 本地优先轮询；webhook 只作保留语义，本地不启用公网回调。
- 凭据不落领域仓库——走既有 instance-credential / OS keychain。
- 失败重试 = 指数退避上限；静默规则随渠道默认。

缺口：无渠道配置存储、无 `/.sage` 路由、S047 页只有事项分区行、无渠道 UI。

## Decision

1. 存储：`$SAGE_ROOT/inbox/channels.json`（schemaVersion `sage.inbox.channels.v1`，0600 原子写）。渠道记录 = `channelId(INB-)`/`type(feishu|wecom)`/`name`/`credentialsRef`/`wakePolicy`/`status`/`lastPollAt`/`lastError`/`createdAt`/`updatedAt`。容量上限 16。
2. `credentialsRef` 是**名称**而非值：语法与 `/.sage/credentials` 路由一致（`/^[A-Z][A-Z0-9_]*$/`）。渠道的复合密钥材料（如飞书 appId+appSecret）序列化进那一个 write-only 凭据值；领域文件里永远没有密钥。
3. `wakePolicy` 只持久化 `{mode:'poll', intervalSec}`（30–3600s，默认 300）。`webhook` 保留在枚举中，但路由 parser 与 store 读两侧都拒绝把它写进磁盘——启用公网回调是后续显式决策。
4. 路由：单路由 `GET/POST /.sage/inbox/channels`。GET 答 `{channels, capturedAt}`；POST 分派 `channel-create`/`channel-update`/`channel-remove`/`channel-poll-record` 四动作。全部经 local-system 准入内核（caller → frame → 写 → 新鲜度复查）；identity-route-gate 豁免；无 provider 回落 `inbox-channels-unavailable`；畸形请求 400 `invalid-inbox-request`；store 级拒绝（duplicate/not-found/capacity）以 `state:'rejected'` + 具名 code 回线。
5. `channel-poll-record` 只记录一次轮询尝试的结果（ok → `lastPollAt`+status=active；fail → `lastError`+status=error）。真正的轮询运行器、`inbox/messages.json` 消息账本、连接测试与已读标记属下一切片——本批不伪造消息、不声称外部连通。
6. 前端：`matter-partition-page.tsx` 在 `page==='action'`（收件）顶部挂载 `InboxChannelsSection`；`inbox-directory.ts` 是 wire 形状唯一解析家。渠道卡片渲染类型/名称/状态/唤醒策略/凭据名/上次轮询；添加表单内联在区块内；写后重读。S048–S053 的事项分区投影不变。

## Alternatives considered

- **计划原文的 `/.sage/inbox/channels` + `/.sage/inbox/channels/mutate` 双路由**：与既有「单路由 action 分派」惯例（experts/teams/memory/reviews/graph）不一致；合并为单路由，最终路由决策记录于此与 ADR。
- **credentialsRef 用宽松名语法**：首版允许 `/` 等字符，导致 store 读回时自拒（写入的 ref 再读即 unavailable）。收紧到与凭据路由相同的语法，一条事实一个语法家。
- **把渠道区挂进 `/.sage/state` 状态槽**：memory 走 settings-leaves、reviews 走 state 槽；inbox 渠道是收件页局部配置，参照 memory-pane 的直取模式（fetch GET/POST `/.sage/inbox/channels`），不为单页新增状态槽。
- **本批就做轮询运行器**：需要 credentials 端口注入 wiring + 真实外部 API 客户端 + messages.json；凭据缺失时只能答 unavailable，工作量与风险超出本批。留待下一切片，UI 如实显示「尚未轮询/凭据未配置」。

## Consequences

- route-authority 矩阵 81→82 路径、89 方法记录、local-system 24→26；`inbox-channels-unavailable` 入 `LocalSystemUnavailableCode`。
- 测试：inbox-channel-store 7 + inbox-channel-routes 5 + desktop-inbox-channels 6；门禁 73/73；product-app 557/557。
- 遗留（下一切片）：`inbox/messages.json` 账本、轮询运行器（指数退避上限、静默规则）、连接测试（凭据 describe + 外部 API）、已读标记、S048–S053 消息态细化。
- 凭据 NAME 语法变更后，旧宽松值（含 `/`）的存量记录会读为 unavailable——新域无存量，影响为零。
