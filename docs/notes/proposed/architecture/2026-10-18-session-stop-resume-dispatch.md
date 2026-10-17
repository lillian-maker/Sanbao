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
- **已知未修（不在本票写集）**：`session-channel.ts` 的 resume 在 `session/prompt` 抛错（例如 `bridge-result-unknown` / `bridge-host-lost`）时不会 revert 已 `beginDispatch` 的项，该项停在 `dispatching`，后续 resume 不再选中它；需单独票修复 Host。本票只把该失败如实报为 `protected-effect-outcome-unknown`。

## 验证读数

- `pnpm --dir apps/sage-shell run typecheck`：退出码 0，无输出。
- `node scripts/test.mjs run test/protected-session-effects.spec.ts test/session-core-identity.spec.ts test/authorization-assembly.spec.ts test/session-routes.spec.ts test/pending-inputs.spec.ts`：`Test Files 5 passed (5)`、`Tests 48 passed (48)`。
- 验收 1（长任务 2 秒内 paused=true）：未运行。无真实长任务与安装副本回合。
- 验收 2（resume 按序 dispatch）：Host 实现与 `pending-inputs.spec.ts` 的既有断言通过；路由到端口的派发由新增 spec 覆盖。真实模型回合未运行。
- 验收 3（不再无条件 `protected-effect-unavailable`）：新增 spec 证明授权通过后端口被调用一次且响应等于端口 outcome；resume 端口收到 main-owned `/trusted/workspace`，不接收 renderer 的 `/renderer/path`；端口抛错时答 `protected-effect-outcome-unknown` 且 `paused` 取实时投影；未授权路径仍按名拒绝。
- 验收 4（重启后 paused 读回）：`pending-inputs.spec.ts` 的重启用例只复用同一内存 store，未证明磁盘读回；该条待新机 / 安装副本验证。
- 观察（未复现结论）：一次误触发的全量 suite（257 files / 2480 tests）在修复前有 3 个失败，其中 `session-core-identity.spec.ts` 与 `authorization-assembly.spec.ts` 是本次注册条目的精确 pin，已更新并通过定向复跑；`desktop-experts-window.spec.ts` 的 fatal 失败与本改动无已知关系，未继续调查。
