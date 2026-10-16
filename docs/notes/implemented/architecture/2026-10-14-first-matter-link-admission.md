---
title: 首用 Matter link 受控写入与独立读取授权
doc_type: architecture
module: sage-shell
topic: first-matter-link-admission
status: stable
created: 2026-10-14
updated: 2026-10-14
owner: self
source: human+ai
---

# 首用 Matter link 受控写入与独立读取授权

- 决策：[ADR-0348](../../../adr/ADR-0348.md)
- 主线：[P0 tickets](../../../plans/2026-10-14-sage-ai-session-and-rea-p0-tickets.md#p0-4--matter-linkdefaultclear-default-与选择)

## Problem

首次正式 Matter 必须先关联默认工作区，才能走显式 `context/select`。旧 `/.sage/matter/link` 直接调用 store。旧 main 以登录状态生成 `session:verified` 或 `session:anonymous`。后者在 signed-out 时仍能写入 trail。直接复用 matter-governance admission 又要求已有 ActiveContext，导致首次关联死锁。

`authorizeMatterRead()` 会铸造新的 actor scope。把它用于 link 每次重验，会使已选 Matter 的旧 ActiveContext scope 失效。Link store 的全局 snapshot 还会把其他 Matter 的关联和机器路径带进本次写入回执。

## Decision

1. `/.sage/matter/link` 只调用 `createMatterLinkAdmission()`。route body 保留现有三个 action 和 `{matterRef,workspaceRef?}` 精确语法。没有 main-owned admission 时返回 `matter-link-unavailable`，raw store 不运行。
2. Link 独立于 ActiveContext。先核对 main caller、当前 identity session、ready frame、独立 `matter.read` grant、正式 Matter 当前 revision、完整 fresh `workspace/follow` 与当前 link trail，再求值精确 `matter.link.add|remove|default.set|default.clear` local-write grant。等待 workspace fold 后重验全链。最后一次同步读取授权、action grant、session、frame 和 revision 后，同步执行 store 写入。
3. `checkMatterRead()` 只求值当前 `matter.read` grant，不铸造 selection actor scope。显式 `context/select` 仍是唯一激活操作。Link 的 `actorRef` 来自 action resolution 的受信 actor scope，不使用匿名或 renderer 自报身份。
4. Link/default 写入继续由原 store 拥有。重复状态不追加记录。损坏 trail 保持 unavailable。成功回执只返回本次 Matter 的 links/trail。异常或不可判定写返回 `matter-link-outcome-unknown`；界面不得自动重派。
5. React 首用入口依次核验 `link` 回执、`set-default` 回执、`context/select` CAS 回执，最后重读 state。任何拒绝停止下一步。入口不本地制造 active context。

## Alternatives considered

- 复用 active-context-only matter-governance family：首次关联无法发生。
- 登录态推断写权限或使用 `session:anonymous`：缺独立 read/action grant，且无法留下可信 actor。
- 对 link 重用 `authorizeMatterRead()`：每次重验会重铸 scope，令已选 Matter 的后续读取 stale。
- 将全局 link snapshot 当当前写回执：可泄漏其他 Matter 的路径和 trail。
- 将关联写入作为隐式事项选择：违反显式 CAS 选择合同。

## Consequences

- Matrix 把 `/.sage/matter/link` 从 direct-provider bypass 迁为独立 main-owned protected admission。64 route 中 admitted 为 20，violation 为 17，其中 direct-provider 为 11。矩阵通过只证明接线与声明相符，不证明实例 policy 已颁发 grant。
- 当前实例缺真实 `matter.read` 或任一 link action grant 时，link fail closed。名册可见与 action table row 不自动补授权。
- `GET /.sage/state` 的全局 Matter list/links 聚合是既有独立数据分类问题。本批只裁剪 link 命令回执，不借 link 授权放行整个 state aggregate；该投影需按独立 read-policy 票复核。
- Native picker 的真实 macOS 取消/选目录尚无成功 settle 证据。所述 UI 测试是 React fixture，不等于 installed Electron 验收。

## Verification

- Red：`test/app-service-wiring.spec.ts` 的无 caller / 无 authority 负例旧实现返回 `read` 且调用 raw provider。`test/matter-link-admission.spec.ts` 的跨 Matter 回执负例旧实现返回 `/other/private`。门禁假升级负例在未挂准入时判红。
- Green：link/service/read-policy/桌面聚焦 4 files / 46 tests；根 `sage-route-authority.test.mjs` 60/60；`pnpm --dir apps/sage-shell typecheck` 通过。
- 合流全量数字以 [A2 Note](2026-10-14-idle-send-durable-turn-admission.md#verification) 和最终门禁输出为准。真实 link 写、完整权限来源、OS picker 和新 DMG 尚未在同一安装副本验收。
