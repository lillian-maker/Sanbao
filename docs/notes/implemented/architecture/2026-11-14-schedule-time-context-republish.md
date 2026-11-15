---
title: time-context/schedule 激活触发组件集漂移——ADR-0326 程序第四次执行与 fixture 重录制
doc_type: architecture
module: sage-shell
topic: schedule-time-context-cross-generation-republish
status: stable
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

# time-context/schedule 激活触发的跨代重观测重发

## Problem

T4（ADR-0478 dormant dsh capability activation）在
`apps/sage-shell/config/shell.cordis.patch.yml` 新增 `time-context` 与 `schedule`
两个挂载后，运行时组件集改变，三重漂移同时发生：

- `overlayPolicyDigest`：`sha256:c2a96fcf…cc94c` → `sha256:b1f09e92…8106f`
  （overlay patch 字节进入该 digest，ADR-0425 判据直接咬住）；
- `runtimeDescriptorDigest`：`b046e0f0…f4f050` → `2fc205e8…19b9e7d`
  （组件集是 descriptor 输入）；
- 四条规则钉的 target semantic 全部换代（approval `d42d1c2c…`→`5350e04e…`、
  pending `19cf2142…`→`d3a249b9…`、prompt `ad953721…`→`5b5c88a9…`、
  queue→`053547e0…`）。

后果与历次同型故障一致：sealed 发布物录制于激活前组件集，compatibility 步按
设计精确钉描述符，不匹配即 fail closed——`pnpm run gate` 唯一红项是
`artifact-set-recording.spec.ts` 的 overlay 录制断言。这正是 ADR-0326 记录的
可复发情形，本次为该程序第四次执行（291b7357 → 875ad9c0 → 1f5f1535 → 本次）。

## Decision

复用 ADR-0326 程序（无新决策）：

1. 恢复 v1 基座：`git checkout '3d074f09^' -- apps/sage-shell/publications/`。
2. 等价证明：旧 fixture（observedAt `2026-11-13T18:03:05.468Z`）干跑
   `--refresh`，生成的 registry、requirement、matrix bundle 三件与
   revocation source 同 HEAD 逐字节 IDENTICAL——旧 fixture 确实复现已装字节。
3. 物化新根 `/tmp/sage-reobs/root`：generation
   `354a95da-d1e4-41a7-b50b-40ec37cb47a4`，artifact set
   `sha256:5f04c91d…38815`；物化器如实警告与旧录制 `09c1ae99…` 不一致。
4. `inventory-probe.mjs` 真实重观测（纯 node，绕过文档记录的 Electron
   `RUN_AS_NODE` 问题）：descriptor `2fc205e8…19b9e7d`，evidence
   `urn:sage:inventory-evidence:sha256:000c7577…`，写
   `test/support/reobs-runtime-inventory.json`（observedAt
   `2026-11-14T15:32:49.142Z`）。
5. `--refresh --fixture <new> --write`：registry 与 requirement 快照字节不变
   （声明层未动）；matrix bundle `b7206236…`→`73fb17de…`，matrixId
   `acae2ffe…`→`316bce5d…`，四规则统一重钉 `2fc205e8…`。
6. spec 重锚：四个 session-prompt spec 的旧代际常量换成新矩阵实际值
   （`session-prompt-compatibility` / `dispatch-e2e` / `persistence` /
   `selection-ensure`），值全部从新发布物读出，不猜常量。

## Alternatives considered

- **只改 fixture 断言放宽比对**：否决。overlay digest 是 ADR-0425 精确钉判据，
  放宽断言等于拆掉「overlay 变化必须重录制」的门禁语义。
- **revert T4 的 overlay 行**：否决。time-context/schedule 激活是 ADR-0478
  裁决项，不是本次射程；漂移是激活的预期后果，正解是重发不是回退。
- **直接钉新常量不重观测**：否决。ADR-0326 明确要求真实物化根 +
  inventory-probe 重观测 + 旧 fixture 等价证明三步缺一不可；猜 digest 常量
  属于 P-07「未验证的事实被钉进出货面」。

## Consequences

- 出货出版物进入新代际：bundle `73fb17de…`、matrix `316bce5d…`、runtime pair
  `2fc205e8…`；`session.send` 的 compatibility 判据全部换代，需真机复验。
- 后续物化自检恢复一致：新物化根报
  `runtime pair matches the recording (sha256:5f04c91d…)`。
- fixture 本身即是录制工件：observedAt 推进到 `2026-11-14T15:32:49.142Z`，
  下一次组件集/overlay 变化仍会触发同型重发（程序已四次复现，属设计预期）。
- 验证边界：本 note 交付时仓内存在并行未完成工作（`src/main/domain/` 未跟踪
  目录与 `local-system-runners.ts` 未收尾改动），全局 typecheck 红
  （`engine.ts(87,21)`、`local-system-runners.ts(19,3)` 两个 TS 错误）使
  `sage-shell-quality` 与 `buildProductionLibrary` 前置步骤失败；这与本次
  重发无因果，见 Verification 的分项记录。

## Verification

- 等价证明：旧 fixture 干跑三件产物 + revocation source 与 HEAD 逐字节
  IDENTICAL。
- 发布器全检查通过：registry/requirement 重生成、4 规则单一 runtime pair、
  能力面 declared==derived、7 operation 准入 dry-run、写出后 round-trip。
- 重锚 spec：`vitest run` 四文件全绿（22/22，官方 test.mjs 通道复核）。
- 目标 spec：`artifact-set-recording.spec.ts` 7/8 通过——overlay digest 断言
  在内的全部录制比对绿；唯一红项是 `buildProductionLibrary` 前置
  `tsc --build` 撞见并行工作的 `local-system-runners.ts(19,3) TS6196`
  （292 行未收尾插入，非本次改动文件），录制断言本身未再失配。
- `pnpm run gate`（sage/quick）：58/61 通过；`sage-shell-quality` 红因同一
  并行 typecheck 故障（`src/main/domain/engine.ts(87,21) TS2339` 等）；
  `plugin-market-registry`、`adr-index`、`adr-note-links`、生成物检查、
  appservice 防火墙、profile normalization 等任务相关项全绿。
