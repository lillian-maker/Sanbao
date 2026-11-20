# Sage 页面×状态 MECE 总账（W0 基线）

- 日期：2026-11-20
- 状态：v1 冻结；分母来自 `page.tsx` Page union（19 页）+ 登录/首启前置面 + 会话工作台；逐页视觉与 wiring 细化在 W1–W7 回填
- 关联：[优化迭代计划](../plans/2026-11-20-sage-desktop-uiux-deep-optimization.md)、[UI 一致性合同](2026-09-27-sanbao-to-sage-ui-consistency-contract.md)

## 1. 分母

| 层 | 数量 | 出处 |
| --- | ---: | --- |
| Page union 页面 | 19 | `desktop-home-content.tsx:17` |
| 前置面（未登录/首启） | 3 | `login-page.tsx`、`onboarding-page.tsx`、`first-run-frame.tsx` |
| 会话工作台 | 1 | `session-view.tsx`（`新任务`/`工作区` 内嵌） |
| 常驻 composer | 1 | `desktop-composer.tsx`（`新任务`/`工作区` 底部） |
| route 权威矩阵 | 91 | `route-authority-matrix.json`（denominator.expected=91） |
| renderer 字面引用 | 85 | `src/product/app/desktop/` grep `/.sage/*` |
| 页面级 spec | 62 | `test/product-app/*.spec.*` |

## 2. 页面清单与覆盖

状态维度（每页回填）：`wired`=真实后端 / `partial`=部分接通 / `fixture`=仅演示 / `dead`=未接通。

| # | Page | 主组件 | spec 覆盖 | 状态 |
| ---: | --- | --- | --- | --- |
| 1 | 新任务 | `HomeContent` / `DesktopSessionView` + `Composer` | session×10、composer-v2、markdown、attachments、side-chats、context-menu | wired（会话面=W1 重构对象） |
| 2 | 工作区 | `WorkspacePage` | workspace-form、workspace-rules | wired |
| 3 | 搜索 | `SearchPage` | desktop-search | wired |
| 4 | 专家 | `ExpertsPage` | desktop-experts | wired |
| 5 | 专家团队 | `ExpertTeamsPage` | desktop-expert-teams | wired |
| 6 | 专家协作网络 | `ExpertNetworkPage` | （experts 系列内） | wired |
| 7 | 新建专家 | `NewExpertWizardPage` | desktop-experts / p2-gaps | wired |
| 8 | 知识中心 | `KnowledgePage` | knowledge-graph、knowledge-sites | wired |
| 9 | 协作 | `CollaborationPage` | （lifecycle/stage4 系列） | wired |
| 10 | 自动化 | `AutomationPage` | automation-runs、orchestration-breakpoints | wired |
| 11 | 编排视图 | `OrchestrationPage` | orchestration-breakpoints、stage4-loops | wired |
| 12 | 扩展 | `ExtensionsPage` | desktop-extensions、mcp-form | wired |
| 13 | 账号与设置 | `DesktopSettingsView`（多 pane） | settings×12、route-metrics-section、model-selector | wired |
| 14 | 收件 | `MatterPartitionPage(action)` | lifecycle-pages、inbox-channels | wired |
| 15 | 进行中 | `MatterPartitionPage(in-progress)` | lifecycle-pages | wired |
| 16 | 成果 | `MatterPartitionPage(acceptance)` | lifecycle-pages、delivery-acceptance | wired |
| 17 | 全部任务 | `AllTasksPage` | desktop-all-tasks、matter-admin | wired |
| 18 | 通知中心 | `NotificationCenterPage` | notifications-usage | wired |
| 19 | 用量与账单 | `UsageBillingPage` | notifications-usage、billing-estimate、usage-monitor-facts | wired |
| — | 登录 | `LoginPage` | login-onboarding | wired |
| — | 首启向导 | `OnboardingPage` | login-onboarding | wired |
| — | 首启框 | `FirstRunFrame` | login-onboarding | wired |
| — | 未接通兜底 | `welcome-content outstanding-feature` | desktop-page | dead-by-design（19 页全覆盖，兜底仅防御） |

## 3. Route 消费对账（v1）

- 矩阵 91 条 vs renderer 字面引用 85 条。
- 8 条矩阵路径无字面引用，预期走常量/引导流，W7 逐条复核：`/.sage/actions`、`/.sage/actions/prepare`、`/.sage/bootstrap`、`/.sage/credentials`、`/.sage/device-preferences`、`/.sage/inbox/messages`、`/.sage/login`、`/.sage/logout`。
- 2 条 renderer 引用疑似前缀截断，待复核：`/usage/iu`、`/usage/ledger`（应为 `/.sage/usage/*` 全路径）。
- 反向：每个可见控件→route/intent 的逐条对账在 W7 收口；当前仅有会话族（session/* 约 20 条）与事项族（matter*/draft*）完成度较高。

## 4. 状态维度基线

| 维度 | 现状 |
| --- | --- |
| loading | `ReadStatus` 仅 composerSurface 两页有；其余页各自实现，未统一 |
| empty | `StatePanel` 约定存在；逐页覆盖待 W5 回填 |
| error+retry | `retry` 经 `onRetry` 下发；失败读数不得显示成空列表（DESIGN.md 已定） |
| denied/unavailable | `explainRefusal` + `data-reason` 已有机制；逐页理由文案待 W7 复核 |
| streaming | `session/stream` + `streamingText/streamingReasoning` 已接；断流/重连/取消态在 W1 重构 |

## 5. W1–W7 回填规则

- 每片完成后把对应页的「状态」列从 wired 推进到 `wired+verified`（附截图/spec 证据），不新建行。
- 发现死链/fixture/未接线路径时新增问题行，归属到具体切片，不在本表外另记。
