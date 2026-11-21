---
title: 收件消息 renderer 接入与 actions 内核缝终判——inbox/messages 消费落地、actions/prepare 具名 deferred
doc_type: other
module: sage-shell
topic: inbox-messages-renderer-and-actions-seam-disposition
status: implemented
created: 2026-11-20
updated: 2026-11-20
owner: self
source: human+ai
---

# 收件消息 renderer 接入与 actions 内核缝终判（ADR-0512）

## Problem

W7 对账登记 4 条 `backend-wired / renderer-unconsumed` route 记录需要排期终判：`/.sage/inbox/messages` GET+POST 与 `/.sage/actions` + `/.sage/actions/prepare` POST。

## Decision

按 [ADR-0512](../../../adr/ADR-0512.md) 执行：

- **inbox/messages 接入**：`InboxMessagesSection` 挂「待我处理」页，覆盖 GET 三态读与 message-read/message-update/matterRef+标注三元组/message-remove(armed) 全部 renderer 侧操作；`message-record` 留 poller；写后重读 GET。
- **actions 两条终判 `kernel-seam / consumer-deferred`**：治理命令缝生产按设计 fail-closed（六步命令 ports 未接），57 条注册 actionType 全有专用路由，无诚实可接动词；消费前置条件具名，不伪造只能拒绝的 UI。

## Alternatives considered

- **为 actions 缝造一个诊断探针消费**：被否——`{type:'retry'}` 探针仅服务 fixture 验收；在设置页加「命令通道」按钮是为消费而消费的剧场，真实产品动词为零。
- **renderer 直写 message-record**：被否——入站消息由 poller/file-drop 写入，UI 伪造入站消息是说谎。
- **移除单击直写**：被否——台账记录删除无撤销，沿用 W5 armed 两步确认先例。

## Consequences

- 「待我处理」页形成完整收件分诊环：消息台账（本区）→ 渠道配置 → 事项行投影；关联事项后 matterList.inbox 投影使「@ 与指派」「外部消息」筛选获得真实数据源。
- 对账差额清零：4 条记录全部有终判（2 接入 verified + 2 deferred 具名）。
- 验证：`desktop-inbox-messages.spec.tsx` 10 用例 + `desktop-inbox-channels`/`desktop-page`/`desktop-p2-gaps` 回归全绿；`pnpm run gate`（quick）待跑。
- 遗留：file-drop→poller→台账端到端与 platform 适配器待后续波次；actions 缝消费待命令 ports + 治理动词。

## 相关

- [ADR-0512](../../../adr/ADR-0512.md)
- [ADR-0511](../../../adr/ADR-0511.md)、[ADR-0224](../../../adr/ADR-0224.md)
- [页面×状态总账](../../../specs/2026-11-20-sage-page-state-ledger.md)
