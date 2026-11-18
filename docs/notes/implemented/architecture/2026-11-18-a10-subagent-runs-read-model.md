---
title: A10（第一部分）——子运行读模型：从父会话的工具结果发现并读取子会话
doc_type: architecture
module: sage-shell
topic: subagent-runs
status: stable
created: 2026-11-18
updated: 2026-11-18
owner: self
source: human+ai
---

# A10（第一部分）：子运行读模型（ADR-0493 D21）

- 日期：2026-11-18
- 状态：implemented（读模型；路由与 UI 未接）
- 决策记录：[ADR-0493](../../../adr/ADR-0493.md) D21
- 票据：[Agent 模块缺口票据](../../../plans/2026-11-17-agent-module-gap-tickets.md) A10

## Problem

票据的前提是「host 已挂载 subagent，只是 `session-page.ts:157` 拒绝读 `origin=subagent`」。核实后只对了一半：即使放开读取，也没有可读的东西。

- 子运行工具返回给模型的是 `{ kind: 'activation', subagentId }`（`vendor/.../subagent/tool-subagent/src/index.ts:337`），已出货 snapshot 的 system-prompt 类型里同样是这个字段。
- host 桥没有 `session/list` / `session/children`，所以无法按父会话枚举子运行。
- 父会话的日志是唯一的发现来源。

## Decision

1. **`subagentId` 就是子会话 id**。上游把 `SubagentActivation.childId` 声明为 `SessionId`（`vendor/.../subagent/subagent/src/types.ts:255`），所以父日志里的这个值能直接打开子会话的 `session/page`。这消掉了「需要新枚举端点」的判断。
2. **放开子会话读取**：`host/session-page.ts` 不再拒绝 `origin === 'subagent'`。子会话的 header 已带 `parentSession` 与 `origin`，读它的事件与读根会话没有差别；该端点只在 main 的 IPC 桥上，渲染层触不到。
3. **读模型**：新增 `src/main/session-sub-runs.ts`。`readSubRuns(callBridge, parentSessionId)`：
   - 有界翻页读父会话（最多 3 页 × 200 条）；
   - 从 `toolResults` 里取工具名含 `subagent` 的结果，解析 `subagentId`（先按 JSON，再退到文本形式）；
   - 对每个子会话有界翻页读取，给出 `state`（`running` / `completed` / `failed` / `unreadable`）与末条回复摘要（160 字）；
   - 父会话读不出时返回 `unavailable`，**不**返回空列表——「读不到」与「没有子运行」是两件事。
4. **上限**：最多 20 个子运行、每个会话最多 3 页。一次多委派的回合可以点很多子会话。
5. **本票不做**：路由与 UI。它们在 UI 上定位需要新增一条 `/.sage/*` 路由，而那要动 `route-authority` 矩阵（91 条计数、准入家族），是独立的一步。

## Alternatives considered

- **新增 `session/children` host 端点**：否决。`subagentId` 已经是 `SessionId`，加端点等于给同一事实造第二个家。
- **在 `/.sage/state` 里带子运行**：否决。状态读数被轮询，每轮都要多读 1+N 个会话页；按需读取才是正确形状。
- **只看父会话的 turn process**：否决。turn process 只保留写入类工具，`subagent` 不在其中。

## Consequences

- 子会话「仍在跑」与「已结束」可区分；`unreadable` 是第三态，不会被当成失败或空。
- 读模型目前没有调用方：路由与 UI 是下一步。在那之前它只被单测驱动。
- 摘要来自子会话最后一条 assistant 文本，不是产物清单；产物引用仍在父步骤的 `outputRef` 上。

## 第二部分：读模型的出口（ADR-0493 D22）

第一版尝试新增 `/.sage/session/sub-runs` 路由，被 `route-authority` 矩阵按规则拒绝：所有 `/.sage/session/*` 路由必须是 `protected-effect` / `business-command`，local-system 读不合法。

改为扩展现有的 `/.sage/session/history`：`parseSessionHistoryRequest` 接受 `{ action: 'sub-runs' }`（成员封闭），派发走 `runProjectionRead(deps, 'session.history.sub-runs', { kind: 'active-matter' }, …)`，活跃事项由准入自己绑定，路由不解析 `matterRef`。`PROJECTION_READ_OPERATIONS` 与安全 Note 的 read grant 同步 +1；matrix 只在 history 的 `operations` 增加一项，`denominator` 保持 91。

## 验证

- `test/session-sub-runs.spec.ts` 五项：从父工具结果发现子会话并读出完成摘要；无委派时返回空列表；子会话读不出标 `unreadable`；仍在跑与失败两态可分；父会话读不出返回 `unavailable` 而不是空。
- 同一轮把「固定窗口等孤儿进程」的取样收敛到一处：`test/support/orphan-processes.ts` 的 `expectNoOrphans`（有界等待 15 s，超时仍判红），`all-pages-sweep`、`desktop-send`、`session-control-real`、`desktop-first-run` 四个 spec 改用它。起因是 A09 的 53 个 preset 让 host 启动多约 1.8 s，固定窗口的取样先后在这四个 spec 上误报——红的位置在变，根因是同一个。
- 全量套件与门禁读数见提交记录。
