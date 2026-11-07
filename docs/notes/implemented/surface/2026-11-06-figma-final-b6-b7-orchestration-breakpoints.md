---
title: 编排骨架与断点固化（B6/B7）：无 Playbook 领域事实，断点按真机读数验证
doc_type: note
module: sage-shell
topic: figma-final-b6-b7-orchestration-breakpoints
status: implemented
created: 2026-11-06
updated: 2026-11-06
owner: self
source: human+ai
---

# 编排骨架与断点固化（B6/B7）

- 日期：2026-11-06
- 决策依据：[ADR-0438](../../../adr/ADR-0438.md) D5 / D9
- 计划：[执行计划](../../../plans/2026-11-06-figma-final-implementation-plan.md) B6 / B7
- 前序：[B5 Note](2026-11-06-figma-final-b5-settings-enterprise.md)

## Problem

**B6 的真实边界**：设计稿要编排视图（帧 21）、存为 Playbook（帧 22）、自动化运行 Playbook（帧 59）。取证结果：

| 需要 | 事实 |
| --- | --- |
| Playbook 类型 | `contracts.ts` 中**不存在** |
| 编排路由 | `route-skeleton.ts` 中**不存在** |
| 多专家并行运行记录 | **不存在** |
| 唯一相关物 | `composer-context-extras.tsx` 的「WakerFlow 编排」——生成一段 Markdown 填进草稿，是**文本模板**，不是可保存编排对象 |

**B7 的真实边界**：设计稿钉了两个断点——<1100 收右栏为抽屉，<860 侧栏收图标栏 + `⌘\` 展开。现有样式只有 1279 / 950 / 700 / 520 / 480，**没有这两个值**。

## Decision

1. **编排页做诚实骨架**（`orchestration-page.tsx`）：不画泳道画布、不给「存为 Playbook」，改为说明三件事——现在能做什么（@ 专家、WakerFlow 只产文本、只能复制保存）、还缺什么（泳道编辑、Playbook 存储、运行记录）。
2. **断点按设计稿新增 1100 与 860**，且**叠加**在既有断点之上（旧宽度保留自己的规则），不改旧值。
3. **新增 `⌘\` 切换侧栏**：860 断点下侧栏只剩图标，没有键盘出口就退不回来。
4. **风格矩阵维持 B5 的只读说明**，不新增 4 种预置（D5 延后）。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 画一个写死的泳道画布 | 否决 | 没有编排数据，泳道只能是装饰；用户会以为能编辑 |
| 给「存为 Playbook」按钮但禁用 | 否决 | 与交付验收同理：宁可说明缺口，不摆假按钮 |
| 新建 Playbook 领域（类型 + 路由 + 存储） | 未做（超范围） | 需要独立 ADR 与领域设计，不是一批能收口的 |
| 把旧断点 1279/950/700 改成 1100/860 | 否决 | 会打断既有布局规则与相关 spec；设计稿只要求新增两档 |
| 只加 CSS 不加 `⌘\` | 否决 | 860 下侧栏成图标栏后无键盘出口，违反可达性 |

## Consequences

- 正面：编排页说清了「WakerFlow 只是文本」这个最容易被误解的点。
- 正面：两个断点按设计稿钉死，且真机读数验证（见下）。
- 正面：`⌘\` 让图标栏状态有键盘出口。
- 负面/代价：编排与 Playbook 仍不可用；这是领域缺口，不是前端能补的。
- 负面/代价：新增两档断点与旧四档并存，宽度区间有重叠规则（1100 与 950 同时命中时后者覆盖前者）。这是刻意叠加，不是冲突。
- 未决：Playbook 存储、泳道编辑、运行记录都需要领域设计。
- 未决：帧 84-98 的 4 种预置风格仍延后（D5）。

## 真机读数（CDP `Emulation.setDeviceMetricsOverride` + 计算样式）

| 视口宽 | 侧栏宽 | 品牌行 display | 导航字号 | 命中断点 |
| --- | --- | --- | --- | --- |
| 1280 | 227px | flex | 14px | 无 |
| 1050 | 227px | flex | 14px | `max-width: 1100px`（只影响右栏与页面宽） |
| 820 | **52px** | **none** | **0px** | `max-width: 860px`（收为图标栏） |

`matchMedia` 同步读数：1200→(1100:false, 860:false)、1050→(true,false)、900→(true,false)、820→(true,true)、700→(true,true)。两档切换点与设计稿一致。

## 机器可读决策

```json
{
  "decisions": [
    {"id":"B6-D1","text":"编排页做诚实骨架：不画泳道、不给存为 Playbook，改为说明现在能做什么与还缺什么。","constraints":["无 Playbook 域类型","无编排路由","WakerFlow 只是文本模板"]},
    {"id":"B7-D1","text":"按设计稿新增 1100 与 860 两档断点，叠加在既有断点之上，不改旧值。","constraints":["1100 收右栏抽屉","860 侧栏收图标栏","旧宽度规则保留"]},
    {"id":"B7-D2","text":"新增 ⌘\\\\ 切换侧栏，保证 860 图标栏状态有键盘出口。","constraints":["不新增第二套键盘监听","复用既有开合按钮"]},
    {"id":"B7-D3","text":"风格矩阵维持只读说明，不新增 4 种预置风格。","constraints":["D5 延后","不提供不可渲染的预设"]}
  ]
}
```
