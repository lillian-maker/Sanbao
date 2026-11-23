---
title: 打包版首次启动内置模板 APFS 写时复制（cp -cR）提速记录
doc_type: architecture
module: sage-shell
topic: bundled-profile-apfs-cow-staging
status: stable
created: 2026-11-23
updated: 2026-11-23
owner: self
source: human+ai
---

# 打包版首次启动内置模板 APFS 写时复制（`cp -cR`）提速

- 日期：2026-11-23
- 对应 ADR：[ADR-0530](../../../adr/ADR-0530.md)
- 关联记录：[ADR-0332](../../../adr/ADR-0332.md)（内置模板升级切换）、[ADR-0527](../../../adr/ADR-0527.md)（0.2.2-rc.5 纯 arm64 打包）

## Problem

基座升级至 `0.2.2-rc.5`（含 `libreoffice-kit` 等依赖，共 43,526 个文件、约 `969M`）后，`apps/sage-shell/src/profile/bundled-profile.ts:274` 沿用 Node.js `fs/promises.cp` 逐字节拷贝内置模板，导致空数据根首次冷启动耗时长达 ~95 秒，超过 `accept-dmg.mjs` 默认 `90_000ms` 就绪阈值，也显著拉长新用户首启等待时间。

## Decision

1. 在 `apps/sage-shell/src/profile/bundled-profile.ts` 抽出 `copyProfileTreeForStage(source, stage)`：
   - 先显式拒绝已存在的目标目录（保留 `errorOnExist` 语义）。
   - 在 macOS（`process.platform === 'darwin'`）优先调用 `/bin/cp -cR`（利用 APFS `clonefile(2)` 写时复制，且 `-R` 原样保留相对符号链接，不解引用）。
   - 若跨卷或目标文件系统不支持克隆导致 `/bin/cp -cR` 非零退出，先清理半成品 `stage` 再无损回退至 `fs/promises.cp(..., { recursive: true, errorOnExist: true, verbatimSymlinks: true })`。
2. 保留拷贝后的全部完整性校验（`profileManifestSha256`、`readActiveProfile`、`verifyRuntimeArtifactAttestation`）与原子 `rename` 切换点不变。
3. 在 `bundled-profile.spec.ts` 增加单测验证 `copyProfileTreeForStage` 原样保留相对符号链接并拒绝覆盖已存在目标目录。

## Alternatives considered

- **调大 `accept-dmg.mjs` 默认超时掩盖 ~95 秒拷贝耗时**：否决。这是治标不治本，真实用户首次双击打开 `Sage.app` 仍会白等一分半钟。
- **直接从 `Sage.app` 包内只读运行而不拷贝到用户数据根**：否决。破坏 `cordis.local.patch.yml` 本地补丁重封代际与应用升级隔离边界。

## Consequences

- 正面：同卷 APFS 上 `969M` / 43,526 文件的首启模板暂存从 ~95 秒降至数秒级，`accept-dmg.mjs` 默认 `90_000ms` 超时即可轻松通过，同时显著节省磁盘物理写入量。
- 边界：跨不同物理卷（如外置盘运行 `.app`）时自动回退至 `fs/promises.cp`，行为安全退化且结果一致。
