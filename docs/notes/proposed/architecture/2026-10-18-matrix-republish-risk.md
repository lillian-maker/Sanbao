---
title: matrix 重发布前的风险评估——会改什么、中间态破坏什么、多久做一次
doc_type: architecture
module: sage-shell
topic: matrix-republish-risk
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# matrix 重发布前的风险评估

只读评估。未执行任何 publish / inventory 命令。未改 `publications/**`、`src/**`、`test/**`。

## 结论

1. 六步序列只改仓内 6 类文件：4 个 publication、fixture、4 个 spec（其中 revocation source 无净变更）。
2. 第 2 步后的中间态（publications=v1、代码=HEAD）会让**全量测试与 gate 变红**；应用仍能启动，但 send / 控制操作保持拒绝。不会崩溃，但仓库处于已知不一致状态。
3. 回滚不需要新脚本：git 就是快照；最小方案是「前置检查 + 两条 `git checkout HEAD --`」。
4. 触发频率由 **descriptor 的输入**决定，不是「任何 profile 字节」：`COMPOSED_PACKAGES`、seed `package.json`/`pnpm-lock.yaml`、安装依赖、overlay 文件、capability registry 发布物、协议/启动常量变化触发；`src/product/**`（renderer bundle）与 `src/host/**` 的 JS 代码**不触发**（见第 7 节的更正）。运营上以「每次出货打包」为强制点，而不是每个提交。

## 1. 六步序列会修改的仓内文件

| 步骤 | 文件 | 性质 |
| --- | --- | --- |
| 2 | `apps/sage-shell/publications/session-prompt.capability-registry.json` | 换成 v1 |
| 2 | `apps/sage-shell/publications/session-prompt.compatibility-matrix-bundle.json` | 换成 v1 |
| 2 | `apps/sage-shell/publications/session-prompt.matrix-revocation-source.json` | 换成 v1（与 HEAD 同 blob，无净变更） |
| 2 | `apps/sage-shell/publications/session-prompt.requirement-snapshot.json` | 换成 v1 |
| 5 | 上述 4 个 publication | `--write` 改写为新一代 |
| 5 | `apps/sage-shell/test/support/reobs-runtime-inventory.json` | `--write` 刷新（`:246-248`） |
| 6 | `test/session-prompt-compatibility.spec.ts` | 重锚 URN 常量 |
| 6 | `test/session-prompt-dispatch.spec.ts` | 同上 |
| 6 | `test/session-prompt-persistence.spec.ts` | 同上 |
| 6 | `test/session-prompt-selection-ensure.spec.ts` | 同上 |

依据：上一次重发 `492591cb` 的实际变更集就是「矩阵包 + 4 个 spec + fixture + Note」；publisher 的 `--write` 会写三件再加 fixture（`:187-210`、`:246-248`）。requirement/registry 可能字节不变，但仍会被重写。

第 3、4 步只写 `/tmp`（干跑目录、临时根、重录制输出），不动仓库。

## 2. 第 2 步后的中间态会破坏什么

状态：`publications/` = v1（无 controls 世代），代码与测试 = HEAD。

### 现有 spec 会红

1. `test/session-prompt-compatibility.spec.ts:38-40` 硬编码 `MATRIX_ID acae2ffe…`、`BUNDLE_ID b7206236…`、`REVOCATION_SOURCE_ID 9837c233…`；v1 矩阵的 ID 不同 → 失败。
2. 其他加载 shipped publication 的 spec 同样会红：`session-controls-publication`、`session-prompt-target`、`session-prompt-registry`、`session-prompt-preflight`、`session-prompt-persistence` 等（共 10 个文件 import 三个 loader）。
3. `session-controls-publication.spec.ts` 还断言 controls 组合；v1 只有 1 entry / 1 operation（publisher 的 v1 guard，`:87`）。

### `pnpm run gate` 会红

1. `gate` 的 `sage-shell-quality` 依次跑 typecheck → build → test；全量 test 含上述 spec → 红。
2. 其他 gate 项（docs、ADR、packaging contracts）不受 publication 内容影响。

### 开发者此时启动应用会怎样

1. 启动不会崩：三个 loader 都能解析 v1 文件（`main/index.ts:325`、`:333`、`:291`）。
2. send 仍然被拒：v1 矩阵的 runtime pair 是旧世代的，当前装配永远 `matrix-pair-not-found`。
3. 控制操作（approval/pending/queue）不可用：v1 registry 没有这些 operation。
4. 结论：中间态是「应用可启动、发送与控制保持 fail-closed」，不是崩溃，但不能用来验收。

### 第 5 步后、第 6 步前

1. publications 已是新世代（与当前装配匹配），fixture 已刷新。
2. spec 常量仍是旧值 → 测试红；应用 send 可以配对成功（这是重发布的目的）。
3. 回滚或前滚都可以：继续做第 6 步，或 `git checkout HEAD -- publications fixture` 回到旧世代。

## 3. 回滚与快照

### 是否需要新脚本

不需要新脚本。git 已经提供快照；最小方案是两条命令 + 一个前置检查：

```bash
# 前置：这些路径必须干净，否则 checkout 会覆盖未提交内容
git status --porcelain -- apps/sage-shell/publications apps/sage-shell/test/support/reobs-runtime-inventory.json
# 回滚：恢复 publication 与 fixture
git checkout HEAD -- apps/sage-shell/publications apps/sage-shell/test/support/reobs-runtime-inventory.json
```

若已改 spec：追加 4 个 spec 路径到同一条 `git checkout HEAD --`。

### 额外建议

1. 第 1 步已把 HEAD 三件复制到 `/tmp/republish-head/`；保留它作为第二份证据。
2. 在**专用 worktree / 克隆**执行，或在没有其他会话读写仓内文件的时间窗执行。本仓是多会话共享工作树；第 2 步的 `git checkout` 会瞬时改变其他人读到的事实。
3. 执行前记录 `git rev-parse HEAD` 与 `git status --porcelain`，写进操作记录。

## 4. 时机约束：多久做一次

ADR-0326 的判据是「每次 profile 世代变化都需要同样的重发」。profile 的 owned file set 由
`src/profile/layout.ts` 定义：

1. `SEED_FILES`（`layout.ts:13`）：seed `package.json` / `pnpm-workspace.yaml` / `pnpm-lock.yaml` / `cordis.yml` / `cordis.patch.yml`。
2. `HOST_LIB_FILES`（`layout.ts:16-36`）：`host/*.js`、`product/*.js`，包括 `product/app-bundle.js`（renderer 构建产物）。
3. `COMPOSED_PACKAGES` 的 `package.json` / `cordis.patch.yml` / `lib/`（`layout.ts:58-66`、`:150-171`）。

因此：

| 变更 | 需要重发 | 触发的 descriptor 输入 |
| --- | --- | --- |
| 改 `COMPOSED_PACKAGES`（增删/升级包） | 是 | 安装后的 `node_modules` → `artifactSetDigest` → runtime half |
| 改 seed `package.json` / `pnpm-lock.yaml` / 依赖 | 是 | artifact set 的根引用与安装树 → runtime half |
| 改 `config/shell.cordis.patch.yml`（overlay） | 是 | `overlayPolicyDigest` → target semantic → target half |
| 改 capability registry 发布物 | 是 | capability face → descriptor 与 target semantic |
| 改协议/启动策略常量 | 是 | `protocolContractDigest` / `launchPolicyDigest` |
| 改 `src/host/**` 的 JS 代码 | 否 | 只进 `sage-host/`，不在 artifact set，也不进 overlay 摘要 |
| 改 `src/product/**` / renderer（`app-bundle.js`） | 否 | 只进 `sage-host/product/`，不在 artifact set |
| 改 `src/main/**`、`src/appservice/**` | 否 | 不在 profile owned set |
| 改 docs / tests / scripts / packaging | 否 | 不影响 descriptor |

频率结论：

1. **按出货**：门禁放在 produce-inputs，强制点是「每次产出 Sage 打包输入之前」。这是最小可行频率，也是 ADR-0326 的实际约束点。
2. **不按提交**：每个改 seed/装配/overlay 的提交都重发，会把一次数据发布绑到每次代码变更上，成本过高且无必要——只要在出货前校验即可。
3. **验证性发送**：任何真机 send 验收前，必须已经用当前装配重发过；否则必然 `matrix-pair-not-found`。
4. **UI-only 变更不触发**：`src/product/app/**` 打包进 `sage-host/product/app-bundle.js`，不在 artifact set，也不进任何 descriptor digest。上一版本文的「UI 改动每次都要重发」结论错误，已在第 7 节更正。

## 5. 风险排序与建议

1. **最高风险**：在共享工作树里执行第 2 步。建议专用 worktree 或静默窗口。
2. **次高**：未提交的本地改动被 `git checkout` 覆盖。前置检查必须做。
3. **中**：第 5 步后忘记重锚 spec，留下「应用可发、测试红」的状态。把第 6 步写进同一次操作清单。
4. **低**：中间态应用崩溃。实际不会；只是保持 fail-closed。

## 6. 引用

1. 上一次重发的变更集：`git show --stat 492591cb`。
2. spec 锚点：`test/session-prompt-compatibility.spec.ts:38-40`。
3. v1 guard：`scripts/publish-session-controls.mjs:84-91`。
4. `--write` 写三件与 fixture：`publish-session-controls.mjs:187-210`、`:246-248`。
5. profile owned set：`src/profile/layout.ts:13`、`:16-36`、`:58-66`、`:150-171`。
6. 启动加载 publication：`src/main/index.ts:325`、`:333`；矩阵分支：`src/main/session-prompt-compatibility.ts:132`。
7. 门禁全量 test：`AGENTS.md`「一条命令给 Sage 证据」与 `scripts/gate.mjs` 的 `sage-shell-quality`。

## 7. P1-T35 复核：UI 改动不触发重发（更正上一版结论）

### 代码事实

1. `artifactSetDigest` 的扫描面只有三处（`runtime-artifact-attestation.ts:632-665`）：
   - `profileDir/package.json`（`:632`）
   - `profileDir/pnpm-lock.yaml`（`:633`）
   - `profileDir/node_modules` 的递归条目（`:634`、`:669`）
2. 条目路径被强制限制在 `node_modules/` 下：`parseInstalledArtifactEntry` 对 file 与 symlink 都要求 `path.startsWith('node_modules/')`（`:218`、`:231`）。
3. `HOST_LIB_FILES` 被复制到 `profileDir/sage-host/<name>`（`layout.ts:259`，`HOST_DIR_NAME` 来自 `paths.ts`）。`product/app-bundle.js` 是 `HOST_LIB_FILES` 成员（`layout.ts:16-42`），因此落在 `sage-host/product/app-bundle.js`，**不在** `node_modules/`。
4. descriptor 的 host/harness `artifactDigest` 取 `projection.artifactSetDigest`（`runtime-inventory-provider.ts:431`、`:438`）。
5. descriptor 的其余字段也不来自 `app-bundle.js`：
   - `protocolContractDigest`：协议版本、fd、frame kinds、chunk bytes 常量（`:162-170`）；
   - `launchPolicyDigest`：启动策略常量（`:172-186`）；
   - `overlayPolicyDigest`：`ROOT_CONFIG_CONTENT` + `sage-host/shell.cordis.patch.yml` 的字节 + local patch（`:188-195`、`:603`）。

### 结论

1. 改 `src/product/app/**`（renderer）只会改变 `sage-host/product/app-bundle.js`，**不会**改变 `artifactSetDigest`，也不会改变任何 descriptor digest → **不需要重发**。
2. 改 `src/host/**` 的 JS 代码同样只进 `sage-host/`，不需要重发；除非同时改了 overlay 文件、协议/启动常量或 capability registry。
3. 因此我上一版的「UI 改动每次都要重发」结论**错误**，sage-71 基于它的采纳应撤回。真正的触发面见第 4 节的更正表。
4. 归因：`ownedProfileDigest` 覆盖 `sage-host/` 字节，但 descriptor 用的是 `artifactSetDigest`；两者不是同一事实。

### 对两个已有根的对照

1. `tmp/verify-materialize-ezCKdY`（02:07）：`artifactSetDigest = sha256:ba95af00…`。
2. `tmp/verify-p3t2-Vrv3WX`（02:14）：`artifactSetDigest = sha256:a1a07a7e…`。
3. attestation 文件**不持久化**扫描条目集：只保存 `ownedProfileDigest`、`artifactSetDigest`、`installerMetadataDigest`、`artifactAttestationDigest`（`runtime-artifact-attestation.ts:105-116`）。因此无法从落盘文件做条目 diff；判定由第 1 节的代码事实给出。
4. 两个根的 digest 不同，说明它们之间发生了 artifact-set 级变化（装配/依赖），但这与 `sage-host` 文件无关。

### 对门禁设计的含义

1. P1-T32 的门禁只比较 `artifactSetDigest`，能覆盖 `COMPOSED_PACKAGES` / seed / 依赖这一类，但**漏掉** overlay 与 capability face 引起 target-half 过期。
2. 若要把门禁补全，最小增量是再加两个比较：
   - 当前 profile 的 `overlayPolicyDigest`（用同一 `computeOverlayPolicyDigest`）与 fixture 的 `descriptor.overlayPolicyDigest`；
   - 当前 registry 发布物派生的 capability face 与 fixture 的 `descriptor.capabilities`。
3. 这两项都能在 produce-inputs 阶段离线计算，不增加 install 成本；但属于门禁的下一版范围，本票不实施。
