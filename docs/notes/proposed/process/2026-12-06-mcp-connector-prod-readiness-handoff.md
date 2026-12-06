---
title: MCP 连接器生产可用性交接记录
doc_type: other
module: sage-shell
topic: mcp-connector-prod-readiness
status: proposed
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# MCP 连接器生产可用性交接记录

- 日期：2026-12-06
- 状态：proposed（交接与盘点完成；未执行重打包、未改产品代码）。
- 决策：[ADR-0626](../../../adr/ADR-0626.md)
- 规格：[MCP 连接器生产可用性规格](../../../specs/2026-12-06-mcp-connector-prod-readiness-spec.md)
- 方案：[MCP 连接器生产可用性方案](../../../plans/2026-12-06-mcp-connector-prod-readiness-plan.md)
- 票据：[执行票据](../../../plans/2026-12-06-mcp-connector-prod-readiness-tickets.md)
- 本会话已停止的后台任务：staging Sage.app 实例、Logto 管理台 SSH 隧道、eGo 浏览器任务空间。

## Problem

2026-12-06 的 MCP 连接器接入在**日常数据根**上取得了可用结果，但该结果依赖一个手工注入，且所用打包构建落后源码 4 个提交。继续编辑或重启到另一个构建，连接器会再次失效；打包应用也没有源码里已经实现的 MCP 写工具逐次审批。

需要交接的核心事实：

1. 日常根 `~/Library/Application Support/Sage/cordis.local.patch.yml` 有一行 `kb-agent-qa-prod`（streamable-http、`https://ad.sagegogo.com/mcp/`、`expandTemplates=true`、`Authorization=${credential:MCP_KB_AGENT_QA_PROD_AUTH}`），并带有**手工** `inject: ['credentials']`。10 个工具已挂载；本次会话在该根与 staging 0.2.3 上跑过真实回合，`kb_stats`/`kb_search` 返回预期结果，但未晋升为证据文件；日常根 `session_projcache` 保留了截断的回合记录。保留的 E4 正式证据只在隔离根。
2. 当前 staging 0.2.3 的 `sage-build.json.source.commit=fb7f8bcb0`，不包含 `1f71cccdd`（MCP 写审批）与 `bd0d1683c`（inject 修复）。该构建的 `mcp.js` 保存路径会重建行并剥离 inject；host runtime 没有 `mcp-tool-approval.js`；`approval-relay.js` 没有 MCP 父会话路由。
3. 保存连接器时 renderer 返回 `mcp-store-unavailable`，主进程随后落盘。界面回执不能作为保存成败判据。
4. MCP 写审批的真实 E2E 只在隔离根 dev 实例完成；打包产物上的批准/拒绝两态未运行。BR-56 仍 blocked，且账本停在 2026-12-04。
5. 0.2.3 release manifest 的 `source.commit=fb7f8bcb0`；状态矩阵有 27 处引用证据前缀。要证明新能力必须新构建并重指证据。
6. 生产 release 的 `/.sage/extensions/mcp` 需要 fresh signed-in identity；trial 合成会话是例外。
7. PR #3 `gate (quick)` 66 项中 6 项失败：`pin-consistency`、`sage-assets-generated`、`docs-link-integrity`、`expert-registry-bundles`、`expert-registry-bundles-selftest`、`sage-shell-quality`。其中多数为 CI 环境结构问题，`sage-shell-quality` 待低负载复跑定性。

不处置的后果：日常根连接器在下一次表单保存后失效；打包应用没有写审批却被文档暗示已有；发布证据继续用 0.2.3 指代未进入该构建的修复。

## Decision

接手者按以下顺序推进，且把本记录当作**索引**而不是第二份决策：

1. 先读 [ADR-0626](../../../adr/ADR-0626.md) 与[规格](../../../specs/2026-12-06-mcp-connector-prod-readiness-spec.md)，确认 D1–D6。
2. 未获用户明确确认前，只做只读核实；MCP-PROD-01/02 的代码修改需用户明确确认。不打包、不公证、不替换 `/Applications/Sage.app`、不写日常根。
3. 重打包前先解决合并顺序：构建提交必须最终留在 `main` 历史内（ADR-0624 的快进约束与 `sage-release-evidence` 的祖先断言）。ADR-0624 的目标写的是 `main` 快进到 `1f71cccdd`，而当前分支 tip 是 `bd0d1683c`；在该目标被用户或方案所有者重定前，MCP-PROD-03 保持 blocked。
4. 打包验收必须同时覆盖 E2（产物文件）、E3（日常根挂载）、E4（真实回合与审批两态）。
5. 账本只在拿到新证据后改状态；不把 dev E2E 写成打包结论。

## Alternatives considered

- **保留手工 inject 作为长期方案**：拒绝，理由见 ADR-0626。下一任不得以“现在能用”为由跳过重建。
- **直接修改 staging 包内的 `mcp.js`**：拒绝。产物字节会脱离 `sage-build.json` 与证据链；只能用于临时诊断，且必须恢复。
- **把 MCP 保存超时归因登录**：拒绝。身份闸门与 remint 时序是两条独立失败路径；用登录失败解释保存超时会误导下一轮。
- **用 0.2.3 DMG 作为修复证据**：拒绝。`source.commit` 不含两个修复提交，祖先关系可证。
- **现在就改 BR-56/DEF-MCP-01/DEF-AUTH-01 票面状态**：本批未做。证据尚未晋升，且票据被其他工作引用；先由 MCP-PROD-07 在证据齐全后统一收口，避免制造第三次状态漂移。

## Consequences

- 新增 ADR-0626、规格、方案、票据与本交接记录；未改产品代码、未提交、未打包。
- 日常根保持“可用的过渡态”：能挂载与调用，但经不起一次表单保存。
- 下一任必须先取得打包授权，才能让 inject 与审批进入产物；在此之前任何“生产可用”结论都只是过渡态（E3 状态加一次未晋升的日常根回合）。
- 与并行会话的文档并存：`docs/adr/ADR-0624.md`、`ADR-0625.md` 与两套 2026-12-06 计划/规格由其他会话维护，本批不触碰。

## 未完成项盘点

| # | 项 | 状态 | 权威证据 | 后续票据 |
| --- | --- | --- | --- | --- |
| 1 | 保存回执超时（`mcp-store-unavailable`） | 未修 | 接线 Note:78；本次实测 | MCP-PROD-01 |
| 2 | 打包构建缺 inject | 未修 | staging `mcp.js` 无 inject；`source.commit=fb7f8bcb0` | MCP-PROD-03/04 |
| 3 | 打包构建缺 MCP 写审批 | 未修 | 打包 host 无 `mcp-tool-approval.js` | MCP-PROD-03/06 |
| 4 | 日常根手工 inject | 过渡态 | 日常根 patch 行带手工 inject | MCP-PROD-04 |
| 5 | BR-56 审批腿 | blocked，未回写 | `2026-11-26-sage-root-ownership-tickets.md:78,93` | MCP-PROD-06/07 |
| 6 | DEF-MCP-01 票面 | stable；Green 结论已写，缺证据链接/日期，打包未验 | `2026-12-04-mcp-tool-approval-gap-ticket.md:6,65-68` | MCP-PROD-07 |
| 7 | 接线 Note 状态漂移 | 头部与尾部状态未收口；“未打包”仍成立 | 同文件 `:18` 与 `:66-74`、`:80` | MCP-PROD-07 |
| 8 | 三项策略签认记录 | 仓库无记录 | capability Note `:53-57,70` | MCP-PROD-07 |
| 9 | DEF-AUTH-01 | 代码已修、票面 review、无打包验收 | `2026-12-04-login-state-not-pushed-ticket.md` | MCP-PROD-09 |
| 10 | 0.2.3 证据不含修复 | 需新构建与重指矩阵 27 处 | `current-release-manifest.json` | MCP-PROD-03 |
| 11 | PR #3 CI 6 项失败 | 未处置 | `gh pr checks 3`；run 47622741595 | MCP-PROD-08 |
| 12 | 登录“绑定手机”与 SMS 状态 | 现场观察到强制步骤；仓库无契约记录，文档互相矛盾 | G6 Note:67-68 对 2026-12-05 复盘:58-59 | MCP-PROD-09 |
| 13 | 完整 MCP token 的持久副本 | 只在日常根凭据库；本次临时目录另有副本 | 本机凭据库 | MCP-PROD-10 |
| 14 | 日常根验证任务 | 已创建，未清理 | “调用知识库统计与搜索排查 ROAS 下降” | MCP-PROD-10 |
| 15 | 分支合并目标与 tip 不一致 | MCP-PROD-03 的具名阻塞 | ADR-0624 写 `1f71cccdd`；tip 为 `bd0d1683c` | 用户/ADR-0624 所有者重定 |
| 16 | `/Applications/Sage.app` 仍是 0.2.2 internal、无 OIDC 配置 | 既有状态 | `sage-build.json`；Resources 无 `oidc-config.json` | MCP-PROD-03/04 |

## 坑点

1. **以 `sage-build.json.source.commit` 判定构建能力**。任何“产物里有”的说法先读它，再 grep 部署文件；源码行号不算。
2. **host runtime 路径**在 `Contents/Resources/sage-profile-template/profile/sage-host/{host,base}`，不在 `app/lib/host`。按错路径会误判“整个 host 缺失”。
3. **当前构建保存会剥离 inject**。在 C2 未满足前，不要在日常根点“保存/编辑连接器”。
4. **占位符可能截断长 token**。本次会话里用户消息中的占位符只得到短片段，直连返回 401；保存前用直连探测核对 Header 完整性。token 只从日常根凭据库取用，不打印、不写入文档。
5. **`/.sage/extensions/mcp` 需要 fresh identity**。`/.sage/extensions` 的豁免是精确路径匹配，不覆盖子路径；未登录保存会得到 `identity-refresh-unavailable`。
6. **保存超时后先读磁盘**。主进程可能已完成 remint 与落盘；直接重试会重复写。
7. **token vault 是内存态**。重启后 signed-out 是契约（`token-vault.ts:1,127`），不是登录回归；每次验收都要重新登录。
8. **不要为提高 remint 覆盖率改 receipt**。本次尝试把 local patch 并入 generation 时被 receipt 校验拒绝，操作日志未留存；该结论按未验证处理，不得据此判断 ADR-0518 契约可改。
9. **0.2.3 证据的祖先断言**。新证据必须从最终进入 `main` 的提交构建；压平合并或 rebase 会让 `sage-release-evidence` 在 main 判红。
10. **ADR 编号会撞车**。截至本记录，0624/0625 已被并行会话占用，0626 为本批。写入前在最新 tip 重查；`decisions.json` 用 `node scripts/gates/adr-agent-records.mjs --write` 重生成。
11. **`adr-agent-records` 的历史基线检查会因 1 MiB 缓冲静默跳过**（`ENOBUFS` 后返回“HEAD 里还没有账本”）。不要把该输出当作通过证据；直接比对 ADR 文件与账本。
12. **提交本批文档时注意 ADR 索引的跨会话依赖**。`docs/adr/README.md` 与 `decisions.json` 已包含并行会话的 ADR-0624/0625；若只提交 ADR-0626 与这两个派生文件，干净 checkout 会因 0624/0625 文件未跟踪而判红。要么同一提交带上它们，要么等其落地后重生成账本。
13. **手机强绑定不是已记录的产品契约**。仓库只允许“已验证 phone 作为可选绑定键”；生产观察到的步骤需现场核实来源，不能写入账号契约。
14. **账号契约里的默认 desktop client id 是字面 `sage-desktop`**，而生产实际 clientId 是 21 字符 opaque 值；Sage-2.0 资源服务器若用默认值会不匹配，需在生产环境确认覆盖。
15. **打包元数据有旧值**：`product.json:21` 的 `volumeName` 与 README 版本说明仍写 0.2.2；升版时必须一起改。
16. **PR CI 不是只差预算**。当前实测 6 项失败：4 项 CI 环境结构、1 项文档坏链（`docs-link-integrity`）、1 项待定性（`sage-shell-quality`）；不要重复“CI 只是 billing”的旧结论。

## 接手顺序

1. 只读核对：`git log --oneline -8`；读 `sage-build.json`；`grep -c inject` 打包 `mcp.js`；列 `sage-host/host`；读本记录与 ADR-0626。
2. 取得用户对 MCP-PROD-01/02 的明确确认后做代码修改；跑 `pnpm run gate`。
3. 与用户确认版本（建议 0.2.4）、合并顺序、打包/公证/安装授权，执行 MCP-PROD-03。
4. 执行 MCP-PROD-04/05/06，晋升证据，再执行 MCP-PROD-07。
5. 单独处理 MCP-PROD-08（CI）、09（登录）、10（凭据与清洁）。

## 需要用户裁决

1. ADR-0626 是否签认；重打包、公证、替换 `/Applications/Sage.app` 是否分别授权。
2. 版本号与合并顺序（先合并再构建，或构建后快进），以及由谁重定 ADR-0624 的 `main` 目标（`1f71cccdd` 还是包含 `bd0d1683c`）。在重定前 MCP-PROD-03 保持 blocked。
3. 登录“绑定手机”是否为产品要求；若是，SMS/验证码路径由哪条链交付。
4. 临时目录中的明文 token 副本是否删除，以及日常根验证任务是否删除。

## 不要做

- 不要把手工 inject 写成长期方案或 SOP。
- 不要用隔离根 dev E2E 宣称打包产物已验收。
- 不要直接改 `/Applications/Sage.app`、staging 包或 receipt 来“快速验证”。
- 不要在没有备份时替换日常根补丁、凭据库或 app。
- 不要把 token、client secret、admin 密码写入文档、提交或日志。
- 不要复用 ADR-0624/0625 编号或覆盖并行会话的未跟踪文件。
