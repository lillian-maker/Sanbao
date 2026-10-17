---
title: ADR-0326 D3 重发布的可执行预演——本机能否跑通
doc_type: architecture
module: sage-shell
topic: matrix-republish-preflight
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# ADR-0326 D3 重发布的可执行预演

只读预演。**未执行** `inventory-probe` 或 `publish-session-controls`。未改
`publications/**`、`packaging-sage/**`、`src/**`。

## 结论

1. 两个工具都存在且参数齐全；重发布在本机**具备跑通条件**，但需要一个**全新物化的根**。
2. 本机现有两个带 active pointer 的已物化根，但它们的 `artifactSetDigest = 3520888f...`，不等于当前装配的 `e2244f57...`，不能用于当前装配的重发布。（**订正**：该比较跨类型；`e2244f57` 是 runtimeDescriptorDigest。P1-T45 实测 T17 根与当前装配字节相同，「不能使用」结论撤回，见文末 P1-T43 与 P1-T45。）
3. v1 基座可从 `3d074f09^` 恢复：三件 sealed 发布物 + revocation source。
4. 完整命令序列见第 5 节；每一步给出预期产出与失败症状。

## 1. `inventory-probe.mjs` 的完整调用方式

文件：`apps/sage-shell/scripts/inventory-probe.mjs`（77 行）。

1. 用法（`:1-10`、`:23-27`）：
   ```
   SAGE_ROOT=<已物化根> node scripts/inventory-probe.mjs <output.json>
   ```
   必须从 `apps/sage-shell` 运行（脚本按自身位置解析 `lib/`）。
2. 参数：`SAGE_ROOT`（必填）、`argv[2]` 输出路径（必填）。
3. 前置条件：
   - 根内存在 active profile pointer（`profile-current.json`）；缺失时报 `no active profile in the given root; run materialize first`，exit 1（`:28-32`）。
   - `lib/` 已构建（脚本 import `../lib/main/host-process.js` 等，`:6-17`）。
   - 纯 node 运行，不要用 `ELECTRON_RUN_AS_NODE`（第二次重发记录：Electron RUN_AS_NODE 下 `import 'electron'` 解析为 API 对象）。
4. 行为：起真实 `ShellHostProcess`（`:34-36`），组合 `RuntimeInventoryProvider`（`:37-58`），把 `{kind, descriptor, evidence}` 写到输出路径（`:60`）；`finally` 里 `host.stop()`。
5. 预期输出：`inventory available: descriptor=<urn> evidence=<urn>`，exit 0；或 `inventory unavailable: <code> (<reason>)`，exit 1（`:70-76`）。

## 2. `publish-session-controls.mjs` 的干跑方式

文件：`apps/sage-shell/scripts/publish-session-controls.mjs`。

1. 参数解析（`:40-48`）：
   - `--write`：落盘到仓内 `publications/` 并刷新 fixture；缺省为干跑。
   - `--refresh`：跨代重发模式，跳过两条 v1-round-trip 检查，要求 v1 基座（`:99-105`、`:84-91`）。
   - `--fixture <path>`：覆盖录制输入；路径经 `resolve`（`:48`）。
2. 干跑输出目录：`/tmp/pub-dry-<pid>/publications/`（`:187`）；干跑也会复制 revocation source（`:199-205`）。
3. 干跑命令：
   ```
   cd apps/sage-shell
   ELECTRON_RUN_AS_NODE=1 ./node_modules/.bin/electron scripts/publish-session-controls.mjs \
     --refresh --fixture /tmp/reobs-prev.json
   ```
4. 预期：三件重解析、4 规则单一 runtime pair、能力面一致、7 操作 target+registry dry-run、写出 loader round-trip 全部通过；最后打印 `dry run complete (pass --write to land)`。
5. 注意：`--write` 时刷新的是**仓内** `test/support/reobs-runtime-inventory.json`，即使输入来自 `--fixture`（`:246-248`）。

## 3. 本机是否有可用的已物化根

复用判据见 [已物化根的复用判据](2026-10-18-materialized-root-reuse-criteria.md)（C1-C4）；本节只保留实测读数与结论，不重复判据。是否可复用以该 Note 为准。

1. 有 active pointer 的根：
   - `/private/tmp/sage-t17-probe-bmpOLI`（generation `6525d8e6-...`）
   - `/Users/pray/sage-t17-root-VBNAcr`（generation `a9f52495-...`）
   两者的 `runtime-artifact-attestation.json` 均为 `artifactSetDigest = sha256:3520888f...`。
2. 当前装配的值是 `sha256:e2244f57...`（P1-T25，单包 `@etony668/dsh-task-board`）。（**订正**：这是 `runtimeDescriptorDigest`，不是 `artifactSetDigest`；当前装配的 `artifactSetDigest` 尚未直接测量，见文末 P1-T43。）
3. 因此现有根**不能**用于当前装配的重发布：用它们录制会把矩阵配到旧装配（3520888f），而不是当前装配。（**订正**：P1-T43 重写论证；P1-T45 实测 T17 根与当前装配的 artifact/owned digest 完全相同，「不能使用」结论撤回，见文末。）
4. 需要全新物化：`SAGE_ROOT=$(mktemp -d) node scripts/materialize.mjs`。（**订正**：P1-T45 起，新建根是可选做法，不是硬要求。）
5. `tmp/verify-*` 下的 `.sage-generations` 没有 active pointer，不能直接用。

## 4. v1 基座是否可恢复

`git ls-tree -lr '3d074f09^' -- apps/sage-shell/publications/`：

| 文件 | 大小 |
| --- | --- |
| `session-prompt.capability-registry.json` | 2398 B |
| `session-prompt.compatibility-matrix-bundle.json` | 1525 B |
| `session-prompt.matrix-revocation-source.json` | 455 B |
| `session-prompt.requirement-snapshot.json` | 4681 B |

三件 sealed 发布物均可恢复；revocation source 与 HEAD 同 blob（`14b0f22b`），不变。
HEAD 当前三件：registry 6934 B、matrix 2979 B、requirement 15998 B。

## 5. 完整命令序列（逐条可复制）

以下从仓库根开始；`SHELL=apps/sage-shell`。

### 第 0 步：前置

```bash
pnpm --dir apps/sage-shell run build
git status --porcelain   # 应清楚哪些改动会被 publications/fixture 覆盖
```

失败症状：`tsc` 报错；`lib/` 缺失会让两个工具 import 失败。

### 第 1 步：保存 HEAD 出版物与上一版 fixture

```bash
mkdir -p /tmp/republish-head
for f in session-prompt.requirement-snapshot.json session-prompt.compatibility-matrix-bundle.json session-prompt.capability-registry.json; do
  git show "HEAD:apps/sage-shell/publications/$f" > "/tmp/republish-head/$f"
done
git show HEAD:apps/sage-shell/test/support/reobs-runtime-inventory.json > /tmp/reobs-prev.json
```

失败症状：HEAD 路径不存在（分支不对）。

### 第 2 步：恢复 v1 基座

```bash
git checkout '3d074f09^' -- apps/sage-shell/publications/
```

失败症状：`pathspec did not match`（提交号错）。

### 第 3 步：等价证明（干跑）

```bash
cd apps/sage-shell
ELECTRON_RUN_AS_NODE=1 ./node_modules/.bin/electron scripts/publish-session-controls.mjs \
  --refresh --fixture /tmp/reobs-prev.json
```

预期：全部检查通过；输出目录 `/tmp/pub-dry-<pid>/publications`。

```bash
for f in session-prompt.requirement-snapshot.json session-prompt.compatibility-matrix-bundle.json session-prompt.capability-registry.json; do
  cmp "/tmp/republish-head/$f" "/tmp/pub-dry-<pid>/publications/$f" && echo "IDENTICAL $f"
done
```

失败症状：
- `ABORT: base round-trip drifted` / `re-observation descriptor digest moved`：fixture 不是上一版或基座不是 v1。
- `cmp` 非零：组合不保真，禁止继续。

### 第 4 步：全新根 + 重录制

若已有根满足 [复用判据](2026-10-18-materialized-root-reuse-criteria.md) 的 C1-C4，可直接使用该根，无需新建；否则执行下面的命令。

```bash
cd apps/sage-shell
ROOT=$(mktemp -d /tmp/sage-republish-root.XXXXXX); chmod 700 "$ROOT"
SAGE_ROOT="$ROOT" node scripts/materialize.mjs
SAGE_ROOT="$ROOT" node scripts/inventory-probe.mjs /tmp/reobs-new.json
```

预期：
- materialize：`profile <uuid> ready at ...`。
- probe：`inventory available: descriptor=<urn> evidence=<urn>`，exit 0。

交叉核对（门禁预检）：

```bash
GEN=$(node -e "console.log(require('$ROOT/profile-current.json').generation)")
node -e "
const a=require('$ROOT/harness/profiles/.sage-generations/$GEN/runtime-artifact-attestation.json');
const r=require('/tmp/reobs-new.json');
console.log(a.artifactSetDigest, r.descriptor.host.artifactDigest, a.artifactSetDigest===r.descriptor.host.artifactDigest ? 'MATCH' : 'MISMATCH');
"
```

失败症状：
- materialize：`ERR_PNPM_NO_OFFLINE_TARBALL`（store 缺包）。
- probe：`no active profile in the given root`（未物化）；`inventory unavailable: <code>`（Host 组合失败）；在 Electron RUN_AS_NODE 下运行会报 electron import 对象错误。
- MISMATCH：录制根不是当前装配，禁止发布。

### 第 5 步：发布（--write）

```bash
cd apps/sage-shell
ELECTRON_RUN_AS_NODE=1 ./node_modules/.bin/electron scripts/publish-session-controls.mjs \
  --refresh --fixture /tmp/reobs-new.json --write
```

预期：全部检查通过；`WRITE complete`；`re-observation fixture refreshed`。

失败症状：`refresh mode requires the v1 base publications`（第 2 步未做）；rule pairing / capability face / admission dry-run 失败（fixture 或基座错）。

### 第 6 步：重锚 + 验证

1. 按 ADR-0326 D4 重锚 spec 常量（第二次重发记录列了 4 个文件；从 shipped bundle 的 canonicalMatrix 逐条读出，不猜）。
2. `node scripts/test.mjs run`（全量）、`pnpm run gate`。
3. 重新打包（`packaging-sage`），真机发送验证：`send accepted` + `turn/end: completed`。

失败症状：spec 里旧 URN 常量失败；真机仍 `matrix-pair-not-found`（说明 fixture 与装配不匹配）。

## 6. 未证明

1. 本次**没有执行**任何命令；等价证明是否 IDENTICAL 未验证。
2. 现有 T17 根不能代表当前装配；必须以第 4 步的新根为准。
3. 重锚涉及的具体 spec 文件与常量未在本票展开，执行时按第二次重发记录与 shipped bundle 现值逐条处理。

## 订正（2026-10-18 · P1-T43）

1. **digest 类型**：`e2244f57` 是 **`runtimeDescriptorDigest`**（`urn:sage:runtime-descriptor:sha256:e2244f57...`），来自 compatibility probe（`src/main/session-prompt-compatibility.ts:128`、`:138`），不是 `artifactSetDigest`。`3520888f` 是 T17 根的 `artifactSetDigest`（来自其 `runtime-artifact-attestation.json`）。原文第 2 节与第 4 节把两者直接比较，属跨类型比较，该比较作废。
2. **重新论证「现有根不能用于当前装配」**：
   - T17 根来自更早的装配（t17），其 `artifactSetDigest = 3520888f`，与 fixture 记录的 `descriptor.host.artifactDigest = 09c1ae99` 不同；用它们录制不能复现 fixture 的观测。
   - 当前装配的 `artifactSetDigest` 已实测为 `sha256:3520888f...`（P1-T45，根 `tmp/t45-materialize.mfvNDf`），与 fixture 的 `09c1ae99` 不同；当前 `runtimeDescriptorDigest = e2244f57`（probe）也不同于 pin `b046e0f0`。
   - 结论**再次更正（P1-T45）**：T17 根的 `artifactSetDigest` 与 `ownedProfileDigest` 都与当前装配相同（`3520888f` / `a65a0942`），因此它们**可以**用于当前装配的录制；「必须全新物化」不再是硬要求，新建根只是可选做法。详见文末 P1-T45。
3. **artifactSetDigest 的覆盖边界**：它只覆盖 `node_modules` 递归条目 + 根 `package.json` + `pnpm-lock.yaml`（`runtime-artifact-attestation.ts:631-665`；条目路径必须 `node_modules/` 前缀，`:215-239`）。`sage-host/**` 是 profile 字节但不在其中。本 Note 的预演步骤不受影响（它们比较的是 materialized.artifactSetDigest 与 fixture 的 host.artifactDigest，同一类型）。

## 实测（2026-10-18 · P1-T45）

### 命令与根

```bash
ROOT_REL=$(mktemp -d tmp/t45-materialize.XXXXXX); chmod 700 "$ROOT_REL"
SAGE_ROOT="$(cd "$ROOT_REL" && pwd -P)" pnpm --dir apps/sage-shell run materialize
```

- 根（仓内相对路径）：`tmp/t45-materialize.mfvNDf`
- generation：`f184b056-2617-483c-bbdd-dc5c453944b3`
- 路径检查：`pwd -P` 与输入路径相同（无 symlink 组件）；mode 0700。
- materialize：exit 0；`Packages: +602`；`Done in 2.4s`。

### 实测值

| 字段 | 值 |
| --- | --- |
| `artifactSetDigest` | `sha256:3520888f787e3ca6bc5dd8b7072cb9d13bcd71e49de5f9432b284613831909b9` |
| `ownedProfileDigest` | `sha256:a65a09427b2e3c296ee32863ffbd1e886ca2003018f4faba376d8fb6b68b63f9` |
| `artifactAttestationDigest` | `sha256:c02dcd7cd74e4d919159e45d58acf13589082848d03c6539732962b2a7429992` |

与 fixture 对比：

- fixture `descriptor.host.artifactDigest = sha256:09c1ae99...`。
- 实测 `3520888f...` ≠ `09c1ae99...`：**当前装配与 fixture 记录不是同一世代**，门禁上线会红的前提成立（同类型比较，已实测）。

### 与 T17 根的对比（推翻了原结论）

| 根 | artifactSetDigest | ownedProfileDigest |
| --- | --- | --- |
| `/private/tmp/sage-t17-probe-bmpOLI` | `3520888f...` | `a65a0942...` |
| `/Users/pray/sage-t17-root-VBNAcr` | `3520888f...` | `a65a0942...` |
| 本次新建 `tmp/t45-materialize.mfvNDf` | `3520888f...` | `a65a0942...` |

三个根的两个 digest 完全相同。结论：

1. T17 根与当前装配在 owned profile 字节与 installed artifact set 上**相同**；此前「T17 根早于当前装配、不能用于录制」的判断错误，撤回。
2. 重发布可以使用 T17 根，也可以新建根；新建根只是 clean-room 选择，不是硬要求。
3. `runtime-effective`（默认 preset）与 Host live 观测仍是运行时事实；`inventory-probe` 对任一可用根启动 Host 时读取的是当前运行时，根的选择不改变这些值。

### 未验证

1. 本次只测了 attestation 的两个 digest；没有跑 `inventory-probe`，因此未验证 T17 根上的完整 descriptor 是否逐字段等于当前装配的观测。
2. `tmp/t45-materialize.mfvNDf` 作为证据保留在仓内 `tmp/`（临时产物，可清理）。
