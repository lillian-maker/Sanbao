---
title: Sage 产品面 MECE 收敛规格：五分区口径、29 项清除、21 项接线、23 条手册路径
doc_type: api
module: sage-shell
topic: mece-gap-cleanup-spec
status: stable
created: 2026-11-08
updated: 2026-11-09
owner: self
source: human+ai
---

# Sage 产品面 MECE 收敛规格

- 决策：[ADR-0442](../adr/ADR-0442.md)
- 执行票据：[第 1 批](../plans/2026-11-08-sage-mece-cleanup-batch-1-tickets.md)
- 审计底稿：`/tmp/sage-mece-gap-cleanup-zombie-20261108.md`
- 取证方式：`agent-desktop`（`snapshot --window-id --force-electron-a11y` + `click` + `set-value`）+ CDP（`Runtime.evaluate` 导出 innerText 与全部控件属性），共 61 个界面：30 个应用表面 + 31 个设置 pane

## 0. 口径与计数规则

1. **1 项 = 1 个用户可见路径或 1 个控件/功能簇**，不是文件数。
2. Q3 按「删除动作」计数；Q4 按「能力簇」计数。
3. 结论只认 live 与源码。Figma 只作目标形态参考，不作完成证明。
4. 证据引用格式：`file:line`（源码）或截图路径（真机）。

## 1. 五分区总表

| 分区 | 定义 | 数量 | 处理方式 |
| --- | --- | --- | --- |
| Q1 真实可用 | live 与源码都能走通，可写进手册 | 23 | 进手册 |
| Q2 真实但应收口 | 能力真实，属开发/诊断 | 9 | 移出用户主流程 |
| Q3 无用控件 | 无动作、重复入口、工程词、假按钮 | 29 | 4 批删除 |
| Q4 僵尸功能 | 未接后端或未接调度 | 21 | 按 V/C 排序接线 |
| Q5 外部依赖 | 需真实后端/第三方 | 9 | 本轮不做 |

## 2. Q1 · 23 条可写进手册的路径

| ID | 用户任务 | 入口 | 前置条件 | 限定 |
| --- | --- | --- | --- | --- |
| Q1-01 | 发起一次真实回合 | 首页 composer → 发送任务 | 已接入工作区 + 已创建并关联事项 + 模型凭据已配置 | 无 |
| Q1-02 | 编辑并重发消息 | 会话页消息编辑 | 同上 | 无 |
| Q1-03 | 从回复新建侧聊 | 会话页 ⑂ 按钮 | 有已完成回合 | 分叉为新任务未接通 |
| Q1-04 | 保存与运行 Playbook | 编排视图 → 存为 Playbook；自动化 → 选择 Playbook → 运行 | 有已存 Playbook | 运行按钮可用性见 R1 |
| Q1-05 | 查看项目与 Issue | 侧栏「全部任务」 | 无 | 页面标题为「项目与 Issue」，见 Q3-15 |
| Q1-07 | 切换外观与显示 | 设置 → 外观与显示 | 无 | 6 项仅保存不生效 |
| Q1-08 | 接入工作区 | 工作区 → 接入工作区 → 选择文件夹 | 无 | 显示绝对路径，见 Q3 提示 |
| Q1-09 | 新建事项并关联 | 工作区 → 新建事项 → 填目标/交付物/职责 → 关联并设为默认 → 选择事项 | 已接入工作区 | 6 步 |
| Q1-10 | 配置模型凭据 | 设置 → 模型 → 实例 API Key | 已登录 | 值不可读回 |
| Q1-11 | 配置语音 | 设置 → 语音 | 无 | 无 |
| Q1-12 | 浏览专家目录 | 侧栏「专家」 | 无 | 53 张卡全展开 |
| Q1-13 | 交办给专家 | 专家卡「对话」 | 有可交办目标 | 填入草稿 |
| Q1-14 | 查看进行中事项 | 侧栏「进行中」 | 有 active 事项 | **需复测点击** |
| Q1-15 | 查看收件 | 侧栏「收件」 | 无 | 只列已记录事项 |
| Q1-16 | 查看待验收成果 | 侧栏「成果」 | 有候选成果 | 验收动作未接通 |
| Q1-17 | 使用站点模板 | 站点 → 模板 → 使用此模板建站 | 无 | 只填草稿 |
| Q1-18 | 浏览扩展市场 | 扩展 → 市场 | 无 | 只读详情 |
| Q1-21 | 读取会话历史运行 | 会话页 → 会话档案 | 有回合 | 需显式读取 |
| Q1-22 | 定位到某一轮消息 | 会话页 → 读取锚点 → 定位 | 有回合 | 工程坐标，见 Q3-02 |
| Q1-23 | 查看个人资料 | 设置 → 个人资料 | 无 | 只读 |

（Q1-06、Q1-19、Q1-20 在底稿中为同一路径变体，已并入上表，不重复计数。）

## 3. Q2 · 9 项应面向开发者收口

| ID | 项 | 当前暴露位置 | 收口方式 |
| --- | --- | --- | --- |
| Q2-01 | 运行模式 / 任务监控 | 侧栏 + 设置 pane | 保留，移入设置·帮助与诊断 |
| Q2-02 | 集成终端 | 会话页折叠块 + 顶栏按钮 | 仅保留会话内折叠，删顶栏按钮（Q3-03） |
| Q2-03 | 会话档案（历史运行） | 会话页正文 | 移入右栏标签或二级抽屉 |
| Q2-04 | 消息锚点 | 会话页正文 | 随 Q3-02 移除 |
| Q2-05 | 技能与插件引用说明 | composer 下方长句 | 收成一行提示 |
| Q2-06 | 审计与账本 pane | 设置 | 移入帮助与诊断 |
| Q2-07 | 本机设置叶 | 设置各 pane | 收进折叠诊断块 |
| Q2-08 | 企业管理四 pane | 设置 | 移出主设置，保留骨架在管理员入口 |
| Q2-09 | 模式配置 pane | 设置 | 随 Q3-22 删除 |

## 4. Q3 · 29 项清除清单（4 批）

### B1 · 文案与语义修正（8 项，零删除，零风险）

| ID | 项 | 修改范围 | 影响文件 | 同步测试 |
| --- | --- | --- | --- | --- |
| Q3-11 | MCP「添加 MCP」主按钮 | 改「登记本机草稿」；降为次按钮；「预览导入」同法 | `mcp-form.tsx` | `desktop-mcp-form.spec.tsx` |
| Q3-12 | 自动化「创建」+「保持设备唤醒」 | 「创建」改「存为本机草稿」并降级；删整行 switch | `automation-form.tsx`、`observed-pages.tsx` | `desktop-stage4-loops.spec.tsx`、`desktop-page.spec.tsx` |
| Q3-17 | 三套时间格式 | 统一相对时间：<1h 分钟 / <24h 小时 / 更早本地日期；原始值只放 `title` | `notification-center-page.tsx`、`matter-partition-page.tsx`、`monitor-and-search-pages.tsx` | `desktop-notifications-usage.spec.tsx`、`desktop-page.spec.tsx` |
| Q3-18 | 「移除登记」 | 改「移除工作区」；保留「磁盘文件不删除」 | `workspace-and-matter-pages.tsx` | `desktop-workspace-form.spec.tsx` |
| Q3-19 | 编排内部代号 | 删「（帧 22 → 59）」「WakerFlow 七要素草稿」 | `orchestration-page.tsx` | `desktop-orchestration-breakpoints.spec.tsx` |
| Q3-24 | 「工作区未接入」三处重复 | 原因集中到 composer 下一行 `role=status`；删首页卡与底部重复句；保留 disabled 门禁 | `desktop-composer.tsx`、`desktop-home-content.tsx` | `desktop-page.spec.tsx`、`desktop-new-matter.spec.tsx` |
| Q3-26 | 通知中心 ⓘ 图标 | 改铃铛；保留 `aria-label=通知中心`；未读红点接线前不显示 | `page.tsx`、`icons.tsx` | `desktop-page.spec.tsx`、`desktop-notifications-usage.spec.tsx` |
| Q3-28 | 禁用主按钮无原因 | 每个 disabled 补 `title` + 行内原因；不放开校验 | `new-matter.tsx`、`collaboration-page.tsx`、`observed-pages.tsx`、`matter-admin-actions.ts` | 对应 4 个 spec |

### B2 · 单控件与重复入口删除（12 项，低风险，页面保留）

| ID | 项 | 删除范围 | 影响文件 | 同步测试 |
| --- | --- | --- | --- | --- |
| Q3-03 | 顶栏「终端」 | 删按钮；集成终端保留在会话区折叠 | `page.tsx` | `desktop-page.spec.tsx`、`all-pages-sweep.spec.ts` |
| Q3-05 | 用量浮层「刷新」 | 删按钮；保留读数不可用说明 | `desktop-sidebar-shell.tsx` | `desktop-notifications-usage.spec.tsx`、`desktop-page.spec.tsx` |
| Q3-06 | 关于 Sage「检查更新」 | 删永久 disabled 按钮 | `desktop-sidebar-shell.tsx` | `desktop-page.spec.tsx`、`desktop-settings-view.spec.tsx` |
| Q3-07 | 首页活动概览两 tab + 热力图 | 删 tab、槽位与切换 state | `desktop-home-content.tsx` | `desktop-page.spec.tsx`、`desktop-p2-gaps.spec.tsx` |
| Q3-08 | 站点「添加站点」+「共享给我的」 | 删按钮与空 tab；保留模板目录 | `observed-pages.tsx` | `desktop-knowledge-sites.spec.tsx` |
| Q3-13 | 回复菜单「回复操作 · 待采集」 | 删 menuitem；保留反馈/引用/知识卡片 | `session-view.tsx` | `desktop-session-view.spec.tsx`、`desktop-session.spec.tsx` |
| Q3-14 | 审批卡「范围」 | 删不可交互 span | `session-control-sections.tsx` | `approvals.spec.ts`、`approval-relay.spec.ts`、`desktop-session-view.spec.tsx` |
| Q3-15 | 侧栏「协作」重复 + 页面命名 | 删「协作」入口；「全部任务」暂改「项目与 Issue」 | `desktop-sidebar-shell.tsx`、`page.tsx` | `desktop-page.spec.tsx`、`all-pages-sweep.spec.ts`、`collaboration-page.spec.tsx` |
| Q3-16 | 侧栏「新建工作区」纯 + 图标 | 删入口；工作区页已有接入流程 | `desktop-sidebar-shell.tsx` | `desktop-page.spec.tsx`、`all-pages-sweep.spec.ts` |
| Q3-25 | 产出物 rail「环境信息」「来源」 | 删两个 tab；保留任务脉络与产出 | `session-artifact-rail.tsx` | `artifact-preview.spec.ts`、`desktop-session-view.spec.tsx` |
| Q3-27 | 首页「工作区状态未知」整卡 | 删 `role=button` 与点击语义；保留「重新读取」 | `desktop-home-content.tsx` | `desktop-page.spec.tsx` |
| Q3-29 | 收件「@ 与指派」筛选 | 删筛选项，直到 matterList 提供指派/提及字段 | `matter-partition-page.tsx` | `desktop-page.spec.tsx`、`matter-admin-surface.spec.ts` |

### B3 · 数据源条目删除（5 项，中风险，需修订 ADR；Q3-21 已裁决驳回，实际执行 4 项）

| ID | 项 | 删除范围 | 影响文件 |
| --- | --- | --- | --- |
| Q3-01 | 设置「QQQ 游乐场」 | 删 `PANES` 的 playground 项与 `settings-observed` 规格；矩阵行 `delivery` 改 `not-applicable` | `settings-view.tsx`、`settings-observed.ts`、`docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json` |
| Q3-20 | 模型供应商 12 个无动作项 | 删未映射供应商；保留 DeepSeek/OpenAI/Google/OpenRouter/Compatible | `settings-models-pane.tsx` |
| Q3-21 | 新建专家 7 步表单 | **驳回**——不是假功能（构建期硬约束 `scripts/experts/renderer-assets.mjs:107` 要求 `designStatus === 'design_only'` 且 `productionAuthorized === false`，53 项全部如此），改为文案收口：页头 `role=status` 为唯一说明（`new-expert-wizard-page.tsx:148-149`），入口浮层只说「七步向导可走查完整流程」（`experts.tsx:245`），按钮文案自述禁用（`new-expert-wizard-page.tsx:194`）；收口提交 `0ca4c274` | `new-expert-wizard-page.tsx`、`experts.tsx` |
| Q3-22 | 设置·常规 14 行未接线 + 模式配置 pane | 删未接线行与整个模式配置 pane；保留 5 个可切换行 | `settings-view.tsx` |
| Q3-23 | 设置 12 个零控件 pane | 删对应规格与 `PANES` 注册 | `settings-view.tsx`、`settings-observed.ts` |

### B4 · 整页/整段删除（4 项，中风险）

| ID | 项 | 删除范围 |
| --- | --- | --- |
| Q3-02 | 消息锚点 / 读取锚点 / 运行 @N·第 N 轮 | 普通会话删区块；侧聊改「从第 N 轮分叉」；`runSeq` 与 `/.sage/session/anchors` 只在开发者模式保留 |
| Q3-04 | 「下载移动端」+ 移动端整页 | 删顶栏按钮、`Page` 联合分支、`mobile-page.tsx`、设置 pane（**需产品确认**） |
| Q3-09 | 知识中心 Repo Wiki 整个 tab | 删 tab 与组件分支（**需产品确认**） |
| Q3-10 | 扩展市场假入口 | 删「刷新市场」「添加插件」等；保留已安装只读与 MCP 草稿入口 |

## 5. Q4 · 21 项接线清单（按 V/C 降序）

排序键 = 价值 V（1–5）÷ 成本 C（S=1/M=2/L=3/XL=4）。同分按「是否阻塞手册」优先。

| 排名 | ID | 功能 | V | C | V/C | 决策 | 五段链 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | R1 | Playbook 运行可用态 | 5 | S | 5.0 | 第 1 批 | 无新契约；`page.tsx` 启用条件 + 可见原因 |
| 2 | R2 | 常规设置开关持久化 | 3 | S | 3.0 | 第 1 批 | `GeneralPreference` → `POST /.sage/settings` → settings store → UI 徽章 |
| 3 | R3 | 工作区元数据保存 | 4 | S–M | 2.67 | 第 1 批 | `WorkspaceMeta` → `POST /.sage/workspace/mutate` + meta → workspace store → UI 保存回读 |
| 4 | R4 | 任务总表（全部任务） | 5 | M | 2.5 | 第 1 批 | 复用 `MatterListItem` → 扩展 `state.matterList` scope → matter store → UI 表 |
| 5 | R5 | 验收语义 | 5 | M | 2.5 | 第 2 批 | `AcceptanceDecision` + `AcceptanceLock` → `POST /.sage/acceptance/decide` → acceptance 端口 → `acceptance-decisions.json` |
| 6 | R6 | 快捷键自定义持久化 | 3 | S–M | 2.0 | 第 2 批 | 先验证 16 个按钮是否落盘 |
| 7 | R7 | 消息分叉为新任务 | 4 | M | 2.0 | 第 2 批 | `ForkSource` → `POST /.sage/session/fork-matter` → 复用 draft 端口 |
| 8 | R8 | 知识库详情 | 4 | M | 2.0 | 第 2 批 | 复用 `KnowledgeBase` → `/.sage/knowledge/bases` 详情 |
| 9 | R9 | 用量 plan/resources 读数 | 4 | M | 2.0 | 第 2 批 | `UsageSnapshot` → `GET /.sage/state` → main usage 端口 → 额度源 |
| 10 | R10 | 通知投递与已读 | 5 | L | 1.67 | 第 3 批 | `NotificationRecord` + `Preference` + `DeliveryAttempt` |
| 11 | R11 | 自动化真实调度 | 5 | L | 1.67 | 第 3 批 | `AutomationDefinition/Schedule/Run` |
| 12 | R12 | 帮助与诊断用户能力 | 3 | M | 1.5 | 第 3 批 | `DiagnosticBundle` → `GET /.sage/diagnostics/export` |
| 13 | R13 | 产出物历史与版本 diff | 3 | M | 1.5 | 第 3 批 | `ArtifactVersionRecord` + `ArtifactDiff` |
| 14 | R14 | 授权作用域 grantScopes | 3 | M | 1.5 | 第 3 批 | `ApprovalGrantScope` → 协议先行 |
| 15 | R15 | 扩展安装/上传/授权/启用 | 4 | L | 1.33 | 不排期 | 安装治理链先行 |
| 16 | R16 | 产物库 | 4 | L | 1.33 | 不排期 | 立项后 |
| 17 | R17 | 收件来源渠道接入 | 4 | L | 1.33 | 不排期 | 连接器先行 |
| 18 | R18 | 账单明细/发票/加购 | 2 | L | 0.67 | 不接线 | 计费服务立项 |
| 19 | R19 | 站点保存/发布/共享 | 2 | L | 0.67 | 不立项 | 托管服务立项 |
| 20 | R20 | 企业组织域 | 2 | XL | 0.5 | 保持骨架 | 组织服务立项 |
| 21 | R21 | 移动端/远程控制 | 1 | XL | 0.25 | 删入口 | 远程控制立项 |

## 6. 第 1 批验收判据（B1 + B2 + R1–R4）

### 6.1 完成定义

| 判据 | 方法 | 不合格表现 |
| --- | --- | --- |
| 类型与构建 | `npx tsc --noEmit`、`npm run build` 退出码 0 | 任何 TS 错误 |
| 定向测试 | 本批涉及 spec 全绿 | 任一红 |
| 全量测试 | `node scripts/test.mjs run` 0 失败 | 任一红 |
| 门禁 | `node scripts/gate.mjs --scope sage --mode quick` 57/57 | 任一契约级校验红 |
| 行数红线 | 所有 `desktop/*.ts(x)` < 800 行 | 任一超限 |
| 真机回执 | `agent-desktop` + CDP 逐项复验 | 只截图不验行为 |
| 无假数据 | 无占位数字、无假回执 | 出现任一 |

### 6.2 逐项判据

| ID | 判据 |
| --- | --- |
| Q3-11 | MCP 主按钮文案为「登记本机草稿」且为次按钮样式 |
| Q3-12 | 自动化主按钮为「存为本机草稿」；「保持设备唤醒」整行不再出现在页面 |
| Q3-17 | 三处时间格式一致（相对时间）；原始 ISO 只在 `title` |
| Q3-18 | 文案为「移除工作区」且保留「磁盘文件不删除」 |
| Q3-19 | 页面无「帧 22 → 59」「WakerFlow 七要素草稿」字样 |
| Q3-24 | 无工作区时 composer 下一行出现唯一 `role=status` 原因；首页卡与底部重复句消失 |
| Q3-26 | 通知入口为铃铛图标，`aria-label=通知中心` 不变 |
| Q3-28 | 每个 disabled 主按钮均有 `title` 与行内原因 |
| Q3-03 | 顶栏无「终端」，会话区集成终端仍可展开 |
| Q3-05 | 用量浮层无「刷新」按钮 |
| Q3-06 | 关于 Sage 无「检查更新」按钮 |
| Q3-07 | 首页无「会话 / Credits」tab 与活动槽位 |
| Q3-08 | 站点页无「添加站点」「共享给我的」 |
| Q3-13 | 回复菜单无「回复操作 · 待采集」 |
| Q3-14 | 审批卡无「范围」span |
| Q3-15 | 侧栏只有一个入口进项目页；页面标题非「全部任务」误导 |
| Q3-16 | 侧栏无「新建工作区」纯 + 图标 |
| Q3-25 | 右栏只有「任务脉络」「产出」两个 tab |
| Q3-27 | 首页工作区卡不再是 `role=button` |
| Q3-29 | 收件无「@ 与指派」筛选 |
| R1 | 选中 Playbook 后「运行 Playbook」可点；点击得到真实回执或具名拒绝 |
| R2 | 常规开关保存后重启回读一致，或徽章改「本次会话有效」并写明 |
| R3 | 工作区名称/图标/颜色保存后重启回读一致；列表显示名不用绝对路径 |
| R4 | 全部任务页列出真实事项，含列头与筛选；无数据时空态不写假计数 |

## 7. 同步纪律

1. 每批一个提交，附一篇 Note（`docs/notes/implemented/surface/2026-11-08-*.md`）。
2. 每批完成后按 [进度同步 SOP](../sop/progress-sync.md)：先提交 → 写表 → 推群。
3. 凭证只从环境变量读，不落仓库、不落提交信息、不落证据文件。
4. 删除类改动若触及 ADR-0438（导航契约），须同批修订。
5. tracked 矩阵行被 PIN 摘要钉住：收口方式是改 `delivery`，不是删行（见 Q3-01）。

## 8. 明确不做（Q5，9 项）

账单明细与发票、Credits 套餐档位、企业组织域、移动端远程控制、扩展安装治理链、收件渠道连接器、知识图谱、站点发布托管、自动更新通道。

触发条件：各自服务立项后另立 ADR 与批次。本轮只保留诚实空态，不建假数字、不建假按钮。
