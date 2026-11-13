---
title: scripts/ legacy 目录退役（Tier E-2b）
doc_type: other
module: scripts
topic: legacy-retirement
status: implemented
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

## Problem

Tier E 退役 legacy DSH/LUTE 产品线的脚本层：E-1a–E-1c 已切断门禁射程（61 项 Sage allowlist、legacy scope 显式拒绝），E-2a 已清 `gate.mjs` 死代码。本步删除 `scripts/` 下不再可达的 legacy 目录与文件，并修复全部消费者——前提是消融验证（gate + sage-shell 测试 + test:gate + packaging 契约）保持全绿，误删的活跃文件必须恢复而不是放宽判据。

## Decision

1. **删除（171 个跟踪文件，−40,517 行）**：`scripts/acceptance/`（17 个 live 验收脚本）、`scripts/jev/`、`scripts/role-presets/`（除 emitter 外全部）、`scripts/dsh-types.mjs`、`scripts/gate.test.mjs`、legacy 同步/品牌/巡检辅助（`sync-profile.mjs`、`sync-shared.mjs`、`skill-contract-apply.py` 等）、`scripts/gates/` 与 `scripts/lib/` 中不被任何活跃门禁或测试引用的判据模块及其反向测试。
2. **迁移**：`scripts/role-presets/emitter.mjs` → `scripts/experts/emitter.mjs`（expert 注册表发射器仍被 `expert-registry-bundles` 门禁消费）；配套 `emitter.test.mjs` 新入 `test:gate` 清单。
3. **恢复（消融实验抓回的活跃文件）**：`scripts/lib/` 下 `app-resources`、`attest-scope`、`mutation-fixture`、`real-node`、`repo-attest`、`repo-snapshot`、`run-script`、`sage-png`、`strip-comments`、`cleanup-inventory` 及其测试、`scripts/cleanup-inventory.mjs` CLI——它们被 mutation fixture、repo attest/snapshot、run-script 等活跃门禁直接消费。`scripts/patrol-readout.mjs` 与 `scripts/production-readout.mjs` 同理由：分别被 `docs/plans/2026-10-05-sanbao-in-sage-integration-tickets.md` 的重取命令与 `docs/sop/production-machine-readout.md` 引用。
4. **消费者修复**：
   - `scripts/experts/build-expert-registry.mjs`：删除指向已删 `role-presets/generate.mjs` 的存在性检查块；注册表校验保留。
   - `scripts/gates/checks.mjs`：−632 行，移除 legacy 包级判据（`checkPackageIdentity`、`checkChangedPackages` 等），只留 Sage 活跃门禁消费的判据。
   - `scripts/gates/sage-base-path-hygiene.mjs` + 测试：重写为动态仓根发现，移除硬编码本机路径假设。
   - `scripts/gates/sage-manual-storage-claims.mjs` + 测试：证据源集合补 `main-session-satellites.ts`/`side-chats.ts`，`[可用]` 声明回到有源码证据。
   - `scripts/sage-route-wiring-coverage.mjs`：自检语义修正——渲染端出现路由字面量不等于真实 sink 接线（feedback 路由服务端刻意 unavailable），不再把 client 方法引用计为 wired。
   - `scripts/gates/sage-shell-pin.mjs`：注释中已删 `package-layout.mjs` 的引用改为如实表述。
   - `package.json`：`test:gate` 清单收敛为 30 个活跃测试文件（删 `profile-coverage.test.mjs` 等孤儿项，增补恢复的活跃测试）。
   - `docs/pitfalls-playbook.md`：移除已删 `patch-anchor-scope` 门禁的机制行；`docs/sop/dmg-release.md` 注明 `dead-instrument` 门禁与登记簿已随 legacy 射程退役；`AGENTS.md` 的 role-presets 规则改为退役事实。
   - `assets/experts/*.json`：`verified_by` 等字段如实标注历史校验器已退役（生成器重跑产物）。
5. **保留判据**：`scripts/lib/` 不整删；`scripts/gates/` 61 项注册表对应模块全保留；`patrol-readout`/`production-readout` 因有活文档引用保留为只读仪器。

## Alternatives considered

- 整删 `scripts/lib`/`scripts/gates` 后靠 gate 红灯逐个找回：消融顺序反了——先按引用图保留活跃集、再删其余，重跑验证确认零遗漏，比先删后捞更省且更安全。
- 把 `patrol-readout.mjs`/`production-readout.mjs` 当 legacy 删掉再改文档：两者被活跃计划/SOP 引用且是只读仪器，删除收益为零，保留并让引用继续有效。
- 放宽 `loop-command-paths` 等门禁容忍死引用：拒绝——门禁的价值恰在于「文档里的命令必须真的存在」。

## Consequences

- `scripts/` 顶层只剩 15 个文件 + `design-loop/`、`experts/`、`fonts/`、`gates/`、`lib/`、`visual-fidelity/` 六个活跃子目录；`acceptance/`、`jev/`、`role-presets/` 目录消失。
- `pnpm run test:gate` = 30 个测试文件、447 例（445 过 / 2 跳过 / 0 失败）。
- 验证（本提交前实跑）：`gate --scope sage --mode quick` **59/59**；`pnpm -C apps/sage-shell test` **291 文件 / 3297 过 / 1 跳过**；`test:packaging-sage` **PASS（12/17 pure）**；`build-expert-registry --check` 注册表最新（53 experts）；`--scope legacy` 仍 exit 2。
- 遗留：`docs/` 历史 research/plan 文档中对已删脚本的叙述性引用保留（历史记录不改写）；8 条 route-wiring 未覆盖路径的真实性复核归后续批次。
