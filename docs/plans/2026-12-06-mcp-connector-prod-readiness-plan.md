---
title: MCP 连接器生产可用性方案
doc_type: workflow
module: sage-shell
topic: mcp-connector-prod-readiness
status: proposed
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# MCP 连接器生产可用性方案

- 日期：2026-12-06
- 状态：proposed（方案与票据定义完成，不含执行授权）。
- 规格面：[MCP 连接器生产可用性规格](../specs/2026-12-06-mcp-connector-prod-readiness-spec.md)（下文简称「规格 §x」）。
- 票据面：[执行票据](2026-12-06-mcp-connector-prod-readiness-tickets.md)（下文简称「票据 MCP-PROD-xx」）。
- 决策面：[ADR-0626](../adr/ADR-0626.md)。
- 决策记录：[交接 Note](../notes/proposed/process/2026-12-06-mcp-connector-prod-readiness-handoff.md)。

## 1. 现状摘要

| 事实 | 证据 |
| --- | --- |
| 工作树 HEAD `bd0d1683c` 含 inject 与 MCP 写审批 | `mcp.ts:397`、`host/mcp-tool-approval.ts:18-23`、`host/index.ts:46,229` |
| staging 0.2.3 的 `source.commit=fb7f8bcb0`，落后 HEAD 4 个提交 | `packaging-sage/staging/Sage.app/Contents/Resources/sage-build.json` |
| 打包 `mcp.js` 无 inject，保存会剥离已有 inject | 部署文件 `:269-270`；工作树修复在 `bd0d1683c` |
| 打包 host runtime 无 `mcp-tool-approval.js` | `sage-profile-template/profile/sage-host/host` 目录清单 |
| 日常根连接器靠手工 inject 挂载 10 工具 | `~/Library/Application Support/Sage/cordis.local.patch.yml` |
| 保存回执超时但主进程已落盘 | 本次接入实测 + 接线 Note:78 |
| 0.2.3 release manifest 的 `source.commit=fb7f8bcb0`；状态矩阵 27 处引用证据前缀 | `docs/notes/implemented/packaging/evidence/current-release-manifest.json` |
| PR #3 gate (quick) 6 项失败 | pin-consistency、sage-shell-quality、sage-assets-generated、docs-link-integrity、expert-registry-bundles(±selftest) |

## 2. 执行阶段

### M0 · 范围与签认

- 产出：ADR-0626、本方案、规格、票据、交接 Note。
- 验收：用户签认 ADR-0626 的 D1–D6；确认“重打包”与“安装/替换日常 app”分别授权。
- 停止：未签认前不启动 M3。

### M1 · 修复保存回执超时（票据 MCP-PROD-01）

- 目标：保存 `mcp-store-unavailable` 不再把已落盘误报为失败，或至少把“已落盘待重启”与“未落盘”分开。
- 修改边界：`apps/sage-shell/src/main/extensions/mcp.ts`、`src/main/runtime/generation-remint.ts` 的调用方与 renderer 保存路径；不改 receipt 格式、不把 local patch 塞进 generation。
- 验证：
  - 新增/更新单测覆盖“超时但已写”“refused 未写”两态。
  - `(cd apps/sage-shell && node scripts/test.mjs run test/mcp.spec.ts test/generation-remint.spec.ts)`
  - 实机保存一次，记录回执与文件内容。
- 停止：需要放宽 receipt 校验、改 pin 或改变 remint 契约即停并上送裁决。

### M2 · 构建产物自检（票据 MCP-PROD-02）

- 目标：在 assemble 产物上直接断言 inject 写入、审批模块与分类器路径存在，构建期失败而不是运行期发现。
- 形式：`packaging-sage/scripts/` 下的产物检查脚本或新门禁（提案名 `mcp-build-capability`，实现前不得写成已存在）。
- 验证：对当前 0.2.3 staging 运行应判红；对修复后构建应判绿。
- 停止：不得把检查写成只看源码字符串而跳过部署文件。

### M3 · 版本递增与重打包（票据 MCP-PROD-03）

前置：

1. 代码合并顺序未定：先由用户或方案所有者重定 ADR-0624 的 `main` 目标（改为包含 `bd0d1683c`，或追加合并授权）；重定前 M3 保持 blocked。构建必须从最终进入 `main` 历史的提交产生（ADR-0624 的快进前提与 `sage-release-evidence` 的祖先断言）。
2. 用户授权打包、公证与替换；
3. Developer ID 私钥与 `sage-notary` profile 可用；
4. 四个 OIDC 值可用（仓外）。

步骤（以 `packaging-sage/README.md` 为准）：

1. 升版：同步 `packaging-sage/product.json` 的 `version`、`fileName`、`dmg.volumeName`，`packaging-sage/scripts/lib.mjs` 的版本断言，`packaging-sage/README.md` 的当前版本说明。按 ADR-0539 D3，公证批次版本必须递增（建议 0.2.4）。
2. 提交版本与代码，确认 `apps/sage-shell`、`packaging-sage`、`assets/sage` 相关脏树干净。
3. `produce-inputs.sh --replace` → `assemble.sh --replace` → `sign.sh` → `notarize.sh --app` → `dmg.sh --replace` → `notarize.sh --dmg`。
4. `node packaging-sage/scripts/accept-dmg.mjs ...` 取得 `passed=true` 的 packaged acceptance。
5. `promote-evidence.mjs --replace` 晋级证据，重指状态矩阵 27 处证据前缀。
6. `pnpm run gate` 与本地 `sage-release-evidence`。

验收：

- `sage-build.json.source.commit` 包含 `1f71cccdd`、`bd0d1683c`（或等价修复）。
- 产物文件核对通过 M2 检查。
- 公证回执 `Accepted`，acceptance `passed=true`。

停止/回退：

- 保留旧 manifest 与旧证据包，`promote-evidence --replace` 前备份。
- 版本未递增或祖先断言不成立即停；不得用压平合并或 rebase 让证据变绿。
- 构建失败不得覆盖唯一可用的本机 DMG。

### M4 · 日常根迁移与验收（票据 MCP-PROD-04/05/06）

1. 备份日常根 `cordis.local.patch.yml`（仅含凭据引用）到 `tmp/backups/`；凭据库不复制进工作树。
2. 安装/启动新构建（安装或替换 `/Applications/Sage.app` 需单独授权；当前日常 app 是 0.2.2 internal，无 OIDC 配置）。
3. 生产 OIDC 登录，取得 fresh identity。
4. 用表单删除并以 `kb-agent-qa-prod` 重建连接器：远程 Streamable HTTP、`https://ad.sagegogo.com/mcp/`、完整 `Bearer ` Header、关闭知识库自动登记。
5. 检查行内 `inject: ['credentials']` 与凭据引用。
6. 重启宿主，核对 10 个 `mcp__kb-agent-qa-prod__*` 工具。
7. 真实回合：`kb_stats`、`kb_search`（固定 query），记录原始输出。
8. 写审批两态：批准一次，确认执行；拒绝一次，确认零执行且目标未写入。
9. 证据晋升到 `docs/evidence/`（脱敏），更新 BR-56 与 DEF-MCP-01。

停止/回退：

- 新构建缺 C2 任一项即停，不编辑日常根。
- 审批两态任一失败即保持 BR-56 blocked。
- 回退：恢复备份的补丁；凭据按 MCP-PROD-10 处理；装回旧 app（旧 app 无 OIDC，仅作数据根可读的临时退路）。

### M5 · 账本收口（票据 MCP-PROD-07）

需要更新的权威状态（只改状态与证据，不复制决策）：

| 文件 | 现状 | 收口动作 |
| --- | --- | --- |
| `docs/plans/2026-11-26-sage-root-ownership-tickets.md` BR-56 | blocked，最后更新 2026-12-04，未记 2026-12-06 E2E | 写入 E2E 与打包验收状态；打包两态通过才可解除审批腿 |
| `docs/plans/2026-12-04-mcp-tool-approval-gap-ticket.md` | status stable，updated 2026-12-04；Green 结论已写在票面，缺证据链接与日期 | 补 Green 证据链接与更新日期；写明打包未验部分 |
| `docs/notes/implemented/architecture/2026-12-06-mcp-tool-approval-wiring.md` | 头部“E2E 未运行”过时；尾部“未提交/未推送”过时，“未打包”仍成立 | 以 E2E 小节与 git 事实重写前两项；保留“未打包”，标明打包未验 |
| `docs/notes/proposed/architecture/2026-12-06-mcp-tool-approval-capability.md` | 三项策略仍标“待签认” | 记录签认来源或改回待签认；不得两头都写 |
| `docs/plans/2026-12-04-login-state-not-pushed-ticket.md` | review，无 Resolution | 在打包构建上验收后补 Resolution；未验收则保持 review |
| `docs/notes/implemented/surface/2026-12-06-small-closure-batch.md` | “未提交/未推送”过时；“未打包”仍成立 | 修正前两项，保留“未打包” |

### M6 · 登录链与 CI（票据 MCP-PROD-08/09）

- 登录链：G6 仍 in_progress；DEF-AUTH-01 修复已进 0.2.3 但无打包验收；手机强绑定与 SMS 状态文档矛盾，需现场核实后在登录链票内收口。
- CI：PR #3 的 6 项失败分为：4 项 CI 环境结构（vendor 未入 CI、iconutil 缺失、expert-registry 两项）、1 项文档坏链（docs-link-integrity，链接指向 ignored 的 tmp/drafts/vendor）、1 项待定性（sage-shell-quality）。先定性再修，不把高负载假红写成已修复。

## 3. 交付顺序

1. 用户签认 ADR-0626 与授权范围（M0）。
2. 修复保存超时（M1）并加产物自检（M2）——可并行。
3. 合并顺序确定后重打包（M3）。
4. 日常根重建与三态验收（M4）。
5. 账本收口（M5）与登录/CI（M6）。

## 4. 风险

- **版本与证据**：不升版直接重打包会违反 ADR-0539 D3；升版漏改 `product.json`/`lib.mjs`/README 会让构建失败或卷名错误。
- **合并顺序**：在分支 tip 构建、之后压平合并到 main，会让 `source.commit` 不再是 main 祖先，`sage-release-evidence` 在 main 判红。
- **日常根**：替换 `/Applications/Sage.app` 会改变版本、分发通道、公证状态与 OIDC 登录行为；数据根兼容性未验证。
- **证据**：DMG 被 gitignore，干净 checkout 无法复核字节；证据包截图需脱敏。
- **登录**：生产 release 的 MCP 保存依赖 fresh identity；token vault 内存态导致每次重启需重新登录。
