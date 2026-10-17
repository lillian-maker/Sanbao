---
title: 装配过期门禁的原型实现设计——artifactSetDigest 必须依赖真实 install
doc_type: architecture
module: sage-shell
topic: assembly-staleness-gate-design
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# 装配过期门禁的原型实现设计

只读分析。未改 `packaging-sage/**`、`src/**`、`test/**`、`publications/**`。

## 核心答案

**「只物化不 install」不能得到可信的 `artifactSetDigest`。**

1. `artifactSetDigest` 由 `createRuntimeArtifactAttestation` 在 install 之后计算。
2. 扫描根是 `profileDir/node_modules`（`runtime-artifact-attestation.ts:634-653`）；目录缺失直接抛 `artifact-root-missing`（`:639-644`）。
3. digest 覆盖 `node_modules` 的完整条目集，加上根 `package.json` 与 `pnpm-lock.yaml` 的哈希（`:632-665`）。
4. 因此该值**构造上依赖 install 的产物**；跳过 install 既得不到值，也不可能与 fixture 可比。

结论：门禁必须复用一次真实 install。最便宜的可信做法是把它放在 `produce-inputs` 已经执行的那次物化之后，增量成本≈0。

## 1. `materialized` 是否有 `artifactSetDigest`

有。`MaterializedProfile`（`src/profile/materialize.ts:31-38`）包含：

- `artifactSetDigest`
- `artifactAttestationDigest`
- `manifestSha256`

`produce-inputs.mjs:465-499` 调用 `materializeProfile` 并拿到该对象；门禁可直接读取
`materialized.artifactSetDigest`，不需要再解析 attestation 文件。

对照 fixture：`test/support/reobs-runtime-inventory.json` 的
`descriptor.host.artifactDigest` 与 `harness.artifactDigest` 当前都是
`sha256:09c1ae99...`，与 `observedAt: 2026-10-13T04:10:49.917Z` 同代。

## 2. 跑一次要多久

### 现有物化路径

`produce-inputs.mjs:476-490` 的 install：

```
pnpm install --dir <stage> --prod --offline --frozen-lockfile --ignore-scripts --trust-lockfile --store-dir <store>
```

超时上限是 `PROFILE_TREE_PHASE_TIMEOUT_MS = 45 分钟`（`:33`），这是恶劣情况的上限，不是常态。

### 本机实测依据

本次会话的多次 materialize（store 已命中）读数：

- `Packages: +602/603`，`reused 601/602`，`Done in 2.1s–4.5s`（pnpm 安装段）。
- 完整 materialize（复制、compose、install、attestation 扫描、receipt、激活）在同一批运行中为个位数秒级；没有单独的扫描计时，但未接近超时。
- 冷 store 或网络路径不受 `--offline` 支持，会失败而不是变慢——`--offline` 把「慢」变成了明确的缺包错误。

估算：**热 store 下，门禁复用 produce-inputs 的物化时增量≈0（只读两个值）**。若要独立跑一次完整物化，量级是 2–5 秒安装 + 一次 `node_modules` 扫描，总计约 5–10 秒；冷缓存/大文件系统更慢，但不改变可信性结论。

## 3. 触发阶段

1. `produce-inputs` 是 Sage 内测打包的输入生产步骤，由 `packaging-sage/produce-inputs.sh` 调用（`produce-inputs.sh:41-45`），README 的手工命令见 `packaging-sage/README.md:112`。
2. **不在 CI gate 中**：`.github/workflows/` 只有 `gate.yml`，没有 `produce-inputs` 调用；`packaging-sage/tests/producer-contract-test.mjs:36` 也只是要求先手工产出输入。
3. 因此：每次 Sage 打包都会跑（这是出货必经步骤），但合并/推送前的 CI 不会跑。

## 4. 门禁设计

### 方案 A（推荐）：produce-inputs 内嵌检查

1. 时机：`produce-inputs.mjs:465` 的 `materializeProfile` 返回之后、复制 `profile-template` 之前（`:499-520`）。
2. 比较：
   - `materialized.artifactSetDigest`；
   - fixture `descriptor.host.artifactDigest`（= `harness.artifactDigest`）。
3. 不匹配：硬失败，打印两个 digest 与「执行 ADR-0326 D3」的指引。
4. 增量成本：0 次额外 install；只读两个值。
5. 覆盖：每次真正出货前都会触发；能拦住「装配变更但未重发」的出货。
6. 不覆盖：CI 合并前；以及 Host 契约/行为配置变化而 profile 字节不变的情形（artifact digest 不变）。（**订正**：`sage-host/**` 是 profile 字节但不在 artifactSetDigest；见文末 P1-T43。）

### 方案 B（可选）：pre-push gate 的独立物化

1. 时机：`pnpm run gate` / `gate:full` 中的一个新检查项。
2. 成本：一次完整 materialize + install（热 store 约 5–10 秒）加入 gate 时长；需要 store 可用；失败模式与 produce-inputs 相同。
3. 收益：把发现时间前移到推送前，而不是等到打包。
4. 取舍：gate 的 quick 预算有限（`scripts/gate.mjs` 注释提到单轮约 44 秒）；加入一次 install 会显著增加常态成本。只有在「打包不是每次变更的必经路径」时才值得。

### 方案 C（否决）：只物化不 install

1. 不可行：`artifactSetDigest` 以 `node_modules` 为根（见核心答案），缺目录即 throw。
2. 若改为比较 `ownedProfileDigest`（copy plan 的字节集），确实可以在 install 前得到；但 fixture/descriptor 记录的是 `artifactSetDigest`，两者不是同一事实，不能直接比较。
3. 若要让 `ownedProfileDigest` 成为门禁判据，需要把它写入 fixture/发布物并维护第二个判据；这是新的发布契约，超出本设计。

### 排序

1. **先做方案 A**：零增量成本、可信、覆盖出货主因。（**订正**：这里的「先做」指 A/B/C 取舍；上线前必须先完成 ADR-0326 D3 重发布，见文末 P1-T43。）
2. **按需做方案 B**：只有当需要「合并前」而非「打包前」发现时才加。
3. **不做方案 C**：不可信或无判据。

## 5. 关键引用

1. `materialized.artifactSetDigest` 字段：`src/profile/materialize.ts:36`。
2. attestation 扫描根与 digest 组成：`src/profile/runtime-artifact-attestation.ts:632-665`；缺根 throw：`:639-644`。
3. produce-inputs 物化调用与 install：`packaging-sage/scripts/produce-inputs.mjs:465-499`。
4. 现成 timeout 上限：`produce-inputs.mjs:33`（45 分钟，非常态）。
5. 热 store 实测：本次会话 materialize 日志 `Done in 2.1s–4.5s`（`Packages: +602/603`）。
6. fixture：`apps/sage-shell/test/support/reobs-runtime-inventory.json`（`host/harness.artifactDigest = 09c1ae99...`，`observedAt 2026-10-13`）。
7. CI 面：`.github/workflows/gate.yml`；produce-inputs 不在其中。

## 订正（2026-10-18 · P1-T43）

1. **覆盖边界**：原文第 4 节方案 A 的第 6 条说「Host 契约/行为配置变化而 profile 字节不变的情形」不覆盖。该表述把边界画在「profile 字节」，过宽。`artifactSetDigest` 实际只覆盖 **installed artifact set**：`profileDir/node_modules` 递归条目 + 根 `package.json` 哈希 + `pnpm-lock.yaml` 哈希（`src/profile/runtime-artifact-attestation.ts:631-665`；条目路径必须 `node_modules/` 前缀，`:215-239`）。`sage-host/**`（`app-bundle.js`、host JS、`protocol.js`、`shell.cordis.patch.yml` overlay）是 profile 字节，但不在其中。
   - Host JS / UI 的变化不在 digest 内，但也不改变 descriptor（P1-T35），所以对 pair 无影响。
   - overlay 的变化不在 digest 内，但会改变 `overlayPolicyDigest`；由 P1-T36 的增量覆盖，不属于方案 A。
2. **上线顺序**：原文第 4 节排序的「先做方案 A」只指 A/B/C 取舍。上线顺序必须是：先按 ADR-0326 D3 用当前装配重发布，再落门禁；否则门禁上线即红，把已知断链变成打包阻塞（与 implementation Note 一致）。
