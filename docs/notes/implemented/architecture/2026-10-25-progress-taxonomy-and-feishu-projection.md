---
title: 进度分类台账与飞书读投影（接手并行会话产出 + 二次审计）
doc_type: analysis
module: sage-shell
topic: progress-taxonomy-and-feishu-projection
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human+ai
---

# 进度分类台账与飞书读投影

- 决策：[ADR-0400](../../../adr/ADR-0400.md)
- 权威进度源：[tracked state matrix](../../../specs/2026-09-27-sanbao-to-sage-ui-state-map.json)
- 分类台账：[sage-product-progress-taxonomy.json](../../../specs/sage-product-progress-taxonomy.json)
- 范围裁决：[ADR-0379](../../../adr/ADR-0379.md) D1

## Problem

并行会话在 2026-10-25 21:50 留下三个未跟踪文件：三级分类台账、飞书同步脚本、脚本单测。owner 要求接手，并要求接手前先做二次审计。

审计要回答两个问题：这些产出是否成立？不成立的地方在哪？

## 二次审计的读数

### 成立

1. **覆盖完整**：台账 206 条 = 矩阵 206 行，缺 0、多 0、外部 ID 0。
2. **层级自洽**：L1 8 个、L2 49 个、L3 129 个；同一 L2 未跨两个 L1，同一 L3 未跨两个 L2。
3. **失败模式正确**：台账缺分类时 `buildDesiredRows` 把未分类行回传给调用方，`main()` 直接 `return 1` 整轮不同步，不静默丢行。
4. **历史 blocker 已识别**：`blockerFor()` 只对阻塞行返回 blocker，注释写明「实测 18 行已脱节」。
5. **凭证边界正确**：`FEISHU_APP_ID` / `FEISHU_APP_SECRET` 只从环境变量读，不落仓库。默认 app token / table id 是表标识，不是密钥。
6. **单测 8/8 通过**。

### 不成立（真实缺陷）

`deriveStatus()` 把 55 条伞行判成「阻塞」并全部标高 `P0`。

实测分布：

```
已完成 148 / 阻塞 55 / 不适用 3
阻塞行 55 条，其中 *.scope.unexpanded 55 条（100%）
```

这与 [ADR-0379 D1](../../../adr/ADR-0379.md) 直接冲突。伞行的 `applicationService` 一律 `blocked`，但那是「组未展开、没有叶可派」的结构状态。ADR-0379 原文：伞行「不承载自身 UI，核销只能由组内具体行状态表达」，「把无叶状态的占位放进 required 分母，会让 T14 的验收分母失真」。

投影成 55 条 P0 阻塞，读表的人会得到「项目全面受阻」的结论，而真实状态是 148/148 required 行已完成。

### 治理缺口

台账与同步脚本不在任何门禁射程内：

- `scripts/*.test.mjs` 不被 `test:gate` 的显式清单收集。
- `scripts/gate.mjs` 未登记台账一致性检查。
- 结论：台账可静默漂移，且漂移时没有任何门禁会说话。

## Decision

按 ADR-0400 的四条决策执行：

1. 台账独立于矩阵，不在矩阵里加分类列。
2. 伞行单独记「待展开」（`isUnexpandedScope()`），优先级 P3，不导入 blocker。
3. 新增 `sage-progress-taxonomy` 与 `sage-progress-taxonomy-selftest` 进 quick 门禁。
4. 飞书表保持只读投影。

## 修复与验证

### 修复的三个点

1. `scripts/sync-feishu-progress.mjs`：`deriveStatus()` 增加伞行分支；新增导出的 `isUnexpandedScope()`；判定顺序改为 `integrated → not-applicable → 伞行 → blocked → verified → 未开始`。
2. 同一文件：优先级映射增加 `待展开 → P3`。
3. `scripts/sync-feishu-progress.test.mjs`：新增 2 条测试（伞行记待展开、伞行不导入 blocker），共 10 条。

### 修复后读数

```
unclassified: 0   rows: 206
完成状态: { 已完成: 148, 待展开: 55, 不适用: 3 }
优先级:   { P2: 148, P3: 58 }
rows with 阻塞原因: 0
```

P0 阻塞项从 55 降为 0。

### 新增门禁

| 文件 | 内容 |
| --- | --- |
| `scripts/gates/sage-progress-taxonomy.mjs` | `validateTaxonomy()` 五项判据 + `describeTaxonomy()` |
| `scripts/gates/sage-progress-taxonomy.test.mjs` | 11 条反向自测 |

`scripts/gate.mjs` 新增 2 项并登记进 quick allowlist。`scripts/gate-scope.test.mjs` 的 `REQUIRED_SAGE_CHECKS` 显式快照同步更新——这是 allowlist 的设计意图：新增门禁必须显式登记，否则自测判红。

### 最终门禁读数

```
ok 49/49 项通过（mode=quick；objects: expected=981, discovered=981, checked=981, skipped=0, failed=0）
```

## Consequences

- 门禁 47 → 49。
- 台账成为 tracked 规格，矩阵增行必须同步补分类，否则 `sync-feishu-progress` 整轮不同步、门禁判红。
- 飞书读表看到的「阻塞」项数从 55 变为 0，真实反映 148/148 required 行已完成。

## 未决（必须由人决定）

1. **飞书真实写入未执行。** 本轮只验证 `--dry-run` 产出 206 行与 19 字段形状。默认表 token `D1pubUrX7atU3CsXzzMcNTGZnJc` / `tblMzipdQYQyEwYw` 来自并行会话，其真实性、字段 schema 与脚本 19 个键的对应关系均未核验。真实 upsert 需要 owner 在本地提供凭证。
2. **分类未经 owner 审阅。** 8/49/129 的三级划分来自并行会话对 8 个页族的代码分析。本记录只验证它自洽且覆盖完整，未验证它符合 owner 的产品心智模型。
