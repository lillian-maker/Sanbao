---
title: 收件分区轮询节奏——poller 写入实时可见
doc_type: note
lifecycle: implemented
class: surface
created: 2026-11-21
updated: 2026-11-21
owner: self
source: human+ai
adr: ADR-0514
---

# 收件分区轮询节奏（2026-11-21）

## Problem

DMG-3 实机走查（新机构建 `Sage-0.1.16-internal-arm64.dmg`，commit `77f318bf`）验证 file-drop→poller→台账→UI 全链路时发现：往 `inbox/drop/<channelId>/` 投递 JSON 后，poller 正常入账（`messages.json` 有记录、`/.sage/inbox/messages` GET 返回 2 条），但已打开的收件页仍显示「还没有收件消息」——`InboxMessagesSection` 与 `InboxChannelsSection` 只在 mount 时各读一次 route，之后无任何刷新触发。用户必须切页重进才能看到新消息，渠道卡的「尚未轮询/上次轮询」同样停留在旧值。

## Decision

按 [ADR-0514](../../../adr/ADR-0514.md)：两个分区各自挂 15s 轮询。

- `inbox-messages-section.tsx`：mount effect 由 `useEffect(reload, [])` 改为「立即 `reload()` + `setInterval(reload, INBOX_MESSAGES_POLL_MS)`，卸载 `clearInterval`」。
- `inbox-channels-section.tsx`：同一模式，`INBOX_CHANNELS_POLL_MS = 15_000`。
- 写路径（标已读/关联/标注/移除、渠道增删改）保存成功后仍立即 `reload()`，轮询只做兜底。
- 不加可见性门控、不做响应序号去重（本机 JSON 读，15s 尺度重叠风险可忽略）。

15s 的依据：渠道轮询间隔 UI 下限 30s，入站消息最快 30s 一批；15s 把「台账已写、页面未见」窗口压到一个周期内，且远低于 ViewState 的 2s/3s 主轮询。

## Alternatives considered

- **ViewState 并入收件摘要**：改动 contracts+投影+所有消费者，且 notifications 只覆盖 realtime/digest，silent 渠道仍无信号——不解决全部场景。
- **main→renderer IPC 推送**：新 IPC 通道+订阅生命周期+两 route 对称实现，收益只是把延迟从 15s 压到秒级，对分诊台账无决策价值。
- **visibilitychange/focus 触发**：只在用户切回时刷新，页面保持前台时仍然假死——不满足「打开着就能看到」。

## Consequences

- 收件页打开期间，新消息与渠道轮询状态 ≤15s 自动出现；静默渠道（silent）同样受益。
- 每打开页每 15s 两个本机 GET，开销可忽略。
- 实机复核待下一次 DMG 构建：本次修复在 renderer，已用 jsdom spec 证明机制（fake timers 推进 15s 后新记录渲染）。

## Verification

- `desktop-inbox-messages.spec.tsx` 新增用例：mount 空台账 → fake timers 推进 15s → 新消息卡出现（19 用例全绿，含 channels 同测）。
- `tsc --noEmit` 干净；`pnpm run gate`（quick）结果见提交说明。
