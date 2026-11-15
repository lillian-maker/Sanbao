---
title: 插件市场 registry：策展三层卡片 + 目录发现代理读
doc_type: architecture
module: sage-shell
topic: plugin-market-registry
status: stable
created: 2026-11-14
updated: 2026-11-14
owner: self
source: human+ai
---

# 插件市场 registry：策展三层卡片 + 目录发现代理读

对应 ADR：[ADR-0477](../../../adr/ADR-0477.md)。

## Problem

T16 要求把「扩展-插件」页从观测壳改造成 Sage 自有插件市场。原页面把硬编码的 PPT/Superpowers/Context7 观测快照当市场数据展示，快照从未经验证，且页面无安装链路却挂着获取按钮。调研报告 §13 给出供给面事实：官方 experimental 插件的 npm `latest` 指向旧 train `0.0.1-rc.1`（必须从 `github:deepseek-ai/deepseek-harness#path:/packages/experimental/<name>` 装），`dsh-plugin-catalog` CDN 索引（CC0，约万级条目）可做发现源，`pluginManager` 已在宿主 profile 挂载但无桥接、无路由。需要一处诚实、可校验、由 registry 驱动的市场面。

## Decision

1. **registry 单一事实源**：`assets/plugin-market/plugin-market-registry.json` 收录首批策展条目（2 预装 `seller-protocol`/官方 `translator` + 6 推荐），每条显式声明 `tier/origin/trust/installSpec/peerRange/peerOk/credentials/permissions/ecomReason`；`scripts/plugin-market/build-plugin-market-registry.mjs` 生成 `apps/sage-shell/src/product/plugin-market-registry.generated.ts` 只读投影，`plugin-market-registry` 门禁校验 schema、pin（`harnessPeerVersion: 0.2.0-rc.2`）、枚举、installSpec allowlist（npm 名或 `github:` spec）、`peerNote` 具名理由与生成物字节一致。
2. **三层卡片 UI**：`plugin-market.tsx` 渲染预装/推荐/目录发现三层；每张卡展示信任徽标、来源、对 `0.2.0-rc.2` 的兼容性徽标、凭据与权限需求、电商场景一句理由。硬编码插件观测快照与对应详情页（ppt/superpowers/context7/context7-error）删除。
3. **目录发现走本机代理读**：新增 `GET /.sage/extensions/catalog`（local-system 准入族），main 侧 `plugin-catalog.ts` 抓取并校验 CDN 索引（format=1、条目上限、shape 校验）、短 TTL 缓存、`?q=`/`limit` 有界查询、按最近发布排序；每个条目用 `dsh-peer-compat.ts` 的 npm 语义 range 评估器预注 `peerStatus`。渲染器不能直接出网是产品边界的事实，代理读同时把「远端不可用」与「空目录」分开呈现。
4. **peer 判定单家**：`src/main/dsh-peer-compat.ts` 实现 node-semver 语义（AND 组、`||`、`-0` 脱糖上限与 prerelease-tuple 规则）——`0.2.0-rc.2` 仅在比较器显式带同元组 prerelease 时满足，这正是 `^0.1.x` 被 `0.2.x` 门禁拒绝的语义。vitest 跨检把 registry 里每条带 `peerRange` 的 `peerOk` 声明与评估器结果对齐。
5. **安装诚实降级 + 运行时实测折叠**：宿主 `ctx.pluginManager` 存在（`installBundle` 支持 build-script pending 与回滚），但安装动作仍无桥接端点、无路由；卡片「安装」只展开权限披露（installSpec + 权限 + 凭据 +「安装动作未接线」），不产生安装行为。作为独立事实面，新增只读 bridge 端点 `extensions/plugin-inventory`（`listPlugins` 裁剪行：entryId/moduleName/enabled/fiberPhase/patchId/readOnlyReason，`installBundle`/`setPluginEnabled` 不过桥），经 `main-session-satellites` 的 `pluginInventory` 端口折叠进 `/.sage/extensions` DTO 的 `runtime` 字段——与本地声明层 `entries` 分离，桥缺失/拒绝/不可读各落到具名 unavailable；卡片「运行时」一栏据此显示「运行时在位/未装载/未观测/目录不可用」，绝不把实测装载态当作安装能力。不向 `cordis.local.patch.yml` 写入来伪造安装。

## Alternatives considered

- **registry 数据直接写死在 tsx**：维持现状最省改动，但卡片内容无门禁可守、与事实漂移无人发现——否决。
- **渲染器直取 CDN**：product 边界禁止 renderer 出网，且远端 shape 无法校验即上屏——否决。
- **把安装写进 `/.sage/extensions`（POST）**：该路由矩阵登记为 GET-only 的只读声明层，写入不等于 package install + runtime activation，会伪造已安装状态——否决，安装链另立任务（T16c）。
- **peer 判定手写两个实现（emitter+renderer）**：一条事实两个家会漂移；改为单实现 + vitest 跨检 registry 声明——采纳。
- **官方插件按 npm 名安装**：npm `latest` 停在 `0.0.1-rc.1` 旧 train，门禁强制官方条目必须走 deepseek-harness GitHub path spec——采纳。

## Consequences

- 正面：插件市场有了可校验的策展面与真实目录发现；不可用/空/未验证/不兼容四态分离；registry 条目改动必经 emitter+gate。
- 负面/边界：安装动作仍待接线（无 `installBundle` 桥接与写路由）；运行时 fold 只读、只在宿主 provider 在场时答「在位」，provider 缺席一律具名 unavailable 而不是断言未装载；目录条目只做发现与预审，不构成可信安装源；`peerOk: unknown` 占多数的社区条目需 `pluginManager.inspect` 装前校验。
- 遗留：T16c 需设计 install 链路（大概率 protected-effect 准入 + `installBundle` 桥接）；catalog 代理目前单文件缓存、无磁盘持久化；运行时 fold 逐条覆盖 curated 条目与 Loader `moduleName` 的匹配规则（`===` 或 `/<name>` 后缀），真实装载名待装机验证。
