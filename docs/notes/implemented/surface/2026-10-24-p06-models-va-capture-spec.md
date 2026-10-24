---
title: P06 模型页 VA 采集规格（挂 EA 相位）
doc_type: workflow
module: sage-shell
topic: p06-models-va-capture-spec
status: review
created: 2026-10-24
updated: 2026-10-24
owner: self
source: ai
---

# P06 模型页 VA 采集规格

- 对应行：`QDR.P06.settings.models.*` 11 行
- 挂载点：现有 `desktop-live-check.mjs` 的 settings 相位，复用
  `captureSettingsGeometry(prefix, spec)`
- 参照：[常规页采集规格](2026-10-21-p06-general-va-capture-spec.md)（七项采集与阴性对照的写法）
- 状态：**规格待执行**。本文不是证据包；VA 只能由 owner 在真实读数上签字
  （[ADR-0379](../../../adr/ADR-0379.md) D3）。

## 为什么这 11 行值得先做

它们今天被推进了两级：

| 维度 | 状态 | 依据 |
| --- | --- | --- |
| ui | verified | `desktop-settings-r17b.spec.tsx` 等 |
| applicationService | verified（2026-10-24） | 真 controller 驱动真路由，`POST /.sage/model-config` 与 `POST /.sage/credentials` 已是 compliant（ADR-0381 D4） |
| hostIntegration | **pending** | 未判定。ADR-0381 只说两条路由是 device-local 具名 family，**没有裁定这 11 行的 hostIntegration**；ADR-0379 D2 要求逐行判定，这 11 行从未判过 |
| electronAcceptance | verified | `dmg06-v18/v19` 读数 |
| visualAcceptance | **pending** | 缺证据包 |

也就是说这 11 行实际差**两维**，不是一维。签掉 VA 之后仍是 `pending`，因为
`hostIntegration` 还没有任何一条裁定或证据。

## 0. 前置（三条，缺一不可）

1. **导航**：账号与设置 → `button[aria-label="设置项 模型"]`
2. **等文案稳定，不得用固定 sleep**：`section[aria-label="模型"] header p` 的文案必须是
   三态之一且稳定。三态是：读取中 / 已读取 / 读取不可用。采哪一态要在证据里写明，
   不得把「读取不可用」当成「已读取」采。
3. **登录态必须写明**。模型页数据面走 `POST /.sage/model-config`，该路由
   是 identity-gated。**未登录时读到的是具名拒绝，不是空列表**——证据里必须写出
   当时的 `serviceReason`，否则这份 VA 证明不了「页面在正常态下长什么样」。

## 1. 七项采集

| 项 | 采什么 | 断言 | 阴性对照 | 未登录可得 |
| --- | --- | --- | --- | --- |
| 布局 | section rect、html/body scrollWidth、可见行逐行 rect、3 档截图 | 全部行 visible 且 inside；section inside；行数 = 实测值（不写死） | 在同一页传错的 `expectedControlCount`，断言必须失败并报出真实读数 | 是 |
| 主题 | `dataset.sageThemeRequested` / `sageThemeEffective` + 截图 | 记录实测值；跨相位必须不同 | `first-save` 前后各取一次，light vs dark 必须不同 | 是 |
| density | `dataset.sageDensity` + `getComputedStyle` 行间距 | 记录实测值；跨相位必须不同 | comfortable vs compact 必须不同 | 是 |
| 焦点 | 逐个可聚焦元素的 rect 与 tabindex 顺序 | 记录；不得为空集（模型页有 select/input/button） | 与常规页对照：常规页该计数必须为 0（ADR-0385 D1），模型页必须非 0，两边同时成立才算计数器有效 | 是 |
| 键盘 | Tab 顺序、Enter 激活保存、Escape 关菜单 | 逐键记录结果 | 一个不可聚焦元素上发同一个键，必须无效果 | 是 |
| 320px | 320 宽下 html/body scrollWidth、section rect、逐行 rect、截图 | html/body ≤ 321；所有行 right ≤ 321 | 在 660 宽做同一测量，读数必须不同（证明不是恒真） | 是 |
| 可访问性 | 每个表单控件的 `aria-label` / `aria-disabled`、保存按钮的具名拒绝 | 控件都有可读名；拒绝时按钮态与文案一致 | 构造一个缺 `aria-label` 的假控件，检查器必须报红 | 是 |

## 2. 不许做的事

- **不许用未登录读数充当「正常态」**。未登录时模型页读到 `model-config-identity-unavailable`，
  那是拒绝态。拿它签 VA 等于用拒绝态给正常态背书。
- **不许把 `stubController` 的渲染结果当视觉证据**。ADR-0383 D2.6 已判过。
- **不许自签**。ADR-0379 D3 明写 AI 只产出 pending-user-review 证据包。

## 3. 签字的形状

参照 [appearance 签字](2026-10-21-p06-appearance-visual-signoff.md)：
逐行列出该行状态名、截图文件名、七项读数，最后一句是 owner 的裁决句。
签字文件与证据包分开，两者都要 tracked。
