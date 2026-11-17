---
title: A08——自动化到期执行：调用绑定 Playbook 并落步级结果
doc_type: architecture
module: sage-shell
topic: automation-executor
status: stable
created: 2026-11-18
updated: 2026-11-18
owner: self
source: human+ai
---

# A08：自动化到期执行：调用绑定 Playbook 并落步级结果（ADR-0493 D18）

- 日期：2026-11-18
- 状态：implemented
- 决策记录：[ADR-0493](../../../adr/ADR-0493.md) D18
- 票据：[Agent 模块缺口票据](../../../plans/2026-11-17-agent-module-gap-tickets.md) A08

## Problem

`planAutomationTick` 到期固定写 `skipped` / `executor-not-wired`。用户开启一条分钟级规则，到点只得到一行「自动执行尚未开放」。域引擎那条旁路把这种行变成 Ticket 再派发一条自由文本指令，它不执行 Playbook 的步骤，也不产生步级结果。

A01 之后步骤完成判定已经可信，可以安全地把到期触发接到 Playbook 运行上。

## Decision

1. **计划器加执行模式**：`planAutomationTick` 新增 `{ execute, inFlight }`。到期且接执行器时写一条 `running` 行（`endedAt: null`）并产出一个 `AutomationDueFiring`；没有执行器时仍写 `skipped/executor-not-wired`。触发行仍然先落盘再执行——崩在中途留下 `running`，不是没有记录。
2. **并发按定义串行**：`inFlight` 取自账本里 `outcome === 'running'` 的 `definitionId`。同一定义上一次还没结束，这一格写 `skipped/previous-run-in-flight` 并推进下次时间；不并发、不排队。判定读的是账本本身，不是进程内锁。
3. **执行完落终态**：`finishFiring` 把该行改为 `succeeded` 或 `failed`，带原因码与 `playbookRunRef`。执行被分离（`void`），一次慢运行不阻塞其它定义的调度。
4. **结果适配**：`createAutomationPlaybookExecutor` 把 Playbook 运行结果映射为一种自动化结果——拒绝 → 其原因码；有失败步骤 → `step-<序>-<原因>`；步骤为空或不完整 → `step-incomplete`；执行器抛错 → `executor-failed`。只有每一步都 `succeeded` 才算成功。
5. **退出恢复**：`running` 行只有开启它的进程能关闭。启动时 `closeInterruptedRuns` 把它们标为 `failed/executor-interrupted`，否则中断过的定义会被并发判据永久挡住。Playbook 自己的运行记录仍是那次执行的durable事实。
6. **执行器绑定校验**：`executor.workspaceRoot` 现在必须是以 `/` 开头的绝对路径且不含 NUL——与其它 Domain 源同一条规则，路由与 store 两处都校验。这个值会变成会话 cwd。
7. **授权边界说明**：路由上的 `playbook.run` 每次过 session-core 前检；定时器不走那条前检。理由：定时器是 main 自己的时钟，渲染层无法伪造触发；用户的授权事实是保存定义这一步（经 `/.sage/automation` 的本地系统准入）。两者不是同一个调用面，不允许混写。
8. **域引擎影响**：自动化触发不再满足域规则闸门里的 `executor-not-wired` 条件，因此新触发不再生成待确认 Ticket。旧行仍按原规则处理。

## Alternatives considered

- **让域引擎的 dispatch 去跑 Playbook**：否决。同一触发会既建 Ticket 又执行流程，等于双跑；要拆开还得改规则闸门的语义。票据要求把 `runRef` 写回 AutomationRun，调度器才是持有该行的一方。
- **执行期间阻塞 tick**：否决。一条长流程会拖住所有其它定义的调度。账本里的 `running` 行已经足够做并发判据。
- **进程内锁**：否决。重启后失效，且与账本事实分家。
- **成功后自动补跑跳过的格子**：否决。补跑等于把同一段工作执行多次。

## Consequences

- 到点后的运行产生真实步级结果，`playbookRunRef` 可在运行记录里看到；「立即运行」仍走原路径。
- 自动化不再产生待确认 Ticket。用户要确认式执行，应改用不绑定 Playbook 的域规则或手动运行。
- 一次运行的时间上限由 Playbook 步骤的回合计时决定；超时按步骤失败落到 `step-<n>-turn-timeout`。
- `running` 行在应用被强杀后会显示到下次启动为止，随后被标为中断。

## 验证

- `test/automation-scheduler.spec.ts`（新增 15 项）：无执行器仍写 skipped；接执行器写 running + due；未到期不动；并发同上一次 → `previous-run-in-flight`；成功/失败/抛错三条终态；慢执行期间第二次触发不并发；退出恢复关闭 running 行；适配器四种映射。
- 全量 `node scripts/test.mjs run`：323 文件 / 3671 项通过（1 项跳过）。
- `pnpm run typecheck` 通过；`main/index.ts` 1676 行，仍在 <1680 上限内。
