---
title: 交付维度适用范围裁决（ADR-0379）——叶行 required、无 Host 状态记 N/A、视觉由 owner 签字
doc_type: workflow
module: sage-matrix
topic: delivery-scope-ruling
status: draft
created: 2026-10-21
updated: 2026-10-21
owner: self
source: human+ai
---

# 交付维度适用范围裁决（ADR-0379）

- 对应决策：[ADR-0379](../../../adr/ADR-0379.md)
- 关联：[ADR-0283](../../../adr/ADR-0283.md)、[ADR-0271](../../../adr/ADR-0271.md)
- 前置侦察：`tmp/outputs` 外的三份只读分析（适用性 / applicationService / hostIntegration），结论已并入 ADR 背景

## Problem

206 行矩阵只有 `ui` 在动（155 verified），其余四维停在 8 / 0 / 19 / 0。侦察后确认根不在代码：

1. `applicability` 当前 `required=0 / unreviewed=203`，而完成公式要求 `required`。规格只定义了
   N/A 的门槛，从未定义 required 的判据；tracked matrix 的 git 历史**从未出现过一条 required**。
   ⇒ `integrated` 在结构上不可能发生。
2. `hostIntegration` 是条件句（「**需要** Host/capability 的状态」），但公式要求每行 `verified`。
   8 条外观行只读 main-owned 本地路由、不碰 Host，没有规则说明这种情形怎么记。
3. `visualAcceptance` 要求逐状态人工回看，签字主体未定；AI 会话自签等于自证。

## Decision

按 owner 三项裁定落 ADR-0379：

| 维度 | 裁决 | 生效范围 |
|---|---|---|
| `applicability` | 叶行全部 `required`（3 条 ADR-0283 N/A 保持）；55 条伞行维持 `unreviewed`、不进分母 | 148 条叶行置 required |
| `hostIntegration` | 条件句前件为假时记 `not-applicable`，按 ADR-0283 门槛给 tracked decisionRef + 逐行 rationale；逐行判定，不得按组继承 | 当前 8 条 P06 外观行 |
| `visualAcceptance` | owner 逐行签字；AI 只产出 pending-user-review 证据包 | 全部行 |

**首个 `integrated` 候选是那 8 条外观行**——它们已具 ui + applicationService + electronAcceptance
三维 verified，按 D1 置 required、按 D2 记 N/A、按 D3 由 owner 签视觉后即成立。

## 关键取舍

**为什么叶行可以整体判 required，不用逐行 203 次评审**：`ui=verified` 的定义是「状态可由 Sage
默认产品入口触发和退出，数据不是 canned/fixture」。这是逐行可用的正面证据，且不存在「已在产品
范围内但不需要交付」的合理情形。门禁对 `required` 不设证据要求，只对 `not-applicable` 设，
所以逐行评审不增加任何门禁收益。

**为什么伞行不进 required 分母**：伞行不承载自身 UI，核销只能由组内具体行表达（既有规则）。
把 55 个无叶状态的占位放进分母，会让 T14 的验收分母失真。

**为什么 D2 不是「Host 维可以空着」**：它只覆盖「状态本身不调 Host」的行。任何走 session /
artifact / matter / capability 的行仍必须在真实 Host 上取证。判定门槛写死为「该行全部
routeRefs 都是 identity-exempt 的 main-owned 本地投影」。

## Consequences

- `applicability`: `unreviewed 203` → `required 148 / unreviewed 55 / not-applicable 3`
- `hostIntegration`: `pending 206` → `pending 198 / not-applicable 8`
- T14 的验收分母从「206」改为「148 个 required 叶行」
- **本 ADR 只解治理阻塞，不产生任何 verified 维度。D3 签字前 `integrated` 仍为 0，且那个 0 是结构性的。**

## 待执行

矩阵批量改动必须等以下两件事：

1. 当前工作树里 12 条伞行 `verified → pending` 的改动先提交（矩阵唯一写者原则）。
2. owner 接受本 ADR（当前 `proposed`）。

之后由矩阵唯一写者执行，改完必须 `deriveSummary` 重算，不得手写 summary。
