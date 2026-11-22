---
title: Wave 7 B01 运行时基座前进到 0.2.2-rc.5 与 cordis@4.1.0 及第七次跨代重发记录
doc_type: architecture
module: sage-shell
topic: wave7-b01-runtime-foundation-0-2-2
status: stable
created: 2026-11-22
updated: 2026-11-22
owner: self
source: human+ai
---

# Wave 7 B01 运行时基座前进到 0.2.2-rc.5 与 cordis@4.1.0

- 日期：2026-11-22
- 对应 ADR：[ADR-0525](../../../adr/ADR-0525.md)
- 关联规格与票据：[架构规格](../../../specs/2026-11-22-agent-architecture-uiux-baseline-upgrade-spec.md)、[执行票据 B01](../../../plans/2026-11-22-agent-architecture-uiux-execution-tickets.md)

## Problem

经用户显式授权豁免 14 天观察窗（ADR-0006 显式裁决跟进），需将 Sage 运行基座从 `0.2.1-rc.5` + `cordis@4.0.5` 升级至 `0.2.2-rc.5` + `cordis@4.1.0`，以引入 `dsh-agent-team@0.2.2-rc.5`、`dsh-experimental-tool-worktree@0.2.2-rc.5`、`dsh-sandbox-local/policy@0.2.2-rc.5` 等新基座包，同时按 `ADR-0008` 红线将 pin 升级与业务行为改动严格分离提交，并按 `ADR-0326` 完成跨代兼容矩阵重观测重发。

## Decision

1. **单一车系钉版（`0.2.2-rc.5` + `cordis@4.1.0`）**：`apps/sage-shell/package.json` 与 `apps/sage-shell/seed/package.json` 两侧全部 `@deepseek-ai/dsh*` 包统一钉到 `0.2.2-rc.5`，`@deepseek-ai/cordis` 升至 `4.1.0`，`@deepseek-ai/cordis-plugin-include` 与 `@deepseek-ai/cordis-plugin-group` 升至 `1.1.0`；`electron` 保持 `43.3.0` 与 `vendor/dsh-desktop/dsh-plugin-desktop` 及 `BusinessMatter` 存储引擎运行时校验同版。
2. **元数据与文档同源同步**：同步更新 `docs/architecture.md`、`vendor/dsh-desktop.pin` 注释、`assets/plugin-market/plugin-market-registry.json`（及重生成 `plugin-market-registry.generated.ts`）与 `scripts/experts/emitter.mjs` 版本常量。
3. **第七次 `ADR-0326` 跨代重观测与重发**：先对既有 `0.2.1-rc.5` 录制执行 `refresh-session-matrix.mjs` 干跑验证管线保真，再对隔离物化根运行 `inventory-probe.mjs` 录制 `0.2.2-rc.5` 实况（descriptor `0097edee…`），执行 `refresh-session-matrix.mjs --write` 重封兼容矩阵（`d13c5983…`）并验证新物化根报告 `covered-by-shipped` 与 `runtime pair matches the recording`。
4. **独立提交边界**：本轮提交仅包含版本 pin、锁文件、兼容矩阵重发与版本常量重锚，零新增产品层行为代码，为后续 `B02`/`B03` 独立行为提交提供干净基线。

## Alternatives considered

- **在同一次提交里同时改基座 pin 与业务层行为代码**：否决。违反 `ADR-0008`「改 pin 必须与行为变更分开提交」硬约束，不利于回滚与二分定位。
- **连带强升 `electron` 至 `44.7.0`**：否决。`sage-shell-pin` 门禁强制壳 `electron` 与 `vendor/dsh-desktop` 一致（`43.3.0`），且 `business-matter-event-store.ts` 硬校验 `Electron 43.3.0 / Node 24.18.1` ABI。

## Consequences

- 正面：两份锁文件均通过 pnpm 供应链策略校验，隔离物化根 `smoke.mjs` 全部通过（`host resolved an installed dsh version — 0.2.2-rc.5`，`host boot activates every bundled entry`），`dsh-agent-team` 与 `dsh-experimental-tool-worktree` 已随传递图进入运行时包集。
- 边界：本地已有的开发者物化根需执行一次 `pnpm --dir apps/sage-shell run materialize` 切换到 `0.2.2-rc.5` 世代。
