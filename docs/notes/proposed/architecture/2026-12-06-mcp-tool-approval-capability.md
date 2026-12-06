---
title: MCP 工具逐次审批能力判定
doc_type: architecture
module: security
topic: mcp-tool-approval-capability
status: review
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# MCP 工具逐次审批能力判定

- 对应缺陷：[DEF-MCP-01](../../../plans/2026-12-04-mcp-tool-approval-gap-ticket.md)。
- 关联票据：BR-56（MCP 与 hooks 进程边界）。
- 基线：Seed 运行时 `0.2.2-rc.5`；pin `697e7d782cbfc2b9e8fa0ac862ef26bba9ac1326`。
- 状态：能力判定完成。实现与隔离根 E2E 见[接线记录](../../implemented/architecture/2026-12-06-mcp-tool-approval-wiring.md)；`0.2.4` 公证版实机批准/拒绝两态验收已完成，详见[0.2.4 打包 MCP 验收证据](../../../evidence/2026-12-06-mcp-prod-04-05-06-packaged-0.2.4.json)。

## Problem

BR-56 的 MCP 逐次审批腿在真实环境未通过：第三方 stdio MCP 工具调用不进入审批瀑布，只有静态 sandbox profile 生效。需要判定这是基座能力缺失，还是 Sage 未接线。

## Verdict

**基座有能力，Sage 未接线。不需要改 pin，不需要改基座。**

审批瀑布对任何注册进 `ctx.tools` 的工具生效，MCP 工具与内置工具走同一条 pipeline。基座没有 MCP 专属审批配置，MCP server 也不能通过 `tool.annotations` 声明 ask。缺的是 Sage host 侧没有 `tools/pre-execute` 监听器来返回 `{kind:'ask'}`。

## Evidence

1. `dsh-tools/src/contracts.ts:379`：`PreToolDecision` 含 `{ kind: 'ask'; reason?; displayReason? }`。
2. `dsh-tools/src/pipeline.ts:199-207`：派发前运行 `tools/pre-execute` waterfall；`gate.kind === 'ask'` 时调用 `serviceAsk`。
3. `dsh-tools/src/pipeline.ts:440-458`：`serviceAsk` 通过 `ctx.get('approval')` 调 `approval.request`；无审批服务或无 agent 时 fail closed。
4. `dsh-mcp-client/src/tools.ts:177`：MCP 工具注册进同一个 `ctx.tools`；工具定义只含 name/description/parameters/execute，没有审批字段。
5. `dsh-mcp-client/src/tools.ts:145-151`：bridge 不读 `tool.annotations`，不生成审批策略。
6. `dsh-mcp-manager/README.md:194`：per-server allow/deny 被列为未来扩展。
7. `dsh-user-approval/src/index.ts:242-272`：`request()` 要求打开的 turn；策略只有 `ask`/`never`；one-shot，无 allow-always。
8. `dsh-base/cordis.patch.yml:259-276`：出货 bundle 挂载 user-approval，默认 policy ask；`danger-full-access` 预设等于 never。
9. Sage `src/host/index.ts:225-226`：已安装 approval relay（answerer）；`grep -rn "tools/pre-execute" src config` 为空（无 asker）。
10. Sage `src/main/authority/approval-grants.ts:176`：Sage 的 grant 账本明确排除 MCP write；不能把它当基座审批。

## Minimal Change

在 host 进程新增一个只读策略插件，不改 pin 与基座：

1. 注册 `ctx.on('tools/pre-execute', ...)`。工具名以 `mcp__` 开头且被判定为写操作时返回 `{kind:'ask', reason, displayReason}`；其余 `next()`。
2. 复用现有 `approval-relay`、`session/approvals` 与审批卡；不新增 UI。
3. 分类器当前在 `src/product/experts/mcp-tool-classifier.ts`。host 不应反向依赖 product。把纯分类函数移到共享层（`src/base` 或等价位置），product 与 host 共同消费，保持一处事实。
4. 修正 `src/main/extensions/mcp.ts:20-23,549` 的错误注释与 mountNote，避免继续声称逐次审批不存在或已存在。
5. 新增 host 模块必须登记 `HOST_LIB_FILES`，否则 materialize 后运行期 import 失败。

## 待签认策略（已按默认实施，变更须另行签认）

1. **触发范围**：当前按推荐默认实施（只对 MCP 写工具 ask，只读工具沿用现有 grant 与分类）；若未来扩展为全量工具 ask，须另行签认。
2. **子代理会话**：当前按推荐默认实施（MCP 子代理 `mcp__*` ask 路由至 `parentSessionId`，已接入 `approval-relay.ts` 并由 `verify-mcp-build-capability` 门禁覆盖）。
3. **参数展示**：基座审批请求不带工具参数；当前卡片仅显示 toolName/callId/reason，已在 [ADR-0626](../../../adr/ADR-0626.md) D3 与 `0.2.4` 打包两态验收下按推荐默认通过；若未来要求参数级确认，须另行签认。

## Risks

- `approval: never` 的 `danger-full-access` 预设会直接拒绝 ask，不弹卡。该预设下不能宣称“逐次审批已生效”。
- turn 外的 MCP 调用会 fail closed，不弹卡。
- 全量 ask 会让只读调用频繁弹卡。
- 子代理 ask 不路由时，会被 fail closed 或静默跳过，必须留证。
- 用户 Claude Code hook 的 deny 优先于 ask；Sage 只能追加 ask，不能覆盖 deny。
- 现有测试只覆盖 relay、grant 与摘要；没有任何测试证明真实 pipeline 为 `mcp__*` 发出 `approval/asked`。

## Next Steps

1. 签认触发范围、子代理路由与参数展示三项策略。
2. 补 Red：真实 `dsh-tools` pipeline + `dsh-user-approval` + Sage relay，断言 `mcp__*` 调用产生 `approval/asked`。
3. 实施 host 策略插件并登记 `HOST_LIB_FILES`。
4. 重跑 BR-56 审批腿：批准执行、拒绝不执行、拒绝后不触达受保护根。
5. 更新 DEF-MCP-01 为 implemented，附真实运行日志。
