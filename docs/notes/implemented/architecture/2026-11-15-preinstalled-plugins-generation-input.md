---
title: 预装插件走构建期世代输入——seed 依赖 + OV 挂载（批次 A：seller-protocol 点亮，translator 具名阻塞）
doc_type: architecture
module: sage-shell
topic: preinstalled-plugins-generation-input
status: stable
created: 2026-11-15
updated: 2026-11-15
owner: self
source: human+ai
---

# 预装插件真实点亮（批次 A）：构建期世代输入路径

对应决策登记：[ADR-0482](../../../adr/ADR-0482.md)。

## Problem

ADR-0479 裁定运行时 `installBundle` 与物化世代封印冲突，卡片保持「安装动作未接线」。
收尾要求把首批预装插件真实点亮。已裁定路径：**插件代码作为依赖进
`apps/sage-shell/seed/package.json` + OV（`config/shell.cordis.patch.yml`）挂载组合行**
——依赖与挂载都是物化输入，receipt/attestation 覆盖的就是这份输入，不产生封印外写入。

两个候选：

- `dsh-plugin-seller-protocol`（`github:nx9161/seller-protocol`，registry 条目
  `seller-protocol`）：仓库 package.json 真实包名 `dsh-plugin-seller-protocol@1.0.0`，
  `dsh.bundle.patch` 形态，内嵌单条 insert 行；本体 `lib/dsh-plugin.js` 是 function
  plugin（`name`/`inject: ["systemPrompt"]`/`apply`），零依赖零 peer，纯
  `ctx.systemPrompt.context` 注入。`systemPrompt` 服务由 web-app bundle 层的
  `system-prompt` 行提供，inject 可满足。
- `@deepseek-ai/dsh-experimental-translator`（registry 条目 `translator`，spec
  `github:deepseek-ai/deepseek-harness#path:/packages/experimental/translator`）：
  pin 的 0.2.0-rc.2 vendor 树里**不存在该包**（translator 在 0.2.1 train 才出现）。

## Decision

1. **seller-protocol 点亮**：seed `pnpm add github:nx9161/seller-protocol`（lockfile
   记录 tarball `83521b51…`）；OV insert 行
   `{id: dsh-plugin-seller-protocol, name: dsh-plugin-seller-protocol}`——与其自带
   bundle patch 的行一致，绕过 bundle 壳直挂插件，语义等价、层数更少。
2. **translator 具名阻塞，不装**：
   - `github:...#path:` spec 实测报 `ERR_PNPM_WORKSPACE_PKG_NOT_FOUND`——包内
     deps/peers 全是 `workspace:*`/`workspace:~`，仓外不可解析；且 `main:
     lib/index.js` 指向构建产物，`lib/` 在 harness 仓库 gitignore，git 拉取无产物、
     allowBuilds 又禁 git 依赖的构建脚本，装上即死件。
   - npm 退路同样不成立：最早发布版 `0.2.1-alpha.2`（无 0.2.0 train 版本）peers 全部
     精确钉 `0.2.1-alpha.2` + `cordis ~4.0.5-alpha.1`（本pin cordis 4.0.4）；实测
     `pnpm peers check` 报 9 条 unmet，`evaluatePluginCompatibility`（runtime
     0.2.0-rc.2）判 incompatible、`exempted:false`——启动期 `prepareProfileEntries`
     preflight 会把挂载行 disable，点亮为假。
   - 正确安装语义 = 基座 pin 升到 ≥0.2.1 train（ADR-0006 观察窗流程），属独立决策。
   - registry 如实改写：`peerOk: "incompatible"`、`peerRange: ">=0.2.1-alpha.2"`、
     peerNote 写明双路径阻塞；条目保留 preinstalled tier（指定预装位仍在）。
3. **registry `name` 对齐 Loader moduleName**：seller-protocol 改为真实包名
   `dsh-plugin-seller-protocol`——卡片「运行时」行靠 `moduleName` 精确匹配 Loader 行，
   用 repo 名作 name 会让已装载事实匹配不上。translator 记 `dsh-experimental-translator`
   （`@deepseek-ai/` scope 前缀被 product-boundary 门禁词法禁止入生成物，scope 信息由
   installSpec 与 peerNote 携带）。homepage 同时修正为 `tree/master`（上游默认分支是
   master 不是 main）。
4. **卡片诚实态**：runtime fold 报 enabled 的条目，「安装」按钮改为 disabled
   「已装载」——已装载插件不再给出不产生行为的安装 affordance。
5. **世代输入变化触发 ADR-0326 重发**（程序第五次执行）：组件集漂移 →
   artifactSet `5f04c91d…` → `391dd31d…`、runtimeDescriptor `2fc205e8…` →
   `818e309d…`。按先例执行：恢复 v1 基座（`3d074f09^`）→ 旧 fixture 干跑
   `--refresh` 四件与出货物逐字节 IDENTICAL（等价证明）→ 新根
   `/private/tmp/sage-probe-market`（gen `258ca953`）inventory-probe 重观测 →
   `--refresh --fixture --write` → spec 重锚。matrix bundle `73fb17de…` →
   `ceee49bf…`、matrixId `316bce5d…` → `079066a1…`、四规则重钉 `818e309d…`；
   registry/requirement 声明层未动（requirement `fa2b7cae…`→`ad32db79…` 仅重绑
   runtime pair）。

## Alternatives considered

- **seller-protocol 走 `dsh.profile.bundles` 声明为 bundle 层**：否决。该包确实声明
  `dsh.bundle.patch`，但其 bundle patch 只有一条 insert 行；OV 直挂语义相同且与
  T4 挂载风格一致，少一层间接。未来批量预装仍可切 bundle 层。
- **豁免装 translator（allow-version exemption）**：否决。豁免只放行进 preflight，
  插件按 0.2.1/0.2.2 API 编译，运行面可能崩；autoInstallPeers 还会拖入第二套
  dsh train——豁免风险≠点亮，违反不伪造已装。
- **本地构建 translator src 装入**：否决。等于 vendor 上游源码分叉，超出本任务射程；
  正解是 pin 跟进。

## Consequences

- 预装层出现首个真实装载项：`extensions/plugin-inventory` fold 报
  `dsh-plugin-seller-protocol` enabled + `fiberPhase:"active"`（探针 5/5 PASS，
  `scripts/probe-plugin-market.mjs`）；每个新 Session 的 system prompt 快照带
  Seller Protocol 激活说明（插件 apply 内 `ctx.systemPrompt.context` 注册）。
- translator 卡片如实显示「与 0.2.0-rc.2 不兼容」「运行时未装载」；点亮前置 =
  pin ≥0.2.1-alpha train 升级（挂 ADR-0006）。
- 出货出版物第五次换代：matrix `ceee49bf…`、runtime pair `818e309d…`；
  新物化自检恢复 `runtime pair matches the recording`。
- `seed/package.json` 的 `dsh.profile.bundles` 语义未动；新增第三方 git 依赖使
  materialize 输出一行无害 warning（git 包无构建脚本需求，忽略 build 提示）。

## Verification

- 实装：`pnpm add github:nx9161/seller-protocol` 成功（+5/-74），`lib/dsh-plugin.js`
  ESM 导出 `apply`/`inject:["systemPrompt"]`/`name` 实测可 import。
- 阻塞实证：`pnpm add github:deepseek-ai/deepseek-harness#path:...` →
  `ERR_PNPM_WORKSPACE_PKG_NOT_FOUND`；`pnpm add @deepseek-ai/dsh-experimental-
  translator@0.2.1-alpha.2` 装后 `peers check` 9 条 unmet + compat 判定输出
  incompatible（随后 `pnpm remove` 撤回，lockfile 已净）。
- 探针（真实 host boot，throwaway root）：`extensions/plugin-inventory` 194 行、
  seller-protocol mounted+enabled+active、无 preflight denial、translator 如实缺席
  —— 5/5 PASS。
- 重发：等价证明 4/4 IDENTICAL；publish 全部自检通过（registry/requirement/matrix
  重解析、4 规则单一 pair、declared==derived、7 操作准入 dry-run、round-trip）。
- 重锚 spec：`test.mjs run` 4 文件 22/22 绿；二次物化自检
  `runtime pair matches the recording (sha256:391dd31d…)`。
