---
title: 门禁覆盖的分阶段实施计划——从 6/37 到 36/37
doc_type: architecture
module: sage-shell
topic: gate-coverage-phasing
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# 门禁覆盖的分阶段实施计划

只读设计。未改 `src/**`、`packaging-sage/**`。

## 结论（先给判断）

1. 当前覆盖 **6/37**；增量上限 **36/37**；唯一运行时字段 `harness.version`。
2. 字段分组（已校正算术）：常量 **11** + PMAP 静态 **17** + 预设清单 **2** = 增量 **30**。
3. **阶段一（只覆盖常量）不应单独上线**：它只拦截协议/启动常量的变化，真实过期的主因（装配、overlay、registry、PMAP）它一个都不覆盖。它的价值是「为阶段二提取纯函数」，不是独立门禁。
4. 第一个有实际价值的交付是**阶段一 + 阶段二**：覆盖 34/37（当前 6 + 常量 11 + PMAP 17）。再叠加阶段三到 36/37。
5. `computeDescriptorBody(input)` 是纯函数；提取难度低—中，主要风险是保持 provider 输出逐字节不变，由现有 provider 测试与 golden fixture 验证。

## 1. 阶段划分

### 阶段一：常量类（11 个字段）

字段：#1 schemaVersion、#2 canonicalizationVersion、#3 host.identity、#4 host.version、#6 host.contractDigest、#7 host.behaviorConfigurationDigest、#8 harness.identity、#11 harness.contractDigest、#28 preset.identity、#34 protocolContractDigest、#35 launchPolicyDigest。

改哪些文件：

1. `src/main/runtime-inventory-provider.ts`：导出常量 `HOST_IDENTITY`、`HOST_VERSION`、`HARNESS_IDENTITY`、`PRESET_SET_IDENTITY`（`:110-114`）与 `computeProtocolContractDigest`（`:162-170`）、`computeLaunchPolicyDigest`（`:172-186`）、`computeHarnessContractDigest`（`:197-...`）；或导出一个 `computeConstantFace()` 返回这 11 个字段。
2. `packaging-sage/scripts/produce-inputs.mjs`：与 fixture 对应字段比较。

验证方式：单测断言 `computeConstantFace()` 与 fixture 的对应字段相等；`produce-inputs` 干跑。

失败红：`DESCRIPTOR CONSTANTS STALE: <field>=<computed> recorded=<recorded>`。

新依赖：无。

能否独立上线：技术上可以，但**没有实际价值**（见第 4 节）。

### 阶段二：PMAP 静态类（17 个字段）

字段：#13-#27（provider/model/agent 各 5 个）+ #30 preset.artifactDigest、#32 preset.behaviorConfigurationDigest。

改哪些文件：

1. `src/main/runtime-inventory-provider.ts`：把 descriptor body 的组装（`:398-470`）提取为纯函数 `computeDescriptorBody(input)`；provider 与门禁共用。
2. `src/main/runtime-inventory-pmap.ts`：`collectPmapEvidence` 已导出（`:595`），无需改动。
3. `packaging-sage/scripts/produce-inputs.mjs`：用 `collectPmapEvidence({ profileDir, fs, now: () => recorded.evidence.observedAt })` + 预设清单 + 常量，组装 body，比较 17 个 PMAP 字段（以及阶段一的 11 个常量）。

验证方式：

1. 单测：对同一 materialized fixture 调用 `computeDescriptorBody`，输出必须与 provider 在相同输入下的 body 逐字段相等。
2. `produce-inputs` 干跑。

失败红：`PMAP STALE: <field>=<computed> recorded=<recorded>`。

新依赖：无（`collectPmapEvidence`、fs 读取、现有 helper）。

### 阶段三：预设清单与 target semantic（2 个字段 + 整个 target half）

字段：#29 preset.version、#31 preset.contractDigest；同时离线重算 target semantic 并与 shipped matrix 的 rule 比较。

改哪些文件：

1. `packaging-sage/scripts/produce-inputs.mjs`：读 preset 清单（`PRESETS_MANIFEST_RELATIVE`，`runtime-inventory-provider.ts:286-296`）；用 `loadSessionPromptRequirementBundle` + `computeTargetSemanticFromRequirement` 重算 target semantic，与 `publications/session-prompt.compatibility-matrix-bundle.json` 的 `rule:sage-session-prompt-v1`（及另外三条）比较。
2. 不需要新的 src 改动；相关函数已导出（`computeTargetSemanticFromRequirement` 在 `target-requirement-candidate.ts:185`，publisher 已在用）。

验证方式：干跑 + 单测；失败红：`PRESET MANIFEST STALE` / `TARGET SEMANTIC STALE`。

新依赖：无。

## 2. 阶段与计数的对应

| 阶段 | 新增字段 | 累计离线覆盖（从 6 起） |
| --- | --- | --- |
| 当前（P1-T32 + P1-T36） | 6 | 6/37 |
| 阶段一（常量） | 11 | 17/37 |
| 阶段二（PMAP） | 17 | 34/37 |
| 阶段三（预设清单 + target semantic） | 2 | 36/37 |
| 必须运行时 | 1 (`harness.version`) | 36/37 上限 |

注：阶段三的 target semantic 重算不再增加 descriptor 字段计数，但把比较从「字段相等」提升到「整对 pair 相等」，是完成度的关键一步。

## 3. `computeDescriptorBody(input)` 的提取难度

1. 纯函数：`assembleInventory`（`:398-470`）中的 descriptor body 组装只做字段读取、摘要计算与常量拼接；无 I/O、无时间读取、无副作用。
2. 输入：`rows`（PMAP 静态）、`presetsManifest`（profile 文件）、`capabilities`（registry + observedAt）、`overlayBytes`/`localPatchBytes`（profile/root 文件）、`artifactSetDigest`、`harnessVersion`。
3. 外部依赖：全部由调用方注入；provider 侧来自 live projection（`artifactSetDigest`、`harnessVersion`、`observedAt`）与文件端口（PMAP/presets/registry/overlay）。没有隐藏状态。
4. 难点：保持 provider 输出逐字节不变。现有 `session-prompt-*` 与 `runtime-inventory-*` 测试覆盖了 body 的字段与 digest；提取后先跑这些测试，再加门禁用例。
5. 结论：低—中难度；不建议在打包脚本里复制字段逻辑（会成为第二个事实源）。

## 4. 阶段一能否单独上线

**不建议。**

1. 阶段一覆盖的 11 个字段是常量或常量派生（协议版本、启动策略、身份串）。这些值的变化频率极低，且通常伴随代码评审与协议版本升级。
2. 真实过期的主因——装配字节、overlay、registry、PMAP——阶段一一个都不覆盖。只上线阶段一，门禁在该红的时候仍然是绿的，会给「门禁已存在」的假安全感。
3. 阶段一的唯一价值是把常量与摘要函数导出，为阶段二提取 `computeDescriptorBody` 铺路；它应作为阶段二的一部分交付。
4. 判断：**一次做到 34/37（阶段一+二）才有实际拦截价值；阶段三再把完成度推到 36/37**。不是「一次做到 36 才有意义」，也不是「分阶段总是好的」。

## 5. 排序与取舍

1. **第一交付**：阶段一 + 阶段二（34/37）。理由：PMAP 17 个字段是当前最大的未覆盖输入组，且 `collectPmapEvidence` 已经是静态导出的；常量导出是它的必要前置。
2. **第二交付**：阶段三（36/37）。理由：补上预设清单两个字段，并把比较提升为整对 pair；独立可验证。
3. **不做**：把 `harness.version` 强行做成离线判据。它的来源与安装字节耦合；单独变化只可能是 Host 误报，不值得引入运行时代价。
4. **前提**：所有阶段都依赖 P1-T32 的插入点（`produce-inputs.mjs:497` 之后）与 ADR-0326 的重发布程序；先完成当前装配的重发布（否则门禁上线即红，见风险 Note）。

## 6. 引用

1. 字段与计数：`docs/notes/proposed/architecture/2026-10-18-gate-coverage-completeness.md`。
2. descriptor body：`src/main/runtime-inventory-provider.ts:398-470`。
3. 常量与摘要函数：`:110-114`、`:162-170`、`:172-186`、`:197-...`。
4. PMAP：`src/main/runtime-inventory-pmap.ts:16`、`:595`；调用：`runtime-inventory-provider.ts:586-596`。
5. 预设清单：`runtime-inventory-provider.ts:286-296`。
6. target semantic：`src/main/target-requirement-candidate.ts:185`。
7. 插入点：`packaging-sage/scripts/produce-inputs.mjs:497` 之后。

## 订正（2026-10-18）

本 Note 原计划把离线覆盖推进到 36/37。该数字错误。

- 实际上限是 **34/37**；必须运行时的是 **3** 个：`harness.version`、`agent.behaviorConfigurationDigest`、`preset.behaviorConfigurationDigest`。
- 阶段二实际覆盖 **15** 个 PMAP 静态字段（provider 5 + model 5 + agent 4 + preset.artifactDigest 1），不是 17；阶段三 2 个预设清单字段；累计 6 + 11 + 15 + 2 = 34。
- 原因：`defaultPresetId` 来自 Host live runtime-effective 观测（`runtime-inventory-provider.ts:637-667`），不是静态值；两个 `behaviorConfigurationDigest` 依赖它。
- 发现来源：P1-T40 的提取规格（`2026-10-18-compute-descriptor-body-extraction.md`）。
- 原文保留，便于读者看到订正前后的差异。第一交付的判据不变（阶段一+二仍有实际拦截价值），只是目标数字改为 32/37，最终 34/37。
- **落地状态（2026-10-29）**：阶段一（常量 11）、阶段二（PMAP 静态 15）与阶段三（预设清单 2 + target semantic pair 核验）已由 [ADR-0419](../../../adr/ADR-0419.md)、[ADR-0420](../../../adr/ADR-0420.md) 与 [ADR-0425](../../../adr/ADR-0425.md) 全量落地于 `apps/sage-shell/src/profile/artifact-set-recording.ts` 与 `packaging-sage/scripts/produce-inputs.mjs`。

<!-- sage-facts
descriptor.fields = 37
composed.packages = 0
matrix.rules = 4
hook.violations = 0
gate.coverage.current = 6
gate.coverage.increment = 28
gate.coverage.max = 34
gate.coverage.runtime = 3
-->
