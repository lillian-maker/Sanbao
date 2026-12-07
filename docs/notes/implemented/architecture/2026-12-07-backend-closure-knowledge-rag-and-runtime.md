---
title: 全页面后端闭环、知识中心 Hybrid RAG v4 与底座兼容实施记录
doc_type: architecture
module: sage-shell
topic: backend-closure-knowledge-rag-and-runtime
status: stable
created: 2026-12-07
updated: 2026-12-07
owner: self
source: human+ai
---

# 全页面后端闭环、知识中心 Hybrid RAG v4 与底座兼容实施记录

- 决策：[ADR-0633](../../../adr/ADR-0633.md)（accepted，D1–D4）。
- 规格：[后端闭环与知识中心 RAG 规格](../../../specs/2026-12-07-backend-closure-knowledge-rag-and-runtime-spec.md)。
- 票据：[后端闭环与知识中心 RAG 票据](../../../plans/2026-12-07-backend-closure-knowledge-rag-tickets.md)。
- 状态：Phase 0、Wave A（`BC-01`–`BC-06`）、Wave B（`BC-07`–`BC-10`）、Wave C1（`BC-12`、`BC-16`、`BC-17`）与 Wave C2（`BC-11`、`BC-13`–`BC-15`）已完成并验收通过；Wave D（`BC-18`–`BC-22`）按规格 §5 保持阻塞或外部前置待建。

## Problem

在 UI/UX 全面改版后，逐页后端审查暴露 6 项运行时断层（收件转草稿 400、工作区子目录死代码、Webhook URL 错误、知识召回 MCP 漏打包且被电商/记忆开关耦合、预会话选库竞态及盲截最后 5 条、Kickoff 未清理），同时知识中心缺少多格式解析、向量 Hybrid RAG 与统一全局正文检索，另有 3 处 ADR 索引/正文状态残留过期描述。

## Decision

按 [ADR-0633](../../../adr/ADR-0633.md) 落地规格、22 张可执行票据（`BC-01`–`BC-22`）及四波次实施：先完成 Phase 0 文档建档与 ADR 状态漂移校准，随后直接实施并测试验收 Wave A 与 Wave B，并在每波次提交中回写票据进度与真实实测结果。

## Alternatives considered

- 仅修改前端报错掩盖后端契约错配：拒绝，会导致收件转草稿、子目录浏览与 Webhook 持续失灵。
- 引入原生 `sqlite-vec` 或 Python 边车解析器：拒绝，破坏纯 arm64 打包签名与 `ADR-0629` 内存预算。

## Consequences

- 仓内建立从审计缺口到 `spec -> tickets -> ADR -> implementation` 的可追踪闭环台账。
- `ADR-0140`、`ADR-0625` 与 `ADR-0630` 的已知状态漂移同步清零。

## Verification

- **Phase 0**：完成规格、票据、ADR-0633、决策 Note 与 3 处 ADR 漂移修正，实跑 `node scripts/gates/adr-agent-records.mjs --write`（633 篇 ADR 同步校验）与文档链接检查。
- **Wave A（`BC-01`–`BC-06`，本地提交 `0df8b99`）**：
  - 构建：`pnpm --dir apps/sage-shell build` 通过（`desktop-bundle.js` = `2,293,997` 字节 <= `3,600,000` 字节；桌面端修改文件均 `< 800` 行）。
  - 单测：`pnpm --dir apps/sage-shell test` 跑过 16 套件 201 项及复跑 5 套件（`wave7`、`wave-m1`、`e2e11`、`wave-a-p0-closure`、`wave-a-ui`）18/18 通过；`node packaging-sage/tests/run-contract-tests.mjs` 15/15 纯契约通过。
  - 门禁：`node scripts/gate.mjs --scope sage --mode quick` 62/62 通过（`objects: expected=935, discovered=935, checked=935, skipped=0, failed=0`）。
- **Wave B（`BC-07`–`BC-10`，本地提交 `8bc77b8`）**：
  - 依赖与零原生约束：安装 `unpdf@2.2.3`、`mammoth@1.13.1`、`fflate@0.8.3`（零 `.node` 文件），`sage-packaging-contracts.mjs` 与 `sage-shell-pin.mjs` 均退出 0。
  - 构建与行数：`pnpm --dir apps/sage-shell build` 通过（`desktop-bundle.js` = `2,296,095` 字节 <= `3,600,000` 字节；`monitor-and-search-pages.tsx` 790 行 `< 800` 行）。
  - 单测：`pnpm --dir apps/sage-shell test` 运行 12 套件（含 `wave-b-knowledge-hybrid-rag.spec.ts`）117/117 通过。
  - 门禁：`node scripts/gate.mjs --scope sage --mode quick` 62/62 通过（`objects: expected=937, discovered=937, checked=937, skipped=0, failed=0`）。
- **Wave C1（`BC-12`、`BC-16`、`BC-17`）**：
  - 构建与行数：`pnpm --dir apps/sage-shell build` 通过（`desktop-bundle.js` = `2,307,213` 字节 <= `3,600,000` 字节；`main/index.ts` = `1,653` 行 `< 1,680` 行；桌面端 TSX 修改文件最大 `692` 行 `< 800` 行）。
  - 单测：`pnpm --dir apps/sage-shell test test/wave-c1-estimator-workspace-chat.spec.ts test/product-app/wave-c1-ui.spec.tsx` `2 passed (2)` / `6 passed (6)`；`node --test scripts/gates/sage-route-authority.test.mjs` `72/72` 通过；`sage-shell-quality` 全量 Vitest 与 `test:electron` 全部通过。
  - 门禁：`node scripts/gate.mjs --scope sage --mode quick` 62/62 通过（`objects: expected=940, discovered=940, checked=940, skipped=0, failed=0`；本次未覆盖 2 条仅 `full/strict`：`sage-release-worktree-clean`、`sage-idle-render`）。
- **Wave C2（`BC-11`、`BC-13`–`BC-15`）**：
  - 构建与行数：`pnpm --dir apps/sage-shell build` 通过（`desktop-bundle.js` = `2,321,566` 字节 <= `3,600,000` 字节；`main/index.ts` = `1,657` 行 `< 1,680` 行；`src/product/app/desktop/**/*.tsx` 最大 `790` 行 `< 800` 行）。
  - 架构与契约单测：`node --test scripts/gates/sage-architecture-rules.test.mjs` `34/34` 通过；`node --test scripts/gates/sage-route-authority.test.mjs` `72/72` 通过；定向 Vitest 5 套件（`desktop-page`、`desktop-copy-voice`、`wave-c2-companion-inbox-oauth-cron`、`wave-c2-ui`、`desktop-orphan-classes`）`5 passed (5)`、`112 passed (112)`。
  - 门禁：`node scripts/gate.mjs --scope sage --mode quick` 62/62 通过（`objects: expected=946, discovered=946, checked=946, skipped=0, failed=0`；`sage-shell-quality` 全量 Vitest 与 `test:electron` 通过；本次未覆盖 2 条仅 `full/strict`：`sage-release-worktree-clean`、`sage-idle-render`）。
- **Wave D · `BC-18` 代码接线批（`BR-72`–`78` 本地接线收口，票据保持 `blocked` 待签名 App Keychain 与 `O01`–`O22` 实机验收）**：
  - 构建与行数：`pnpm --dir apps/sage-shell build` 通过（`desktop-bundle.js` = `2,321,566` 字节 <= `3,600,000` 字节；`main/index.ts` = `1,669` 行 `< 1,680` 行）。
  - 单测与门禁自测：`pnpm --dir apps/sage-shell test` 18 组（含 `test/bc18-root-ownership-wiring.spec.ts`）`18 passed (18)`、`151 passed (151)`；`node --test` 三门禁自测（`sage-architecture-rules`、`sage-route-authority`、`billing-desktop-reuse-admission`）`210/210` 通过。
  - 门禁：`node scripts/gate.mjs --scope sage --mode quick` 62/62 通过（`objects: expected=948, discovered=948, checked=948, skipped=0, failed=0`；`sage-shell-quality` 全量 Vitest 与 `test:electron` 通过；本次未覆盖 2 条仅 `full/strict`：`sage-release-worktree-clean`、`sage-idle-render`）。
  - 保留未决项：`BC-18` 与 `BR-03` / `BR-67`–`BR-78` 保持 `blocked`，待 `BR-58` 签名 App macOS Keychain `safeStorage` 持久化与 `O01`–`O22` 打包验收完成后解锁。
- **Wave D · `BC-20` / `BC-21`（macOS 公证链自动更新器与全量英文语言包）**：
  - 构建与行数：`pnpm --dir apps/sage-shell build` 通过（`desktop-bundle.js` = `2,340,397` 字节 <= `3,600,000` 字节；`main/index.ts` = `1,673` 行 < `1,680` 行；`src/product/app/desktop/**/*.tsx` 最大 `790` 行 < `800` 行）。
  - 实现落点：`main/shell/auto-updater.ts` + `packaging-sage/scripts/write-update-manifest.mjs` + `POST /.sage/external-link` `{ updater }` 驱动 macOS 公证发行版 Squirrel.Mac 检查、优雅排空与重启安装；`desktop/ui/{copy-catalog-en.ts,i18n.tsx}` + `DesktopLocaleProvider` 与 `useDesktopCopy()` 提供 `zh`/`en` 全量字典与同步 `<html lang>`，`feature-gate.ts` 将 `app.auto-updater` 与 `i18n.english-pack` 切换为 `wired`。
  - 定向单测与门禁自测：`pnpm --dir apps/sage-shell test` 定向 10 套件（含 `wave-d-updater-and-i18n.spec.ts`、`wave-d-updater-i18n-ui.spec.tsx`）`10 passed (10)`、`161 passed (161)`；`node --test` 三门禁自测（`sage-architecture-rules`、`sage-route-authority`、`figma-surface-alignment`）`123/123` 通过。
  - 门禁：`node scripts/gate.mjs --scope sage --mode quick` `62/62` 通过（`objects: expected=953, discovered=953, checked=953, skipped=0, failed=0`；本次未覆盖 2 条仅 `full/strict`：`sage-release-worktree-clean`、`sage-idle-render`）。
