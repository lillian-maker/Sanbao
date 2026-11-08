---
title: Sage MECE 收敛第 3 批执行票据：B4 + R10–R14
doc_type: workflow
module: sage-shell
topic: mece-cleanup-batch-3
status: stable
created: 2026-11-08
updated: 2026-11-08
owner: self
source: human+ai
---

# 第 3 批执行票据（B4 + R10–R14）

- 决策：[ADR-0442](../adr/ADR-0442.md)
- 规格：[MECE 收敛规格](../specs/2026-11-08-sage-mece-gap-cleanup-spec.md)
- 前批：[第 2 批票据](2026-11-08-sage-mece-cleanup-batch-2-tickets.md)、[第 2 批 Note](../notes/implemented/surface/2026-11-08-mece-cleanup-batch-2.md)
- 基线提交：`c5f56ac5`
- 目标：B4 删 4 项整页/整段，R10–R14 接线 5 项能力。

## 0. 产品裁决（2026-11-08 已闭环）

| 项 | 裁决 | 落地含义 |
| --- | --- | --- |
| Q3-04 移动端 | **删入口，保留页面** | 删顶栏「下载移动端」、设置「移动端」pane、`Page` 联合分支；`mobile-page.tsx` 文件保留但不挂载 |
| Q3-09 Repo Wiki | **删 tab** | 删知识中心的 Repo Wiki tab 与 `RepoWikiPane` 分支；知识中心只剩「知识库」 |
| R11 自动化调度 | **真调度 + 可停止** | main 侧定时器按 cron 触发，写 Run 台账，支持暂停/恢复，跨应用重启存活 |

## 1. 执行纪律

1. **单 writer 分区**：按文件集切分，同一文件同一时刻只有一个执行者。
2. **每项先红后绿**：改动前跑一次对应 spec 记录基线，改完再跑。
3. **不放开判据换绿灯**：无法通过的项标「未完成」并写明原因。
4. **行数红线**：`desktop/*.ts(x)` < 800；`main/index.ts` < 1680；`main/app-service.ts` < 2000。超限就把构造外移到新文件。
5. **一个提交**：本批全部完成后单次提交，附 Note。
6. **新增路由必须登记** `route-authority-matrix.json`，并同步 `scripts/gates/sage-route-authority.mjs` 的分母与 selftest（第 2 批先例：分母 69→71）。
7. **不做未请求的顺手修改**：发现无关缺陷只记录、不修。

## 2. 文件所有权分区

| 分区 | 独占文件 | 票据 |
| --- | --- | --- |
| A 数据面 | `appservice/contracts.ts`、`composition.ts`、`route-skeleton.ts`、`route-authority-matrix.json`、`main/app-service.ts`、`main/local-system-runners.ts`、`main/index.ts`、新增 `main/notification-*.ts`、`main/automation-scheduler.ts`、`main/diagnostics-*.ts`、`main/artifact-versions.ts`、`client.ts`、`client-readout-parsers.ts`、`lifecycle-actions.ts` | R10–R14 |
| B 会话面 | `session-view.tsx`、`session-rail-sections.tsx` | Q3-02 |
| C 页面面 | `page.tsx`、`desktop-sidebar-shell.tsx`、`desktop-home-content.tsx`、`mobile-page.tsx`（仅取消挂载）、`observed-pages.tsx`（仅 Repo Wiki tab）、`extensions-market.tsx` | Q3-04、Q3-09、Q3-10 |
| D 通知/诊断面 | `notification-center-page.tsx`、`usage-billing-page.tsx`、`monitor-and-search-pages.tsx`、`desktop-home-content.tsx`（诊断入口） | R10、R12 |
| E 自动化面 | `observed-pages.tsx`（仅自动化段）、新建 `automation-runs-panel.tsx` | R11 |
| F spec 收口 | 受影响 spec 的断言联动（主会话执行，不委派） | 全部 |

**冲突提醒**：`observed-pages.tsx` 被 C（Repo Wiki）与 E（自动化段）同时需要。顺序上 C 先做并收口，E 再做，不并行。

## 3. B4 票据

| 票据 | 内容 | 验收 | 状态 |
| --- | --- | --- | --- |
| B4-01 (Q3-02) | 普通会话删消息锚点区块（「读取锚点」按钮、锚点预览浮层、`派生自 …（锚点 N）`）；侧聊改「从第 N 轮分叉」；`/.sage/session/anchors` 路由与契约保留 | 普通会话 UI 无「锚点」字样；路由仍可达 | 待办 |
| B4-02 (Q3-04) | 删顶栏「下载移动端」、设置「移动端」pane、`Page` 联合分支；`mobile-page.tsx` 保留不挂载 | 全仓无挂载点；文件仍在 | 待办 |
| B4-03 (Q3-09) | 删知识中心 Repo Wiki tab 与 `RepoWikiPane` 分支 | 知识中心只有「知识库」tab | 待办 |
| B4-04 (Q3-10) | 删扩展市场「刷新市场」与「添加插件」假入口；保留已安装只读与 MCP 草稿入口 | 两个按钮不再出现 | 待办 |

## 4. R10–R14 票据

| 票据 | 五段链 | 验收 |
| --- | --- | --- |
| R10 | `NotificationRecord{id,kind,title,body,readAt,createdAt}` → `POST /.sage/notifications`（mark-read / mark-all-read）+ state 读槽 → notification 端口 → `<root>/notifications/records.v1`（sealed 0600 原子 rename）→ 通知中心四筛选 + 未读计数 | 已读状态跨重启一致；未读计数与列表同源；不得在无记录时显示假未读 |
| R11 | `AutomationDefinition{id,name,schedule,playbookRef,enabled}` + `AutomationRun{runId,startedAt,endedAt,outcome}` → `POST /.sage/automation`（save/enable/disable/run-now）+ state 读槽 → automation 端口 → `<root>/automation/definitions.v1` + `runs.v1` → 自动化页 Run 台账 + 暂停/恢复 | 定时器真实触发并写 Run；暂停后不触发；重启后按 schedule 继续；**不得在没有真实触发路径时显示「已调度」** |
| R12 | `DiagnosticBundle{generatedAt,version,platform,counts,checks[]}` → `GET /.sage/diagnostics/export` → diagnostics 端口 → 复用 `classifyDiagnostics` → 帮助与诊断 pane 的「导出诊断包」 | 导出内容不含凭证、机器绝对路径、日志原文；pane 显示导出结果或具名拒绝 |
| R13 | `ArtifactVersionRecord{artifactId,version,savedAt,size}` + `ArtifactDiff{hunks[]}` → `GET /.sage/artifacts/versions` + `/.sage/artifacts/diff` → artifact 端口 → 复用既有 artifact 版本观察 → 产出物 rail 的版本列表与 diff | 版本列表来自真实读；diff 只对比真实存在的两版；无版本时显示「只有一个版本」而非假 diff |
| R14 | `ApprovalGrantScope{scope,allowedOnce,expiresAt}` → **协议先行**：只扩契约与解析，不新增写路由 | 契约有测试；审批卡显示 scope 的 v 形或明写「按次授权，无作用域」 |

## 5. R11 特别约束

本批唯一长期后台能力，必须满足：

- 定时器只在 main 侧，渲染进程不得自建 `setInterval` 触发动作。
- 暂停 = 真不触发；恢复 = 从下一 tick 继续，不补跑错过的 tick（补跑会产生重复执行）。
- 每次触发写一条 Run；失败也要写 Run 并带原因码。
- 应用退出时清定时器；重启后从持久化的 `nextRunAt` 继续。
- **不得**在没有 Playbook 引用时显示「已调度」；`enabled` 但 `playbookRef` 为空 = 具名拒绝。

## 6. 验证命令

```bash
cd /Users/pray/project/Sage_hub/Sage/apps/sage-shell
npx tsc --noEmit
npm run build
node scripts/test.mjs run
npm run test:electron
cd /Users/pray/project/Sage_hub/Sage
node scripts/gate.mjs --scope sage --mode quick
```

## 7. 完成判据

| 判据 | 目标 |
| --- | --- |
| B4 清除 | 4 项全部删除，且保留项仍可达 |
| R10–R14 | 各有一条真实回执或具名「无数据源」降级说明 |
| 测试 | 全量 0 失败 |
| 门禁 | 57/57（分母随新路由增长） |
| 行数 | 全部在限内 |
| 手册可写路径 | 32 → 38 |

## 8. 停止条件

1. 删除某项会打断已验收状态或 `Page` 联合穷尽性。
2. 接线需要新领域且超出 L 成本估计。
3. 门禁判红且修复需要放宽判据。
4. R11 定时器无法在测试环境稳定验证（则降级为「领域模型 + Run 台账」，并明写未真实调度）。
