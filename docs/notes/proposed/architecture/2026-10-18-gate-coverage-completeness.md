---
title: 过期门禁的完整覆盖清单——37 个 descriptor 字段的离线可达性
doc_type: architecture
module: sage-shell
topic: gate-coverage-completeness
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# 过期门禁的完整覆盖清单

只读分析。未改 `src/**`、`packaging-sage/**`、`publications/**`。

## 结论（先给数字）

1. descriptor 共 **37 个字段**（含 2 个 schema 字段与 1 个派生的 `runtimeDescriptorDigest`）。
2. **当前**门禁（P1-T32 + P1-T36）离线覆盖 **6 个**：`host.artifactDigest`、`harness.artifactDigest`、`harness.behaviorConfigurationDigest`、`overlayPolicyDigest`、`capabilities`，以及由这些输入派生的 `runtimeDescriptorDigest`。
3. **增量后**的最大离线覆盖是 **36 个**；只剩 **1 个**必须运行时观测：`harness.version`（`projection.harnessVersion`）。36/37 是增量后的上限，不是当前状态；当前是 **6/37**。
4. 该 1 个字段的实际风险很低：Host 报告的 dsh 版本来自已安装的 dsh 包，而包字节变化会先改变 `artifactSetDigest`（已被 P1-T32 覆盖）。它是「观测事实」而非「独立输入」。
5. 达到 36/37 需要一个不再改动行为的重构：把 descriptor body 的组装提取为可复用的纯函数（见第 4 节），而不是在打包脚本里复制 30 行字段逻辑。

## 1. descriptor 字段清单与来源

来源代码：`src/main/runtime-inventory-provider.ts:398-470`。

| # | 字段 | 决定因素 | 离线可算 | 单独变化会使 pair 失效 |
| --- | --- | --- | --- | --- |
| 1 | `schemaVersion` | 常量 | 是 | 否（常量） |
| 2 | `canonicalizationVersion` | 常量 | 是 | 否 |
| 3 | `host.identity` | 常量（`:110`） | 是 | 否 |
| 4 | `host.version` | `SHELL_HOST_PROTOCOL_VERSION`（`protocol.ts:6`、`:112`） | 是 | 是（协议版本变化） |
| 5 | `host.artifactDigest` | `projection.artifactSetDigest`（`:431`） | 是（P1-T32） | 是 |
| 6 | `host.contractDigest` | 协议/fd/frame/chunk 常量（`:162-170`） | 是 | 是 |
| 7 | `host.behaviorConfigurationDigest` | 启动策略常量（`:172-186`） | 是 | 是 |
| 8 | `harness.identity` | 常量（`:113`） | 是 | 否 |
| 9 | `harness.version` | `projection.harnessVersion`（Host live，`:436`） | **否** | 是 |
| 10 | `harness.artifactDigest` | `projection.artifactSetDigest`（`:438`） | 是（P1-T32） | 是 |
| 11 | `harness.contractDigest` | Harness 启动契约常量（`:197-...`） | 是 | 是 |
| 12 | `harness.behaviorConfigurationDigest` | `overlayPolicyDigest`（`:440`） | 是（P1-T36） | 是 |
| 13 | `provider.identity` | PMAP 静态证据（`:405`） | 是 | 是 |
| 14 | `provider.version` | PMAP 静态 | 是 | 是 |
| 15 | `provider.artifactDigest` | PMAP 静态 | 是 | 是 |
| 16 | `provider.contractDigest` | PMAP 静态 | 是 | 是 |
| 17 | `provider.behaviorConfigurationDigest` | PMAP 静态 | 是 | 是 |
| 18 | `model.identity` | PMAP 静态（`:441`） | 是 | 是 |
| 19 | `model.version` | 同 provider（`:444`） | 是 | 是 |
| 20 | `model.artifactDigest` | 同 provider（`:445`） | 是 | 是 |
| 21 | `model.contractDigest` | 同 provider（`:446`） | 是 | 是 |
| 22 | `model.behaviorConfigurationDigest` | PMAP 静态（`:447`） | 是 | 是 |
| 23 | `agent.identity` | PMAP 静态（`:451`） | 是 | 是 |
| 24 | `agent.version` | PMAP 静态（`:453`） | 是 | 是 |
| 25 | `agent.artifactDigest` | PMAP 静态（`:454`） | 是 | 是 |
| 26 | `agent.contractDigest` | PMAP 静态（`:455`） | 是 | 是 |
| 27 | `agent.behaviorConfigurationDigest` | `presetBehaviorConfigurationDigest`（`:456`，来自 preset rows + defaultPresetId） | 是 | 是 |
| 28 | `preset.identity` | 常量（`:114`） | 是 | 否 |
| 29 | `preset.version` | `presetsManifest.version`（profile 文件，`:286-296`） | 是 | 是 |
| 30 | `preset.artifactDigest` | preset rows（`:458-460`） | 是 | 是 |
| 31 | `preset.contractDigest` | `presetsManifest.exportsCanonical`（`:461`） | 是 | 是 |
| 32 | `preset.behaviorConfigurationDigest` | `presetBehaviorConfigurationDigest`（`:462`） | 是 | 是 |
| 33 | `capabilities` | registry 发布物 + 观测时刻过滤（`:337-346`、`:630`） | 是（锚定 fixture `observedAt`，P1-T36） | 是 |
| 34 | `protocolContractDigest` | 常量（同 #6） | 是 | 是 |
| 35 | `launchPolicyDigest` | 常量（同 #7） | 是 | 是 |
| 36 | `overlayPolicyDigest` | `ROOT_CONFIG_CONTENT` + overlay 字节 + local patch（`:188-195`） | 是（P1-T36） | 是 |
| 37 | `runtimeDescriptorDigest` | 由 #1-#36 派生（`:469`） | 是，若输入均可算；#9 除外 | 是 |

## 2. 三类归组

### 能离线检测（当前已覆盖，6 个）

`host.artifactDigest`、`harness.artifactDigest`、`harness.behaviorConfigurationDigest`、`overlayPolicyDigest`、`capabilities`、`runtimeDescriptorDigest`（派生）。

### 能离线检测（增量可达，30 个）

1. 常量类（11 个）：#1、#2、#3、#4、#6、#7、#8、#11、#28、#34、#35。
2. PMAP 静态类（17 个）：#13-#27（provider/model/agent 共 15 个）+ #30、#32（preset 的 artifact / behavior 来自 preset rows）。`collectPmapEvidence` 已导出（`runtime-inventory-pmap.ts:595`），观察范围就是 `materialized-static`（`:16`），输入是 `profileDir` + fs ports + 一个时刻。
3. 预设清单（2 个）：#29、#31，来自 profile 内文件（`:286-296`）。
4. 校验：11 + 17 + 2 = 30；当前 6 + 增量 30 = 最大离线 36；剩余 1（#9）必须运行时；36 + 1 = 37。

### 只能运行时检测（1 个）

- #9 `harness.version`：来自 Host live projection（`runtime-inventory-provider.ts:436`、`runtime-inventory.ts:228/310`）。
- 实际耦合：它的来源是 Host 报告的已安装 dsh 版本；dsh 包字节变化会先改变 `artifactSetDigest`（#5/#10），从而被 P1-T32 抓住。它单独变化而包字节不变的情形只可能是 Host 误报。

### 检测不到

- descriptor 字段层面没有「检测不到」的项；只有时间窗语义的漏报（P1-T36 已写：条目在 fixture 时刻之后生效/过期）。

## 3. 离线增量的最少实现

目标：不在打包脚本里复制字段逻辑，保持「一份事实一个家」。

1. 从 `runtime-inventory-provider.ts` 提取一个纯函数
   `computeDescriptorBody(input)`：输入为 `{ rows, presetsManifest, capabilities, overlayBytes, localPatchBytes, artifactSetDigest, harnessVersion }`，输出现有 `descriptorBody`。provider 与门禁共用。
2. 门禁侧：
   - `rows = await collectPmapEvidence({ profileDir, fs, now: () => recorded.evidence.observedAt })`；
   - `presetsManifest` 读 profile 内文件；
   - `capabilities` 用 `buildCapabilityDescriptors(parsed, recorded.evidence.observedAt)`；
   - `overlayBytes/localPatchBytes` 同 P1-T36；
   - `artifactSetDigest = materialized.artifactSetDigest`；
   - `harnessVersion` 用 `recorded.descriptor.harness.version`（唯一运行时锚点）或从已安装 dsh 包读取（非权威，见第 4 节）。
3. 比较 36 个字段（#9 用 fixture 值锚定）→ 若全部相等，pair 的 descriptor 输入在当前装配下未变。
4. 同时可离线重算 target semantic：`computeTargetSemanticFromRequirement(requirement, descriptorBody)` 与 shipped matrix 的 rule 比较；requirement 发布物是仓内文件。

## 4. 关于 #9 的严格性

1. 严格计数：36/37 离线，1 个运行时。
2. 若接受「已安装 dsh 包的 `package.json.version` 等于 Host 报告的 `harnessVersion`」，可到 37/37；但当前代码没有把这两者绑定，属于假设，不建议写进门禁的硬判据。
3. 实践上 #9 的残余风险由 #5/#10 覆盖：包版本变化必然伴随安装字节变化。

## 5. 汇总数字

| 类别 | 字段数 |
| --- | --- |
| 当前离线覆盖（P1-T32 + P1-T36） | 6 |
| 增量可达（常量 + PMAP + 预设清单） | 30 |
| 最大离线覆盖 | 36 / 37 |
| 必须运行时 | 1（`harness.version`） |
| 检测不到 | 0（仅有时间窗漏报） |

## 6. 引用

1. descriptor body：`src/main/runtime-inventory-provider.ts:398-470`。
2. PMAP 静态范围：`src/main/runtime-inventory-pmap.ts:1-16`；入口：`:595`。
3. 预设清单：`runtime-inventory-provider.ts:286-296`。
4. overlay 摘要：`:188-195`。
5. capability 过滤：`:337-346`、`:630`。
6. artifact set：`src/profile/runtime-artifact-attestation.ts:632-665`。
7. fixture：`test/support/reobs-runtime-inventory.json`。

## 订正（2026-10-18）

本 Note 原结论写「最大离线覆盖 36/37，仅 `harness.version` 需运行时」。该数字错误。

- 实际最大离线覆盖是 **34/37**；必须运行时的是 **3** 个：`harness.version`、`agent.behaviorConfigurationDigest`、`preset.behaviorConfigurationDigest`。
- 原因：`defaultPresetId` 来自 Host live runtime-effective 观测（`runtime-inventory-provider.ts:637-667`），不是静态值；它进入 `presetBehaviorConfigurationDigest`（`:420-423`），后者同时用于 `agent.behaviorConfigurationDigest`（`:455`）与 `preset.behaviorConfigurationDigest`（`:464`）。
- 发现来源：P1-T40 的提取规格（`2026-10-18-compute-descriptor-body-extraction.md`）。
- 原文保留，便于读者看到订正前后的差异。订正后的分组：常量 11 + PMAP 静态 15 + 预设清单 2 = 增量 28；当前 6 + 28 = 34。
- **落地状态（2026-10-29）**：34/37 离线字段比对（`compareDescriptorStaticFace`）与 target semantic 整对 pair 比对（`compareShippedMatrixPairs`）已由 [ADR-0425](../../../adr/ADR-0425.md) 落地。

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
