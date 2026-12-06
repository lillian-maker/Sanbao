---
title: CI 迁移至 macos-15 与清理文档忽略目录链接
doc_type: knowledge
module: process
topic: ci-macos-runner-and-docs-links
status: stable
created: 2026-12-06
updated: 2026-12-07
owner: self
source: human+ai
---

# CI 迁移至 macos-15 与清理文档忽略目录链接

- 决策：[ADR-0627](../../../adr/ADR-0627.md)
- 票据：[MCP-PROD-08](../../../plans/2026-12-06-mcp-connector-prod-readiness-tickets.md#mcp-prod-08--ci-六项失败处置)
- 触发事实：`main` 最近完结 CI 运行 `47651069163`（提交 `f494001d8`）在 `ubuntu-26.04` 上实测 `gate (quick)` 60/66 通过、6 项失败，`gate (full)` 60/67 通过、7 项失败。

## Problem

GitHub Actions 上 `gate (quick)` 与 `gate (full)` 的失败来自三类可验证根因，而非代码质量回退：

1. **缺失只读基座检出（3 项）**：`pin-consistency`、`expert-registry-bundles`、`expert-registry-bundles-selftest` 读取 `.gitignore` 忽略的 `vendor/dsh-desktop/deepseek-harness/`，在干净 checkout 中未初始化，导致 `ENOENT`。
2. **Linux 无头 runner 与安装缺口（Quick 2 项 + Full 1 项）**：
   - `sage-assets-generated` 调用 macOS 专属 `iconutil` 与 `sips` 校验 SVG → PNG → ICNS；在 `ubuntu-26.04` 直接 `spawnSync iconutil ENOENT`。
   - `sage-shell-quality` 在 `ubuntu-26.04` 失败（`test` 51 项、`test:electron` 15 项）：[.github/workflows/gate.yml](../../../../.github/workflows/gate.yml) 仅检查根 `pnpm-lock.yaml`（被忽略），未安装 `apps/sage-shell` 与 `apps/sage-shell/seed` 依赖；同时套件依赖 `/usr/bin/sandbox-exec`、macOS 数据路径与真实 Electron 窗口（无头 Ubuntu 崩溃并 `apport 88%`）。
   - `gate (full)` 中的 `sage-idle-render` 启动真实产品窗口探测 CDP 9882，在无头 Ubuntu 90 秒超时。
3. **文档指向被忽略目录的相对链接（1 项，64 处）**：10 份已跟踪 Markdown 文档包含 64 条指向 `.gitignore` 忽略目录的相对 Markdown 链接（`tmp/` 53 处、`vendor/` 6 处、`drafts/` 5 处）。本机因保留了忽略文件而通行，干净 checkout 必然全部判红。

## Decision

按用户于 2026-12-06 确认的执行口径，执行零放宽修复：

1. **文档坏链改用行内代码**：把上述 10 份文档中的 64 条忽略目录链接改写为行内代码路径（`tmp/...`、`drafts/...`、`vendor/...`），保留历史路径说明而不伪装成可点击相对依据；干净 checkout 模拟降至 0 违规。
2. **显式检出只读基座**：在 [.github/workflows/gate.yml](../../../../.github/workflows/gate.yml) 的 `quick` 与 `full` 两个 job 中，使用已登记的 `actions/checkout@v7`（`persist-credentials: false`，不使用任何 secret）将公开仓库 `deepseek-ai/deepseek-harness` 按 [vendor/dsh-desktop.pin](../../../../vendor/dsh-desktop.pin) 钉住的 SHA `b830ec950faba0a46dda564be3e2d854afed94f1` 检出到 `vendor/dsh-desktop/deepseek-harness`。
3. **补全子包冻结依赖安装**：在 `quick` 与 `full` 的「安装依赖（有锁文件则锁文件安装）」步骤内保留原有根锁文件探测契约，追加 `pnpm --dir apps/sage-shell install --frozen-lockfile` 与 `pnpm --dir apps/sage-shell/seed install --frozen-lockfile`。公开 npm registry 已实测 `@deepseek-ai/dsh-base@0.2.2-rc.5` 返回 200，无需 `.npmrc` 或秘钥。
4. **运行环境迁至 `macos-15`**：当前仓库 `zjgulai/Sanbao` 为公开仓库（`visibility: public`），按用户确认将 `quick` 与 `full` 的 `runs-on` 从 `ubuntu-latest` 改为 `macos-15`，直接覆盖 `iconutil`、`sips`、Seatbelt 与 Electron GUI 检查；任何门禁断言与判据均保持原样，不做降级或 skip。

## Alternatives considered

- **维持 `ubuntu-latest` 并仅修文档坏链与 harness 检出**：不可独自跑通 `sage-assets-generated`、`sage-shell-quality` 与 `sage-idle-render`，需拆出 `portable + macOS host` 双 job；用户明确选择优先全量 macOS 跑通。
- **在门禁中将 Linux 缺失的 macOS 工具改判为 skip 或放宽测试**：否决，违反不得以 skip/放宽判据换取绿灯的红线（[ADR-0094](../../../adr/ADR-0094.md)）。
- **把 `tmp/`、`drafts/`、`vendor/` 文件反向纳入 Git 跟踪**：否决，破坏仓库清理边界与隐私隔离（[ADR-0272](../../../adr/ADR-0272.md)）。

## Consequences

- 本地执行 `ci-workflow.test.mjs`、`docs-links.test.mjs` 与干净 checkout `git ls-files -z` 模拟均通过（0 坏链）。
- 远端初跑 `47663590131`（提交 `10e1999ba`）中 `gate (full)` 67/67 + `--attest` 通过（`33m18s`），`gate (quick)` 主门禁 `17m16s` 通过（66/66）但在 `--attest` 复跑阶段因 `timeout-minutes: 30` 超时被取消。提交 `36e2ac140` 将 `quick.timeout-minutes` 调高至 `60` 并同步 `ci-workflow.test.mjs` 后，远端 `macos-15` Run `47669790481`（`https://github.com/zjgulai/Sanbao/actions/runs/47669790481`）双绿通过：`gate (quick)` `36m27s`（`66/66`、`checked=1416`、`failed=0`、`identical=true`）、`gate (full)` `35m41s`（`67/67`、`checked=1417`、`failed=0`、`sage-idle-render` `productFrames=0`、`identical=true`）。
- 公开仓库在 GitHub 托管 `macos-15` 上免费运行，但受并发数与排队时间约束；若未来仓库转为私有，需按 10× 分钟倍率重新评估拆分成 `ubuntu-latest` portable + 按需 macOS host job。
