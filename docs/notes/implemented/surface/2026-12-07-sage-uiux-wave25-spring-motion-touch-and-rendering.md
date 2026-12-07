---
title: Sage 桌面端 UI/UX 工艺升级 Wave 2.5：D5 原生弹簧与可逆进退场、触控热区、渐进渲染与 D6 lint 脚本收口
doc_type: decision-note
module: sage-shell
topic: sage-uiux-wave25-spring-motion-touch-and-rendering
status: implemented
created: 2026-12-07
updated: 2026-12-07
owner: self
source: human+ai
---

# Sage 桌面端 UI/UX 工艺升级 Wave 2.5：D5 原生弹簧与可逆进退场、触控热区、渐进渲染与 D6 lint 脚本收口

- ADR：[ADR-0637](../../../adr/ADR-0637.md)
- 日期：2026-12-07
- 波次计划：[UI/UX 工艺波次总计划](../../../plans/2026-12-07-sage-uiux-craft-waves-plan.md)
- 前置：[Wave 2 决策记录](2026-12-07-sage-uiux-wave2-dynamic-type-and-zoom-polish.md)

## Problem

Wave 1（`ADR-0635`）与 Wave 2（`ADR-0636`）收口后，核查 `D1–D6` 与 69 项 UX 审计确认四组可零阻塞快速闭环的工艺与性能项仍未落地：

1. **D5 未启动**：弹窗采用单向 `@keyframes`，浮层与抽屉无 `@starting-style` 可逆进退场，开关与次级控件无 `linear()` 弹簧反馈。
2. **触控与窄窗容错不足**：`<= 28px` 控件无 hit-slop 扩展，无 `@media (pointer: coarse)` 44px 底线，窄窗横向标签栏/阶段条缺 `scroll-snap`，`.context-submenu` 在窄窗下右缘越界。
3. **长回复与大表渐进渲染缺口**：`markdown.tsx` 遇到 `](http` 外链即退回全文重解析；工具结果表超 50 行直接全量渲染；任务列表缺 `content-visibility: auto`；头像 `<img>` 缺 `decoding="async"`。
4. **D6 脚本与审批拒绝码漂移**：缺 `pnpm run design:lint` 快捷命令；`approvals.ts:509` 拼写为 `approval-in-flight`（与第 453 行及 `clarification-inflight` / `edit-inflight` 不一致）。

## Decision

1. **D5 弹簧与可逆过渡**：在 `ui/styles-craft.ts` 引入 2 组克制的 Chromium 136+ `linear()` 弹簧曲线（`240ms` 入场、`180ms` 按压/开关），为弹窗、浮层菜单、审批坞、侧聊抽屉与证据栏接入 `@starting-style` + `allow-discrete`，保留 `prefers-reduced-motion` 收敛与零空闲帧约束。
2. **触控容差与窄窗保护**：在 `ui/styles-craft.ts` 补全 `touch-action: manipulation`、`<= 28px` 按钮 `::before { inset: -6px }` 热区扩展、`@media (pointer: coarse)` 44px 底线、次级控件 `:active` 微缩放、`@media (max-width: 760px)` 横向 `scroll-snap-type: x proximity` 与 `@media (max-width: 900px)` `.context-submenu` 左对齐防出界。
3. **渐进渲染**：`markdown.tsx` 以跳过代码围栏的轻量 URL 预扫向分块传入冻结 `citeSeedKey`，既保持全局 `[1]..[N]` 引用顺序一致又恢复 O(1) 尾块流式解析；`ToolResultFieldView` 对 `> 50` 行表默认预览 50 行且 CSV 仍导出全量；任务列表行启用 `content-visibility: auto`，头像增加 `decoding="async"`。
4. **D6 与一致性收口**：根 `package.json` 新增 `design:lint` 脚本（保持 `apps/sage-shell/package.json` 锁定脚本清单不变）；`approvals.ts:509` 统一为 `approval-inflight` 并在 `describeControlRefusal` 补齐中文提示；新建 [UI/UX 工艺波次总计划](../../../plans/2026-12-07-sage-uiux-craft-waves-plan.md) 持续跟踪下一批 Wave 3 / Wave 4 任务。

## Alternatives considered

- **使用第三方弹簧库**：拒绝，破坏零依赖与包体积预算。
- **为 53 专家头像启用 `loading="lazy"`**：拒绝，与首屏 53 头像 `decode()` 探针契约冲突；改用 `decoding="async"`。

## Consequences

- `D5` 弹簧与可逆进退场、触控热区、渐进渲染及 `D6` 脚本闭环完成，由 `desktop-wave25-motion-touch-rendering.spec.tsx` 与 `pnpm run gate:full` 持续守卫。
- 下一批执行目标明确指向 Wave 3（发送提速、离线只读缓存、窗口与草稿持久化、容器 FSM）。
