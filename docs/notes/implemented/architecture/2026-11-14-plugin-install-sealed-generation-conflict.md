---
title: 插件市场安装链调查——官方 installBundle 与物化世代 receipt 封印结构性冲突，运行时安装不可接线
doc_type: architecture
module: sage-shell
topic: plugin-install-sealed-generation-conflict
status: stable
created: 2026-11-14
updated: 2026-11-14
owner: self
source: human+ai
---

# 插件市场安装链调查（ADR-0479）

## Problem

ADR-0477 已把 registry、三层卡片、runtime inventory fold 落地，安装按钮按
设计诚实降级标「安装动作未接线」。收尾任务要求：找到 dsh 官方插件安装入口、
确定 Sage profile 的正确安装路径、最小可用接通，或者如实标缺并说明缺在哪。
两条硬约束：seller-protocol / translator 的安装 spec 必须逐字保留；「预装」
只能靠 registry 标注 + 装通验证，不许改 seed 依赖伪造。

## Decision

1. **官方安装面找到了，而且可达**：
   `vendor/dsh-desktop/deepseek-harness/packages/boot/plugin-manager/src/
   index.ts` 的 `PluginManager extends TypertRemoteService`，`@Remote` 方法
   齐全——`installBundle(spec, options?)`、`waitForInstall(requestId)`、
   `cancelInstall(requestId)`、`removeBundle(name)`、`setPluginEnabled(id,
   enabled)`、`inspect(spec)`。`ctx.pluginManager` 由 dsh-base 在
   profileContext 存在时挂载（bridge-endpoints.ts:1585-1590 注释与
   `ctx.get('pluginManager')` 实测可达）。`github:` spec 有原生支持
   （`checkGithubConnection(parsedForRegistry(spec))`）。
2. **但成功路径与世代封印结构性冲突**：`installBundle` 以 `profile.dir` 为
   cwd 跑 `pnpm add <spec>`，成功路径改写 `package.json` / `pnpm-lock.yaml`
   / `node_modules`，然后 `selectBundle(name, true)` + `reload()`（若名字
   已是依赖则返回 `'restart-required'`）。Sage 物化世代是 receipt 封印的：
   `readActiveProfile` 逐文件校验 checksum，`runtime-artifact-attestation`
   每轮对安装树做两次扫描比对 sealed digest。实测：在物化根 `/tmp/
   sage-reobs/root` 改 `package.json` 一字节，`inventory-probe` 立即拒绝
   `Error: sage shell: active profile file checksum does not match receipt:
   package.json`。**装好即作废**——不是缺一根桥线，是装了之后整个
   readiness/inventory 层按设计拒绝它。
3. **所以 Sage profile 的正确安装路径不是运行时动作**：第三方包安装是
   世代事务——staging 安装 → materialize 新世代 → attestation → 按
   ADR-0326 重发。这是构建侧/升级侧管线，需要自己的设计项；当前不存在
   任何 Sage 侧 CLI/端点把它走通。
4. **卡片保持诚实降级并把阻塞原因写名**：「安装动作未接线」保留，补一句
   具名原因（installBundle 写封印世代 → 下启动校验拒绝 → 真实链路须走
   新世代物化管线）。点击继续只透权限说明与安装 spec 原文；`extensions.ts`
   /`mcp.ts` 的 `cordis.local.patch.yml` 写入是声明层挂载，不冒充包装。
5. **具名失败面记录待管线实现时透出**：`ManagementFailure` 已定义
   `invalid-spec` / `incompatible-version`（带 incompatible 明细）/
   `ambiguous-install` / `not-bundle`，失败路径 `restoreFiles` 回滚
   package 文件；网络/超时经 `PackageResult.kind` + `failedAt` 分阶段。
   peer 判定单实现 npm 语义（ADR-0477 D4）将来在该管线内生效。

## Alternatives considered

- **直接桥接 installBundle 成端点**：否决。除未获 ADR-0477 授权外，成功
  路径必打穿 receipt + attestation 双封印，装完下次启动 readiness 全拒，
  比不接线更糟。
- **写 cordis.local.patch.yml 当安装**：否决。声明不下载包、不改 lockfile，
  是伪造成功。
- **改 seed 依赖冒充装通**：否决。「预装」= registry 标注 + 装通验证，
  seed 改动不产生安装证据。
- **为安装降级 attestation**：否决。attestation 是出货信任基座。

## Consequences

- 市场卡片继续如实标注「安装动作未接线」，并注明封印原因；无伪造成功。
- `github:nx9161/seller-protocol` 与
  `github:deepseek-ai/deepseek-harness#path:/packages/experimental/
  translator` 两个 spec 在披露层逐字透出（spec 断言已咬住）。
- 真正的第三方安装 = 新设计项：世代级安装管线（staging → 物化 →
  attestation → 重发），含 `incompatible-version` 透出与
  restart-required 生命周期；落地前任何「已安装」宣称均无效。

## Verification

- `desktop-extensions.spec.tsx` 15/15 绿（含「安装动作未接线」断言、两个
  github spec 逐字断言、runtime fold 证据性断言）。
- 封印实证：`/tmp/sage-reobs/root` 改 `package.json` 后 `inventory-probe`
  报 `active profile file checksum does not match receipt: package.json`。
- bridge 面实证：`extensions/plugin-inventory` 只过 `listPlugins` 裁剪行；
  全仓无 installBundle 端点（`grep -rn installBundle apps/sage-shell/src`
  无命中）。
