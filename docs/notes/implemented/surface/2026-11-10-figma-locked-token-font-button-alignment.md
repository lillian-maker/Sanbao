---
title: Figma 锁定版 token/字体/按钮基座对齐 · 调色板按锁定版本重建、Manrope+Noto Sans SC 打包、按钮 32px/6px/13px
doc_type: architecture
module: sage-shell
topic: figma-locked-token-font-button-alignment
status: stable
created: 2026-11-10
updated: 2026-11-10
owner: self
source: human+ai
---

# Figma 锁定版 token/字体/按钮基座对齐

- 对应 ADR：[ADR-0469](../../../adr/ADR-0469.md)；前序 [ADR-0448](../../../adr/ADR-0448.md)–[ADR-0454](../../../adr/ADR-0454.md)。
- 用户批准：`questions.md` Q-X1（Manrope+Noto Sans SC）、Q-X2（调色板按 Figma 值重建）2026-11-10 答复「确认」；后端四方案与 approval.json 同日批准。
- 锁定版本：`2418744910092471861`（`.scratch/figma-sync/version-lock.json`），此后只读 `figma.json`。

## Problem

1. 第 2 步映射发现 364 个 Figma 颜色无对应 token：`theme-tokens.ts` 建自 10-22 旧 kit，最终版 11-06 调色板已漂移（`sidebar #f6f8fc`、`brand #396397`、`warning #9a5b13` 等）。
2. Figma 全稿字体为 Manrope（拉丁）+ Noto Sans SC（中文）；代码为系统字体栈，`font-assets.mjs` 契约不识别 Manrope。
3. 基础按钮几何与 Figma 不符：`.primary-button`/`.sg-button` 40px 高、999px 圆角、14px 字号；Figma 为 32px 高、6px 圆角、13px/500。
4. 侧栏实测 256px/34px 行/6px 圆角已由 lifecycle CSS 达成，但基础 `.sidebar-row` 仍为 44px/11px，两套值并存。

## Decision

1. `theme-tokens.ts` 仍是唯一语义 token 所有者；light/dark 两套调色板字面量按锁定 Figma 值重建，`SAGE_THEME_TOKEN_NAMES` 结构不变；对比度偏差钉值更新为 light 26 / dark 34（`theme-tokens.spec.ts`）。
2. 字体管线：`assets/fonts/manrope-var.woff2` + `noto-sans-sc-var.woff2` 为 sealed 资产；`font-assets.mjs` 契约加入 Manrope；`desktop-document.ts` 注入 `@font-face`；body font-family 首位 Manrope、次位 Noto Sans SC。`src/product/fonts.ts` 为字体契约唯一家。
3. 按钮基座改 Figma 值：`.primary-button`/`.sg-button` min-height 32px、radius 6px、padding 6px 16px、13px/500/lh18；`.sg-button-secondary`/`.danger-button` 同规；`.text-button` min-height 32px。comfortable 默认下即为 Figma 值；`control-min-height` token 保留给非按钮控件（如 `.workspace-create`），compact 密度覆盖不变。
4. density 与 theme 渲染通道独立保持；`data-sage-density` 机制不改。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 保留系统字体栈近似 Manrope | 否 | 用户 Q-X1 已选打包字体；Manrope 拉丁字形与 Noto Sans SC 中文回退需真实资产 |
| 按钮继续走 `control-min-height`（comfortable 40px） | 否 | Figma 默认态即 32px；density 差异由行距/内边距承担，按钮高是组件规格 |
| 在页面级加覆盖样式 | 否 | 用户规则：样式差异优先改 token/组件，不在单页加覆盖 |
| 新建第二个 token 文件 | 否 | 违反「一条事实一个家」；theme-tokens.ts 已是唯一所有者 |

## Consequences

- 测试：`theme-tokens.spec.ts` 钉值更新；`desktop-session-view.spec.tsx` warning 断言 `#935011`→`#9a5b13`（Figma 值，light/dark 同值）；`paper-tiger` bundle 预算 1.8MB→2.4MB（SKILL_SOP_BRIEFS 约 118KB 源常量进入 renderer，注释记录后续应只 ship 标题摘要）。
- 构建：`tsc && node scripts/build-renderer.mjs` 通过，bundle 1,504,589 bytes；`test/product-app` + `theme-tokens` + `desktop-entry` + `paper-tiger-census` 共 632+ tests 通过。
- 运行时证据（preview CDP 9463）：sidebar 256px、bg `rgb(246,248,252)`、行 34px/r6、`新任务` 36px 透明底、Manrope/Noto 均 loaded、body font 以 Manrope 起首。
- 未决：`.workspace-create` 等仍走 `control-min-height` 的控件在 comfortable 下为 40px，留待屏幕级比对裁决；compact 下按钮与 comfortable 同为 32px（密度差异不体现在按钮高）。
