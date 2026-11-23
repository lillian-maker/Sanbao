---
title: 方案 A 收口：打包图补齐 commerce-mcp-server.js、手机审批桥接活会话与在环红线评测集记录
doc_type: architecture
module: sage-shell
topic: phase2-closing-runtime-packaging-eval
status: stable
created: 2026-11-22
updated: 2026-11-22
owner: self
source: human+ai
---

# 方案 A 收口：打包图补齐、手机审批桥接活会话与在环红线评测集

- 日期：2026-11-22
- 对应 ADR：[ADR-0529](../../../adr/ADR-0529.md)
- 关联记录：[ADR-0524](../../../adr/ADR-0524.md)（A24 在环评测）、[ADR-0527](../../../adr/ADR-0527.md)（纯 `arm64` 打包）、[ADR-0528](../../../adr/ADR-0528.md)（方案 2 深度接线）

## Problem

方案 2 落地后的实勘发现三处最后一公里接缝：

1. `packaging-sage/scripts/runtime-graph.mjs` 的 `RUNTIME_ASSETS` 未收录动态 spawn 的 `lib/main/commerce-mcp-server.js`，导致打包态 `Sage.app` 缺失跨境算子 MCP 服务入口。
2. `main-collaboration-knowledge-wiring.ts` 中 `createMobileApprovalBridge` 仍挂着空列表与 `no-active-approval-session` 占位回调，未绑定主进程活跃事项的真实 `approvals.read/answer`，退出应用时亦未显式释放监听套接字。
3. 评测集缺少覆盖 Wave 2–7 新红线（确定性毛利算子、专家最小工具边界、KV Cache 前缀稳定、出站密钥脱敏）的 `--runner harness` 专项任务集。

## Decision

1. **补齐打包运行时图**：在 `packaging-sage/scripts/runtime-graph.mjs` `RUNTIME_ASSETS` 登记 `lib/main/commerce-mcp-server.js`，同步更新 `runtime-graph-builtins-test.mjs`，并重跑 `produce-inputs.sh --replace` → `assemble.sh --replace` → `sign.sh --plan` 实证 `Sage.app/Contents/Resources/app/lib/main/commerce-mcp-server.js` 真实落包。
2. **手机审批桥接通真实活审批与退出清理**：`createKnowledgeAndCollaborationWiring` 暴露 `bindMobileApprovalPorts` 与 `revokeMobileBridge`；`main/index.ts` 将活跃事项 `approvals.read` / `approvals.answer` 绑定至审批桥并在 `app.on('before-quit')` 清理套接字；「设置 › 安全」渲染确定性 5×5 配对码视觉矩阵 `PairingCodeVisual`。
3. **新增在环评测红线任务集**：新增 `docs/eval/tasks.harness-v2.json`（4 条 `boundary/retention` 任务，不干扰既有 `docs/eval/tasks.v1.json` 静态回放基线），实跑 `scripts/eval/run.mjs --runner harness --trials 2` 验证 `Pass^2 = 100%` 且 `verifySignedEvalReport` 验签通过。

## Alternatives considered

- **直接向既有 `docs/eval/tasks.v1.json` 追加新任务**：否决。`docs/eval/runs/latest` 为历史静态回放集，追加新 ID 会使既有 `--runner replay` 产生无意义的 `reply-missing`；拆分为独立 `tasks.harness-v2.json` 兼顾零回归与在环红线覆盖。

## Consequences

- 正面：消除打包态漏文件隐患与最后一处主进程占位桩，`Sage.app` 与 `--runner harness` 形成完整端到端闭环。
- 边界：`main/index.ts` 保持 `< 1680` 行，`desktop/` 全目录 `< 800` 行，91 条路由权威表不变。
