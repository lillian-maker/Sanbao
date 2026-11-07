---
title: 通知中心与用量账单落地（B2）：把无数据源写成诚实答案
doc_type: note
module: sage-shell
topic: figma-final-b2-notifications-usage
status: implemented
created: 2026-11-06
updated: 2026-11-06
owner: self
source: human+ai
---

# 通知中心与用量账单落地（B2）

- 日期：2026-11-06
- 决策依据：[ADR-0438](../../../adr/ADR-0438.md) D8
- 契约：[导航契约](../../../specs/2026-11-06-figma-final-navigation-contract.md)
- 计划：[执行计划](../../../plans/2026-11-06-figma-final-implementation-plan.md) B2
- 前序：[B1 Note](2026-11-06-figma-final-b1-lifecycle-pages.md)

## Problem

设计稿把「通知中心」（帧 61）与「用量与账单」（帧 62-66）做成一等能力。开工前的取证结果决定了本批的真实边界：

| 能力 | 设计稿要求 | 代码事实 |
| --- | --- | --- |
| 通知中心 | 未读 / 任务进展 / 服务 三过滤 + 全部已读 | **没有任何通知事件源**：无通知存储、无投递通道、无已读状态。设置里的三类提醒只是静态文案（`settings-observed.ts`） |
| 用量 | 套餐额度 / 资源包 / 每日消耗 | `main/sanbao-surface.ts` 有 `HostQuota` 与 `readUsage()`，但只服务 sanbao 承载面；renderer 侧只有 `usage-provider-unavailable` 常量 |
| 账单 | 账单列表 / 账单详情 / 加购 / 发票 | **没有任何账单端点**：`/.sage/*` 无对应路由，Host 也无账单端口 |

`product/app/turn-failure.ts` 已经把这个处境写进注释：「`HostQuota` 也还没接路由」「配额读数都没接，怎么知道配额恢复了」。B2 要解决的就是它。

## Decision

1. **用量先打通投影链路**，把这句注释变成过去时：`contracts.ts` 加 `UsageStatus`，`composition.ts` 加 `usage` provider（缺省 `unavailable` + 原因码），`client.ts` / `client-readout-parsers.ts` 加 `DesktopUsage` 与 `parseUsage`。三态：`read` 给真数字、`unavailable` 给原因码、`undefined` 给「尚未读取」。
2. **不设第四个答案「当作 0」**。缺读数画成 0% 会让人误读成额度充足。
3. **通知中心只列真实事项事实**，复用与收件同一条 `matterList` 投影。不复刻三个过滤标签：那会得到三个永远为空的标签，用户会把「通知没接通」读成「没有通知」。
4. **不伪造未读数字**：没有已读状态就没有未读，所以不出红点。
5. **账单不画表格**：写明缺什么、缺在哪一层，保留 `不显示任何占位金额` 的断言。
6. **铃铛常驻主区右上角**（帧 61 备注），不进侧栏；这样待处理事项不会被当前所在页面挡住。
7. **设置补两个 pane**：`notifications`（帧 69）与 `diagnostics`（帧 79，同时就是 `运行模式` 的迁入落点，为 B5-4 铺路）。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 照抄设计稿三个过滤标签 | 否决 | 三个恒空标签把「未接通」伪装成「没有通知」，是零造假红线的反面 |
| 给通知中心造 fixture 通知 | 否决 | fixture 不是运行时事实；且会让人以为投递通道已通 |
| 用量先写死示例数字（如 80%） | 否决 | 假额度会导致用户在真实耗尽时误判 |
| 等 usage provider 就绪再做整页 | 否决 | 投影链路本身可先打通，且打通后页面三态才能被真实驱动 |
| 把铃铛放进侧栏导航 | 否决 | 帧 61 备注明确在页面右上角；进侧栏会占掉设计稿 7 项集合 |
| 账单页直接省略 | 否决 | 用户会以为功能缺失而非未接通；写明缺什么才是诚实 |

## Consequences

- 正面：`usage` 从「契约存在但无人接」变成端到端可读的三态投影；后续任何 provider 落地后页面自动显示真数字，不必改 UI。
- 正面：通知中心与收件同源，两者不可能矛盾。
- 正面：设置导航 24 → 26 项，`diagnostics` 同时为 B5-4 的 `运行模式` 迁入准备好落点。
- 负面/代价：`styles.ts` 已 798 行，本批样式全部进 `styles-lifecycle.ts`。
- 负面/代价：`desktop-client.spec.ts` 的两处整对象断言与设置条目数断言随字段/条目增加而更新，属合理变更，已在断言内注明理由。
- 未决：真实用量 provider 仍未接（无端点）。`UsageStatus` 的 `read` 分支目前只被测试驱动。
- 未决：账单域整体缺失；帧 65「跳转官网加购」需要外部链接配置，未做。
- 未决：通知投递（系统通知）与已读状态需要 macOS 通知权限与本地存储，未在本批。

## 机器可读决策

```json
{
  "decisions": [
    {"id":"B2-D1","text":"usage 打通端到端投影：contracts 加 UsageStatus，composition 加 usage provider，client 加 DesktopUsage 与 parseUsage。","constraints":["缺省为 unavailable 加原因码","解析失败返回 null 而不是零","remaining/total 必须有限且 remaining<=total"]},
    {"id":"B2-D2","text":"用量三态：read 给数字，unavailable 给原因码，undefined 给尚未读取；不存在当作 0 的第四态。","constraints":["不把缺读数画成 0%","不据此断言额度充足或耗尽"]},
    {"id":"B2-D3","text":"通知中心只列真实事项事实，复用 matterList 投影，不复刻三个过滤标签。","constraints":["不出伪造未读数","未接通必须写在页面上","不可进入的行跳转到所属页面"]},
    {"id":"B2-D4","text":"账单不画表格，写明缺端点且不显示任何占位金额。","constraints":["零金额占位","注明缺在哪一层"]},
    {"id":"B2-D5","text":"铃铛常驻主区右上角，不进侧栏导航。","constraints":["不占设计稿 7 项集合","每个页面都可见"]},
    {"id":"B2-D6","text":"设置新增 notifications 与 diagnostics 两个 pane，导航 24 增至 26。","constraints":["不删除既有 pane","diagnostics 兼作运行模式迁入落点"]}
  ]
}
```
