---
title: Sage 桌面端 UI/UX 工艺升级 Wave 2：7 级 Dynamic Type 动态字号、200% 缩放页头修复与顶栏滚动隔离
doc_type: decision-note
module: sage-shell
topic: sage-uiux-wave2-dynamic-type-and-zoom-polish
status: implemented
created: 2026-12-07
updated: 2026-12-07
owner: self
source: human+ai
---

# Sage 桌面端 UI/UX 工艺升级 Wave 2：7 级 Dynamic Type 动态字号、200% 缩放页头修复与顶栏滚动隔离

- ADR：[ADR-0636](../../../adr/ADR-0636.md)
- 日期：2026-12-07
- 前置：[Wave 1 决策记录](2026-12-07-sage-uiux-wave1-stitch-craft-and-p0-closure.md)

## Problem

Wave 1 实机 Electron 截图审查与 69 项体验审计收口后，仍有三项需要成体系治理的体验缺陷：

1. **缺乏动态字号（Dynamic Type）**：正文、标题、控件与辅助元数据均写死像素字号，视力受限或高分屏用户无法分档放大，且放大后固定 `36px` 控件高度与像素行高会裁切文字。
2. **200% 缩放页头竖向裂开 ~200px 空白**：在 `1280px` 窗口 200% 缩放（`640px` CSS 视口，命中 `@media (max-width: 700px)`）下，`.sg-page-header` 转为列排，但 `.sg-page-header-text` 仍继承 `flex: 1 1 260px`，主轴变为高度后产生约 200px 无内容空洞。
3. **非首页滚动时顶栏与卡片重叠及双滚动条**：`.shell-topline` 缺少 `flex-shrink: 0`、底部呼吸边距与不透明/磨砂底衬，`.experts-page` / `.partition-page` 缺少 `flex: 1 1 auto; min-height: 0;`，滚动后外层 `.product-surface` 产生第二条滚动条并把顶栏状态胶囊截切后贴在卡片上沿。

## Decision

1. **密封设置族 `accessibility` + 冷启动零闪烁恢复**：
   - 扩展 `sage.settings.v1` 增设 `accessibility` 族（`textScale: 'standard' | 'large' | 'x-large'`），复用既有 `/.sage/settings` 路由与 `0600` 设备密封存储；旧设置文件读取自动回落 `standard`。
   - 主进程在 `dsh-app` 文档响应返回 `/` 或 `/index.html` 时按已保存值直出 `<html data-sage-text-scale="...">`，零额外请求、零冷启动闪烁。
   - `AppearancePane` 在既有 9 键表单外新增「文字大小」三档 `SegmentedControl`（`标准` / `大号` / `超大号`），点击即实时更新 DOM 与窗口会话包并调用 `saveAccessibility`，保存失败时自动回滚至后端读回值并显示诚实提示。
2. **7 级 `--sage-fs-*` 令牌体系与防裁切排版**：
   - 在 `theme-tokens.ts` 定义 `SAGE_TEXT_SCALE_TOKENS`（`standard: 11/12/13/14/16/20/28px`，`large: 12/13/14.5/16/18/22/30px`，`x-large: 13/15/16/18/20/25/34px`）并注入 `desktop-document.ts`。
   - `ui/styles-craft.ts` 消费全部 7 级 `var(--sage-fs-*)`，并为 `large` / `x-large` 切换无单位行高（正文 `1.5`、标题 `1.3`）及 `height: auto; min-height: 36px` 控件高度。
3. **200% 缩放页头与 `.shell-topline` 滚动隔离**：
   - `ui/styles-static-surface.ts` 在 `@media (max-width: 700px)` 重置 `.sg-page-header-text` 与 `.sg-page-header-actions` 为 `flex: 0 1 auto; width: 100%;`。
   - `ui/styles-craft.ts` 为非首页 `.shell-topline` 施加粘性磨砂底衬与 `1px` 发丝底线（降透明与高对比度下回退不透明画布底），并在 `@media (min-width: 521px)` 收敛 `.experts-page` / `.partition-page` 为单容器弹性滚动。
4. **同步门禁与文档**：演进 `theme-tokens.spec.ts`、`desktop-design-scale.spec.ts`、`desktop-page.spec.tsx` 与 `apps/sage-shell/DESIGN.md`（v2.2），新增 `settings-routes.spec.ts` 闭环用例与 `desktop-wave2-dynamic-type.spec.tsx`。

## Alternatives considered

- **扩展 `DevicePreferences` 9 键协议**：拒绝，避免破坏 `app-service.ts`、`desktop-live-check.mjs` 与 `desktop-settings-view.spec.tsx` 钉死的 9 键/6 下拉框契约。
- **使用浏览器缩放或根 `rem` 全局等比缩放**：拒绝，等比缩放会让 `28px` 展示标题在 `x-large` 过度膨胀而挤占首屏，语义化 7 级阶梯可让正文充分放大同时保持展示标题克制。

## Consequences

- 用户可在「账号与设置 › 外观与显示」即时切换三档动态字号，跨重启零闪烁恢复且保存失败自动回滚。
- 200% 缩放窄视口页头与深色模式非首页滚动视觉回归均经真实 Electron 窗口实拍确认闭环。
- `DESIGN.md` 继续保持 `@google/design.md@0.4.0` 零 error / 零 warning，`pnpm run gate:full` 全量绿灯。
