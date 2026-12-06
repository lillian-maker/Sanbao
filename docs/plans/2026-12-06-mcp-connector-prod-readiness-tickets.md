---
title: MCP 连接器生产可用性执行票据
doc_type: workflow
module: sage-shell
topic: mcp-connector-prod-readiness
status: active
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# MCP 连接器生产可用性执行票据

- 日期：2026-12-06
- 状态：in_progress（`MCP-PROD-01`–`07`、`09`–`10` 已完成，[0.2.4 打包 MCP 验收证据](../evidence/2026-12-06-mcp-prod-04-05-06-packaged-0.2.4.json)；`MCP-PROD-08` 本地修复与门禁已通过，待推送 `origin/main` 后观测远端 `macos-15` CI）。
- 规格面：[MCP 连接器生产可用性规格](../specs/2026-12-06-mcp-connector-prod-readiness-spec.md)（下文简称「规格 §x」）。
- 方案面：[MCP 连接器生产可用性方案](2026-12-06-mcp-connector-prod-readiness-plan.md)（下文简称「方案 §x」）。
- 决策面：[ADR-0626](../adr/ADR-0626.md)、[ADR-0627](../adr/ADR-0627.md)。

> 本票据集不进 BR-01–78 台账：`scripts/gates/billing-desktop-reuse-admission.mjs:85` 把两张台账的 `### BR-NN ·` 块钉为 BR-01–78 连续唯一。本文件只用 `MCP-PROD-NN`。

## 状态总览

| 票据 | 标题 | 状态 | 依赖 | 授权 |
| --- | --- | --- | --- | --- |
| MCP-PROD-01 | 修复保存回执超时 | done (`51effe9f3`, `0.2.4`) | 无 | 已授权并合入 `main` |
| MCP-PROD-02 | 构建产物能力自检 | done (`5f6accfcb`, `0.2.4`) | MCP-PROD-01 可并行 | 已授权并合入 `main` |
| MCP-PROD-03 | 版本递增与重打包 | done (`fa82b7623`/`f494001d8`, `Sage-0.2.4-arm64.dmg`) | ADR-0626 签认、MCP-PROD-01/02、合并顺序 | 已授权、双公证并推送 |
| MCP-PROD-04 | 日常根表单重建 | done (`0.2.4` `/Applications/Sage.app` 实机通过) | MCP-PROD-03 | 已授权并实机验证 |
| MCP-PROD-05 | 只读真回合验收 | done (`0.2.4` `/Applications/Sage.app` 实机通过) | MCP-PROD-04 | 无 |
| MCP-PROD-06 | 打包写审批两态验收 | done (`0.2.4` `/Applications/Sage.app` 批准/拒绝两态通过) | MCP-PROD-04 | 证据已晋升 `docs/evidence/` |
| MCP-PROD-07 | 账本与状态收口 | done (2026-12-06 收口 7 份文档并过门禁) | MCP-PROD-05/06 的结果 | 文档修改已执行 |
| MCP-PROD-08 | CI 六项失败处置 | in_progress（本地修法与门禁已过，待推送观测远端 `macos-15` CI） | 无 | 已确认切 `macos-15`、检出公开 `deepseek-harness` 与修 64 处坏链（[ADR-0627](../adr/ADR-0627.md)） |
| MCP-PROD-09 | 登录链收口与手机策略核实 | done (2026-12-06 只读核实并回写 G3-SMS/G6/DEF-AUTH-01) | 打包构建 | 已确认保持生产 Logto 现状不改 |
| MCP-PROD-10 | 凭据托管与日常根清洁 | done (2026-12-06 清理两份 `/tmp` 副本与 5 条验证事项) | 无 | 已授权并完成核对（保留 11 月历史事项与 KB） |

---

## MCP-PROD-01 · 修复保存回执超时

- **问题**：保存连接器时 renderer 收到 `mcp-store-unavailable`，主进程在超时后完成落盘；界面显示失败，磁盘已有行。用户会重复保存或误判不可用。
- **现状证据**：本案 2026-12-06 实测；`docs/notes/implemented/architecture/2026-12-06-mcp-tool-approval-wiring.md:78` 记录为独立缺陷。
- **射程**：`apps/sage-shell/src/main/extensions/mcp.ts` 的 save 回执、`src/main/runtime/generation-remint.ts` 的调用方、renderer 保存超时与文案。不得改 receipt 格式、不得把 local patch 塞进 generation、不得放宽为“永远成功”。
- **验收**：
  1. 超时但已落盘时，回执与界面能区分“已保存待重启”与“保存失败”。
  2. 真正失败（remint refused、写失败）仍返回具名失败。
  3. `(cd apps/sage-shell && node scripts/test.mjs run test/mcp.spec.ts test/generation-remint.spec.ts)` 绿。
  4. 实机保存一次，回执与文件内容一致。
- **停止**：需要修改 ADR-0518 的 receipt 契约或破坏既有测试断言即停。

## MCP-PROD-02 · 构建产物能力自检

- **问题**：源码已修、产物未修，当前只能靠人工 grep 才发现。需要一个在 assemble 之后、accept 之前失败的检查。
- **射程**：`packaging-sage/scripts/` 新增产物检查；如接入门禁，需同时登记 `SAGE_CHECK_NAMES`、自测与 Note（ADR-0014/ADR-0625 D5）。提案名 `mcp-build-capability`，实现前不得写成已存在。
- **验收**：
  1. 对当前 0.2.3 staging 运行判红，指出缺 inject、缺审批模块、分类器旧路径。
  2. 对修复后构建运行判绿。
  3. 检查读取部署文件字节，不读源码字符串。
- **停止**：不得用“源码里存在”替代“产物里存在”。

## MCP-PROD-03 · 版本递增与重打包

- **问题**：0.2.3 构建 `source.commit=fb7f8bcb0`，不含 `1f71cccdd`/`bd0d1683c`；需要新构建才能让 inject 与审批进入产物。
- **前置**：
  1. ADR-0626 签认；打包、公证、安装分别授权。
  2. 合并顺序确定：构建提交必须是最终 `main` 历史的祖先（ADR-0624 快进与 `sage-release-evidence` 双重约束）。**具名阻塞**：ADR-0624 当前 accepted 的目标是 `main` 快进到 `1f71cccdd`，而本票要求构建包含 `bd0d1683c`；在该目标被用户或方案所有者重定（改为 `bd0d1683c` 或追加合并授权）之前，本票保持 blocked。
  3. Developer ID 私钥、`sage-notary` profile、四个 OIDC 值可用。
- **步骤**：按方案 §M3；版本递增建议 0.2.4，同步 `product.json`（version/fileName/volumeName）、`lib.mjs` 版本断言、README；`produce-inputs → assemble → sign → notarize app → dmg → notarize dmg → accept-dmg → promote-evidence`；重指矩阵 27 处。
- **验收**：
  1. `sage-build.json.source.commit` 是修复提交的后代。
  2. MCP-PROD-02 自检绿。
  3. 公证 `Accepted`，acceptance `passed=true`。
  4. `pnpm run gate` 与 `sage-release-evidence` 绿。
- **停止**：版本未递增、祖先断言不成立、签名/公证凭据不可用即停；不得覆盖唯一可用 DMG。

## MCP-PROD-04 · 日常根表单重建

- **前置**：MCP-PROD-03 完成；备份 `cordis.local.patch.yml`（仅含凭据引用）；凭据库不复制进工作树。
- **步骤**：生产登录 → 扩展 → 连接器 → 删除并重建 `kb-agent-qa-prod`（streamable-http、`https://ad.sagegogo.com/mcp/`、完整 `Bearer ` Header、关闭知识库自动登记）→ 检查行内 `inject: ['credentials']` 与 `${credential:MCP_KB_AGENT_QA_PROD_AUTH}` → 重启 → 核对 10 工具。
- **验收**：
  1. 行由表单写入，带 inject 与凭证引用。
  2. 再次保存同一连接器后 inject 仍在。
  3. 重启后挂载 10 个 `mcp__kb-agent-qa-prod__*`。
- **停止**：构建缺 C2 任一项即停；不得手工改回 inject 后宣称验收通过。

## MCP-PROD-05 · 只读真回合验收

- **前置**：MCP-PROD-04。
- **步骤**：真实回合调用 `kb_stats` 与 `kb_search`（固定 query），记录原始输出与 source 路径。
- **验收**：
  1. `kb_stats` 的关键计数原样返回。
  2. `kb_search` 命中有 `source` 路径。
  3. 调用日志/会话记录可复核。
- **停止**：模型未接通或工具未挂载时标 blocked，不伪造输出。

## MCP-PROD-06 · 打包写审批两态验收

- **前置**：MCP-PROD-04。
- **步骤**：真实回合调用写工具；批准一次，拒绝一次。使用已有的 `br56-probe` 或等价合成 stdio 服务；不触达真实业务写。
- **验收**：
  1. 批准：审批卡出现，批准后执行，服务端有调用日志。
  2. 拒绝：审批卡出现，拒绝后零执行，受保护目标未写入。
  3. 证据晋升到 `docs/evidence/`（脱敏），不只用 `tmp/` 路径。
- **停止**：任一态失败即保持 BR-56 blocked；不得以“dev 已过”替代打包验收。

## MCP-PROD-07 · 账本与状态收口

- **问题**：多份权威文档状态互相矛盾。
- **清单**（只改状态、证据与过期句，不复制决策）：
  1. `docs/plans/2026-11-26-sage-root-ownership-tickets.md:78` BR-56 仍 blocked；`:93` 仍写审批腿“现状下无法通过”；全文无 2026-12-06。补 E2E 记录；打包两态通过后才解除审批腿。
  2. `docs/plans/2026-12-04-mcp-tool-approval-gap-ticket.md`：`status: stable`、`updated: 2026-12-04`；Green 结论已写在票面，缺证据链接与日期，且打包未验。补证据链接、日期与打包边界。
  3. `docs/notes/implemented/architecture/2026-12-06-mcp-tool-approval-wiring.md:18`“E2E 未运行”与 `:80`“未提交、未推送”过时；“未打包”仍成立（0.2.3 构建不含修复）。以 E2E 小节与 git 事实修正前两项，保留第三项。
  4. `docs/notes/proposed/architecture/2026-12-06-mcp-tool-approval-capability.md:53-57,70` 仍列待签认；有签认就记录，没有就保持待签认，不两头写。
  5. `docs/plans/2026-12-04-login-state-not-pushed-ticket.md`：无 Resolution；打包验收后补，否则保持 review。
  6. `docs/notes/implemented/surface/2026-12-06-small-closure-batch.md:90`“未提交、未推送”与 853a0872a 已推送矛盾；“未打包”仍成立。
- **验收**：同一条腿只保留一个权威状态；链接可达；docs-link 门禁绿；`node scripts/gates/adr-agent-records.mjs` 退出 0 **且**输出不含“HEAD 里还没有本账本”，或直接比对 `HEAD:docs/adr/decisions.json` 与工作树（见交接 Note 坑点 11）。

## MCP-PROD-08 · CI 六项失败处置

- **事实**：`main` 最近完结 CI 运行 `47651069163`（提交 `f494001d8`，`ubuntu-26.04`）实测 `gate (quick)` 66 项中 60 pass、6 fail（`pin-consistency`、`sage-assets-generated`、`docs-link-integrity`、`expert-registry-bundles`、`expert-registry-bundles-selftest`、`sage-shell-quality`），`gate (full)` 67 项中 60 pass、7 fail（多 `sage-idle-render`）。
- **根因定性**：
  1. CI 环境结构（3 项）：干净 checkout 缺 `.gitignore` 忽略的公开基座 `deepseek-ai/deepseek-harness`（`pin-consistency`、`expert-registry-bundles`、`expert-registry-bundles-selftest`）。
  2. Linux 无头 runner 与依赖安装缺口（Quick 2 项 + Full 1 项）：`sage-assets-generated` 依赖 macOS `iconutil`/`sips`；[.github/workflows/gate.yml](../../.github/workflows/gate.yml) 仅判断根 `pnpm-lock.yaml` 而未安装 `apps/sage-shell` 与 `apps/sage-shell/seed` 依赖，且 `test`（51 项失败）/ `test:electron`（15 项失败，`apport 88%`）与 `sage-idle-render`（90 秒超时）依赖 `/usr/bin/sandbox-exec` 与真实 Electron GUI。并非单纯负载假红。
  3. 文档坏链（1 项，64 处）：10 份已跟踪 Markdown 文档含 64 条指向 `.gitignore` 目录（`tmp/` 53、`vendor/` 6、`drafts/` 5）的相对链接。
- **已执行（2026-12-06，[ADR-0627](../adr/ADR-0627.md) / [过程记录](../notes/implemented/process/2026-12-06-ci-macos-runner-and-docs-links.md)）**：
  1. 10 份文档 64 处忽略目录链接全部改写为行内代码；干净 `git ls-files -z` 模拟 `docs-link-integrity` 64 → 0 违规，`docs-links.test.mjs` 11/11 通过。
  2. 公开仓库 `zjgulai/Sanbao` 经用户确认切至 `macos-15`；`quick` 与 `full` 增加 `actions/checkout@v7`（`persist-credentials: false`）检出公开 `deepseek-ai/deepseek-harness@b830ec950faba0a46dda564be3e2d854afed94f1`，并追加 `pnpm --dir apps/sage-shell install --frozen-lockfile` 与 `pnpm --dir apps/sage-shell/seed install --frozen-lockfile`；`ci-workflow.test.mjs` 31/31 通过；未删改或放宽任何门禁判据。
- **验收边界**：本地门禁与干净 checkout 模拟已通过；远端 GitHub `macos-15` runner L3 实跑待本次提交推送 `origin/main` 后观测验证。

## MCP-PROD-09 · 登录链收口与手机策略核实

- **事实**：
  1. `/.sage/extensions/mcp` 不在 identity-exempt 精确集合内；生产 release 保存 MCP 需 fresh signed-in。
  2. 此前在 `sage-desktop` 生产登录观测到「绑定手机」强制步骤；2026-11-26 G6 Note 写 SMS 未配，而 [2026-12-05 复盘](../notes/implemented/process/2026-12-05-release-and-site-retrospective.md) 记录了短信 webhook 与腾讯短信模板，存在文档矛盾。
  3. DEF-AUTH-01 修复 `1228b47f7` 已进入 `0.2.4`（`fa82b7623`）。
  4. token vault 内存态：重启即 signed-out，是既有取舍，不是回归。
- **已执行与结论（2026-12-06，done）**：
  1. 只读查询 `https://auth.sagegogo.com/api/.well-known/sign-in-exp` 证实：`signUp.secondaryIdentifiers` 为 `[{"identifier":"phone","verify":true}]`，`signIn.methods` 包含 `phone`（验证码）、`email`、`username`，`forgotPassword.phone` 为 `true`。强制「绑定手机」来自 **Logto 生产 Sign-in Experience**，不是官网 account center；已完成绑定或有效会话的账号（本次 `0.2.4` 实机登录）跳过该步。
  2. 按用户裁决保持生产 Logto 配置不变；上述实测结论与 2026-12-05 SMS 状态已回写 [账号统一票据](2026-11-25-account-unification-logto-tickets.md#6a-g3-sms--腾讯云短信连接器2026-12-06-现场核实已生效) 与 [G6 安全记录](../notes/implemented/security/2026-11-26-g6-production-logto-core.md)，未写入 MCP 规格。
  3. [DEF-AUTH-01](2026-12-04-login-state-not-pushed-ticket.md#resolution2026-12-06024-打包正向已验收) 已补充 `0.2.4` 打包正向 `Resolution`（自动离开 `S001`，`auth.status: "signed-in"`）；未运行的 dev 与登录失败负例分支已如实划界，票面保持 `review`。

## MCP-PROD-10 · 凭据托管与日常根清洁

- **已执行与核对（2026-12-06，done）**：
  1. 确认日常根凭据库 `~/Library/Application Support/Sage/harness/.credentials.yaml`（`324 B`、mode `0600`、`MCP_KB_AGENT_QA_PROD_AUTH` 键存在）与 `~/Library/Application Support/Sage/cordis.local.patch.yml`（`503 B`、含 `mcp-client-kb-agent-qa-prod` 与 `inject: [credentials]`）完好作为唯一受管来源，未读取或打印任何明文 token。
  2. 经用户确认删除仓外两份历史明文文本 `/tmp/kb-mcp-token.txt` 与 `/tmp/kb_sage_tok.txt`（删除后 `ls` 均报不存在）；核实 `tmp/` 下全量 `.credentials.yaml` 数量为 0。
  3. 经用户确认保留两项历史事项（`matter:45af31d1-...`、`matter:sage.session-demo`）与自动登记知识库（`kb-113f3fb6-63d0-490e-b27b-42b3137f2652`），通过 `/Applications/Sage.app` 实机 `POST /.sage/matter-admin` 将 5 条 `2026-12-06` 验证事项（`matter:0854c48f-...`、`matter:d6eae386-...`、`matter:2a0d92f2-...`、`matter:66c8869b-...`、`matter:bcedb602-...`）全部归档（`lifecycle: "archived"`、`ground: "stopped"`）。
