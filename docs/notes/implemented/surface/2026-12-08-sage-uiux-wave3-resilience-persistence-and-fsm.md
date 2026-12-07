---
title: Sage 桌面端 UI/UX Wave 3：窗口与受控状态持久化、响应防竞态、离线只读快照与容器 FSM
doc_type: note
module: sage-shell
topic: sage-uiux-wave3-resilience-persistence-and-fsm
status: implemented
created: 2026-12-08
updated: 2026-12-08
owner: self
source: human+ai
---

# Sage 桌面端 UI/UX Wave 3（ADR-0638）实施记录

- 对应 ADR：[ADR-0638](../../../adr/ADR-0638.md)
- 波次总计划：[2026-12-07-sage-uiux-craft-waves-plan.md](../../../plans/2026-12-07-sage-uiux-craft-waves-plan.md)

## Problem

在完成 Wave 1 / 2 / 2.5 的视觉工艺、Dynamic Type、弹簧动效与渐进渲染后，桌面端仍存在 4 类运行时韧性与手感问题：

1. 冷重启后主窗口尺寸与位置无法记忆，拔掉外接屏时缺少工作区钳位；窗口重载会丢失逐事项草稿与侧栏/右栏展开态。
2. 并发 `readDesktopState()` 缺少单调序列与取消守卫，晚到慢响应可能污染 ETag 缓存；发送点击后在服务端受理前缺少挂起回显气泡。
3. 后台轮询遇瞬时断网/服务不可达时直接清空当前会话；流式 Settling Bridge 超过 4s 时静默清屏。
4. 通知矩阵与重要标记开关缺少乐观态反馈；侧栏 5 个离散浮层状态缺少互斥状态机收敛。

## Decision

1. **窗口几何与重载持久化（`UX-W3-1`）**：新增 `main/shell/window-state.ts` 原子持久化 `<SAGE_ROOT>/preferences/window-state.v1`（`0600`、400ms 防抖、`close` 落盘与 `clampWindowBounds` 显示器工作区钳位），在 `main/main-boot-resilience.ts` 暴露 `bindMainWindowGeometry` 并于 `main/index.ts` 创建窗口后立即挂载；在 `session-window-bag.ts` 补充有界 `pagehide`/`beforeunload` 刷盘与消费式恢复（零 `localStorage`）。
2. **竞态守卫与发送挂起回显（`UX-W3-2`）**：新增 `client/read-guard.ts` 为 `readDesktopState()` 增加单调 `readSeq` + `AbortController`；在 `session-controller.ts` 与 `session-transport.ts` 透传 `x-sage-client-request-id` 头并在 `.conversation-tail` 渲染 `pending-send-echo` 即时挂起气泡，同时保持发送前 `readState()` 与 `active-matter-selection.ts` 安全短路契约不退化。
3. **离线只读保留与 Settling Bridge 防闪空（`UX-W3-3`）**：新增 `client/network-status.ts`（`useNetworkStatus`）；后台轮询返回 `unavailable` 时保留上次可读快照进入 `stale-offline` 只读态并在顶栏展示可点击重试状态胶囊（`blocked` 与前台刷新仍立即撤回）；`session-stream-buffer.ts` 在 4s 超时前通过 `onStale` 将保留正文交给 `SessionMainColumn` 渲染为带「重新同步」按钮的 `settling-stale` 卡片。
4. **乐观开关与容器 FSM（`UX-W3-4`）**：`NotificationsPane` 与 `useSessionMessageFlags` 增加 `data-pending="true"` 局部乐观态与拒绝自动回滚；`Sidebar` 收敛互斥浮层为单一 `SidebarOverlay` 并拆出 `ui/sidebar-overlay-dialogs.tsx`；`DesktopPage` 抽出 `deriveDesktopShellGate` 保证门控互斥。

## Alternatives considered

- 取消发送前 `readState()` 或并行化 `active-matter-selection.ts` 端口：两者均为既有安全测试明确锁定的 fail-closed 边界，拒绝削弱，改为用单调 `readSeq` 保护 `304 ETag` 缓存并增加即时挂起气泡。
- 使用 `localStorage` 存草稿与侧栏态：违反零 `localStorage` 约束，拒绝。

## Consequences

- 全部改动保持 `EXPECTED_ROUTES = 99`、`main/index.ts` 1672 行（`< 1680`）、`desktop/` 全部文件 `< 800` 行。
- 新增 `test/window-state.spec.ts` 与 `test/product-app/desktop-wave3-resilience-and-fsm.spec.tsx`，验证窗口钳位、重载草稿恢复、单调 `readSeq`、挂起回显、离线只读、`settling-stale`、乐观回滚与侧栏/页面 FSM。
