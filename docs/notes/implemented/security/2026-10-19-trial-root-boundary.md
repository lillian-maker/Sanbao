---
title: trial 根边界——marker、fail closed 与 policy 隔离（实施记录）
doc_type: architecture
module: security
topic: trial-root-boundary
status: stable
created: 2026-10-19
updated: 2026-10-19
owner: self
source: human+ai
---

## Problem

ADR-0371 的 trial seam 在磁盘上不留痕迹，只写一份生成 policy，写进的是生产也在读的
`$SAGE_ROOT/organization-policy.json`。两个隔离缺口：

1. 关闭 `SAGE_TRIAL_MODE` 后无人清理这份 policy；下一次生产启动读到它，把生成的 `roleRefs`
   绑到当次登录的 `identityHandle` —— 真实身份继承 trial 期 owner grants。
2. trial 启动遇到「有 active profile、无 policy、无 marker」的根（生产安装供给 policy 之前的
   形态）会静默占用。

第二个缺口是 sage-bf 的只读设计复核点名的；第一个由同一轮对抗复核复现。两者同属「模式边界
只做了一半」。

## Decision

见 [ADR-0374](../../../adr/ADR-0374.md)。实现落点：

- 新模块 `apps/sage-shell/src/main/trial-root-marker.ts`：marker 的读写。`lstat` 判类型（symlink
  判 invalid），内容按 `schemaVersion` / `mode` / `createdAt` 三字段**值**精确校验——多余键不判
  非法（`schemaVersion` 已钉版本，保留前向兼容）；写入 tmp+rename、`0600`；已存在且合法时不改写。
- `apps/sage-shell/src/main/trial-mode.ts`：`decideTrialRoot`（纯函数，判据矩阵）+
  `readTrialRootFacts`（四个 fs 事实）+ `prepareTrialRoot`（rename 迁移 + 写 marker）。
  `provisionTrialPolicy` / `trialPolicyExists` 改指向 `trialOrganizationPolicyFile`。
- `apps/sage-shell/src/profile/paths.ts`：新增 `trialOrganizationPolicyFile`。
- `apps/sage-shell/src/main/index.ts`：bootstrap 在 `resolveSagePaths` 之后、
  `ensureSageDirectoriesSync` 之前判定并 `app.exit(2)`；`main()` 用 `activePolicyPath` 统一
  7 处 policy 接线；trial 激活块先 `prepareTrialRoot` 再 `provisionTrialPolicy`。

### 一处偏离派单规格，理由必须留痕

派单原文的 `production-root-detected` 判据是「trial 启动遇到有 active profile、无 policy、
无 marker 的根」，未区分构建形态。直接实现会让**未打包 dev 根**全部被拒——
`scripts/materialize.mjs` 产出的根天然是「有 profile、无 policy」。这会让所有未打包 trial
运行失效，与 ADR-0371 的适用面冲突。

因此该条只对 `app.isPackaged` 生效：打包 trial 产物遇到上述根才算 production 根。
单测里两条用例分别钉住「打包 → 拒绝」与「未打包 → 接受」。

## Verification

单测（`node scripts/test.mjs run test/trial-mode.spec.ts` → 50 passed，退出码 0）覆盖：

- 正例 4：trial 新根、trial 重启（marker present）、production 无 marker、未打包 trial 遇
  materialized dev 根。
- 反例 4：production 遇 marker、marker 非法（trial 模式）、marker 非法（production 模式）、
  打包 trial 遇 production 根。
- marker 2：0600 + 重启保 `createdAt`；symlink 与坏 body 判 invalid。
- 迁移 2：rename 迁移 + marker；迁移中断后恢复、不双写。

真机（dev Electron，`npx tsc` + `build-renderer.mjs` 产物，一次性 0700 根）：

> **读数留存状态：一次性读数，无 stdout / stderr / 根快照 / 重放脚本入库。**
> 下表与下文「差分取证」段的读数都是文字转述，`git ls-files` 无对应证据文件。
> 按「不接受口头验收」的判据，它们**不能独立复核**——需要复核时按下列参数重跑。

重跑参数：

1. 构建：`cd apps/sage-shell && npx tsc && node scripts/build-renderer.mjs`。
2. 根构造：`mkdir -p <root> && chmod 0700 <root>`，`SAGE_ROOT=<root>`（必须是全新空目录，
   `tmp` 下非 `/tmp` 符号链接路径）。
3. 场景切换：写/删 `<root>/trial-root.json`（schema `sage.trial-root.v1`，`mode: trial`）
   与两份 policy 文件来构造每一行。
4. 启动：`SAGE_ROOT=<root> Electron .`（trial 场景另加 `SAGE_TRIAL_MODE=1`），记录退出码与
   stderr 全文。
5. 采集：退出后 `ls -la <root>` 快照、`shasum -a 256 <root>/*.json`。

| 场景 | 命令 | 读数（转述，无留存） |
|---|---|---|
| production 遇 marker | `Electron .`（无 trial env） | `EXIT=2`，stderr `refusing to start — trial-root-marker-present`，根内仍只有 marker |
| marker 非法 | 同上，marker `mode: production` | `EXIT=2`，`trial-root-marker-invalid` |
| 旧 trial 根迁移 | `SAGE_TRIAL_MODE=1 Electron .` | 启动：`trial mode active (unpackaged)`；`organization-policy.json` 消失，`trial-organization-policy.json` 与 `trial-root.json` 出现 |
| 迁移后 production 启动 | 无 trial env | `EXIT=2`，`trial-root-marker-present` |
| trial 重启 | `SAGE_TRIAL_MODE=1` | marker `createdAt` 不变（`2026-10-18T16:09:23.985Z`）；policy `validFrom` 刷新（`...16:10:35.399Z`） |

未运行：

- **打包 trial 产物**的真实启动（`product.trialBuild: true`）——需要重产 staged app；本轮只有
  源码侧读数。`production-root-detected` 因此只有单测证据。
- 真实 OIDC 登录后的 policy 读取路径——未登录环境无法验证「生产读不到 trial policy」的反向
  断言，只有文件隔离这一结构性事实。

## 一处过程记录

真机第一次启动卡住 120 秒没有输出：`assertDesktopBundleAvailable()` 在 marker 判定**之前**
抛出（`lib/product/app-bundle.js` 被 `tsc` 覆盖后缺失），错误对话框挂住进程。补 renderer bundle
后复跑即通过。教训：`assertDesktopBundleAvailable` 位于 `resolveSagePaths` 之前，任何 dev 启动
验证都必须先确认 `lib/product/app-bundle.js` 存在，否则读到的是「缺件」而不是要验证的判据。

## Alternatives considered

见 ADR-0374。补充两条实现层取舍：

- **把 marker 判定放进 `readTrialRootFacts` 里一起拒绝**：会让纯函数不可测。拆成
  decide（纯）+ facts（fs）+ prepare（写）三层，单测无需真根即可覆盖全部拒绝分支。
- **迁移时 copy 后删除**：中断会留下两份文件。rename 是原子的同目录操作，且天然满足「不得
  双写」。

## Consequences

- 生产启动遇 trial 根拒绝（退出码 2，零写）。操作者要回到生产须换根或显式删除 marker。
- 旧 trial 根首次 trial 启动时迁移：生产路径上的 trial policy 消失。
- 未打包 dev 根不受 `production-root-detected` 影响。
- marker 不是防篡改证据；它记录「被 trial 认领过」。防篡改属于 attestation 面。

## 追加（2026-10-19）：adoption 的第二次 canonical 检查（ADR-0374 D5）

### 缺陷

`decideTrialWorkspace` 判的是**原始 candidate**，返回值也是原始路径；`createWorkspaceAdoption`
自己再 `realpath` 一次，结果直接成为 `workspace/create` 的参数。两次解析之间把 symlink 翻面，
一个已被接受的路径就落进了数据根。

### 差分取证（红）

「先红后绿」的红跑被安全分类器拒绝：它把「临时把源里的重叠检查改成 `if (false && ...)`」判为
削弱安全控制。判定正确，我没有绕行。

改用不改动仓库的差分取证：任务 2 提交时 `lib/` 恰好还是修复前的编译产物（
`lib/main/workspace-adoption.js` 中 `workspace-overlaps-sage-root` 零命中）。用该旧构建跑同一
翻面场景（root 0700、`INSIDE=root/harness`、`LINK` 先指根外再指 `INSIDE`）：

```
OLD_BUILD_HOST_CALLS= [{"endpoint":"workspace/create",
  "payload":[{"path":".../sage-root/harness"}]}]
```

即：**旧实现在翻面后把数据根的后代作为工作区路径发给了 Host**。缺陷成立。

### 绿

新用例（`test/workspace-adoption.spec.ts`）两条，`--reporter=verbose` 确认已执行：

```
✓ refuses when the link now points inside the data root
✓ adopts the same flow when the link stays outside the data root (positive control)
```

断言：`outcome.state === 'refused'`、`code === 'workspace-overlaps-sage-root'`、`bridge.calls`
为空；阳性对照证明翻面是唯一自变量（不翻面时同一流程 adopted，Host 收到根外 canonical 路径）。

### 实现

- `trial-mode.ts` 导出 `overlapsDataRoot`（`isSameOrAncestor` 的公开拼写），pick 侧与 adoption
  共用同一条双向判据，不写第二份。
- `WorkspaceAdoptionPorts` 新增 `sageRoot: string`，由 `index.ts` 传 `paths.root`；不从环境变量读。
- `workspace-adoption.ts` 在 canonical 校验之后、`readWorkspaces`/Host 调用之前重查；数据根
  canonical 解析失败返回 `workspace-root-unavailable`。

验证：`node scripts/test.mjs run test/workspace-adoption.spec.ts test/trial-mode.spec.ts` →
2 files / 77 tests passed，EXIT=0；`npx tsc --noEmit` → EXIT=0。
