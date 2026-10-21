---
title: applicationService 的 not-applicable 判据——按状态定义判，不按今天的实现判
doc_type: architecture
module: sage-shell
topic: application-service-not-applicable-criterion
status: draft
created: 2026-10-21
updated: 2026-10-21
owner: self
source: ai
---

# applicationService 的 not-applicable 判据

对应 ADR：[ADR-0382](../../../adr/ADR-0382.md)。

## Problem

`applicationService` 维度有 122 条 `blocked`。其中一批行看起来「不需要任何服务」：
pane 全文件无 `fetch`、无 controller、无订阅，数据来自 `settings-observed.ts` 的编译期常量。

2026-10-21 的 13 行分栏把 5 条归为「缺读路由」：`shortcuts.default`、`shortcuts.search.empty`、
`shortcuts.search.voice`、`mode.default`、`task-monitor.default`。顺着 hostIntegration 的
D2 类比，很容易得出「这些行应该记 N/A」。

但这个类比有一个陷阱：**「实现里没有数据面」推不出「定义里不需要数据面」。** 若判错了，
那一行会永久退出 required 分母；将来 provider 落地时再拉回来，会让人怀疑 N/A 是不是在躲工作。

需要一条可独立复核的判据，而不是「我觉得不需要」。

## Decision

采纳 [ADR-0382](../../../adr/ADR-0382.md) 的 D1 五条判据：定义闭合、数值来源闭合、退出效应为空、
参考产品同构、不得为满足维度新建路由。判据作用于**状态定义**，不作用于当前实现。

按该判据对 2026-10-21 分栏的 5 条逐行复核，**0 条合格**：

1. `shortcuts.default`：同族 `search.voice` 的观察写着「已自定义 0」；`default` 的 notes 还
   保留「保存状态」未补造。用户配置值存在 → 前件为真。
2. `shortcuts.search.empty` / `shortcuts.search.voice`：它们是同一命令列表的搜索态；列表
   携带用户自定义事实 → 前件为真。
3. `mode.default`：观察是「默认配置内容」，配置页的保存事实在参考产品存在。
4. `task-monitor.default`：观察记录「十二个开关均 on」——被观察到的值，意味着存储。

因此这 5 条保持 `blocked`，blocker 写明「缺 provider」，不是「缺路由」，也不是 N/A。

影响面上界：148 条 required 中，机械筛后只有 2 条（`clarification.waiting`、
`reply.actions`）可能符合；人工核后两条都不合格。**预计 0 条**。

## Alternatives considered

1. **把 5 条直接记 N/A。** 否决：它们的观察定义里存在用户配置值。判 N/A 等于把「缺
   provider」说成「不需要 provider」。
2. **以「当前无 fetch」作判据。** 否决：同一份代码在 provider 落地后就会翻转，判据随实现
   漂移。ADR-0380 的教训是先看定义。
3. **不写 ADR，按个案口头裁定。** 否决：判据会被套用到更多行；口头裁定无法复核，也无法
   写死重入条件。
4. **为这 5 条新建一条「设置读」路由凑证据。** 否决：ADR-0380 已立界线——为维度而建路由
   超出观测；建完仍无人消费，只多一条死路径。
5. **同时把 `shortcuts` / `mode` / `task-monitor` 的 provider 一并建起来。** 暂缓：那是产品
   功能实现，不属于本次「判据」问题；且需要各自的 DTO、存储与写入面裁决。

## Consequences

1. 本 ADR 不改变任何现有行的状态：`applicationService` 仍 `blocked 122 / verified 15 /
   not-applicable 11`（required 范围内）。
2. 判据写死后，未来真正静态的状态可以逐行判 N/A，并必须带
   `notApplicableDecisionRef` + 逐行 `notApplicableRationale`。
3. 可逆性写死：`source.notes` 改持久语义、同族 provider/route 落地、UI 新增相关控件、
   参考产品新观察显示持久化、审计发现 rationale 不成立——任一发生即回到 `blocked`。
4. 本 ADR 不放宽 `integrated`：N/A 维仍按 ADR-0379 D5 折算，需要 tracked 决策与非空理由。
5. 未决：`shortcuts` / `mode` / `task-monitor` 三个 panes 的 provider 尚未建立。它们是
   `blocked` 的真实来源。
