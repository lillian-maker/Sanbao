---
title: S069 设置·通知——notifications 设置族 + 4×3 矩阵 pane 全链路落地
doc_type: architecture
module: sage-shell
topic: figma-notification-settings
status: stable
created: 2026-11-11
updated: 2026-11-11
owner: self
source: human+ai
---

# Note · S069 设置·通知（dev.evidence 最后一块缺口，ADR-0466）

## Problem

dev.evidence 批收口时 S069「设置 · 通知」是唯一真实缺口：Figma 有完整的通知偏好页（4 类型 × 3 渠道矩阵、勿扰时段、App 图标角标），而代码侧只有通知中心页（notification-center-page.tsx）与 `/.sage/state` 的 notifications 槽——通知**查看**存在，通知**偏好**不存在。用户裁决选项 1：实现该页，不降级为排除或已知缺口。

## Decision

按既有 settings 族架构落地，不开新路由、不发明新存储：

1. **契约**：`contracts.ts` 新增 `NotificationSettingsValues`（16 键：12 矩阵布尔 + `dndEnabled`/`dndStart`/`dndEnd`/`badgeNeedsAction`）、`NOTIFICATION_DEFAULTS`、`readNotificationSettingsValues`、`parseNotificationPatch`；`SettingsWriteRequest`/`SETTINGS_FAMILIES`/`SettingsFamilies` 各加 `notifications` 一族。
2. **默认值即 Figma 语义**：in-app 四类全开（通知中心真实存在）；push/email 全关（投递适配器未接线，开了是空头承诺）；DND 关、窗口 22:00–08:00（Figma 原值）；角标开。
3. **路由**：复用 `POST /.sage/settings` 单路由 action 分派，`route-skeleton.ts` 加 `notifications` 分支；`app-service.ts` 的 `isSettingsSavedReceipt` 族白名单同步加 `'notifications'`（漏改会让保存回执被准入内核拒绝——settings-routes.spec.ts 当场抓到）。
4. **存储**：`settings.ts` 的 `settings.v1` 文档新增 `families.notifications` 段，与 voice/general/shortcuts/usage/onboarding 同一 sealed device store、0600 原子写；旧文档无该键按默认值读取，他族保存不触碰本段。
5. **渲染端**：`settings-controller.ts` 的 `SettingsVoiceState`/`classifySettingsRead`/`postSettingsPatch`/`saveNotifications` 同步扩展；新建 `settings-notifications-pane.tsx` 渲染矩阵表格 + 勿扰行 + 角标行；`settings-view.tsx` PANES 加 `{pane:'notifications', label:'通知', group:'个人'}`（语音与记忆之间，对齐 Figma 顺序），PANE_KEYWORDS 加检索词。
6. **诚实边界**：pane 明示「系统推送与邮件通道的投递尚未接入；开关先保存偏好，不会产生实际外发」——不把未接线的投递说成已生效。

## Alternatives considered

- **并入 general 族**：否决——general 族是九键布尔观察结构，通知矩阵 16 键且语义独立（Figma 独立页）；混入会让两族的封闭语法互相污染。
- **新设 `/.sage/notifications` 路由**：否决——settings 偏好本就走 `/.sage/settings` 族分派，另开路由是平行事实家（P-07）。
- **只实现 in-app 列、push/email 列省略**：否决——Figma 三列俱全；省略会让 diff 文本行「系统推送」「邮件」再次缺失。以「偏好可持久化 + 投递未接线如实标注」满足设计保真与诚实约束。
- **DND 做成预设下拉而非时间输入**：否决——Figma 显示具体时刻「22:00 – 08:00」，`<input type="time">` 是原生可访问控件，wire 语法收 HH:MM。

## Consequences

- sync-check `dev.evidence` 转全绿（64/64 屏四键齐全），S069 不再是缺口。
- settings 导航 19→20 项；`desktop-settings-entries`/`desktop-settings-r17` 计数用例同步更新，`通知` 从「已删除占位 pane」名单移除。
- 遗留（已在 ADR/Note 登记）：~~push/email 投递适配器、DND 对通知中心/角标的实际抑制逻辑、角标计数与 `badgeNeedsAction` 的联动~~——已由 [ADR-0467](../../../adr/ADR-0467.md) 接线（push/DND/角标落地，email 与其余类别生产者仍为遗留）。
