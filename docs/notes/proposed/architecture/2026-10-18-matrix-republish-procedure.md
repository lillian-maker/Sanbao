---
title: Matrix 重发布程序与装配过期门禁设计
doc_type: architecture
module: sage-shell
topic: matrix-republish-procedure
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# Matrix 重发布程序与装配过期门禁设计

只读分析。未改 `publications/**`、`src/**`、`test/**`。

## 结论

1. 重发布有正式程序（ADR-0326 D3）与两个工具：`inventory-probe.mjs`（真实 Host 重录制）与 `publish-session-controls.mjs`（离线组合与落盘）。
2. **重发布需要一次真实运行时观测**；组合本身可离线，CI 只能消费已提交的 fixture，不能生成新观测。
3. 当前装配已过期：最后一次重发 `492591cb`（2026-10-13）早于 `15578461` 与 `88e43b03` 对 `COMPOSED_PACKAGES` 的修改。
4. 现在**没有**任何机制发现矩阵过期；最小门禁应放在打包物化之后，比较「新物化的 `artifactSetDigest`」与「fixture descriptor 的 `host.artifactDigest`/`harness.artifactDigest`」。

## 1. ADR-0326 的正式程序

ADR-0326 D3（`docs/adr/ADR-0326.md:19`）：

1. 恢复 v1 基座：`git checkout '3d074f09^' -- apps/sage-shell/publications/`。
2. `inventory-probe` 对现行根重录制。若已有根满足 [复用判据](2026-10-18-materialized-root-reuse-criteria.md) 的 C1-C4，可直接使用该根，无需新建。
3. 外部等价性证明（D2）：用**上一版 fixture** 干跑 `--refresh`，组合输出与当前已装出版物逐字节比对；必须全部 IDENTICAL。
4. `--refresh --fixture <new> --write`。
5. spec 常量按加载器现值重锚（D4）。
6. 重打包后真机复验：send `accepted` + `turn/end: completed`（第二次重发记录 `docs/notes/implemented/architecture/2026-10-13-second-cross-generation-republish.md`）。

净变更：矩阵包 + fixture；requirement/registry 逐字节不变（每次组件集变化时如此）。

## 2. 工具

### `apps/sage-shell/scripts/inventory-probe.mjs`

- 输入：`SAGE_ROOT=<已物化根>`、输出路径（`scripts/inventory-probe.mjs:1-10`）。
- 行为：起真实 `ShellHostProcess`（`:34`）→ 组合 `RuntimeInventoryProvider`（`:37-58`）→ 写 `{kind, descriptor, evidence}` JSON（`:60`）。
- 输出：`test/support/reobs-runtime-inventory.json` 形状；descriptor 含 host/harness identity、version、artifactDigest、contractDigest、behaviorConfigurationDigest、provider/model/agent/preset、capabilities、三个 policy digest、runtimeDescriptorDigest。
- 约束：必须有 active profile 的已物化根；纯 node 运行（在 Electron `RUN_AS_NODE` 下 `import 'electron'` 会解析为 API 对象，第二次重发记录已注明）；只读根。
- 代价：一次真实 Host 启动 + 完整 inventory 组合。P1-T25 实测 app 内该组合在 25 秒等待窗口内结算（`docs/notes/proposed/surface/2026-10-18-compatibility-inputs-race.md`）；probe 使用同一 provider。

### `apps/sage-shell/scripts/publish-session-controls.mjs`

- 输入：`publications/` 的三件基座 + `test/support/reobs-runtime-inventory.json`（`--fixture` 可覆盖，`:45-56`）。
- 模式：默认干跑到 `/tmp`；`--write` 才替换 `publications/*.json` 并刷新仓内 fixture（`:230-250`）。
- refresh（ADR-0326 D1）：`--refresh` 跳过两条 v1-round-trip 检查（`:99-105`），要求 v1 基座（`:84-91`）。
- 内置检查：三件重解析、矩阵 4 条规则单一 runtime pair（`:145-160`）、能力面 declared==derived（`:162-176`）、7 个 operation 的 target+registry 准入 dry-run（`:178-210`）、写出后经真实 loader round-trip（`:222-228`）。
- 数据来源：descriptor 来自 fixture；组合时用组合出的 registry 重新推导 capability face，并以 `computeRuntimeDescriptorDigestV2(faceDescriptor)` 重算所有规则配对的 runtime digest（`:145-155`）。
- 代价：纯文件/摘要计算，离线、秒级；不需要 Host。

## 3. 哪些字段必须来自真实观测，哪些可沿用

**必须来自运行时观测（fixture descriptor）**：

1. `host` / `harness` 的 identity、version、`artifactDigest`、`contractDigest`、`behaviorConfigurationDigest`。
2. `provider` / `model` / `agent` / `preset` 的运行时 pin。
3. `protocolContractDigest`、`launchPolicyDigest`、`overlayPolicyDigest`。
4. evidence 的 `observedAt`、有效期与 provenance 类字段（`mainObservationProvenanceDigest` 等）。

**由发布器重算**：

1. `capabilities` 面（来自组合后的 registry，`:145-155`）。
2. `runtimeDescriptorDigest`（`computeRuntimeDescriptorDigestV2(faceDescriptor)`）。
3. evidence 的 `registrySnapshotDigest`、`runtimeDescriptorDigest`、`inventoryEvidenceDigest`（`:234-245`）。

**可沿用基座**：

1. requirement 的 action policies、permission/data-destination policy 列表、requirementId/version。
2. registry v1 条目（发布器扩展到 controls）。
3. matrix 的 ruleId / outcome / reason；revocation source 不变。

## 4. 是否能在 CI / 离线完成

1. **组合可以离线**：`publish-session-controls.mjs` 只读文件并计算摘要；CI 可以拿已提交的 fixture 干跑并校验。
2. **录制不能离线**：`inventory-probe.mjs` 必须启动真实 Host 观察现行根。CI 不启动该运行时就不能生成新观测。
3. 因此正式流程是：本机（或受控环境）真实录制 → 组合（可离线/CI）→ 真机发送复验。ADR-0326 也明确否决「构建链内自动重录制」。

## 5. 关键问题：装配变更后如何发现矩阵过期

**现状：没有任何检查。** `15578461`/`88e43b03` 改变 `COMPOSED_PACKAGES` 后，`publications/` 未变，直到真机 send 才暴露 `matrix-pair-not-found`。

### 最小门禁设计（不实现）

1. **时机**：`packaging-sage/scripts/produce-inputs.mjs` 的 `materializeProfile` 之后、写 profile template 之前（`produce-inputs.mjs:465` 附近）。该步骤已经物化了出货 profile，不需要额外启动 Host。
2. **比较的两个值**：
   - 新物化的 `materialized.artifactSetDigest`（attestation 已计算）；
   - `test/support/reobs-runtime-inventory.json` 的 `descriptor.host.artifactDigest`（等于 `descriptor.harness.artifactDigest`；当前 fixture 值 `sha256:09c1ae99...`，`reobs-runtime-inventory.json`）。
   - 两者不等 → 当前装配与录制观测的世代不同，矩阵 pair 必然过期。
3. **不匹配时**：硬失败，打印两个 digest 与一条指引——执行 ADR-0326 D3（恢复 v1 基座 → 重录制 → 等价证明 → `--refresh --write` → spec 重锚）。不允许只警告。
4. **为什么比较 artifact digest 而不是完整 runtimeDescriptorDigest**：完整 descriptor 需要真实 Host 观测；`host/harness.artifactDigest` 直接取自 `projection.artifactSetDigest`（`runtime-inventory-provider.ts:431/438`），是组件集/装配变化的直接指纹，且由现有 materialize 免费产出。
5. **已知边界**：该门禁只覆盖**装配字节**变化（profile owned file set）。（**订正**：实际只覆盖 installed artifact set；`sage-host/**` 不在其中，见文末 P1-T43。）Host 运行时契约、行为配置或 capability face 变化而 profile 字节不变时，artifact digest 不会变，门禁不报；这类变化仍要靠录制/真机验收发现。
6. **可选更早的告警**：在 `scripts/gate.mjs` 增加一个 digest-only 物化检查（copy plan + compose + attestation，跳过 pnpm install），在 pre-push 阶段比较同一对值。需要新脚本；quick gate 预算需评估。优先级低于生产物化门禁。（**订正**：digest-only 不可行，见文末 P1-T43。）

### 排序与取舍

1. **先做**：produce-inputs 门禁。它最小、无新运行时成本、直接覆盖「装配变更 → 矩阵过期」的主因。（**订正**：这里的「先做」只指门禁落点取舍；上线顺序必须先完成 ADR-0326 D3 重发布，见文末 P1-T43。）
2. **后做（可选）**：gate.mjs 的 digest-only 预检，把发现时间前移到提交/推送前。
3. **不做**：每次构建自动重录制重发（ADR-0326 已否决：会给「出货即配对」的假安全感）。

## 6. 触发事实与引用

1. 最后一次重发：`492591cb`（2026-10-13）。
2. 之后的装配变更：`15578461`（P3-T1/T2，COMPOSED_PACKAGES 非空）与 `88e43b03`（P3-T3，my-quotes 退出）。
3. 当前 publication 的 runtime pin：`b046e0f0...`（4 条规则）；fixture descriptor artifactDigest：`09c1ae99...`；当前装配 artifactSetDigest：`e2244f57...`（P1-T25）。（**订正**：`e2244f57` 是 runtimeDescriptorDigest，不是 artifactSetDigest，见文末 P1-T43。）
4. 同一台机器上的装配变更实证：02:14 生成的双包装配（`dsh-my-quotes` + `@etony668/dsh-task-board`）artifactSetDigest 为 `a1a07a7e...`；`88e43b03` 在 03:23 移除 `dsh-my-quotes` 后，单包装配为 `e2244f57...`。两个值不同，且都不等于 fixture 的 `09c1ae99...`。装配每次变化都会产生新的 artifactSetDigest——这是过期门禁必要性的直接证据。（**订正**：`e2244f57` 是 runtimeDescriptorDigest；与 `a1a07a7e` 属跨类型比较，见文末 P1-T43。）
5. 矩阵配对失败点：`security/compatibility-matrix-provider.ts:672`（`matrix-pair-not-found`）；compatibility 端口矩阵分支：`main/session-prompt-compatibility.ts:132`。
6. 结论：两份独立证据（P1-T25 与 sage-3f 三根）一致；重发布是数据/运维动作，修代码不能替代。

## 订正（2026-10-18 · P1-T43）

1. **digest 类型**：`e2244f57` 是 **`runtimeDescriptorDigest`**（`urn:sage:runtime-descriptor:sha256:e2244f57...`），来自 compatibility probe（`src/main/session-prompt-compatibility.ts:128`、`:138`）；它不是 `artifactSetDigest`。`a1a07a7e` 才是 02:14 双包根的 `artifactSetDigest`（来自该根的 `runtime-artifact-attestation.json`）。原文把两者当同一类型比较，该比较作废。
   - 当前装配的 `artifactSetDigest` 尚未直接测量；能确定的是 fixture 记录 `09c1ae99`（2026-10-13），而后 `COMPOSED_PACKAGES` 已变化（`15578461`、`88e43b03`），安装后的 `node_modules` 条目集改变，因此当前值不可能等于 `09c1ae99`。门禁必要性由此成立，不依赖跨类型比较。
2. **digest-only 不可行**：`artifactSetDigest` 的扫描根是 `profileDir/node_modules`（`src/profile/runtime-artifact-attestation.ts:634`）；目录缺失直接抛 `artifact-root-missing`（`:639-646`）。attestation 在 install 之后（`src/profile/materialize.ts:414` install、`:417` attestation）。因此原文第 6 条的「digest-only 物化、跳过 pnpm install」不能产出同一判据；更早告警只能做完整 materialize + install。该建议作废。
3. **覆盖边界**：`artifactSetDigest` = `node_modules` 递归条目 + 根 `package.json` 哈希 + `pnpm-lock.yaml` 哈希（`runtime-artifact-attestation.ts:631-665`；条目路径必须 `node_modules/` 前缀，`:215-239`）。`sage-host/**`（`app-bundle.js`、host JS、`protocol.js`、`shell.cordis.patch.yml` overlay）是 profile 字节，但**不在** digest 内。overlay 的变化由 `overlayPolicyDigest`（P1-T36 增量）覆盖，不由 artifact digest 覆盖；UI/host JS 的变化不改变 descriptor（P1-T35）。
4. **上线顺序**：原文「先做 produce-inputs 门禁」只指落点取舍；上线顺序必须是先按 ADR-0326 D3 用当前装配重发布，再落门禁（第一次运行应为绿）。否则门禁上线即红，把已知断链变成打包阻塞。
