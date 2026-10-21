---
title: 语音页视觉验收签字（owner，2026-10-21）
doc_type: workflow
module: sage-shell
topic: p06-voice-visual-signoff
status: stable
created: 2026-10-21
updated: 2026-10-21
owner: self
source: human
---

# 语音页视觉验收签字

- 证据包：[语音页视觉证据包](2026-10-21-p06-voice-visual-evidence.md)
- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D3（visualAcceptance 由 owner 逐行签字）、
  [ADR-0385](../../../adr/ADR-0385.md)（结构性不适用计入覆盖）

## Decision

**owner 于 2026-10-21 签字通过，覆盖 3 条语音行：**

- `QDR.P06.settings.voice.entry`
- `QDR.P06.settings.voice.default`
- `QDR.P06.settings.voice.word.draft`

签字对象是上列证据包。证据包给出了七项检查的读数与「不可查 + 具名原因」，
全部来自**正式签名的打包版真实窗口**，11 项断言通过。

## 签字范围与已知边界

1. **`常用词纠正`（唯一有活控件的一行）**：布局 / 键盘 / 320px / 可访问性四项有真实读数；
   键盘动力学有**双向对照**——草稿为空时「添加」按钮不可聚焦且 disabled，输入后 enabled，
   逐字清空后重新 disabled。焦点项：输入框实测在 Tab 顺序里。
2. **`实时语音快捷键`**：按钮可达、可聚焦、320px 下不溢出。**开态弹窗未逐项走查**——
   弹窗内两个按钮都是 disabled（页面自写「录制与保存未接线」），本包只证明按钮可达。
3. **其余 11 行纯观察行**：布局与 320px 有真实读数；**焦点与键盘按
   [ADR-0385](../../../adr/ADR-0385.md) 记「结构性不适用」**——行内没有任何可聚焦元素，
   不是没查。owner 已按该 ADR 计入覆盖。
4. **没有 Qoder 语音页基线 PNG**。因此本签字的范围**不包括**与原产品的像素或布局比对，
   只包括「Sage 语音页在真实窗口里是这样、内部一致、可键盘操作、无 320px 溢出」。

owner 知悉以上边界后签字。签字不等于「与原产品视觉一致已证明」。

## 后果

矩阵中这 3 行的 `visualAcceptance` 置 `verified`、`integrationStatus` 置 `integrated`，
成为本项目第二批 `integrated` 行（第一批是 8 条 P06 外观行）。

## 未覆盖

`QDR.P06.settings.voice.tone.open` / `speed.open` / `duration.open` / `input-device.open` /
`shortcut.edit` 五行的 `ui` 与 `applicationService` 仍 pending——它们的控件 Sage 没有渲染，
不属于本签字的「页面已存在」范围。
