---
title: P06 模型行登录态视觉验收签字（owner，2026-10-25）
doc_type: workflow
module: sage-shell
topic: p06-models-signed-in-visual-signoff
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human
---

# P06 模型行登录态视觉验收签字

- 证据包：[P06 模型行登录态视觉证据包](2026-10-25-p06-models-signed-in-visual-evidence.md)
- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D3（visualAcceptance 由 owner 逐行签字）

## Decision

**owner 于 2026-10-25 签字通过，覆盖 3 条 P06 模型行。**

owner 已阅读证据包的读数与边界，并接受以下限制：

1. 读数来自 dev 实例，不是打包版。
2. 截图是 `@1x`（当前显示器 `devicePixelRatio=1`），与前一批 `@2x` 不同。
3. 模型菜单的 live catalog 名称是 `DeepSeek-V41-Flash` / `DeepSeek-V4-Pro`，与 Qoder 观察记录
   `DeepSeek-Flash` / `DeepSeek-V4-Pro` 不完全一致。这是已安装目录的数据事实。
4. Qoder 的模型页 tracked 基线是已配置列表；本行定义是未配置的空列表。
5. 可访问性未做「缺 `aria-label` 假控件」的阴性对照。
6. 凭据状态行在面板初次读数时仍为「正在读取凭据状态…」；本签字不覆盖凭据卡片的 VA。

## 签字范围

- `QDR.P06.settings.models.default`
- `QDR.P06.settings.models.add.deepseek`
- `QDR.P06.settings.models.deepseek.models.open`

## 不在签字范围

上一批已签的 8 条 models 行不在本次范围。它们保持已签字状态。

## 后果

矩阵中上列 3 行的 `visualAcceptance` 置 `verified`，`integrationStatus` 置 `integrated`。
summary 由 `deriveSummary()` 重算。

签字不等于「像素级一致已证明」。它等于「在上述证据范围内，这 3 行的视觉呈现可以接受」。
