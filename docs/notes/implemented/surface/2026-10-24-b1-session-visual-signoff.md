---
title: B1 session 面视觉验收签字（owner，2026-10-24）
doc_type: workflow
module: sage-shell
topic: b1-session-visual-signoff
status: stable
created: 2026-10-24
updated: 2026-10-24
owner: self
source: human
---

# B1 session 面视觉验收签字

- 证据包：[B1 session 面视觉证据包](2026-10-24-b1-session-visual-evidence.md)
- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D3（visualAcceptance 由 owner 逐行签字）

## Decision

**owner 于 2026-10-24 签字通过，覆盖 2 条 session 面状态：**

- `QDR.S10.context.usage`（composer 的「上下文 NN%」chip）
- `QDR.O02.files.menu.open`（添加上下文 → 工作区文件 子菜单）

签字对象是上列证据包。证据包给出了七项检查中可查项的读数与「不可查 + 具名原因」，
全部来自**正式签名 DMG 的安装副本**（`codesignVerified: true`），六项断言通过。

## 签字范围与已知边界

owner 在明确知悉下列边界后签字：

1. **深色主题未单独取证。** 只拿到 `effective: light` 一档的 chip 算色（`rgb(99, 98, 97)`）
   与截图。切换档位需要改真实 OS 外观，不在本轮装置内。owner 接受该边界。
2. **`compact` density 未取证。** 只测了 `comfortable`。owner 接受该边界。
3. **窗口未能调到 1270×919。** Electron CDP 不实现 `Browser.setWindowBounds`
   （2026-10-21 与 2026-10-24 两次探测均为 `'Browser.setWindowBounds' wasn't found`），
   读数是实际窗口 1280×808、dpr 1。与外观包的尺寸不可逐像素对照。owner 接受该边界。
4. **320px 为合成视口**（`Emulation.setDeviceMetricsOverride`），非真实窗口；
   与 P06 外观包同一口径。
5. **chip 初始在折叠线以下**（y=816，视口 808）是产品在短窗口下的正常表现：
   `.product-surface` 可滚动（scrollHeight 849 / clientHeight 789），滚到底后 y=756 完整可见。
   本签字把它记为**事实**，既不作缺陷也不作通过依据；布局项的判据是「滚动后可达且完整」。

## 取证器械自身的两个错（已修正，记录以防复发）

签字依据来自修正后的运行。修正前的两版判据都比产品严，失败的是仪器不是产品：

1. 布局断言要求 chip 不滚动即在视口内——页面可滚，短窗口下它必然在折叠线下。
2. AX 断言要求单个节点同时含「上下文」与「%」——AX 树把该文本拆成两个 `StaticText`。

两条均属「判据量的是作者的严格程度，不是被测量的产品」。

## 后果

矩阵中这 2 行的 `visualAcceptance` 置 `verified`、`integrationStatus` 置 `integrated`。
届时 `integrated` 由 11 → 13，`visualAcceptance` 的 pending 192 → 190、verified 11 → 13。

签字不等于「与原产品视觉一致已证明」，也不等于该两行的实现完全等价于 Sanbao 原状态。

## 未覆盖（登记，不是完成）

1. `QDR.O02.files.menu.open` 的条目数为 0：取证工作区当时没有候选文件。
   本条证明的是**菜单与入口可达、路由返回 `read`**，不证明候选列表在有文件时的渲染。
2. 菜单内除「工作区文件」外的其余入口未逐项走查。
3. 深色与 `compact` 两档的补测，以及 1270×919 的精确尺寸取证，留待有真实窗口控制手段时进行。
