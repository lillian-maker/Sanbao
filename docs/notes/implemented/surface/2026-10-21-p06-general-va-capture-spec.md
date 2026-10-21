---
title: P06 常规页 VA 采集规格（挂 EA 相位）
doc_type: workflow
module: sage-shell
topic: p06-general-va-capture-spec
status: review
created: 2026-10-21
updated: 2026-10-21
owner: self
source: ai
---

# P06 常规页 VA 采集规格

- 对应行：`QDR.P06.settings.general.default`
- 证据包：[general 视觉证据包](2026-10-21-p06-general-visual-evidence.md)
- 挂载点：现有 `desktop-live-check.mjs` 的 settings 相位（sage-71 实现），复用
  `captureSettingsGeometry(prefix, spec)`（`desktop-live-check.mjs:221`）。
- 「结构性不适用」的计数依据：[ADR-0385](../../../adr/ADR-0385.md) D1。

## 0. 前置（三条，缺一不可）

1. **导航**：账号与设置 → 账号与设置页 → `button[aria-label="设置项 常规"]`。前置步骤与
   voice 相位同形（`desktop-live-check.mjs:533-545`）。
2. **等文案稳定，不得用固定 sleep**：`section[aria-label="常规"] header p` 等于
   「设置项与说明来自产品观察记录。本机设置已读取，保存尚未开放。」。
   另两态（「正在读取本机设置…」/「本机设置读取不可用。」）不采。
3. **相位顺序：排在 `first-save` 之后（已裁定）**。此时 root 的 display prefs 是
   dark + compact，与 Qoder `mint-light` 基线不同主题。本相位做**结构与几何对照**，
   **不得声称跨主题像素一致**。裁定依据：`compare.mjs` 在 P06 外观包里的阴性对照
   （Sage 外观页 vs Qoder **常规页**）同样得 16/16 = 1.000，说明该仪器在同族材料上
   没有区分度；浅色路线换来的「像素对照」用的是同一个不可靠仪器。
   附注：helper 的主题参数已批准（sage-71 加，默认 `'dark'`，现有调用点不变）。本相位用
   默认值即可；该参数是为「主题真的生效」一类断言准备的，不是本相位的前置。

## 1. 七项采集

| 项 | 采什么 | 断言 | 阴性对照 | fresh root / 未登录可得 |
|---|---|---|---|---|
| 布局 | section rect、html/body scrollWidth、19 行逐行 rect、3 档截图 | 行数 = 19；全部行 visible 且 inside；section inside | **在同一页传错的期望值**：语音页传 `expectedControlCount: 12`，断言必须失败，且失败信息里出现真实读数 `13`——证明断言读的是 DOM 数量，不是参数回声 | 是 |
| 主题 | `dataset.sageThemeRequested` / `sageThemeEffective` + 截图 | 记录实测值；本相位应为 dark | 在 `first-save` 前后各取一次，值必须不同（light vs dark） | 是；值由相位顺序决定 |
| density | `dataset.sageDensity` + `getComputedStyle(li).rowGap` | 记录实测值；本相位应为 compact | 同上（comfortable vs compact 必须不同） | 是 |
| 焦点 | **不采**（ADR-0385 D1） | 依据：行子树（`settings-view.tsx:260-277`）无 `input/select/button/textarea/[tabindex]/a[href]`。用计数断言钉住：`pane.querySelectorAll('input,select,button,textarea,[tabindex],a[href]').length === 0` | 同一条 `=== 0` 断言在语音页必须**失败**，且失败信息报出真实数量 `3`（1 个 input + 2 个 button）——证明计数来自 DOM，不是恒真 | 是 |
| 键盘 | **不采**（ADR-0385 D1） | 同焦点：无交互元素、无键处理 | 同上 | 是 |
| 320px | 320 宽下的 html/body scrollWidth、section rect、19 行 rect、截图 | html/body ≤ 321；19 行 visible 且 right ≤ 321 | 历史阳性对照：voice 页在规则生效前实测 `scrollWidth=354`（`styles.ts:609-613` 注释）。同一测量在语音页必须仍能读到真实值（`innerWidth===320` 且读数非恒真） | 是 |
| 可访问性 | `Accessibility.getFullAXTree` 的 pane 子树 | 角色 = section / heading / list / listitem / StaticText；**无 button / textbox / combobox**；记录节点数 | 同一过滤在语音页必须找到 textbox 与 button | 是 |

## 2. 不可得项

**本页没有因 fresh root 或未登录而拿不到的读数。**

- 页头三态只依赖 `GET /.sage/settings`；该路由在 identity 豁免名单里
  （`identity-route-gate.ts:16`），验收根上可得。
- 本页不读 `/.sage/state`。
- 唯一受限的是**主题与 density 的值**：它们来自 display preferences，不是身份门；要与
  Qoder light 基线对照，相位必须排在 `first-save` 之前（见 §0 第 3 条）。

## 3. 交接形状（伪调用，非最终代码）

```js
// pane 已打开，且文案已稳定为「已读取」
evidence.reads.generalGeometry = await captureSettingsGeometry('general', {
  section: 'section.settings-observed[aria-label="常规"]',
  fieldset: null,
  control: 'li.settings-observed-row',
  expectedControlCount: 19,
  saveButton: null,
  status: null,
})
// 另加两条本页专属断言：
// 1) 零交互面：input/select/button/textarea/[tabindex]/a[href] 计数 === 0
// 2) AX 子树无 button/textbox/combobox 角色
```

说明：`captureSettingsGeometry` 在 `expectedValues` 未传时会跳过「值权威」与「控件可用」
两条；本页无控件，跳过是正确的。`status: null` 跳过状态行断言，同理。

## 4. 交付判据

1. 七项里 5 项有真实读数（布局 / 主题 / density / 320px / 可访问性），2 项按 ADR-0385 记
   `结构性不适用` 并写明依据。
2. 三张 3 档截图进入 evidence 目录。
3. 零交互面断言与 AX 断言各有一条阴性对照读数（来自语音页）。
4. 相位顺序的选择写进 evidence，主题/density 的对照口径随之写明。