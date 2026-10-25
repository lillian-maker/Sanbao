---
title: 19 条伞行 ui 维核销，36 条零叶组是「未核验入口」而非「待接线页面」
doc_type: process
module: sanbao-integration
topic: scope-rows-ui-migration-second-batch
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human+ai
---

# 19 条伞行 ui 核销与 36 条零叶组的真实性质

- 矩阵：[tracked state matrix](../../../specs/2026-09-27-sanbao-to-sage-ui-state-map.json)
- 前批记录：[scope 伞行核销迁移第一批](../process/2026-10-11-scope-rows-migration.md)
- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D1

## Problem

148 条 required 行已全部 integrated。owner 指示「开始下一轮：做完产品每个页面的接线」。

剩下的 55 条伞行是 `applicability=unreviewed`、不进 required 分母。要判断「下一轮做什么」，必须先分清这 55 条里哪些是可推进的、哪些不是。

## 读数

### 55 条伞行的两组

| 分组 | 数量 | 特征 |
| --- | --- | --- |
| 组内已有叶 | 19 | 组内有 1–59 个叶行，叶的 `integrationStatus` 已全部 `integrated` |
| 组内零叶 | 36 | 组内除伞行外没有任何行 |

### 19 组的叶覆盖

| 伞行 | 叶数 | tracked-test 引用数 |
| --- | --- | --- |
| `QDR.P06.scope.unexpanded` | 59 | 5 |
| `QDR.P04.scope.unexpanded` | 20 | 2 |
| `QDR.O08.scope.unexpanded` | 11 | 2 |
| `QDR.O02.scope.unexpanded` | 6 | 3 |
| `QDR.P14.scope.unexpanded` | 3 | 3 |
| `QDR.S02.scope.unexpanded` | 3 | 3 |
| `QDR.A01.scope.unexpanded` | 3 | 2 |
| 其余 12 组 | 1–2 | 1–5 |

45 条引用文件全部经 `existsSync` 核实存在，无死链。

### 36 条零叶组的共同性质（关键发现）

| 判据 | 读数 |
| --- | --- |
| `sourceKind` | 36/36 = `static-only` |
| `prototype.normalizedStatus` | 36/36 = `prototype-not-applicable` |
| `source.observationIds` | 36/36 为空数组 |
| `source.implementedFlag` | 36/36 = `false` |
| `source.trigger` 措辞 | 全部以「待核验…入口」开头 |

**这 36 组不是「产品有页面但还没接线」，而是「源产品的静态证据里都还没确认这些入口存在」。** 例如 `QDR.P07.scope.unexpanded` 的 trigger 是「待核验项目与 Issue 入口、项目视图切换及账号条件」，`QDR.P10.scope.unexpanded` 是「待核验 Agent/Squad 配置入口及本地或云端模式条件」。

按 [scope 伞行核销迁移](../process/2026-10-11-scope-rows-migration.md) 的判据，伞行核销只能通过组内具体行状态表达。组内零叶时，没有任何事实可派生——给它写 UI 就是凭空造页面。

## Decision

### D1 · 只核销 19 条有叶可派生的伞行，且只动 `ui` 维

沿用第一批与 ADR-0306 的 O08 先例：伞行 `ui` 置 `verified`，`evidenceRefs` = 组内叶的 tracked-test 去重集合（`countsAsVerification: true`）。其余四维保持原状，`applicability` 保持 `unreviewed`。

理由：伞行不承载自身 UI。它的 `ui` 维含义是「组内 UI 已全部交付」，这个事实由叶行承载且可复验。`applicationService` / `hostIntegration` / `electronAcceptance` / `visualAcceptance` 四维对伞行没有独立语义，强行填就是伪造。

### D2 · 36 条零叶组不动

不给它们造叶、不给它们填任何维、不改 `applicability`。blocker 保持「组未展开，展开后按叶裁决」。

理由：它们的 `observationIds` 为空、`implementedFlag: false`、`static-only`。在源产品侧确认入口存在之前，任何「接线」都只能是在 Sage 里发明一个源产品没有的页面。

### D3 · 「页面接线」的真实口径

> **更正（2026-10-25 源产品观察后）**：本节下方原文把 36 条零叶组的 `static-only` 误读成「源产品未确认入口存在」。观察证实**入口与页面都存在**（36/36 在 `docs/design-loop/source-state-wiring.csv` 有 route_case，且对应工作台页面在 `vendor/sanbao-prototype/src/pages/` 真实存在）。真实缺口是「无相应真实业务对象/命令/回执」。正确结论见 [36 条零叶伞行的源产品观察结论](2026-10-25-zero-leaf-scope-source-observation.md)。

owner 的指示「做完产品每个页面的接线」，在矩阵上的准确含义是：

- **148 条 required 行**：已 100% 接线并五维闭合。
- **19 条有叶伞行**：组内页面已全部接线，本轮补记 `ui` 维。
- **36 条零叶伞行**：页面在 Sanbao 原型里已存在，缺真实业务对象（差距码分类见观察记录），不属于「接线」范围。

## Alternatives considered

| 方案 | 为什么不采用 |
|---|---|
| 给 36 条零叶组建叶并接线 | 它们的源侧连入口存在都未确认；建出来的是源产品没有的页面，属于发明而非复刻 |
| 19 条伞行五维全填 | 四维对伞行无独立语义；等于把组的结论平摊成四份无依据的断言 |
| 19 条伞行只改 summary 不改逐行 | 门禁 `sage-sanbao-state-matrix` 要求 summary 由 `deriveSummary()` 重算，手改必红 |
| 36 条零叶组直接标 not-applicable | 错。它们不是「无需交付」，是「尚未确认是否存在」；N/A 会被读成已裁决 |

## Consequences

- `ui`：`verified 148 → 167`，`pending 55 → 36`，`not-applicable 3` 不变。
- `applicability`：`required 148 / unreviewed 55 / not-applicable 3` 不变——伞行仍不进 required 分母。
- `integrationStatus`：`integrated 148` 不变。伞行核销 `ui` 维不等于成为 integrated 行。
- 门禁 50/50 通过，矩阵自测 31/31 通过。
- 飞书表的「待展开」行数不变（仍 55），但其中 19 行的 `UI 状态` 字段从 pending 变为 verified。

## 未决

1. **36 条零叶组的真实缺口已查清**（见[观察记录](2026-10-25-zero-leaf-scope-source-observation.md)）：页面存在，缺的是真实业务对象/命令/回执。其中 30 条 `fixture-not-business`、2 条 `scope-undecided`（需 owner 定首版范围）、2 条 `deferred-real-integration`、1 条 `correction-ui-missing`、1 条 `parameter-required`。
2. **19 条伞行的其余四维永久 pending。** 除非将来把它们展开成叶，否则它们不会进入 integrated。这是 ADR-0379 D1 的结构性结果，不是缺口。
