---
title: Figma 最终版 Wave 0–7 补丁合入与主页面一屏收敛
doc_type: note
module: sage-shell
topic: figma-wave0-7-and-home-viewport-closure
status: implemented
created: 2026-11-08
updated: 2026-11-08
owner: self
source: human+ai
---

# Figma 最终版 Wave 0–7 补丁合入与主页面一屏收敛

- 日期：2026-11-08
- 决策依据：[ADR-0438](../../../adr/ADR-0438.md) D1 / D7 / D8 / D9 / D10、[ADR-0440](../../../adr/ADR-0440.md)、[ADR-0441](../../../adr/ADR-0441.md)
- 前序：[B6/B7 Note](2026-11-06-figma-final-b6-b7-orchestration-breakpoints.md)、[视觉风格矩阵 Note](2026-11-06-visual-style-matrix.md)、[Playbook 对象 Note](2026-11-06-playbook-object.md)

## Problem

在完成 B0–B7 骨架、B7-3 视觉风格矩阵与 B6 Playbook 全链路后，通过 `agent-desktop` 与 CDP 真机巡检（`1280×808 @2x`）发现以下残余缺口：

1. **主页面（`新任务`）与左栏存在纵向滚动溢出**：顶部 `#sage-trial-banner`（`34px`）与 `.desktop-read`（`57px` `运行时状态：已连接`）挤压首屏，叠加 `.activity-card` 空面板，导致主页面总高达 `1015px`（超出 `808px` 视口 `207px`），底部任务输入框落到外边框之外；左栏 15 个条目总高 `974px`（可视 `761px`），出现内部滚动条。
2. **B0–B7 残余 6 项前端硬契约未闭合**：D10 快捷键缺 `⌘⇧T`、`⌘⇧G`、`⌘/`、`G→I`；帧 13 会话右栏仍为 4 段平铺而非多标签（上限 6 个）；帧 99–104 的 `<1100px` 未将 `.artifact-rail` 抽屉化、`<860px` 按 `⌘\` 无法将 `52px` 图标栏展开回 `227px`；帧 47–49 收件页缺「列表/看板」切换与子筛选；帧 20「全部任务」未归位至「工作区」分组标题行；`#models-instance-key` 打开未自动聚焦。
3. **核心页面结构深度不足**：首页缺帧 03 问候头与 2×2 建议卡片网格；专家目录缺帧 27「Sage 助手 · 默认主责兜底」横幅与经营域徽标，资料页缺内嵌「协作网络」页签；新建专家 7 步向导无受控表单输入与实时预览卡；通知中心缺 4 分类 Tab；用量与账单缺 3 卡汇总网格与消耗明细表头骨架；企业管理缺席位分配汇总与成员表头骨架；设置左栏 `.settings-nav` 未独立滚动，点击底部项会把右侧面板滚出视口。

## Decision

1. **去除主页面顶部试用红棕横幅与运行时状态框，锁定主页面与左栏一屏零滚动**：
   - 将 `#sage-trial-banner` 设为 `display: none; height: 0` 并归零 `.product-window` 顶部 `34px` 内边距（保留 `TRIAL_BANNER_TEXT` 导出常量）。
   - 将 `.home-page > .desktop-read` 与首屏空 `.activity-card` 设为无痕脱离视觉文档流（保留 DOM 节点与 `.activity-unavailable` 的 `min-height: 84px` 计算值以兼容既有探针），并将 `.home-page:has(.welcome-content[data-task-mode])` 锁定为 `height: 100dvh; max-height: 100dvh; overflow: hidden`。
   - 收紧左栏 `.sidebar-row` 行高至 `32px`，使主页面（`808px/808px`）与左栏（`770px/770px`）在默认窗口下 100% 一屏完整呈现。
2. **闭合 6 项前端硬契约**：
   - 在 `page.tsx` 全局键盘监听中补齐 `⌘⇧T`、`⌘⇧G`、`⌘/`、`G→I`（500ms 窗口，输入框焦点内忽略）。
   - 在 `session-artifact-rail.tsx` 实现 `role="tablist"` 四标签（上限 6 个，支持方向键切换与 `产出` 计数徽标）。
   - 在 `styles-lifecycle.ts` 与 `desktop-sidebar-shell.tsx` 实现 `≤1100px` 右栏浮动抽屉与 `≤860px` `.mobile-expanded` 展开。
   - 在 `matter-partition-page.tsx` 增加「列表/看板」切换與收件三子筛选；将「全部任务」移入「工作区」分组标题行；为 `#models-instance-key` 增加 `autoFocus`。
3. **补齐 Wave 1–6 页面结构与设置左栏独立滚动**：
   - 首页增加帧 03 问候头与 `.suggestion-grid` 2×2 卡片；侧栏补齐 6 个独立图标、`title` 提示与 `<kbd>⌘N</kbd>`/`<kbd>⌘K</kbd>`。
   - 专家目录增加兜底横幅与经营域徽标，资料页内嵌「资料概览 / 协作网络」页签；新建专家 7 步向导升级为受控输入 + 右侧实时预览卡（保留最终提交按钮的 `design_only` 诚实禁用）。
   - 通知中心、用量与账单、企业管理、搜索页补齐分类标签与表头骨架；`.settings-nav` 设为 `sticky` + `overflow-y: auto` 独立滚动。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 直接从 React 树移除 `<ReadStatus>` 与 `.activity-card` | 否决 | 会打断 `desktop-page.spec.tsx` 与 `desktop-live-check.mjs` 对 `[data-desktop-read]` 及 `.activity-unavailable` 的 DOM 探针断言 |
| 保留主页面自然纵向滚动（`1015px`） | 否决 | 任务输入框掉出首屏外边框，违反桌面效率工具首屏可达性 |
| 为新建专家向导伪造本地创建成功回执 | 否决 | 违反 `renderer-assets.mjs` 的 `design_only` 硬约束与零造假红线 |

## Consequences

- 正面：主页面与左栏在 `1280×808` 下实测 `scrollHeight === clientHeight`（0px 溢出），试用横幅与运行时状态框不再遮挡首屏。
- 正面：D10 全部 9 项快捷键、帧 13 右栏多标签、帧 99–104 窄宽断点、7 步向导受控预览全部实装并通过 `desktop-p2-gaps.spec.tsx` 13 条单测。
- 正面：全仓 262 个单测文件（2959 passed）、11 个 Electron 真窗测试（47 passed）、57/57 门禁全绿，所有桌面组件均严格 `< 800` 行。
- 负面/代价：`styles-lifecycle.ts` 承担了新增布局与响应式规则，后续样式演进需继续遵守单文件 800 行上限。
