---
title: current-artifact 预览重试 opaque 解析器接线与待继续队列跨重启磁盘回读验证
doc_type: note
lifecycle: implemented
class: architecture
status: implemented
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# current-artifact 预览重试 opaque 解析器接线与待继续队列跨重启磁盘回读验证

- 关联决策：[ADR-0422](../../../adr/ADR-0422.md)、[ADR-0403](../../../adr/ADR-0403.md)、[ADR-0370](../../../adr/ADR-0370.md)

## Problem

1. **`/.sage/artifacts/retry` 的 `current-artifact` opaque 候选解析器未接线（`2026-10-18-route-reachability-in-fresh-trial-root.md:245` / `ADR-0403` 遗留）**：
   - [ADR-0403](../../../adr/ADR-0403.md) 补齐了 `artifact` 的 opaque 解析器并让预览失败态（如 `artifact-source-absent`）可达，但 `app-service.ts` 的 `matchCandidate` 对 `candidate.resource === 'current-artifact'` 仍无条件返回 `{ state: 'unavailable' }`。
   - 用户在失败预览面板点击「重试」时，`POST /.sage/artifacts/retry` 恒在 `candidate-match` 阶段被拒，永不到达 `artifactPreview.retry()`。
   - 此外，`artifacts.retry` 不能直接复用 `artifactScope(artifactId)`：观察流可能已将卡片的 `record.version` 推进到新版本，而 `US-035` 要求 `retry` 只重读失败当次记录在 `artifactPreview` 私有 `lastFailed` 上的同一版本（no-version-advance），且必须校验该失败记录的 `matterRef` 与 `workspaceRoot` 仍等于当前新鲜作用域。

2. **待继续队列（`pending-inputs`）跨进程重启的磁盘回读未由重启用例直接证明（`2026-10-18-session-stop-resume-dispatch.md:53`）**：
   - `test/pending-inputs.spec.ts` 原有的 `does not resume anything by itself after a restart` 复用了同一个内存 `store` 实例，未在同一 `pendingDir` 上构造全新的 `createPendingInputs` 实例来证明 `.device-key` 与 `.pending` 密文文件的跨进程读回及 `dispatching` 冻结项的 `dispatchRequestId` 恢复。

## Decision

1. **在 `ArtifactPreview` 暴露只含归属事实的 `failedScope()`，并在 `app-service.ts` 接入 `current-artifact` 合取解析器**：
   - `apps/sage-shell/src/main/artifact-preview.ts` 新增 `failedScope()`：仅当 `state.state === 'failed' && lastFailed !== null` 时返回 `{ artifactId: lastFailed.artifactId, matterRef: lastFailed.matterRef, workspaceRoot: lastFailed.workspaceRoot }`；关闭或重开成功后返回 `undefined`，不暴露路径、文件名、版本或内容。
   - `apps/sage-shell/src/main/index.ts` 将 `currentArtifactScope: () => artifactPreview.failedScope()` 注入 `createSageAppServiceProviders`。
   - `apps/sage-shell/src/main/app-service.ts` 在 `matchCandidate` 中对 `candidate.resource === 'current-artifact'` 校验 `current !== undefined && current.matterRef === scope.matterRef && current.workspaceRoot === scope.trustedWorkspaceRoot`，合取成立时放行 `current-artifact:${current.artifactId}`，否则统一返回 `unavailable`（不区分无失败预览、跨事项或过期工作区根）。
   - `scripts/gates/sage-route-authority.mjs` 将旧的 `current-artifact` 阻塞注释检查替换为四条解析器契约断言与 `main/index.ts` 接线断言，并在 `scripts/gates/sage-route-authority.test.mjs` 新增 4 条突变自测。

2. **补齐 `pending-inputs` 跨重启磁盘回读与 `dispatching` 冻结项对账恢复测试**：
   - `apps/sage-shell/test/pending-inputs.spec.ts` 升级重启用例，在同一 `pendingDir` 上创建全新的 `createPendingInputs` 与 `createSessionChannel` 实例，验证重启后从磁盘密文读回 `paused: true`、`pending` 条目与 `dispatching` 冻结项（含 `dispatchRequestId`），且显式 `resume` 复用原 `dispatchRequestId` 完成重派。

## Alternatives considered

1. **让 `current-artifact` 直接查 `artifacts.recordFor(id)`**：
   - 拒绝。`/.sage/artifacts/retry` 请求体为空且重试对象是 `artifactPreview` 私有的 `lastFailed` 快照；从 `artifacts` 重新查记录不仅缺少独立归属绑定，还会在观察流更新卡片后破坏同版本重试语义。
2. **保持 `current-artifact` 阻塞**：
   - 拒绝。预览失败面板的「重试」按钮是已交付 UI 的核心恢复动作，阻塞会导致点击恒返回 `projection-read-unavailable`。

## Consequences

- `POST /.sage/artifacts/retry` 在存在属于当前事项与可信工作区根的失败预览时可通过 `projection-read` 准入并执行同版本重试；无失败预览、跨事项或工作区根漂移时继续在 `candidate-match` 阶段 fail closed。
- `sage-route-authority` 门禁及 `69/69` 自测锁定 `current-artifact` 解析器的合取契约与 `main/index.ts` 接线。
- `pending-inputs` 的跨进程磁盘密封回读与 `dispatchRequestId` 恢复由自动化测试直接锁定。
