---
title: A11 工具目录读模型——只报运行时能证明的来源与审批事实
doc_type: architecture
module: sage-shell
topic: tool-catalog-read-model
status: stable
created: 2026-11-19
updated: 2026-11-19
owner: self
source: human+ai
---

# A11 工具目录读模型（ADR-0495）

- 日期：2026-11-19
- 状态：implemented
- 决策记录：[ADR-0495](../../../adr/ADR-0495.md)
- 来源：A11 票据（`docs/plans/agent-modules.json`），用户指令「继续 A11 工具目录」

## Problem

A11 票据原文要求「汇总 builtin / preset / MCP 三类工具，标注来源与审批策略」。开工前的四路只读检索确认三个事实边界：

1. `ctx.tools.schemas()` 只投影 `name` / `description` / `parameters`（`deferLoading?`），**没有来源字段**。`ToolDefinition` 与注册选项同样没有 origin。builtin 工具（`tool-bash`、`tool-fs` 等）与 preset 工具注册在同一个全局层，注册表无法区分。
2. 工具名只有一种可证约定：`mcp__<connector>__<tool>` 前缀是 MCP，其余不是。
3. 审批策略不是 per-tool 事实。`ACTION_AUTHORITY_TABLE` 按 intent/actionType 登记；工具级只有 `approval-grants` 的连接器授权判定（`approvalConnectorId` + `covers`）。`covers()` 在匹配 `allowedOnce` 授权时**消耗**该授权，不能用于展示。

另有两个实现约束：

- 现成的 `mcp/tools` 端点用 `name.startsWith('mcp__')` 过滤，内置工具全部被丢弃，不能当目录用。
- 新增 `/.sage/tools` 路由要登记约 12 处台账，并把 route-authority 计数（91 路径 / 103 记录 / read-only 16）与 `sourceCommit` 一起重钉；`main/index.ts` 当前 1679/1680 split-lines，零余量。

## Decision

1. **D1 新只读桥端点 `tools/catalog`**：返回全局层全部 model-visible 工具，每条为 `name` / `description`（≤1000 字符）/ `parameterNames`（≤64）/ `requiredParameters`（≤64），按名字排序，最多 1024 条。完整 JSON Schema 留在运行时，不复制进每次 state 轮询。
2. **D2 来源只报可证的两类**：`mcp`（`mcp__` 前缀）与 `shared`（其余全局注册）。builtin 与 preset 不细分，页面上写明原因。
3. **D3 审批只报连接器授权**：主进程复用 `approvalConnectorId` 解析连接器，用 `approvalGrants.list()`（只读撤权面）计数。**不调用 `covers()`**。授权账本读不出来时 `grantsState: 'unavailable'`、`connectorGrants: null`，绝不显示 0。
4. **D4 不新增 `/.sage` 路由**：目录折叠进 `/.sage/state` 的 `toolsCatalog` 槽，形状与 A17 `modelConfig` 相同（可读 / 具名不可读）。因此 route-authority 台账零改动。
5. **D5 UI 只读 pane**：设置 › 集成 › 工具目录。搜索工具名或说明，按来源筛选；「未读取」「读不出来」两态分开，原因码走 `data-reason`，不进可见文案。

## Alternatives considered

- **扩展现有 `mcp/tools`**：会破坏 `main/mcp.ts` 按 server 折叠的语义（它需要只有 MCP 行的结果）。
- **新增 `/.sage/tools` 路由**：多 12 处登记与三项计数重钉，换来独立刷新频率；只读目录没有这个需求。
- **内置工具静态名单**：在 Sage 侧维护第二份 builtin 名单，会与基座漂移（一条事实多个家）。
- **上报完整 JSON Schema**：每次 state 轮询携带全部 schema，收益只是页面能显示嵌套参数。
- **把来源写成 builtin / preset / MCP 三类**：运行时无可证事实，等于编造。

## Consequences

- 目录与 `/.sage/state` 同频刷新；面板反映最近一次状态读取，不是逐秒实时。
- 目录只覆盖全局层。preset 若在自身 agent 作用域注册工具，不出现在这里；这是 D2 的同一个证据边界。
- 新端点继承 10s 只读桥超时；provider 缺失、抛错、返回形状不合法都是具名 `unavailable`，不返回部分目录。
- 页面新增第十五项设置入口；导航计数钉在两份既有 spec 里，已同步更新。
