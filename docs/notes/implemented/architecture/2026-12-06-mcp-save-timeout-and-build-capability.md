---
title: MCP 保存回执盘面核对（MCP-PROD-01）与打包产物能力自检（MCP-PROD-02）
doc_type: architecture
module: sage-shell
topic: mcp-connector-prod-readiness
status: stable
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# MCP 保存回执盘面核对与打包产物能力自检

本记录落地 [ADR-0626](../../../adr/ADR-0626.md) 与 [执行票据](../../../plans/2026-12-06-mcp-connector-prod-readiness-tickets.md) 中的 `MCP-PROD-10`、`MCP-PROD-01` 与 `MCP-PROD-02`。

## Problem

1. **保存回执超时误判失败（`MCP-PROD-01`）**：`writeDesktopMcp` 以 `SAGE_REQUEST_TIMEOUT_MS`（5000ms）发起 `POST /.sage/extensions/mcp`，而主进程在超时后完成了 `remint` 与 `cordis.local.patch.yml` / `mcp-metadata.json` 落盘，renderer 直接返回 `{ kind: 'unavailable', code: 'mcp-store-unavailable' }`，导致界面报错而磁盘已写成功。
2. **源码修复未进打包产物无拦截（`MCP-PROD-02`）**：0.2.3 staging 构建的 `mcp.js` 缺少 `inject: ['credentials']`，`sage-profile-template` 缺少 `host/mcp-tool-approval.js` 与父会话审批路由，分类器仍在旧路径，此前只能靠人工 `grep` 发现。
3. **临时明文凭据残留（`MCP-PROD-10`）**：`tmp/outputs/` 下 6 个调试隔离根残留 `.credentials.yaml` 明文副本。

## Decision

1. **保持 5000ms 请求超时与 ADR-0518 receipt 契约不变，在保存超时后做有界磁盘核对（`MCP-PROD-01`）**：
   - `apps/sage-shell/src/main/extensions/mcp.ts` 的 `McpServerView` 与 `apps/sage-shell/src/main/local-system-runners.ts` 的 `isMcpServerView` 新增向后兼容可选字段 `updatedAt`。
   - `apps/sage-shell/src/product/app/desktop/extensions/mcp-actions.ts` 的 `writeDesktopMcp` 在 `action === 'save'` 且捕获 `TimeoutError` / `AbortError` 时，调用 `reconcileTimedOutMcpSave` 轮询 `readDesktopMcpServers()`（默认最多 4 次、间隔 1500ms）。
   - 只有同时满足 `serverName`、`transport`、端点/命令以及新鲜度证明（编辑态 `updatedAt !== previousUpdatedAt`，或新建态 `Date.parse(updatedAt) >= startedAtMs - 1000`）才判定为 `{ kind: 'saved', restartRequired: true, recoveredAfterTimeout: true }`；否则 fail closed 返回 `{ kind: 'unavailable', code: 'mcp-save-timeout' }`，不把旧记录或 `remint` 拒绝误判为成功。
   - `apps/sage-shell/src/product/app/desktop/extensions/mcp-form.tsx` 传入 `editingServer?.updatedAt`；`mcp-form-v2.tsx` 对 `recoveredAfterTimeout` 显示超时核实落盘提示与重启横幅，对 `mcp-save-timeout` 保持失败警告并关闭重启横幅。
2. **新增部署字节级产物能力校验并接入 `assemble.sh`（`MCP-PROD-02`）**：
   - 新增 `packaging-sage/scripts/verify-mcp-build-capability.mjs`，只读取 `<Sage.app>/Contents/Resources/` 下的部署字节，逐项断言：
     - `app/lib/main/extensions/mcp.js` 包含 `expandTemplates === true ? { inject: ['credentials'] } : {}`；
     - `sage-profile-template/profile/sage-host/host/mcp-tool-approval.js` 导出 `installMcpToolApproval` 与 `tools/pre-execute` 钩子，且 `host/index.js` 导入并调用；
     - `sage-profile-template/profile/sage-host/host/approval-relay.js` 包含 `mcp__` 与 `parentSession` 路由；
     - `sage-profile-template/profile/sage-host/base/mcp-tool-classifier.js` 存在（若缺失且旧路径 `app/lib/product/experts/mcp-tool-classifier.js` 存在则显式指出），且 `app/lib/profile/layout.js` 登记两项 `HOST_LIB_FILES`。
   - 将该校验接入 `packaging-sage/assemble.sh`（紧接 `verify-bundle.mjs` 之后），新增 `pure` 层单测 `packaging-sage/scripts/verify-mcp-build-capability.test.mjs`，并更新 `packaging-sage/tests/test-manifest.mjs`（总计 20 项，pure 层 15 项）与 `scripts/gates/sage-packaging-contracts.test.mjs`。
3. **清理 `tmp/` 临时凭据副本（`MCP-PROD-10`）**：核实日常根 `~/Library/Application Support/Sage/harness/.credentials.yaml` 可读且含 `MCP_KB_AGENT_QA_PROD_AUTH` 后，删除 `tmp/outputs/` 下 6 个 `.credentials.yaml` 文件；日常根验证会话未动，待用户另行确认后清理。

## Alternatives considered

- **直接放宽 `SAGE_REQUEST_TIMEOUT_MS` 或改动 ADR-0518 receipt 封口**：拒绝（违反 [ADR-0626](../../../adr/ADR-0626.md) D4 与 `MCP-PROD-01` 停止条件）。
- **超时后只要在列表里看到同名服务器即报已保存**：拒绝（编辑失败被 `remint` 拒绝时旧行仍在磁盘上，必须核对 `updatedAt` 才不会假绿）。
- **只检查 `apps/sage-shell/src/` 源码或 `git log` 代替产物字节校验**：拒绝（违反 [ADR-0626](../../../adr/ADR-0626.md) D2，源码修复不会自动证明已打进构建）。

## Consequences

- **Red → Green 实测**：
  - `MCP-PROD-10`：`find tmp -name node_modules -prune -o -name '.credentials.yaml' -print` 返回空；日常根 `.credentials.yaml`（324 字节，`key_matches=1`）完整保留。
  - `MCP-PROD-01`：`(cd apps/sage-shell && node scripts/test.mjs run test/mcp.spec.ts test/generation-remint.spec.ts test/product-app/desktop-mcp-form-v2.spec.tsx test/product-app/desktop-mcp-form.spec.tsx)` 4 个文件 50/50 通过；`pnpm --dir apps/sage-shell run typecheck`、`pnpm --dir apps/sage-shell run build` 与 `node scripts/gates/sage-architecture-rules.mjs` 均退出码 `0`。
  - `MCP-PROD-02`：对当前 0.2.3 staging 运行 `node packaging-sage/scripts/verify-mcp-build-capability.mjs packaging-sage/staging/Sage.app --json` 退出码 `1`（4 组检查共 9 条违规）；对由当前构建 `apps/sage-shell/lib/` 组装的临时 bundle 运行退出码 `0`；`pnpm run test:packaging-sage`（15/20 pure 通过）、`node --test scripts/gates/sage-packaging-contracts.test.mjs`（6/6 通过）与 `node packaging-sage/tests/shell-scripts-bash32-safety-test.mjs` 均退出码 `0`。
- **未验证与保留边界**：
  - 实机打包构建下的 GUI 保存超时恢复与写审批两态：未运行（待 `MCP-PROD-03/04/06` 重打包后验收）。
  - `packaging-sage/tests/fixture-test.sh`：属于滞留的 0.1.16 时代 platform 测试（缺 `lib/main/commerce-mcp-server.js` 与 `input-build-stamp.json`），不在本批改动射程内，已还原未修改。
  - 日常根验证任务会话保留未删，待单独确认。
  - `pnpm run gate:full`：未运行。
