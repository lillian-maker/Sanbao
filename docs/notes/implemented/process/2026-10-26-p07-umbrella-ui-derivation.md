---
title: P07 伞行 ui 维派生——组内三叶闭合后的记账
doc_type: process
module: sanbao-integration
topic: p07-umbrella-ui-derivation
status: stable
created: 2026-10-26
updated: 2026-10-26
owner: self
source: human+ai
---

# P07 伞行 ui 维派生

- 建叶记录：[P07 建叶走上游 PR](2026-10-26-p07-leaf-expansion-upstream-pr.md)
- 迁移判据：[scope 伞行核销迁移第一批](2026-10-11-scope-rows-migration.md)
- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D1

## Problem

上一轮把 `QDR.P07` 展开为三个叶并全部置 `integrated`。但组级伞行 `QDR.P07.scope.unexpanded` 仍是 `ui: pending`，blocker 还写着「组内零叶」。

那句话现在过期了。按 2026-10-11 的迁移判据——伞行不承载自身 UI，核销只能通过组内具体行状态表达——组内三叶全部闭合后，伞行的 `ui` 维可以派生。

## Decision

### D1 · 只派生 `ui`，其余四维不动

伞行 `ui = verified`，`evidenceRefs` = 组内三叶的 tracked-test 去重集合（当前为 1 条：`apps/sage-shell/test/collaboration-page.spec.tsx`）。

`applicationService` 保持 `blocked`、`hostIntegration` / `electronAcceptance` / `visualAcceptance` 保持 `pending`。理由同前：这四维对伞行没有独立语义，填进去就是伪造。

`applicability` 保持 `unreviewed`，仍不进 required 分母。

### D2 · 派生前的硬校验

脚本在写入前拒绝三种情况，任一成立即中止：

| 校验 | 拒绝条件 |
| --- | --- |
| 叶数量 | 不是恰好 3 个 |
| 叶闭合 | 任一叶 `integrationStatus !== 'integrated'` |
| 证据 | 去重后 0 条 tracked-test 引用 |

这三条把「派生」与「凭空填值」分开。工具本身不做判断，但它在判据不成立时不肯写。

## Verification

| 命令 | 结果 |
| --- | --- |
| `gen-sage-sanbao-state-matrix.mjs --check` | PASS（209 rows；integrated 151） |
| `node scripts/gate.mjs --scope sage --mode quick` | **51/51**，objects 994/994 |

读数变化：

| 项 | 之前 | 之后 |
| --- | --- | --- |
| `ui.pending` | 36 | **35** |
| `ui.verified` | 170 | **171** |
| `required` | 151 | 151（不变） |
| `integrated` | 151 | 151（不变） |
| 完成状态「待展开」 | 55 | 55（不变） |

`required` 与 `integrated` 不变是正确结果：伞行不进分母，派生 `ui` 不改行级 `integrationStatus`。

## Consequences

- P07 组彻底闭合：三个叶 `integrated`，伞行 `ui` 派生。
- 剩余零叶伞行 35 条（原 36 条减去 P07）。
- 伞行在飞书表的「UI 状态」从 pending 变为 verified，但「完成状态」仍是「待展开」——这两个字段说的不是同一件事，读表时不要混。

## 未决

1. **其余 35 条零叶伞行的前置是真实业务对象**，不是建叶。按差距码：30 条 `fixture-not-business`、2 条 `scope-undecided`、1 条 `correction-ui-missing`、1 条 `parameter-required`、1 条 `deferred-real-integration`（P07 已扣除后重新计）。需要 owner 逐个划首版范围。
2. **上游 PR #1 待合并。** 合并后 `upstream-sha` 会变，pin 需再对齐一次。
