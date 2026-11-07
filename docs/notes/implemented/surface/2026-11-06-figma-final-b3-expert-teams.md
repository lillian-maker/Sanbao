---
title: 专家团队与协作网络落地（B3）：把 design_only 读成组织事实
doc_type: note
module: sage-shell
topic: figma-final-b3-expert-teams
status: implemented
created: 2026-11-06
updated: 2026-11-06
owner: self
source: human+ai
---

# 专家团队与协作网络落地（B3）

- 日期：2026-11-06
- 决策依据：[ADR-0438](../../../adr/ADR-0438.md)
- 计划：[执行计划](../../../plans/2026-11-06-figma-final-implementation-plan.md) B3
- 前序：[B2 Note](2026-11-06-figma-final-b2-notifications-usage.md)

## Problem

设计稿 09 分区有 12 帧：目录（27）、资料（28）、协作网络（29）、团队（30）、新建团队（31）、新建专家七步（32-38）。

开工取证发现，目录与资料**已经存在且接近**（`experts.tsx` 已有分类、搜索、资料四段、交办示例、交付物工作流）。真正缺的是团队、协作网络与向导。

但向导不能真创建专家，依据是硬约束：

```js
// scripts/experts/renderer-assets.mjs
if (expert.designStatus !== 'design_only' || expert.productionAuthorized !== false) {
  throw new Error(`Expert must remain a non-authorized design: ${id}`)
}
```

注册表由该脚本从 `assets/experts/expert-registry.json` 生成，`counts` 固定为 `3 / 50 / 53`。改这两个字段会让构建直接抛错。

## Decision

1. **团队页读注册表的真实分组**：8 个经营域 + 3 席无组的管理身份。成员数与注册表逐条对应，不另算一份。
2. **协作网络只画注册表能证明的边**：同组互为同事；`group: null` 是管理身份的唯一真实含义。页面明确写「这不是运行时协作记录」。
3. **向导做可走查的七步壳，最后一步明确不可创建**，并说明原因是构建脚本锁死 `design_only`。
4. **既有目录与资料页不动**——它们已覆盖帧 27/28 的实质，重写只会破坏既有 7 条 spec 与键盘契约。
5. **团队/协作网络入口放在页头动作区**，不插入筛选组。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 向导真的写盘创建专家 | 否决（被构建拦住） | `renderer-assets.mjs` 要求 `design_only` 且 `productionAuthorized === false`，否则抛错 |
| 团队页用 fixture 成员填充 | 否决 | 注册表已有真实 53 席，fixture 会让数字与目录矛盾 |
| 协作网络画成图（力导向/节点图） | 否决 | 真实边只有「同组」一种，画成图会暗示更多运行时关系 |
| 重写目录页以贴设计稿 | 否决 | 现有实现已覆盖帧 27 实质；重写会破坏既有 spec 与 Tab 焦点契约 |
| 团队/协作网络做进筛选组 | 否决（实测被拦） | 打断探针的 Tab 顺序断言（全部→管理身份→岗位专家→搜索框） |
| 放在页头动作区（采用） | 采用 | 与「新建专家」同区，不进筛选 Tab 链 |

## Consequences

- 正面：团队页的 53 席与 8 个域直接来自注册表，与目录页不可能不一致。
- 正面：协作网络写明边界，不会被读成运行时协作。
- 正面：向导补齐了设计稿七步的流程形状，同时不伪造创建能力。
- 负面/代价：向导最后一步的「创建专家」永久禁用，直到注册表不再 `design_only`。这是产品与法务边界，不是前端能补的。
- 负面/代价：一处真回归由 `test:electron` 拦下——我最初把「团队/协作网络」放进筛选组，打断了探针的 Tab 链（`'专家团队' !== '搜索专家'`），改为页头动作区后恢复。这条证明 Electron 窗口探针在守键盘可达性契约。
- 未决：帧 31「新建团队」与帧 36「去连接」跳转未做（前者需要写盘，后者依赖扩展连接器域）。
- 未决：专家资料页的「协作网络」标签入口直接复用页头入口，未做标签化。

## 机器可读决策

```json
{
  "decisions": [
    {"id":"B3-D1","text":"专家团队页按注册表真实分组呈现：8 个经营域 + 3 席无组管理身份，成员数与注册表逐条一致。","constraints":["不另算一份计数","不用 fixture 成员"]},
    {"id":"B3-D2","text":"协作网络只画注册表能证明的边：同组同事关系与 group:null 的管理身份，并写明不是运行时协作记录。","constraints":["不暗示更多运行时关系","不画力导向图"]},
    {"id":"B3-D3","text":"新建专家向导做七步可走查壳，最后一步创建按钮禁用并说明 design_only 原因。","constraints":["不伪造写盘","每步名称与顺序按帧 32-38"]},
    {"id":"B3-D4","text":"既有目录与资料页保持不改，只增加团队/协作网络/新建专家三个入口。","constraints":["不破坏既有 spec","不重写已覆盖帧 27/28 的实现"]},
    {"id":"B3-D5","text":"团队与协作网络入口放在页头动作区，不插入筛选 Tab 组。","constraints":["维持既有 Tab 焦点顺序契约","与新建专家同区"]}
  ]
}
```
