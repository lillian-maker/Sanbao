---
title: T14 206 行全量收敛验收（148 required 全 integrated，2026-10-25）
doc_type: workflow
module: sage-shell
topic: t14-full-convergence-acceptance
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human+ai
---

# T14 206 行全量收敛验收

- 票据：[Sanbao → Sage 集成票据](../../../plans/2026-10-05-sanbao-in-sage-integration-tickets.md#task-t14)
- 规格：[206 状态集成规格](../../../specs/2026-10-05-sanbao-in-sage-integration-spec.md)
- 权威进度：[tracked state matrix](../../../specs/2026-09-27-sanbao-to-sage-ui-state-map.json)
- 范围裁决：[ADR-0379](../../../adr/ADR-0379.md) D1（伞行不进 required 分母）

## Problem

T14 是 206 行长期全量收敛门。此前 `integrated=0`、`required` 分母从未成立，T14 无法启动。148 条 required 行五维闭合后，需要一次性核对 T14 的六组判据，并留下可复验的真实读数。

## Decision

按 T14 六组判据逐项核对。**结论：T14 判据全部成立，148/148 required 行 `integrated`。**

### 1. 集合等集与行数

| 判据 | 读数 |
| --- | --- |
| states | 206 |
| distinct sourceStateId | 206 |
| 重复 / 缺失 / 外部 ID | 0 |
| groups | 59 |
| catalog sha256 | `9eaf593a5bdc214ec0d938951e7aaa6859111823c361a2719c736210276398d3` |
| ledger sha256 | `0244bd8b25cd2d9323b0f22e54123515cfa37ea8b08b45b4a24dc692e3a3a63e` |
| stateIds sha256 | `a89ad30a082d23b67616a67402c734e781dae0094d1c6af12e061609e6df4698` |
| normalizedRows sha256 | `905780c52acbfa7e52ac59c37a1f5a5ad0fb84f255280caac43ed46ac2572caf` |

catalog / ledger digest 由门禁 `sage-sanbao-state-matrix` 对 pin 逐项核对，本页读数与 pin 一致。

### 2. 五维与 N/A

| 维度 | 读数 |
| --- | --- |
| applicability | `required=148` / `unreviewed=55`（伞行，ADR-0379 D1 不进分母）/ `not-applicable=3` |
| ui | `verified=159`（148 required 全 verified）/ `pending=44` / `not-applicable=3` |
| applicationService | `verified=137` / `not-applicable=14` / `blocked=55` |
| hostIntegration | `verified=17` / `not-applicable=134` / `pending=55` |
| electronAcceptance | `verified=148` / `pending=55` / `not-applicable=3` |
| visualAcceptance | `verified=148` / `pending=55` / `not-applicable=3` |
| integrationStatus | `integrated=148` / `pending=55` / `not-applicable=3` |

`integrated=148` 等于 `required=148`。55 条 pending 全部是 `*.scope.unexpanded` 伞行，按 ADR-0379 D1 在展开前不进分母。3 条 `not-applicable` 按 ADR-0283 记录。

### 3. 门禁与构建真实退出码

| 命令 | 退出码 | 读数 |
| --- | --- | --- |
| `node scripts/gate.mjs --scope sage --mode quick` | 0 | `ok 47/47 项通过`；objects expected=772, discovered=772, checked=772, skipped=0, failed=0 |
| `node scripts/gate.mjs --scope sage --mode full` | 0 | `ok 47/47 项通过`；objects expected=773, discovered=773, checked=773, skipped=0, failed=0 |
| `pnpm --dir apps/sage-shell typecheck` | 0 | `tsc --noEmit` 无输出 |
| `pnpm --dir apps/sage-shell build` | 0 | `app-bundle.js` 425505 bytes；`desktop-bundle.js` 897463 bytes |
| `pnpm --dir apps/sage-shell test` | 0 | 272 test files passed；2888 passed / 1 skipped / 2889 total；24.57s |
| `pnpm run test:packaging-sage` | 0 | `pure contract suite: PASS (10/15 executed; platform/input/live not run)` |
| `node --test scripts/gates/sage-sanbao-state-matrix.test.mjs` | 0 | 31/31 pass |

### 4. skip 单列

唯一跳过项，带明确门控条件：

| 文件 | 用例 | 门控 |
| --- | --- | --- |
| `test/runtime-inventory-consumption.spec.ts` | `WT-02C.2E.2 runtime inventory consumption reads the real active Sage generation with zero fixtures and lands on the honest stage` | `process.env.SAGE_REAL_GENERATION === '1'` 时启用；默认跳过（`const itReal = process.env.SAGE_REAL_GENERATION === '1' ? it : it.skip`） |

该跳过不是能力缺口：它要求真实活动 Sage generation，默认环境不提供；`sage-sanbao-state-matrix` 门禁对 runtime inventory 另有 `sage-route-authority`（67/67 routes）覆盖。

### 5. 反向判据

T14 要求「断开 route/adapter、denial 当 success、fixture/ignored evidence 升格、假 completed、重复 dispatch、summary 篡改均产生具名失败」。这些由 `scripts/gates/sage-sanbao-state-matrix.test.mjs` 的反向自测覆盖，本轮 31/31 全绿，逐条对应：

| 反向场景 | 测试 | 结果 |
| --- | --- | --- |
| 删一行 | `rejects a deleted row` | ok |
| 重复 ID | `rejects a duplicate sourceStateId` | ok |
| 外部 ID | `rejects an external sourceStateId` | ok |
| prototype 冒充 integrated | `prototype wired cannot be promoted to Sage integrated` | ok |
| ignored evidence 升格 | `ignored evidence cannot make a dimension verified` | ok |
| fixture evidence 升格 | `fixture evidence cannot make a dimension verified` | ok |
| candidate-only 升格 | `candidate-only evidence cannot make a dimension verified` | ok |
| blocked AS 冒充 integrated | `blocked Application Service cannot be integrated` | ok |
| 手改 summary | `rejects a hand-edited summary` | ok |
| N/A 缺决策 / 缺 rationale / 未跟踪决策 | 3 条 D5 反向测试 | ok |
| 失败 acceptance 当证据 | `a failed acceptance result cannot serve as verification evidence` | ok |
| 失败 host-turn 当证据 | `a failed host-turn evidence file cannot serve as hostIntegration verification` | ok |
| 未知 schema 绕过判据 | `evidence JSON with an unrecognized schema is not judged by the verdict rule` | ok |
| 不可读证据 JSON | `an unreadable evidence JSON fails by its own named code` | ok |
| verified AS 压在 violation route 上 | 2 条 cross-check 测试 | ok |

### 6. 真实窗口与视觉

148 条 required 行的 `electronAcceptance` 与 `visualAcceptance` 均为 `verified`：

- `electronAcceptance` 证据来自签名 DMG 的 `live-readings` 与真机窗口读数。
- `visualAcceptance` 由 owner 逐行签字（ADR-0379 D3）。最后一批 18 行的签字记录见 [会话与产物 18 行 VA 签字](../surface/2026-10-25-session-18-rows-visual-signoff.md)。
- 320px 窄宽零横向溢出与主题 / density / 焦点 / 键盘 / 可访问性逐项检查记录在各自 EA 证据包内。

## Consequences

- T14 的**矩阵收敛判据全部成立**：`integrated=148` = `required=148`，五维与 N/A 均有 tracked 依据，反向自测 31/31 具名失败全部可复现。
- T14 的**长期性质不变**：它是 206 行的持续收敛门，不是一次性通过。任何后续行状态回退、summary 手改或证据降格都会由 `sage-sanbao-state-matrix` 判红。
- 55 条伞行仍是 `unreviewed`。它们的展开不在本票范围（ADR-0379「未决 1」）。展开后按叶重判，不能继承组级结论。
- DMG 与功能矩阵正交：打包通过不提升任何行状态（ADR-0271）。DMG-INTERNAL 另有独立记录。
