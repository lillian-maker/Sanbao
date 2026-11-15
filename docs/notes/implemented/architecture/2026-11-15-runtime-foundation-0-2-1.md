---
title: 运行时基座前进到 0.2.1-rc.5——单一车系钉版、schedule/time-context 归还上游、translator 解锁
doc_type: architecture
module: sage-shell
topic: runtime-foundation-0-2-1
status: stable
created: 2026-11-15
updated: 2026-11-15
owner: self
source: human+ai
---

# 运行时基座前进到 0.2.1-rc.5

## Problem

Harness `0.2.0-rc.2` 是官方 experimental 插件的兼容瓶颈：`@deepseek-ai/dsh-experimental-translator` 的
peer 全部钉在 0.2.1 车系，按 `dsh-app-boot@0.2.0` 的 peer 语义判 `incompatible`，插件市场首批预装
（ADR-0482）只有 seller-protocol 能点亮。同时 0.2.1 车系本身有三处组合面变化，沿用旧 patch 必然漂移：

- `dsh-schedule` 上移进 `dsh-web-app` bundle 的 host insert（`cordis.patch.yml`）；`time-context` 与
  `schedule_*` 提醒工具进 preset scope；`dsh-client-ui-schedule` 进 client roster。Sage 侧旧的两行
  OV insert 在 0.2.1 下会与 bundle 行撞 id。
- `dsh-subagent-in-process-driver` 在 npm 上止于 `0.2.1-alpha.1`——功能被吸收进
  `dsh-subagent` + spawn/fork 包，不再被任何 rc.5 包依赖。
- `dsh-hooks-claude-code` / `dsh-hooks-codex` 在 0.2.0 靠 web-app 传递依赖进图，0.2.1 起上游
  不再依赖它们；批次 C 的 OV 挂载行（ADR-0483 D2）在有真实钩子文件的机器上变成 import 即炸。
- 上游 `cordis.patch.yml` 新增 `harness-dev-context` 行，`inject: [webApp]`——Sage 禁用
  web-runtime，该行永驻 pending，smoke 的「every bundled entry activates」判红。

兼容性判定语义也以 shipped 实现为准重新核实：`dsh-app-boot@0.2.1-rc.5` 的
`evaluatePluginCompatibility` 在 `engines.dsh` 存在时以其为唯一权威并忽略全部 DSH peer，
否则只评 `@deepseek-ai/dsh*` peer；`workspace:*` 映射为当前运行时版本；一律
`includePrerelease: true`。旧版只看 peer、无 engines 优先级——registry 判词必须按新语义重算。

## Decision

见 ADR-0484（D1–D6）：

1. 全部 46 个 npm 钉版 DSH 直接依赖统一前进到 `0.2.1-rc.5`；Cordis `4.0.5`、
   `cordis-plugin-include 1.0.10`、`cordis-plugin-group 1.0.5` 随行；vendor 参照检出同步到
   tag `dsh-v0.2.1-rc.5`（`b830ec95`）。
2. 删除 Sage 侧 `time-context`/`schedule` 两行 OV insert（归还上游 bundle/preset 权属）；
   `dsh-schedule`/`dsh-time-context` 作为 seed 依赖保留（OV 行仍需包在图内）。
3. translator 以 seed 依赖 + OV insert 行点亮；registry `peerOk` 翻 `ok`，
   `SAGE_DSH_PEER_VERSION` 升 `0.2.1-rc.5`，按 rc.5 shipped 语义（engines.dsh 优先 +
   includePrerelease）重算全部行，手写 evaluator 与 node-semver 22 例对齐。
4. 三类断供显式处理：`dsh-subagent-in-process-driver` 直接依赖删除（被吸收）；
   `dsh-hooks-claude-code`/`dsh-hooks-codex` 提为 seed 直接依赖（退出传递图）；
   `harness-dev-context` 显式 disable（inject webApp，Sage 永不提供）。
5. `scripts/experts/emitter.mjs` 的 canonical `STANDARD_PATCH` 从
   `dsh-web-app@0.2.1-rc.5` 实体包重导入（128 行），常量更名 `*_021`，gate/测试同步。
6. 按 ADR-0326 程序执行第六次跨代重发：恢复 v1 基座 → inventory-probe 对
   重物化根（0.2.1-rc.5 世代）重录制 → 旧 fixture 干跑三件 IDENTICAL 等价证明 →
   `--refresh --fixture --write` → spec 常量按加载器现值重锚。

## Alternatives considered

- 停在 0.2.0-rc.2：translator 永远 incompatible，schedule 双权属漂移无解；否决。
- 部分包混车系（只升 translator 需要的 peer）：`engines.dsh`/`includePrerelease` 语义下
  混车系 peer 必判 unmet，且 bundle 内部 peer 图不自洽；否决。
- hooks 行随包消失一并删除：等于回滚批次 C 的钩子采纳能力；选择补 seed 依赖而非删功能。
- harness-dev-context 留 pending 不处理：loader 审计与 smoke 激活判据要求每个 bundled
  entry 落地；选择显式 disable 而非发明 webApp 替身。
- 等待 0.2.1 稳定版：用户已授权本升级且 rc.5 是实测发布列；观察窗（ADR-0006）不适用于
  已裁决的跟进。

## Consequences

- `pnpm run typecheck` / `build` 绿；全套件 305 文件 3474 passed / 1 skipped。
- smoke 全绿（含 every-bundled-entry-activates）；plugin-market 探针实测 translator
  `enabled=true fiberPhase=active`；schedule 探针全链 PASS（create→catalog→delivery→
  inbox splice→delete），证明 schedule 由上游 bundle 提供且无 Sage 重复行。
- 第六次 ADR-0326 重发完成：矩阵 pair 落到新 fixture `e62563bc…`，
  `reobs-runtime-inventory.json` 记录 harness `0.2.1-rc.5`。
- smoke 的 index.html/traversal 两检按 ADR-0430 D10 现契约重述（host 不服务文档面，404）。
- 装机前置：任何在用根须 `pnpm run materialize` 重新物化到新世代，否则发送步按设计
  `matrix-pair-not-found` fail closed（与每次世代变化相同）。
