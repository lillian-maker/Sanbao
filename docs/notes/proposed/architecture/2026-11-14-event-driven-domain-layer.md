---
title: 事件驱动域层（Source→Trigger→Eval→Ticket→Panel）设计契约
module: sage-shell
topic: event-driven-domain-layer
status: proposed
created: 2026-11-14
updated: 2026-11-14
owner: self
source: human+ai
---

# 事件驱动域层设计契约（Wave B / T9）

上游参照：[dsh-superagent-prototype docs/001-domain.md](https://github.com/deepseek-ai/dsh-superagent-prototype/blob/main/docs/001-domain.md)（域模型原文）与 [docs/002](https://github.com/deepseek-ai/dsh-superagent-prototype) 系列。本文只记录 Sage 侧的映射决策与取舍；域概念定义以原文为准。

- 对应 ADR：[ADR-0481](../../../adr/ADR-0481.md)。

## Problem

Sage 已有事件生产面但没有域层：

- `automation-scheduler.ts` 到期只写 `skipped`/`executor-not-wired`——触发事实有台账，无工作项、无人工确认、无执行。
- `dsh-schedule`（T4 已挂载）把提醒回投原 Session，是 agent 自助定时器，不产生"需要人处理的事项"。
- `fs-observation-policy` 已在组合内，文件变化线索已能到达 artifacts；`dsh-jobs` 记录后台执行。
- NotificationCenter（`notification-store.ts` + `notification-center-page.tsx`）是现成的待办卡面。

缺口不是底座（jobs/workflow/authorization/session 都在），而是 superagent 的**域层语义**：Source 自持 read position、Trigger 幂等、Mandate 不可变、Ticket 自持状态、Panel 待人确认后才执行。

## Decision

### 1. 域层住在 Electron main，不是 cordis 插件

Ticket/Mandate 是**产品治理事实**（谁授权、做了什么、谁确认），与 harness 能力插件不同层。main 侧已有同构先例：`automation-store.ts` 的 sealed ledger（`createDeviceSealer` + schemaVersion + 原子 rename + 0600）。域层新增 `<root>/domain/tickets.v1`，复用同一套封存与并发纪律；执行经既有 `sessionChannel`/`callBridge` 出口，不在 host 侧新开服务。

### 2. 首闭环只实现域层子集，其余显式延后

| superagent 概念 | Sage 首期实现 | 延后 |
| --- | --- | --- |
| Source | 定时（automation definitions 到期 + `ctx.schedule` 投递观察）+ 文件监听（fs 观察线索按 watch 规则过滤） | webhook、IM、轮询 Source（T15） |
| Trigger | 触发事件 + 幂等键（`sourceId:eventId`），写入 Ticket 前先查重 | 跨 Source 事件总线 |
| Thread | 按归并键归并（automation 的 `definitionId`、watch 的规范化路径），一个 Thread 至多一个进行中 Eval | Subscription 扇出、Correlation |
| Eval | **仅规则 gate**：白名单（playbookRef 绑定、watch 路径在授权根内）、节流、每日上限 → Decision `accept/ignore` | LLM assessment 层（T13 结构化契约之后） |
| Mandate | Ticket 内嵌不可变授权面：`{policyVersion, scope, expertRef, matchedRules, sourceIdentity}`；scope 扩大 = 新 Ticket | Policy 版本化同步机制 |
| Ticket | `domain/tickets.v1`：`open → ended`，人确认前不进 `running`；ended 可被人消息恢复 | Assignment 流水的完整状态机 |
| Assignment | 确认后绑定一次：`{ticketId, expertRef, sessionId?}`；Executor = 以 expert preset 启动的 session（§17 决策） | 多 Assignment、Executor 失败重试策略 |
| Panel | NotificationCenter 待办卡（`notification-delivery.deliver`）+ Automation/Orchestration 页 Ticket 详情 | 侧栏实时推送 |
| Channel | 回写 automation runs 台账 + Ticket 记录 + 交付通知 | Source 回执（评论/回复） |

### 3. 触发→待办→确认→执行的最小状态机

1. Source 产生 Trigger（幂等键去重；重启不重放——Source 侧 read position 落盘）。
2. Thread 归并；规则 gate 判定 `accept` → 生成 Ticket（含 Mandate）→ `open`。
3. Panel 出待办卡：标题、来源、Mandate scope、确认/驳回。
4. 人确认 → Assignment 绑定 expert preset → `sessionChannel.ensureSession` + 发送 Mandate 化的 prompt → Ticket `running`。
5. Executor 结束 → Channel 回写 run 记录与 Ticket `ended`（带结果摘要）→ 通知送达。
6. 人驳回 → Ticket `ended`(rejected)；Mandate 不撤销但 Ticket 不再复活，除非新 Trigger。

### 4. 继承的关键语义（不可砍）

- **幂等**：同一 Trigger 重复接受只生一个 Ticket（键 = `sourceId + sourceEventId`）。
- **Mandate 不可变**：scope 变化产生新 Ticket，不修改旧 Mandate。
- **Ticket 状态自持**：不跟随 Session 生死；Session 崩了 Ticket 仍 `running`/`ended` 由 Assignment 事实决定。
- **诚实边界**：gate 拒绝写 `ignored`（带规则名）；Executor 缺失写 `executor-not-wired`——绝不伪装成成功。

### 5. 明确不建（superagent rejected concepts 直搬）

不建跨 Source 身份映射；Eval 不调度延迟 Trigger（等待本身是一种 Source）；Ticket 状态不跟随 Session；不锁失败 Executor 的全部工具（只暂停自动输入）；不建"append to Ticket"Decision（后续讨论=Subscription，延后）；Correlation 只加上下文不路由。

## Alternatives considered

- **cordis 插件实现域层**：否决——域事实属产品治理，host 插件是 harness 能力；且插件无法触达 main 的 sealed store 与 NotificationCenter。
- **复用 `dsh-workflow`/`dsh-workflow-ptc` 编排**：否决为主干——workflow 是执行编排不是授权域；Assignment 只在确认后需要一次 session 启动，现有 `sessionChannel` 已够。workflow 留作 Executor 内部复杂步骤的可选载体。
- **直接在 automation-scheduler 上加执行**：否决——scheduler 只管"到点"，域层要管"该不该做、谁授权、谁确认"；混在一起会让定时器承担授权语义，违背单一职责。
- **Ticket 存 SQLite（session-query 同构）**：暂缓——首期 Ticket 量小，sealed JSON 与 automation ledgers 一致；量上来再迁移。

## Consequences

- 新增 `src/main/domain/`（store + gate + ticket 状态机 + assignment 派发），`index.ts` 装配一处。
- automation-scheduler 的 `executor-not-wired` 分支改为：到期 → 产生 Trigger → 域层 Ticket → 待办卡；`run-now` 同路径。
- 文件监听 Source **实际落在 main 的 `fs.watch`**：`workspaceFiles/changes` 只在已绑定 session 的 root 上开流（`resolveFileScope` 要求活 Session），`fs/observed` 线索来自工具写入而非 OS——域 Source 要的事件类（任何来源落盘、Session 存在之前）那条通路看不到。偏离原"复用不新建"结论的理由记录在 `watch-source.ts` 头注。
- `dsh-webhook`/`webhook-github`（T15）作为第三类 Source 接入同一 Trigger 入口。
- LLM Eval 层、Subscription 扇出、Channel 回执是后续迭代；首期 Panel 只有"确认/驳回"两个动作。
- 验收（对齐 T4→T9 关键路径）：文件落授权目录 → Trigger 幂等产生 → 待办卡可见 → 点确认 → expert session 执行 → run 台账与 Ticket 同步 ended。

## 实现状态（2026-11-14 深夜更新）

**已落地（main 侧域核 + 产品面）**：

- `src/main/domain/types.ts`：Trigger/Mandate/Ticket/Scope 词汇，语义对齐 superagent docs/001；`DomainScope` 为 `automation | fs-watch` 联合，两个 kind 都内嵌 `DomainExecutorBinding`（`matterRef/workspaceRoot/expertRef`，可空=诚实未绑）。
- `src/main/domain/ticket-store.ts`：`<root>/domain/tickets.v1` sealed ledger（0600 + 原子 rename + `processedKeys` 幂等环，cap 500/2000）。
- `src/main/domain/engine.ts`：`ingest`（去重→Thread 挂载→规则 gate→Ticket+Mandate→needsAction 卡）、`decide`（confirm/reject→Assignment→dispatch→ended）、`list`。Gate 按 scope kind 分支：automation 只认 `skipped/executor-not-wired` 边界触发且需 playbookRef；fs-watch 要求 instruction 非空。Policy 版本常量 `DOMAIN_POLICY_VERSION = sage.domain.policy.v1` 随 Mandate 落盘。
- `src/main/domain/watch-source.ts`：第二个 Source——声明式 watch 规则（`<root>/domain/watch-sources.json`，`sage.domain.watch.v1`）+ 封印 read position（`<root>/domain/watch-state.v1`，`{relpath: 'mtimeMs:size'}` 快照）。首 arm 以现状为基线不放行旧文件；停机期间的新增/改写在下一次 arm 的 diff 恰好触发一次；事件身份 = `relpath#version`。`fs.watch` 非递归监听直接子项。
- `automation-scheduler.ts`：tick 在 run 行落盘后经 `onRun` 产 Trigger；`run-now` 在 wiring 层同路径；`triggerFromAutomationRun` 把 definition 的 `executor` 字段搬进 Trigger scope。
- `automation-store.ts` + contracts + route parser：`AutomationDefinition.executor`（`{workspaceRoot, expertRef, matterRef?}`）经 `/.sage/automation` 的 `save` 闭合校验持久化；缺省=不绑。
- `main-domain-wiring.ts`：engine + watch source + automation wiring 装配；dispatch port 走 `sessionChannel.send({matterRef 或派生 domain:<kind>:<id>, workspaceRoot, text: ticket.instruction, agentPreset: expertRef})`；缺 workspaceRoot/expertRef → `executor-unbound`。
- `/.sage/domain` POST：local-system 路由（矩阵已登记 90 路径/101 方法记录）→ `createDomainWriteRunner` → `admitLocalSystemWrite` → `domainDecide` port → engine.decide。读半边骑 `/.sage/state` 的 `domain` 槽（tickets + armed Sources）。
- NotificationCenter 待办卡：`DomainNotifyInput.action = {kind:'domain-ticket', ticketId}` 经 `notification-delivery` → 台账记录 → 页面渲染"确认执行/驳回"按钮，`writeDesktopDomainTicket` 直连 decide route。
- Automation 页：监听源列表 + Ticket 列表/详情（`domain-tickets-panel.tsx`）；`failed`/`executor-unbound` 的 ended Ticket 提供"重新派发"（与 engine 的 retryable 规则一致）。
- 测试：`test/domain-engine.spec.ts`（14 例）、`test/watch-source.spec.ts`（6 例，含一次真实 fs.watch 触发）、`test/domain-e2e.spec.ts`（全链真实对象，唯一替身是 `sessionChannel.send` 记录缝）、route-skeleton 3 例、矩阵/组合/客户端断言更新。`tsc --noEmit` 干净；`node scripts/test.mjs run` 全量 305 文件 / 3467 例通过（1 例 skipped）。

**显式未落地（有名边界）**：

- LLM assessment 层（T13 结构化契约之后）、Subscription 扇出、Channel 对 Source 的回执、IM Source。
- ~~`dsh-schedule` 提醒回投未桥接为 Trigger~~ **已落地**：上游表行确实没有 Executor 绑定面（0.2.1-rc.5 复核），裁决走 Sage 侧映射文档 `domain/schedule-bindings.json`——桥（60s 轮询+sealed 读位）见 [ADR-0485](../../../adr/ADR-0485.md)，create 路径 `executorRef` 声明+绑定写/读位播种+dispatch 默认专家兜底见 [ADR-0487](../../../adr/ADR-0487.md)。
- Automation 定义目前只能经 `/.sage/automation` 的 `save`（fixture/API 直达）携带 `executor`；现有"新建自动化"表单只写本机草稿、不接 wire——绑定 UX 留待下一批。
- 崩溃缝隙：tick commit→onRun ingest 之间的微秒窗口内崩溃会丢该次 Trigger（run 行仍在，记为 `executor-not-wired`）；有界 reconcile 待做。
- watch 规则为设备侧 JSON 声明，编辑后需重启生效（MVP 边界）。
