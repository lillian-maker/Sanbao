---
title: 候选包对话验证仪器对齐 Figma 终版表面并补齐真实回合证据
module: packaging-sage
topic: candidate-verification-figma-final-realignment
doc_type: architecture
status: stable
created: 2026-11-13
updated: 2026-11-13
owner: self
source: human+ai
---

# 候选包对话验证仪器对齐 Figma 终版表面并补齐真实回合证据

关联决策：[ADR-0434](../../../adr/ADR-0434.md)（验证入口本体）、[ADR-0448](../../../adr/ADR-0448.md)（就绪条与凭据 chip 删除）、[ADR-0449](../../../adr/ADR-0449.md)（开工确认卡）。任务来源：飞书台账 TODO-C01。

## Problem

`verify-candidate.mjs` 冻结于 ADR-0448 之前的界面契约，对 0.1.5 候选三阶段全不可跑：

1. `cold-start` 等 `[aria-label="对话就绪条件"]`——该就绪条已按 Figma 终版删除（`c6755c96`）。
2. `refusal` 期望旧事项创建流与凭据 chip——现行为新任务 → 开工确认卡 → 「开始执行」→ 自动首回合。
3. `real-turn` 的「恢复事项」断言与 composer 就绪文案同样过期。

重写过程中实跑又暴露三个仪器自身缺陷（产品侧均无缺陷）：

4. **`runtime-inventory-pending` 竞态**：发送落在运行时清单扫描窗口内时，准入如实拒绝（草稿保留、具名原因）。renderer 按钮可点与 main 侧就绪不同步，单次点击必然落败；r4 stderr 探针证实第三次发送（约 6 秒后）即通过。
5. **会话入口缺失**：`返回应用` 落在「新任务」compose-new 意图上，该 composer's 发送走 `beginQuickStart` 开工确认卡路径，永远到不了既有会话——r5 实跑 30 次点击全部静默 no-op，直发 `/.sage/session/send` 反而 `accepted`。
6. **`findSecret` 误报**：证据根内 `sage-root/harness/.credentials.yaml` 是产品自身的 owner-only 凭据库，key 本就合法落盘；全量扫描必然命中，真实回合永远无法判绿。

## Decision

只改仪器，不改产品。`verify-candidate.mjs` 三处实质修订：

### 相位重写（对齐当前表面）

- `cold-start`：断言 `[data-sage-desktop-mounted]`、composer、`发送任务` 禁用态、无就绪条、无虚假可用性声明。
- `refusal`：新任务草稿 → 发送 → `开工确认卡` → `开始执行` → `[aria-label="当前会话"]` → `.turn-failure-note` 含「缺少凭证」与「前往模型设置」→ 工作区页 `[data-workspace-turn-failure="named"]` 同断言。
- `real-turn`：工作区缺凭据动作 → 模型设置 → UI 键入 key → 保存 → catalog 设默认模型 → 凭据文件 `0600` → 返回应用 → **侧栏 `.sidebar-tree-matter` 行进入会话**（替代已删除的旧入口假设）→ `waitForInventoryReady` → 首发「就绪」→ 重启 → `新任务` → `恢复事项` → S002 保持关闭 → 二发「继续」→ DOM 无 key。

### 就绪门禁 `waitForInventoryReady`

轮询 `/.sage/state` 的 `readout.plugins.state === 'read'`——该信号要求扫描 settle + available + 宿主 epoch 一致，与 protected-effect 准入所需事实同源。三个发送前置点（开工确认、首发、重启后二发）统一等待；120 秒超时如实报最后观测值，不用重试掩盖真失败。`sendTurn` 原有的草稿保留重试保留作残余竞态兜底，每次 attempt 记录 `readContextFacts`。

### `findSecret` 凭据库豁免

命中结果过滤 `basename === '.credentials.yaml'`——产品凭据库是 key 唯一合法静态位置；其余任何文件（验证产物、应用日志、会话转录、DOM 快照）命中仍判泄漏失败。

## Alternatives considered

1. **给 renderer 的 `canSubmit`/投影补 runtime 槽位，让按钮禁用表达就绪**：拒绝。本批证据表明分歧是投影形状与时序问题，main 侧准入本就权威；为测试便利改产品投影属于本末倒置，且 ADR-0448 已明确就绪条删除。
2. **发送重试循环代替就绪等待**：拒绝。`runtime-inventory-pending` 是如实拒绝，盲重试把「等待就绪」与「掩盖持续不可用」混为一谈；等待信号与准入同源才可判定。
3. **直发 `/.sage/session/send` 绕过 UI**：拒绝。验证目标是产品真实用户路径；直发只作失败诊断（`rawSend`），且会真实入队污染会话（r5 教训）。
4. **扫描时整体排除 `sage-root/`**：拒绝。会话日志/转录同样不应携带 key，排除整个数据根会漏掉真实泄漏面；只豁免凭据库文件名。

## Consequences

- r6 全量实跑通过：`packaging-sage/staging/verify-0.1.5-r6/verification-result.json`，`passed: true`，19 项断言全真。真实回合证据：turn1 `completed`/reply「就绪」、重启后 turn2 `completed`/reply「继续」，transcript 双向新行、key 不在 DOM/证据、凭据文件 `0600`。
- 运行参数注意：DMG 的 `source.commit` 是构建时 HEAD（`226e47ef`），其后的证据/矩阵提交不改二进制；重跑须 `--expect-source-commit 226e47efb64dd9e32c57584009c5bc2c3b32cc88`，不得以当前 HEAD 为期望。
- 单测 12/12 通过（纯函数未动；`findSecret` 过滤在调用侧，测试面不变）。

### 排障中发现的产品缺陷（另案跟踪，不在本批修复）

r5 诊断探针的 `accepted` 发送在回合执行中被杀进程，留下**未闭合 attempt**（`attempt-started` 无对应关闭事件）。此后该会话每次 `session.send` 在 persistence 步被 `startAttempt` 的 `active-attempt` 域规则拒绝，路由折叠为 `protected-effect-unavailable`（ADMISSION-PROBE `stage:"persistence"` 实锤）。`reconcileSessionAttempt`（ADR-0293）未能闭合：会话日志中 `turn/end seq21 kind:interrupted` 的持久化证据存在，但 close runner 的 `hasMatchingTurn`/`readPersistedTurnEnd` 链路未放行。**强杀回合中进程可使会话发送永久拒绝**——真实用户可达路径，建议立项。证据：`verify-0.1.5-r5/sage-root` sqlite `business_matter_events` stream_version 7 无后续关闭事件。
