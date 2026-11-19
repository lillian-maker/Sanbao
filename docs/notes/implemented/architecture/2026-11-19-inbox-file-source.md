---
title: A13 Inbox 文件投递来源——从放文件到收件记录
doc_type: architecture
module: sage-shell
topic: inbox-file-source
status: stable
created: 2026-11-19
updated: 2026-11-19
owner: self
source: human+ai
---

# A13 Inbox 文件投递来源（ADR-0498）

- 日期：2026-11-19
- 状态：implemented
- 决策记录：[ADR-0498](../../../adr/ADR-0498.md)
- 来源：A13 票据（`docs/plans/agent-modules.json`），用户指令「做 A13」

## Problem

文件投递 provider 已实现并有测试，但从未接线：渠道记录没有 source 字段，poller 的 provider 固定为 `unavailableInboxPollProvider`；而且 poller 在 provider 之前强制凭据门，文件来源（无凭据）会被 `credentials-missing` 直接拦死。ADR-0468 D2 记过阻塞原因：先定 source 契约，再接线。

## Decision

1. **source 契约**：渠道记录新增 `source: 'file' | 'platform'`；旧记录缺省解析为 `file`（票据把文件投递定为默认来源）；显式未知值使整表 unavailable。
2. **新建渠道固定 file**：路由本轮不接受 source 写参数，平台适配器未获批前不提供不可用选项。
3. **凭据门只属于 platform**：file 渠道跳过凭据探测；platform 的三态语义不变。
4. **provider 按 source 分派**：file → 文件投递；platform → `inbox-provider-not-wired`。
5. **投放目录可见**：channels 读返回为 file 渠道派生绝对 `dropDirectory`（不落盘）；UI 显示来源徽标与目录，用户能执行「放一个 JSON」。
6. **接线抽离**：poller 装配搬到 `main-inbox-wiring.ts`，`index.ts` 净减 18 行；`createCredentials(` 与 `credentials:` 端口保留原位（门禁文本钉）。
7. **零新增路由/端口/计数**。

## Alternatives considered

- **旧记录缺省 platform**：保持既有 lastError 语义，但所有既有渠道永久不可用，且 UI 无来源编辑入口，票据验收无法达成；票据已把 file 定为默认，故采用 file。
- **新增渠道类型 `file`**：类型流进消息记录与四处校验；source 是正交轴，不应复用 type。
- **提供来源下拉**：平台不可用，选择即空承诺。
- **就地改 index.ts**：1679/1680 行，零余量，必须抽离。
- **用设置项配置默认来源**：当前只有一个可用来源，设置项没有第二个选项。

## Consequences

- 验收链路成立：放一个 drop JSON → 一条 `inbox/messages.json` 记录 → 一条通知（deliveryMode 需 realtime/digest，UI 新建默认 realtime）。
- 投放目录无游标：每轮全量重读、靠 (channelId, externalId) 去重；目录应按小量使用（注释里已标 shortcut 边界）。
- 畸形文件持续失败并按退避重试，lastError 常显，直到用户修好或删除文件。
- 旧渠道的 lastError 从 not-wired 变为真实读取结果（票据批准的语义变化）。
- 平台路径仍无真实适配器；其凭据门与 not-wired 语义有测试覆盖，但没有端到端证据。
