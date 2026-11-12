---
title: 通知投递路径——矩阵偏好 × Electron Notification × DND × 角标联动
doc_type: architecture
module: sage-shell
topic: notification-delivery
status: stable
created: 2026-11-12
updated: 2026-11-12
owner: self
source: human+ai
---

# Note · 通知投递路径（ADR-0467，ADR-0466 消费侧接线）

## Problem

ADR-0466 落地了 S069 通知偏好的持久化与管理面，但三项消费侧仍是空转：push/email 投递无适配器、DND 不抑制任何东西、`badgeNeedsAction` 不联动任何计数。复核报告同时点名 memory/review store 无总量容量上限。本批（用户批准 A+B+C）接线投递路径并补容量。

## Decision

1. **`notification-delivery.ts` 单点派发**：`deliver({category, kind, title, body})` 现读 `settings.families.notifications`，按 `<category><Channel>` 键门控 in-app（账本 record）与 push（注入的 OS 回调）；email 无适配器永不投递。
2. **category 标签**：contracts 加 `NOTIFICATION_CATEGORIES` 与 `NotificationRecord.category?`；路由 parser 不转发——只有主进程生产者能写类型化记录。`isNotificationRecord` 修正为剥离可选 category 后验键（否则 mark-read 回执会拒收带 category 的记录）。
3. **DND 按 Figma 原文**：窗口内抑制 taskDone/mention/billing push，needsAction push 豁免；in-app 记录不受影响；窗口本地挂钟可跨零点。
4. **角标**：`badgeNeedsAction` 关→清零；开→计 matterList `action` 分区（待我处理）数；matterList unavailable→不动；`matterListWiring.matterList` 每次状态投影 derive 时喂 `refreshBadge`——唯一计数路径。
5. **index.ts 接线**：`Notification.isSupported()` 门控 push；macOS `app.dock.setBadge`、其他平台 `app.setBadgeCount`；`notificationWiring.notificationWrite` 包一层 badge 刷新；`billingWiring.billingStoreWrite` 包一层 billing-generate → `deliver`（读回记录取 period/amount 组文案）。
6. **容量上限**：`MAX_MEMORY_ITEMS=500`（item-create 触顶拒绝）；`MAX_REVIEW_REPORTS=500`/`MAX_REVIEW_FINDINGS=2000`（persist 统一拦截）——对齐 inbox/billing 惯例。

## Alternatives considered

- DND 全静默：与 Figma「只保留需要我处理的系统推送」矛盾，否决。
- 角标计全部未读：`badgeNeedsAction` 语义不符，否决。
- category 开放给路由：渲染端可伪造类型骗角标/DND 豁免，否决。
- 轮询 watcher 伪造 turn/end、审批事件：读路径改事件源复杂且漂移，否决——等真实推送源。

## Consequences

- S069 遗留收敛：email 投递（无 SMTP 面）与 needsAction/taskDone/mention 生产者事件源。
- pane 文案更新为「系统推送已接入本机通知；邮件投递尚未接入，开关仅保存偏好」。
- 新增 `notification-delivery.spec.ts` 9 例；product-app 相关 spec 同步。
- questions.md 终裁：域级结论登记完毕，Q-M5 企业管理为唯一仍待产品决策项。
