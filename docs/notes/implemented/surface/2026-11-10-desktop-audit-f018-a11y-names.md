---
title: 桌面审计 F-018 / P2-2 / P2-3 · 「打开事项」进入会话、消息控件无障碍名去标识、原生 select 中文选项
doc_type: architecture
module: sage-shell
topic: desktop-audit-roster-open
status: stable
created: 2026-11-10
updated: 2026-11-10
owner: self
source: human+ai
---

# 桌面审计 F-018 / P2-2 / P2-3

- 对应 ADR：[ADR-0452](../../../adr/ADR-0452.md)；前序 [ADR-0450](../../../adr/ADR-0450.md)、[ADR-0451](../../../adr/ADR-0451.md)。
- 用户 2026-11-10 同意「F-018 定位修复 → plan.md 第 2、3 项」。

## Problem

1. F-018（P1）：收件 / 进行中 / 成果 列表的「打开事项」点击后页面不变、无反馈。根因 `page.tsx#openMatterFromRoster`：只做 `context/select` 并写一条通知「已切换到事项 matter:…」（含原始 ref），从不导航到会话；通知渲染在输入舱状态行，用户看不见变化。早先一次「成功进入会话」是因为当时页面本就在任务面。
2. F-008（P2-2）：用户消息的编辑/保存/取消/输入控件无障碍名带请求 id（`编辑消息 req-sage.3853cb06-…`），VoiceOver 朗读 UUID；重发按钮名带 editId。
3. F-004（P2-3）：侧栏快捷外观的原生 `<select>` 直接渲染 `light / dark / system / sans / serif …` 原值；设置页同一组选项另有一份中文文案表，两处不一致。

## Decision

1. 选择成功后进入任务面（`setComposeNew(false); setPage('新任务')`），通知改为「已打开事项。」；失败走 `describeControlRefusal(code)`，兜底「事项选择未完成，可重试。」，不再把原始 ref/code 直出。搜索页的「打开事项」仍导航到工作区（既有行为），列入 plan.md 待统一。
2. 消息控件无障碍名用正文摘录（前 12 字 + …），请求 id 放 `data-message-ref`，editId 放 `data-edit-id`；重发按钮名用版本号 `重发编辑版本 vN`。
3. 中文选项文案只有一个家：`device-preferences.ts#DEVICE_PREFERENCE_OPTION_LABELS`，设置页与侧栏共用。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| F-018 改为选择后停留并高亮行 | 否 | 用户意图是「打开」；Figma 07 会话面是落点 |
| 无障碍名用序号「第 N 条消息」 | 否 | 列表变化时序号漂移；摘录对 VoiceOver 更有信息量 |
| 两处各自维护中文表 | 否 | P-07 一条事实多个家 |

## Consequences

- 单测：`desktop-page.spec.tsx` 新增 F-018 用例（点「打开事项」→ 调 `context/select` → 页面为新任务 → 通知不含原始 ref）、快捷外观选项文案断言；`desktop-session-edits.spec.tsx` 改为按 `data-message-ref` 选控件并新增「无障碍名不含请求 id」用例。`test/product-app` 522 passed。
- 真机复验：见下方「复验读数」。

## 复验读数（dmg sha256 868ddb6a…，安装后 verify-p3.json）

- F-018：进行中 →「打开事项」→ 页面进入会话（heading「任务脉络」），通知「已打开事项」，不再出现「已切换到事项 matter:…」（snapshot s96569wa1ipoj）。
- F-008：会话内控件无障碍名无 `req-sage.` / `request:` / `draft-` 标识（snapshot s96569wa1ipoj）。该会话当时未渲染编辑控件，摘录命名由 `desktop-session-edits.spec.tsx` 证明。
- F-004：侧栏快捷外观四个 select 读值为「跟随系统 / 无衬线 / 标准 / 中文」，明暗模式弹出项「浅色 / 深色 / 跟随系统」（snapshot s2h0etj4yb5g1z）。残留：工作区页「关联事项 / 关联工作区」的选中项在 AX 中仍无名（menuitem None），留 plan.md。
- 本次打包签名的两次系统授权由用户当场批准，无残留信任项。
