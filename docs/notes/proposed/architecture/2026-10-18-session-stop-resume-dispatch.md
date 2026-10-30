---
title: stop/resume 真实 dispatch——front authority 闸门与 Host 控制端口
doc_type: architecture
module: sage-shell
topic: session-stop-resume-dispatch
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: human+ai
---

# stop/resume 真实 dispatch

- 对应决策：[ADR-0370](../../../adr/ADR-0370.md)（proposed）

## Problem

`composition.ts` 的 `stopSession` / `resumeSession` 在 HEAD `910847bc` 上无条件返回 `refused`，不调用已注入的 `sessionStop` / `sessionResume`。`ACTION_AUTHORITY_TABLE` 也没有 `session.stop` / `session.resume`，identity 步骤在 policy 读取前答 `unavailable`。

完整 protected-effect 十步链无法直接复用：`session-prompt-target.ts` 要求 requirement 快照声明对应 `actionScope`，`session-prompt-registry.ts` 要求快照内存在对应 `operationId`。P0-5 票（`docs/plans/2026-10-14-sage-ai-session-and-rea-p0-tickets.md:137`）明确 stop/resume 的 `effectClass`、`requiresDecision`、publication 文本尚未裁定。因此完整链对已授权调用者仍会停在 target / registry 并答 `protected-effect-unavailable`。

## Decision

1. 在 `action-authority-table.ts` 注册两条 authority 条目：stop 为 `session.stop` / `external-write`，resume 为 `session.resume` / `local-write`，均为 `role:owner`、`requiresDecision: false`。四维取自 fresh-root provisioning 样例（ADR-0352 D2，`2026-10-15-fresh-root-provisioning-p0-5-t3.md:119/145`），不得偏离。
2. `composition.ts` 的两个路由改为 `admitSessionCorePrecheck`（caller → context → candidate → identity/policy）闸门；`allowed` 后调用 main 注入的 `sessionStop` / `sessionResume`。端口是唯一效果 owner，返回的 `SessionControlOutcome` 原样进入响应。resume 的 `workspaceRoot` 取 `matterLinks()` 中该事项唯一的默认 link 的 `workspacePath`；renderer 提交值只作传输提示，不用作 create cwd。
3. 端口缺席返回 `session-stop-unavailable` / `session-resume-unavailable`；端口抛错返回既有的 `protected-effect-outcome-unknown`（客户端已按未定结果处理），`paused` 读取实时通道投影；admission 拒绝保留其具名 code。

`dispatched` 在无 dispatch 步骤时不可达；本实现不构造伪 receipt，也不在 composition 之外二次调用端口。

## Alternatives considered

- 完整十步链：拒绝。target / registry 无条目；补 publication 需要 owner 裁定，属单独票。
- main 伪造 dispatch receipt 再让 composition 调真实端口：拒绝。durable attempt 会在效果前记为成功，并制造两个效果 owner。
- 直调 raw provider：拒绝。违反 ADR-0249 / ADR-0250 的零调用边界。
- 并入六操作 publication：拒绝。需要新的 owner 决策、矩阵规则与 registry operation，超出 P1-T4 写集。

## Consequences

- 已授权的 stop/resume 到达 Host 控制端口；未授权、authority 缺失与上下文漂移仍 fail closed。
- 两操作不做 target / compatibility / registry / preflight 复核；publication 仍是 P0-5 未裁定项。
- 组织 policy 必须提供 `session.stop` / `session.resume` 两条 grant（字段与上表完全一致），否则 identity 步骤答 `protected-effect-denied`。
- 真实长任务停止、resume 顺序派发与重启回读尚未在安装副本验收。
- **P1-T8/P1-T11 已修**：resume 抛错时，可证明未发出的三类 bridge 错误回滚当前项为 `pending` 并保留自身 code；其余抛错返回 `protected-effect-outcome-unknown`，该项保持 `dispatching` 并持久化 `dispatchRequestId`，不可自动重放。下一次显式 resume 先按权威 queue 快照对账：有该 requestId → 标 `submitted` 不再派发；无迹 → 回 `pending` 并用同一 requestId 重派（基座 rpcId 去重）；快照不可用 → `session-resume-reconcile-unavailable`，不派发。两条 renderer 路径共用该端口。

## 验证读数

- `pnpm --dir apps/sage-shell run typecheck`：退出码 0，无输出。
- `node scripts/test.mjs run test/protected-session-effects.spec.ts test/session-core-identity.spec.ts test/authorization-assembly.spec.ts test/session-routes.spec.ts test/pending-inputs.spec.ts`：`Test Files 5 passed (5)`、`Tests 48 passed (48)`。
- 验收 1（长任务 2 秒内 paused=true）：未运行。无真实长任务与安装副本回合。
- 验收 2（resume 按序 dispatch）：Host 实现与 `pending-inputs.spec.ts` 的既有断言通过；路由到端口的派发由新增 spec 覆盖。真实模型回合未运行。
- 验收 3（不再无条件 `protected-effect-unavailable`）：新增 spec 证明授权通过后端口被调用一次且响应等于端口 outcome；resume 端口收到 main-owned `/trusted/workspace`，不接收 renderer 的 `/renderer/path`；端口抛错时答 `protected-effect-outcome-unknown` 且 `paused` 取实时投影；未授权路径仍按名拒绝。
- 验收 4（重启后 paused 读回）：**已落地**（[ADR-0422](../../../adr/ADR-0422.md)）。`pending-inputs.spec.ts` 新增跨进程重启模拟用例，在同一 `pendingDir` 上创建全新的 `createPendingInputs` 与 `createSessionChannel` 实例，验证磁盘 `.device-key` 与 `.pending` 密文读回 `paused: true`、待继续条目及 `dispatching` 冻结项的 `dispatchRequestId` 对账恢复。
- 观察（未复现结论）：一次误触发的全量 suite（257 files / 2480 tests）在修复前有 3 个失败，其中 `session-core-identity.spec.ts` 与 `authorization-assembly.spec.ts` 是本次注册条目的精确 pin，已更新并通过定向复跑；`desktop-experts-window.spec.ts` 的 fatal 失败与本改动无已知关系，未继续调查。

## P1-T8/P1-T11 验证读数

- P1-T8 Red（修复前）：`node scripts/test.mjs run test/pending-inputs.spec.ts` → `Test Files 1 failed (1)`、`Tests 3 failed | 9 passed (12)`。三条新用例因 `callBridge` 抛错直接外逸而失败。
- P1-T11 Green：`pnpm exec vitest run test/pending-inputs.spec.ts test/protected-session-effects.spec.ts test/desktop-session.spec.ts test/session-region-bridge.spec.ts` → `Test Files 4 passed (4)`、`Tests 68 passed (68)`。
- `pnpm exec tsc --noEmit` → 退出码 0。
- 覆盖：unknown 项保持 `dispatching`；第二次 resume 无 queue 迹时复用同一 requestId 重派；queue 有迹时标 `submitted` 且不再派发；快照不可用答 `session-resume-reconcile-unavailable` 且零派发；React 路径把 unknown 映射为 uncertain；legacy 路径对两个 code 显示「未再次派发」的核对句。
- 未证明：真实 bridge 断连/超时场景未跑，只注入了等价 throw。真实基座的 rpcId 去重只由 ADR-0236 的既有证据支持，未在本轮重跑。P1-T11 之前遗留的无 `dispatchRequestId` 的 `dispatching` 项无法对账，会持续答 `session-resume-reconcile-unavailable`。

## P1-T12 真机探针读数

- 探针：`apps/sage-shell/test/support/session-control-real-probe.mjs`，由 `test/session-control-real.spec.ts` 启动。
- 真实 Electron main + Host 在全新 0700 root 启动：`booted=true`，`bootstrap.runtime.status=ready`，`auth.status=signed-out`，`identityFailure=null`。
- 三条 case 均按名 blocked：`stop-paused=identity-signed-out`、`resume-dispatch=identity-signed-out`、`unknown-reconcile=unknown-not-injectable`。**需要真实登录与模型凭据，未运行。**
- 清理：`hostExitRequested=true`、`forceExitUsed=false`、`fatal=null`；探针退出后按临时 root 扫描 `ps`，无孤儿进程。
- 未证明：真实长任务 2 秒内 paused、stop 后 resume 的非空 dispatched、unknown 后的真实对账；三者均需要真实身份、事项/工作区与模型凭据。探针不使用 fake bridge。
- 读数口径：P1-T12 的探针读数是**工作树读数**。probe 文件本身已提交（8bbe2d87），但当时被启动的 app main 含其他会话未提交的试用 seam，且 `lib/` 由工作树构建；HEAD 上没有该 seam 时读数不成立。其余 spec 读数由官方 runner `node scripts/test.mjs run ...` 复跑，源码已提交。

## P1-T14 试用模式重跑读数

- 命令：`SAGE_TRIAL_MODE=1 node scripts/test.mjs run test/session-control-real.spec.ts`（工作树试用模式，当时未提交）。
- `bootstrap.auth.status=signed-in`，`identity-signed-out` blocker 消失。
- `stop-paused=blocked（no-active-matter，activeContext=inactive）`。
- `resume-dispatch=blocked（no-active-matter）`。
- `unknown-reconcile=blocked（unknown-not-injectable）`。
- 清理：`hostExitRequested=true`、`forceExitUsed=false`、`fatal=null`；无孤儿进程。
- 结论：试用模式把身份层打通；下一层阻塞是 active matter/工作区。真实长任务与模型回合仍需真实事项、工作区与凭据，未运行。
- 读数口径：本次是**工作树读数**（试用模式当时未提交）。
