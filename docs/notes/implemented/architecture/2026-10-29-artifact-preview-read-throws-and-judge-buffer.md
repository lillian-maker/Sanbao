---
title: 产物预览全调用点异常归一化与设计判者 64MiB 缓冲及超时可达性收口
doc_type: architecture
module: sage-shell
topic: artifact-preview-read-throws-and-judge-buffer
status: stable
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# 产物预览全调用点异常归一化与设计判者 64MiB 缓冲及超时可达性收口

对应决策：[ADR-0414](../../../adr/ADR-0414.md)。

## Problem

1. **[ADR-0403](../../../adr/ADR-0403.md) D2 遗漏了 `artifact-preview.ts` 中两处 `workspaceFiles/read` 调用点**：
   - `ADR-0403` D2 声称「`artifact-preview.ts` 增 `callAnswer()` 包住 `callBridge`，四处调用点改走它」，但 `openRecord` 实际有 **6 处** `deps.callBridge` 调用：前 4 处（`stat`、`image`、`pdf`、`html`）改走了 `callAnswer()`，而后 2 处（`:237` 的 `csv` 分支与 `:257` 的 `text/markdown/code` 分支）仍直接调用 `asAnswer(await deps.callBridge('workspaceFiles/read', ...))`。
   - 在生产环境中，`host.bridgeCall` 以抛出 `BridgeCallError`（如 `bridge-file-too-large`、`bridge-file-not-text`）表达拒绝，因此 `csv` 与 `text` 产物在读取阶段遇到超限或非文本时仍会抛出未捕获异常并被路由压成泛化的 `artifact-open-failed`，使 `:243` 与 `:260-262` 的 `artifact-too-large` / `artifact-not-text` 分支在生产中不可达。
   - 同时 `ADR-0403` 登记的 `image`/`pdf`/`html`/`csv` 读取期 `artifact-version-changed` 尚未被单测覆盖。
2. **[ADR-0395](../../../adr/ADR-0395.md) 登记的设计判者 `realRun` 两处遗留缺陷**（`scripts/design-loop/verify_ticket.mjs:382-397`）：
   - `spawnSync` 未设置 `maxBuffer`，沿用 Node 默认 `1 MiB` 上限；全量测试或门禁输出超过 `1 MiB` 时触发 `ENOBUFS` 并直接抛错，整份判据报表消失。
   - `realRun` 在 `if (result.error !== undefined) throw ...` 之后才写 `timedOut: result.error?.code === 'ETIMEDOUT'`，导致 `ETIMEDOUT` 在到达返回语句前就已被当作仪器故障抛出，`:395` 的 `timedOut` 与 `mutationProbeVerdict` 的超时分支在真实运行中永不可达（P-04「写了但从没跑到」）。

## Decision

1. **D1 · `artifact-preview.ts` 的全部 6 处 `callBridge` 调用统一走 `callAnswer()`**：
   - 将 `:237`（`csv` 的 `workspaceFiles/read`）与 `:257`（`text` 的 `workspaceFiles/read`）改为 `await callAnswer(() => deps.callBridge(...))`。
   - 在 `test/artifact-preview.spec.ts` 新增 `workspaceFiles/read` 抛出 `BridgeCallError`（`bridge-file-too-large` → `artifact-too-large`、`bridge-file-not-text` → `artifact-not-text`）以及 `image`/`pdf`/`html`/`csv` 四种类型在读取阶段版本漂移返回 `artifact-version-changed` 的单测。
2. **D2 · `verify_ticket.mjs` 的 `realRun` 显式设置 `JUDGE_MAX_BUFFER_BYTES = 64 MiB`，且 `ETIMEDOUT` 不抛错而作为 `timedOut: true` 返回**：
   - 导出 `JUDGE_MAX_BUFFER_BYTES = 64 * 1024 * 1024` 与可注入 `spawn` 的 `realRun`。
   - `result.error?.code === 'ETIMEDOUT'` 时正常返回 `{ code: result.status ?? 2, out, signal, timedOut: true }`，仅对非 `ETIMEDOUT` 的 `result.error`（如 `ENOENT`）抛仪器错误。
   - 在 `scripts/design-loop/verify_ticket.test.mjs` 新增对 `realRun` 的 `maxBuffer`、`ETIMEDOUT` 与 `ENOENT` 三态单测（48 → 49 条）。

## Alternatives considered

- **在 `callBridge` 自身把抛出改为返回 `{ ok: false }`**：否决，与 ADR-0403 D2 一致——其他消费方依赖 `callBridge` 抛出语义，归一化应保持在 `artifact-preview.ts` 内部，但必须覆盖该模块的全部 6 个调用点而非仅前 4 个。
- **保留 `realRun` 不测**：否决，正是因为 `realRun` 未被单测覆盖，才让 `if (result.error !== undefined) throw` 把下一行的 `timedOut: result.error?.code === 'ETIMEDOUT'` 变成死代码。

## Consequences

- `artifact-preview.ts` 的 `csv` 与 `text` 分支在真实 Bridge 抛出拒绝时能正确进入具名失败态（`artifact-too-large` / `artifact-not-text`）。
- `verify_ticket.mjs` 闭合 `ADR-0395` 的 `maxBuffer` 缺口与 `ETIMEDOUT` 死代码分支。
