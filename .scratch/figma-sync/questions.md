---
title: Figma 同步待确认问题清单
doc_type: analysis
module: sage-shell
topic: figma-sync-questions
status: review
created: 2026-11-10
updated: 2026-11-12
owner: self
source: ai
---

# questions.md — 设计稿推不出的事项（按屏幕/域）

回答后并入 backend-plan.md 定稿。标注 ★ 的为阻塞项（不定无法写接口契约）。

## 已答复记录（2026-11-10 用户答复）

| 问题 | 答复 |
|---|---|
| Q-B3 ★ | 成员是专家（数字员工智能体），不是人类用户 |
| Q-E2 ★ | 专家团队自建持久化；新建专家存储方式由我推荐（见下文调研） |
| Q-E3 ★ | 同上 |
| Q-F2 ★ | 节点表达 53 个专家与专家之间的关系；参照 native.sagegogo.com（调研见下文，需与 Figma 业务实体图调和） |
| Q-H2 ★ | 收件接入渠道：微信、飞书、企业微信 |
| Q-L1 ★ | 账单数据源：本地推算 |
| Q-M3 ★ | 「记忆」= 会话记录管理/个人记忆，参照本机 Nowledge Mem.app（调研见下文） |
| Q-X1 ★ | 字体：打包 Manrope + Noto Sans SC |
| Q-X2 | 调色板：确认按 Figma 值重建 token |
| Q-X3 | 参考图：裁剪 mockup 内嵌应用区后比对 |
| Q-X4 | extra.csv：不需要特殊处理 → 15 行全部按「保留」登记 |
| Q-X5 | 登录页：新增应用内 UI |
| Q-X6 | 首次引导：直接参考（完成标记存本机 device-preferences） |
| Q-X7 | Arc：按已确认规则执行（新增依赖时核对 license 与包名） |
| 复核-1 | 四项推荐方案（审核卡双 store / 专家双 store / 图谱两族节点 / 记忆双 store）全部确认 |
| Q-H2 细化 | 「微信」= 企业微信；渠道枚举收敛为 `feishu` + `wecom`（微信个人号不另设渠道） |
| Q-H3 | 唤醒语义按推荐执行：本地优先轮询为主，`wakePolicy` 预留 webhook 字段（本地无公网回调不启用） |
| Q-L2 | 去除加购跳转官网：S065 外链跳转移除，账单仅本地记录展示，无归因参数需求 |

## 调研结论与推荐（2026-11-10）

### Q-A6 内容审核结果卡（S023）→ 推荐方案

**调研结论**：S023 不是内容安全审核队列，是**任务内多专家并行审核的结构化结果卡**。证据：备注帧写明入口为「技能 › 内容审核；收件卡片菜单；自动化巡检」，关联帧 56；页面含主责/协作/复核专家（安界 AGT-044、立言 AGT-029、觅位 AGT-022、绘影 AGT-031、守衡 AGT-005、望野 AGT-007——全部命中 `expert-registry.generated.ts`）、逐条 finding（类别/严重度/原文引用/改写建议/依据）、进度流（拆分→分维度审核→汇总→应用改写生成 v3）、成果区（审核报告 v1 + 修改版主图）。

**推荐**：新增领域存储 `matters/review-reports.json` + `matters/review-findings.json`（沿用 atomic-json-store 0700/0600 模式）：
- `ReviewReport`：reportId、matterId、artifactId（报告本体走既有 ArtifactProjection，kind=`review-report`）、verdict（需修改 N 处/通过）、参与专家 ID 列表、createdAt。
- `ReviewFinding`：findingId、reportId、category（平台政策/目标市场法规/品牌规范/事实与数据/扩展枚举）、severity（高/中/低）、quote、suggestion、basis（法规/政策/工作区规则引用）、status（pending/applied/dismissed）、createdAt。
- 动作：`apply-rewrite`（生成新 artifact revision，走既有 artifact-recorded 流）、`dismiss`、`export-report`。状态机：pending → applied | dismissed。
- 入口「技能 › 内容审核」= preset-skills 注册的技能声明，编排层负责拉起多专家并行 attempt，结果写入上述存储。

### Q-E2/E3 专家团队与新建专家 → 推荐方案

**调研结论**：`expert-registry.generated.ts` 为构建产物（53 位：3 MGT + 50 AGT，`design_only`/`productionAuthorized:false`，`scripts/experts/renderer-assets.mjs` 强制校验）。`new-expert-wizard-page.tsx` 是七步流程壳，提交按钮禁用，注释明确「写盘能力要等注册表不再是 design_only——那是产品与法务边界」。`expert-teams-page.tsx` 目前只渲染注册表分组。

**推荐**：自建专家/团队**不进生成注册表**，走领域存储（与注册表并列的第二数据源）：
- `$SAGE_ROOT/experts/custom-experts.json`：CustomExpertRecord { expertId(`USR-` 前缀避让 MGT/AGT 命名空间）, alias, title, mission, personality, group?, skills[], toolRefs[], knowledgeRefs[], avatar?, origin('blank'|'copy'), copyFromId?, status('draft'|'active'|'archived'), createdAt, updatedAt }。
- `$SAGE_ROOT/experts/teams.json`：ExpertTeamRecord { teamId, name, memberIds[]（可混 builtin `AGT-*` 与 custom `USR-*`）, description?, createdAt, updatedAt }。
- 路由：`/.sage/experts`（GET 列表=registry+custom 合并视图）、`/.sage/experts/create`、`/.sage/experts/update`、`/.sage/teams`、`/.sage/teams/mutate`。
- 边界声明：自建专家是**目录条目**（可被编排推荐、可出现在协作网络），是否授予运行时执行能力由 actionPolicies/凭证体系另行决定——首期自建专家 `status='active'` 仅表示可被选择，不代表已授权外部工具。
- S029 协作网络的「常交接/复核/上下游/汇报」边：**读时计算**，数据源为 `matters/flow-runs.json`（ownerExpertIds）+ matter 参与记录，90 天窗口，次数即权重；不落新存储。

### Q-F2 知识图谱（S042）→ 调和方案（待确认）

**冲突**：Figma S042 展示业务实体图（市场 6/竞品 24/法规 9/产品 12/渠道 4/任务 18 = 73 实体，边型：属于/要求/计划进入/渠道/引用，标注「只读 · 首期」「从知识库与已验收成果中整理」）；用户答复「节点表达 53 个专家与专家之间的关系，参照 native.sagegogo.com」。sagegogo 实为 53 位数字员工 + 20 业务节点 + 38 跨层连接的 3D 组织空间。

**推荐调和**：图谱节点 = **两族并存**——业务实体（按 Figma 六类，来源：知识库条目 + 已验收 artifact 的实体抽取）+ 专家节点（53 内置 + 自建，来源：EXPERT_REGISTRY + custom-experts.json）；边 = Figma 五类关系 + 协作关系（交接/复核/汇报，来源同 S029 读时计算）。详情面板按节点类型渲染：实体→事实/来源/引用任务；专家→职责/协作边/历史任务。存储：`knowledge/graph-entities.json` + `knowledge/graph-edges.json`（抽取结果持久化，避免每次读重算）；只读首期不提供边编辑。

### Q-M3 记忆（S070）→ 推荐方案

**调研结论**：`settings-leaves.ts` 已有 `memory` 叶（11 叶之一，当前 `provider-not-wired`）。Figma S070 = 个人记忆管理：自动记忆开关（任务结束后提炼稳定信息）、提炼模型选择（示例「Sage 标准」）、分组列表（关于我·3/近期项目·2/经验教训·1，源标注「首次引导·11月1日」「任务：Q4 达人合作清单·11月3日」）、每条 修改/忘掉、页脚声明（工作区约定进规则不进个人记忆；企业账号仅本人可见；对话中「记住/忘掉」立即生效）。Nowledge Mem.app 本机实现为 content.db + 向量库 + 图谱，本质同为「会话提炼出的持久记忆」。

**推荐**：
- `$SAGE_ROOT/memory/items.json`：MemoryItem { memoryId, category('about-me'|'recent-project'|'lesson'|扩展）, content, source{kind:'onboarding'|'task'|'conversation', refId?, label}, status('active'|'forgotten'), createdAt, updatedAt }。
- `$SAGE_ROOT/memory/settings.json`：{ autoMemory: boolean, distillModel: string }。
- 路由：`/.sage/memory`（GET items+settings）、`/.sage/memory/update`（改/忘/增）、`/.sage/memory/settings`；对话指令「记住/忘掉」走 session intent 解析 → 同一 update 端点。
- settings-leaves `memory` 叶接线为真实数据源；企业可见性字段预留 `scope:'personal'|'workspace'`（首期仅 personal 落库）。
- 检索首期关键词匹配；语义检索（向量）列为后续增强，不进本期契约。

## 会话与任务详情

- **Q-A1**（S006）「并行工作卡」：一张卡对应一个 attempt、一个专家、还是一个工作项？卡片上的状态字段有哪些？
- **Q-A2**（S007）「后续建议与过程摘要」：摘要由谁生成——运行时事件流、模型总结、还是模板？建议卡的数据来源？
- **Q-A3**（S010）「从消息分叉新任务」：分叉是复制会话历史、引用消息、还是新 matter 关联旧证据？分叉后两边是否互相可见？
- **Q-A4**（S012）「授权作用域」：作用域列表来自 actionPolicies 静态声明还是运行时探测？用户可否在卡片上修改范围？
- **Q-A5**（S014）「本月额度已用完」：额度耗尽后 composer 是硬禁用、降级模型、还是仅提示？额度重置周期如何定义？
- **Q-A6 ★**（S023）「内容审核结果卡」：审核针对什么内容（用户输入/专家输出/外部数据）？审核规则与提供方是什么？结果实体是 matter 的一个字段还是独立记录？

## 进行中 / 工作区 / 全部任务 / 侧栏

- **Q-B1**（S015）进行中总览：Figma 展示的字段（进度/负责人/预计完成）在 matterList 条目里是否都有？缺的字段叫什么？
- **Q-B2**（S017）工作区规则：规则是文本说明、文件引用、还是可执行约束（如禁止联网）？作用于工作区内所有任务还是单任务？
- **Q-B3 ★**（S018）工作区成员与权限：Sage 当前是单人本地应用。「成员」指什么——本机多 profile、局域网协作、还是企业账号体系？若单人，整屏是否按「无权限/不适用」态处理？
- **Q-B4**（S020）「我发起的/共享给我」筛选：协作页（extra.csv X-001）是否确认并入全部任务筛选？共享给我的数据从哪来？
- **Q-B5**（侧栏·全屏）「置顶」分组：Figma 侧栏把事项分「置顶/全部」两组。`DesktopMatterListItem` 无 pinned 字段——置顶标记存哪（matter 元数据？workspace 级还是用户级偏好）？置顶交互入口是什么（行内菜单/拖拽/详情页开关）？
- **Q-B6**（S025 侧栏细节）标题栏「更新」按钮：备注帧写明 4 种状态 + 点击弹确认「重启 Sage 以完成更新？运行中的任务会在重启后继续。」，有任务发送/待确认时先提示。更新源是什么——electron autoUpdater 连更新服务器、还是纯本地版本比对？无更新后端时按钮显示什么态？
- **Q-B7**（S025 侧栏细节）账号菜单「手机 App」入口：Figma 底部头像行含 头像/额度/手机 App/设置。手机 App 是什么——移动伴随应用的配对入口（二维码/链接）、还是仅外链？配对数据存哪？

## 编排 / 搜索

- **Q-C1**（S021）编排视图：图中节点/连线表达的是 playbook 步骤、专家调用链、还是运行时 attempt 编排？只读视图还是可编辑？
- **Q-D1**（S026）全局搜索：搜索范围（任务/文件/知识/专家/设置）和结果分组规则？现有 /.sage/search 覆盖哪些？

## 专家

- **Q-E1**（S028）专家资料：Figma 展示的字段（简介/能力/历史任务/擅长领域）与 registry 条目字段是否一致？
- **Q-E2 ★**（S030/S031）专家团队：团队是用户自建分组、registry 派生视图、还是运行时协作记录？「新建团队」创建后持久化吗？
- **Q-E3 ★**（S032–S038）新建专家七步：创建的专家持久化到哪——registry 只读不可改，自定义专家需新实体？导入/导出格式？创建后能否被任务调用？

## 知识中心

- **Q-F1**（S041）资料详情：详情页字段（元数据/正文预览/关联条目/版本）现有 knowledge/detail 是否覆盖？
- **Q-F2 ★**（S042）知识图谱：图谱节点/边表达什么——知识条目间关系、条目↔来源、还是概念 ontology？数据量级多大（客户端渲染可行否）？只读还是可编辑关系？

## 扩展

- **Q-G1**（S044–S046）扩展市场/技能详情/连接详情：市场数据是本地 251 预置清单还是有远程市场源？「连接」指 MCP connector 配置——密钥存哪里（token-vault？）？

## 收件

- **Q-H1**（S047–S050、S053）收件条目字段：Figma 卡片上的来源渠道、唤醒策略、交接人字段在 matterList 条目里是否存在？「需要我决定」队列与 pendingClarification/approvals 的关系？
- **Q-H2 ★**（S051）收件接入引导：接入哪些渠道（邮件/IM/表单/Webhook/文件夹）？每渠道的认证方式与数据格式？
- **Q-H3 ★**（S052）来源与唤醒策略：唤醒=定时轮询、Webhook 推送、还是常驻监听？策略粒度（按来源/按类型/按优先级）？失败重试与静默规则？

## 成果 / 自动化 / 通知

- **Q-I1**（S055/S056）成果预览与版本差异：版本 diff 是文本 diff、结构 diff、还是渲染对比？版本由谁产生（每次验收/每次 artifact 更新）？
- **Q-J1**（S058–S060）自动化编辑/运行记录：自动化=playbook 的 UI 别名还是独立实体（触发器+动作）？「运行一段指令」与 playbook 的关系？运行记录保留策略？
- **Q-K1**（S061）通知分组：Figma 的「任务进展/服务/系统」分组与现有 notifications 数据的分类字段是否对应？通知来源枚举有哪些？

## 用量与账单

- **Q-L1 ★**（S064/S066）账单列表/详情：账单数据源是什么——本地用量推算、第三方支付平台（Stripe/微信支付）、还是企业合同？账单字段（周期/金额/状态/下载）？
- **Q-L2**（S065）加购跳转官网：官网 URL 是什么？跳转带什么归因参数（用户 ID/套餐）？回流如何确认（webhook/手动刷新）？

## 设置与外观

- **Q-M1**（S067）个人资料：资料字段（昵称/头像/语言/时区）存哪——account 服务端还是 device-preferences？头像图片存哪？
- **Q-M2**（S069）通知设置：Figma 开关项与 device-preferences 现有键的对应关系？推送类通知在桌面端的实现方式（系统通知/Electron Notification）？
- **Q-M3 ★**（S070）记忆：记忆指 agent 记忆（用户偏好/历史上下文）还是应用 UI 记忆？存储位置、可查看/可删除/可导出范围？与知识中心的边界？
- **Q-M4**（S074）安全：Figma 展示的安全项（密码/两步验证/设备会话/数据加密）哪些真实存在？credential/token-vault 的哪些能力对外呈现？
- **Q-M5 ★**（S075–S078）企业管理四屏：企业身份源是什么（企业微信/飞书/自建 SSO）？成员/部门/额度/策略/审计/离职的数据从哪来——是本机模拟还是真实企业服务？离职办理的实际动作（撤销凭据/归档数据/转移事项）？
- **Q-M6**（S081）产品图标×主题：图标选项枚举与 file-icons/icon-appearance 偏好的对应？

## 终裁记录（2026-11-12 同步收官）

非 ★ 字段级问题的处置规则：**已实现域的字段差异由 diff.csv「问我」行承载**（8,128 行，逐行带理由，属合法终态）；本表只登记域级结论与仍待产品决策项。

| 问题 | 终裁 |
|---|---|
| Q-A1–Q-A5（S006/S007/S010/S012/S014） | 会话/任务详情屏已存在；字段级差异在 diff.csv「问我」行，待真实数据核对 |
| Q-A6 ★ | 已实现：`matters/review-reports.json` + `review-findings.json` 双 store，pending→applied\|dismissed 状态机（ADR-0459，commit `c330a64c`/`44a2fb66`） |
| Q-B1/B2/B4（S015/S017/S020） | 页面已存在；字段级差异在 diff.csv「问我」行 |
| Q-B3 ★ | 已答复：成员=专家（数字员工），非人类用户 |
| Q-B5 置顶分组 | 侧栏按 matterList 投影渲染；pinned 字段未实现，差异在 diff.csv |
| Q-B6 更新按钮 | 已实现诚实态：「检查更新」不发请求、无更新源（ADR-0463） |
| Q-B7 手机 App | 未实现；差异在 diff.csv「问我」行 |
| Q-C1/Q-D1（S021/S026） | 编排视图与 /.sage/search 已存在；字段级差异在 diff.csv |
| Q-E1 | 专家资料页已按 registry+custom 双源实现（域1批次） |
| Q-E2/E3 ★ | 已实现：custom-experts/teams 双 store + `/.sage/experts|teams` + 七步向导（ADR-0457 系） |
| Q-F1 | 知识详情页既有实现保留 |
| Q-F2 ★ | 已实现：业务实体+专家物化+协作边读时计算合并投影（ADR-0460，commit `7ba0a415`/`c21314d4`） |
| Q-G1（S044–S046 扩展市场） | 未实现远程市场；差异在 diff.csv「问我」行 |
| Q-H1 | 收件投影 `matterList.inbox` 已实现（域5d） |
| Q-H2/H3 ★ | 已实现：feishu+wecom 渠道、wakePolicy poll 语义、指数退避（ADR-0461/0464） |
| Q-I1/Q-J1（S055–S060） | artifact 版本流与 playbook 既有实现保留；差异在 diff.csv |
| Q-K1（S061） | 通知中心页既有；分组字段差异在 diff.csv |
| Q-L1/L2 ★ | 已实现：billing 本地估算双 store + 官网外链移除（ADR-0462，commit `996246df`） |
| Q-M1（S067） | 账号资料走既有 settings/account 面；头像未实现，差异在 diff.csv |
| Q-M2（S069） | 已实现：第六 settings 族 notifications（16 键）+ 4×3 矩阵 pane（ADR-0466，commit `4b322116`）；投递适配器本批续作 |
| Q-M3 ★ | 已实现：memory 双 store + S070 pane（ADR-0458，commit `e4a97eea`） |
| Q-M4（S074） | 安全设置 pane 既有；差异在 diff.csv |
| Q-M5 ★ | **仍待产品决策**：企业身份源（企微/飞书/自建 SSO）、成员/部门/额度数据源、离职动作语义——四屏证据已按「部分」落账，真实企业服务未接入 |
| Q-M6（S081） | 图标×主题偏好既有 icon-appearance/file-icons 键；差异在 diff.csv |
| Q-X4 | 已答复：extra.csv 15 行全部按「保留」登记 |

## 全局

- **Q-X1 ★ 字体**：Figma 全稿用 Manrope（拉丁）+ Noto Sans SC（中文）。方案 A：打包字体文件进应用（约 +2–4MB，需新增资产管线）；方案 B：token 指向系统字体近似。选哪个？
- **Q-X2 调色板**：364 个 Figma 色值无对应 token。按 Figma 值重建 LIGHT/DARK/5 风格 overlay 的 token 字面量（视觉会变，以 Figma 为准）——确认按 Figma 值更新？
- **Q-X3 参考图**：`ref/` 104 张为 1600×1060 窗口 mockup 合成稿（含深色标题栏），非帧直出。是否需要我从锁定版重新导出纯帧 PNG（走 Figma API export），还是 mockup 裁剪内嵌区比对？
- **Q-X4 extra.csv**：15 行反向清单待逐项裁决（协作页去留、6 个无屏设置 pane、mobile-page、siteTemplates、3 条接口）。
- **Q-X5 登录屏（S001）**：Figma 为整页登录+Google 按钮。当前是 OIDC 系统浏览器流、无应用内登录页。是新增应用内登录页 UI（调起 OIDC），还是保持现状（登录入口在账号菜单）？
- **Q-X6 首次引导（S002）**：新手引导步骤内容与完成标记存哪（device-preferences flag？）？
- **Q-X7 Arc 组件**：新增/替换组件以 Arc 免费组件为准（已确认）。Arc 为 React 组件库——确认允许新增该依赖（需核对 license 与包名）？
