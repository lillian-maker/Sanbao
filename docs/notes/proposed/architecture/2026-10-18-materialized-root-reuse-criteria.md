---
title: 已物化根能否复用于重发布录制的判据
doc_type: architecture
module: sage-shell
topic: materialized-root-reuse-criteria
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# 已物化根能否复用于重发布录制的判据

只读分析。未执行 materialize / inventory-probe / publish。未改 `src/**`、`publications/**`。
`tmp/t45-materialize.mfvNDf` 作为证据保留。

## 结论

1. **只看 `artifactSetDigest` 不足以证明可复用。**
2. 可复用的最小判据是：**`artifactSetDigest` 与 `ownedProfileDigest` 都与当前装配相同**，根上没有 `cordis.local.patch.yml`，且 active pointer / generation 通过 `readActiveProfile` 校验。
3. 两个 digest 覆盖不同的事实：前者是 installed artifact set（`node_modules` + 根 `package.json` + `pnpm-lock.yaml`），后者是 owned copy-plan 字节（seed + `sage-host/**` + composed packages）。descriptor 同时依赖两者。
4. 建议把本 Note 作为这条规则的唯一家；preflight 与 procedure 只留链接，不复述判据。

## 1. 完整判据

一个根 `R` 可用于重发布录制，当且仅当下列全部成立：

| # | 判据 | 检查方式 | 依据 |
| --- | --- | --- | --- |
| C1 | `R` 有 active pointer，且 pointer 与 generation/receipt/attestation 自洽 | `readActiveProfile(resolveSagePaths({ home, root: R }))` 返回 generation | `paths.ts:15`（pointer 文件名）、`:170`、`:297`（pointer 字段校验）、`:309-323`、`:335-342`（receipt 哈希）、`:393-396` |
| C2 | `R` 的 `artifactSetDigest` = 当前装配产出 | 读 `runtime-artifact-attestation.json` 对比 | `runtime-artifact-attestation.ts:631-665` |
| C3 | `R` 的 `ownedProfileDigest` = 当前装配产出 | 同上 | `materialize.ts:220`（`snapshotOwnedFiles`）、`:77`（`computeOwnedProfileDigest`）、`:416` |
| C4 | `R` 根上没有 `cordis.local.patch.yml`（或其字节与录制时一致） | `test -e "$R/cordis.local.patch.yml"` | `runtime-inventory-provider.ts:611`、`paths.ts:26` |
| C5 | 架构一致（native payload 投影） | 由 C2 隐含；跨架构会改变 installed artifact set | `produce-inputs.mjs:488`（`projectKnownPlatformNativePayloads`） |

说明：

1. C1 是 inventory-probe 的硬前置：没有 active profile 直接 `no active profile` 退出（`inventory-probe.mjs:29-33`）。
2. C4 不在两个 digest 内：local patch 位于根目录（`${root}/cordis.local.patch.yml`），不是 profile generation 的 owned 文件；它进入 `overlayPolicyDigest`（`runtime-inventory-provider.ts:188-195`）。
3. `runtime-effective` 的默认 preset 与 `harnessVersion` 是 live 观测（`:637-667`、`:437`），不在任何根判据内；probe 启动 Host 时读取当前运行时。

## 2. 为什么必须两个 digest 都相等

### `artifactSetDigest` 覆盖什么

1. `profileDir/package.json` 的哈希（`runtime-artifact-attestation.ts:632`）。
2. `profileDir/pnpm-lock.yaml` 的哈希（`:633`）。
3. `profileDir/node_modules` 的递归条目（`:634`、`:669` 起）；条目路径必须 `node_modules/` 前缀（`:215-239`）。
4. 它对应 descriptor 的 `host.artifactDigest` 与 `harness.artifactDigest`（`runtime-inventory-provider.ts:431`、`:438`）。

### `ownedProfileDigest` 覆盖什么

1. `snapshotOwnedFiles` 对 copy plan 的条目取哈希（`materialize.ts:220`）；copy plan 由以下组成：
   - `SEED_FILES`（`layout.ts:13`）；
   - `HOST_LIB_FILES`（`layout.ts:16-36`），包括 `sage-host/**` 的 host JS、`product/app-bundle.js`、`protocol.js`、`shell.cordis.patch.yml`；
   - composed package 的 `package.json` / `cordis.patch.yml` / `lib/`（`layout.ts:58`、`:79`、`:82`、`:267-268`）。
2. 它对应 descriptor 中的 overlay 输入（`overlayPolicyDigest`，`runtime-inventory-provider.ts:188-195`、overlay 读取 `:603`），以及 PMAP 读取的 layer/预设清单（`runtime-inventory-pmap.ts` 的 `profileDir` 观察；预设清单 `runtime-inventory-provider.ts:286-296`）。

### 反例

1. **同 `artifactSetDigest`、不同 `ownedProfileDigest`**：`node_modules` 相同但 `sage-host/**` 不同。若差异在 overlay，`overlayPolicyDigest` 改变 → target half 失配；若是 UI/host JS，descriptor 不变（P1-T35），但 owned digest 不同说明根并非逐字节相同，不应作为「当前装配」的录制基线。
2. **同 `ownedProfileDigest`、不同 `artifactSetDigest`**：owned 文件相同但安装树不同（依赖升级、composed package 增删）→ `host/harness.artifactDigest` 改变 → runtime half 失配。

结论：两个 digest 互补，缺一不可。

## 3. 可执行检查命令

以下命令假设在仓库根执行，`SHELL=apps/sage-shell`；参考根用本次实测的 `tmp/t45-materialize.mfvNDf`。

```bash
ROOT=tmp/t45-materialize.mfvNDf   # 待检查根
REF=tmp/t45-materialize.mfvNDf    # 当前装配基线（P1-T45 实测）

for R in "$ROOT" "$REF"; do
  GEN=$(node -e "console.log(require('./$R/profile-current.json').generation)")
  node -e "const j=require('./$R/harness/profiles/.sage-generations/$GEN/runtime-artifact-attestation.json'); console.log('$R', j.artifactSetDigest, j.ownedProfileDigest)"
done

test -e "$ROOT/cordis.local.patch.yml" && echo 'local patch: present (overlay will differ)' || echo 'local patch: absent'

node --input-type=module -e "
import { readActiveProfile, resolveSagePaths } from './$SHELL/lib/profile/paths.js'
const p = resolveSagePaths({ home: process.env.HOME, root: process.argv[1] })
const a = await readActiveProfile(p)
console.log('active generation:', a?.generation ?? 'UNUSABLE')
" "$PWD/$ROOT"
```

判读：

1. 两个根打印的 `artifactSetDigest` 与 `ownedProfileDigest` 分别相等；
2. `local patch: absent`（或字节与录制时一致）；
3. active generation 非 `UNUSABLE`。

三项全部成立 → 可复用；任一不成立 → 不可复用，按 ADR-0326 D3 新建根或重发布。

## 4. 这条判据写进哪个 Note

1. **本 Note 是唯一家**：它是一条可复用规则，不属于某一次 preflight 或某一次 procedure。
2. `matrix-republish-preflight.md` 的「本机是否有可用的已物化根」一节应改为链接本 Note，并保留其实测读数（三根相同的证据）。
3. `matrix-republish-procedure.md` 的第 4 步应链接本 Note，不重复判据。
4. 本次硬约束只允许写本 Note，故上述两处链接是后续小改，不在本票执行。

## 5. 本次证据（P1-T45）

| 根 | artifactSetDigest | ownedProfileDigest |
| --- | --- | --- |
| `tmp/t45-materialize.mfvNDf` | `sha256:3520888f...` | `sha256:a65a0942...` |
| `/private/tmp/sage-t17-probe-bmpOLI` | `sha256:3520888f...` | `sha256:a65a0942...` |
| `/Users/pray/sage-t17-root-VBNAcr` | `sha256:3520888f...` | `sha256:a65a0942...` |

三者两两相同，T17 根满足 C1-C4，可复用。

## 6. 引用

1. pointer：`src/profile/paths.ts:15`、`:170`、`:297`、`:309-323`、`:335-342`、`:393-396`。
2. artifact digest：`src/profile/runtime-artifact-attestation.ts:631-665`、`:215-239`。
3. owned digest：`src/profile/materialize.ts:220`、`:77`、`:416`。
4. copy plan：`src/profile/layout.ts:13`、`:16-36`、`:58`、`:79`、`:82`、`:267-268`。
5. local patch / overlay：`src/main/runtime-inventory-provider.ts:611`、`:188-195`、`:603`；`paths.ts:26`。
6. probe 前置：`apps/sage-shell/scripts/inventory-probe.mjs:29-33`。
7. 实测读数：`docs/notes/proposed/architecture/2026-10-18-matrix-republish-preflight.md` 的「实测（P1-T45）」节。
