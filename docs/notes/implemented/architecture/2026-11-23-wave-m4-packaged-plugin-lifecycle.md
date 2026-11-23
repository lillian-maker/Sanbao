---
title: Wave M4（PM10–PM12）：打包态受控世代安装与插件启停/更新/卸载生命周期
doc_type: architecture
module: sage-shell
topic: wave-m4-packaged-plugin-lifecycle
status: implemented
created: 2026-11-23
updated: 2026-11-23
owner: self
source: human+ai
---

# Wave M4（PM10–PM12）实现记录

对应决策：[ADR-0534](../../../adr/ADR-0534.md)；票据：[PM10–PM12](../../../plans/2026-11-23-extensions-plugins-and-unified-market-tickets.md)。

## Problem

1. 打包态 `Sage.app` 在 `plugin-install.ts` 以 `plugin-install-packaged-unsupported` 硬拒绝社区插件安装——DMG 用户无法使用市场。
2. 已装插件无启停/更新/卸载生命周期；卸载与降级无法用「加法合并」表达。
3. 安装/更新失败无持久诊断，失败弹窗只有单条 code。

## Decision

按 ADR-0534 D1–D4 落地：

- `src/profile/packaged-plugin-generation.ts`（新）：克隆 ACTIVE 世代 → 应用目标依赖集 → 归一化 → 重签 attestation/overlay/receipt → 原子切换；失败清 stage 不动指针。
- `src/profile/plugin-generation-inputs.ts`：新增 `createDesiredSetPluginApplyInputs`（精确依赖集重写 + judge 子集 peer 复检）。
- `src/profile/materialize.ts`：导出 `validateSealedProfileReceipt`、`writeActivePointer` 等供克隆事务复用。
- `src/main/plugin-lifecycle.ts`（新）：`PLUGIN_READONLY_NAMES`、`isRegistrySpec`、`computeDesiredDependencies`、`fetchNpmLatest`（复用 `safe-fetch` SSRF 防护打固定 registry origin）、`updateVerdict`（稳定/非 deprecated/非 prerelease/`engines.dsh` pin）。
- `src/main/plugin-install.ts`：去掉打包态硬拒绝；`runGeneration` 双血统（dev seed 管线 / packaged 克隆事务）；新增 `toggle`/`checkUpdate`/`update`/`uninstall`；`appendPluginInstallLog` 有界日志；`activeDependencySpecs` 测试缝。
- `src/main/packaged-pnpm.ts`（新）：`ELECTRON_RUN_AS_NODE=1` 运行 `Resources/app/pnpm-runtime/bin/pnpm.mjs`，输出 64KiB 截断。
- `src/main/market/market-controller.ts` + `local-system-runners.ts` + `route-skeleton.ts` + `contracts.ts`：`action` 联合新增四个生命周期动作（键集 `action,name`），走同一 admitted write kernel，91 路由不变。
- `main-session-satellites.ts`：装配 `materializePackagedPluginGeneration`、`createPackagedPnpmInstall`（懒解析 login-shell PATH + HOME）、`resealedArtifacts=[GENERATION_MATRIX_OVERLAY_FILE]`。
- `packaging-sage/scripts/produce-inputs.mjs`：`node_modules/pnpm`（realpath 物化）→ `appRuntime/pnpm-runtime/`。
- `apps/sage-shell/package.json`：`pnpm@11.8.0` devDependency（与 packageManager pin 一致）。
- UI：`installed-plugins-section.tsx` 详情页新增生命周期操作组（更新/卸载二次点击确认）；`unified-market-board.tsx` 与 `monitor-and-search-pages.tsx` 各接一个 `runLifecycle`/`runPluginLifecycle` 调用同一 `postMarketV2Action`。
- **顺带修复（Wave 7 遗留缺陷）**：`dsh-peer-compat.ts` 的 `SAGE_DSH_PEER_VERSION` 仍钉在 `0.2.1-rc.5`，而 seed 与 `installed-profile-normalization` 已全面运行 `0.2.2-rc.5`（ADR-0525）。该陈旧常量会让 PM10/PM11 的 peer 校验与 `check-update` 判定面向错误基座（registry 重生成的 translator `peerRange: 0.2.2-rc.5` 亦因此被 `plugin-market.spec.ts` 机器复检判红）。已对齐为 `0.2.2-rc.5` 并按新 pin 重推导 `plugin-market.spec.ts` 真值表。

## Alternatives considered

- 复用 `materializeProfile`：否决（无 seed、从零 install 过慢）。
- toggle 重建世代：否决（remint 描述符即可，秒级 vs 分钟级）。
- 新增路由：否决（91 路由权威表硬约束）。

## Consequences

- 打包版插件安装/启停/更新/卸载与开发态语义对等；世代不可变、receipt 封印、原子激活、失败回滚两条血统一致。
- DMG 体积增加约 12.6MB（pnpm dist）。
- 测试：`wave-m4-plugin-lifecycle.spec.ts`（13 例）+ `plugin-install.spec.ts` 更新 + `wave-m3-market-routes.spec.ts` 生命周期路由覆盖。
