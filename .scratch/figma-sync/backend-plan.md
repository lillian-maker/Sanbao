---
title: Figma 最终版后端补齐计划
doc_type: architecture
module: sage-shell
topic: figma-sync-backend-plan
status: review
created: 2026-11-10
updated: 2026-11-10
owner: self
source: ai
---

# backend-plan.md — Figma 最终版（version 2418744910092471861）后端补齐计划

事实底座：`/.sage/*` 现有 76 条路由（route-skeleton.ts）、`DesktopRead` 28 个数据槽、domain 仅 `business-matter` + `collaboration` 两个事件溯源存储、设置经 `device-preferences`/`preferences`/`settingsLeaves`。本地优先 Electron，无独立业务数据库——「数据库变更」= domain store schema / settings leaf 契约变更。

屏幕分类（screens.csv）：已有 40 / 部分 62 / 新增 2。下列只覆盖 64 个「部分/新增」屏；「已有」屏的缺口以 diff.csv 为准在第 5 步修。

## A0. 登录与首次引导（S001–S002）

| 屏 | 现状背书 | 评估缺口 | 计划 |
|---|---|---|---|
| S001 登录 | OIDC 登录/登出路由 + 账号菜单 | 已确认（Q-X5）：新增应用内登录页 UI | 登录页 UI 调起既有 OIDC 流，无新后端、无新接口 |
| S002 首次引导 | 无 | 已确认（Q-X6）：完成标记存 device-preferences | `onboarding.completed` flag + step 进度 key；引导内容为前端步骤 |

## A. 会话与任务详情（S003–S014、S023）

| 屏 | 现状背书 | 评估缺口 | 计划 |
|---|---|---|---|
| S003 新建任务 | composer + draft routes + session/send | 文案/建议卡已有 | UI 对齐，无后端新增 |
| S004 开工确认卡 | draft/prepare-confirm + quickStart | 已实现（ADR-0449） | 无 |
| S005 任务详情 | session/* 12 路由 + matter projection | 已实现 | 无 |
| S006 并行工作卡 | session/queue + attempt-status | 并行工作卡展示粒度待核 | 可能需 attempt 分组字段，见 Q-A1 |
| S007 后续建议与过程摘要 | session/history + plans | 摘要生成方式待核 | 见 Q-A2 |
| S008 交付验收 | acceptance/decide + delivery-acceptance-card | 验收锁版本/退回原因已有 | 无 |
| S009 任务详情·侧聊 | side-chats 路由 | 已实现 | 无 |
| S010 从消息分叉 | session-fork-menu-item | fork 持久化待核 | 见 Q-A3 |
| S011 编辑消息 | session/edits + edit-drafts/* | 已实现 | 无 |
| S012 授权作用域 | session/approval-* + approvals | 作用域展示待核 | 见 Q-A4 |
| S013 右栏多标签 | artifacts/* + session-artifact-rail | 标签上限 6/抽屉断点为 UI 规则 | 无后端 |
| S014 额度已用完 | usage + usageTokens | 额度耗尽拦截策略待核 | 见 Q-A5 |
| S023 内容审核结果卡 | 无 review 存储 | **已确认（Q-A6 调研）**：多专家并行审核的结构化结果卡 | 新增 `matters/review-reports.json` + `matters/review-findings.json`（见 DB-8）；报告本体走 ArtifactProjection kind=`review-report`；finding 状态机 pending→applied/dismissed；入口=技能声明+编排拉起 |

## B. 进行中 / 工作区 / 全部任务 / 侧栏（S015–S020、S024–S025）

| 屏 | 现状背书 | 评估缺口 | 计划 |
|---|---|---|---|
| S015 进行中总览 | matterList.counts.inProgress + MatterPartitionPage | 总览信息密度不足 | matterList 条目可能需 stage/progress 字段，见 Q-B1 |
| S016 工作区 | workspaces + workspace/mutate | 已实现 | 无 |
| S017 工作区规则 | workspace 元数据 | **疑似新增**：规则文本/引用 | 见 Q-B2；倾向 workspace leaf 字段 |
| S018 成员与权限 | 无成员实体 | **已确认（Q-B3）**：成员=专家（数字员工智能体） | workspace 增加 `expertIds[]` 关联字段（可选，codec 向后兼容）；「权限」按编排授权体系呈现，无人类 RBAC |
| S019 新建工作区 | workspace/adopt | 已实现 | 无 |
| S020 全部任务 | matterList + 我发起的/共享给我 筛选 | 协作并入筛选（ADR-0438）待 B5-4 | 筛选参数扩展 matterList 查询 |
| S024/25 侧栏 | Sidebar + matterList.counts | 已实现 | 无 |

## C. 编排与 Playbook（S021–S022）

| 屏 | 现状背书 | 评估缺口 | 计划 |
|---|---|---|---|
| S021 编排视图 | OrchestrationPage + playbooks 槽 + playbook save/run | 视图编排数据源待核 | 见 Q-C1 |
| S022 存为 Playbook | /.sage/playbook save | 已实现 | 无 |

## D. 搜索（S026）

/.sage/search 已有。缺口：搜索范围/结果分组待核 → Q-D1。

## E. 专家（S027–S038）

| 屏 | 现状背书 | 评估缺口 | 计划 |
|---|---|---|---|
| S027 专家目录 | expert-registry.generated（53 内置） | 已实现 | 无 |
| S028 专家资料 | registry 条目 | 资料字段完整度待核 | Q-E1 |
| S029 协作网络 | ExpertNetworkPage（仅注册表分组） | **已确认**：Figma 要求近 90 天协作边（常交接/复核/上下游/汇报+次数） | 边**读时计算**：数据源 `matters/flow-runs.json`（ownerExpertIds）+ matter 参与记录；不新增存储；页面改为消费 `/.sage/experts/collaboration` |
| S030 专家团队 | ExpertTeamsPage（仅注册表分组） | **已确认（Q-E2）**：团队自建持久化 | 新增 `experts/teams.json` + `/.sage/teams*` 路由；成员可混 builtin `AGT-*` 与 custom `USR-*` |
| S031 新建团队 | 待核 | **已确认**：同上 | `/.sage/teams/mutate` 创建/改名/增删成员 |
| S032 新建专家·起点 | NewExpertWizardPage（禁用提交） | **已确认（Q-E3）**：自建专家持久化，存储推荐见 questions.md 调研 | `experts/custom-experts.json` + `/.sage/experts*` 路由；wizard 末步接 `/.sage/experts/create`；自建专家为目录条目（status=active 可选入编排），不进 design_only 注册表、不自动获得运行时授权 |
| S033 新建专家·身份与职责 | 同上 | 同上 | 同上（origin/identity 步字段 → CustomExpertRecord.alias/title/mission） |
| S034 新建专家·灵魂 | 同上 | 同上 | 同上（soul 步 → personality） |
| S035 新建专家·专业技能 | 同上 | 同上 | 同上（skills 步 → skills[]） |
| S036 新建专家·工具与连接 | 同上 | 同上 | 同上（tools 步 → toolRefs[]；授权仍走 actionPolicies，不落 wizard） |
| S037 新建专家·知识 | 同上 | 同上 | 同上（knowledge 步 → knowledgeRefs[]） |
| S038 新建专家·确认创建 | 同上 | 同上 | 同上（confirm 步 → `/.sage/experts/create` 提交） |

## F. 知识中心（S039–S042）

| 屏 | 现状背书 | 评估缺口 | 计划 |
|---|---|---|---|
| S039 知识中心 | knowledge/bases + readoutKnowledge | 已实现 | 无 |
| S040 知识库详情 | knowledge/detail | 已实现 | 无 |
| S041 资料详情 | knowledge/detail | 字段完整度待核 | Q-F1 |
| S042 知识图谱 | 无 | **新增**（R9 已确认）：图谱视图 | 已确认方向：节点=53 专家+业务实体两族、边=协作+引用关系（参照 native.sagegogo.com）；存储 `knowledge/graph-entities.json`+`graph-edges.json`；**调和细节待用户确认**（questions.md 调研节） |

## G. 扩展（S043–S046）

/.sage/extensions + 251 预置技能 + MCP 连接器已实现。S044 市场、S045 技能详情、S046 详情与连接为子状态/弹层，预计 UI 对齐为主 → Q-G1。

## H. 收件（S047–S053）

| 屏 | 现状背书 | 评估缺口 | 计划 |
|---|---|---|---|
| S047 收件 | MatterPartitionPage(action) + matterList | Figma 信息架构更丰富（需要我决定/列表视图/交接事项） | matterList 条目可能需 source/assignee/delegate 字段 → Q-H1 |
| S048 收件·需要我决定 | 同上 | 「需要我决定」队列语义待核 | Q-H1；可能复用 pendingClarification/approvals |
| S049 收件列表视图 | 同上 | 列表视图字段待核 | Q-H1 |
| S050 交办后的任务 | 同上 | 交办状态字段待核 | Q-H1 |
| S053 收件·交接给你的事项 | 同上 | 交接字段待核 | Q-H1 |
| S051 收件接入引导 | 无 | **已确认（Q-H2 细化）**：渠道=飞书+企业微信（微信即企业微信） | 新增 `inbox/channels.json` + `/.sage/inbox/channels*`；渠道类型枚举 `feishu|wecom`；凭据走既有 credentials/token-vault 不落 domain store |
| S052 来源与唤醒策略 | 无 | **已确认（Q-H3 按推荐）**：本地优先轮询为主 | `inbox/channels.json` 内嵌 wakePolicy{mode:'poll', intervalSec}；预留 `webhook` 枚举值但本地不启用；失败重试=指数退避上限，静默规则随渠道默认 |

## I. 成果（S054–S056）

artifacts/*（versions/diff/open/fullscreen/window/close/retry/observe）已实现。S055 预览、S056 变更与版本差异预计 UI 对齐 → Q-I1。

## J. 自动化（S057–S060）

/.sage/automation + playbook run + playbookRuns 槽 + automation-runs-panel 已实现。S058 编辑、S059 运行 Playbook、S060 运行记录为子状态 → Q-J1。

## K. 通知中心（S061）

/.sage/notifications + notifications 槽已实现。Figma 分组（任务进展/服务/系统）与现有分组待核 → Q-K1。

## L. 用量与账单（S062–S066）— 最大后端缺口

| 屏 | 现状背书 | 评估缺口 | 计划 |
|---|---|---|---|
| S062 额度用量 | usage + usageTokens 槽 | 已实现读数 | 无 |
| S063 用量与账单 | UsageBillingPage | 已实现 | 无 |
| S064 账单列表 | 无 billing 实体 | **已确认（Q-L1）**：本地推算 | 新增 `billing/records.json`：BillingRecord { period, amount, currency, status, sourceBreakdown(usage×price-book), createdAt }；金额=usage/usageTokens 聚合×价目表（价目表存 `billing/price-book.json` 或 settings leaf）；无第三方支付 |
| S065 加购跳转官网 | 无 | **已确认（Q-L2）**：去除官网跳转 | 该交互从设计范围移除；账单页不提供外部购买入口；diff.csv 对应行标「排除」并注明用户裁决 |
| S066 账单详情 | 无 | **已确认**：随 S064 | BillingRecord 详情=同一记录+明细行（usage 分项） |

## M. 设置与外观（S067–S083）

| 屏 | 现状背书 | 评估缺口 | 计划 |
|---|---|---|---|
| S067 个人资料 | settings/profile pane | 字段完整度待核 | Q-M1 |
| S068 外观 | appearance pane + 5 风格 overlay + 深色 | 已实现 | 无 |
| S069 通知设置 | device-preferences | 通知偏好字段待核 | Q-M2 |
| S070 记忆 | settings-leaves `memory` 叶（provider-not-wired） | **已确认（Q-M3）**：个人记忆=会话提炼的持久记忆（参照 Nowledge Mem） | 新增 `memory/items.json`+`memory/settings.json` + `/.sage/memory*` 路由；settings-leaves 叶接线为真实数据源；对话「记住/忘掉」走 session intent→同一 update 端点 |
| S071 快捷键 | shortcuts pane | 已实现 | 无 |
| S072 模型 | models pane + model-config + credentials | 已实现 | 无 |
| S073 扩展设置 | extensions pane | 已实现 | 无 |
| S074 安全 | security pane | 内容待核 | Q-M4 |
| S075 企业管理·成员与部门 | enterprise-members pane（已声明 wired） | 数据源待核 | Q-M5；企业身份源未知 |
| S076 企业管理·额度 | enterprise-quota pane | 数据源待核 | Q-M5 |
| S077 企业管理·策略与审计 | enterprise-policy pane | 数据源待核 | Q-M5 |
| S078 办理离职 | enterprise-offboarding pane | 流程待核 | Q-M5 |
| S079 帮助与诊断 | diagnostics pane + export | 已实现 | 无 |
| S080 主题风格矩阵 | style overlays | 已实现 | 无 |
| S081 产品图标×主题 | icon/file-icons 偏好 | 偏好字段待核 | Q-M6 |
| S082 确认弹窗/撤销条 | 散见各页 | 统一组件抽取（前端） | 无后端 |
| S083 四类异常态 | 空/加载/错误/无权限 | 统一组件抽取（前端） | 无后端 |

## N. 变体帧（S084–S104）

风格×页面 / 视口×页面变体。无新后端；第 5 步 token→组件→响应式 CSS 修复。窄窗口规则：<1100 右栏抽屉、<860 侧栏图标栏（⌘\ 展开）。

## 数据库变更清单（已按答复定稿）

本地优先架构下的变更，均为**新增**（不改名/删除既有字段）。载体统一为 `$SAGE_ROOT/` 下 atomic-json-store 文件（0700 目录 / 0600 原子写 / .corrupt 备份），与 `qoder-domain-stores.ts` 同模式：

| # | 变更 | 载体 | 内容 | 迁移 up | 回滚 down |
|---|---|---|---|---|---|
| DB-1 | `CustomExpert` 实体 | `experts/custom-experts.json` + `/.sage/experts*` | { expertId(`USR-`), alias, title, mission, personality, group?, skills[], toolRefs[], knowledgeRefs[], avatar?, origin, copyFromId?, status, createdAt, updatedAt } | 新目录+空数组 schema；route 注册 | 删目录+路由；wizard 回到禁用态 |
| DB-2 | `ExpertTeam` 实体 | `experts/teams.json` + `/.sage/teams*` | { teamId, name, memberIds[]（混 `AGT-*`/`MGT-*`/`USR-*`）, description?, createdAt, updatedAt } | 同上 | 同上 |
| DB-3 | `BillingRecord`+价目表 | `billing/records.json`+`billing/price-book.json`（或 settings leaf）+ `/.sage/billing*` | { period, amount, currency, status, sourceBreakdown, createdAt }；金额=usage 聚合×价目 | 同上 | 同上 |
| DB-4 | workspace 关联专家 | workspace codec 加可选 `expertIds[]` | 成员=专家（Q-B3 已确认）；codec 向后兼容 | codec 版本+1，旧数据缺省 `[]` | 旧 reader 忽略新字段 |
| DB-5 | `InboxChannel`+唤醒策略 | `inbox/channels.json` + `/.sage/inbox/channels*` | { channelId, type(feishu/wecom), credentialsRef, wakePolicy{mode:'poll',intervalSec}, status, createdAt }；凭据走 credentials store 不落本文件 | 同上 | 同上 |
| DB-6 | 记忆条目+设置 | `memory/items.json`+`memory/settings.json` + `/.sage/memory*` | MemoryItem{memoryId,category,content,source{kind,refId,label},status,createdAt,updatedAt}；settings{autoMemory,distillModel} | 同上 | 同上；settings-leaves `memory` 叶回到 provider-not-wired |
| DB-7 | matterList 条目扩展 | matter projection codec 加可选字段 | stage/progress/source/assignee/delegate（收件信息架构需要） | 同 DB-4 | 同 DB-4 |
| DB-8 | `ReviewReport`+`ReviewFinding` | `matters/review-reports.json`+`matters/review-findings.json` + `/.sage/reviews*` | 见 questions.md Q-A6 调研节；finding 状态机 pending→applied/dismissed | 同上 | 同上 |
| DB-9 | 知识图谱实体/边 | `knowledge/graph-entities.json`+`knowledge/graph-edges.json` + `/.sage/knowledge/graph` | 节点两族（业务实体+专家）、边类型（属于/要求/计划进入/渠道/引用/协作/复核/汇报）；只读首期 | 同上 | 同上 |
| DB-10 | 首次引导标记 | device-preferences leaf 新增 key | `onboarding.completed`+step 进度 | leaf key 新增 | 删 key |

新增路由（合计约 18 条）：`/.sage/experts`、`/.sage/experts/create`、`/.sage/experts/update`、`/.sage/experts/collaboration`、`/.sage/teams`、`/.sage/teams/mutate`、`/.sage/billing`、`/.sage/billing/detail`、`/.sage/inbox/channels`、`/.sage/inbox/channels/mutate`、`/.sage/memory`、`/.sage/memory/update`、`/.sage/memory/settings`、`/.sage/reviews`、`/.sage/reviews/findings`、`/.sage/reviews/apply`、`/.sage/reviews/dismiss`、`/.sage/knowledge/graph`。全部走 route-authority-matrix 登记 + 契约测试先行。

原则：全部为新增字段/新 store/新路由；既有接口字段只增不改；迁移仅在开发库/测试库执行（本应用为本地 store，up/down=目录级原子写）。

## 剩余待确认

**阻塞项已全部确认（2026-11-10）**：四项推荐方案、渠道=飞书+企业微信、唤醒=轮询为主、去除加购官网跳转。非阻塞 ~30 个字段级问题（A1–A5、B1/B2/B4、C1、D1、E1、F1、G1、H1、I1、J1、K1、M1/M2/M4/M6）随第 5 步逐屏开发时确认，不阻塞开发。

全局已决：字体打包 Manrope+Noto Sans SC；调色板按 Figma 值重建 token；参考图裁剪内嵌区比对；extra.csv 15 行全部「保留」；登录页新增应用内 UI；首次引导标记存 device-preferences；Arc 免费组件为准（引依赖时核 license/包名）。
