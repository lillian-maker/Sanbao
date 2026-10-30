---
title: 装配过期门禁 34/37 离线字段覆盖与 Target Semantic 整对 Pair 核验
doc_type: note
lifecycle: implemented
class: architecture
status: implemented
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# 装配过期门禁 34/37 离线字段覆盖与 Target Semantic 整对 Pair 核验

- 关联决策：[ADR-0425](../../../adr/ADR-0425.md)、[ADR-0420](../../../adr/ADR-0420.md)、[ADR-0419](../../../adr/ADR-0419.md)、[ADR-0391](../../../adr/ADR-0391.md)

## Problem

1. **`docs/notes/proposed/architecture/2026-10-18-gate-coverage-phasing.md` 规划的阶段一（常量 11 字段）、阶段二（PMAP 静态 15 字段）与阶段三（预设清单 2 字段 + target semantic 整对 pair 核验）尚未在 `artifact-set-recording.ts` 与 `produce-inputs.mjs` 完整闭合**：
   - [ADR-0419](../../../adr/ADR-0419.md) 提取了纯函数 `computeDescriptorBody`，[ADR-0420](../../../adr/ADR-0420.md) 落地了 `overlayPolicyDigest` 与 `capabilities` 对账（共 6/37 字段），但其余 28 个可离线计算的 descriptor 字段（11 个常量、15 个 PMAP 静态字段、2 个预设清单字段）以及 `session-prompt.requirement-snapshot.json` × `session-prompt.compatibility-matrix-bundle.json` 的 target semantic 整对 pair 尚未接入离线门禁。
2. **`runtime-inventory-provider.ts` 的 `readPresetsManifest` 与常量面未导出**：
   - 打包脚本若自行复制 `PRESETS_MANIFEST_RELATIVE` 解析或常量拼接，会形成第二套事实源（P-07）。

## Decision

1. **在 `runtime-inventory-provider.ts` 导出 `computeConstantFace()` 与 `readPresetsManifest()`**：
   - `computeConstantFace()` 集中导出 11 个常量面字段（`schemaVersion`、`canonicalizationVersion`、`hostIdentity`、`hostVersion`、`hostContractDigest`、`hostBehaviorConfigurationDigest`、`harnessIdentity`、`harnessContractDigest`、`presetIdentity`、`protocolContractDigest`、`launchPolicyDigest`）。
   - `readPresetsManifest(readFileBytes, profileDir)` 复用生产同一份预设清单读取与校验逻辑。
2. **在 `artifact-set-recording.ts` 实现 `compareDescriptorStaticFace`（34/37 字段）与 `compareShippedMatrixPairs`**：
   - `compareDescriptorStaticFace(computed, recorded)` 逐字段核对 11 个常量字段（失配报 `DESCRIPTOR CONSTANTS STALE`）、15 个 PMAP 静态字段（失配报 `PMAP STALE`）、2 个预设清单字段（失配报 `PRESET MANIFEST STALE`）以及 6 个装配/overlay/capability 字段，跳过 3 个仅运行时可达字段（`harness.version`、`agent.behaviorConfigurationDigest`、`preset.behaviorConfigurationDigest`）。
   - `compareShippedMatrixPairs` 对 `session-prompt.requirement-snapshot.json` 的全部条目重算 `computeTargetSemanticFromRequirement(entry, descriptor)`，核验 `session-prompt.compatibility-matrix-bundle.json` 中存在 `outcome === 'equivalent'` 且 `(targetSemanticDigest, runtimeDescriptorDigest)` 精确匹配的规则（失配报 `TARGET SEMANTIC STALE`）。
3. **接入 `packaging-sage/scripts/produce-inputs.mjs` 与常驻单测**：
   - `produce-inputs.mjs` 在物化 profile 上执行 `collectPmapEvidence`、`readPresetsManifest`、`computeDescriptorBody`、`compareDescriptorStaticFace` 与 `compareShippedMatrixPairs`。
   - `test/runtime-inventory-provider.spec.ts` 与 `test/artifact-set-recording.spec.ts` 新增对 34/37 字段、三类漂移报错、3 个运行时字段豁免及真实发布物 4 条规则整对匹配的核验。

## Alternatives considered

1. **只上线阶段一（常量 11 字段）**：
   - 拒绝。常量变化极少，不覆盖 PMAP 静态层与预设清单会造成门禁已覆盖的假安全感。
2. **在 `produce-inputs.mjs` 内复制 descriptor 字段组装逻辑**：
   - 拒绝。违反单一事实源原则（P-07），必须复用 `computeDescriptorBody`。

## Consequences

- 离线门禁覆盖率从 `6/37` 提升至理论上限 `34/37`，并将比对从单边 descriptor 提升为 `targetSemanticDigest × runtimeDescriptorDigest` 整对 pair 校验。
- `test/runtime-inventory-provider.spec.ts` 在每次 `pnpm run gate` 中执行 `computeConstantFace`、`compareDescriptorStaticFace` 与 `compareShippedMatrixPairs` 断言。
