---
title: dsh-task-board 退出 profile 装配——COMPOSED_PACKAGES 清空与矩阵跨代重发布
doc_type: architecture
module: sage-shell
topic: composed-package-assembly-removal
status: stable
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

# dsh-task-board 退出 profile 装配

## Problem

`packages/surfaces/dsh-task-board-local`（`@etony668/dsh-task-board`）是 `COMPOSED_PACKAGES`
唯一成员，自 ADR-0372 准入以来随每个物化 profile 与 DMG 出货。但真机事实是：host 半
pending（缺 webServer）、client 半从未加载——没有任何 Sage 表面消费它。它是随包分发的
死字节，且占用唯一的装配名额让「装配清单非空」在文档与测试里制造了「有二开插件在跑」的
假象。2026-11-14 大清查将其列为 P1 裁决项，用户裁定：从装配清单移除。

移除不是删一行数组：装配字节进入 `artifactSetDigest` → `host.artifactDigest` →
`runtimeDescriptorDigest` → 矩阵 pair。不重发的话所有 `session.send` 将
`matrix-pair-not-found` 全域拒绝（该故障已复发四次，见 artifact-set-recording.ts 头注）。

## Decision

1. `COMPOSED_PACKAGES` 清空（`layout.ts`），装配机制（manifest 合成、锁推导、copy plan
   分支、双准入判据注释）原样保留——重新准入是显式决策，不是配置微调。
2. `packages/surfaces/dsh-task-board-local/` 整体删除，`packages/` 目录消失；
   `.gitignore` 白名单、AGENTS.md、README.md、architecture.md 同步。
3. 按 ADR-0326 D3 执行跨代重发布：
   - 恢复 v1 基座（`git checkout '3d074f09^' -- apps/sage-shell/publications/`）；
   - 等价证明：旧 fixture 干跑 `--refresh`，三件产物与 HEAD 逐字节 IDENTICAL；
   - 物化新根 `/private/tmp/sage-taskboard-out`（pnpm install 601 包全 store 命中）；
   - `inventory-probe` 重录制：新 descriptor `b046e0f0…`（恰为 2026-10-13 移除 task-board
     前组件集的同值——装配回到该世代，三处独立证据互证）；
   - `--refresh --fixture <new> --write`：registry `6d3434c5`、requirement `fa2b7cae`
     不变，matrix bundle `6a3a0075`→`b7206236`，matrixId `0d6bdcda`→`acae2ffe`；
   - spec 重锚：仅 `session-prompt-compatibility.spec.ts` 的 MATRIX_ID/BUNDLE_ID 两常量；
     四条规则 target 与 runtime pair 全部回到 2026-10-13 记录值。
4. 测试同步：`layout.spec.ts`/`materialize.spec.ts` 的非空断言改为显式空态断言
   （`toEqual([])` + 透传不变式），per-package 准入检查循环保留待重新准入时自动复活；
   四篇 2026-10-18 note 的 `sage-facts` 块 `composed.packages` 1→0。

## Alternatives considered

- **补全接线激活**（host 半补 webServer + client 半加载）：否决。该包是第三方
  `@etony668/dsh-task-board` 移植，其 task-board 表面不在 Figma 终版 157 面清单内；
  为没有设计依据的表面补后端是造能力，违反「没有的功能不匹配当前架构则删除」。
- **保留包目录仅退出装配**：否决。零消费者的包目录是下一轮清查的僵尸；git 历史
  保留全部源码，需要时可恢复。
- **拆除装配机制本身**：否决。`composeProfileManifest`/`composeProfileLock`/copy plan
  是 ADR-0372 批准的通用机制，空列表下为无害透传；拆除是更大手术且无收益。

## Consequences

- 物化 profile 不再含 `.composed/@etony668/dsh-task-board`；`artifactSetDigest` 回到
  `09c1ae99…`（task-board 准入前世代值），`materialize.mjs` 的 pair 检查恢复一致。
- 矩阵出版物进入新代际：bundle `b7206236…`、matrix `acae2ffe…`、runtime pair `b046e0f0…`
  ——与 2026-10-13 第二次跨代重发记录的判据值相同，属回归到旧组件集而非新发散。
- 出货面变化：下一 DMG 的 profile 少一个包；发送链路的 compatibility 判据同步换代，
  需真机复验（见 Verification）。
- 已知边界：装配机制的 per-package 准入测试在空列表下不执行；重新准入任何包时
  `layout.spec.ts` 的循环会自动恢复校验，但 `toEqual([])` 断言会先红——这是有意的
  「重新准入必须显式承认」闸门。

## Verification

- 等价证明：旧 fixture 干跑三件 + revocation source 与 HEAD 逐字节 IDENTICAL。
- 发布器全检查通过：重解析、4 规则单一 runtime pair、能力面 declared==derived、
  7 operation 准入 dry-run、写出后 loader round-trip。
- 聚焦测试：layout/materialize/compatibility/capability-registry/registry/target
  6 文件 50/50 通过；`check-note-facts` 3 notes 0 mismatch。
- `tsc` build 干净；`pnpm -C apps/sage-shell test` 与 `pnpm run gate` 结果见提交说明。
