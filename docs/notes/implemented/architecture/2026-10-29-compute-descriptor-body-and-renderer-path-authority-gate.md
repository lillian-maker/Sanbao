---
title: computeDescriptorBody 纯函数提取（P1-T40）与渲染器 workspaceRoot 路径权威门禁（P1-T31）
doc_type: architecture
module: sage-shell
topic: compute-descriptor-body-and-renderer-path-authority-gate
status: stable
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# `computeDescriptorBody` 纯函数提取（P1-T40）与渲染器 `workspaceRoot` 路径权威门禁（P1-T31）

对应决策：[ADR-0419](../../../adr/ADR-0419.md)。

## Problem

1. **[P1-T40](../../proposed/architecture/2026-10-18-compute-descriptor-body-extraction.md) 登记的提取任务：`runtime-inventory-provider.ts` 的 `descriptorBody` 组装内联在 `assembleInventory` 内**（`apps/sage-shell/src/main/runtime-inventory-provider.ts:390-473`）：
   - `assembleInventory` 同时承担 `RuntimeDescriptorV2` 与 `RuntimeInventoryEvidenceV2` 两部分的组装，离线门禁与重发布预检无法直接调用同一纯函数复算 34/37 个离线字段，若在脚本侧复制字段逻辑会制造第二个事实源（P-07）。
2. **[P1-T31](../../proposed/architecture/2026-10-18-renderer-path-authority-gate.md) 登记的门禁任务：`route-skeleton.ts` 的 `workspaceRoot` 解析面与下游 `cwd` 来源缺少静态分母门禁**（`scripts/gates/sage-route-authority.mjs`）：
   - `route-skeleton.ts` 中解析请求体 `workspaceRoot` 的函数集合（8 个解析函数）未在 `sage-route-authority` 中冻结，新增解析函数或在 `parseSessionControlRequest` 的 `/stop`、`/queue`、`/pending` 分支引入 `workspaceRoot` 不会触发门禁报警。
   - [ADR-0418](../../../adr/ADR-0418.md) 在 `main/index.ts` 与 `session-prompt-dispatch.ts` 收敛了 `trustedDefaultWorkspaceRoot(matterRef)` 与 `queueItemUpdate(request, context.matterRef)`，但 `sage-route-authority` 尚未将其纳入带反向突变自测的常驻门禁。

## Decision

1. **D1 · 从 `runtime-inventory-provider.ts` 提取并导出纯函数 `computeDescriptorBody(input: RuntimeDescriptorBodyInput): RuntimeDescriptorBodyV2`（闭合 P1-T40）**：
   - 8 个必填字段（`rows`、`presetsManifest`、`capabilities`、`overlayBytes`、`localPatchBytes`、`artifactSetDigest`、`harnessVersion`、`defaultPresetId`）全部由调用方显式传入，无默认值、无 I/O、无时钟或 Host 调用。
   - `assembleInventory` 直接调用 `computeDescriptorBody(...)`，保持输出键序、键名与 `runtimeDescriptorDigest` 逐字节不变，并在 `test/runtime-inventory-provider.spec.ts` 新增与 `provider.read()` 逐字节对账单测。
2. **D2 · 在 `sage-route-authority` 落地两层渲染器路径权威门禁与突变自测（闭合 P1-T31 并加固 [ADR-0418](../../../adr/ADR-0418.md)）**：
   - 第一层（解析面分母冻结）：扫描 `route-skeleton.ts` 全部 `parse*` 函数（剥离注释后），断言含 `workspaceRoot` 的函数集合精确等于 `EXPECTED_WORKSPACE_ROOT_PARSERS`（8 项），且 `parseSessionControlRequest` 仅在 `/resume` 分支解析 `workspaceRoot`。
   - 第二层（`cwd` 来源与上下文传递）：断言 `composition.ts` 的 `sendSessionPrompt`、`uploadAttachment`、`sessionEditsResend`、`submitCorrection` 不向 provider 透传 `request.workspaceRoot`；断言 `main/app-service.ts` 与 `session-prompt-dispatch.ts` 从 `matterLinks` 解析 `readWorkspaceRoot` 并向 `queueItemUpdate` 传递 `context.matterRef`；断言 `main/index.ts` 通过 `trustedDefaultWorkspaceRoot` 解析会话工作区根且不在 `queueItemUpdate` 中调用 `scopedMatterRef()`。
   - 在 `scripts/gates/sage-route-authority.test.mjs` 新增 5 项反向突变自测（新增未登记解析函数、`/stop` 分支解析 `workspaceRoot`、`sessionEditsResend` 透传 `workspaceRoot`、`queueItemUpdate` 回退 `scopedMatterRef()`、`main/index.ts` 转发 `request.workspaceRoot`），逐一验证判红。

## Alternatives considered

- **在离线脚本中复制一份 `descriptorBody` 构造逻辑**：否决。违反单一事实源（P-07），一旦组件字段变化就会与 `runtime-inventory-provider.ts` 漂移。
- **仅靠 `test/app-service-wiring.spec.ts` 守卫 `trustedDefaultWorkspaceRoot` 而不进 `sage-route-authority`**：否决。`sage-route-authority` 是路由与权限边界的唯一门禁家，且要求配对 `sage-route-authority-selftest` 反向突变验证。

## Consequences

- `computeDescriptorBody` 成为 `RuntimeDescriptorBodyV2` 的唯一纯函数构造入口（`test/runtime-inventory-provider.spec.ts` 14/14 通过，`check-note-facts.mjs` 0 mismatch）。
- `sage-route-authority.test.mjs` 67/67 通过，P1-T31 与 P1-T40 闭合。
