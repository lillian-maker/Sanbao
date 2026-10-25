---
name: session-18-rows-host-integration
description: 16 条会话/产物/差异/澄清状态的 hostIntegration 真实回合取证记录与 wire-shape 修复说明。当审阅 S01/S02/S08/M01/M02/A01/A02/P01/P14 的 hostIntegration 证据时使用。
---

# 会话、产物、差异与澄清 16 行 hostIntegration 真实回合取证记录（2026-10-25）

## Problem

在完成 130/148 行的五维收敛后，剩余 18 条 `required` 行中（除 `QDR.S01.session.streaming` 已 `hostIntegration: verified`、`QDR.P16.review.summary` 已 `hostIntegration: not-applicable` 外）共有 16 条会话、产物、差异、锚点与澄清行缺少真实 DeepSeek 模型回合的 `sage.host-turn-evidence.v2` 取证：

- `QDR.S01.session.running`
- `QDR.S02.clarification.waiting` / `QDR.S02.clarification.custom` / `QDR.S02.clarification.submitted`
- `QDR.M01.reply.completed` / `QDR.M01.reply.actions`
- `QDR.M02.file.writing` / `QDR.M02.edit.expanded`
- `QDR.A01.changes.created` / `QDR.A01.diff.created` / `QDR.A01.diff.modified`
- `QDR.A02.output.html` / `QDR.P14.preview.html`
- `QDR.S08.reply.interrupted` / `QDR.S08.reply.continued`
- `QDR.P01.anchor.preview`

在首轮真机模型回合探针中发现三处真实 wire-shape 失配：
1. `apps/sage-shell/src/main/session-channel.ts`：真实 Host 日志中 `tool/call` 的 `data.arguments` 为 JSON 字符串（而非对象），原代码仅接受 `isRecord(data.arguments)`，导致 `file` 与 `createContent` 恒为 `null`。
2. `apps/sage-shell/src/main/session-channel.ts`：真实 Host 日志中 `tool/result` 的 `data.message` 将调用 ID 放在 `message.toolCallId` 与 `message.source.callId`，原代码仅检查 `message.callId`，导致 `fileWrites` 条目永远停留在 `state: "running"` 且无法提取 diff hunk。
3. `apps/sage-shell/src/host/bridge-endpoints.ts` 与 `apps/sage-shell/src/host/index.ts`：固定版本 `0.2.0-rc.2` 的 `@deepseek-ai/dsh-api-workspace-files` 中 `changes(scope, path, signal)` 为三参数签名（第二参数为 `path`），且回合结束后才发起的短时 `workspaceFiles/changes` 流需要重放本轮 `fs/observed` 事件记录的文件变更线索，才能被 `POST /.sage/artifacts/observe` 与 `workspaceFiles/stat` 确认为 `ready` 产物卡。

## Decision

1. **修复 `session-channel.ts` 的 `tool/call` 与 `tool/result` 折叠**：
   - 新增 `toolArgumentsOf(raw)` 同时支持对象与 JSON 字符串格式的 `data.arguments`。
   - 新增 `toolResultCallIdOf(message)` 同时支持 `message.callId`、`message.toolCallId` 与 `message.source.callId`。
2. **修复 `bridge-endpoints.ts` 与 `host/index.ts` 的 `workspaceFiles/changes` 桥接**：
   - 当 `files.changes.length >= 3` 时传入 `(scope, '.', cancellation.signal)`，保持对双参数测试桩的后向兼容。
   - 在 `host/index.ts` 中监听 `fs/observed` 事件并记录本 boot 的文件变更线索，在 `workspaceFiles/changes` 收到 `ready` 帧后重放属于当前 `scope.workspaceRoot` 的线索，供 `artifacts.observe()` 通过 `workspaceFiles/stat` 核验版本并生成产物卡。
3. **按 [ADR-0399](../../../adr/ADR-0399.md) D1–D5 逐行生成独立 `sage.host-turn-evidence.v2` 证据文件**：
   - 使用 `apps/sage-shell/scripts/capture-session-18-rows-visual.mjs` 在真实 `Sage Dev` 实例上驱动 `deepseek-official / deepseek-flash` 完成 `write` + `edit` 回合、`ask_user` 澄清回合以及 `stop` + `resume` 续作回合。
   - 经 `buildHostTurnEvidence`（含 `scanForSensitive` 脱敏扫描）生成 16 份 `passed: true` 的 `sage.host-turn-evidence.v2` 证据文件（位于 `docs/notes/implemented/packaging/evidence/2026-10-25-*-host-turn.json`），将 16 行的 `hostIntegration` 升为 `verified`。

## Alternatives considered

1. **仅修改单元测试夹具而不修复真实 wire-shape**：被拒绝。真实 Host 产生的 `tool/call` 与 `tool/result` 在未修复前无法在桌面端渲染文件写入摘要、差异行与产物卡。
2. **多行共用同一份 `sage.host-turn-evidence.v2` 文件**：被拒绝。按 [ADR-0399](../../../adr/ADR-0399.md) D3，每行绑定各自独立的 `2026-10-25-<slug>-host-turn.json` 证据文件。

## Consequences

1. `session-channel.spec.ts` 与 `host-bridge-endpoints.spec.ts` 新增真实 wire-shape 与三参数 `workspaceFiles/changes` 回归测试并全部通过。
2. 全部 148 条 `required` 行的 `hostIntegration` 均已收敛为 `verified` 或经裁定的 `not-applicable`（`0 pending`）。
3. 本批证据采自当前工作树（`worktreeClean: false`），按 [ADR-0399](../../../adr/ADR-0399.md) D4，`scope.provesCurrentHead` 诚实记为 `false` 并在行 `blockers` 中注明。
