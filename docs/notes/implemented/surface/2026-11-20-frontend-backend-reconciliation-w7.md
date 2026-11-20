---
title: 前后端打通总账与收口 W7——route 对账终判、wired+verified 回填与状态机覆盖确认
doc_type: other
module: sage-shell
topic: frontend-backend-reconciliation-w7
status: implemented
created: 2026-11-20
updated: 2026-11-20
owner: self
source: human+ai
---

# 前后端打通总账与收口 W7（ADR-0511）

## Problem

优化计划 W7 要求 route↔UI 对账、死链清零、状态机全链路测试与台账更新。总账 v1 遗留三项待复核：8 条无 renderer 字面引用的矩阵路径、2 条疑似前缀截断的 renderer 引用、反向逐控件对账的承载方式。

## Decision

按 [ADR-0511](../../../adr/ADR-0511.md) 执行：

- 8 条路径终判：5 条经 `product/contracts.ts` 常量被 renderer 消费；`/.sage/actions`、`/.sage/actions/prepare`、`/.sage/inbox/messages`（GET+POST 共 4 条记录）为服务端权威在位、renderer 零消费，分类 `backend-wired / renderer-unconsumed` 具名登记；`/usage/iu`、`/usage/ledger` 证实为引擎文件文本正则，误报排除。
- 反向控件→route 对账由 `sage-route-authority` 门禁承载（91/91），不另造人工对账表。
- 总账 16/23 行推进 `wired+verified`（状态列附切片 ADR 证据），未改动行保持 wired。
- streaming/取消/重试/断线由 W1 spec 族覆盖；sanbao/taxonomy 台账由门禁机械校验（237/237）。

## Alternatives considered

- **人工逐条对账表**：被否——与 sage-route-authority 门禁输出构成第二事实家（P-07）。
- **把服务端权威未消费 route 判为死链删除**：被否——route-skeleton 在位且 main 侧 store 存在，是 backend-wired 待 UI 排期的能力缺口，不是死代码。
- **全行标 wired+verified**：被否——未在 W1–W7 射程内改动的行没有新验证证据，虚报违反诚实约定。

## Consequences

- 91 条 route 消费归属全部有终判：85 字面引用 + 5 常量消费 + 4 条服务端权威未消费 + 2 条误报 = 无死链、无未解释差额。
- W0–W7 全部切片完成：会话面（W1）、壳层首页（W2）、首启登录 DMG（W6）、事项闭环（W3）、能力市场（W4）、知识协作运营面（W5）、前后端对账（W7）。
- 已登记缺口：4 条 route 记录的 renderer 接入、技能/连接器能力本体安装治理链、逐页截图 visual-review、DMG 实机全链路走查——均标记「待新机构建验收」或后续排期。
- 验证：每片 `pnpm run gate`（quick）61/61；本片交付物为对账表入库（总账 §3/§6）+ ADR-0511；`gate:strict` 属推送前门槛按实际运行记录验收。

## 相关

- [ADR-0511](../../../adr/ADR-0511.md)
- [页面×状态总账](../../../specs/2026-11-20-sage-page-state-ledger.md)
- [优化迭代计划](../../../plans/2026-11-20-sage-desktop-uiux-deep-optimization.md)
- [ADR-0015](../../../adr/ADR-0015.md)
