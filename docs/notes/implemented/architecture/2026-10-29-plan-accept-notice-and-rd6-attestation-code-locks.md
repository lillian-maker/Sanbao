---
title: 方案接受回执拒绝原因上屏与 RD-6 安装期并发写入及认证错误码锁死
doc_type: architecture
module: sage-shell
topic: plan-accept-notice-and-rd6-attestation-code-locks
status: stable
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# 方案接受回执拒绝原因上屏与 RD-6 安装期并发写入及认证错误码锁死

对应决策：[ADR-0416](../../../adr/ADR-0416.md)。

## Problem

1. **[ADR-0392](../../../adr/ADR-0392.md) 登记的遗留项：`postPlan` 调用链中 `acceptPlan` 丢弃拒绝原因**（`apps/sage-shell/src/product/app/plan-view.tsx:110-119`、`apps/sage-shell/src/product/app/bridge.ts:460`）：
   - 下行桥 `renderer.ts:2758-2761` 的 `acceptPlan(planId)` 调用 `postPlan({ action: 'accept', planId })` 并返回 `Promise<string | null>`（成功为 `null`，拒绝或网络失败为具名提示字符串，已由 `test/plan-region-bridge.spec.ts:175` 验证）。
   - 但 `bridge.ts:460` 将 `acceptPlan` 声明为 `Promise<void>`，`plan-view.tsx:110-119` 的 `accept` 处理函数直接 `await window.__SAGE_LEGACY_ACTIONS__?.acceptPlan?.(planId)` 而不读取返回值，导致用户点击「接受方案（只记回执）」遇到 `plan-not-found` 等拒绝或网络失败时，`#plan-note` 无任何反馈。
2. **[RD-6](../../../plans/2026-10-16-sage-p0-residual-defect-tickets.md) 登记的测试覆盖缺口**（`apps/sage-shell/test/bundled-profile.spec.ts`、`apps/sage-shell/test/runtime-artifact-attestation.spec.ts`）：
   - `bundled-profile.spec.ts` 缺少在 `installBundledProfileTemplate` 事务（含 `stageTemplateGeneration` 的 attestation 扫描窗口与 `finally` 的 `removeDisposableTree` 清理窗口）期间持续向 `.sage-staging/bundled-*` 注入并发 `.DS_Store` 写入者的端到端回归测试。
   - `runtime-artifact-attestation.spec.ts` 的 7 条 drift 用例（`:306-331`）、4 条 unsafe symlink 用例（`:392-408`）与特殊文件节点用例（`:540-553`）只断言泛化 `.rejects.toThrow()`，未锁定 `artifact-set-digest-mismatch`、`installer-metadata-digest-mismatch`、`artifact-symlink-unsafe`、`artifact-entry-unsupported` 等具名错误码。

## Decision

1. **D1 · `PlanRegion.accept` 读取并展示 `acceptPlan` 返回的拒绝/失败提示**：
   - `bridge.ts:460` 将 `acceptPlan` 签名更新为 `(planId: string) => Promise<string | null | undefined>`。
   - `plan-view.tsx:110-120` 在 `accept(planId)` 开始时清空 `setLocalNotice(null)`，并将 `acceptPlan(planId)` 返回的字符串写入 `setLocalNotice(notice)`。
   - `test/product-app/plan-region.spec.tsx` 新增 `acceptPlan` 拒绝提示显示与成功清空断言。
2. **D2 · 补齐 `RD-6` 在 `bundled-profile.spec.ts` 与 `runtime-artifact-attestation.spec.ts` 的并发写入与具名错误码断言**：
   - `test/support/profile-fixtures.ts` 支持 `wideFileCount` 构造宽目录模板，`test/bundled-profile.spec.ts` 新增 `installs and cleans up staging while ambient .DS_Store files are concurrently written inside the transaction tree (RD-6)`，在 `installBundledProfileTemplate` 全程以 1ms 间隔向 `bundled-*` 事务根及深层 `wide/` 目录持续写入 `.DS_Store`，断言安装成功、active pointer 可读且 `written > 0`。
   - `test/runtime-artifact-attestation.spec.ts` 将 7 条 drift、4 条 unsafe symlink、伪装目录/软链、非 ambient 新增文件及特殊文件系统节点的断言全部收紧为 `.rejects.toMatchObject({ code })`。

## Alternatives considered

- **修改 `renderer.ts` 中的 `postPlan`**：否决。`renderer.ts` 属于 `HOST_LIB_FILES` 密封构建物，且 `renderer.ts:2758` 的 `acceptPlan` 已经返回 `postPlan` 的 `Promise<string | null>`，断链仅在 `bridge.ts` 与 `plan-view.tsx`。
- **保持 `runtime-artifact-attestation.spec.ts` 的 `.rejects.toThrow()`**：否决。泛化抛错断言无法区分预期的 `RuntimeArtifactAttestationErrorCode` 与意外运行时异常（P-02）。

## Consequences

- 闭合 `ADR-0392` 的 `postPlan` / `acceptPlan` 界面吞错误遗留项。
- 闭合 `RD-6` 表格登记的测试覆盖缺口（`bundled-profile.spec.ts` 9/9 通过，`runtime-artifact-attestation.spec.ts` 18/18 通过）。
