---
title: MCP 连接器生产可用性规格（to-spec）
doc_type: architecture
module: sage-shell
topic: mcp-connector-prod-readiness
status: proposed
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# MCP 连接器生产可用性规格

- 日期：2026-12-06
- 状态：proposed（本文定义 Sage 侧交付与验收契约，不含执行授权）。
- 决策：[ADR-0626](../adr/ADR-0626.md)。
- 方案文档：[MCP 连接器生产可用性方案](../plans/2026-12-06-mcp-connector-prod-readiness-plan.md)（下文简称「方案 §x」）。
- 执行票据：[执行票据](../plans/2026-12-06-mcp-connector-prod-readiness-tickets.md)（下文简称「票据 MCP-PROD-xx」）。
- 交接记录：[交接 Note](../notes/proposed/process/2026-12-06-mcp-connector-prod-readiness-handoff.md)。

## 1. 目的与边界

本规格只约束 **Sage 侧**如何交付一个可用的 MCP 连接器：

1. 凭证模板行的 `inject: ['credentials']` 由谁写、何时写。
2. 交付/验收构建如何判定“包含修复”。
3. 打包产物上的写审批与只读调用如何验收。
4. 保存回执、磁盘状态与重启挂载三者冲突时以谁为准。

本规格**不**重新规定：

- 外部产品应如何实现 MCP 服务（[ADR-0613](../adr/ADR-0613.md) 与 [接入标准](2026-12-05-external-mcp-provider-standard.md)）；
- MCP 配置/凭据/挂载的单一事实家与写路径（[ADR-0588](../adr/ADR-0588.md)、[2026-12-01 规格](2026-12-01-mcp-external-kb-expert-binding-spec.md) §1、[ADR-0518](../adr/ADR-0518.md)）；
- 审批决定词与中继语义（[ADR-0241](../adr/ADR-0241.md)、[ADR-0234](../adr/ADR-0234.md)）；
- 登录/账号契约与手机绑定策略（[ADR-0541](../adr/ADR-0541.md)、[账号契约](2026-11-25-account-identity-contract.md)）。

## 2. 证据层

任何“已交付/已修复/已验收”的陈述必须点名证据层。层与层之间不能互相替代：

| 层 | 定义 | 能证明 | 不能证明 |
| --- | --- | --- | --- |
| E0 源码 | 工作树或提交中的源码、单测 | 逻辑与契约形状 | 产物字节、宿主运行时 |
| E1 dev materialization | 隔离根 dev-debug 运行的 materialized profile | 本机运行时行为、真实回合 | 打包布局、签名/公证产物 |
| E2 打包构建 | DMG/Sage.app 及其 `sage-build.json` | 产物包含的源码提交与部署文件 | 目标数据根上的挂载与审批 |
| E3 目标根运行 | 日常数据根上的打包应用 | 该根上的补丁行、挂载、工具清单 | 目标根的编辑耐久性（需表单重建验证） |
| E4 真实回合 | 模型真实调用工具（读/写） | 工具链路、审批卡两态 | 其他根/其他构建 |

当前事实（2026-12-06）：

- E0：`bd0d1683c` 已包含 inject 与审批接线；测试见 `apps/sage-shell/test/mcp.spec.ts:96,98` 与 `test/mcp-tool-approval.spec.ts`。
- E1：隔离根完成 10 工具挂载、`kb_stats`/`kb_search` 与写工具批准/拒绝两态（证据在 `tmp/`，未晋升）。
- E2：staging 0.2.3 `source.commit=fb7f8bcb0`，不包含 `1f71cccdd`/`bd0d1683c`；部署 `mcp.js` 无 inject，host runtime 无审批模块。
- E3：日常根 `cordis.local.patch.yml` 有一行 `kb-agent-qa-prod`，带手工 `inject: ['credentials']`、`expandTemplates=true`、`Authorization=${credential:MCP_KB_AGENT_QA_PROD_AUTH}`；凭据库有同名键。产生该状态的运行是 staging 0.2.3 构建，不是 `/Applications/Sage.app`（0.2.2 internal，无 `oidc-config.json`）。
- E4：隔离根（E1）完成真实回合与写审批两态；日常根与 staging 0.2.3 上也跑过一次只读真实回合，保留了截断的 `session_projcache` 记录，但未晋升为证据文件。打包构建上的批准/拒绝两态未运行。

## 3. 契约

### C1 · inject 由 store 写

权威：ADR-0588 D1 与 2026-12-01 规格 §3.1（配置/凭据/挂载写路径）。本节只定义交付验收增量。

1. 保存路径在 `expandTemplates === true` 时必须写 `inject: ['credentials']`（`apps/sage-shell/src/main/extensions/mcp.ts` 保存行）。
2. 行内不得出现手工维护的 inject；`cordis.local.patch.yml` 不是手写配置面。
3. 对同一连接器再次保存必须保持 inject；构建缺少该行为时，不得对该根执行“编辑保存”。

### C2 · 构建按 source.commit 判定

1. `sage-build.json.source.commit` 必须是相关修复提交的后代（至少包含 `bd0d1683c` 与 `1f71cccdd`，或后续等价提交）。
2. 部署文件逐项核对：
   - `app/lib/main/extensions/mcp.js` 保存路径含 inject 写入；
   - `sage-profile-template/profile/sage-host/host/mcp-tool-approval.js` 存在且被 `host/index.js` 安装；
   - `sage-profile-template/profile/sage-host/host/approval-relay.js` 含 MCP 父会话路由；
   - `base/mcp-tool-classifier.js` 存在且 `layout.js` 的 `HOST_LIB_FILES` 已登记。
3. 任一项不满足即判 E2 未准入；E0/E1 绿不能替代。
4. 建议新增构建产物自检（票据 MCP-PROD-02）。门禁名在实现前只能写作“提案”，不得写成已落地机制。

### C3 · 审批与挂载同批验收

权威：ADR-0588 D6 与 2026-12-01 规格 §7（工具分级与审批矩阵）。本节只新增打包验收要求。

1. 打包构建必须能对 `mcp__*` 写工具弹出审批卡，且批准后执行、拒绝后不执行。
2. 只读工具不弹卡，行为与现状一致。
3. 子代理的 MCP 写请求挂到父会话属于能力判定 Note 的待签认策略；签认前只作验收观察项，不作为退出判据。
4. 已知边界：`danger-full-access` 预设的 `approval: never` 会直接拒绝 ask，不弹卡；turn 外的 MCP 调用 fail closed。验收记录必须写明预设与 turn 状态。
5. 验收证据必须来自 E2+E3+E4，不得引用 E1 的 dev 运行作为打包结论。

### C4 · 保存回执、磁盘与重启

1. renderer 返回 `mcp-store-unavailable` 时，不得据此判定保存失败；以主进程落盘与重启挂载为准，同时记录该缺陷。
2. 保存成功的完整判据：补丁文件出现/更新该行、行内字段符合预期、重启后 `mcp/tools` 列出预期工具、真实回合可调用。
3. 不得通过放宽 renderer 超时、把 local patch 塞进 generation receipt 或删除 remint 换取“保存成功”。

### C5 · 身份前置

权威：[ADR-0384](../adr/ADR-0384.md)、`apps/sage-shell/src/appservice/identity-route-gate.ts` 与 [ADR-0371](../adr/ADR-0371.md)（trial seam）。本节只定义验收记录要求。

1. 生产 release 构建中，`/.sage/extensions/mcp` 的读取与写入都要求 fresh signed-in identity；`/.sage/extensions` 的豁免不适用于该精确路径。
2. trial 构建的合成会话只用于 trial；不得用 trial 运行替代生产登录验收。
3. MCP 验收记录必须写明当时是“生产登录”还是“trial 合成会话”。

### C6 · 手工补丁与迁移

1. 手工 inject 只允许作为迁移期恢复手段，必须记录备份路径与操作时间。
2. 新构建可用后，必须通过表单重建连接器并核对行内 inject；删除手工差异前先备份。
3. 不得把手工补丁写入任何规范、SOP 或长期方案。

## 4. 验收流程（打包构建）

1. 确认构建：读取 `sage-build.json.source.commit`，核对 C2 的祖先关系与部署文件。
2. 登录：按生产 OIDC 完成 fresh signed-in（不接受 trial 替代）。
3. 表单保存：扩展 → 连接器 → 添加 MCP，远程 Streamable HTTP，填端点与完整 `Bearer ` Header，关闭知识库自动登记。
4. 记录保存回执；无论成败，检查 `cordis.local.patch.yml` 与凭据引用。
5. 重启宿主；核对 `mcp/tools` 工具清单数量与名称。
6. 只读回合：`kb_stats` 与 `kb_search`（固定 query），记录原始输出。
7. 写审批两态：批准一次写工具，确认执行；拒绝一次，确认零执行且目标未写入。
8. 证据晋升：按票据 MCP-PROD-06 把 E2/E3/E4 证据放入 `docs/evidence/`（脱敏），不引用 `tmp/` 路径作为唯一证据。

## 5. 退出判据

同时满足才可宣称“该连接器在生产构建上可用”：

1. C2 的构建核对全过。
2. C3 的批准/拒绝两态在打包构建上通过。
3. C1 在目标根经“保存 → 查看行 → 重启 → 挂载”闭环验证。
4. C4 的保存缺陷已修复（不设豁免；延期需先修改 ADR-0626 D4 并经用户签认）。
5. C5 的身份前置在验收记录中写明。
6. 手工 inject 已由表单重建替代，或明确列为未完成。

## 6. 非目标

- 不新增 MCP 传输、不接 OAuth provider、不改 pin。
- 不在本规格内裁决手机强绑定、SMS connector 与登录链状态。
- 不要求审批卡展示工具参数（现有能力不带参数；如需另开票）。
- 不覆盖非 darwin 平台。

## 7. 操作坑点

操作坑点只保留一个家：[交接 Note 的坑点清单](../notes/proposed/process/2026-12-06-mcp-connector-prod-readiness-handoff.md#坑点)。本规格不复制。
