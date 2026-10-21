---
title: P06 模式配置页 VA 采集规格（挂 EA 相位）
doc_type: workflow
module: sage-shell
topic: p06-mode-va-capture-spec
status: review
created: 2026-10-21
updated: 2026-10-21
owner: self
source: ai
---

# P06 模式配置页 VA 采集规格

- 对应行：`QDR.P06.settings.mode.default`
- 证据包：[mode 视觉证据包](2026-10-21-p06-mode-visual-evidence.md)
- 挂载点：现有 `desktop-live-check.mjs` 的 settings 相位（sage-71 实现），复用
  `captureSettingsGeometry(prefix, spec)`（`desktop-live-check.mjs:221`）。
- 「结构性不适用」的计数依据：[ADR-0385](../../../adr/ADR-0385.md) D1。

## 0. 前置（三条）

1. **导航**：账号与设置 → 账号与设置页 → `button[aria-label="设置项 模式配置"]`。前置步骤与
   voice 相位同形（`desktop-live-check.mjs:533-545`）。
2. **等文案稳定，不得用固定 sleep**：`section[aria-label="模式配置"] header p` 等于
   「设置项与说明来自产品观察记录。本页只展示结构，不保存任何设置。」。
   本页文案是**静态**的（未接 settings controller），没有三态。
3. **相位顺序：排在 `first-save` 之后（同 general 裁定）**。此时 root 的 display prefs 是
   dark + compact，与 Qoder `mint-light` 基线不同主题。本相位做**结构与几何对照**，
   **不得声称跨主题像素一致**。helper 的主题参数已批准（sage-71 加，默认 `'dark'`）；
   本相位用默认值即可。

## 1. 七项采集

| 项 | 采什么 | 断言 | 阴性对照 | fresh root / 未登录可得 |
|---|---|---|---|---|
| 布局 | section rect、html/body scrollWidth、12 行逐行 rect、3 档截图 | 行数 = 12；全部行 visible 且 inside；section inside | 同一 helper 在语音页传 `expectedControlCount: 11`，断言必须失败并报出真实读数 `13`——证明断言读的是 DOM 数量 | 是 |
| 主题 | `dataset.sageThemeRequested` / `sageThemeEffective` + 截图 | 记录实测值；本相位应为 dark | 在 `first-save` 前后各取一次，值必须不同（light vs dark） | 是 |
| density | `dataset.sageDensity` + `getComputedStyle(li).rowGap` | 记录实测值；本相位应为 compact | 同上（comfortable vs compact 必须不同） | 是 |
| 焦点 | **不采**（ADR-0385 D1） | 依据：行子树（`settings-view.tsx:260-277`）无 `input/select/button/textarea/[tabindex]/a[href]`。计数断言：`pane.querySelectorAll('input,select,button,textarea,[tabindex],a[href]').length === 0` | 同一 `=== 0` 断言在语音页必须失败并报出真实数量 `3`（1 input + 2 button） | 是 |
| 键盘 | **不采**（ADR-0385 D1） | 同焦点：无交互元素、无键处理 | 同上 | 是 |
| 320px | 320 宽下的 html/body scrollWidth、section rect、12 行 rect、截图 | html/body ≤ 321；12 行 visible 且 right ≤ 321 | 历史阳性对照：voice 页在规则生效前实测 `scrollWidth=354`（`styles.ts:609-613`）；同一测量在语音页必须读到真实值 | 是 |
| 可访问性 | `Accessibility.getFullAXTree` 的 pane 子树 | 角色 = section / heading / list / listitem / StaticText；**无 button / textbox / combobox**；记录节点数 | 同一过滤在语音页必须找到 textbox 与 button | 是 |

## 2. 本页专属的两个坑

1. **两组共用同一 `MODE_ROWS`**（`settings-observed.ts:79-82`）：6 个标签各出现两次、共 12 行。
   逐行取 rect **必须按数组下标**（`[...pane.querySelectorAll('li.settings-observed-row')]`），
   **不能按 label 索引**——按 label 只会拿到每组第一行。这是观察形状（QB15-02），不是缺陷。
2. **组标签是 `编程` / `通用`**，组顺序固定；若按组取样，用 `section.settings-observed-group`
   的 `aria-label` 定位，不要用 h3 文本（两组 h3 文本与组 aria-label 相同，但索引方式不同）。

## 3. 不可得项

**本页没有因 fresh root 或未登录而拿不到的读数。** 本页不读 `/.sage/state`，也不读
`/.sage/settings`（未接 controller）；文案静态，结构与几何全部本地可得。

## 4. 交接形状（伪调用，非最终代码）

```js
// pane 已打开，且文案稳定为静态注记
evidence.reads.modeGeometry = await captureSettingsGeometry('mode', {
  section: 'section.settings-observed[aria-label="模式配置"]',
  fieldset: null,
  control: 'li.settings-observed-row',
  expectedControlCount: 12,
  saveButton: null,
  status: null,
})
// 另加两条本页专属断言：
// 1) 零交互面：input/select/button/textarea/[tabindex]/a[href] 计数 === 0
// 2) AX 子树无 button/textbox/combobox 角色
```

## 5. 交付判据

1. 七项里 5 项有真实读数，2 项按 ADR-0385 记 `结构性不适用` 并写明依据。
2. 三档截图进入 evidence 目录。
3. 零交互面与 AX 各有一条来自语音页的阴性对照读数。
4. 12 行的 rect 按数组下标采集，evidence 里保留逐行 label 与 rect 的对应表（允许重复 label）。