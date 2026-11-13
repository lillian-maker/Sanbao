---
title: computeDescriptorBody 提取规格——纯函数、无默认值、零 spec 修改
doc_type: architecture
module: sage-shell
topic: compute-descriptor-body-extraction
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# computeDescriptorBody 提取规格

只读设计。未改 `src/**`。

## 先纠正一个计数事实（影响 P1-T37/P1-T38）

`defaultPresetId` 不是静态值：它来自 `input.runtimeEffective.read()` 的 Host live observation（`runtime-inventory-provider.ts:637-667`），并进入
`presetBehaviorConfigurationDigest`（`:420-423`），后者是：

- `agent.behaviorConfigurationDigest`（#27，`:455`）
- `preset.behaviorConfigurationDigest`（#32，`:464`）

因此这两个字段**不能离线重算**。修正后的覆盖数字：

| 项 | 值 |
| --- | --- |
| 当前离线覆盖 | 6/37 |
| 最大离线覆盖 | **34/37**（不是 36） |
| 必须运行时 | **3**：`harness.version`（#9）、`agent.behaviorConfigurationDigest`（#27）、`preset.behaviorConfigurationDigest`（#32） |

阶段计划随之修正：

1. 阶段一常量 11 → 17/37。
2. 阶段二 PMAP 静态 15（provider 5 + model 5 + agent 4 + preset.artifactDigest 1）→ 32/37。
3. 阶段三预设清单 2 → 34/37。
4. 运行时 3。

P1-T37/P1-T38 的 Note 需要按此订正；本 Note 作为订正依据。

## 1. 提取后的函数签名

```ts
export interface RuntimeDescriptorBodyInput {
  /** PMAP 静态证据：collectPmapEvidence(profileDir, fs, observedAt) 的输出。 */
  readonly rows: readonly PmapComponentEvidence[]
  /** profile 内 preset 清单（runtime-inventory-provider.ts:286-296）。 */
  readonly presetsManifest: { readonly version: string; readonly exportsCanonical: string }
  /** registry 发布物在观测时刻的 approved/effective face（:337-346、:630）。 */
  readonly capabilities: readonly RuntimeCapabilityDescriptorV2[]
  /** sage-host/shell.cordis.patch.yml 的字节（:603）。 */
  readonly overlayBytes: Buffer
  /** <root>/cordis.local.patch.yml 的字节；缺失时 undefined（:611）。 */
  readonly localPatchBytes: Buffer | undefined
  /** projection.artifactSetDigest（:431、:438）。 */
  readonly artifactSetDigest: string
  /** projection.harnessVersion（:437）。 */
  readonly harnessVersion: string
  /** Host runtime-effective 观测的默认 preset id（:650、:667）。 */
  readonly defaultPresetId: string
}

export function computeDescriptorBody(input: RuntimeDescriptorBodyInput): RuntimeDescriptorBodyV2
```

约束：

1. 所有输入必填；`localPatchBytes` 是「必填参数、值可为 undefined」，不是可选参数。
2. 不提供任何默认值或后备常量；缺失输入由调用方失败，不在函数内兜底。
3. 输出类型与现有 `descriptorBody` 完全一致：`RuntimeDescriptorBodyV2`（`:425`）。
4. 函数内不读时钟、不读文件、不读 env、不调用 Host（`:399-470` 已验证无副作用）。

## 2. 函数体与调用点

函数体：把 `runtime-inventory-provider.ts:399-470` 原样搬入，替换三处外部引用：

1. `projection.artifactSetDigest` → `input.artifactSetDigest`（`:431`、`:438`）。
2. `projection.harnessVersion` → `input.harnessVersion`（`:437`）。
3. `input.overlayBytes` / `input.localPatchBytes` / `input.defaultPresetId` 已经是 `input` 字段，保持同名。

provider 调用点（当前 `:471-472`）：

```ts
const descriptorBody = computeDescriptorBody({
  rows,
  presetsManifest,
  capabilities,
  overlayBytes: input.overlayBytes,
  localPatchBytes: input.localPatchBytes,
  artifactSetDigest: projection.artifactSetDigest,
  harnessVersion: projection.harnessVersion,
  defaultPresetId: input.defaultPresetId,
})
const runtimeDescriptorDigest = computeRuntimeDescriptorDigestV2(descriptorBody)
const descriptor: RuntimeDescriptorV2 = { ...descriptorBody, runtimeDescriptorDigest }
```

`assembleInventory` 的其余部分（evidence body，`:474-...`）不变。

## 3. 必须保持的约束

1. `computeRuntimeDescriptorDigestV2(descriptorBody)` 的输入对象键序、键名、值必须逐字节不变。函数是纯对象字面量构造（`:425-470`），移动不改变键序。
2. provider 返回的 `descriptor.runtimeDescriptorDigest` 必须与提取前相同。
3. `freezeDeep`（`:672`）仍由 provider 负责；`computeDescriptorBody` 不冻结、不缓存。
4. 不新增第二个 descriptor 组装点；门禁必须调用同一函数，不得复制字段逻辑。

## 4. 如何证明 provider 与门禁行为一致

1. **golden fixture**：以现有 `test/support/reobs-runtime-inventory.json` 为输入基准，提取前记录 provider 在固定输入下的 `descriptorBody` JSON；提取后对同一输入断言 JSON 相等（逐字节）。
2. **现有 provider spec 零修改**：`session-prompt-*`、`runtime-inventory-*` 等测试断言 provider 输出；提取后原样通过即证明行为未变。
3. **门禁侧一致性**：门禁用同一 `computeDescriptorBody` 组装；对同一 materialized root + fixture 时刻，输出应与 fixture 的 descriptor 字段相等（允许 #9/#27/#32 用 fixture 值锚定或标为运行时）。

## 5. 是否属于重构、能否零 spec 修改通过

**是重构，能零 spec 修改通过。**

理由：

1. 函数体是纯对象构造与摘要计算（`:399-470`），无 I/O、无时间、无 env、无 Host（由 sage-71 的扫描与本次复核确认）。
2. 唯一的行为面是 provider 的返回值；该值不变。
3. 现有 spec 断言的是 provider 的返回值与 digest，不依赖函数是否被拆分。
4. 新增 `export` 是加法，不改变现有导入方。

因此：现有 spec 一行不改；新增针对 `computeDescriptorBody` 的 golden 断言是可选加固，不是通过条件。

## 6. 引用

1. 提取段：`src/main/runtime-inventory-provider.ts:399-470`。
2. 调用点：`:471-472`。
3. PMAP：`src/main/runtime-inventory-pmap.ts:16`、`:595`；调用：`runtime-inventory-provider.ts:586-596`。
4. preset 清单：`runtime-inventory-provider.ts:286-296`。
5. capability face：`:337-346`、`:630`。
6. `defaultPresetId`：`:637-667`。
7. fixture：`test/support/reobs-runtime-inventory.json`。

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
