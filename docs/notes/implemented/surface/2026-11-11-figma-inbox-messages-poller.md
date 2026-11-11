---
title: 收件消息账本 + 本地轮询运行器——messages.json、S048–S053 真实投影、凭据只读探测
doc_type: architecture
module: sage-shell
topic: figma-inbox-messages-poller
status: stable
created: 2026-11-11
updated: 2026-11-11
owner: self
source: human+ai
---

# 收件消息账本 + 本地轮询运行器——messages.json、S048–S053 真实投影、凭据只读探测

对应 [ADR-0464](../../../adr/ADR-0464.md)。前序渠道配置见 [ADR-0461](../../../adr/ADR-0461.md) 与 `2026-11-11-figma-inbox-channels.md`。

## Problem

域 5a 只交付了渠道配置（`inbox/channels.json` + `/.sage/inbox/channels`）。收件域剩余缺口：

- **消息账本缺失**：S047–S053 的「需要我决定 / @ 与指派 / 外部消息 / 交接给你的事项」筛选与徽标需要真实消息事实；此前 `matterList` 没有任何渠道来源字段，UI 不得伪造。
- **轮询运行器缺失**：Q-H3 批准「本地优先轮询为主」，但没有任何进程按 `wakePolicy.intervalSec` 拉取渠道。
- **凭据边界**：`credentialsRef` 只存名称；`/.sage/credentials` 的 describe 只回存在性，secret 值永不回流——轮询器拿不到也不该拿到明文。
- **已读/关联/交接字段**：消息需要 readAt、matterRef 关联、assignee、delegatedFrom、handoverNote 才能支撑 S048/S053。

## Decision

1. **`inbox/messages.json`**（0600 原子写，`MSG-` id，容量 500）：`{messageId, channelId, channelType, externalId, senderName, text, receivedAt, readAt, matterRef, assignee, delegatedFrom, handoverNote, createdAt}`。`message-record` 按 `(channelId, externalId)` 去重——轮询重叠拉取不重复计数；`channelType` 必须与 `channels.json` 中渠道记录一致（`channel-not-found`/`channel-type-mismatch` 具名拒绝）；`matterRef` 关联必须命中 `matterList` 投影（`matter-not-found`）；`message-update` 用显式 null 清除语义，空补丁拒绝 `empty-patch`；`message-read` 幂等保留首个时间戳。畸形文件答 `unavailable`，绝不当空表。
2. **`/.sage/inbox/messages`**：GET 读 + POST 四动作（record/read/update/remove），与 channels 同一 local-system 准入内核、同一 unavailable-first 回落（`inbox-messages-unavailable`）。identity 豁免与权威矩阵同步登记（84 路径 / 30 条 local-system 记录）。
3. **`matterList.inbox` 投影（DB-7 落地）**：`createMatterList` 新增可选 `inboxOf(matterRef)`——取绑定到该 matter 的最新一条消息，投影 `{source:{channelType,channelId,senderName}, assignee, delegate, handoverNote}`。无关联消息的事项不带 `inbox` 字段，筛选如实排除。渲染端 `DesktopMatterListItem.inbox` 与 parser 同步：字段存在则必须整体可解析，畸形整条投影拒绝。
4. **收件页四筛选**：`全部 / 需要我决定 / @ 与指派 / 外部消息`，带实时计数。`需要我决定` 仍按 `pending-inputs` trigger；`@ 与指派` 要求 `assignee` 或 `delegate` 非空；`外部消息` 要求 `inbox` 链接存在。行内徽标显示真实渠道（飞书/企业微信）· 发送人、指派给、交接自——全部来自消息记录，无捏造。
5. **`inbox-poller.ts` 轮询运行器**（main 进程，仿 `automation-scheduler`）：单一监管 `setInterval`（30s），每渠道按自己的 `wakePolicy.intervalSec` 到期拉取；连续失败按 `intervalSec × 2^failures`（上限 16×，延迟封顶 3600s）退避，成功清零；退避状态只在内存——重启按各渠道配置间隔重新起算，不伪造持久化失败计数。首次见到渠道只布防不立即拉取，避免启动时对所有渠道同时发请求。
6. **凭据只读探测**：轮询器经 `credentialsPort`（与 `/.sage/credentials` 路由共享同一 `createCredentials` 实例，仍是唯一调用点）对 `credentialsRef` 做 describe 存在性检查——`configured` 才进 provider，`missing`/`unavailable` 分别记 `credentials-missing`/`credential-check-unavailable`。**provider 端口只收渠道记录与凭据名称，永不收 secret 值**。
7. **provider 边界如实命名**：当前没有飞书/企业微信 HTTP 适配器，默认 provider 答 `{state:'unavailable', code:'inbox-provider-not-wired'}`。调度、凭据检查、退避、持久化全部为真；只有平台拉取缺席，且以具名码呈现——每次尝试经 `channel-poll-record` 落到渠道记录（`lastError`/`status`），成功清错并复活 `error` 渠道，`paused` 渠道跳过。
8. **静默规则**：成功但零新消息只写 poll 记录；失败把具名码写入 `lastError` 由渠道 UI 呈现——不产生通知伪影，不热循环重试。

## Alternatives considered

- **凭据值回读给 main 进程做 API 调用**：违反 write-only 凭据不变量（describe 只答存在性是刻意设计），否决。未来真实适配器应在持有 vault 的一侧解析 `credentialsRef`。
- **把 messages 投影进 `/.sage/state` 新槽**：`matterList.inbox` 已按 DB-7 批准方案承载收件筛选所需事实；原始消息账本保留 `/.sage/inbox/messages` GET 供审计与未来消息列表视图，不为同一事实开第二个投影家。
- **provider 缺席时不记 poll 结果**：会让渠道永远显示「从未轮询」，掩盖真实尝试；具名 `inbox-provider-not-wired` 是更诚实的状态，否决。
- **退避状态落盘**：重启后按配置间隔重算更简单且不伪造未测量的历史，否决持久化。

## Consequences

- S048「需要我决定」、S049 列表视图、S053 交接事项现在由真实 `matterList.inbox` + 消息账本支撑；`@ 与指派` 筛选不再是「无数据所以隐藏」而是「无链接所以不匹配」。
- 真实飞书/企业微信拉取需要新的 host 侧凭据使用端点或适配器——属后续批准项；在此之前每个渠道的 `lastError` 会如实显示 `inbox-provider-not-wired` 或 `credentials-missing`。
- `channel-poll-record` 语义不变：`lastPollAt` 只在成功时推进，失败推进 `lastError` 并置 `error`；`error` 渠道继续被轮询以便自愈。
- 权威矩阵 83→84 路径、local-system 28→30 记录；identity 豁免 +1；`LocalSystemUnavailableCode` +`inbox-messages-unavailable`。
- 遗留：S050「交办后的任务」视图、S048–S053 的逐屏 evidence 与像素重采在共享组件收口批统一进行；provider 适配器与 `poll-now` 手动触发路由待批准。
