---
title: MCP 工具调用缺失逐次审批入口
doc_type: other
module: security
topic: mcp-tool-approval-gap
status: stable
created: 2026-12-04
updated: 2026-12-06
owner: self
source: human+ai
---

# DEF-MCP-01 · MCP 工具调用缺失逐次审批入口

> 本票不进 BR-01–78 台账：`scripts/gates/billing-desktop-reuse-admission.mjs:85` 把两张台账的 `### BR-NN ·` 块钉为 BR-01–78 连续唯一，新增 BR-79 会判红。故用独立缺陷票登记，由 BR-56 交叉引用。

## Problem

BR-56 的「MCP 逐次调用审批腿」在真实环境实测无法通过：第三方 stdio MCP 工具调用不进入审批瀑布，只有静态 sandbox profile 生效。

## Evidence（2026-12-04，隔离 `SAGE_ROOT`、生产 Logto 登录、实例 API Key 已存、真实 agent 回合）

| # | 动作 | 沙箱结果 | 审批卡 |
| --- | --- | --- | --- |
| ① | `read_probe` 读对照文件与隔离根 | 对照可读；隔离根 `EPERM` | 无 |
| ② | `write_probe` 写仓库内可写路径 | 成功 | 无 |
| ③ | `write_probe` 写 `$HOME` | `EPERM` | 无 |

- ② 不构成敏感动作：沙箱 profile 显式 `allow file-write* (subpath ".../Sage")`。
- ③ 是关键：越界动作只得到沙箱拒绝，没有任何用户决策。
- 调用日志：`tmp/outputs/br56-call-log-20261204*.jsonl`（实验材料，未晋升 `docs/evidence/`）。

## Root cause

1. `@deepseek-ai/dsh-user-approval` 的 `ask` 策略由 tools pipeline 判定「sensitive action」时触发（该包 README）。
2. `apps/sage-shell/src/profile/layout.ts:29` 只组合了 `host/approval-relay.js`（应答侧），没有把 `mcp__*` 调用交给审批的路径。
3. 因此应答者存在，但没有任何 asker 为 MCP 工具发起请求。

## Capability verdict（2026-12-06）

基座有能力，Sage 未接线。`tools/pre-execute` 对任何注册工具返回 `{kind:'ask'}` 即进入 `ctx.approval.request`；MCP 工具与内置工具同一条 pipeline。MCP server 不能自行声明 ask，基座也没有 MCP 专属审批配置。不需要改 pin 或基座。

最小改动是在 host 注册 `tools/pre-execute` 监听器，对 `mcp__*` 写工具返回 ask，复用现有 relay 与审批卡。分类器需从 product 移到共享层，避免 host 反向依赖。证据与策略待签认项见[能力判定](../notes/proposed/architecture/2026-12-06-mcp-tool-approval-capability.md)。

## Implementation（2026-12-06）

实现与真实 E2E 已完成，见[接线记录](../notes/implemented/architecture/2026-12-06-mcp-tool-approval-wiring.md)。

- `classifyMcpToolClass` 移到 `src/base/mcp-tool-classifier.ts`。
- 新增 `src/host/mcp-tool-approval.ts`：`tools/pre-execute` 先 `next()`，下游 deny/ask/cancel 优先；仅当下游 allow 且工具是 `mcp__*` 写工具时升级为 ask。
- MCP 子代理 ask 改挂父会话。
- `HOST_LIB_FILES` 与 `layout.spec` 已同步。
- 凭证模板行补 `inject: ['credentials']`，修复带 Authorization 的连接器不挂载。
- 真实模型回合验证：`kb_stats` / `kb_search` 通过 Sage 调用成功；BR-56 批准态写入并留调用日志，拒绝态零调用、受保护路径零写入。
- 打包构建与实机验收（2026-12-06，`0.2.4` 公证版 `fa82b7623`、`Sage-0.2.4-arm64.dmg`）：`verify-mcp-build-capability.mjs` 4/4 检查通过（`inject`、host asker、`approval-relay` 父会话路由、分类器共享层路径）；日常根 `/Applications/Sage.app` 完成只读对照组零审批卡与 `br56-probe` 批准/拒绝两态实机验收，详见[0.2.4 打包 MCP 验收证据](../evidence/2026-12-06-mcp-prod-04-05-06-packaged-0.2.4.json)。

MCP 保存的 renderer 超时已按独立缺陷 `MCP-PROD-01`（`51effe9f3`）修复并合入 `0.2.4` 公证版。

## Tasks

1. 判定基座 MCP 工具是否支持「逐次 ask」声明（读 `dsh-mcp-client` 与 tools pipeline 的权限模型）。已完成：支持，见上节。
2. 若支持：在 host 注册 `tools/pre-execute` 监听器（不是 `mcp.ts` 行装配处），对 `mcp__*` 写工具返回 ask；分类函数移入共享层。
3. 若不支持：在 Host 侧为 `mcp__*` 调用增加审批中间层，并写明它与沙箱静态规则的关系。不适用。
4. 重跑 BR-56 审批腿（批准执行 / 拒绝不执行 / 拒绝后不触达受保护根）。

## Red → Green

- Red：现状三次实测均无审批卡。
- Green：合成探针两态均通过——批准后执行且有服务端调用日志；拒绝后无调用日志、受保护路径未被读取或写入。

## 停止／回退

- 需改 pin 或改基座即停并上送裁决；不得以放宽沙箱换取审批可见性。
- 回退＝撤销接入，保留既有沙箱静态规则。

## Consequences

- 本票已在 `0.2.4` 公证版完成构建门禁与批准/拒绝两态实机验收并收口，BR-56 的 MCP 逐次审批腿阻塞已解除；BR-56 整票因非 darwin 平台与 claude-code 方言字面 hook 残留继续维持 blocked。
- 风险：若基座不支持逐次 ask，本票升级为架构级改动（Host 中间层 + 证据链重做）。