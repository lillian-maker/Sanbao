---
title: 语音页视觉证据包（owner 签字前，pending-user-review）
doc_type: analysis
module: sage-shell
topic: p06-voice-visual-evidence
status: review
created: 2026-10-21
updated: 2026-10-21
owner: self
source: human+ai
---

# 语音页视觉证据包（T-voice）

**一句话结论**：语音页 13 行里，只有 `常用词纠正` 一行有活控件（可写草稿 + 添加按钮），
其余 12 行是纯观察行。所以本包的取证形状与外观包不同：外观包是「8 个下拉逐项查七项」，
本包是「1 个输入控件的完整动力学 + 12 行结构与可见性 + 320px reflow」。

每行状态一律 `pending-user-review`。本文**不含**任何 `verified`。

## 1. 条件与装置（全部真实运行）

- 启动：正式签名的打包版 `packaging-sage/staging/Sage.app`，`SAGE_ROOT` 指向全新空根
  （`$HOME/.sage-voice-visual-20261021`，运行前不存在），
  参数 `--remote-debugging-port=9463 --inspect=9229`。
- 签名身份：`Sage Local Code Signing`（本包不依赖签名，但它与 DMG-09 验收同一产物）。
- 取证脚本：`apps/sage-shell/scripts/capture-voice-visual.mjs`（本次新增）。
- 窗口对齐：Electron CDP **不实现** `Browser.getWindowForTarget` / `Browser.setWindowBounds`，
  改用 main inspector 的 `BrowserWindow.setContentSize` 调**真实窗口**。
  - 请求内容区 1270×919；实际 1270×**911**（本次工作区 943，frame 32 → 上限 911）。
  - dSF=2 → 截图为 2540×1822。
- 320px reflow 用 `Emulation.setDeviceMetricsOverride`，**已声明为合成视口**（非真实窗口）。

## 2. 真实读数

| 项 | 读数 |
|---|---|
| 窗口 | 请求 1270×919，实际 1270×911（dpr 2）；工作区 943，frame 32，上限 911 |
| 页头 | `h2` = 语音；副文案 =「语音输入与实时语音设置。录音尚未接入；常用词草稿由本机设置保存。」 |
| 分组 | `["通用", "语音输入", "实时语音", "录音纪要"]`（四组，与观察一致） |
| 行数 | 13（`li.settings-observed-row`） |
| 行状态徽标 | `未接线` × 12、`本机保存` × 1（`常用词纠正`） |
| 有控件的行 | 2：`常用词纠正`（输入 + 添加按钮）、`实时语音快捷键`（修改按钮） |
| 草稿输入 | `input[aria-label="添加词汇"]`，enabled，空值，宽 160px |
| 添加按钮 | `button[aria-label="添加词汇按钮"]`，**初始 disabled**，标签「添加」 |
| AX | `Accessibility.getFullAXTree` 384 节点；role 分布前列：StaticText 92、InlineTextBox 92、none 52、button 41、listitem 37 |
| AX 关键项 | `textbox` name=`添加词汇`，无 disabled |
| Tab 顺序（真实键盘） | 从 `document.body` 起：`添加词汇` → `修改 实时语音快捷键 快捷键` → 收起侧栏 → … → `设置项 语音`。**草稿为空时 `添加词汇按钮` 不在 Tab 顺序里**（disabled 不可聚焦） |
| 键盘动力学 | 输入 `visual-check` → 添加按钮 enabled；逐字 Backspace 清空 → 重新 disabled |
| 320px reflow（synthetic，已声明） | html/body `scrollWidth` = 320（无横向溢出）；13 行全部 visible 且 `right ≤ 321` |

截图（`assets/sage-reference/screenshots/2026-10-21-voice-pane/`）：
- `sage-settings-voice-default-1270x911@2x.png`（默认态，无焦点环）
- `sage-settings-voice-draft-typed-1270x911@2x.png`（草稿已输入，添加按钮变 enabled）
- `sage-settings-voice-reflow-320x900@1x.png`（320px 合成视口）
- 读数原件：`sage-settings-voice-capture-readings-20261021.json`

## 3. 断言结果（12 项，全 ok）

```
ok window-content-width-1270 : inner width 1270 (dpr 2)
ok window-content-height     : inner height 911; work area 943, frame 32, max content 911
ok pane-heading              : 语音
ok pane-four-groups          : ["通用","语音输入","实时语音","录音纪要"]
ok pane-thirteen-rows        : 13
ok ax-add-input-present      : [{role:"textbox", name:"添加词汇"}]
ok tab-reaches-draft-input   : 添加词汇 → 修改快捷键 → … → 设置项 语音
ok tab-skips-disabled-add-button : button in tab order while draft empty: false
ok add-button-enables-on-input   : before true, after false
ok add-button-disables-when-empty: after clearing: disabled true
ok 320px-no-horizontal-overflow  : html 320, body 320
ok 320px-all-rows-visible-inside-viewport : all inside
```

**两条断言是彼此的阴性对照**：
- `tab-skips-disabled-add-button`（空态不可达）↔ `add-button-enables-on-input`（有值时可达）；
- `add-button-enables-on-input`（有值 enabled）↔ `add-button-disables-when-empty`（清空 disabled）。

只测其中任一条，一个「按钮恒 disabled」或「按钮恒 enabled」的实现都能过。

## 4. 逐行检查表（13 行 × 7 项）

11 行纯观察行的七项读数相同（同一 `settings-observed-row` 模板），差异只有文本。
`常用词纠正` 单列，因为它有活控件。

| 行 | 布局 | 主题 | density | 焦点 | 键盘 | 320px | 可访问性 | 状态 |
|---|---|---|---|---|---|---|---|---|
| `常用词纠正`（本机保存） | 已查：真实窗口 1270×911；行内 2 控件可见（输入 160×29.6，按钮 labels 添加） | 结构：消费 `--sage-*` token | 结构：行距走 `--sage-density-*` | 已查：输入框可聚焦，Tab 顺序实测可达 | 已查：输入→enabled、清空→disabled（截图两张为证） | 已查：320px 下输入与按钮均 inside、无溢出 | 已查：AX `textbox` name=添加词汇 | pending-user-review |
| `实时语音快捷键`（未接线） | 已查：行内「修改快捷键」按钮可见 | 结构 | 结构 | 已查：Tab 顺序里可达（实测第二位） | 部分：按钮可聚焦；点击后弹窗内容未逐一走查 | 已查：320px 下 inside | 已查：AX `button` 名含「修改 实时语音快捷键 快捷键」 | pending-user-review |
| 其余 11 行（纯观察，`未接线`） | 已查：13 行全部 visible，无溢出 | 结构 | 结构 | **不适用**：行内无可聚焦元素 | **不适用**：无交互元素 | 已查：320px 下全部 inside | 部分：AX 有 `listitem`/`StaticText`，行本身无 aria | pending-user-review |

**「不适用」的口径**：这 11 行的焦点与键盘两项是**结构性不存在**（行内没有可聚焦元素），
不是「没查」。这不是证据不足，是该页没有交互面。
源码依据（ADR-0385 D1#2 要求）：这些行由 `settings-view.tsx:268-278` 的同一模板渲染，
行内只有 `span.settings-row-tile`（`aria-hidden`）、`span.settings-row-text` 与
`span.settings-observed-state` 三个非交互 `span`；`input` / `button` 只在 `常用词纠正`
（`:463-468`）与 `实时语音快捷键`（`:459-461`）两行按 `row.label` 条件渲染。

## 5. 与 P06 外观包的形状差异（供签收时对照）

| | 外观包 | 本包 |
|---|---|---|
| 控件数 | 8 个 select | 1 个 text + 1 个 button |
| 可查项 | 7 项都能落「已查 / 不可查+原因」 | 11 行有 2 项结构性「不适用」 |
| Qoder 基线 PNG | 有（`settings-appearance-mint-light-1270x919.png`） | **有**：`settings-voice-mint-light-1270x919.png`（2540×1838，`e3306319` 起已跟踪） |
| `compare.mjs` | 有读数（但阴性对照证明无区分度） | **已跑**：alignment 1.000（16/16），但见下条的仪器边界 |

## 6. 边界与未证

1. **基线 PNG 存在，`compare.mjs` 已跑，但它的读数不能当判据。**
   基线：`settings-voice-mint-light-1270x919.png`（2540×1838）。Sage 侧：2540×1822（内容区 1270×911
   @2x，比基线矮 16 物理 px ≈ 8 CSS px，是工作区高度上限所致，属显示约束）。
   `compare.mjs` 读数 alignment 1.000（16/16）。**但这个数字没有区分度**：
   4×4 粗网格在两侧大片面板背景上都取到同一组 RGB（`13,15,14` / `15,15,15`，`d=0`），
   而 P06 外观包已用阴性对照证明同一仪器分不出同族页面（Sage 外观页 vs Qoder **常规页**同样 1.000）。
   所以本包**存档该读数、不作通过依据**。
   **未做**：与基线的逐区域人眼比对、布局尺寸对齐（两侧高度不同，直接叠图会比错位）。
2. **开态弹层未查**：「修改实时语音快捷键」打开的弹窗（`ShortcutEditModal`）里两个按钮
   都是 disabled（页面自己写「录制与保存未接线」）。本包只证明按钮可达，未逐项走查弹窗。
3. **录音、语音输入、实时语音、播报、屏幕上下文全部未接线**，本包不证明它们可用。
   页面文案自己写着「录音尚未接入」。
4. **11 行纯观察行的「未接线」徽标是正确的产品状态**，不是缺陷。（13 行里有 2 行带控件：`常用词纠正`、`实时语音快捷键`，所以纯观察行是 11 不是 12。）
5. 内容高度 911 ≠ 请求的 919：工作区 943 − frame 32 的上限，已按次记录。
6. 未测：真实语音设备、真实 TTS、跨重启后 correctionWords 的保留
   （后者由 DMG-09 验收的 `restart` 相位覆盖，不在本包）。
