---
title: 打包链 /Applications 写入拦截门禁与身份新鲜度异常 Fail-Closed 收口
doc_type: security
module: sage-shell
topic: applications-write-guard-and-identity-freshness-fail-closed
status: stable
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# 打包链 `/Applications` 写入拦截门禁与身份新鲜度异常 Fail-Closed 收口

对应决策：[ADR-0417](../../../adr/ADR-0417.md)。

## Problem

1. **[ADR-0364](../../../adr/ADR-0364.md) D5 登记的机制缺口：无门禁阻止打包脚本写 `/Applications`**（`packaging-sage/scripts/lib.mjs:250-264`、`packaging-sage/lib/common.sh:12-15`、`:40-63`）：
   - `ownedPackagingRoots` 允许通过 `PACKAGING_STAGING_ROOT` 或 `PACKAGING_RELEASE_ROOT` 将打包输出根覆盖为任意路径（含 `/Applications`、`~/Applications` 或 `/`）。
   - `safeOutputPath(output, allowedRoots)` 仅做词法 `resolve(output)` 与 `resolve(root)` 比对，未解析路径段上的符号链接（含悬空符号链接），也未拒绝指向 `/Applications`、`/System/Applications` 或 `~/Applications` 的路径。
   - 打包链缺少静态扫描门禁来拦截脚本中除 DMG 卷拖拽软链（`ln -s /Applications "$payload/Applications"`）以外的任何 `/Applications` 引用。
2. **[ADR-0367](../../../adr/ADR-0367.md) 投影读身份新鲜度门禁的类型强转与异常逃逸**（`apps/sage-shell/src/main/app-service.ts:522-533`）：
   - `createProjectionReadRunner` 在调用 `await options.identityFreshness()` 时未加 `try/catch`，且使用 `(fresh.code ?? 'identity-refresh-unavailable') as 'identity-refresh-unavailable'` 强转。
   - 若 `identityFreshness` 抛出异常或返回不在 `ProjectionReadIdentityFailureCode` 闭集内的 `code` 字符串，`route-skeleton.ts` 的 `isProjectionReadTypedFailure` 会因不满足 `IDENTITY_FAILURE_CODES` 将其降级为可重试的 `stage: 'read-policy', code: 'projection-read-unavailable', retryable: true`，掩盖真实的 `identity` 阶段失败。

## Decision

1. **D1 · 闭合 [ADR-0364](../../../adr/ADR-0364.md) D5：在 `packaging-sage` 共享库、Shell 入口与 pure 门禁测试中钉死 `/Applications` 禁写边界**：
   - `packaging-sage/scripts/lib.mjs` 新增递归解析符号链接（含悬空软链）的 `resolveEffectivePath` 与 `assertNotApplicationsPath`，拒绝目标位于、包含或指向 `/Applications`、`/System/Applications`、`~/Applications` 的任何路径，并在 `ownedPackagingRoots` 与 `safeOutputPath` 中强制执行。
   - `packaging-sage/lib/common.sh` 的 `assert_descendant_path` 与 `prepare_output_roots` 统一委托 `packaging-sage/scripts/lib.mjs` 校验。
   - 在随每次 `pnpm run gate` 执行的 `pure` 契约测试 `packaging-sage/tests/dmg-contract-test.mjs` 与 `packaging-sage/tests/shell-scripts-bash32-safety-test.mjs` 中新增反向用例与全脚本静态扫描，禁止任何脚本写 `/Applications`。
2. **D2 · `createProjectionReadRunner` 对 `identityFreshness` 执行异常捕获与运行时错误码白名单归一，并同步 [ADR-0367](../../../adr/ADR-0367.md) 接线状态**：
   - `apps/sage-shell/src/main/app-service.ts` 新增 `normalizeIdentityFailureCode`，移除 `as 'identity-refresh-unavailable'` 强转，并用 `try/catch` 包裹 `await options.identityFreshness()`：抛错或未知码一律归为 `{ state: 'unavailable', code: 'identity-refresh-unavailable', stage: 'identity', retryable: false, correlation }`。
   - 更新 `docs/adr/ADR-0367.md` 与 `docs/adr/README.md` 中关于 A3 消费者接线的状态描述。

## Alternatives considered

- **仅在 `safeOutputPath` 中对已存在文件做 `realpathSync`**：否决。在 Node.js 中对悬空符号链接（例如指向尚不存在的 `/Applications/Sage.app`）调用 `existsSync` 返回 `false`，不逐段检查 `lstatSync(current).isSymbolicLink()` 会放过指向 `/Applications` 下新路径的符号链接。
- **在 `app-service.ts` 让 `identityFreshness` 抛错直接向上冒泡**：否决。向上冒泡会被外层路由捕获并折叠成 `stage: 'read-policy', retryable: true`，丢失 `stage: 'identity'` 诊断事实。

## Consequences

- 闭合 `ADR-0364` D5 的机制缺口；`pnpm run test:packaging-sage`（10/10 pure 契约）与 `sage-packaging-contracts.test.mjs`（6/6）通过。
- `test/identity-freshness-gate.spec.ts` 新增抛错与未知码回归测试（5/5 通过）。
