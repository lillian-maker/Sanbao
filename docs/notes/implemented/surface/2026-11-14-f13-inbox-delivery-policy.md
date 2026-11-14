---
title: 收件来源投递策略（Figma 帧 51/52）——realtime/digest/silent 渠道级策略
doc_type: other
module: sage-shell
topic: inbox-delivery-policy
status: implemented
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

# F13 收件来源投递策略（realtime / digest / silent）

## Problem

Figma 帧 51/52 要求「收件不是被动垃圾桶」：每个来源可配唤醒策略，验收标准是「策略变更后新收件的到达行为随之改变」。此前 Sage 只有 `wakePolicy{mode:'poll', intervalSec}`——那是**取件机制**（多久拉一次），不是**投递策略**（新消息怎么到达用户）。inbox 消息落账本后没有任何通知出口，「到达行为」无从谈起，F13 只能记 deviation。

## Decision

在渠道记录上新增 `deliveryMode: 'realtime' | 'digest' | 'silent'`，与 `wakePolicy` 并列、语义分离：

- `wakePolicy` 继续回答「多久去取」；`deliveryMode` 回答「取到的新消息怎么通知你」。
- 存储：`$SAGE_ROOT/inbox/channels.json` 同一账本同一 schema（`sage.inbox.channels.v1`），字段随记录持久化。缺省解析为 `'silent'`——策略落地前的行为就是零通知，向后兼容不引入惊喜。
- 写路径：`/.sage/inbox/channels` POST 的 `channel-create`/`channel-update` 接受 `deliveryMode`，路由解析白名单校验枚举，非法值 `invalid-inbox-request`。
- 到达链路：`inbox-poller` 在每次成功轮询后，把**仅新入账**的消息（`recordMessage` 返回 `deduplicated !== true`）按渠道聚合，调用一次 `deliverArrival(channel, arrived)`。poller 不判策略，只报到达；策略开关在 `index.ts` 的接线处：
  - `realtime` → 每条消息一条 `needsAction`/`task` 通知（标题「渠道 · 发送者」，正文消息文本截 200 字符）；
  - `digest` → 每轮询批一次「渠道收到 N 条新消息」，正文逐条「发送者：文本」截断；
  - `silent` → 只入账，不通知。
- 全部走既有 `notificationDelivery.deliver`：偏好矩阵、DND（needsAction 不被静默）、应用内账本、OS push 语义不变，零新通知系统。
- UI：渠道卡新增「新消息通知」徽标 + 行内三档 select（`channel-update` 直写）；新建表单加同名 select，默认 `realtime`。

## Alternatives considered

- **复用 `wakePolicy` 三态**：否决。轮询间隔与投递策略是两个正交维度；把「实时」解释成 intervalSec=30 会让策略变更改的是取件频率而非到达行为，验收语义造假。
- **独立 delivery-policy 账本**：否决。策略是渠道记录的固有属性，与 status/wakePolicy 同生命周期，单独账本制造「一条事实两个家」。
- **新增 inbox 专属通知类别**：否决。`needsAction` 已表达「有事等你处理」，且不被 DND 静默——收件消息正是该语义；新类别要动设置矩阵、过滤器、存储 schema，收益为零。
- **digest 按时间窗聚合（而非按轮询批）**：暂缓。Figma 未给摘要粒度证据；按轮询批是确定性、可解释的最小实现，时间窗版可在后续立项。

## Consequences

- F13 验收达成：改 `deliveryMode` 后下一次轮询的新消息到达行为即变（realtime 逐条 / digest 合并 / silent 仅入账）。
- 旧渠道记录（无字段）一律 `silent`——升级后行为与升级前完全一致，用户主动改策略才有通知。
- dedupe 是通知防重的唯一闸门：provider 重复返回同一 `externalId` 时 `recordMessage` 返回 false，不进 `arrived`，不会二次通知。
- provider 未接线（`inbox-provider-not-wired`）时没有 fetched 消息，`deliverArrival` 不触发——unavailable-first 语义不变；文件投递 provider（`inbox-provider-file`）接入后策略立即生效。
- 剩余诚实边界：飞书/企业微信 HTTP 适配器仍未实现；`digest` 的「摘要」粒度是轮询批而非用户可配时间窗；通知只覆盖「新消息到达」，不含消息级已读回执联动。
