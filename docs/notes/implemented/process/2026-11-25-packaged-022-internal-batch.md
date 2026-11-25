---
title: 0.2.2 内测 DMG 批次出包与 A30/A31/A32 packaged 终验
status: implemented
date: 2026-11-25
---

## Problem

A31（composer 不自动聚焦）、A32（会话转录顺序三层结构缺陷）与 A30 产品面修复（ADR-0540 启动时 policy reconcile）均以「生效于下个 DMG 批次」为边界交付。本批次需要出 `0.2.2` 内测包承载三项修复，并在 packaged 形态完成终验；同时把 `packaging-sage` 契约测试从「release/notarized 单一形态」改为按 `product.json` 模式分支，支撑 internal 批次。

## Decision

1. **批次配置**：`product.json` → `0.2.2/1`、`distribution=internal`、`signing.notarized=false`、`Sage-0.2.2-internal-arm64.dmg`；`lib.mjs` 版本钉同步（`0.2.2/1`）。`first-run-copy.json` 的 `dmgGuide` 回到内测渠道文案（`internalChannel` + Gatekeeper 绕行步骤），`releaseChannel`/`notarizedDisclosure` claim 保留供正式版批次；DMG 指南经 `render-dmg-guide.mjs` 重渲染。
2. **契约测试模式化**：`dmg-window-layout-test`、`dmg-contract-test`、`promote-evidence-test` 三个 spec 按 `product.json` 的 `signing.notarized` 分支——notarized=false 时断言 internal 渠道与 Gatekeeper 警告在位、公证回执与 gatekeeper 启动记录缺席；promote-evidence 的 distribution/trialBuild 断言改为对照 config 而非硬编码 `release`/`false`。
3. **出包链**：`pnpm --dir apps/sage-shell build` → `produce-inputs.sh --replace`（generation `sage-0-2-2-build-1-arm64`）→ `assemble.sh --replace` → `sign.sh --execute`（Developer ID Application KUCMBTLGS8，SHA-256 `9de5a8e6…62e9`）→ `dmg.sh --execute --replace`。internal 批次跳过 `notarize.sh` 两段。
4. **验收与晋升**：`accept-dmg` `passed=true`（sha256 `f1bd326e…a5e9c7`，source commit `6b858544`）→ `promote-evidence --replace` 晋升 16 文件证据包，`current-release-manifest` 重指 0.2.2；`sage-release-evidence` 门禁复核 exit 0。
5. **安装与 packaged 终验**：`/Applications/Sage.app` 由 0.2.1 就地替换为 0.2.2（旧包删除后 ditto 新装；0.2.1 DMG 仍在 `packaging-sage/release/`）。`env -u ELECTRON_RUN_AS_NODE` 直启二进制 + `--remote-debugging-port=9777`（IDE 环境变量泄漏会让 Electron 以 Node 模式运行并报 `bad option`，dev-debug.mjs 有同款防御）。登录后 CDP 实测：
   - **A30**：启动日志 `organization policy reconcile current`——本机 policy 已是 86 条全量，reconcile 判定无需补；补 grant 路径由 spec 覆盖。
   - **A31**：点击「新任务」→ `document.activeElement` = `TEXTAREA|任务输入`（证据 `tmp/pkg-smoke/a31-autofocus-022.png`）。
   - **A32**：「真机会话走查」会话（12 turn）→ 12 个 `.turn-stream` 各自内嵌本 turn `.user-message`，`uncoveredEchoRows=0`，用户/助手逐对相邻（证据 `tmp/pkg-smoke/a32-transcript-order-022.png`）。

提交：`6b858544`（升版+契约模式化）、`978cfde0`（证据晋升），均已推送。

## Alternatives considered

- **internal 批次继续公证**：不采纳。本批目的是快速承载三项修复的 packaged 终验；公证链路已在 0.2.1 release 批次验证，internal 批次沿用既有 self-sign-free Developer ID 形态，Gatekeeper 绕行说明随指南下发。
- **契约测试为 internal 单独复制一份**：不采纳。三处 spec 改为按 config 分支后，release 批次回归时自动走 notarized 断言，不产生第二份测试事实。

## Consequences

- A30/A31/A32 三票的 packaged 复验边界全部关闭，票据排期行已回填 0.2.2 实证。
- `current-release-manifest` 现指向 internal 批次证据（`distribution=internal` 如实记录）；0.2.1 release 证据包保留在 evidence 目录，DMG 本体仍在 `packaging-sage/release/`。
- internal 批次不含公证回执与 gatekeeper 启动记录——`promote-evidence`/`sage-release-evidence` 已按 `notarized` 分支正确处理，非公证批次不伪造该证据。
- 遗留：DeepSeek API key 与 p12 密码 `456258` 仍建议轮换；x64、自动更新 feed、分发渠道仍是独立批次。
