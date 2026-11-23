---
title: Wave M5 实测收口：候选插件 E3、CDP 视觉走查与 DMG-06 全链终验
doc_type: architecture
module: sage-shell
topic: wave-m5-acceptance-evidence
status: stable
created: 2026-11-23
updated: 2026-11-23
owner: self
source: human+ai
---

# Note · Wave M5 实测收口（PM13–PM15）

- ADR：[ADR-0531](../../../adr/ADR-0531.md)–[ADR-0535](../../../adr/ADR-0535.md)
- 状态：implemented（2026-11-23）

## Problem

Wave M1–M4 把「扩展 › 插件」三层投影、统一四视图市场、previewId 两阶段安装与打包态世代生命周期全部落地，但票据要求**实测证据**而非静态声明：候选插件兼容性必须真跑、UI 必须真窗走查、DMG 必须真机验收。

## Decision（按票据执行的验证事实）

1. **PM13 候选插件 E3 实测**：隔离根跑真实世代事务——`@nexscope/dsh-nexscope`（`status: ok`，`fiberPhase:active` + 8 个 `nexscope_*` 工具）、`@wxg-prc-cpg/browser-skill-dsh-plugin`（`status: ok`，`bsk_*` 工具经技能调用后装载）、`dsh-web-search-pro`（无 `engines.dsh`，`unknown`+`unverified`）。三者卸载后台账/补丁行/活动依赖/`node_modules` 零残留；注册表按实测回写并重生成 `plugin-market-registry.generated.ts`。
2. **PM14 CDP 视觉走查**：三视口（1280×840 / 1024×768 / 800×640）× 7 状态共 21 项，r5 全绿（`overflow=false`、`consoleErrors=0`、`pageErrors=0`）。走查揪出两个真实缺陷并修复：`dsh-app` scheme 拒绝 `/.sage/*` 查询串的全量 404（[ADR-0535](../../../adr/ADR-0535.md)，自 ADR-0477 起的潜伏缺陷）与世代克隆卸载残留（`node_modules` 未重建，[ADR-0534](../../../adr/ADR-0534.md) 后续修复 `04b12e9b`）。
3. **PM15 DMG-06 全链终验**：`produce-inputs`（pnpm-runtime arm64 裁剪、906 文件）→ `assemble`（44,691 文件全 arm64）→ `sign-local`（ephemeral `Sage Local Code Signing`）→ `dmg`（UDZO）→ `accept-dmg.mjs`：`kind=sage.packaged-acceptance.v1`、`passed=true`、绑定 `d2552c99`，首启装模板/同根重启复用/知识面 200、三组进程组清空、CDP 端口关闭、DMG 卸载。隔离根 packaged lineage 探针 PASS（安装→激活回读全真→toggle 往返→卸载零残留）。

## Alternatives considered

- 候选插件凭 registry 声明直接标 `verified`：否决——E3 实测才是唯一可信来源，`unknown` 如实保留。
- PM14 失败项按「环境噪声」放过：否决——catalog 404 是产品级缺陷，探针语法错误单独归因修复，两类证据分开记录。

## Consequences

- 交付物：`packaging-sage/release/Sage-0.1.16-internal-arm64.dmg`（641,655,034 B，`sha256:06a2e415d62dc6db885d5b6920ecd00bfc0e5dc2914dee12059ad225b8e8d118`）；验收证据 `packaging-sage/staging/dmg-06-acceptance-pm15-final-170201/acceptance-result.json`。
- 治理：`ADR-0531`–`ADR-0535`、`decisions.json`（535 篇）、`agent-modules.json` 新增 `EXT01`、票据 `PM01`–`PM15` 全部标注实测结果。
- 遗留：飞书迭代记录表投影需 `FEISHU_APP_ID/SECRET/BITABLE_APP_TOKEN` 环境变量，由 `scripts/sync-feishu-iterations.mjs` 按 `EXT01` upsert（凭据不落仓）。
