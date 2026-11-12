---
title: DMG-06 汇总旗标改用 live 行语义（僵尸进程不再误判组非空）
doc_type: other
module: packaging-sage
topic: dmg-06-acceptance
status: stable
created: 2026-11-12
updated: 2026-11-12
owner: self
source: ai
---

# DMG-06 汇总旗标改用 live 行语义

## Problem

0.1.3 验收 r1/r2 连续两次 `passed: true` 但 `knowledgeProcessGroupEmpty: false`，`promote-evidence` 拒绝晋升。根因：`cleanupLaunch` 的组内断言已按 2026-10-24 修复使用 `liveProcessRows(after)`（`<defunct>` 僵尸不算孤儿），但 875-883 行的汇总旗标仍用原始 `after.length === 0`——assert 与旗标对「组是否为空」用了两套定义。僵尸是否出现取决于 launcher 回收时序，任何相位都可能中招；r3 实测 knowledge 相位 `after: []` 为空，与 r1/r2 的僵尸残留形成对照。

## Decision

`accept-dmg.mjs` 汇总块三面旗标改用 `liveProcessRows(cleanup.after).length === 0`，与 `cleanupLaunch` 断言共享同一语义。`after` 原始行仍保留在证据中，僵尸可见性不变。

## Alternatives considered

- 在 `cleanupLaunch` 返回前等待僵尸被回收：回收时序由 launcher（accept-dmg 自身 Node 进程）的事件循环决定，等待只能掩盖竞争，不能消除。
- 旗标改查 `leaderClose`/`cdpPortClosed` 推断：旗标语义是「进程组无存活成员」，端口与关闭码是必要不充分条件，不能替代组判定。
- 放宽 `promote-evidence` 接受 `false`：会把真孤儿与僵尸混为一谈，违反 2026-10-24 已确立的僵尸语义。

## Consequences

- 0.1.3 验收 r3 证据（`dmg-06-acceptance-0.1.3-r3`）三面旗标全真，已晋升为 current-release-manifest。
- r1/r2 证据保留在 staging 但不可晋升；其 `passed: true` 记录仍真实，旗标误报已由本修复根除。
- 后续每次验收的旗标与组内断言语义一致；僵尸残留不再造成晋升抖动。
