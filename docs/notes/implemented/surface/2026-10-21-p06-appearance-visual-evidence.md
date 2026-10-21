---
title: P06 外观行视觉证据包（owner 签字前，pending-user-review）
doc_type: analysis
module: sage-shell
topic: p06-appearance-visual-evidence
status: review
created: 2026-10-21
updated: 2026-10-21
owner: self
source: human+ai
---

# P06 外观行视觉证据包（T03）

**一句话结论**：8 行里只有 `appearance.default` 拿到完整「Sage 截图 + Qoder 基线 + `compare.mjs` 输出」三件套；其余 7 个 `.open` 行只有结构证据（选项集对齐）。原因不是 Sage 做不到，而是两处材料缺口：Qoder 侧没有这 7 个状态的基线 PNG（矩阵源证据自述「没有本步独立截图」），Sage 侧的开态是 macOS 原生弹层，CDP 既不能驱动也不能截图。

每行状态一律 `pending-user-review`。本文**不含**任何 `verified`。

## 1. 条件与装置（全部真实运行）

- 启动：`node apps/sage-shell/scripts/dev-debug.mjs --no-build --no-materialize --root .sage-preview --cdp-port 9463 --inspect-port 9229`；取证：`node apps/sage-shell/scripts/capture-visual-acceptance.mjs --port 9463 --inspect-port 9229`。
- 窗口对齐：Electron 的 CDP **不实现** `Browser.getWindowForTarget` / `Browser.setWindowBounds`（实测报错 `'Browser.getWindowForTarget' wasn't found`）。改用 main inspector 的 `require('electron').BrowserWindow.setContentSize` 调**真实窗口**。
  - 请求内容区 1270×919；实际 1270×**905**（本次显示工作区 1680×937，窗口 frame 32 → 内容上限 905；实测上限随菜单栏/Dock 在 905–907 间浮动，已按次记录）。
  - dSF=2 → Sage 截图为 2540×1810。**未用合成视口**（320px reflow 除外，见 §2，已标 synthetic）。
- Qoder 基线：`assets/qoder-reference/screenshots/base-20261013/settings-appearance-mint-light-1270x919.png`，2540×1838（1270×919 @2）。实测为 hiddenInset 窗口图：内容自 y=0，红绿灯是 OS 叠加（像素扫描：左栏 mint (223,241,234) 到顶，红绿灯 (255,92,95) 在 y≈40 物理 px）。
- 对比裁剪：两侧**顶部对齐**裁剪到 2540×1810（Sage 全高；Qoder 去底部 28 物理行）。裁剪件在 `tmp/`，属一次性中间产物。
- 证据目录：`assets/sage-reference/screenshots/2026-10-21-p06-appearance/`（10 张 PNG + `sage-appearance-capture-readings-20261021.json` + `sage-appearance-compare-20261021.json`）。

## 2. 真实读数

| 项 | 读数 |
|---|---|
| 控件 | 8 个 select，全部 enabled；值：theme=system(跟随系统)、language=zh(中文)、density=comfortable(舒适)、fontStyle=sans(无衬线)、contentWidth=standard(标准)、terminalTheme=follow(跟随应用)、fileIcons=product(Sage)、iconAppearance=system(跟随系统) |
| 根 dataset | sageThemeRequested=system、sageThemeEffective=light、sageDensity=comfortable |
| Tab 顺序 | 从「点击面板标题」设定的顺序焦点起点起算：Tab 依次到达 8 个 select，顺序 = DOM 顺序（8/8 可达） |
| 焦点环 | 键盘聚焦时 computed `outline: solid 2px rgb(59, 129, 233)`（8/8）；另存 8 张焦点态截图 |
| 键盘（关闭态） | ArrowDown 不改值（8/8）；Escape 不改值。**开态弹层不可查**：macOS 原生 select 弹出层是 OS 窗口，CDP 不可驱动、不可截 |
| AX | `Accessibility.getFullAXTree` 296 节点；8 个 combobox，name=中文标签、value=当前值；保存按钮 name=保存到本设备；无 disabled 控件 |
| 320px reflow（synthetic viewport，已声明） | html/body scrollWidth=320（无横向溢出）；section 宽 210；8 控件均可见宽 166.8；保存按钮可见 |
| 窗口断言 | 宽度 1270 ✓；高度 905（≠919，上限推导见 §1）——唯一 FAIL 断言，属显示约束，非产品缺陷 |

## 3. `compare.mjs`（仪器读数，不是判据）

- 主读数（2 件套裁剪后）：`alignmentRatio = 1.000`（16/16，tol 色距≤3 且 edgeΔ≤0.15）。
- **阴性对照**：Sage 外观页 vs **Qoder 常规页**同样 = `1.000`（16/16）。
  ⇒ 在本次材料上，该仪器**分不出同族页面**。1.000 不构成「视觉通过」，不得引用为通过依据。
- 仪器边界：恒 `exit 0`；4×4 主导色 4-bit 桶 + 边缘密度；不校验尺寸/偏移（本次靠人工顶裁对齐）；RGBA alpha 被丢弃。可支撑：粗粒度色/密度相似。不可支撑：文本、几何、焦点、键盘、reflow、a11y、像素级结论。

## 4. 逐行检查表（8 行 × 7 项）

| 行 | 布局 | 主题 | density | 焦点 | 键盘 | 320px | 可访问性 | 状态 |
|---|---|---|---|---|---|---|---|---|
| `appearance.default` | 已查：2540×1810 截图 + 真实窗口读数；与基线 14 CSS px 高度差已声明 | 已查：浅色；effective=light | 已查：comfortable | 已查：8 控件真实键盘焦点 + focus ring 读数 + 截图 | 已查：Tab 34 停点；关闭态 ArrowDown/Escape 不改值 | 已查：无横向溢出；控件 166.8 可见 | 已查：8 combobox AX（名称+值） | pending-user-review |
| `appearance.color-mode.open` | 关闭态已查（焦点截图含控件位置）；开态不可查（原生弹层不可截） | 结构：选项集 auto/light/dark ↔ Sage light/dark/system | 不可查：开态未换 density 取证 | 已查：关闭控件键盘焦点 + focus ring | 部分：Tab 可达；开态弹层键行为不可查 | 关闭态已查（320 下可见）；开态不可查 | 已查：AX combobox（颜色模式，值=跟随系统） | pending-user-review |
| `appearance.terminal-theme.open` | 同上 | 结构：follow/manual（值名一致；标签 Sage「跟随应用/手动」↔ Qoder「跟随主题/手动调整」） | 不可查 | 已查 | 部分 | 关闭态已查 | 已查（终端主题，值=跟随应用） | pending-user-review |
| `appearance.language.open` | 同上 | 结构：zh/en（标签「中文」↔「简体中文」） | 不可查 | 已查 | 部分 | 关闭态已查 | 已查（语言，值=中文） | pending-user-review |
| `appearance.font-style.open` | 同上 | 结构：sans/serif 完全一致 | 不可查 | 已查 | 部分 | 关闭态已查 | 已查（字体风格，值=无衬线） | pending-user-review |
| `appearance.content-width.open` | 同上 | 结构：standard/wide ↔ default/wide（标签一致） | 不可查 | 已查 | 部分 | 关闭态已查 | 已查（内容宽度，值=标准） | pending-user-review |
| `appearance.file-icons.open` | 同上 | 结构：product/material ↔ qoder/material（标签 Sage/Material ↔ Qoder/Material File Icons） | 不可查 | 已查 | 部分 | 关闭态已查 | 已查（文件图标，值=Sage） | pending-user-review |
| `appearance.icon-appearance.open` | 同上 | 结构：system/light/dark ↔ follow-app/light/dark（标签「跟随系统」↔「跟随 Qoder」） | 不可查 | 已查 | 部分 | 关闭态已查 | 已查（图标外观，值=跟随系统） | pending-user-review |

## 5. REA provenance（结构证据来源）

- 对象：`/Applications/Qoder.app` 0.4.4；`Contents/Resources/app.asar`，sha256 `230b20536c7703cf1fc1500cddd072bd383e697ff5aac0056f4f7bac9c9346f3`。
- 模块：`out/renderer/assets/index-nRmb_3VI.js`；外观页 JSX 起于字符 15843890；zh i18n 块 @5617527、en @5733570；7 个下拉的 SelectItem 字符偏移（15844786 / 15845098 / 15845407 / 15846847 / 15846942 / 15847809 / 15847872 / 15848336 / 15848423 / 15848943 / 15849036 / 15849524 / 15849617 / 15851356 / 15851460 / 15851545）。
- 方法：static-bundle（直接 asar 解析 + JSX/i18n 锚点）。REA CLI 全量 run `provider_timeout`（partial observation `ev_c06e3141…`）；单模块 run evidence_id `ev_f6fff587…`，worker heap 约束已记录。
- 逐行选项集与差异表见 `drafts/analysis/qoder-re-appearance-options-draft-20261021.json`。

**结构证据只证明「Sage 的下拉提供了与 Qoder 相同数量、同语义的选项」，不证明像素一致、默认值或持久化。**

## 6. 边界与未证

1. 7 行无 Qoder 基线 PNG：**不是 Sage 的缺陷**，是观测材料缺失（矩阵 `source.evidence` 自述「本步记录原产品 AX、实际打开与 Escape 关闭；没有本步独立截图」「原始参考 PNG 未导出到本地」）。
2. 内容高度 905 ≠ 919：显示工作区 937 − frame 32 的上限；真实窗口，不是合成视口。
3. 未证：Sage 开态弹层的视觉；开态下的焦点走查；density 变更下的开态；打包版（本包只用 dev 装载 `.sage-preview`）。
4. `compare.mjs` 阴性对照已证其无区分度；其读数只能随包存档，不能当判据。
5. 捕获卫生：截图前必须显式 `Emulation.clearDeviceMetricsOverride` 并落掉焦点环。一次中间运行里残留的 device-metrics override 让截图带上 Chromium 尺寸角标（1270px × 905px）；已修复并用「干净默认态」重拍。重跑时保留这两步。
5. 本包只覆盖 8 条外观行；其余 settings 行不在本单。