---
title: 专家 composer 真实消息冒烟收口 + 冷启动会话发送缺陷立案（A29）
doc_type: other
module: sage-shell
topic: expert-composer-smoke-cold-send
status: implemented
created: 2026-11-24
updated: 2026-11-24
owner: self
source: ai
---

## Problem

A28（专家 preset 批量激活失败）修复后剩余一项验收缺口：composer 选中专家后**真实发消息**需模型路由与凭证。本次补齐该冒烟，并在过程中暴露一个独立于专家链路的阻断级缺陷。

冒烟方法：dev 模式 Electron（Electron 43.3.0 pin）+ PM15 打包根的 APFS 克隆（`tmp/a28-smoke-root`）+ trial workspace，CDP 端口驱动；模型凭证经 `/.sage` 真实凭证路由写入克隆根（`state:saved`，describe 回 `configured:true, source:file`），模型目录默认 `deepseek-official/deepseek-flash`。凭证明文只存在于 `tmp/` 600 权限密件文件，全程不回显、不进 git。

## Decision

### A28 冒烟结论：通过（dev 形态）

- composer 专家菜单 53 项全部显示「可运行」（A09 四态徽标与 roster 真值一致）。
- 选中「衡远」（preset `agt-001`）→ chip 显示 `主责：衡远`，提交时草稿注入 `[@preset:agt-001]`。
- 发送经 `/.sage/session/send`（与 `submitDesktopSession` 同形同路由）：`accepted`（`mode:'queue'`，requestId 由 attempt ID 派生）→ attempt `succeeded` → 助手回复自述「衡远 / Preset agt-001」。
- 持久化证据：会话日志含 `【岗位专家 Preset：agt-001 · 核心技能组…】` 上下文条；audit `session.effective_context.evaluated` 记 `sources:[expert:agt-001]`；telemetry `endKind:completed`。
- 温会话二轮（同 boot）：standard 与 `agt-001` 各一，均 `accepted`、turn 完成（`session-d8518c23` 两个 `turn/end`，agt-001 上下文条 ×5）。
- 证据目录：`tmp/a28-send-shots/`、`tmp/a28-ui-shots2/`、`tmp/a28-two-turn-shots/`、`tmp/a28-cold-shots/`、`tmp/a28-resend-shots/`。

### 新缺陷立案：A29（P0，内测阻断）

冷启动（应用重启）后，任何已有 `sessions/bindings.json` 绑定的会话，`/.sage/session/send` 一律 `{"state":"refused","code":"protected-effect-unavailable"}`，`retryable:true` 但内部无自愈路径——16 次重试跨约 4.5 分钟全拒。同 boot 内刚完成两轮真实回合的会话，重启后失能；无 session 绑定的新事项不受影响。

机理（`SAGE_DISPATCH_PROBE=1` 取证）：

- `PERSISTENCE-PROBE {"branch":"send-not-idle","state":"read","execution":"idle","paused":false,"code":null,"pending":0,"queue":0}` → `ADMISSION-PROBE stage:persistence`。
- `isIdleFirstSend` 要求 `queue.state==='read'`；`readQueue`（`main/session-channel.ts:113-168`）在 `session/control` 基线帧中找不到冷会话的 `projections[sessionId].values.inbox`（legacy `queues[sessionId]` 同样缺席）→ `queue-snapshot-absent` → `queue.state='unavailable'`（`session-channel.ts:750`）。
- `code:null` 使具名原因在 persistence 层坍缩为通用 `protected-effect-unavailable`；`contracts.ts` 已有 `reason` 字段但未回填。

修复方向（票据 A29 实施方案）：判定基座契约——冷会话 inbox 投影缺失是「队列确空」还是「投影仅在 agent attach 后发布」；若后者，准入前需走基座既有 attach/resume 语义；同时回填 `queue.reason`、复核 `retryable` 分级。

## Alternatives considered

- **把缺失投影按空队列放行**：拒绝。无法区分「agent 未启动故无队列」与「队列投影尚未发布」，fail-open 可能在队列真实非空时丢消息，违反 fail-closed 准入原则。
- **UI 点击发送冒烟替代路由直发**：UI 点击到达同一路由并获同一真实拒绝（冷会话），二者等价；温会话的 UI 点击复验留待 A29 修复后补做。

## Consequences

- A28 验收判据全部满足：53 专家 preset enabled + packaged 同愈 + composer 专家真实消息端到端（dev 形态）。packaged 形态的 composer 冒烟未做（需在 DMG 安装根配置凭证），列为可选补强。
- A29 为内测阻断级缺陷：每次重启应用后全部历史会话失能。建议 P0 优先修复。
- 凭证卫生：本次使用的 DeepSeek key 曾出现在会话记录中，应视为已暴露并轮换/吊销；`tmp/a28-smoke/deepseek-api-key` 密件文件在冒烟结束后删除。
