---
title: T15 schedule 触发 Ticket 与 Executor 绑定——create 声明 executorRef + 默认专家兜底
doc_type: architecture
module: sage-shell
topic: schedule-executor-binding
status: stable
created: 2026-11-15
updated: 2026-11-15
owner: self
source: human+ai
---

# T15 · schedule 触发 Ticket 与 Executor（专家）绑定

- 对应 ADR：[ADR-0487](../../../adr/ADR-0487.md)。
- 前序：[ADR-0485](../../../adr/ADR-0485.md)（schedule→Trigger 桥与绑定文档所有权）、
  [ADR-0481](../../../adr/ADR-0481.md)（T9 域层 MVP 与 Executor 绑定随 Mandate）、
  [ADR-0484](../../../adr/ADR-0484.md)（0.2.1-rc.5 基座）。
- 设计原稿：[2026-11-14-event-driven-domain-layer.md](../../proposed/architecture/2026-11-14-event-driven-domain-layer.md)
  「显式未落地」段记录的本缺口，本批闭合。

## Problem

`schedule → Trigger → Ticket → 确认 → Executor` 链缺最后一环：T15a 的
schedule Source 只能读**手写** `domain/schedule-bindings.json`，产品面没有
任何声明 Executor 的入口；dispatch 拿到 `expertRef: null` 只能落
`executor-unbound`。用户裁决：**create 请求携带 `executorRef` +
默认专家兜底**——人只在规则里声明一次，Ticket 确认不再重复选人。
0.2.1-rc.5 复核结论：上游 `ScheduleTask`/`catalog` 行仍只有
`sessionId/title/prompt/timing/lastDelivery`，**没有任何 Executor/预设绑定键**——
绑定只能住在 Sage 侧映射文档。

## Decision

1. **`scheduleCreate` 请求面加 `executorRef`**（可选）：`'default'` 或一个
   preset id（`agt-001` 形状）。缺席 = 旧语义（仅回投原 Session，不产工单）。
   `route-skeleton` 解析器做形状校验；`main-session-satellites` 把它从
   timing selector 中剥出，**不进上游 create payload**。
2. **create 先验证后落上游**：executor 端口（`schedule.ts` `deps.executor`）
   依次验 ref 形状 → 观测到的 runtime roster（未知 `executor-ref-unknown`、
   坏 preset `executor-preset-broken`；roster 未观测则放行、裁决胜在
   dispatch）→ matter 默认工作区 → 绑定文档可读。任一不过，具名拒绝，
   上游提醒不存在。
3. **绑定行 + 读位播种随 create 提交**：upstream `schedule/create` 成功后写
   `schedule-bindings.json` 行（`workspaceRoot` 来自 matter 可信默认工作区，
   `expertRef` = 声明值或 null=default），并向 `schedule-state.v1` 播种
   `''` 空基线——新建提醒无历史，**第一次投递必须触发**。写失败补偿删除
   上游提醒（`schedule-binding-write-failed`），不留半绑定。
4. **读位语义补一处基线缝**：绑定在「从未投递」时被首次观测，也记 `''`
   而非跳过——否则首轮投递会被误判为「先于绑定的历史」吃掉。
5. **dispatch 兜底与具名拒绝在 `main-domain-wiring` dispatch port**：
   `expertRef !== null` → roster 校验（unknown/broken 具名拒绝）；`null` →
   观测到 roster 的 `defaultPresetId`，roster 缺席 → `executor-preset-unavailable`。
   全部失败落 ended `failed` + `lastDispatch.code`，**永不伪造
   `executor-unbound`**。`sessionChannel.send` 契约不变（`agentPreset`）。
6. **UX**：`schedule-panel` 新建表单加「执行专家」下拉（选项只列
   registry∩preset-bundle 的专家，外加「默认专家」「仅提醒」）；
   `domain-tickets-panel` 卡片与 NotificationCenter 待办文体显示执行专家
   （别名解析自 `EXPERT_PRESET_BUNDLES`/`EXPERT_REGISTRY`）。
7. **删除联动**：`schedule/delete` 成功后清同名绑定行； dangling 行虽惰性
   （id 不回 catalog）但会是虚假声明。

## Alternatives considered

- **上游字段扩展**：0.2.1 无可用绑定键，改上游破 pin（ADR-0008）——否决。
- **确认时再选人**：违背用户已批「最少打扰」裁决——否决。
- **设计态 expert-registry 直接兜底默认**：registry 是目录数据，不代表运行时可
  执行；兜底只能取 runtime-effective roster 的 `defaultPresetId`——否决。
- **绑定文档并进 tickets.v1 / state**：绑定是 Source 规则不是 Ticket 事实，
  与 watch/webhook 的「规则文档归 Source 所有」一致——否决。

## Consequences

- 链闭环：`create(executorRef) → bindings 行+'' 播种 → 投递 → Trigger(scope
  带 expertRef) → Ticket → 待办卡显执行专家 → confirm → send(agentPreset)
  → ended`。E2E：`test/domain-schedule-executor-e2e.spec.ts` 3 例
  （声明 preset / 'default' 兜底 / stale ref 具名 failed）。
- Mandate 仍是 `{matterRef, workspaceRoot, expertRef}` 三元组随 scope 走——
  与 watch/webhook 先例一致，无顶层 `executorRef` 字段（对域模型契约零偏差）。
- 已知边界：绑定文档是设备本地声明，上限 64 行；轮询分钟级；roster 未观测时
  声明可落绑定、裁决推迟到 dispatch；Automation 定义表单（非 schedule 表单）
  仍无绑定 UX（沿用 T9 原文边界）。
- `schedule.ts` 新增具名拒绝：`schedule-executor-unavailable` /
  `executor-ref-invalid` / `executor-ref-unknown` / `executor-preset-broken` /
  `executor-workspace-unavailable` / `schedule-bindings-unreadable` /
  `schedule-binding-write-failed`；dispatch 新增 `executor-preset-unknown` /
  `executor-preset-broken` / `executor-preset-unavailable`。
