---
title: B03 外部授权 grantScopes 诚实子集——可验证 scope 的授予账本与自动放行
doc_type: other
module: sage-shell
topic: approval-grants
status: implemented
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

## Problem

TODO-B03 要求外部授权等待从 `allowed-once`/`rejected` 扩展为 `grantScopes[]`（工作区、文件、连接器、时长）+ 过期时间，Figma 节点 672:2 给出三档：「仅本次（默认）/ 本任务内总是允许 / 本工作区内总是允许（仅限只读·设置›安全可撤销）」。

侦察确认的硬约束：

- base harness 的 `ApprovalOutcome` 是封闭四值词汇，`approval/asked` 不携带工作区/文件/连接器资源引用——等待记录里没有「这次操作碰哪个文件」的事实。
- 「仅限只读」在卡片上无法验证：等待不带工具读写分类，勾选后无法保证只读。
- 契约 `ApprovalGrantScope`（批次 3 协议先行）已有 `{scope, ref, allowedOnce, expiresAt}` 与全有或全无的路由解析，但没有任何消费方。

因此 file scope 与只读限制**不可诚实实现**——登记它们等于承诺一个无法兑现的授权。

## Decision

交付诚实子集：只实现等待事实可证明覆盖的 scope。

1. **授予账本** `apps/sage-shell/src/main/approval-grants.ts`：与通知账本同构的密封设备本地存储（`approvals/grants.v1`，0600，原子写，64 上限）。scope 词汇 `matter | workspace | connector`；`file` 永不登记。不可读账本对 `covers`/`list`/`register`/`revoke` 一律返回 null/false——「读不到」绝不渲染成「没有授权」。
2. **ref 权威校验**：客户端提交的 ref 必须与主进程按 matter 自有事实解析的值全等才登记——`matter`→matterRef、`workspace`→`trustedDefaultWorkspaceRoot(matterRef)`、`connector`→`mcp__<id>__*` 解析的连接器 id。伪造 ref 授予不了任何东西。
3. **自动放行**：`approvals.read` 观察到新 pending 时，`onNewPending` 在 `lastPending` 更新之后触发；index.ts 先查 `grants.covers({matterRef, workspaceRoot, toolName})`，命中则经正常 `answer({outcome:'allowed-once', via:'grant'})` 路径作答（回执记 `via:'grant'`，不再发「需要你批准」通知），未命中才走原通知。`allowedOnce` 授予被首次覆盖即消耗；`expiresAt`/`revokedAt` 退休覆盖。
4. **端到端载体**：`grantScopes` 随 `ApprovalAnswerRequest` → admission payload → `prepareDispatch` 二次校验 → `ApprovalAnswerPort` → `approvals.answer`；仅 `accepted` 且 `allowed-once` 的应答才触发 `onGrantScopes` 登记，`rejected` 忽略 scopes，未确认提交不产生授权。
5. **UI**：审批卡新增授权选择（仅本次默认 / 本任务内 / 本工作区内）+ 有效期（24 小时 / 7 天 / 30 天，无「永久」选项——撤销面未含设置 pane，期限封顶是诚实缓解）+ 可推导连接器时的「同时允许 <id> 连接器」。`ApprovalStatus.activeGrants` 列出与本 matter 相关的活授权（本任务、本工作区、全部连接器），卡片内可撤销（路由见第 6 条）。回执行对 `via:'grant'` 显示「范围自动放行」。
6. **契约**：`ApprovalGrantScope.scope` 增加 `'matter'`；`ApprovalReceiptView` 增加可选 `via`；新增 `ApprovalGrantView`/`ApprovalGrantRevokeRequest`/`ApprovalGrantRevokeOutcome`/`activeGrants`。
7. **撤销路由归类**：`/.sage/approval-grants/revoke` 属设备本地账本写——归入 local-system 准入家族（`admitLocalSystemWrite` + `createApprovalGrantRevokeRunner`），不是 session 保护效应；矩阵、gate 路径集与 82 路由分母同步登记。

## Alternatives considered

- **全量票面（含 file 与只读限制）**：等待无文件引用、无读写分类，auto-match 是伪造——否决。
- **只记录不强制**：grantScopes 进回执但不自动放行，Figma「越界被拒」验收不达标且给用户虚假安全感——否决。
- **等待携带资源引用的基座改造**：`approval/asked` 需扩展事件载荷，属 vendor/dsh-desktop pin 变更——本批不动基座，记为后续立项项。
- **设置›安全 pane 承载撤销**：Figma 文案如此，但审批区内联撤销与授权同屏、改动更小；设置 pane 位置留作后续批次。

## Consequences

- 用户可在审批卡上把「本任务内/本工作区内/连接器」的重复授权一次记住，后续同范围等待自动放行并在回执上如实标注「范围自动放行」。
- file scope 与「仅限只读」在 UI 不出现；契约保留 `file` 词汇但永不登记、永不匹配。
- 授权最长 30 天；无「直到撤销」选项，已撤销/过期/单次消耗的授权不再覆盖。
- 已知边界：进程在 append 与自动作答之间崩溃时该次自动放行丢失（领域事件仍在）；pending 等待只活在活跃会话 relay 上，后台 matter 无从谈起；`activeGrants` 按 matter 视图过滤（连接器授权全局可见）。
- 后续立项项：基座 `approval/asked` 携带资源引用后可评估 file scope 与只读限制；设置›安全 pane 可承接全局授权列表。
