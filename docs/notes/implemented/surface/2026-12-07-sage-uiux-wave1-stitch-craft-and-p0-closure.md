---
title: Sage 桌面端 UI/UX 工艺升级 Wave 1（Stitch 契约、感知色阶与核心交互 P0 闭环）
doc_type: architecture
module: sage-shell
topic: sage-uiux-wave1-stitch-craft-and-p0-closure
status: stable
created: 2026-12-07
updated: 2026-12-07
owner: self
source: human+ai
---

# Sage 桌面端 UI/UX 工艺升级 Wave 1（Stitch 契约、感知色阶与核心交互 P0 闭环）

- 决策：[ADR-0635](../../../adr/ADR-0635.md)（accepted，D1–D4）。
- 关联：[ADR-0631](../../../adr/ADR-0631.md)（Figma 拓扑权威）、[ADR-0632](../../../adr/ADR-0632.md)（五主题旗舰 UI）、[DESIGN.md](../../../../apps/sage-shell/DESIGN.md)、[Stitch 资产目录](../../../../assets/stitch-design-system/README.md)。
- 状态：Wave 1 全部代码改动与回归测试已落盘，正通过全量测试、门禁与实机视觉验收收口。

## Problem

在 69 项跨视觉排版、状态连续性、输入手感、系统韧性、包容性与 AI 信任校准的源码级审计中，定位了四组直接影响桌面端手感与可靠性的 P0 缺陷：

1. `DESIGN.md` 未对齐 Stitch `@google/design.md@0.4.0` 规范，`fashion-editorial` 暗色 `brand`（`#e03e52`）对比度仅 4.20:1，`color-mix(in srgb)`、漏配 `tabular-nums`、高对比度/强制色缺口与根视口橡皮筋漂移影响长时阅读与环境适应性。
2. `SessionActionDock` 的授权复选框因漏配 `.sg-checkbox-box` 不可见，非 MCP 工具缺少任务/工作区放行范围与有效期选择，风险等级缺文本标签，缺少同 tick 防重提交锁与弹出自动聚焦，且设置安全页未闭合授权撤销承诺。
3. 长会话滚动缺双阈值滞回与 rAF 节流，`SessionHistoryBanner` 切任务未隔离旧请求，渲染根缺少错误边界，非主页隐藏 `notice` 且 `.desktop-read` 误隐藏 `blocked`/`unavailable` 恢复横幅，跨任务草稿串味与 `/plan` 切换失败静默失同步。
4. `ParameterField` 缺触控死区、安全指针捕获释放、非 passive 滚轮监听与失焦提交；`ComposerExpertPicker` 输入框 `ArrowLeft` 误关菜单；`Modal` 焦点陷阱未拉回外部焦点；7 处 `tablist` 缺方向键漫游；全局搜索仅后端 3 分类支持键盘选行；多处按键缺统一 IME 守卫；专家清空搜索漏重置经营域且自动化模板选用丢失任务指令。

## Decision

按 Wave 1 三张施工卡完整闭环并补齐回归测试：

1. **视觉工艺与 Stitch 单点契约**：
   - 将 [apps/sage-shell/DESIGN.md](../../../../apps/sage-shell/DESIGN.md) 升级至 `@google/design.md@0.4.0`（0 errors / 0 warnings），导出 W3C DTCG/CSS 令牌并同步至 Stitch `Sage2.0`，沉淀到 [assets/stitch-design-system/](../../../../assets/stitch-design-system/README.md)（`.gitignore` 白名单放行，零密钥）。
   - 修复 [theme-tokens.ts](../../../../apps/sage-shell/src/product/theme-tokens.ts) `fashion-editorial` 暗色 `brand` 为 `#f25f71`（5.61:1）；新增 [ui/styles-craft.ts](../../../../apps/sage-shell/src/product/app/desktop/ui/styles-craft.ts) 落地根视口锁定、全量 `in oklab`、光学排版、`tabular-nums`、`prefers-contrast: more`、`forced-colors: active`、`prefers-reduced-transparency: reduce` 与 `<Icon>` 尺寸线宽补偿。
   - 新增 [desktop-design-md-sync.spec.ts](../../../../apps/sage-shell/test/product-app/desktop-design-md-sync.spec.ts) 守卫 32 色板与代码同步。
2. **审批坞、滚动连续性与页面韧性**：
   - 升级 [session-action-dock.tsx](../../../../apps/sage-shell/src/product/app/desktop/session/session-action-dock.tsx)、[session-composer-slot.tsx](../../../../apps/sage-shell/src/product/app/desktop/session/session-composer-slot.tsx) 与 [session-control-sections.tsx](../../../../apps/sage-shell/src/product/app/desktop/session/session-control-sections.tsx)，并在 [settings-sandbox-companions-pane.tsx](../../../../apps/sage-shell/src/product/app/desktop/settings/settings-sandbox-companions-pane.tsx) 接入真实自动放行授权撤销列表。
   - 升级 [session-scroll.ts](../../../../apps/sage-shell/src/product/app/desktop/session/session-scroll.ts)、[session-view.tsx](../../../../apps/sage-shell/src/product/app/desktop/session/session-view.tsx)、[session-main-column.tsx](../../../../apps/sage-shell/src/product/app/desktop/session/session-main-column.tsx) 与 [session-history-banner.tsx](../../../../apps/sage-shell/src/product/app/desktop/session/session-history-banner.tsx) 落实双阈值滞回、rAF 节流、任务切换隔离、平滑回底与流式标题恒常性。
   - 新增 [ui/error-boundary.tsx](../../../../apps/sage-shell/src/product/app/desktop/ui/error-boundary.tsx) 包裹 [main.tsx](../../../../apps/sage-shell/src/product/app/desktop/main.tsx)，并在 [page.tsx](../../../../apps/sage-shell/src/product/app/desktop/page.tsx)、[session-controller.ts](../../../../apps/sage-shell/src/product/app/desktop/session/session-controller.ts) 与 [desktop-composer.tsx](../../../../apps/sage-shell/src/product/app/desktop/composer/desktop-composer.tsx) 补齐页面滚动记忆、非 `read` 顶栏状态、全局提示条、切任务草稿隔离、冷启动重试进度与 `/plan` 回滚及执行态 `Enter` 入队。
3. **指针、搜索、焦点、输入法与静态页 P0**：
   - 在 [ui/keyboard-guards.ts](../../../../apps/sage-shell/src/product/app/desktop/ui/keyboard-guards.ts) 统一 `isImeComposing` 并覆盖全部输入/快捷键入口；加固 [parameter-field.tsx](../../../../apps/sage-shell/src/product/app/desktop/composer/parameter-field.tsx)、[composer-expert-picker.tsx](../../../../apps/sage-shell/src/product/app/desktop/composer/composer-expert-picker.tsx)、[dialog.tsx](../../../../apps/sage-shell/src/product/app/desktop/ui/dialog.tsx) 与 [desktop-sidebar-shell.tsx](../../../../apps/sage-shell/src/product/app/desktop/desktop-sidebar-shell.tsx)。
   - 在 [search-federated.tsx](../../../../apps/sage-shell/src/product/app/desktop/knowledge/search-federated.tsx) 与 [monitor-and-search-pages.tsx](../../../../apps/sage-shell/src/product/app/desktop/knowledge/monitor-and-search-pages.tsx) 打通全 9 类键盘漫游与去抖搜索，补齐 7 处 `tablist` 漫游、大小写无关过滤、专家经营域重置与自动化模板指令预填。
   - 新增 [desktop-wave1-ux-craft.spec.tsx](../../../../apps/sage-shell/test/product-app/desktop-wave1-ux-craft.spec.tsx) 锁定核心 P0 回归。

## Alternatives considered

- **一次性引入 Dynamic Type 字号变量并放宽 `desktop-design-scale` 门禁**：推迟至 Wave 2，避免把设计门禁口径调整与 P0 交互缺陷修复耦合在同一提交。
- **使用 `color-mix(in oklch)` 替代 `in srgb`**：因 Chromium 灰阶色相漂移缺陷拒绝，统一采用 `color-mix(in oklab)` 并在同步单测中显式禁止 `in oklch` 与 `in srgb`。

## Consequences

- `apps/sage-shell` 保持零新三方依赖、全部文件 < 800 行、零孤儿 CSS 类名、`EXPECTED_ROUTES = 99` 与 `vendor/dsh-desktop` 只读基座不变。
- `DESIGN.md` 令牌与源码由单测自动互校，后续主题或色阶迭代可同步导出至 Stitch。
- Wave 2 计划继续推进 7 级动态字号弹性阶梯、全视图响应式排版微调与高密度表格交互增强。
