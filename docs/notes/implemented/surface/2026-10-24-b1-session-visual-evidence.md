---
title: B1 session 面视觉证据包（S10 上下文 chip / O02 文件菜单，owner 签字前）
doc_type: analysis
module: sage-shell
topic: b1-session-visual-evidence
status: review
created: 2026-10-24
updated: 2026-10-24
owner: self
source: human+ai
---

# B1 session 面视觉证据包

**一句话结论**：`QDR.S10.context.usage` 与 `QDR.O02.files.menu.open` 两行的七项视觉读数
全部取得，六条断言全部通过。两行状态一律 `pending-user-review`；本文**不含**任何 `verified`。

- 证据器械：`apps/sage-shell/scripts/capture-session-visual.mjs`（本次新增）
- 原始读数：[session-visual-result.json](../../../../../assets/sage-reference/screenshots/2026-10-24-b1-session/session-visual-result.json)
- 截图目录：`assets/sage-reference/screenshots/2026-10-24-b1-session/`
- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D3（visualAcceptance 由 owner 逐行签字）

## 1. 条件与装置

| 项 | 读数 |
|---|---|
| 产物 | DMG-06 验收通过的那枚签名 DMG 的**安装副本**（`codesignVerified: true`，sha256 `18dc93d6…`） |
| 窗口 | 1280×808 内容区，dpr 1。**未调整尺寸**：Electron CDP 无 `Browser.setWindowBounds`（2026-10-21 与 2026-10-24 两次探测均为 `'Browser.setWindowBounds' wasn't found`），读数取自实际窗口 |
| 主题 / density | requested `system`，effective `light`，density `comfortable` |
| 前置 | 真实回合已完成，chip 由宿主送达的投影驱动（`27209 / 1000000`） |
| 取证方式 | 真实 CDP 点击、真实键盘事件、`Accessibility.getFullAXTree`、`Page.captureScreenshot` |

## 2. 逐项读数

| 检查 | 读数 | 判定 |
|---|---|---|
| **布局** | chip 初始 y=816（视口 808，在折叠线以下）；`.product-surface` 可滚动（scrollHeight 849 / clientHeight 789）；滚到底后 y=756、71×21、x=621 | 可达且完整 |
| **主题** | 有效主题 `light`，chip 计算色 `rgb(99, 98, 97)`、字号 11px；**深色档未单独取证**（见 §4） | 单主题有读数 |
| **density** | `comfortable`；chip 尺寸 71×21 | 有读数 |
| **焦点** | 上下文触发器经 **28 次 Tab** 到达 | 可达 |
| **键盘** | Escape 关闭上下文菜单（开→关真实观测） | 成立 |
| **窄宽** | 320 CSS px（Emulation，**已声明为合成视口**）：htmlScroll 320、bodyScroll 320，无横向溢出；chip 仍在视口内 | 成立 |
| **可访问性** | AX 树 261 节点；chip 以 `StaticText "上下文 "` + `StaticText "%"` 呈现；触发器 `button "添加上下文"` 在树内 | 成立 |

## 3. 文件菜单（O02）

| 项 | 读数 |
|---|---|
| 菜单矩形 | y=467.5，高 202.5 —— 完整在视口内 |
| 「工作区文件」项 | 存在于 y=569.5，可点击 |
| 路由读数 | `POST /.sage/workspace/files/candidates` → 200 `read`，`entryCount: 0`，`truncated: false` |
| 菜单项文案 | 「工作区文件」（该工作区当时无候选文件，故条目数为 0） |

## 4. 已知边界（登记，不是完成）

1. **深色主题未单独取证。** 本次只拿到 `light` 一档的 chip 读色与截图。外观页证据包对每个主题各取证一次；本包没有，因为切换系统主题需要改真实 OS 外观，不在本轮装置内。
2. **未在 1270×919 精确尺寸取证。** Electron CDP 无法设窗口尺寸，读数是 1280×808。与外观包的尺寸不可直接逐像素对照。
3. **320px 为合成视口**，非真实窗口；与外观包同一口径。
4. **density 只测了 `comfortable`。** `compact` 档未取证。
5. **chip 初始在折叠线以下**是产品在短窗口下的正常表现（页面可滚动），不是裁剪。本包记录该事实，不把它当作缺陷也不当作通过项。

## 5. 我在取证过程中自己犯的两个错

两条都是**仪器比产品严**，且都由把「我的断言」当成「产品的要求」造成：

1. **布局断言要求 chip 不滚动就在视口内。** 真实情况是 chip 位于可滚动页面的底部，短窗口下必然在折叠线以下。断言失败时产品是对的，错的是判据——它量的是我的严格程度。改为「滚动后可达且完整」，并把初始位置作为事实记录。
2. **AX 断言要求单个节点同时含「上下文」与「%」。** AX 树把该文本拆成两个 `StaticText`。改为在树内分别查找标签与百分号。

两条都已修正并重跑；本包的数据来自修正后的运行。

## 6. 待 owner 裁决

两行是否据此签字。签字文件拟名
`2026-10-24-b1-session-visual-signoff.md`，与
[语音页签字](../../implemented/surface/2026-10-21-p06-voice-visual-signoff.md) 同形。

签字前请确认 §4 的五条边界是否可接受——尤其第 1、4 条（深色主题与 compact density 未取证）。
