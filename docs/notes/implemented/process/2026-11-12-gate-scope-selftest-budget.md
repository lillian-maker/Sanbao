---
title: sage-gate-scope-selftest 显式抬高墙钟预算至 20 分钟
doc_type: other
module: scripts/gate
status: stable
created: 2026-11-12
updated: 2026-11-12
owner: self
source: ai
---

# sage-gate-scope-selftest 预算抬高

## Problem

`pnpm run gate`（quick）连续两轮报 `sage-gate-scope-selftest` 红：`node --test scripts/gate-scope.test.mjs scripts/gates/ci-workflow.test.mjs` 撞 120s 墙钟预算（退出码 124）。单独复跑 38/38 全过，耗时约 198s。

根因：strict 见证用例调用 `gate --attest <fixture>`，attestCommand 对全仓做 before/after 两次 repo snapshot——本仓库工作树巨大，高载下单次快照即可逼近预算。用例判词正确，红的是预算不是代码（P-21：环境读数不得当成代码缺陷）。

## Decision

`runNodeTestFiles` 调用点显式传 `20 * 60 * 1000`，与 `repo-attest-selftest`（同因抬至 20 分钟）同一先例。未改用例、未放宽判据、未删检查。

## Alternatives considered

- 改用例为 `--mode quick`：attest 见证的命令本就是 fixture 脚本而非 gate 本体，mode 参数不影响被测语义；但 quick/full 的 flag 传播路径相同，改 mode 收益为零而引入新差异。
- 维持 120s 等空闲窗口重跑：高载机器上必然复发，属把环境读数当缺陷。

## Consequences

- quick gate 在该检查上最坏多等约 20 分钟；真超时仍由 `describeTestRunFailure` 单独判词，与用例判红在输出上可区分。
- 若未来 repo snapshot 提速或 fixture 改为不触发全仓快照，可回收预算。
