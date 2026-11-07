---
title: 视觉风格矩阵落地（B7-3）：五个风格做覆盖层，色值来自帧 PNG 实测
doc_type: note
module: sage-shell
topic: visual-style-matrix
status: implemented
created: 2026-11-06
updated: 2026-11-06
owner: self
source: human+ai
---

# 视觉风格矩阵落地（B7-3）

- 日期：2026-11-06
- 决策依据：[ADR-0440](../../../adr/ADR-0440.md) D1–D7
- 计划：[执行计划](../../../plans/2026-11-06-figma-final-implementation-plan.md) B7-3
- 前序：[B6/B7 骨架 Note](2026-11-06-figma-final-b6-b7-orchestration-breakpoints.md)（当时 D5 延后风格矩阵）

## Problem

ADR-0438 D5 把帧 84-98（4 风格 + 深色模式，各 ×3 页）延后。补齐它有两个真实难点：

1. **怎么加而不造第二套 palette。** ADR-0257 D1 已把 `product/theme-tokens.ts` 定为唯一 owner，token 测试会扫描 owner 外 color literal 与第二处声明。四风格若各写完整 palette，34 个角色会变成六份同义事实。
2. **色值从哪来。** 目测取色不可复核，而风格差异**正是**色值差异。

## Decision

### 1. 覆盖层，不是 palette

`SAGE_STYLE_OVERLAYS` 是 `Readonly<Record<SageStyleName, Partial<Record<SageThemeTokenName, string>>>>`。每个风格只声明让它可辨识的角色，其余从 light/dark 级联。CSS 上是 `:root[data-sage-style="X"]` 的局部变量重写。

`sage`（标准）是**空对象**，`renderSageStyleTokenCss()` 不为它产出任何字节。因此「选标准」与「没有风格」逐字节等价——零回归由机制保证，不是承诺。

### 2. 色值来自帧 PNG 实测

15 帧 PNG 从 `/tmp/figma-all-img.json` 的直链下载到 `assets/figma-reference/2026-11-06-final/`（此前仓内只有前 52 帧）。采样方法写进 ADR：

- 整行直方图取最常见表面色 → canvas / sidebar
- 上部区域取主导饱和色 → brand / accent

实测读数（真机 `getComputedStyle` 复验一致）：

| 风格 | canvas | sidebar | brand | accent | radius |
| --- | --- | --- | --- | --- | --- |
| 标准 | `#ffffff` | `#f1f7fc` | `#396397` | `#935011` | 13px |
| 新锐 · 电光 | `#ffffff` | `#f8f7ff` | `#6f5bf7` | `#cff240` | 18px |
| 时尚 · 编辑 | `#fcfbf9` | `#f6f3ee` | `#d5273c` | `#d5273c` | 3px |
| 舒适 · 易读 | `#ffffff` | `#f9f8f5` | `#07717e` | `#07717e` | 12px |
| 极简 · 专注 | `#ffffff` | `#fbfbfb` | `#111111` | `#ff7227` | 7px |
| 深色模式 | `#121c25` | `#1a2430` | `#4878a8` | `#4878a8` | 12px |

### 3. 新增 `accent` 角色

新锐需要酸性荧光绿、极简需要橙红，而极小同时要求 `brand` 保持黑色做控件。合并到 `brand` 会让其中一个说谎，所以 `accent` 独立成角色。

### 4. 第九项偏好 + 独立标签表

`style` 进 `DisplayPreferenceValues`，与 theme/density 同一条 sealed 记录、同一条 `/.sage/preferences` 路由。旧档没有 `style` 键时回落 `sage`（空覆盖，等价旧行为）。

`style` 的 `dark`（深色模式整套表面）与 `theme` 的 `dark`（深色）是两个事实，扁平 `OPTION_LABELS` 会让其中一个静默错误，故用独立 `STYLE_OPTION_LABELS`。

## 实施中修掉的三个真实缺陷

1. **只改读侧键表。** 首次实测 `style` 写入返回 400、GET 仍返回旧值——`route-skeleton.ts` 的 `PREFERENCE_VALUES` 与 `keys.length > 8` 上限都没跟着改。修法是把上限由表长度推导（`PREFERENCE_KEY_LIMIT`），并补一条只测写侧的 spec。
2. **`app-service.ts` 的 DTO 校验表缺 `style`。** 这不是「隐藏了新控件」，而是整条偏好读取被拒（`device-preferences-unavailable`）。
3. **`session-view.tsx` 撞破 800 行。** 顶栏入口内联让它到 805，§D69 判红。抽成 `session-header-actions.tsx` 后回到 799——**不提上限**。

另有两处自我修正：`OPTION_LABELS` 的 `dark` 冲突（改独立表）、设置页文案「其余六项仅保存」在风格接通后变成不实（改为「主题、密度与视觉风格…立即生效」）。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 四风格各写完整 palette | 否决 | 角色数 ×6，六份同义事实 |
| 复用 `brand` 承载强调色 | 否决 | 极简需要 brand=黑 + 信号色，必然牺牲其一 |
| 目测近似取色 | 否决 | 不可复核；风格差异就是色值差异 |
| `style` 替换 `theme` | 否决 | 两个 `dark` 会互相冒充 |
| 风格独立存储 | 否决 | 同一记录更简单，旧档天然容错 |
| 抬高 800 行上限 | 否决 | 把判据失效伪装成合法值 |

## Consequences

- 正面：15 帧设计意图变成可切换的真实界面；token 仍只有一个 owner。
- 正面：`sage` 空覆盖让默认路径零回归。
- 正面：色值有 PNG 采样依据，并在 `style-matrix.spec.ts` 与 `theme-tokens.spec.ts` 双重钉住。
- 负面/代价：`accent` 新角色；两套基础 palette 各增一项；设置页八项变九项，多处计数与文案同步。
- 未决：未做「深色 × 风格」正交组合；`dark` 是一套独立风格。
- 未决：帧 80/81 的风格参考表仍是只读说明。

## 验证

- `npm run typecheck` 0；`npm run build` 0
- `npm run test` **2946 passed / 1 skipped**
- `npm run test:electron` **47 passed / 1 skipped**
- `pnpm run gate` **57/57**
- 真机：UI 真实 select + 表单提交，六风格逐一量 `getComputedStyle`，值与上表一致
- 真机：1440 / 1050 / 820 三档 `scrollWidth === innerWidth`，无横向溢出

## 机器可读决策

```json
{
  "decisions": [
    {"id":"N1","text":"风格以 Partial 覆盖层实现，sage 为空对象且不产出 CSS。","constraints":["默认路径逐字节等价","不新增第二套 palette"]},
    {"id":"N2","text":"色值由帧 PNG 直方图实测，并写进测试钉住。","constraints":["表面色取整行众数","强调色取上部主导饱和色"]},
    {"id":"N3","text":"新增 accent 角色，与 brand 语义分离。","constraints":["极简 brand=#111111 accent=#ff7227","新锐 accent=#cff240"]},
    {"id":"N4","text":"style 为第九项偏好；读写两侧封闭键表同步增长，写侧上限由表长度推导。","constraints":["PREFERENCE_KEY_LIMIT 由 Object.keys 推导","补写侧 spec 防止单侧遗漏"]},
    {"id":"N5","text":"style.dark 与 theme.dark 标签分开维护。","constraints":["独立 STYLE_OPTION_LABELS","不得并入扁平表"]}
  ]
}
```
