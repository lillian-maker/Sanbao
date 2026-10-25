---
title: P07 样板——为 Collaboration 建真实业务对象（Project/Issue），验证 C 路径可走通
doc_type: architecture
module: sage-shell
topic: collaboration-business-objects-p07
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human+ai
---

# P07 样板：Collaboration 真实业务对象

- 观察记录：[36 条零叶伞行的源产品观察结论](../process/2026-10-25-zero-leaf-scope-source-observation.md)
- 源工作台：`vendor/sanbao-prototype/src/pages/CollaborationCollectionWorkbench.tsx`（pin `879f1f14`）
- 范式来源：`apps/sage-shell/src/main/knowledge-store.ts`（诚实空读 + 失败不伪装）
- 裁决依据：[ADR-0283](../../../adr/ADR-0283.md) D3

## Problem

owner 确认为 36 条零叶组建真实业务对象（路径 C）。这批组的差距码 `fixture-not-business` 定义是「组件存在且有本地回放，但无相应真实业务对象/命令/回执」——30 条属此类。

不能一次押注 30 条。先挑对象最小、链路最完整的一组做样板，验证「先业务对象、后叶行」这条路真的能走通。

**选 P07 的理由**：`CollaborationCollectionWorkbench` 已有 list/detail/draft 三视图，对象只有 Project 与 Issue 两个，状态机与源工作台的 `FILTERS` 一一对应，无外部系统、无远端同步、无权限模型。

## Decision

### D1 · 只建域模型与存储，不建路由、不建 UI、不改矩阵

本轮交付 `domain/collaboration.ts` 与 `persistence/collaboration-store.ts` 两件，配 14 条测试。

不做的：不注册 `/.sage/*` 路由，不改 `route-authority-matrix.json`，不改矩阵任何一行，不写 UI 组件。

理由：路由要过 `protected-effect-admission` 家族，UI 要过 VA 签字。这两件都必须先有可验证的域事实，否则就是拿空容器去换绿灯。

### D2 · 状态机从源工作台的筛选器取值，不自造状态

源工作台 `FILTERS.projects` = 全部 / 进行中 / 待排期 / 待审阅 / 已完成。域内状态取 `active` / `backlog` / `review` / `done`，与之一一对应。

迁移图显式定义且双向受限：

```
backlog → active
active  → review | done | backlog
review  → active | done
done    → active
```

`backlog → done` 不在图里，必须先进 active。非法迁移抛 `invalid-transition`，不静默接受。

### D3 · 存储遵守「诚实空读 vs 不可用」这条硬边界

沿用 `knowledge-store.ts` 的规则，这是本批最重要的一条：

| 情形 | 读数 |
| --- | --- |
| 文件不存在（ENOENT） | `read` + 空集合（store 可用，持有 0 条） |
| 文件损坏 / JSON 解析失败 | `unavailable` |
| schema 不匹配 | `unavailable` |
| 符号链接 / 非普通文件 | `unavailable` |
| 其它 errno（EACCES、ELOOP、EIO） | `unavailable` |

**「没有 provider」绝不写成「没有项目」。** 这正是 `fixture-not-business` 要消除的那类谎——把缺件伪装成空态。

### D4 · 写入原子且拒绝不半写

临时文件 → `fsync` → `rename`。域内拒绝（如 `reference-mismatch`）在写之前发生，索引保持原状。

`moveProject` / `moveIssue` 对未知 id 返回 `rejected` + `not-found`，不抛异常——调用方需要区分「拒绝」与「存储故障」。

## Verification

### 测试 14/14 通过

`apps/sage-shell/test/collaboration-store.spec.ts`：

| 组 | 用例 |
| --- | --- |
| 域模型（6） | 默认 backlog 状态与输入校验、迁移图强制、Issue 拒绝不存在的项目、Issue 迁移图、状态与关键词筛选、按项目计数 |
| 存储（8） | 缺文件读成诚实空集、项目落盘并回读、Issue 校验后落盘（拒绝不半写）、项目迁移图与非法移动不写、未知 id 返回 not-found、损坏索引报 unavailable、错 schema 报 unavailable、符号链接报 unavailable |

### 变异验证（红→绿闭环成立）

把「schema 不匹配」分支从返回 `unavailable` 改成返回空集合（即把缺件伪装成空态），测试立刻转红：

```
× reports an index with the wrong schema as unavailable
Tests  1 failed | 13 passed (14)
```

恢复后回到 14 passed。这条负向对照证明该判据不是摆设。

### 门禁

```
ok 50/50 项通过（mode=quick；objects: expected=985, discovered=985, checked=985, skipped=0, failed=0）
```

`typecheck` exit 0，`build` 未动（本轮无 UI 改动）。

## Consequences

- P07 有了可写入、可回读、可判非法的真实业务对象。它现在**不是** fixture。
- 矩阵不变：`QDR.P07.scope.unexpanded` 仍是 `unreviewed` / `ui: pending`。建叶要等路由与 UI 接线完成。
- 样板可复用：P08（讨论）、P09（我的工作）、O12（Issue 执行记录）共用 `CollaborationCollectionWorkbench`，域模型可直接扩展，不需要新范式。

## 未决 / 下一步

1. **路由层未做。** 要注册 `/.sage/collaboration/*`，需走 `protected-effect-admission` 家族并更新 `route-authority-matrix.json`（68 → 更多）。这是下一轮的主体工作。
2. **UI 未做。** `CollaborationCollectionWorkbench` 的 list/detail/draft 三视图要在 Sage 里以真实投影重写，不能照抄 Sanbao 的 `ITEMS` 常量。
3. **建叶未做。** 叶行要进 vendor 源的 `catalog-data.json`，涉及改 pin。按 AGENTS.md「基座只 pin 不改」，这需要独立决定与独立提交。
4. **其余 29 条 `fixture-not-business`** 尚未开始。按 owner 指示归首版范围，但按本轮结论应逐组验证样板可行性，不批量铺开。
