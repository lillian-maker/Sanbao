---
title: P06 模型行视觉验收签字（owner，2026-10-24）
doc_type: workflow
module: sage-shell
topic: p06-models-visual-signoff
status: stable
created: 2026-10-24
updated: 2026-10-24
owner: self
source: human
---

# P06 模型行视觉验收签字

- 证据包：[P06 模型行视觉证据包](2026-10-24-p06-models-visual-evidence.md)
- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D3（visualAcceptance 由 owner 逐行签字）

## Decision

**owner 于 2026-10-24 签字通过，覆盖 8 条 P06 模型行。**

签字对象是上列证据包。owner 已阅读证据包的读数与边界，并接受以下限制：

1. 8 行读数来自未登录 dev 实例。3 行依赖已配置模型数据，不在本次签字范围。
2. 开态菜单没有独立截图。开态结论来自 DOM 读数（listbox 渲染、条目数、Escape 关闭、焦点返回）。
3. density 只有根属性读数。焦点与 320px 是面板级读数，不是每个开态各自一套。
4. 可访问性未做「缺 `aria-label` 假控件」阴性对照。

## 签字范围

- `QDR.P06.settings.models.entry`
- `QDR.P06.settings.models.add.default`
- `QDR.P06.settings.models.provider.open`
- `QDR.P06.settings.models.deepseek.type.open`
- `QDR.P06.settings.models.add.openai-compatible`
- `QDR.P06.settings.models.openai-compatible.api-type.open`
- `QDR.P06.settings.models.add.anthropic-compatible`
- `QDR.P06.settings.models.discard.open`

## 不在签字范围

- `QDR.P06.settings.models.default`
- `QDR.P06.settings.models.add.deepseek`
- `QDR.P06.settings.models.deepseek.models.open`

这三行需要登录后读取已配置模型数据。它们保持 `visualAcceptance: pending`。

## 后果

矩阵中上列 8 行的 `visualAcceptance` 置 `verified`，`integrationStatus` 置 `integrated`。
summary 由 `deriveSummary()` 重算。

签字不等于「像素级一致已证明」。它等于「在上述证据范围内，这 8 行的视觉呈现可以接受」。
