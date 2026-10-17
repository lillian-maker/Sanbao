---
title: 装配过期门禁的实现提案——produce-inputs 内嵌比较 artifactSetDigest
doc_type: architecture
module: sage-shell
topic: assembly-staleness-gate-implementation
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# 装配过期门禁的实现提案

只读设计。未改 `packaging-sage/**`。

## 结论

1. 插入点：`packaging-sage/scripts/produce-inputs.mjs:497` 之后、`:498` 的 `readActiveProfile` 之前。
2. 比较：`materialized.artifactSetDigest` 与 fixture `descriptor.host.artifactDigest`。
3. 失败：抛出带两个 digest 与 ADR-0326 D3 指引的错误；脚本已有 catch 打 stderr 并 `process.exit(1)`（`:577-582`）。
4. 误报：装配字节变化导致的红是**正确行为**，不设豁免；唯一实际边界是跨架构。
5. **首次上线会立即失败**（fixture `09c1ae99`，当前单包 `e2244f57`）。首要前置：先按 ADR-0326 D3 重发布，再落门禁。红本身证明门禁有效，但顺序必须先重发布。（**订正**：`e2244f57` 是 runtimeDescriptorDigest；红的论证改用 COMPOSED_PACKAGES 变更，见文末 P1-T43。）

## 1. 具体插入点

`produce-inputs.mjs:465-496` 完成 `materializeProfile`，`:497` 是 `assertNotInterrupted()`。
在 `:497` 之后、`:498` 的 `const active = await pathsModule.readActiveProfile(paths)` 之前插入。

选择这里的理由：

1. `materialized.artifactSetDigest` 已在返回对象里（`apps/sage-shell/src/profile/materialize.ts:41`）。
2. 尚未复制 `profile-template`（`:512-517`），失败时不会留下半成品出货输入。
3. 不依赖 active pointer、attestation 文件或模板写入。

## 2. 代码片段

```js
    // ADR-0326 assembly staleness gate: the Host records this same digest as
    // host/harness.artifactDigest. The recorded re-observation must come from this assembly,
    // or every compatibility pair is stale and send fails at matrix-pair-not-found.
    const recordedObservation = readJson(
      join(shellRoot, 'test', 'support', 'reobs-runtime-inventory.json'),
      'recorded runtime inventory re-observation',
    )
    const recordedArtifactDigest = recordedObservation?.descriptor?.host?.artifactDigest
    if (typeof recordedArtifactDigest !== 'string' || !/^sha256:[0-9a-f]{64}$/u.test(recordedArtifactDigest)) {
      throw new Error(
        `recorded re-observation has no valid host.artifactDigest: ${String(recordedArtifactDigest)}`,
      )
    }
    if (materialized.artifactSetDigest !== recordedArtifactDigest) {
      throw new Error(
        'ASSEMBLY STALE: '
        + `materialized.artifactSetDigest=${materialized.artifactSetDigest} `
        + `recorded.host.artifactDigest=${recordedArtifactDigest}. `
        + 'Re-publish the session-control publications with ADR-0326 D3: '
        + 'restore the v1 base -> inventory-probe against the current root -> '
        + 'previous-fixture equivalence dry-run -> --refresh --fixture <new> --write -> '
        + 're-anchor specs -> real-machine send verification. '
        + 'Shipping this assembly would fail send at compatibility/matrix-pair-not-found.',
      )
    }
```

`readJson` 已是本脚本既有 helper（`:503` 使用）。

## 3. 失败输出格式

1. `produce-inputs.mjs:577-582` 的 catch 输出：`[sage-packaging] <message>` 到 stderr。
2. message 必须含：
   - `materialized.artifactSetDigest=<sha256:...>`
   - `recorded.host.artifactDigest=<sha256:...>`
   - ADR-0326 D3 的步骤摘要
   - 「继续出货会导致 send 在 compatibility/matrix-pair-not-found 失败」
3. 退出码：`process.exit(1)`（`:581`）。
4. fixture 缺失或字段非法时同样抛错并 exit 1；不静默跳过。

## 4. 何时会误报

1. **本地改了 profile 字节但尚未重发布**：会红。这是**正确行为**——矩阵 pair 已经过期，出货后 send 必被拒。不设豁免；出口是执行 ADR-0326 D3。
2. **跨架构打包**：`projectKnownPlatformNativePayloads` 按 `config.arch` 投影 native payload（`:488`），artifact set 可能因架构不同而不同。fixture 是单一架构的观测；为另一架构打包会红。这是设计边界，不是普通误报：
   - 若出货只做记录架构（当前内测 arm64），限制门禁在该架构即可；
   - 若要多架构出货，需要 per-arch 录制/发布，或接受每个架构各自的门禁基线。
3. **installer metadata 变化**：不进 `artifactSetDigest`（进 `installerMetadataDigest`，`runtime-artifact-attestation.ts` 的 `INSTALLER_METADATA_PATHS`），不会误报。
4. **`.DS_Store` 等环境元数据**：扫描排除 `AMBIENT_METADATA_NAMES`（`.DS_Store`），不会误报。
5. **热/冷 store**：`removeExactPnpmInstallerArtifacts`（`:489`）与 hoisted 布局保证同一装配的条目集稳定；store 差异不改变字节集。
6. **临时 fixture**：门禁固定读仓内 `test/support/reobs-runtime-inventory.json`；不会被临时 `--fixture` 影响。

结论：除跨架构边界外，红都指向真实的过期；**不设豁免机制**。豁免会让出货带着必坏的 send，违背 ADR-0014 的硬门禁与 ADR-0326 的「每次 profile 世代变化都要重发」。

## 5. 首次上线是否立即失败

**是。**

1. fixture 记录：`descriptor.host.artifactDigest = sha256:09c1ae99...`（`observedAt 2026-10-13`）。
2. 当前单包装配（`88e43b03` 之后）：`artifactSetDigest = e2244f57...`。（**订正**：这是 runtimeDescriptorDigest；当前装配的 artifactSetDigest 未直接测量，见文末 P1-T43。）
3. 双包装配（`15578461` 时期）：`a1a07a7e...`；也已不等于 fixture。
4. 因此门禁在第一次 `produce-inputs` 就会 exit 1。

### 判断：红是好事还是坏事

1. **证明有效性**：红直接证明门禁能拦住已知的过期装配；没有它，出货会带着必坏的 send。
2. **但不能先落门禁**：先把已知的断链从「产品运行时」搬成「打包阻塞」，不会修复任何东西。正确顺序：
   - 第一步：按 ADR-0326 D3 重发布（当前装配 `e2244f57...`），得到与当前装配匹配的 matrix 与 fixture。（**订正**：`e2244f57` 是 runtimeDescriptorDigest；重发布以当前物化根的观测为准，见文末 P1-T43。）
   - 第二步：落门禁；第一次运行应为绿。
3. 若因排期必须先落门禁：接受打包被阻塞，并把「重发布」列为发布前置；不得加临时豁免或环境变量绕过。阻塞打包比出货一个 send 必坏的 DMG 更安全。

## 6. 边界与后续

1. 该门禁只比较装配字节（`artifactSetDigest`）；Host 契约/行为配置变化而 profile 字节不变时不报。（**订正**：artifactSetDigest 只含 node_modules 与根 package.json/lock；`sage-host/**` 是 profile 字节但不在其中，见文末 P1-T43。）
2. 跨架构需要 per-arch 基线或限制记录架构。
3. 门禁在 `produce-inputs`，不在 CI gate；合并前的早期告警仍是可选的方案 B（独立物化），代价是每次 gate 多一次 install。

## 7. 引用

1. 插入区：`packaging-sage/scripts/produce-inputs.mjs:465-498`。
2. 错误出口：`produce-inputs.mjs:577-582`（stderr + exit 1）。
3. 字段：`apps/sage-shell/src/profile/materialize.ts:41`（`artifactSetDigest`）。
4. 扫描根与 digest 组成：`apps/sage-shell/src/profile/runtime-artifact-attestation.ts:632-665`。
5. fixture：`apps/sage-shell/test/support/reobs-runtime-inventory.json`。
6. 架构投影：`produce-inputs.mjs:488`；installer 清理：`:489`。
7. ADR-0326 D3：`docs/adr/ADR-0326.md:19`。

## 订正（2026-10-18 · P1-T43）

1. **digest 类型**：`e2244f57` 是 **`runtimeDescriptorDigest`**（`urn:sage:runtime-descriptor:sha256:e2244f57...`），来自 compatibility probe（`src/main/session-prompt-compatibility.ts:128`、`:138`），不是 `artifactSetDigest`。原文结论 #5、第 5 节第 2 条与第 5 节判断第 2 步的用法均需按此理解。
   - 「首次上线会红」的论证改为：fixture 记录于 2026-10-13（`artifactDigest 09c1ae99`）；此后 `COMPOSED_PACKAGES` 变化（`15578461`、`88e43b03`），安装后的 `node_modules` 条目集改变，因此当前 `artifactSetDigest` 不可能等于 `09c1ae99`。当前装配的 `artifactSetDigest` 尚未直接测量；`e2244f57` 只是当前 `runtimeDescriptorDigest`，用于确认 pair 失配。
   - 重发布仍以当前物化根的真实观测为准（第 5 节步骤不变）。
2. **覆盖边界**：`artifactSetDigest` 只覆盖 `node_modules` 递归条目 + 根 `package.json` + `pnpm-lock.yaml`（`runtime-artifact-attestation.ts:631-665`；条目路径必须 `node_modules/` 前缀，`:215-239`）。`sage-host/**`（含 `app-bundle.js`、host JS、`protocol.js`、overlay）是 profile 字节，但不在 digest 内。overlay 的变化由 `overlayPolicyDigest`（P1-T36 增量）覆盖；UI/host JS 的变化不改变 descriptor（P1-T35）。
