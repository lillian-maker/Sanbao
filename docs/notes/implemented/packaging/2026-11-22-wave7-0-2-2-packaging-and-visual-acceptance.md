---
title: 0.2.2-rc.5 原生二进制平台投影扩展、Sage.app 装配验真与 Electron 真窗视觉验收记录
doc_type: architecture
module: packaging-sage
topic: wave7-0-2-2-packaging-and-visual-acceptance
status: stable
created: 2026-11-22
updated: 2026-11-22
owner: self
source: human+ai
---

# 0.2.2-rc.5 原生二进制平台投影扩展、Sage.app 装配验真与真窗视觉验收

- 日期：2026-11-22
- 对应 ADR：[ADR-0527](../../../adr/ADR-0527.md)
- 关联记录：[ADR-0525](../../../adr/ADR-0525.md)（B01 基座升级）、[ADR-0526](../../../adr/ADR-0526.md)（B02–B03 能力准入）、[执行票据](../architecture/2026-11-22-wave7-b01-runtime-foundation-0-2-2.md)

## Problem

在将运行基座升级至 `0.2.2-rc.5` + `cordis@4.1.0` 并执行真实内测打包（`packaging-sage/produce-inputs.sh --replace`）时，`validate-mach-o.mjs` 拦截了两处上游新引入的多平台混合预编译载荷：

1. `@deepseek-ai/dsh-experimental-cua-macos@0.2.2-rc.5` 在同一 npm 包内同时分发了 `native/bin/darwin-arm64/` 与 `native/bin/darwin-x64/`（含非 `arm64` Mach-O 助手程序）。
2. `@deepseek-ai/dsh-office-kit@0.2.2-rc.5` 嵌套的 `@deepseek-ai/libreoffice-kit@0.2.3` 在 `frame-forwarding/prebuilds/` 下同时分发了 `darwin-arm64`、`darwin-x64`、`win32-arm64` 与 `win32-x64`（含 `x86_64` Mach-O 与 Windows PE 载荷）。

若只在打包脚本单边清理，会导致开发者物化根与打包模板的 `artifactSetDigest` 漂移并引发 `matrix-pair-not-found`。

## Decision

1. **单一真源扩展 `installed-profile-normalization.ts`**：在 `projectKnownPlatformNativePayloads` 中新增精确版本/路径的 `DSH_CUA_MACOS_PLATFORM_PROJECTION`（`0.2.2-rc.5`，保留 `native/bin/darwin-arm64`，删除 `native/bin/darwin-x64`）与 `LIBREOFFICE_KIT_PLATFORM_PROJECTION`（`0.2.3`，保留 `frame-forwarding/prebuilds/darwin-arm64`，删除 `darwin-x64`/`win32-arm64`/`win32-x64`），开发者 `materialize` 与 `packaging-sage` 共享同一裁剪函数。
2. **重封纯净 `arm64` 兼容矩阵**：基于裁剪后的 `0.2.2-rc.5` 物化根重新运行 `inventory-probe.mjs` 与 `refresh-session-matrix.mjs --write`，产出 `artifactSetDigest = sha256:5497322f…`、`matrixId = fdf14954…`、`bundleId = 5f4563da…`，开发者根与打包模板均实现 `covered-by-shipped` 精确配对。
3. **完成真机 Electron 视觉走查与未签名 `Sage.app` 装配验真**：
   - 真机 CDP 走查 `1280×840` 窗口验证：`consoleErrors = []`、`pageErrors = []`、`overflow = false`、侧栏实测宽度 `256px`、9 分类联邦搜索、`GitHub` 帧 46 一站式访问凭据框及「设置 › 安全」`0.2.2` 沙盒/Worktree/CUA 锁定区渲染清晰。
   - 打包链全通：`produce-inputs.sh --replace`（43,526 文件、16/16 `arm64` Mach-O）→ `producer-contract-test.mjs` PASS → `assemble.sh --replace` 产出 `packaging-sage/staging/Sage.app`（44,239 文件，bundle identity 验过）→ `sign.sh --plan` 校验 31/31 目标并生成签名计划（本机交互式 Keychain 签发留待用户按需执行 `sign-local.sh --execute`）。

## Alternatives considered

- **放宽 `validate-mach-o.mjs` 允许 `x86_64` / Windows PE 文件混入 `arm64` 应用包**：否决。破坏 `arm64` 单架构打包与签名计划闭环红线。
- **仅在 `packaging-sage/scripts/produce-inputs.mjs` 中删除非目标架构目录**：否决。违背 `ADR-0391` 单一归一化定义，导致本地 `materialize` 与打包模板 `artifactSetDigest` 失配。

## Consequences

- 正面：`0.2.2-rc.5` 的开发者物化根与 `packaging-sage` 生产输入完全同源配对，`Sage.app`（`0.1.16` `arm64`）全链装配与签名计划一次通过，零异架构残留。
- 边界：本地自签与 DMG 封装需交互式通过 macOS SecurityAgent，暂未在本无头代理会话中调用 `sign-local.sh --execute`。
