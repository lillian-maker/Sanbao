---
title: GUI-03-B 字体身份与形状边界准入
doc_type: note
lifecycle: proposed
class: surface
status: proposed
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# GUI-03-B 字体身份与形状边界准入

- 日期：2026-12-06
- 对应决策：[ADR-0620](../../../adr/ADR-0620.md)（proposed）
- 规范：[§3.2.9](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#329-gui-03-b-字体与形状准入2026-12-06)
- 票据：[GUI-03-B](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-03-b--字体与形状准入)
- 基线：`b2561211789af9466484b25f1a08f379a310f44f` 上的未提交工作树。本文只读核对，不改生产字体或形状。

## Problem

Figma 主题节点给出逐风格拉丁字体。`fashion-editorial` 的 Syne 声明与 Manrope 观察冲突。

当前仓只交付 Manrope 与 Noto Sans SC 600 子集。其余候选字体没有文件、许可、字重、子集或字节证据。

正文当前使用系统字体优先栈。Noto 子集只覆盖 4,057 码位，不能承担全 UI 中文。

renderer 余量为 319,469 B。字体与头像共享 3,600,000 B 硬预算。

形状侧没有直接组件节点证据。Figma `geometry` 来自矩阵节点。冲突记录明确禁止把矩阵半径映射到所有卡片。

## Decision

推荐以下五项，等待用户签认：

1. 字体身份采用观察映射：`sage` Manrope、`sharp-electric` Space Grotesk、`fashion-editorial` Manrope、`comfortable-legible` Atkinson Hyperlegible、`minimal-focus` Geist、中文 Noto Sans SC、旧 `dark` 使用 `sage`。Syne 不准入。
2. 逐风格拉丁字体只用于品牌与展示角色。正文、控件、表单和 Chat 正文保持系统字体优先栈。
3. 新字体逐项通过六项证据门：许可、字重、拉丁子集、中文回退、离线 sealed 资产、真实加载与实测字节。全部通过前不替换生产字体。
4. 预算上限保持 3,600,000 B。每个新字体按实测字节计入 319,469 B 余量。不提高上限，不用头像预算补贴。
5. 形状沿用规格 §3.3：控件 6、卡片 `var(--sage-radius)`、Chat 块 10、胶囊 999、头像现值、专家目录 SUI-11。矩阵几何不是组件规格。没有直接组件节点时不改形状。

## Alternatives considered

- 立即引入全部观察字体：没有许可、文件、字重、子集与预算证据。拒绝。
- 时尚采用 Syne：观察节点是 Manrope。拒绝。
- 全 UI 逐风格字体：Noto 子集不覆盖全 UI 中文，预算不足。拒绝进入本片。
- 把矩阵几何映射到组件：冲突记录明确禁止，且会批量改动字面圆角。拒绝。
- 批量替换 14px：污染专家目录、头像与 Chat 例外。拒绝。
- 提高预算上限：共享预算与硬门禁，不在本片授权内。拒绝。

## Consequences

- Syne 冲突闭合为观察值 Manrope。
- 字体身份目标有记录，但本次不新增字体文件。
- 形状保持现状，矩阵值不进入组件。
- 全 UI 字体与逐组件风格形状仍需独立证据与签认。

## 证据

- Figma 字体观察：`drafts/analysis/theme-expert-compact-20261204/figma-theme-tokens-draft-20261204.json` 的 `themes[*].latinFontObserved` 与 `cjkFontObserved`。
- Syne 冲突：同一 JSON 的 `conflicts[0]`。声明节点 `730:334`，观察节点 `731:211`、`695:2`，观察值 Manrope。
- 矩阵半径冲突：同一 JSON 的 `conflicts[1]`。矩阵窗口半径不是专家卡半径。
- 当前字体资产：`assets/fonts/` 只有 `manrope-var.woff2`、`noto-sans-sc-600.woff2` 与两份 OFL。
- 字体契约：`scripts/fonts/font-assets.mjs` 的 `EXPECTED_FONTS` 是显式名单；新增字体是产品决策，不是 glob。
- 字体用途：`apps/sage-shell/src/product/fonts.ts` 的正文系统栈与品牌位栈。
- 中文子集边界：`docs/adr/ADR-0608.md` D2。4,057 码位，不含全部 UI/专家字符。
- 预算：最新构建 `desktop-bundle.js` 3,280,531 B；上限 3,600,000 B；余量 319,469 B；字体 802,808 B，头像 305,321 B。
- 形状字面值计数：6px 121、10px 91、14px 33、`var(--sage-radius)` 63、999px 49、50% 7。统计来自 `apps/sage-shell/src/product/app/desktop` 的 CSS 源。
- 风格半径 token：`apps/sage-shell/src/product/theme-tokens.ts` 的 `radius` 覆盖 14/18/3/12/7。
- 形状字面阶梯：`apps/sage-shell/test/product-app/desktop-design-scale.spec.ts` 的 `RADIUS_SCALE` 为 6/10/14/999。
- 既有形状条款：`docs/specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md` §3.3。

## 证据准备结果（2026-12-06）

- 状态：提案已获签认。证据准备完成。用户决定先不引入字体。生产替换未批准。
- 证据目录：`tmp/outputs/gui-03-b-20261206/`。该目录是本地证据，不是生产资产。

| 字体 | 文件字节 | SHA-256 前 12 位 | OFL | CSS 字重块 | 可变轴 | Latin-1 | CJK | 真实加载 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Space Grotesk | 22,320 | a0d054c4af55 | 有 | 400/500/600 | 300–700 | 96/96 | 0 | 400/500/600 生效 |
| Geist | 29,288 | 9b6f5ff45b27 | 有 | 400/500/600 | 100–900 | 95/96（缺 U+00AD） | 0 | 400/500/600 生效 |
| Atkinson Hyperlegible | 11,208 | a60206dd4793 | 有 | 仅 400 | 无 | 96/96 | 0 | 600 复用 400 面，未通过 |
| Atkinson Hyperlegible Next | 34,024 | 1e4cea71d75e | 有 | 400/500/600 | 200–800 | 94/96（缺 U+00AD、U+00B5） | 0 | 400/500/600 生效 |

OFL 文件哈希：

- `space-grotesk-OFL.txt`：`564ce565c371c5e5bbf286006565a7c9aa55a9f56e7ca58d56e05d649dd61a72`
- `atkinsonhyperlegible-OFL.txt`：`f32d22b3908fcad2c86a74000614ec22e6a7f66ea7e867e616026a27aebdc143`
- `atkinsonhyperlegiblenext-OFL.txt`：`aca6a428580965d2297d1b718042dd427c2a9443ece3b0d02d758e161e0c4030`
- `geist-OFL.txt`：`1781d2806a07d91c4edf4740b88449fab7d0eadad53f7c351b94cd4d4eb8c00f`

四份许可均含 `SIL OPEN FONT LICENSE`。

Latin 子集配方为 Google Fonts `latin` 块：`U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD`。四个文件共用同一范围。

真实加载在最小 Electron 渲染器中完成。字体经 data URL 离线加载。Space Grotesk 与 Geist 的 400/500/600 三档宽度互不相同，且不同于 monospace 回退。Atkinson Hyperlegible 只有 400 面；600 的宽度与 400 相同。Atkinson Hyperlegible Next 的 400/500/600 三档宽度互不相同。证据：`tmp/outputs/gui-03-b-20261206/load-test-result.json` 与 `font-inspection-v2.json`。

Noto Sans SC 600 子集有 4,057 码位。品牌文案“跨境卖家的 AI 经营助手”“多岗位专家协同工作台”与四个问候语均无缺字。候选字体均无 CJK 码位，中文由 Noto 或系统字体回退。

当前品牌/展示消费点几乎不含拉丁文本：

- `.home-hero-title` 显示中文问候语“夜深了 / 上午好 / 下午好 / 晚上好”。没有拉丁字符。
- `.first-run-tagline` 显示两条中文文案。拉丁字符只有“AI”。

因此，“逐风格拉丁字体只用于品牌/展示角色”这一已签认作用域，在当前消费点上几乎不会产生可见变化。

### 结论

1. Space Grotesk 与 Geist 通过字重、许可、覆盖、真实加载与字节门。合计 51,608 B。
2. Atkinson Hyperlegible 经典版未通过 400/500/600 字重门。Atkinson Hyperlegible Next 通过，但属于不同家族身份，需要单独签认。两种组合分别为 62,816 B 与 85,632 B，均低于 319,469 B 余量。
3. 所有候选字体都不含 CJK。Noto 子集覆盖当前品牌中文文案。
4. 当前品牌/展示位几乎没有拉丁文本。立即引入字体不会带来可见效果。
5. 没有新增或替换生产字体。`assets/fonts/`、`fonts.ts` 与 `font-assets.mjs` 未改。

## 决定

原准入五项已获签认（2026-12-06）。

2026-12-06 用户决定先不引入字体。当前 Manrope 与 Noto Sans SC 保持。字体身份与证据保留。以下事项不在本阶段：

1. Atkinson 家族选择。若以后引入，经典版未通过 400/500/600；Next 通过但需家族签认。
2. 作用域扩展。需要可见拉丁消费者时另立切片并重新签认。
3. 生产替换。逐字体签认前不写入 `assets/fonts/`。

