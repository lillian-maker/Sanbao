---
title: 设计尺度 B7 后半——字号七级、圆角四级与棘轮
doc_type: other
module: sage-shell
topic: design-scale-b7b
status: implemented
created: 2026-11-16
updated: 2026-11-16
owner: self
source: human+ai
---

# 设计尺度 B7 后半

- ADR：[ADR-0491](../../../adr/ADR-0491.md) D7。
- 规则文件：[DESIGN.md](../../../../apps/sage-shell/DESIGN.md)。

## Problem

审计时样式表里有 19 种字号和 13 种圆角。标题与正文拉不开层级；同类控件的圆角不一致。
没有任何机制阻止新的字面值继续加入。

## Decision

1. 字号收敛到 11 / 12 / 13 / 14 / 16 / 20 / 28 px；圆角收敛到 6 / 10 / 14 / 999 px。
2. 本批替换 4 个样式表中的 83 处：`styles.ts`、`styles-lifecycle.ts`、`styles-sidebar.ts`、`styles-shell.ts`。
3. 映射规则：15px 在标题类选择器取 16，其余取 14；18px 在标题类取 20，其余取 16；8px 圆角在控件类选择器取 6，其余取 10。头像首字不参与。
4. `desktop-design-scale.spec.ts` 逐文件设上限。未登记的样式表上限为 0。
5. 规则写入 `apps/sage-shell/DESIGN.md`。它放在产品壳目录下，不放仓库根目录。
6. 同批完成会话页自身的 5 处原因码插值（B2 中不依赖并发改动的部分）。

## Alternatives considered

- **把数值改成 CSS 变量**：未做。现有测试禁止样式表声明自定义属性，变量要先进 `theme-tokens.ts`，属于另一批。
- **连同 `styles-overhaul.ts` 一起替换**：否决。该文件有其他任务的未提交改动；它按当日实测数登记上限（字号 7、圆角 26）。

## Consequences

- 已验证：全量测试通过；隔离实例截图复核了首页、专家、扩展、自动化、模型设置、知识中心六页，无布局错位。
- 未验证：其余页面的逐页截图；深色模式。
- 包体余量不变（约 16 KB）。
- 会话页主体重构、`styles-overhaul.ts` 的 33 处离尺度值仍待并发改动提交后处理。
