---
title: 会话页滚动权属单一化与尾部卡片 gutter/圆角归并
doc_type: architecture
module: sage-shell
topic: session-scroll-ownership-and-card-gutter
status: stable
created: 2026-11-06
updated: 2026-11-06
owner: self
source: human+ai
---

# 会话页滚动权属单一化与尾部卡片 gutter/圆角归并

- 日期：2026-11-06
- 决策：[ADR-0436](../../../adr/ADR-0436.md)

## Problem

会话页被用户报为「组件不在合适的位置，而且很多是随事件触发才出现」。截图落地后拆成三个彼此独立、可分别复核的缺陷：

1. `.message-scroll` 声明 `flex: 1`、`min-height: 200px`、`overflow: auto`，同时外层 `.conversation` 也是 `overflow-y: auto`。`flex: 1` 展开为 `flex-grow: 1`，空转录时吃光父容器剩余高度，把空态句挤出视口，用户只看到一块无标注空白，尾部卡片被顶到列底。
2. `styles-overhaul.ts:333` 的选择器写作 `.session-archive`，组件真实类名是 `session-archive-section`。CSS 不会因选择器匹配零元素而报警，于是该规则静默失效，会话档案卡落回另一份 30px/13px 的值，而其余三卡拿到 32px/10px。
3. `styles.ts:440` 位于 `@media (max-width: 700px)`，但媒体查询不增加特异性，其后同特异性的 `styles.ts:488` 无条件覆盖，窄屏 13px 侧边距从未生效。

另有一条来源事实改变了第 2 项的处置方式：`23a6ea74`（Wave 101-106，ADR-0429 D60）在逐张真机截图肉眼审查后**有意新增** `border-radius: 10px` 与 32px 边距；`c7594f79`（Wave 137-140，D68）为把文件压到 800 行以内把它原样搬进 `styles-overhaul.ts`。所以 10px 不是漂移，删掉它就是回退一次视觉决定。

## Decision

1. **`.conversation` 是唯一滚动器**。`styles.ts:765` 的 `.message-scroll` 去掉 `overflow`、`flex`、`min-height`、`max-height`，只留 `min-width: 0; padding: 28px 32px`。`.conversation`（`:764`）一行未改——它本来就写对了，问题是在它内部有一个抢高度的子元素。`.conversation` 的 `overflow-y` 必须保留：尾部五卡带 `flex-shrink: 0`，无滚动容器就会被裁。
2. **自动跟随改以转录末尾为锚**。`scroller` ref 从 `.message-scroll` 迁到 `.conversation`；转录末尾插入 `aria-hidden` 哨兵（`data-transcript-end`），effect 初版用 `end.offsetTop - node.scrollTop - node.clientHeight` 判定（**ADR-0437 D6 更正**：`offsetTop` 与 `scrollTop` 原点不同，已在 ADR-0437 改为单次 `getBoundingClientRect()` 测量）。若只用 ref 迁移而保留「距容器底部 ≤ 80px」的原判据，容器底部此时是会话档案卡，正在阅读的用户会永远被判为「远离底部」而拒绝跟随——这是被独立复核推翻的一版方案。
3. **无障碍属性随滚动权迁移**。`role="region"`、`aria-label="会话消息"`、`tabIndex={0}` 从 `.message-scroll` 移到 `.conversation`。留在不再滚动的节点上，键盘用户会聚焦到一个假滚动区。
4. **尾部卡片左缘统一 32px**。与 `session-header` 的 `padding: 14px 32px`、`message-scroll` 的 `padding: 28px 32px` 同线。改 `styles.ts` 五处 `30px` → `32px`：`:480` 审批、`:486` 模型排队、`:488` 五卡基础规则、`:501` 会话内提示、`:527` 澄清。
5. **圆角保持 10px 字面量**。`styles-overhaul.ts:333` 选择器改为真实类名 `.session-archive-section`；`:195` 的 `tool-results-section` 由 12px 改为 10px，尾部五卡同半径。不改成 `var(--sage-radius)`：两份封闭白名单（`desktop-page.spec.tsx:422-425`、`theme-tokens.spec.ts:190`）拒绝任何新的自定义属性，且 `radius` 是唯一既有名。这是记录在案的有意偏差。
6. **窄屏 gutter 覆盖写在 overhaul 文件末尾**。不能放进已有的 `:84-92` 块：该位置在无条件的 `.tool-results-section { margin: 0 32px 16px }`（`:191`）之前，同特异性下后者赢——这是另一条被复核推翻的方案。
7. **新增唯一验收仪器**：`test/product-app/desktop-session-scroll-ownership.spec.tsx`。

## Alternatives considered

| 方案 | 结论 |
| --- | --- |
| `flex: 1` → `flex: 1 1 auto` | 否决。展开后 `flex-grow` 仍为 1，死白不改。新 spec 直接断言 `flexGrow === '0'`。 |
| 只去 `min-height: 200px` | 否决。`flex-grow` 仍吃光剩余高度。 |
| 去掉 `.conversation` 的 `overflow-y` | 否决。尾部卡片 `flex-shrink: 0`，无滚动容器即被裁。 |
| 卡片移入 `.message-scroll` 与消息同序 | 未采用。改变既有 DOM 顺序与 `aria-label` 锚点，收益不抵风险。 |
| 整段删除 `styles-overhaul.ts:333-339` | 否决。会把三卡从 32px/10px 拉回 30px/13px，并新造工具结果卡与其余卡的 2px 错位。 |
| gutter 统一 30px | 否决。卡片比同列 header 与正文左移 2px，正是本次观感问题的形态。 |
| 圆角改用 token | 本批不采用。需先扩两份封闭白名单。 |

## Consequences

- 空转录不再产生无标注死白；尾部卡片紧跟空态，不再被顶出视口。
- 会话列七类卡片（审批、澄清、模型排队、侧聊、终端、队列、档案、工具结果）左缘统一 32px，圆角统一 10px；档案卡原有的 2px/3px 差异消失。
- 自动跟随停在转录末尾，不再滚到观测卡底部。
- 键盘用户聚焦到真正的滚动容器。
- 代价：`approvals` / `clarifications` / `modelQueue` 现在随内容滚动，不再钉在顶部。若审批必须常驻可见，需另立结构调整把它移出 `.conversation`。
- 代价：圆角仍是字面量，与「单一 token 家」原则存在记录在案的偏差。
- 代价：`capture-manual-walkthrough-25.mjs:319` 对 `.message-scroll` 设 `scrollTop = 0` 已成空操作（截图准备脚本，非门禁），未同步。

## Verification

**改动文件**（3 个源文件 + 1 个新测试 + 文档）

| 文件 | 变更 |
| --- | --- |
| `apps/sage-shell/src/product/app/desktop/styles.ts` | `.message-scroll` 去掉四项；五处 `30px`→`32px`；删除 `:440` 六个死选择器 |
| `apps/sage-shell/src/product/app/desktop/styles-overhaul.ts` | `:333` 选择器改名；`:195` `12px`→`10px`；末尾新增 `@media (max-width: 700px)` 块 |
| `apps/sage-shell/src/product/app/desktop/session-view.tsx` | ref/哨兵迁移；effect 改锚点；三个无障碍属性迁移 |
| `apps/sage-shell/test/product-app/desktop-session-scroll-ownership.spec.tsx` | 新增，6 条断言 |

**定向测试**（包根 `apps/sage-shell`，`node scripts/test.mjs run <file>`）

| 套件 | 结果 |
| --- | --- |
| `desktop-session-scroll-ownership.spec.tsx`（新） | 6 passed |
| `desktop-session-view.spec.tsx` | 24 passed |
| `desktop-session.spec.tsx` | 45 passed |
| `desktop-page.spec.tsx` | 74 passed |
| `theme-tokens.spec.ts` | 9 passed |
| `paper-tiger-census.spec.ts` | 94 passed |

**门禁**：`pnpm run gate` → `57/57 项通过`，`objects: expected=1085, discovered=1085, checked=1085, skipped=0, failed=0`。

**jsdom 实测读数**（新 spec 建立后读出的计算值，不是推演）：`flexGrow=0 | msgOverflow=visible | msgMinHeight=auto | convOverflow=auto | cardMarginLeft=32px`。

**未验证**

- 真实窗口 `getBoundingClientRect()` 已在 [ADR-0437 落地记录](2026-11-06-session-layout-and-card-lifecycle.md) 补齐；经当前 jsdom 校准，字面量 `border-radius: 10px` 的计算值实际返回 `10px`（并非恒为 `0`），已在 `desktop-session-scroll-ownership.spec.tsx` 同时断言计算值与源文本。
- 未测深色主题下空白带的视觉强度。
- 未核对 Wave 101-106 的截图基线是否显式依赖 10px；改动保留该值，故无需重看，但若后续要改需先重看那批截图。
- 窄屏 700px 以下的实际观感未实机确认。
