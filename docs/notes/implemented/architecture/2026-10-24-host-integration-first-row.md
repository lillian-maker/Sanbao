---
title: hostIntegration 首行取证（QDR.S01.session.streaming，blocked）
doc_type: architecture
module: sage-shell
topic: host-integration-first-row
status: review
created: 2026-10-24
updated: 2026-10-24
owner: self
source: ai
---

# hostIntegration 首行取证（QDR.S01.session.streaming）

Status: blocked（本行未升级，`hostIntegration` 仍为 `pending`）

## Problem

- 全库 `hostIntegration` 的 `verified` 数为 0/206。
- [ADR-0399](../../../adr/ADR-0399.md) 已裁定 D1–D5 判据。还没有一行按这组判据取证。
- 本任务的目标行是 `QDR.S01.session.streaming`。该行 `ui` 与 `applicationService` 都是 `verified`。
- 该行 `applicationService.routeRefs` 只有一条：`GET /.sage/session/stream`。
- 现有唯一 `passed: true` 读数是 [2026-10-23-packaged-first-run-host-turn.json](../packaging/evidence/2026-10-23-packaged-first-run-host-turn.json)。它被 0 行引用。
- 该读数由 `packaged-first-run-probe.mjs` 生成。探针驱动 `POST /.sage/session/send`、`GET /.sage/state`、`POST /.sage/session/attempt-status`、`POST /.sage/session/history`。
- 探针不启用 CDP `Network` 域。探针不记录 `GET /.sage/session/stream`。证据 builder 也没有 stream 段。
- 因此现有读数无法按 D3 绑定本行。
- 本机环境没有 `DEEPSEEK_API_KEY`。真实 host 回合需要这个凭据。
- 系统安装位 `/Applications/Sage.app` 不是 trial build。它的 `sage-build.json` 没有 `product.trialBuild`。探针在该 artifact 上被 `trial-mode-not-active` 拒绝。
- trial artifact 存在。`packaging-sage/staging/Sage.app` 的 `trialBuild` 为 true，source commit 是 `379a3721`。当天内测 DMG 也是 trial build，source commit 是 `bda38992`。
- 用 staging trial artifact 加 fresh root 重跑后，探针走完 bootstrap、adopt、draft、link、select、readiness，然后停在 `model-credential-absent`。
- 两个 trial artifact 都落后当前 HEAD `3461082e`。staging artifact 落后 31 个提交。

## Decision

1. `QDR.S01.session.streaming` 的 `hostIntegration` 保持 `pending`。本任务不提议 `verified`。
2. 不生成新的 `sage.host-turn-evidence.v2`。完成门槛拒绝未完成回合。探针结果写明 `hostTurnEvidence.reason = "turn-not-completed"`。
3. 不修改矩阵。不调用 `deriveSummary()`。不执行 `git add` 或 `git commit`。
4. 结论是 blocked。原因有两项，必须同时补齐：
   - owner 提供 `DEEPSEEK_API_KEY`。
   - 探针在同一回合记录 `GET /.sage/session/stream` 的实际观测。

## D1 · 同一受控执行连接、回合真的结束、不绕过 main

- 2026-10-23 读数满足 D1 的三条：`send.state=accepted`、`send.mode=queue`（文件第 20-25 行）；`host.rpcIdEqualsReceiptRequestId=true`（第 26-31 行）；`attempt.status=succeeded` 且 `durableRun.endReason=completed`（第 32-47 行）。
- 这份读数的轮次走的是 `POST /.sage/session/send`。它不是 `GET /.sage/session/stream`。
- 本次运行没有产生 `send`。探针停在凭据前置。本行的 D1 未取得。
- 未运行：带 `DEEPSEEK_API_KEY` 的真实回合。

## D2 · 定义性内容另有证据（流式 Markdown 结构）

- [desktop-session.spec.tsx:181-209](../../../../apps/sage-shell/test/product-app/desktop-session.spec.tsx) 挂载真实 `useDesktopSession` controller。流中到达的 `## 半标题` 渲染为 `<h2>`，`- 一项` 渲染为 `<li>`。
- [session.ts:734-767](../../../../apps/sage-shell/src/product/app/desktop/session.ts) 的 `consumeSessionStream` 读取 `data: {"text":...}` 帧。
- [session-controller.ts:130-158](../../../../apps/sage-shell/src/product/app/desktop/session-controller.ts) 在投影报告 `execution === 'executing'` 时启动订阅。
- [projection-read-routes.spec.ts:29](../../../../apps/sage-shell/test/projection-read-routes.spec.ts) 登记了该路由的 case。
- [route-authority-matrix.json:913-940](../../../../apps/sage-shell/src/appservice/route-authority-matrix.json) 的 `currentAuthority.status` 是 `compliant`。
- 这些引用支撑 `ui` 与 `applicationService`。它们不证明 host 回合。D2 不能顶替 D1 或 D3。

## D3 · 一条读数只支撑一行，且必须走该行自己的路由

- 矩阵里只有 `QDR.S01.session.streaming` 的 `routeRefs` 包含 `GET /.sage/session/stream`。
- 没有任何行的 `routeRefs` 包含 `POST /.sage/session/send`、`POST /.sage/session/attempt-status` 或 `POST /.sage/session/history`。
- 13 行的 `routeRefs` 包含 `GET /.sage/state`。这些行不定义会话流式输出。用投影读取冒充 session 路径被 D3 禁止。
- 探针的回合路由在 [packaged-first-run-probe.mjs:499](../../../../apps/sage-shell/test/support/packaged-first-run-probe.mjs)、第 540 行、第 550 行、第 581 行。全文件 `Network.` 命中 0 次。全文件 `session/stream` 命中 0 次。
- 证据 builder 在 [packaged-first-run-evidence.mjs:119-175](../../../../apps/sage-shell/test/support/packaged-first-run-evidence.mjs) 组装文档。文档没有 stream 段。
- 结论：现有探针无法绑定该行。

## D4 · provesCurrentHead 与 artifact 绑定

- 2026-10-23 读数的 `scope.provesCurrentHead` 是 `false`（文件第 9 行）。按 D4，引用它的行必须在 blocker 写明「artifact 来自 dirty worktree，不证明当前 HEAD」。
- 本次检查发现更强的边界。可用的 trial artifact 都不是当前 HEAD 构建：
  - `packaging-sage/staging/Sage.app` 的 source commit 是 `379a3721`，落后 HEAD 31 个提交。
  - 当天内测 DMG 内的 app source commit 是 `bda38992`。
- 两个 artifact 的 `source.relevantTrackedWorktreeClean` 都是 `false`。
- 当前 evidence builder 的 `artifact.sourceCommit` 读的是运行时的仓库 HEAD，不是被启动 app 的 `sage-build.json`。旧 artifact 配干净工作树会写出一个错误的 `provesCurrentHead: true`。
- 若后续回合在脏工作树上运行，delta 的 blocker 必须写明「artifact 来自 dirty worktree，不证明当前 HEAD」。若 artifact 落后 HEAD，还必须写明 artifact 的真实 commit。

## D5 · 阴性对照

- [desktop-session.spec.tsx:241-258](../../../../apps/sage-shell/test/product-app/desktop-session.spec.tsx) 覆盖三种坏帧：无法解析的 JSON、`text` 不是字符串、没有 `data: ` 行。三种帧都不渲染。随后一个合法帧正常渲染。
- [projection-read-routes.spec.ts:29](../../../../apps/sage-shell/test/projection-read-routes.spec.ts) 与第 50-70 行覆盖具名拒绝 `session-stream-unavailable`。没有 read runner 时路由在 raw provider 之前 fail closed。
- 两条链都有 tracked 测试引用，本地运行均通过。
- D5 仍要求这些对照与同一回合的 D1 读数一起使用。本次没有回合。

## 最小改动建议

1. 在 `packaged-first-run-probe.mjs` 的 `connect()` 之后发送 `Network.enable`。
2. 扩展 CDP socket handler。当前 handler 只处理带 `id` 的响应，会丢弃事件。把 `Network.requestWillBeSent` 与 `Network.responseReceived` 交给收集器。
3. 收集器只匹配 `GET /.sage/session/stream`。记录请求次数、响应 status、mimeType、首次请求与响应时间，以及它们相对 `send` 和 `turnEnd` 的顺序。
4. 在 `packaged-first-run-evidence.mjs` 增加 `stream` 段。只有同一次运行观测到响应时才写 `observed: true`。未观测到时写明原因，不写 0。
5. builder 读取被启动 app 的 `Contents/Resources/sage-build.json`。记录 artifact 的 `source.commit` 与 `product.trialBuild`。`trialBuild !== true` 时拒绝写 evidence。
6. owner 提供 `DEEPSEEK_API_KEY` 后，用 fresh root 与 trial artifact 重跑。
7. 按 D1 三条核对。若工作树不干净，按 D4 写 blocker 文本。
8. 全部成立后，才在矩阵 delta 提议 `hostIntegration: verified` 与 `evidenceRef`。

## Alternatives considered

- **用 2026-10-23 的 send 读数关闭 `session.streaming`。** 拒绝。D3 禁止。探针没有 stream 观测。
- **用 `GET /.sage/state` 的投影读取冒充 session 路径。** 拒绝。D3 与任务都明确禁止。
- **直接手写一份 `passed: true` 的 v2 JSON。** 拒绝。D1 与 D6 禁止。builder 的完成门槛也会拒绝未完成回合。
- **用 `/Applications/Sage.app` 重跑。** 拒绝。该 artifact 不是 trial build。实测在 bootstrap 被 `trial-mode-not-active` 拒绝。
- **先写 Network 捕获代码，再用失败回合取证。** 拒绝。失败回合不满足 D1。未运行的代码属于 P-04「写了但从没跑到」。
- **把 `QDR.S01.session.streaming` 的 `hostIntegration` 记 N/A。** 拒绝。该行有真实 Host 路径 `GET /.sage/session/stream`，前件为真。

## Consequences

- `QDR.S01.session.streaming` 保持 `pending`。全库 `hostIntegration verified` 仍为 0。
- 本次记录了两个独立缺口：凭据前置、探针没有 stream 观测。两者补齐后可一次跑通。
- 本次还记录了一个 artifact 绑定缺口：可用 trial artifact 落后 HEAD，builder 却按仓库 HEAD 记 commit。
- 产物：`.scratch/matrix-deltas/p0-3-host.json`，`status=blocked`。没有新增 evidence JSON。
- 未运行：带凭据的真实回合、CDP Network 捕获、带 artifact 绑定的 builder 改动。

## 命令与读数

| 命令 | 结果 |
| --- | --- |
| `pnpm run gate` | `ok 47/47 项通过`，`failed=0` |
| `node apps/sage-shell/test/support/packaged-first-run-probe.mjs /Applications/Sage.app <fresh-root> <workspace> <evidence-dir> 9333` | exit 1。blocked `bootstrap: trial-mode-not-active`，`identity-signed-out` |
| 同一命令，app 改为 `packaging-sage/staging/Sage.app` | exit 1。走完 bootstrap/adopt/draft/link/select/readiness。blocked `credential: model-credential-absent`。`readinessWaitMs=7693`。`send=null`。`hostTurnEvidence={written:false, reason:"turn-not-completed"}` |
| `cd apps/sage-shell && node scripts/test.mjs run --config vitest.electron.config.ts test/packaged-first-run.spec.ts` | 10 passed，1 skipped |
| `cd apps/sage-shell && node scripts/test.mjs run test/product-app/desktop-session.spec.tsx` | 38 passed |
| `cd apps/sage-shell && node scripts/test.mjs run test/projection-read-routes.spec.ts` | 37 passed |
| `hdiutil attach -readonly packaging-sage/release/Sage-0.1.0-internal-arm64.dmg` 后读 `sage-build.json` | `trialBuild=true`，commit `bda38992`，`relevantTrackedWorktreeClean=false`。已 detach |

原始探针结果在 `tmp/p0-3-host/evidence/packaged-first-run-result.json`。该文件不入库。
