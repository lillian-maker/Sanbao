---
title: 装配过期门禁扩展——overlay 与 capability face 离线对账（P1-T36 / P1-T38）
doc_type: architecture
module: sage-shell
topic: overlay-and-capability-face-staleness-gate
status: stable
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# 装配过期门禁扩展：`overlay` 与 `capability` 面离线对账（P1-T36 / P1-T38）

对应决策：[ADR-0420](../../../adr/ADR-0420.md)。

## Problem

1. **[P1-T36](../../proposed/architecture/2026-10-18-gate-overlay-and-capability-increment.md) 登记的增量门禁未落地**：
   - `artifact-set-recording.ts` 与 `packaging-sage/scripts/produce-inputs.mjs` 仅比对 `artifactSetDigest`（对应 `host.artifactDigest` 与 `harness.artifactDigest`）。
   - `sage-host/shell.cordis.patch.yml`（overlay）位于 `artifactSetDigest` 扫描范围（`node_modules` + 根 `package.json` + `pnpm-lock.yaml`）之外，而它直接决定 `descriptor.overlayPolicyDigest`（`harness.behaviorConfigurationDigest`）与 target semantic half；`publications/session-prompt.capability-registry.json` 则决定 `descriptor.capabilities`。两者任一变化而未按 [ADR-0326](../../../adr/ADR-0326.md) 重发布时，`produce-inputs` 原先不会拦截，出货后会在 `POST /.sage/session/send` 触发 `matrix-pair-not-found`。
2. **[P1-T38](../../proposed/architecture/2026-10-18-gate-coverage-phasing.md) 阶段一的静态契约摘要未在测试中对钉录制快照**：
   - `computeProtocolContractDigest`、`computeLaunchPolicyDigest`、`computeOverlayPolicyDigest`、`computeHarnessContractDigest` 与 `buildCapabilityDescriptors` 在 `runtime-inventory-provider.ts` 中未导出，离线门禁与单测无法复用同一函数验证其与 `test/support/reobs-runtime-inventory.json` 一致。

## Decision

1. **D1 · 从 `runtime-inventory-provider.ts` 导出静态契约摘要与能力面派生纯函数**：
   - 导出 `computeProtocolContractDigest`、`computeLaunchPolicyDigest`、`computeOverlayPolicyDigest`、`computeHarnessContractDigest` 与 `buildCapabilityDescriptors`。
2. **D2 · 在 `artifact-set-recording.ts` 与 `produce-inputs.mjs` 落地 `overlayPolicyDigest` 与 `capabilities` 离线对账（闭合 P1-T36）**：
   - `artifact-set-recording.ts` 新增 `readRecordedOverlayAndCapabilityFacts` 与 `compareOverlayAndCapabilityFacts`：从 `test/support/reobs-runtime-inventory.json` 读取 `descriptor.overlayPolicyDigest`、`descriptor.capabilities` 与 `evidence.observedAt`，任一缺失或格式非法返回 `undefined`；比对不符时分别返回具名 `OVERLAY STALE:` 或 `CAPABILITY STALE:` 指引。
   - `packaging-sage/scripts/produce-inputs.mjs` 在 `compareArtifactSetDigest` 通过后立即复算物化根的 `overlayPolicyDigest` 与录制时刻 `observedAt` 下的 `capabilities`，不一致则抛错中止打包。
   - `test/artifact-set-recording.spec.ts` 新增对真实仓库 `reobs-runtime-inventory.json`、`config/shell.cordis.patch.yml`、`publications/session-prompt.capability-registry.json` 及三项静态契约摘要的离线对账与反向漂移断言。

## Alternatives considered

- **用当前墙钟时间代替 `recorded.evidence.observedAt` 计算 `capabilities`**：否决。按 [P1-T36](../../proposed/architecture/2026-10-18-gate-overlay-and-capability-increment.md) 第 4 节分析，录制快照的 `descriptor.capabilities` 绑定在录制时刻 `evidence.observedAt`，锚定该时刻才能无误报地检验发布物内容是否漂移。
- **在 `produce-inputs.mjs` 内手写 SHA-256 公式计算 `overlayPolicyDigest`**：否决。违反单一事实源（P-07），直接复用 `runtime-inventory-provider.ts` 导出的 `computeOverlayPolicyDigest` 才能保证与运行时一致。

## Consequences

- `produce-inputs.mjs` 与 `test/artifact-set-recording.spec.ts` 同步覆盖 `artifactSetDigest`、`overlayPolicyDigest`、`capabilities` 与三项静态契约摘要（`test/artifact-set-recording.spec.ts` 7/7 通过）。
