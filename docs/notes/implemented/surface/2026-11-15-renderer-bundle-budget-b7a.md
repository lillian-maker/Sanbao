---
title: 渲染包预算 B7 前半——构建期剥离 CSS 注释，删除未引用规则
doc_type: other
module: sage-shell
topic: renderer-bundle-budget-b7a
status: implemented
created: 2026-11-15
updated: 2026-11-15
owner: self
source: human+ai
---

# 渲染包预算 B7 前半

- ADR：[ADR-0491](../../../adr/ADR-0491.md) D6。
- 前序：[B4 Note](2026-11-15-workspace-page-and-diagnostics-b4.md) 记录了预算余量只剩约 2.5 KB。

## Problem

`desktop-bundle.js` 的预算是 5,400,000 字节。样式表是 TypeScript 模板字符串，CSS 注释是字符串的一部分，压缩器不会删除它们。
每个渲染包因此带着约 8 KB 的维护者注释。另有 44 条规则的类名在 `src/` 与 `test/` 中没有任何引用。

## Decision

1. **构建期剥离**。`scripts/css-comment-strip.mjs` 是一个 esbuild `onLoad` 插件。它只处理 `product/app/desktop/styles*.ts`，只删除独占一行的 CSS 注释。源码不变，注释继续说明规则存在的原因。
2. **删除 44 条未引用规则**（`styles.ts`）。判定条件：规则的每个选择器都含有一个类名，该类名不出现在任何非样式源码或测试中，也不匹配任何运行时拼接的类名前缀。
3. **测试钉住三件事**：剥离函数只删注释行；每个样式表剥离前后的规则行完全相同；构建产物里找不到任何样式表注释。

## Alternatives considered

- **直接删掉源码里的注释**：否决。注释记录的是「为什么」；并且三个样式表有并发未提交改动。
- **提高预算**：否决。原因同 B4 Note。
- **用 CSS 压缩器处理整份样式**：否决。多一个依赖，而且会改动规则文本，现有测试按规则原文断言。

## Consequences

- 包体从 5,397,520 降到 5,383,692 字节，余量从 2,480 升到 16,308 字节。
- esbuild 的 `onLoad` 过滤器按 Go 正则编译，不接受 `u` 标志。首次构建因此失败过一次；过滤器已去掉该标志并加了注释。
- 未做：字号 19 → 7、圆角 13 → 4 的 token 收口（B7 后半）。
