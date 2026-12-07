---
title: Sage 桌面端 Track 4A：全量 12 份样式表字号令牌化与 compact (90%) 动态字号档
doc_type: note
module: sage-shell
topic: sage-uiux-track4a-full-font-tokens-and-compact-scale
status: implemented
created: 2026-12-08
updated: 2026-12-08
owner: self
source: human+ai
---

# Sage 桌面端 Track 4A（ADR-0640）实施记录

- 对应 ADR：[ADR-0640](../../../adr/ADR-0640.md)
- 波次总计划：[2026-12-07-sage-uiux-craft-waves-plan.md](../../../plans/2026-12-07-sage-uiux-craft-waves-plan.md)

## Problem

Wave 2 引入 7 级 `--sage-fs-*` 后，12 份桌面样式表中仍有 669 处裸 `font-size: Npx` 未切换，30 处固定像素行高在大字号下偏紧（如 `.usage-kpi-value strong` `32px` 行高小于 `34px` `x-large` 字号），且高密度信息场景缺少 `compact (90%)` 档位。

## Decision

1. 将 12 份桌面样式表全部 669 处裸 `font-size: Npx`（排除按头像框缩放的 `.expert-avatar-initial`）迁移至 7 级 `var(--sage-fs-*)` 语义令牌，并将 30 处紧行高改为无单位比例 `line-height`。
2. 在 `theme-tokens.ts`、`appservice/contracts.ts` 与 `settings-view.tsx` 新增 `compact`（`10/11/12/12.5/14.5/18/25 px`）第四档动态字号，复用 `sage.settings.v1` `accessibility` 族与冷启动 HTML 注入。
3. 在 `desktop-design-scale.spec.ts` 新增 12 份样式表 0 裸 `font-size: Npx` 棘轮断言，同步更新相关单测与 `DESIGN.md` 至 v2.6。

## Alternatives considered

- 在 `styles-craft.ts` 追加选择器覆写：维护成本高且易漏掉新建组件，拒绝。
- 使用全局 `zoom` 缩放：破坏 1px 描边清晰度与标题亚线性比例，拒绝。

## Consequences

- 动态字号四档（`compact / standard / large / x-large`）现已全量覆盖全部 12 份桌面样式表，且新引入的裸像素字号会被单测自动拦截。
