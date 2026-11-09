---
title: Figma 对齐批 1：删除壳层 8 项噪音与两个退役页面，让门禁从红转绿
doc_type: note
module: sage-shell
topic: figma-alignment-batch-1
status: implemented
created: 2026-11-09
updated: 2026-11-09
owner: self
source: human+ai
---

# Figma 对齐批 1：删除壳层 8 项噪音与两个退役页面，让门禁从红转绿

- 日期：2026-11-09
- 决策依据：[ADR-0448](../../../adr/ADR-0448.md) D3 / D4 / D5 / D10
- 前序：[批 0 Note](2026-11-09-figma-alignment-batch-0-gate.md)（门禁先红）
- 方案：[MECE 排查对比方案](../../../plans/2026-11-09-figma-final-mece-audit-plan.md) 第 5 节「批 1」
- 契约：[Figma 壳层界面契约](../../../specs/2026-11-09-figma-final-surface-contract.json)
- 基线：`f3b876e8`（批 0）

## Problem

批 0 提交后 `pnpm run gate` 为红：`figma-surface-alignment` 25 条违规，`sage-shell-quality` 5 条反向断言失败。红项全部是 ADR-0438 D3/D4 批准却三轮未删的壳层噪音。本批只做删除与同批测试更新，不加新能力。

## Decision

### 删除（8 项 + 2 页）

| # | 删除项 | 位置 |
| --- | --- | --- |
| 1 | 侧栏「编程 / 通用」mode-tabs；`Page` 联合去掉 `'通用'`；`HomeContent` 的 `taskMode` 参数与两套建议分支 | `desktop-sidebar-shell.tsx`、`desktop-home-content.tsx`、`page.tsx` |
| 2 | 首页就绪条件条（`aria-label="对话就绪条件"`，模型凭据 ×4 文案 + 配置模型凭据 + 接入工作区按钮） | `desktop-home-content.tsx` |
| 3 | 首页工作区摘要卡（`.workspace-summary`：工作区待接入 / 绑定状态未知 / 已绑定） | 同上 |
| 4 | 首页可用工作区 chips（`aria-label="可用工作区"`）及其 `homePrefillWorkspaceId` 深链 | 同上、`page.tsx` |
| 5 | 首页 `TreeStamp` 品牌戳 | 同上 |
| 6 | 首页「从熟悉的同事开始」专家块 | 同上 |
| 7 | 输入舱 `.composer-context` 三 chip（工作区待接入 / 运行模式未知 / 模型凭据未配置 · 去设置）；`Composer` 的 `workspaceTitle` / `runMode` / `credentialUnconfigured` 三个 prop；`page.tsx` 的凭据预读（`credentialController.read()` 不再在首页触发） | `desktop-composer.tsx`、`page.tsx` |
| 8 | 侧栏底部「站点 / 运行模式」两行 | `desktop-sidebar-shell.tsx` |
| 9 | `站点` 页：`Page` 值、`SitesPage` 组件与挂载、搜索命令 `page-站点` | `observed-pages.tsx`、`page.tsx`、`command-score.ts` |
| 10 | `运行模式` 页：`Page` 值、`MonitorPage` / `PlanWritePanel` / `RunLogPanel` 三个组件与挂载、搜索命令 `page-运行模式`、设置「帮助与诊断」的「查看运行监控」按钮、任务监控 pane 的「设置任务回顾」跳转 | `monitor-and-search-pages.tsx`、`page.tsx`、`command-score.ts`、`settings-view.tsx` |

`MonitorPage` 5 个区块的处置（用户 2026-11-09 裁决 A：删整页，后端不动）：

| 区块 | 帮助与诊断 pane 是否已有落点 | 处置 |
| --- | --- | --- |
| 监控轴（步骤状态 + axes） | 无 | 删 |
| 计划编写（形成方案 / 步骤确认卡） | 无 | 删 UI；`/.sage/plans` 路由与主进程不动；**挂起**，批 4 对照帧 04「开工确认卡」重新落点 |
| 运行日志读取 | 无 | 删 UI；`/.sage/run-log` 路由不动；挂起 |
| 计划步骤 roster | 无 | 删 UI；挂起（与计划编写同一落点） |
| 本轮回顾（TurnProcessFooter + 产出 + 来源） | 无，但会话页已有同一 `TurnProcessFooter`（`session-view.tsx:647`，帧 07 位置） | 删；回合事实由会话页承载 |

### 改文案（Figma 帧 03）

- 问候 → 按时段「上午好 / 下午好 / 晚上好 / 夜深了」。帧 03 为「上午好，Lillian」；bootstrap 读不携带显示名，不编造，**挂起**到补字段。
- 副标 → 「今天先推进最重要的一件事。Sage 助手已准备好，随时可以开始。」
- 「试试这些」四张卡 → 帧 03 原文：评估一个新市场的进入机会 / 归纳竞品近 3 个月的差评 / 生成本周 Amazon 经营周报 / 为新品写一份达人合作 brief。

### 未读出不渲染（ADR-0448 D5）

- 侧栏工作区行：绑定未读出时不渲染任何文字；已绑定时作为「工作区」分组下的树行（`aria-label="工作区 <title>"`）。
- 「工作区」分组标题改为可点按钮（`aria-label="工作区"`），是无绑定时进入工作区页的入口；帧 16/19 的分组标题右侧 `+`（新建工作区）未实现，挂起。

### CSS

- 删除只服务已删类的规则：`.mode-tabs`、`.workspace-summary`、`.sg-recent-colleagues*`、`.sg-colleague-card*`、`.composer-context { }` / `.composer-context button`，以及 `styles-lifecycle.ts` 里同类的 9 条。
- `.welcome-content[data-task-mode]` 选择器改为 `.welcome-content.sg-home`（属性已随 taskMode 删除）。

### 同批测试更新（21 个文件中的 11 个）

- `desktop-page.spec.tsx`：建议卡标签换帧 03 文案；`.composer-context` 改断言为 null；T03 两条改为「侧栏树行是绑定的唯一家，无卡无 chip」；删「工作区 chip 深链」用例。
- `desktop-knowledge-sites.spec.tsx`：删 3 条站点页用例，第 4 条去掉站点段，负控改断言「无 工作区状态未知 卡、无 站点 行」。
- `desktop-session.spec.tsx`：删 3 条运行模式页用例；「真实读链路 → review card」改为「→ 会话页 `.turn-process`」，保留正向与一项负控，去掉只有监控页才有的「步骤不可读」负控。
- `desktop-stage4-loops.spec.tsx` / `plan-lifecycle.spec.tsx`：删 MonitorPage 上的运行日志 / 计划接受 UI 用例（路由层覆盖不变）。
- `desktop-settings-r17.spec.tsx`：「设置任务回顾」按钮改断言不存在。
- `desktop-lifecycle-pages.spec.tsx` / `desktop-p2-gaps.spec.tsx`：导航定序 9 项（去掉 工作区 行），另断言分组标题按钮存在；树行用 `:not(.workspace-row)` 排除。
- `command-score.spec.ts`：候选数 22 → 19。
- `paper-tiger-census.spec.ts`：首页文件行数阈值 70 → 40（文件按帧 03 收缩；拆分事实不变）；`paper-tiger-waves-01-to-68.ts` Wave 67 改为钉住 `MonitorPage` 不复辟。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 把计划编写 / 运行日志先搬进帮助与诊断 pane | 否决（用户裁决 A） | 多一次迁移；设置页不是 Figma 给它们的位置 |
| 保留 `credentialStatus` 预读供将来用 | 否决 | 无消费者的读是僵尸路径（P-07 同类）；批 2 在会话内按需报 |
| 问候语编一个显示名占位 | 否决 | 未读到的事实不渲染（D5） |
| 保留 `.composer-context` 空容器 | 否决 | 空容器是下一枚 chip 的温床 |

## Consequences

- `figma-surface-alignment` 绿：导航 7 项定序一致、10 个禁止词 0 出现、Page 联合无禁止值、首页必备词在位。
- 单测 3089 passed / 0 failed（批 0 基线 3098，净减 9 条用例：3 站点 + 4 运行模式 + 1 chip 深链 + 1 合并）。
- 删除的能力清单（后端仍在、无 UI）：计划编写与步骤确认卡、运行日志读取、计划步骤就绪 roster、监控轴。批 4 对照帧 04/05/13 决定落点或删除路由。
- 挂起：问候语显示名字段；工作区分组 `+` 新建入口；工作区树「每工作区最近 3 条任务」读模型（方案第 5 节补项）。
- `page.tsx` 瘦身约 40 行；`monitor-and-search-pages.tsx` 瘦身 282 行。

## 验证

- `pnpm run typecheck`（apps/sage-shell）：0 error。
- `node scripts/test.mjs run`（全量单测）：269 文件，3089 passed / 0 failed / 1 skipped。
- `node scripts/test.mjs run --config vitest.electron.config.ts test/all-pages-sweep.spec.ts`：1 passed。契约 12 页全部 `ok`。首页锚点随帧 03 文案改为「今天先推进最重要的一件事。」；第一次 electron 跑批因旧锚点失败，改锚点后复跑通过。
- `pnpm run gate`（quick）：**59/59 通过**。`figma-surface-alignment` 读数：壳层 4 个文件对照契约，导航 7 项定序一致、10 个禁止词 0 出现、Page 联合无禁止值、首页必备词 1 项在位。
- 批 0 → 批 1 的 Red/Green 闭环：批 0 两项红（25 条违规 + 5 条反向断言）→ 批 1 全绿。中间无放宽判据、无改契约。
- 未运行：`pnpm run gate:full`（`sage-idle-render` 60 秒真窗口、`sage-release-worktree-clean`）；真实设备上 0.1.1 `Sage.app` 的 agent-desktop a11y 取证留给批 4。
