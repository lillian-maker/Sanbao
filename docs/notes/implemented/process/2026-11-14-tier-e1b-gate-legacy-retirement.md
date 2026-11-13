---
title: Gate legacy 射程切除（Tier E-1b）
doc_type: other
module: gate
topic: legacy-retirement
status: implemented
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

## Problem

Tier E 退役 legacy DSH/LUTE 产品线的第二步：`scripts/gate.mjs` 注册表仍含 122 条 legacy 检查与 `legacy` scope。E-1a 已把 expert 源数据迁入 `assets/experts/`；若不先切除门禁射程，E-2 删除 legacy 目录会让大量检查变成必然红灯，且 `--scope legacy` 会继续为已死产品线背书。

## Decision

1. `CHECKS` 注册表只保留 `SAGE_CHECK_NAMES` allowlist 命中的 61 条；其余 122 条 legacy 检查整体移除（含 `wanzh-host-contract`、JEV、profile/preset/packaging/release/live 系列）。
2. `SCOPES` 收敛为 `['sage']`；`--scope legacy` 落入「未知 scope」拒绝路径（exit 2）。`checksForScope` 删除 legacy 分支；legacy changed-scope 快照、`checkAgentFullstack`/`fullstackContract` 容错 TLA、`LEGACY_FULLSTACK_SOURCE_HINT` 与随之失效的 import（`createGitRunner`/`takeChangedScope` 等）一并清除。
3. `package.json` 删除 `gate:legacy`/`gate:legacy:full`/`gate:legacy:strict`/`gate:legacy:list` 四个脚本。
4. `gate-scope.test.mjs` 反向改写：legacy scope 必须被拒绝、`gate:legacy*` 脚本必须不存在；`gate-result.test.mjs` 的真实注册项见证从已删的 `wanzh-host-contract` 换成 `figma-surface-alignment-selftest`。
5. `AGENTS.md`/`README.md`/`docs/architecture.md` 的门禁契约段同步为单 scope 事实（architecture.md 契约表内逐检查行的清理归 E-1c）。
6. `docs/pitfalls-playbook.md` 中 46 条只点名已删门禁的「已落地机制」改写为如实表述：原判据随子系统退役，复发前提不成立，退役由 `gate:sage-gate-scope-selftest`（legacy scope 必须被拒绝）与本文见证；仍存活的 `script:`/`spec:` 引用保留。

## Alternatives considered

- 保留 legacy 检查注册但不进入 scope：等于把死代码留在最热路径，违背剪枝目标。
- `--scope legacy` 保留为显式报错入口：`SCOPES` 收窄后自然落入未知 scope 分支，语义更诚实，不再保留一个永远失败的 scope 名。

## Consequences

- `node scripts/gate.mjs --scope sage --list` = 61 项；`--scope legacy` exit 2。
- `scripts/gates/` 下不再被 gate.mjs 引用的 legacy 判据模块成为孤儿文件，连同 `scripts/{acceptance,jev,role-presets}`、`packages/`、`packaging/` 等在 E-2 删除；其反向测试文件同步处理。
- `scripts/gates/exemptions.json` 与 `exemptions-frozen` 检查随 legacy 检查一并退出现役射程，文件处置归 E-2。
- 验证：`gate --scope sage --mode quick` 全绿（见提交记录）；`gate-scope.test.mjs` 7/7、`ci-workflow.test.mjs` 31/31。
