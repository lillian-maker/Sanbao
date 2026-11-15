---
title: T19 世代级兼容矩阵 overlay——materialize 期铸本地配对，根治合法安装的 matrix-pair-not-found
doc_type: architecture
module: sage-shell
topic: generation-matrix-overlay
status: stable
created: 2026-11-15
updated: 2026-11-15
owner: self
source: human+ai
---

# T19 · 世代级兼容矩阵 overlay

- 对应 ADR：[ADR-0490](../../../adr/ADR-0490.md)。
- 前序：[ADR-0284](../../../adr/ADR-0284.md)（shipped 矩阵发布与语义重建）、
  [ADR-0288](../../../adr/ADR-0288.md)（persist 步与 evaluation evidence）、
  [ADR-0479](../../../adr/ADR-0479.md)（世代=新根、需新 attestation）、
  [ADR-0486](../../../adr/ADR-0486.md)（世代级插件安装管线）、
  [ADR-0489](../../../adr/ADR-0489.md)（已登记的缺口：装了插件的世代配不上随仓矩阵）。

## Problem

`cordis.local.patch.yml` 与 `plugin-installs.json` 是合法的根级生成输入（ADR-0486 的
安装管线自己写它们），但它们进入 `computeOverlayPolicyDigest` /
`artifactSetDigest`，从而改变 `runtimeDescriptorDigest`。随仓发布的兼容矩阵只钉
洁净根描述符，于是**一次完全合法的插件安装**产生的世代在 `session.send` 准入
时只能得到 `matrix-pair-not-found`。ADR-0479 确立了「世代创建需要全新
attestation」；本任务把同一原则延伸到兼容观测：**世代创建同时需要一份根本的、
世代内的兼容配对**。

## Decision

**方向 A：materialize 管线在封印收据前，于世代树内铸一份封存的矩阵制品。**

1. **制品与路径**：`<世代>/compatibility-matrix-overlay.json` —— 一份
   `sage.compatibility-matrix-bundle.v2` 包，内含恰好一个
   `sage.compatibility-matrix.v2` 制品，规则为 `(每条已发布 target semantic,
   预测出的 runtime descriptor) → equivalent`，`reasonCode:
   generation-materialized-pair`。本地制品继承随仓矩阵的 issuer identity /
   version 与有效期窗口；`issuer.digest` 绑定 `(generation,
   runtimeDescriptorDigest)`，`providerProvenanceDigest` 绑定 `(generation,
   matrixId)` —— 在另一世代下重放此制品没有语义且被收据封印先行拒绝。
2. **铸造位置**：`materializeProfile` 在 attestation 验证之后、收据封印之前调
   `mintCompatibilityOverlay` 端口。端口返回的是收据**行**（路径 + sha）；sha 由
   materialize 自算，从不信任调用方；reserved（收据/attestation）、unsafe
   （逃逸路径）、owned、文件不存在的行一律拒绝并使整次世代回滚。
3. **描述符是预测不是观测**：mint 从 staged bytes 重算描述符的每一面（PMAP 行、
   presets manifest、能力快照、shell overlay、根 local patch、attestation 的
   artifactSetDigest、已装 harness version、经 boot 序层扫描的 registry 默认
   preset），与 `runtime-inventory-provider` 走同一组 digest 函数
   （`computeDescriptorBody`）。扫描按 `readProfilePatches` 次序覆盖 bundle
   patch → settings → home patch → shell overlay → local patch，逐字段
   last-write-wins 复现 `selectedDefault ?? config.default`。任何无法静态证明
   的输入（registry 未挂载、`!!js` 之类不可解析配置、预测默认不在静态花名册、
   PMAP 行不完整）一律 `skipped` —— 宁可没有 overlay，绝不猜一对。
4. **准入只认「shipped 已拒」才查本地**：`createSessionPromptCompatibilityPort`
   仅在 shipped 解析回答 `matrix-pair-not-found` 时调
   `generationMatrixOverlay(observation)`；loader 用观测证据里的
   `receiptDigest` 重哈希收据、再按收据行重哈希 overlay 文件（与
   `readGenerationProfile` 同一两级封印），之后经共享撤销源构造 provider。
   收据无此行 = 旧世代 → `overlay: undefined` → 保持 shipped-only；封印不符
   → `generation-matrix-overlay-invalid`，具名 fail closed。overlay 永不覆盖
   shipped 的任何既有回答，撤销对本地制品照常生效。
5. **洁净根不产生本地修订**：mint 前先检查每条已发布 pair 是否已能被 shipped
   制品解析；全覆盖 → `skipped: covered-by-shipped`。洁净根行为与出货前完全
   一致，且没有多余文件落盘。
6. **持久化记 admitted artifact 本体**：compat fact 携带 `historicalMatrix`
   （被准入制品的 canonical bytes + 撤销源），persist 仅在
   `fact.historicalMatrix.matrixId === evidence.matrixArtifact.matrixId` 时采
   信，否则回落到 shipped bundle 行查找——不再只凭 matrixId 重建历史。

## Alternatives considered

- **根级可变权威文件**（在根旁维护 local matrix 并让 admission 读它）：违反「发货
  治理文件不可变」与「无根级旁路权威」；而且文件没有收据封印，任何后期根级
  写入都能伪造配对，fail-closed 模型无法成立。
- **安装时改 shipped 制品/重发新 shipped 矩阵**：shipped publications 是打包
  不可变资产；运行期改写即自证其伪。被否。
- **准入时容忍「任何声称本世代的制品」**：等于给任意文件开门。overlay 必须过
  与 shipped 同一内核解析、同一撤销源、且绑定到观测证据的收据 seal。
- **观测式配对（boot 后再铸）**：boot 到准入之间无合法写入点；materialize 期的
  预测式铸造（且证明预测==观测的等式测试）是唯一在封印前的正确时点。

## Consequences

- `apps/sage-shell/src/main/generation-matrix-overlay.ts` 新增：mint
  （`createGenerationMatrixOverlayMinter`）、收据绑定的 load
  （`loadGenerationMatrixOverlay`）、bootstrap 工厂
  （`createGenerationMatrixOverlayLoader`）。`materialize.ts` 新增
  `mintCompatibilityOverlay` 端口；`app-service-effects` 由
  `sagePaths + compatibilityPublication` 派生 overlay loader，
  `index.ts` 只多传 `sagePaths`（零新增逻辑行，1678 < 1680 普查线）。
- `runtime-inventory-pmap.ts` 导出 `PmapLayer` / `resolveBundlePatchLayers`
  / `scanAgentPresetRegistryDefault`；`runtime-inventory-provider.ts` 导出
  `pmapRowsComplete` / `presetMembers` / `readPresetsManifest` /
  `buildCapabilityDescriptors` / `computeDescriptorBody` —— mint 与 provider
  共享同一实现，不存在第二份 digest 逻辑。
- 持久化契约变化仅限事实面：`evidence.historicalMatrix` 可以指向 shipped
  bundle 之外的 canonical bytes（仍是同一内核封印的 v2 制品）；store 回放按
  落盘 bytes 严格复核。
- **运行时验证抓出的缺陷（已修）**：`admitProtectedEffect` 在重建 compat
  fact 时只保留 `evaluationRef`/`outcome`/`evidence`，`historicalMatrix` 在
  admission 缝被丢弃——与 ADR-0288 修过的 `evidence` 丢字段同类。效果：overlay
  准入放行后 persist 步仍答 `unavailable`。修复为同缝直传，并新增
  `protected-effect-admission.spec.ts` 回归（fact 携带 historicalMatrix 必须
  到达 persist 与 dispatch）。同类事件还沉淀了三处 `SAGE_DISPATCH_PROBE` 分支
  诊断：persist 步各拒绝分支、selection `refused()` 拒因、rehydrate
  `resolveCurrent` 失败分支——运行时归因由「generic unavailable」变成具名分支。
- **Sage-Internal 运行时证据**：装有两枚插件的根重 materialize 得世代
  `5fc71d93-e543-4b05-8e53-7b0353178215`，receipt 含
  `compatibility-matrix-overlay.json`（4 条规则，矩阵 `8948ec30`）；mint
  预测的描述符与 boot 观测逐位相等。`session.send` 在旧世代上复现过
  `matrix-pair-not-found` 后，于新世代经
  `generation-overlay paired` → `dispatched`；持久化的
  `compatibility_evaluation_evidence.matrix_id` 落的是本地矩阵
  `8948ec30` 而非 shipped `d58973d8`。`schedule.create`/`schedule.delete`
  同走 overlay 配对并全链路成功，计划交付（`deliveredAt`）已发生。洁净根
  `~/Library/Application Support/Sage` 重 materialize 得
  `skipped: covered-by-shipped`，新世代无 overlay 文件、receipt 洁净、
  artifact set 与录制一致。
- **已登记的边界**：
  - 能力条目窗口（`effectiveAt`/`expiresAt`）在 mint 时刻与 boot 观测时刻之间
    跨界时描述符会漂移——本地 pair 不命中即回落 shipped 回答，fail closed；
    不猜测、不补丁。
  - 打包链不在打包期铸本地 overlay：打包产物的洁净根仍只靠 shipped 矩阵；
    允许插件安装的产物在安装时经同一条 materialize 路径自然获得 overlay。
  - `generation-materialized-pair` 的 `outcome` 恒为 `equivalent` —— 本地
    制品不表达 `requires-new-revision` 裁决，那仍是所有者发布的权利。
- 验证：新增 `test/generation-matrix-overlay.spec.ts`（12 例），其中决定性用例
  断言 mint 预测的描述符**逐位等于**真实 inventory provider 对同一棵树的观测
  描述符；compat port 覆盖 overlay 命中/缺席/同失/封印坏/被撤销五路；persist
  覆盖 fact-carried matrix 落盘与 matrixId 不符的忽略；materialize 覆盖端口
  时序、回执行、空答、回滚与非法行拒绝。`pnpm run gate` 61/61 通过。
