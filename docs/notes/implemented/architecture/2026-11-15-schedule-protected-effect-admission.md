---
title: T18 schedule.create / schedule.delete 接入 protected-effect 权威链——复用 session.queue 作用域 + v3 发布代
doc_type: architecture
module: sage-shell
topic: schedule-protected-effect-admission
status: stable
created: 2026-11-15
updated: 2026-11-15
owner: self
source: human+ai
---

# T18 · schedule 管理写接入 protected-effect 权威链

- 对应 ADR：[ADR-0489](../../../adr/ADR-0489.md)。
- 前序：[ADR-0317](../../../adr/ADR-0317.md)（session 控制族准入链与 dispatch 缝合）、
  [ADR-0286](../../../adr/ADR-0286.md)（registry 准入三重绑定）、
  [ADR-0485](../../../adr/ADR-0485.md)（schedule→Trigger 投递链）、
  [ADR-0487](../../../adr/ADR-0487.md)（schedule Executor 绑定）。

## Problem

`POST /.sage/session/schedule` 自始即走 `protected-effect` 分类（
route-authority-matrix 早已登记 `protectedAdmission.required`），但十步链在
persistence 步必停：`ACTION_AUTHORITY_TABLE` 没有 `schedule.create` /
`schedule.delete` 条目，attempt 落不了盘，路由回答
`protected-effect-unavailable`。提醒面在 UI 已渲染而写路径永远拒绝。
同时 registry 按精确 operationId 解析，发布件里也没有这两个操作，即使补了表
也会在 registry 步再停一站。

## Decision

1. **复用 `session.queue` 作用域，不发新 `session.schedule` scope**：Host 提醒
   本质是一条尚未处理的队列项——定时器触发时其 prompt 出站进模型，正是
   queue 权限声明覆盖的 external-write。`decideRunRevision` 只为 send 作用域
   或 failed-retry 重入修订，先发新 scope 意味着**存量 matter 的当前修订
   永远声明不了它**，路由会对所有既有事项永久回答 unavailable。
2. **权威登记**：`ACTION_AUTHORITY_TABLE` 增加两条
   `requiredRoleRef: 'role:owner'` / `actionScope: 'session.queue'` /
   `external-write` / `requiresDecision: false`；persistence 因此能解析共享的
   session.queue requirement 条目并落 attempt。
3. **dispatch 缝合执行 + 拥有 attempt 闭合**：`SessionPromptDispatchOptions`
   增加可选 `scheduleCreate` / `scheduleDelete` 端口（缺席 fail closed
   not-dispatched）；`prepareDispatch` 解析两种 payload；create 以准入了的
   matterRef 调用（session 绑定由 provider 自己解析），delete 传
   `{matterRef, sessionId, id}`。确定性 `created`/`deleted`/`refused` 经
   `recordControlClosed` 同步闭合；`session-bindings-unreadable` 按
   「上游写从未发生」计确定拒绝；其余 post-call `unavailable` 保持
   outcome-unknown、attempt 开着、**绝不重放**。
4. **回执经 admission detail 回传，路由 1:1 映射**：新增 dispatch detail
   `schedule-created` / `schedule-deleted` 两个 kind，admission 侧
   `isSessionCoreDispatchDetail` 做形状校验；`scheduleWrite` 不再调 provider，
   消费 `admission.detail`（detail 异形降级 refused），与 approval stage-3
   同一合同。
5. **v3 发布代 + 洁净根重观测**：registry 9 个 operationId
   （+schedule.create/delete，`adapter:sage.schedule-store`）、requirement
   四 scope 不变但能力面按「declared==derived」重算（capability face 覆盖
   整份 registry 快照，四个语义 digest 全动）、matrix 4 条规则重发、
   `reobs-runtime-inventory.json` 同步刷新；发布脚本
   `scripts/publish-session-schedule-ops.mjs` 自带 round-trip 与干跑自检，
   `scripts/refresh-session-matrix.mjs` 承担「声明面不动、仅观测移动」的
   matrix-only 重发。
   **fixture 必须录自洁净根**：worktree 中此前未提交的 fixture 录自本机
   dev 根——该根带 `cordis.local.patch.yml` 与两条 plugin 安装台账
   （T17 试装），`computeOverlayPolicyDigest` 把 localPatch 计入
   overlayPolicyDigest、plugin 文件计入 artifactSetDigest，二者都进
   runtimeDescriptorDigest；artifact-set-recording 的既有契约断言
   recorded overlay == `computeOverlayPolicyDigest(shipped, undefined)`，
   即录制对象必须无 local patch。正确录制 = 对无 patch/plugin 的洁净根
   （`/tmp` 物化）跑 `inventory-probe.mjs`：descriptor
   `7cf378da…`、artifactSet `46532577…`、overlay `f014d520…`
   （null-patch），矩阵四规则钉此描述符。
6. **grant 补齐**：trial policy 模板 +两条 external-write grant（63 表操作 /
   63 表内非读 grant / 2 表外 / 19 读 / 共 84），provisioning note 与
   ADR-0352 计数同步。

## Alternatives considered

- **新发 `session.schedule` scope**：被否——如上 D1，存量修订无法获得新
  scope，等于对既有事项永久拒服；且 requirement 发布面保持四条最小。
- **路由直调 provider（维持 admission 后旁路 dispatch）**：被否——违反
  「admitted 链单执行点」先例（ADR-0317 D4），attempt 闭合与回执出处会
  分裂成两个家。
- **把 post-call `unavailable` 拍扁成 refused**：被否——上游写可能已落，
  拍扁成确定拒绝就是伪造事实；保持 open + outcome-unknown 是既有语义。
- **`session.send` `mode: 'steer'`**：本任务明确不做——persist 步显式拒绝
  非 queue 模式属更大的独立语义设计，此处只如实标注边界。

## Consequences

- `POST /.sage/session/schedule` 的 create/delete 走出
  `protected-effect-unavailable`，沿十步链到 dispatch 拿真实回执。
- **真实运行时证据**（dev 根隔离 local patch + plugin 台账后物化到与
  录制一致的洁净代际 `5ef68d1f`，trial mode、无 API key）：
  create → `state:'created'`，record `schedule-51854702-92bc-…`，
  `scheduledAt 2026-11-15T07:11:26.879Z`；到点后
  `harness/sessions/…/session-1066044c-…/session.v4.jsonl.zstd`
  seq 234 出现 `agent/inbox/spliced` 的 `[SCHEDULE REMINDER]` 回投、
  seq 240 `user/message` 带 `source.kind='schedule'`，投递时间戳
  07:11:26.886Z 与 scheduledAt 对齐；delete 对 pending 记录
  （`schedule-b19545ac-…`）与已触发记录（`schedule-51854702-…`）均答
  `state:'deleted'`。turn 6 因 `MISSING_CREDENTIAL` 结束属预期
  （验证按约定不带 API key），与 schedule 缝合无关。
- 四个 target semantic digest 全部换代——所有 pinning 测试常量、
  re-observation fixture、registry snapshot id 同步更新；矩阵规则与
  requirement 条目本体除能力面外零变化（发布自检断言）。
- **plugin 安装/本地 patch 与 runtimeDescriptorDigest 的耦合缺口**：
  二者计入描述符 → 带它们的根永远配不上随仓发布的矩阵
  （send/schedule 一律 `matrix-pair-not-found`），materialize 的
  WARNING 是现成提示；打包产物若允许安装插件则需独立的 re-pair 或
  排除机制，属后续决策，不在本任务范围。
- 未投递前的不确定写仍开着 attempt：重启后按既有 reconcile 语义处理，
  不会静默双写。
- `steer` 边界显式登记：后续若要支持，需独立决策 persist 语义与
  session.send 的非 queue 分支。
