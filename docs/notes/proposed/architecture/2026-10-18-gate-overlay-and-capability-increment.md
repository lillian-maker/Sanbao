---
title: 过期门禁增量设计——overlay 与 capability face 的离线比较
doc_type: architecture
module: sage-shell
topic: gate-overlay-and-capability-increment
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# 过期门禁增量设计：overlay 与 capability face

只读设计。未改 `packaging-sage/**`、`src/**`、`test/**`、`publications/**`。

## 结论

1. **overlay 比较可以完全离线**：三个输入都是常量或本地文件。
2. **capability face 比较可以离线，但只能锚定在 fixture 的 `evidence.observedAt`**；下一次运行时观测的时刻离线不可得。因此它能抓住发布物内容变化，抓不住「条目在录制之后才生效/过期」的时间窗变化。
3. 两项比较都可以放在 P1-T32 的同一个插入点（`produce-inputs.mjs:497` 之后），不增加 install 成本。
4. 需要两个小改动才能复用同一份事实：从 `runtime-inventory-provider.ts` 导出 `computeOverlayPolicyDigest` 与 `buildCapabilityDescriptors`（当前均未导出）。

## 1. overlay 的三个输入

`computeOverlayPolicyDigest`（`src/main/runtime-inventory-provider.ts:188-195`）构造：

```js
{
  kind: 'sage.shell-overlay-policy.v1',
  rootConfig: ROOT_CONFIG_CONTENT,
  overlayPatch: sha256ContentDigest(overlayBytes),
  localPatch: localPatchBytes === undefined ? null : sha256ContentDigest(localPatchBytes),
}
```

1. `ROOT_CONFIG_CONTENT`：`src/host/composition.ts:26` 的常量字符串（`'# sage-shell composition root; ...\n[]\n'`）。只有组合根内容变化时才变（罕见）。
2. `overlayBytes`：`input.readFileBytes(overlayPath(profile.profileDir))`（`:603`），即 `profileDir/sage-host/shell.cordis.patch.yml`；来源是 `config/shell.cordis.patch.yml`（`layout.ts` 的 `HOST_CONFIG_FILE` → `overlayPath`）。
3. `localPatchBytes`：`readOptionalBytes(input.readFileBytes, `${input.paths.root}/${LOCAL_PATCH_FILE}`)`（`:611`），`LOCAL_PATCH_FILE = 'cordis.local.patch.yml'`（`paths.ts:26`）。文件不存在时为 `undefined`；全新物化根没有该文件。

## 2. overlay 能否离线算

**能，完全离线。**

1. `ROOT_CONFIG_CONTENT`：import `lib/host/composition.js`。
2. `overlayBytes`：读 `materialized.profileDir/sage-host/shell.cordis.patch.yml`（或 `shellRoot/config/shell.cordis.patch.yml`，同字节）。
3. `localPatchBytes`：`existsSync(join(materializeRoot, 'cordis.local.patch.yml'))` → 有则读，无则 undefined。produce-inputs 的物化根是新建的，恒为 undefined；门禁按同一规则计算，不会与首次启动的 profile 不一致。

## 3. capability face 的来源

1. publication：`loadSessionPromptCapabilityRegistry()`（`main/publication-bundle.js`）读取 `publications/session-prompt.capability-registry.json`；main 启动时同一 loader（`main/index.ts:291`）。
2. 过滤（`runtime-inventory-provider.ts:337-346`）：
   - `entry.state === 'approved'`；
   - `Date.parse(entry.effectiveAt) <= Date.parse(observedAt)`；
   - `entry.expiresAt === undefined || Date.parse(observedAt) < Date.parse(entry.expiresAt)`；
   - 按 `capabilityId` 排序。
3. 结果形状（`:347-368`）：每项 `{ identity, version, artifactDigest, contractDigest, behaviorConfigurationDigest, registryDescriptorDigest, adapterMappingDigest }`。
4. 观测时刻：`buildCapabilityDescriptors(parsedSnapshot.value, projection.observedAt)`（`:630`）。`projection.observedAt` 是 Host live projection 的时刻——**离线不可得**。

## 4. capability face 能否离线算

**能，但只能锚定 fixture 的 `evidence.observedAt`（当前 `2026-10-13T04:10:49.917Z`）。**

1. `parseCapabilityRegistrySnapshot`（`lib/security/capability-registry.js`）可离线解析当前发布物。
2. `buildCapabilityDescriptors(snapshot, recorded.evidence.observedAt)` 可复现录制时刻的过滤结果。
3. 与 fixture 的 `descriptor.capabilities` 比较。
4. 限制：下一次运行时的 `projection.observedAt` 晚于 fixture 时刻；若条目在两者之间生效或过期，门禁看不到（**false negative**）。门禁若改用墙钟，则会把「明天才生效」误判为当前缺失（false positive）。因此固定用 fixture 时刻是可辩护的离线锚点。

## 5. 插入点与伪代码

位置：与 P1-T32 相同，`packaging-sage/scripts/produce-inputs.mjs:497` 之后（`materialized` 已返回、模板未复制）。

```js
// P1-T36: overlay 与 capability face 的离线比较。
const providerModule = await import(pathToFileURL(join(shellRoot, 'lib', 'main', 'runtime-inventory-provider.js')).href)
const publicationModule = await import(pathToFileURL(join(shellRoot, 'lib', 'main', 'publication-bundle.js')).href)
const registryModule = await import(pathToFileURL(join(shellRoot, 'lib', 'security', 'capability-registry.js')).href)
const layoutModule = await import(pathToFileURL(join(shellRoot, 'lib', 'profile', 'layout.js')).href)

const recorded = readJson(
  join(shellRoot, 'test', 'support', 'reobs-runtime-inventory.json'),
  'recorded runtime inventory re-observation',
)

// 1) overlay
const overlayBytes = readFileSync(layoutModule.overlayPath(materialized.profileDir))
const localPatchPath = join(materializeRoot, 'cordis.local.patch.yml')
const localPatchBytes = existsSync(localPatchPath) ? readFileSync(localPatchPath) : undefined
const overlayDigest = providerModule.computeOverlayPolicyDigest(overlayBytes, localPatchBytes)
if (overlayDigest !== recorded.descriptor.overlayPolicyDigest) {
  throw new Error(
    `OVERLAY STALE: computed overlayPolicyDigest=${overlayDigest} `
    + `recorded=${recorded.descriptor.overlayPolicyDigest}. `
    + 'Re-publish via ADR-0326 D3; the target semantic half would not match.',
  )
}

// 2) capability face
const registryLoad = publicationModule.loadSessionPromptCapabilityRegistry()
if (!registryLoad.ok) throw new Error(`capability registry publication unreadable: ${registryLoad.reason}`)
const parsedSnapshot = registryModule.parseCapabilityRegistrySnapshot({
  ...registryLoad.snapshotBody,
  snapshotId: registryLoad.snapshotId,
})
if (!parsedSnapshot.ok) throw new Error(`capability registry publication does not re-parse: ${parsedSnapshot.code}`)
let currentFace
try {
  currentFace = providerModule.buildCapabilityDescriptors(parsedSnapshot.value, recorded.evidence.observedAt)
} catch (error) {
  throw new Error(`capability face could not be derived: ${error instanceof Error ? error.message : String(error)}`)
}
const computedFace = JSON.stringify(currentFace)
const recordedFace = JSON.stringify(recorded.descriptor.capabilities)
if (computedFace !== recordedFace) {
  throw new Error(
    `CAPABILITY STALE: computed face=${computedFace} recorded=${recordedFace}. `
    + 'Re-publish via ADR-0326 D3; the descriptor capability face would not match.',
  )
}
```

需要导出的两个函数（实现票的最小改动）：

1. `computeOverlayPolicyDigest`（`runtime-inventory-provider.ts:188`）。
2. `buildCapabilityDescriptors`（`:337`）。

两者都是纯函数，导出不改变行为。

## 6. 失败输出

两项都走 `produce-inputs.mjs:577-582` 的 catch：stderr 一行 + `process.exit(1)`。

1. overlay：`OVERLAY STALE: computed overlayPolicyDigest=<sha256:...> recorded=<sha256:...>`；指引 ADR-0326 D3，并说明 target semantic half 会失配。
2. capability：`CAPABILITY STALE: computed face=<canonical JSON> recorded=<canonical JSON>`；指引同上。
3. registry 发布物不可读/不重解析：直接失败，不跳过。

## 7. 误报面

### overlay

1. 有意修改 `config/shell.cordis.patch.yml` → 红。**正确行为**：overlay 摘要进入 target semantic。
2. `ROOT_CONFIG_CONTENT` 变化 → 红。正确行为：组合根变了。
3. `materializeRoot` 里意外出现 `cordis.local.patch.yml` → 红。这是打包流程的输入污染；produce-inputs 的物化根是新建的，正常不会出现。若未来允许 local patch，必须明确它是否会进入出货模板（目前不会），否则这里会红而运行时没有该 patch。

### capability

1. 发布物内容变化导致 face 变化 → 红。正确行为。
2. 发布物元数据变化但 face 不变 → 绿。正确（比较的是派生 face，不是 `snapshotId`）。
3. **时间窗漂移 → 绿（漏报）**：条目在 fixture 时刻之后生效/过期，运行时 face 会与录制不同，但离线门禁看不到。这是本方案的已知边界；完整覆盖需要真实运行时观测（不可离线），或把条目的 `effectiveAt`/`expiresAt` 与预计出货时刻做额外检查。
4. 跨架构：overlay 与 registry 内容与架构无关 → 不误报。

## 8. 仍未覆盖的 descriptor 输入

1. `provider` / `model` / `agent` / `preset` 的运行时 pin 与 `harnessContractDigest`。
2. 这些来自 Host live projection 的组件行与版本面；若它们变化而 profile 字节、overlay、registry 都不变，pair 仍会过期。
3. 覆盖它们需要运行时观测或发布一份可离线核对的组件基线；不在本增量范围。

## 9. 引用

1. overlay 摘要：`src/main/runtime-inventory-provider.ts:188-195`；overlay 读取：`:603`；local patch：`:611`、`paths.ts:26`。
2. 组合根常量：`src/host/composition.ts:26`。
3. capability 过滤与形状：`runtime-inventory-provider.ts:337-368`；调用：`:630`。
4. 发布物 loader：`src/main/index.ts:291`、`main/publication-bundle.js`。
5. fixture：`test/support/reobs-runtime-inventory.json`（`evidence.observedAt`、`descriptor.overlayPolicyDigest`、`descriptor.capabilities`）。
6. 插入点：`packaging-sage/scripts/produce-inputs.mjs:497` 之后；错误出口：`:577-582`。
