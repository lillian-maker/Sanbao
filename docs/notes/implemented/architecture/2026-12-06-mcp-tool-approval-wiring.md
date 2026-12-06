---
title: MCP 写工具逐次审批接线实施记录
doc_type: architecture
module: security
topic: mcp-tool-approval-wiring
status: stable
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# MCP 写工具逐次审批接线实施记录

- 缺陷：[DEF-MCP-01](../../../plans/2026-12-04-mcp-tool-approval-gap-ticket.md)。
- 能力判定：[MCP 工具逐次审批能力判定](../../proposed/architecture/2026-12-06-mcp-tool-approval-capability.md)。
- 关联：BR-56 审批腿。
- 状态：实现已落地；真实 MCP 回合 E2E 未运行。

## Problem

基座 `tools/pre-execute` 支持 `{kind:'ask'}`，但 Sage host 没有 asker。第三方 MCP 工具的越界写只被沙箱拒绝，允许路径的写没有用户决策。

## Decision

按已签认的推荐策略实施：

1. 把 `classifyMcpToolClass` 从 `src/product/experts/` 移到 `src/base/mcp-tool-classifier.ts`，host 与 product 共用一处事实。
2. 新增 `src/host/mcp-tool-approval.ts`。监听 `tools/pre-execute`，只对 `mcp__*` 写工具发起 ask；只读与反馈工具保持下游决定。
3. 监听器以 `prepend: true` 先运行，但先调用 `next()`：
   - 下游 deny / ask / cancel 原样返回，用户 hook 与既有策略优先。
   - 只有下游 allow 且工具是 MCP 写工具时，升级为 ask。
4. ask 文案固定为「外部连接器写操作需要确认：<toolName>」，中英双语 `displayReason`。不带参数，符合基座 one-shot 合同。
5. 审批 relay 对 MCP 子代理请求改挂父会话：`agent.session.header.parentSession` 存在时，`sessionId` 用父会话；非 MCP 请求仍用自身会话。
6. `HOST_LIB_FILES` 登记 `base/mcp-tool-classifier.js` 与 `host/mcp-tool-approval.js`；`layout.spec` 同步登记。
7. 修正 `main/extensions/mcp.ts` 的注释与 mountNote：写入型 MCP 工具逐次询问，不是所有调用。

## Alternatives considered

- 改 pin 或基座：拒绝。基座能力已存在。
- 对全部 MCP 工具 ask：拒绝。只读调用会制造噪音；策略签认为只写。
- 用 `prepend` 直接返回 ask：拒绝。会压过用户 hook 的 deny。
- 在 `mcp.ts` 行装配处接 ask：拒绝。ask 属于 host 工具管线，不是 MCP 存储。
- 用 auto-review 充当 asker：拒绝。experimental、需模型评审与额外成本。

## Consequences

- MCP 写工具在真实回合中会出现审批卡；批准才派发，拒绝不派发。
- 只读与反馈 MCP 工具行为不变。
- `danger-full-access` 预设的 `approval: never` 会直接拒绝 ask，不弹卡。
- 子代理 MCP ask 在主会话可见；非 MCP 子代理 ask 仍在子会话。
- 审批卡不带工具参数；参数级确认不在本片。

## Verification

### Green

- `test/mcp-tool-approval.spec.ts`：写工具 ask、只读/反馈放行、未知 MCP 工具 fail-closed、非 MCP 不触碰、下游 deny/ask/cancel 不被覆盖。
- `test/approval-relay.spec.ts`：MCP 子代理 ask 挂父会话；非 MCP 子代理保持自身会话。
- `test/mcp-tool-classifier.spec.ts`：分类器迁移后行为不变。
- 8 个 MCP/host 相关 spec 共 268/268；materialize/layout 28/28。
- 包根 `pnpm run typecheck` 退出 0；`pnpm run build` 退出 0。
- 实机 boot：隔离根重新 materialize 后，profile 中存在 `host/mcp-tool-approval.js` 与 `base/mcp-tool-classifier.js`；应用挂载成功，无 import 错误。

### 未运行

- 真实 MCP 回合 E2E 未运行：需要真实模型 API Key 与可调用 MCP server。BR-56 的批准/拒绝两态仍待补。
- `gate:full` 未在本片后重跑；标准 gate 结果见提交记录。
- 未提交、未推送、未打包。

## 后续

1. 在具备 `DEEPSEEK_API_KEY` 与测试 MCP server 的环境跑 BR-56 两态。
2. 批准分支断言服务端调用日志；拒绝分支断言零调用与受保护根零读写。
3. 通过后把 DEF-MCP-01 置为 implemented，并解除 BR-56 审批腿阻塞。
