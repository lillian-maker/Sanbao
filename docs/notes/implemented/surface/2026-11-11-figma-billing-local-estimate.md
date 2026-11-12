---
title: 本地账单估算域——billing/records.json+price-book.json、/.sage/billing 单路由、S064/S066 估算面板
doc_type: architecture
module: sage-shell
topic: figma-billing-local-estimate
status: stable
created: 2026-11-11
updated: 2026-11-11
owner: self
source: human+ai
---

# 本地账单估算域——billing/records.json+price-book.json、/.sage/billing 单路由、S064/S066 估算面板

对应 [ADR-0462](../../../adr/ADR-0462.md)。

## Problem

Figma 用量与账单域（S062–S066）要求账单列表、账单详情与加购。已批准决策（`.scratch/figma-sync/backend-plan.md` DB-3、`questions.md` Q-L1/Q-L2、`approval.json`）：

- 计费 = **本地推算**：不接第三方 billing/支付服务，不伪造厂商账单金额。
- 加购 = **去除架构官网**：本版本不跳转任何外部支付页，不登记官网 URL。
- 额度、Token/上下文占用、账单估算三者语义分离，不得混算。

缺口：无账单估算存储、无 `/.sage` 路由、用量页「账单与发票/本期消耗明细」只有占位骨架。

## Decision

1. 存储：`$SAGE_ROOT/billing/records.json` + `billing/price-book.json`（schemaVersion `sage.billing.records.v1` / `sage.billing.price-book.v1`，0600 原子写）。记录 = `BILL-` id、`YYYY-MM` 账期、`estimated:true`/`status:'estimated'`、币种、金额、`sourceBreakdown` 明细行、时间戳。容量上限 120 条/账期。
2. 估算口径（写死在 store，改动需显式决策）：四类事件 × 价目表——`flow-run`←`matters/flow-runs.json.recordedAt`、`review-report`←`matters/review-reports.json.createdAt`、`outcome-evaluation`←`matters/outcomes.json.evaluatedAt`、`playbook-run`←`playbooks/runs.json.startedAt`。单价 0–1,000,000、非负有限数；币种 ≤8 字符（默认 CNY）。
3. `billing-generate` 按 `YYYY-MM`（UTC 月界）重算并**替换同账期唯一记录**（保留 recordId/createdAt）——估算是快照不是发票。`price-book-update` 只改单价，单位集合封闭（每单位对应一条真实台账），已生成记录保留当时单价快照。
4. 路由：单路由 `GET/POST /.sage/billing`。GET 答 `{records, priceBook, capturedAt}`；POST 分派 `billing-generate`/`price-book-update`。local-system 准入内核、identity-route-gate 豁免、无 provider 回落 `billing-unavailable`、畸形请求 400 `invalid-billing-request`。
5. 前端：`usage-billing-page.tsx` 挂载 `BillingEstimateSection`（自取数，参照 inbox/memory 模式）；`billing-directory.ts` 为 wire 唯一解析家。记录表（账期/金额/估算标/生成时间）+ `<details>` 展开明细（S066 语义）+ 账期选择与生成 + 四单位单价编辑。写后重读，不把回执当列表。
6. S065「加购（跳转官网）」不实现外链：用量页「账单与发票」卡与页注如实写明第三方账单/发票/官网加购未接入；「本期消耗明细」按任务拆分无数据源，写明由账期明细承载。

## Alternatives considered

- **把估算记录并入 `/.sage/state` 状态槽**：billing 是账单页局部数据而非实时状态；参照 inbox/memory 的页面自取模式，不为单页新增状态槽。
- **账单号沿用 Figma 的 `SG-` 发票语义**：那是支付服务单据，本地估算不是发票；用 `BILL-` + `status:'estimated'` 钉死语义，UI 一律标「估算」。
- **per-task 消耗明细表**：Figma 按任务列 Credits，本机台账只有事件计数没有按任务归集；不为对齐表格发明数据，明细按事件类型呈现并在文案中说明口径差异。
- **本批就接支付/官网 URL**：Q-L2 已决策去除官网，无 URL 可接；实现外链等于伪造支付入口。

## Consequences

- route-authority 矩阵 82→83 路径、local-system 26→28（billingRead+billingWrite 两记录）；`billing-unavailable` 入 `LocalSystemUnavailableCode`。
- 测试：billing-store 6 + billing-routes 4 + desktop-billing-estimate 5；notifications-usage 30/30（断言更新为新文案）；desktop-page 77/77（详情导航断言改为「仅允许 billing GET」）；门禁 73/73。
- store 级二次校验单价（路由 parser 之外的最后边界）；price-book-update 拒绝未知单位/重复单位/负价/超界价。
- 遗留：估算币种固定 CNY（价目表未开放币种编辑）；「按任务消耗明细」需未来按 matter 归集的台账；发票/第三方账单不在本版本范围。
