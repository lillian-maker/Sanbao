---
title: Sage 会话域 × Figma 最终版差距实施方案（真机会话轮）
doc_type: workflow
module: sage-shell
topic: figma-session-gap-implementation
status: draft
created: 2026-11-12
updated: 2026-11-12
owner: self
source: human+ai
---

# Sage 会话域 × Figma 最终版差距实施方案

- 输入：`.scratch/figma-session-20261112/`（17 个会话帧全文+骨架、`findings.md` 差距清单、`verify-live.json` 真机验证结果）。
- 判据沿用 MECE：存在性 / 结构 / 文字 / 状态 / 数据真实性；处置轴：删除 / 改文案 / 改结构 / 补 / 挂起 / 保留并迁移。
- 总原则：Figma 最终版为主；无能力匹配当前架构；需删除的删除；极度克制；不虚构数据。
- 前置轮次：composer v2（340a0388）、composer P2（9f1f0af5+b26d5733）已收口输入区；本方案只覆盖会话内容区、右栏、侧栏交互。

## 0. 差距分布（对照 findings.md）

| 处置 | 内容 |
| --- | --- |
| 已确认缺口·立项 | 右栏标签集（参与者 tab、artifact 预览 tab、6 上限裁决）；侧栏工作区交互全家桶 |
| 待真机裁决 | 会话卡片 10 项（见 §2）——verify-live 跑完后逐项定论 |
| 记 deviation | 编排/邀请、Credits、标为重要、成员权限、本机试用徽标 |

## 1. 批次 S1：右栏标签集对齐（frame 05/13 + 备注·13）

Figma 合同：标签 = 进度 / 成果 n / 资料 n / 参与者·n + 已打开 artifact tab；最多 6 个；标签带真实计数。

Sage 现状（安装态实测）：进度 / 成果 / 资料 / 编排 / 侧聊 n / 终端 / 档案 = 7 固定标签，无参与者、无 artifact tab。

| # | 工作项 | 说明 |
| --- | --- | --- |
| S1-1 | **裁决：标签集目标形态** | 选项 A：对齐 Figma 6 标签（进度/成果/资料/参与者/artifact×n），Sage 自有 tab（编排/终端/档案/侧聊）迁入他处或保留为第 7+；选项 B：保留 7 固定 + 补参与者 + artifact tab 化（上限放宽为「固定+n」）。建议 B 起步、A 为终态——先补数据面再收编。 |
| S1-2 | 参与者 tab | 数据源：collaboration-page 的 participantCount/messageCount 投影是否可复用于会话级参与者（主责/协作/负责人角色需 matter/experts 投影，先查 `session.*` contracts 有无 participants 字段）；无源不渲染。 |
| S1-3 | artifact 预览 tab 化 | 现状 preview-open 收缩布局；Figma 13 为「成果→打开→右栏新 tab+已打开徽标」。改动：artifacts.preview ready 时在 rail 增 tab（id=preview-{artifactId}），内容=现有预览组件；关闭 tab=现有 onArtifactClose。 |
| S1-4 | 标签计数 | 成果/资料/参与者 tab 显示真实计数（artifactCount 已有 data-count 机制，扩到资料/参与者）。 |

验收：安装态 rail-panels 级证据 + spec 更新。

## 2. 批次 S2：侧栏工作区交互（frame 24/25 注释帧）

Figma 合同（注释帧逐条）：

| # | 工作项 | Figma 原文要点 | Sage 现状 |
| --- | --- | --- | --- |
| S2-1 | 工作区悬停详情卡 | 悬停名称 400ms → 只读卡（任务数/未读/归属/文件夹/知识库/资料索引状态/编辑工作区）；Esc/移开关闭；键盘可聚焦 | 无 |
| S2-2 | 工作区「…」菜单 | 取消置顶/编辑工作区/全部标为已读/归档已完成任务/移除工作区·不删除本机文件 | **大部**（2026-11-13 二批）：…钮+取消置顶/编辑/全部已读/移除→workspace/mutate+matter-admin batch；归档已完成无完成态投影省略 |
| S2-3 | 笔形新建任务 | 「…」右侧笔形 = 在此工作区新建任务，⌘⇧N，输入舱带入该工作区 | 无 |
| S2-4 | 单击/右键语义 | 单击名称=打开工作区页+展开/收起任务（再单击只切换展开）；右键=…菜单+打开工作区/在此新建任务 | **部分**（2026-11-13 首批）：单击=导航+切换三行折叠展开；右键未接 |
| S2-5 | 编辑工作区对话框 | 名称/资料来源（主要）/知识库/成员与权限/移除/取消/保存+二次确认说明 | **部分**（2026-11-13 首批）：sg-dialog 重命名+移除确认（不删本机文件）；资料来源/知识库/成员无后端未渲染 |
| S2-6 | 任务悬停/单击/双击 | 悬停：未读点→最近更新时间+归档图标，截断时 600ms 全标题提示；单击=打开+已读；双击标题=重命名 | **大部**（2026-11-13 二批）：悬停换 updatedAt+归档钮、未读竖条、单击 mark-read+打开、双击标题重命名；600ms 全标题提示用原生 title（deviation 候选） |
| S2-7 | 任务右键菜单 | 重命名/置顶任务/移动到工作区›/标为未读/复制任务链接/归档·可恢复；归档 5 秒撤销条；无「删除」 | **大部**（2026-11-13 二批）：contextmenu 五项全真写路径（rename/pin·unpin/mark-read·unread/move=link+set-default/archive+ground）；复制链接无深链、5 秒撤销无投影——deviation 候选 |
| S2-8 | 置顶/全部分区+默认 3 条 | 已部分实现（G5）；置顶需 matter flag——源码注释记「pinning needs a matter flag that does not exist」，属数据缺口 | **已做**（2026-11-13 二批）：matter-admin pin 事实+投影 pinned，置顶区跨工作区平铺、全部区过滤——分区语义 |
| S2-9 | 标题栏更新按钮 4 态 | 无更新不显示/下载中%/就绪深色胶囊/失败；有任务时提示稍后更新 | 需真机核现状；更新链未建立（内测 DMG）→ 诚实态=不显示 |
| S2-10 | 账号菜单/手机 QR | 头像菜单（Pro/邮箱/切换账号·企业/设置⌘,/帮助与反馈）；手机 QR 未上线不显示 | 需真机核 |

裁决点：
- D1：S2-7「移动到工作区」「标为未读」需要 matter 链接/未读投影——查 contracts 后定补 or deviation。
- D2：S2-5 编辑对话框复用 workspace-and-matter-pages 的 mutate API 还是新对话框组件——倾向对话框（Figma 形态），API 不变。
- D3：归档 5 秒撤销条——需 session/task archive API；无则只做归档+手动恢复入口。

> 进度（2026-11-13）：S2 首批已提交——S2-4 单击语义 + S2-2/S2-5 的真实写路径子集
> （…菜单、编辑工作区重命名、移除工作区确认），Note 见
> `docs/notes/implemented/surface/2026-11-13-sidebar-workspace-actions.md`。
> 二批（同日）：matter-admin batch 扩 pin/unpin/mark-read/mark-unread + 投影 pinned/unread，
> S2-6/S2-7/S2-8 任务行交互族落地（右键菜单/双击重命名/悬停换内容/置顶分区/工作区批量动词），
> Note 见 `docs/notes/implemented/surface/2026-11-13-sidebar-task-actions.md`。
> 剩余：S2-1 悬停详情卡、S2-3 笔形新建任务+⌘⇧N、S2-4 工作区右键、
> S2-2 归档已完成（无完成态投影）、S2-5 对话框扩展字段（无后端）、
> deviation 候选：复制任务链接/归档撤销条/600ms 全标题提示。

## 3. 批次 S3：会话卡片（待 verify-live 逐项定论）

| 候选项 | Figma 帧 | 前置 |
| --- | --- | --- |
| 开工确认卡四段字段完整度 | 713:2 | kickoff 投影字段核对 |
| 并行专家行（统计+专家表） | 680:2 | orchestration 运行时投影是否含专家级步骤/耗时 |
| 后续建议 chips（真实上下文） | 681:2 | reply.actions 是否产出建议；无则记 deviation |
| 交付验收卡证据引用字段 | 714:2 | acceptance decide 投影是否含 evidence refs |
| 授权作用域三档 | 672:2 | approval answer 是否支持 scope 参数 |
| 额度用完横幅 | 761:2 | 无 Credits 后端 → 记 deviation 或改诚实文案 |
| 审核结果卡逐字段 | 679:2 | reviews 投影字段核对 |
| 消息菜单（标为重要/侧聊讨论/分叉⌘⇧F） | 671:2 | reply-actions 项核对+快捷键 |
| 编辑分支徽标/UI | 684:2 | sessionEdits 投影核对 |
| 侧聊带回标记/内嵌条 | 653:2 | sideChats 投影核对 |

## 4. 实施顺序建议

1. verify-live 跑完 → S3 逐项定论（补/改/挂起/deviation）。
2. S1-1 裁决 → S1-2/3/4 实施（右栏，独立性强）。
3. S2-1~S2-7 侧栏交互（最大工作量，建议拆 2 个提交：悬停卡+菜单族 / 任务交互族）。
4. S3 确认项按数据可得性插队。

每批：一个提交 + 一篇 Note；非机械改动补 ADR。

## 5. 第二轮真机裁决补记（2026-11-13）

真实任务（空气炸锅调研，5m3s/27 步）跑完后逐项定论：

| 项 | 裁决 |
| --- | --- |
| 开工确认卡 | **P0 缺口**：现为确认对话框（回显+主责/工作区+取消/开始执行），Figma 四段+执行计划全缺。根因=kickoff prepare 投影不产出计划内容（编排运行时缺席）。列为 S4 新批次：先补 prepare 投影（目标/范围/交付物/约束/验收清单/能力缺口/执行计划），UI 后置。 |
| 进度 tab 步骤列表 | **补**：需 run/plan 投影含步骤+专家+状态+耗时；当前仅标题+更新时间。归入 S4 同批（同一数据源）。 |
| 来源引用 | **补**：需 citations 投影；27 步工具调用已有数据基础。归 S4。 |
| 后续建议 chips | **补（条件）**：reply.actions 需在回合结束投影 follow-ups；无源不渲染。归 S4。 |
| 成果 artifacts | **补**：调研报告需 artifact 产出管线；当前仅会话内 markdown。归 S4，工作量最大。 |
| 回合尾栏计数 | **改文案**：已有「耗时·步数」，补「生成 n 成果·查阅 n 资料」需同 S4 投影。 |
| 回复菜单 | **改结构**：对齐 Figma 命名（在侧聊中讨论/从这里分叉新任务）；补 ⌘⇧F 快捷键；「标为重要」deviation-待开发（用户已批）。 |
| 验收卡/并行专家/编排 | **deviation 确认**：无 matter 交付物/编排运行时，不实现。 |
| 右栏标签集 | **S1 照旧**：对齐 Figma 6 标签（用户已裁决）。 |
| 侧栏交互 | **S2 照旧**：全做（用户已裁决）。 |

实施顺序更新：S1（右栏）→ S2（侧栏交互）→ S4（会话投影族：kickoff 卡/进度步骤/来源/建议/成果/尾栏计数，同一批投影改造）。

## 6. 用户深度反馈轮（2026-11-13）：会话输出分组 + composer 底栏重构

用户裁决：会话输出须参照 Devin 做实时分组与分类显示；composer 底栏对齐 Devin 单卡片（绑定行入卡内底行、状态通知不得占位、模型显真实路由、文件夹路径可导入、动作钮单按钮状态 morph）。

### R1 会话活动流（ActivityFeed）
- 消息脊柱不变；每回合挂「过程组」：默认折叠「已工作 Xs · N 步」，执行中实时展开「正在工作 · 第 n 步」。
- 过程组内按 toolResults 已有类型分类：命令(bash)/检索(web_search·web_fetch)/文件/提问(ask_user_question)/其他；每行=图标+类型+摘要+耗时，点击展开原始输出（现有原始输出·N行机制复用）。
- 回复下挂：来源列表（需 citations 投影，无则 deviation）、成果 chips（需 artifact 投影，S4）、后续建议 chips（reply.actions follow-ups，S4）。
- 系统事件（审批/澄清/队列/错误）保持独立卡片，不混入活动流。
- 数据现状：toolResults 已分类（bash/web_search/web_fetch/ask_user_question）；turnProcess/runs 有计时；缺 citations/artifacts/follow-ups 投影 → 与 S4 同批。

### C1 composer 单卡片化 —— 已实施（2026-11-12，见 [实现 Note](../notes/implemented/surface/2026-11-12-composer-c1-single-card.md)）
- 单一卡片容器：chips 行（仅非空）/ textarea / 工具行（资料·专家·技能入口）/ 绑定行（主责·模型·上下文环）——全部入卡内，卡底与外框底对齐（Devin 形态）。✅
- 「已进入收件箱…」等瞬态通知：仍走 composer notice 状态行（卡片内、绑定行之上），不占绑定行；消息流系统事件/toast 化归 A1。✅（呈现位置达成，机制延后）
- 模型标签诚实化：显 `selectionLabel(catalog)` 真实路由名（页面 signed-in 预读 `catalogDefault` 直供）；未读目录显「未知」，不用「默认模型」「自动」占位。selector 保持懒加载（挂载即读违反 signed-out catalog 门禁，已回退）。✅
- 动作钮单按钮 morph：`data-composer-action` 四态互斥——空闲+草稿=发送↑；执行中+草稿=追加到队列↑（transport 固定 `mode:'queue'`）；执行中+无草稿=停止■；paused=继续↻。禁用条件与旧实现逐态对齐。✅
- 文件夹路径导入：资料菜单「添加文件夹…」→ `/.sage/workspace/adopt` 原生目录选择 → 注册为真实 workspace → chip 展示 → 开工时 `matter/link`+`set-default`+`context/select`（跳过 unassigned adopt），会话 cwd 由此固定。任意本地目录可选（用户裁决）；会话运行中禁用并注明「工作目录创建时确定」。✅（实现路径与原案「写 workspaceRoot」不同——经 workspace 注册+link 语义落地，诚实且可审计）

### 实施顺序（更新）
C1（composer 底栏，独立小批）→ S1（右栏）→ S2（侧栏交互）→ R1+S4（活动流+投影族，同一批数据改造）。

## 7. 架构打磨：借鉴 deepseek-harness Conversation assembly（vendor pin 已核）

权威参照：`vendor/dsh-desktop/deepseek-harness/docs/subsystems/conversation.md`。
DSH 模式：SessionEventLike 窗口 → NodeAssembler → 业务 Definition 按稳定 (kind,id) fold State → 物化 target nodes → Group Definition 派生分组（成员/分段/摘要）→ View（Chat/Trajectory）渲染。工具卡由 Client 从 raw call/result events 派生，未知数据回退 generic。双 target：Chat=可读脊柱，Trajectory=全轨迹。

### Sage 适配（同原则、简化实现，无 Cordis/slots 引擎）

1. **节点模型（S4 投影族的产物形态）**：会话装配层产出节点——MessageNode / ToolCallNode / ApprovalNode / ClarificationNode / ArtifactNode / SuggestionNode / KickoffPlanNode。数据源=现有 projections（session.messages、toolResults、approvals、clarifications、artifacts、reply.actions、kickoff prepare）。每类节点=纯函数 fold，不新增第二事件流。
2. **工具卡注册表**：`TOOL_CARDS = { bash→命令卡, web_search/web_fetch→检索卡, ask_user_question→提问卡, 文件类→文件卡, default→GenericToolCard }`。镜像 DSH `tool.call.toolview`+generic 回退规则——未知工具类型不虚构卡片。
3. **Group Definition 等价物**：每回合一个 ProcessGroup={duration, stepCount, toolRefs 按 kind 分组, 状态 running/done}。折叠是 View 的 presentation mode，不是数据删除。执行中组实时更新（复用现有 streaming 节奏），完成后收起为「已工作 Xs · N 步」。
4. **双 View 同节点**：会话流=Chat target（脊柱+折叠组+回复块）；「进度」tab=Trajectory target（同节点全序渲染，含中间态/隐藏节点）——直接解决真机发现的「进度 tab 只有标题+时间」缺口，且不虚构步骤：轨迹视图渲染真实 toolCall/step 节点。
5. **kickoff 卡=KickoffPlanNode**：prepare 投影产出四段+执行计划节点，由 kickoff view 渲染；无编排运行时的段落诚实标缺（不虚构专家/能力）。
6. **诚实性不变量**：citations/artifacts/follow-ups 无投影不渲染对应块；toolResults 未知 kind→GenericToolCard；侧聊/审批等系统事件保持独立卡片不进组。

### 用户已裁决（2026-11-13）
- R1+S4 合并：投影/节点层一次做完，UI 分组随后。
- 任意本地目录可挂为会话工作区（composer 资料菜单「添加文件夹…」→ 校验 → workspaceRoot/上下文引用）。
- 「标为重要」本轮排：消息级 flag 投影+存储+UI。

### 最终实施顺序
~~C1 composer 单卡片~~ ✅ → ~~S1 右栏 6 标签~~ ✅ → ~~S2 侧栏交互~~ ✅（S2-1/3/4/5/9/10 余项见表）→ ~~A1 会话装配层 v1~~ ✅（[Note](../notes/implemented/surface/2026-11-13-session-process-assembly.md)）→ **A2 投影族第一批** ✅（回合边界 turn 戳端到端 + 回合级 ProcessGroup、来源=已验证 link 字段折叠、尾栏成果/资料真实计数、开工卡工作区真实值；见 [Note](../notes/implemented/surface/2026-11-13-session-projection-turn-sources.md)）→ **A2 投影族第二批** ✅（「标为重要」端到端：message-flags 存储+`/.sage/session/message-flags` 写路由+protected-effect 准入+`sessionMessageFlags` 投影+用户行/回复菜单 UI；kickoff 四段裁决=无计划投影源记 deviation、follow-up 建议裁决=无 reply.actions 源记 deviation；见 [Note](../notes/implemented/surface/2026-11-13-session-message-flags.md)）→ 打包验证。

A2 收口状态：投影族能力面已全部裁决——已实现项（回合边界/来源/尾栏计数/开工卡工作区/标为重要）均有真实投影与写路径；deviation 项（kickoff 四段计划卡、follow-up 建议 chips）各自需要生成侧投影立项（kickoff-prepare 计划生成、reply 级建议投影），在真实源落地前对应区块保持缺席。
