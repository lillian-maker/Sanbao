---
title: 冷启动会话发送修复——session/projections 无激活队列读（A29）
doc_type: other
module: sage-shell
topic: cold-session-send-projections-fallback
status: implemented
created: 2026-11-24
updated: 2026-11-24
owner: self
source: ai
---

## Problem

A29（[票据](../../../plans/2026-11-22-agent-architecture-uiux-execution-tickets.md)）：应用重启后，所有已有会话的 `session/send` 永久拒绝 `protected-effect-unavailable`，`retryable:true` 为假信号（16 次重试跨 4.5 分钟全拒）。`isIdleFirstSend` 要求 `queue.state==='read'`，而 `readQueue` 只读 `session/control` 基线——基线 `queues` 只含 live/attached 会话，冷会话既无 `inbox` 投影也无 legacy 行 → `queue-snapshot-absent` → `queue.state='unavailable'` → 拒绝；`code:null` 使具名原因坍缩为通用码。

## Decision

基座契约判定（读 `dsh-api-session-controller` / `dsh-session-query` pin 源）：`SessionController.projections(request, signal)` 提供「sequenced baseline / cached hints / null」三级精确投影读；`sessionQuery.observeSession` 的冷路径全量加载会话日志并经 `preparedProjections` 重建全部注册投影。`agent/inbox/spliced` 是 durable 事件——**inbox 投影可脱离 agent attach 重建**，冷会话缺失的是「投影未发布」而非「队列不可知」。

实现（5 文件，+176/-27）：

1. **新桥端点 `session/projections`**（`protocol.ts` + `bridge-endpoints.ts`，read 类）：payload `{sessionId}` → `sessionController.projections`，不激活 Session。
2. **`readQueue` 冷回退**（`session-channel.ts`）：基线既无 inbox 投影也无 legacy `queues` 行时回退 `session/projections`；仅 `kind:'sequenced'` 权威——`migration-required`（cached hints）与 `null`（会话不存在）保持不可读，不猜空队列。inbox 折叠逻辑抽为 `occurrencesFromInbox` 与 live 路径共享。
3. **`queue.reason` 回填**：unavailable 槽位携带 `queueSnapshot.code`（`queue-snapshot-absent`/`bridge-host-not-ready`/桥 answer code），contracts.ts 既有 `reason` 字段首次被填充。
4. **桥失败透传**：`readProjectedInbox` 不再把桥 error 一律坍缩为 `queue-snapshot-absent`，具名 code 随行。
5. **`notIdle` 回落**（`session-prompt-persistence.ts`）：顶层 `code` 缺席时取 `queue.reason`——冷会话队列缺失不再坍缩为 `protected-effect-unavailable`，具名原因到达路由。

`retryable` 复核结论：根因消除后冷会话不再触发该拒绝；残余 unavailable 维持 `retryable:true`（与既有策略一致——`SAGE_STATIC_REFUSAL_CODES` 仅 4 个 matrix 静态码），具名 code 随行供归因。

## Alternatives considered

- **发送前 attach/resume 会话**：可行但把「读队列」升级为「激活 agent」——resume 有副作用（恢复执行、可能续跑中断 turn），为一次只读准入检查付出写语义代价；基座已提供无激活投影读，直接用它。
- **把冷会话当空队列放行**：不可接受——`null`/migration 态下「确空」与「未知」不可区分，会把真异常静默放大。

## Consequences

- 冷启动后既有会话恢复可发；队列面板/`resume` 对账/`stop` 的 `readQueue` 调用点同享回退（resume 对账在冷会话上首次真正可用）。
- 验证：触达 spec 111/111（`session-queue`/`host-bridge-endpoints`/`session-prompt-persistence`/`session-prompt-dispatch`，含冷会话回退与 reason 透传新用例）；全量 vitest 3963 过、3 红均为 `watch-source`/`domain-e2e` 的 fs.watch 环境抖动（与本变更模块无导入交集，gate:full 在安静机 62/62 绿）；typecheck、build 绿。
- dev 运行时 CDP 两轮冷启动复验：新世代 `2d4cc4eb` 物化激活后重启，既有会话 `session/send` 首次即 `accepted` → attempt `succeeded`（`req-sage.68701d7a`、`req-sage.86133fd9`），证据 `tmp/a29-cold-shots/report.json`。
- 边界：packaged 形态需新 DMG 生效（同 A28 先例）；`migration-required`/`null` 仍判不可读——会话真删时拒绝语义保持诚实。
