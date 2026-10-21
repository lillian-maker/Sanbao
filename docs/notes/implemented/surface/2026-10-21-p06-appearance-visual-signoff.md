---
title: P06 外观行视觉验收签字（owner，2026-10-21）
doc_type: workflow
module: sage-shell
topic: p06-appearance-visual-signoff
status: stable
created: 2026-10-21
updated: 2026-10-21
owner: self
source: human
---

# P06 外观行视觉验收签字

- 证据包：[P06 外观行视觉证据包](2026-10-21-p06-appearance-visual-evidence.md)
- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D3（visualAcceptance 由 owner 逐行签字）

## Decision

**owner 于 2026-10-21 签字通过，覆盖 8 条 P06 外观行。**

签字对象是上列证据包。证据包逐行给出了七项检查（布局 / 主题 / density / 焦点 /
键盘 / 320px reflow / 可访问性）的「已查」或「不可查 + 具名原因」。

## 签字范围与已知边界

1. **`appearance.default`**：七项全查。Sage 截图 2540×1810（真实窗口，内容区 1270×905@2x），
   Qoder 基线 2540×1838；14 CSS px 高度差已声明，对比用顶部对齐裁剪。
2. **7 个 `.open` 行**：3 项充分（焦点 = 关闭控件真实键盘焦点 + focus ring；
   320px = 关闭态可见无溢出；可访问性 = AX combobox 名称与值）、1 项结构（主题 =
   选项集对齐）、1 项部分（键盘 = Tab 可达、关闭态 ArrowDown/Escape 不改值）、
   2 项受限（布局 = 开态不可截；density = 开态未换 density 取证）。
   **受限原因不是 Sage 的缺陷**：Qoder 侧没有这 7 个状态的基线 PNG（矩阵源证据自述
   「没有本步独立截图」），Sage 侧开态是 macOS 原生弹层，CDP 既不能驱动也不能截图。
3. **`compare.mjs` 不作为通过依据**。它的阴性对照（Sage 外观页 vs Qoder **常规页**）
   同样得 16/16 = 1.000，说明在本次材料上该仪器没有区分度。主读数 1.000 只作为
   仪器输出存档。

owner 知悉以上边界后签字。签字不等于「像素级一致已证明」；它等于「在上述证据范围内，
这 8 行的视觉呈现可以接受」。

## 后果

矩阵中这 8 行的 `visualAcceptance` 置 `verified`、`integrationStatus` 置 `integrated`，
成为本项目第一批 `integrated` 行。

## 未覆盖

`QDR.P06.settings.appearance.entry`（导航入口）不在签字范围：它的 `applicationService`
仍 blocked、`electronAcceptance` 仍 pending。
