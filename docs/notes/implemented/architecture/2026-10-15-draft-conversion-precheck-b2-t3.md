---
title: B2-T3 草稿转换预检入家族——实施记录
doc_type: architecture
module: appservice
topic: draft-conversion-precheck
status: stable
created: 2026-10-15
updated: 2026-10-15
owner: self
source: human+ai
---

## Problem

草稿确认管道的两条路由（`prepare-confirm` 和 `convert`）在 ADR-0323 确立托管家族后仍无前置准入，签出或策略拒绝的调用方可触发草稿读取和卡操作。矩阵中两行的 `activeContext` 使用通用描述，门禁只做非空检查，无法验证事实精度。

## Decision

ADR-0351 确立四项决定：

- D1：新增 `admitDraftConversionPrecheck`——运行与托管家族相同的四步前端口（caller → context → candidate → identity-policy → frame），在任何存储操作前执行。
- D2：`convert` 传入 `layeredOperations: ['create-matter']`，强制 D2b 分层授权。
- D3：以独立 `CONVERSION_PRECHECK_PATHS` 集合跟踪预检事实，不改变 `prepare-confirm`（`prepare-only-bypass`）和 `convert`（`runCommand`）的现有权威模式声明。
- D4：两行 `activeContext` 更新为精确字符串，门禁以等值检查锁定，旧描述判红。

## Key gate design

两条路由不能加入 `PROTECTED_ADMISSION_PATHS`（会改变 `runCommand.required` 计算，导致现有权威模式冲突）。引入独立 `CONVERSION_PRECHECK_PATHS` 集合在字段检查循环中单独验证 `protectedAdmission`，被主准入检查的 `else if` 分支通过 `&& !CONVERSION_PRECHECK_PATHS.has(path)` 豁免。

结果：`convert` 在 `admittedProtectedRoutes`（`compliant` + `protectedAdmission.actual`）中计为一条，总数从 20 → 21；`prepare-confirm` 保持 `violation`，不计入。

## Files changed (AS + RT lanes)

- `apps/sage-shell/src/appservice/draft-custody-admission.ts`：新增 `DraftConversionOperation`、更新 `DraftCustodyIntent` union、新增 `admitDraftConversionPrecheck`
- `apps/sage-shell/src/appservice/composition.ts`：新增 `precheckDraftConversion`，接线至 `convertDraft` 和 `prepareDraftConfirmation` 两路由最前
- `apps/sage-shell/src/appservice/contracts.ts`：`DraftConfirmationOutcome` 新增 `denied` 变体
- `apps/sage-shell/src/main/action-authority-table.ts`：新增 `draft.prepare-confirm` 和 `draft.convert` 两条目
- `apps/sage-shell/src/appservice/route-authority-matrix.json`：两行 `activeContext` 更新 + `protectedAdmission` 字段
- `scripts/gates/sage-route-authority.mjs`：新增 `CONVERSION_PRECHECK_PATHS`、`DRAFT_PREPARE_CONFIRM_PATH/ACTIVE_CONTEXT`、`DRAFT_CONVERT_PATH/ACTIVE_CONTEXT` 常量及等值检查；`providerUsesProtectedAdmission` 新增 `draftConversionPrecheckBound` 分支；admittedRoutes 计数从 20 → 21
- `scripts/gates/sage-route-authority.test.mjs`：新增两组反向自测（activeContext 旧描述判红 + missing/false admission 判红）

## Tests

- `draft-custody-production.spec.ts`：三组负例（draft 不可用 / candidate 拒绝 / policy 拒绝）+ 端到端正例
- `authorization-assembly.spec.ts`：表项 `draft.prepare-confirm` 和 `draft.convert` 两行
- `route-authority-matrix.spec.ts`：路径列表更新（22 条 → 23 条含预检路由，`sort()` 排序下 `convert` 在 `create` 前）

## Alternatives considered

取舍的完整理由见 [ADR-0351](../../../adr/ADR-0351.md)，此处只记结论：

- **把两条路由加入 `PROTECTED_ADMISSION_PATHS`**：否决。会改变 `runCommand.required` 与权威模式计算，与两行现有的 `prepare-only-bypass` / `runCommand` 声明冲突。
- **只加注释、不做门禁约束**：否决。预检会存在但不可验证，后续重构中容易悄然丢失。

## Consequences

- 签出或策略拒绝的调用方无法再触发草稿读取或卡操作。
- `convert` 的 `create-matter` 分层授权（D2b）成为预检的显式路径。
- 矩阵两行的 `activeContext` 精确反映实现，门禁对旧描述判红。
- **已知机制脆弱点**（2026-10-16 监控发现，未修）：`sage-route-authority.mjs` 对这两条路由只校验**函数名与调用文本**，不校验调用**顺序**。把 `precheckDraftConversion` 的首句改为恒 `return undefined` 可保留全部字符串并让矩阵自称 `protectedAdmission.actual=true`。故「门禁绿」只证明静态矩阵一致，**不证明预检真的执行**。行为证据仍在 `draft-custody-production.spec.ts` 的副作用负例。

## Verification

- typecheck: exit 0
- 全量 suite: 249 files / 2410 passed / 1 skipped
- gate: 32/32；0 skipped；323/323 objects
