---
title: A12 工具审计读模型——单次运行内闭环的调用、结果与审批对
doc_type: architecture
module: sage-shell
topic: tool-audit-read-model
status: stable
created: 2026-11-19
updated: 2026-11-19
owner: self
source: human+ai
---

# A12 工具审计读模型（ADR-0496）

- 日期：2026-11-19
- 状态：implemented
- 决策记录：[ADR-0496](../../../adr/ADR-0496.md)
- 来源：A12 票据（`docs/plans/agent-modules.json`），用户指令「做 A12」

## Problem

A12 的验收是「一次被拒的工具调用能在审计视图定位到审批回执与原因」。检索确认四个事实边界：

1. 唯一权威来源是 durable 会话日志：`tool/call`、`tool/result`、`approval/asked`、`approval/decided`。票据里的 `approval/request` 只是进程内 waterfall 名，日志里没有。
2. 现有审批回执（`approvals.ts`）按 relay requestId 建键，只存在内存、重启即空，且与日志 `approval/asked.id` 是两个 id 域，没有持久映射。
3. 审批拒绝的 `tool/result` 没有 `error.code`，拒绝句只在正文；`approval/asked.reason` 是「为什么来问」，不是拒绝原因。
4. 新增 `.sage/session/*` 读路由会被判 protected-effect（A10 先例）；`/.sage/session/history` 的 detail 已在同一 run 窗口读事件，天然包含上述四类记录。

## Decision

1. **扩展 detail，不加路由**：`SessionRunDetailOutcome` 的 read 变体新增 `toolAudit` 与 `toolAuditDropped`，在既有窗口内折叠。零新增路由、action、operation、grant、provider；route-authority 分母保持 91。
2. **配对规则**：`tool/call` 与 `tool/result` 按 callId 配对；`approval/asked` → `approval/decided` 按 ask id 配对；ask 经 `callId` 连接调用。同一 callId 有多条 ask 时不断言结论，置 `approvalAmbiguous`。
3. **不投影参数**：写族 `arguments` 含完整文件内容，main 无通用脱敏。失败说明取结果正文前 400 字符。
4. **只翻译结论**：`approvalOutcome` 限定基座四个 durable 结论加 `pending`。不声称「用户拒绝」——策略自动拒与用户点拒同形。
5. **有界具名**：最多 200 行、保留最新，丢弃数写 `toolAuditDropped`。
6. **界面**：会话右栏档案的运行详情内渲染，复用既有样式；不新增页面、设置项或右栏 tab。

## Alternatives considered

- **新增 `audit` action**：与 A10 同形的 17 文件改动（parser、operation、三处 grant 锁步、三个计数夹具），而验收只需要单 run 明细。
- **新 `/.sage/tools/audit` 路由**：会被 route-authority 判成 protected-effect，且要重钉 91/103 计数。
- **以 `approvals.ts` 回执为源**：进程内状态、重启即空，requestId 又在日志里不存在，无法满足「从会话日志派生」。
- **投影 arguments**：新增数据暴露面，且无脱敏实现。
- **跨 run / 跨 matter 的审计列表与导出**：需要新 action 与新准入，票据验收不要求，本轮不做。

## Consequences

- 审计只覆盖单次运行；跨 run 过滤、导出、参数回放都不提供。
- 审批结论不能回答「谁拒的」；更早的调用可能超出 200 行上限（已具名计数）。
- 新增两个 detail 字段让维护端 wire 形状变严：旧生产者（缺字段）在渲染层是具名拒绝，不是空审计。
- 页面消费方：会话档案的「展开详情」内新增工具调用审计区；两份既有 spec 的 detail 形状断言未受影响。
