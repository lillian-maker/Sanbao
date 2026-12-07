---
title: Sage 桌面端 Track 4B：历史兼容 DARK_MODE_STYLE WCAG AA 对比度调优
doc_type: note
module: sage-shell
topic: sage-uiux-track4b-legacy-dark-wcag-contrast
status: implemented
created: 2026-12-08
updated: 2026-12-08
owner: self
source: human+ai
---

# Sage 桌面端 Track 4B（ADR-0641）实施记录

- 对应 ADR：[ADR-0641](../../../adr/ADR-0641.md)
- 波次总计划：[2026-12-07-sage-uiux-craft-waves-plan.md](../../../plans/2026-12-07-sage-uiux-craft-waves-plan.md)

## Problem

历史兼容样式别名 `style === 'dark'`（`DARK_MODE_STYLE`）未享受 ADR-0618 / ADR-0632 的暗色对比度升级，其 `success`、`warning`、`link`、`unread-text`、`faint`、`action-hover` 均低于 WCAG AA `4.5:1`，且 `border` 与 `overlay` 同色（`1.00:1`）。

## Decision

1. 在 `theme-tokens.ts` 的 `DARK_MODE_STYLE` 中保留冷石板深色表面与主按钮底色 `#4a76ad`，对齐 `SAGE_APPROVED_PAINTS.sage.dark` 的 `success`/`warning`/`link`/`unread`/`unread-text`/`attachment`，并将 `faint`/`canvas-tertiary` 调至 `#9aa8b8`、`brand`/`focus`/`brand-border`/`field-border` 调至 `#7ca6d6`、`action-hover` 调至 `#3d69a0`、`border` 调至 `#6e8196`、`divider` 调至 `#4d5f73`、`disabled-text` 调至 `#8a9aad`。
2. 在 `test/theme-a2.spec.ts` 增加全 5 表面 WCAG AA（`>= 4.5:1`）与 1.4.11 边框（`>= 3.0:1`）自动校验，并同步 `test/style-matrix.spec.ts` 与 `DESIGN.md` v2.6。

## Alternatives considered

- 静默删除或改写用户本地保存的 `style: "dark"`：破坏向后兼容，拒绝。
- 修改底层 `DARK_THEME_TOKENS` 常量：破坏既有 Figma 原始基准锚定测试，拒绝。

## Consequences

- 历史 `style === 'dark'` 别名与 5 套活动主题全部达到 WCAG AA / 1.4.11 对比度底线，且不破坏既有表面层次与活动主题契约。
