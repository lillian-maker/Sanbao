---
title: Sage.app × Figma 最终版全量差距实施方案（157 面收口）
doc_type: workflow
module: sage-shell
topic: figma-final-gap-implementation
status: draft
created: 2026-11-11
updated: 2026-11-12
owner: self
source: human+ai
---

# Sage.app × Figma 最终版全量差距实施方案

- 输入：五波对照矩阵 `docs/specs/2026-11-11-figma-final-vs-sage-surface-matrix-w{1..5}.json`（157 面五维判定，pending 0）。
- 判据沿用 MECE 方案：存在性 / 结构 / 文字 / 状态 / 数据真实性；处置轴：删除 / 改文案 / 改结构 / 补 / 挂起 / 保留并迁移。
- 总原则：以 Figma 最终版为主；没有的能力匹配当前架构设计；需要删除的删除；极度克制；不虚构数据。
- 本方案只做批次归并与裁决点，不改代码。每批实施仍走「一个提交 + 一篇 Note + ADR（非机械改动时）」。

## 0. 全量处置分布

| 处置 | 数量 | 说明 |
| --- | --- | --- |
| aligned | 45 | 结构与文字实质一致 |
| 改文案 | 27 | 功能在、文字 token 不同 |
| 改结构 | 50 | 功能面/信息架构不同 |
| 补 | 3 | Figma 有、app 无、架构可承载 |
| 挂起 | 2 | 需新数据模型或新 ADR |
| 删除（已执行） | 29 | 13 项按 ADR-0448/批 1 + WP22 16 项按 ADR-0474 清除；D16 误判保留 |
| 删除（候选） | 0 | — |
| 保留并迁移 | 1 | 会话档案 → 右栏档案 tab（已批准） |

## 1. 实施批次

### 批 G0：裁决前置（不改代码，先拍板）

以下裁决决定后续批次范围，建议一次性回答：

| # | 裁决项 | 选项 | 建议 |
| --- | --- | --- | --- |
| G0-1 | WP22 删除候选 17 项 | A 整批删 / B 逐项删 / C 全保留 | **A**，但其中「已归档」「审计与账本」含真实能力（归档恢复、领域账本读数），建议先确认无 ADR 依赖再删 |
| G0-2 | 专家团队概念 | A 改为 Figma「用户自建小组」/ B 保留经营域分组并把 Figma 团队记为挂起 | **B**——自建团队需要团队存储+@编排，无后端；经营域分组是注册表真实结构 |
| G0-3 | Figma「通知」「记忆」设置 pane（分区漏列） | A 补通知设置 / B 两者都挂起 | **A 补通知**（通知中心已有，设置项可落设备本地）；记忆挂起（需提炼后端） |
| G0-4 | 编排泳道画布（帧 21） | 维持挂起 | 维持——无多专家运行时 |
| G0-5 | 成果库 / 收件外部源 / 工作区详情页 | 维持挂起 or 立项 | 维持挂起——均需新读模型，建议单独立项不混入对齐批 |

### 批 G1：WP22 删除执行（依赖 G0-1）✅ 已执行（2026-11-11，ADR-0474）

范围（17 项，按落点分三组）：

- **设置 pane 组**：常规 / 任务监控（含 D22 子视图）/ 语音（含 C28/C29 子项）/ 工作区索引 / 连接 / 已归档 / 审计与账本 → `settings-view.tsx` PANES + `SettingsPane` 联合 + `settings-voice-and-shortcuts.tsx`。
- **composer 组**：站点 chip + 站点起步模板面板（E04/F15）+ 草稿字节提示（F21）→ `composer-context-extras.tsx`、`desktop-composer.tsx`、`page.tsx` siteTemplates 接线、`client.ts` DesktopSiteTemplates。
- **工作区页组**：事项分组（E07）/ 行动项+项目归属（E08）/ 设备草案（E09）→ `workspace-and-matter-pages.tsx`、`matter-governance.tsx`、`desktop-draft-section.tsx`。

注意：
- D16「卡片/列表」系分区口径重叠（WP11 D14 已计入知识库工具条），已修正为保留不删。
- E20 会话档案已保留并迁移，不在删除范围。
- 删除前逐项 grep 引用与测试断言；siteTemplates/automation/knowledge 投影消费方同步清理。

> **amber-lever 合并覆盖（2026-11-12，ADR-0460~0473，merge `2925c498`）**：以下项结构已由 amber 批交付，后续批次复核时跳过重复实施——
> - G8-A06 知识图谱页：`knowledge-graph-view.tsx` + `/.sage/knowledge/graph` 已在位；
> - 挂起-A13 收件外部摄取：`inbox-channels-section.tsx` + `/.sage/inbox/channels`、`/.sage/inbox/messages` + 凭据名引用已在位（真实渠道记录 + 诚实不可用态）；
> - G0-3 通知/记忆设置 pane：PANES `notifications`/`memory` 已在位；
> - 用量与账单：`billing-estimate-section.tsx` + `/.sage/billing` 已在位；
> - 登录/onboarding/审核/投递/provider 等新面属 amber 域批，WP 矩阵需后续波次补录。

### 批 G2：文案批（27 项，低风险）✅ 已复核（2026-11-12）

纯文字 token 对齐，不改结构。按文件分组：

> **复核结论**：27 项中仅 D17 为纯命名替换（已执行 `cb7f3ac9`）；F01 用户名属身份读模型接线且 bootstrap 隐私契约禁止（已注释记录）；其余各项的「文案差异」实为结构/数据差异，归入 G3–G11 对应批次，不在本批重复处理。F10 placeholder 为场景化示例文案，非通用占位，记偏离。

- 首页/输入舱：F01 问候语（含用户名——需账号显示名接线）、F09 服务状态、F10 placeholder、E01 上下文菜单、E03 斜杠指令。
- 会话内：D34 执行过程、D35 消息编辑、E15 澄清、D33 消息操作（核实项）。
- 侧栏/用量：B19 用量 popover、B22 外观、A18/D36 用量五区。
- 搜索/通知：D21 搜索分类。
- 专家/知识/自动化：D07 筛选、D11 网络、D12 七步、D13/D15 知识库、E11 创建知识库、D17 自动化 tabs。
- 设置：C16 帮助诊断、C23 确认弹层。
- 扩展/工作区：A10/D01/D04/D26/D29/E06（部分文案项）。

### 批 G3：首页结构补齐（A01 + F06 + 进行中预览）✅ 已执行（2026-11-12，`41f11a00`）

- 进行中预览区：「进行中 · N + 查看全部」+ 最多 3 条真实在途卡（标题/工作区/相对更新时间）已上线；Figma 卡片的专家动作/进度 n/m/卡住态/时长无对应投影，记偏离待读模型立项。
- F06「继续已有事项」：代码已有 `resumableMatters` chips 且接 matterLinks 数据；全帧文本核查无此 UI（帧 03 为零事项空态，chips 属条件渲染），判定为 draft-custody 保留能力，记偏离保留。
- A01 composer 区：chips/建议/上下文菜单已对齐；问候语用户名受 bootstrap 隐私契约阻塞（G2 已记）。

### 批 G4：进行中页（A14）✅ 已执行（2026-11-12，`6029e014`+`3e120030`）

- 副标题对齐帧 15 原文；行内显示 workspaceTitle；列表视图按工作区分组（未关联工作区单独成组），看板视图保持扁平。
- 记偏离：筛选 chips（卡住/等你处理——in-progress 项无 stuck/待输入字段）、专家署名、进度 n/m、卡住态、时长——均无对应投影，待读模型立项。

### 批 G5：侧栏工作区任务树（B15）✅ 已实现（2026-11-12 复核）

`sidebarMatterGroups`（desktop-sidebar-shell.tsx:101）按 workspaceRef 分组、未关联工作区单独成组、每组最近 3 条 +「展开显示 · 另 N 个」，page.tsx:477/495 已接线。W3 矩阵判定为旧快照，实际已对齐帧 03/24。

### 批 G6：搜索结果态（A03/D21）✅ 差距判定完成（2026-12-12）

- 真实查询已验证：`POST /.sage/search` 为 L3 聚合真实路由（main/search.ts 真实 matcher + 会话搜索），search 22/22 测试绿。
- 差距判定：Figma 帧 26 为联邦搜索（全部/任务/文件与成果/知识资料 + 工作区/专家/扩展等分组计数 + 命中高亮摘要 + 「扩展暂时无法搜索」诚实态）；app 现有 全部/事项/会话/页面 四类真实通道。缺失分类各需独立搜索 provider（文件/成果/专家/知识/扩展/收件/自动化/工作区），无后端即无从实现——记偏离，联邦搜索聚合属独立立项，不在本批虚构分类。

### 批 G7：专家域（WP10，10 面）✅ 已执行（2026-12-12，`f3526ce1`）

- A05：「我创建的 N」筛选已补（USR- 自建专家真实计数）；「共享给我」无共享模型不渲染；领域分组视图不做（经营域 tag 已在）。
- D08：自建专家「自建技能」标签区已补（store skills 字段回补展示）；技能内容对内置专家已在资料概览；「历史任务」tab 无 matter→expert 投影记偏离。
- A19 团队：G0-2 裁决维持经营域分组；A20 协作网络：无运行时协作数据，静态关系列表保持诚实标注；A21/D12：design_only 边界不动。

### 批 G8：知识域（WP11，5 面）✅ 已收口（2026-12-12）

- A06 知识图谱页：amber 已交付（knowledgeGraphRead/Write 真实路由 + KnowledgeGraphView 挂载于知识中心页签），无需重复实施。
- D15 详情字段：条目补来源/更新时间真实字段（本次提交）；状态/被引用列与权限/添加资料动作无投影与写路由，记偏离。

### 批 G9：自动化域（WP15，6 面）✅ 判定完成（2026-12-12）

- `automation-store-unavailable` 根因查明：接线完整（createAutomationWiring→providers→state.automation→页面）；store `readDocument` 对缺席文件返回空账本（读为 read+空），unavailable 仅在密封文件不可开/错版/解析失败时出现——真机观测到的 unavailable 是账本读失败的诚实降级，非接线缺失；若复现需在机上查 `automation/*.v1` 密封文件。
- tabs 命名已在 G2/D17 对齐（规则/运行记录/模板）。
- E13 差距判定：草稿→定义晋升已存在（writeRequest save 建 definition+schedule+nextRunAt，enable/disable 真实持久化）；执行器未接线，触发如实记 `skipped/executor-not-wired`——Figma「真调度执行」属执行器立项，非 UI 缺口。

### 批 G10：设置域（WP18，13 面改结构）✅ 判定完成（2026-12-12）

- C03 导航分组：保留分组结构，记 Figma 扁平导航偏离（裁决已定）。
- C04 个人资料：称呼我/助手名/业务信息无对应写模型，记偏离；邮箱/切换账号/退出登录由 amber 登录面承载。
- C07/C27 快捷键：**已实现**——ShortcutEditModal 录制/保存/冲突拒绝/自定义计数全链路（settings-shortcuts.tsx + saveShortcuts→postSettingsPatch('shortcuts')），22/22 测试绿；W5 矩阵判定为旧快照。
- C08 外观：参数组合+风格矩阵说明为诚实降级；5 预置主题风格卡需主题包机制，挂起。
- C10 模型：快速/均衡/深度档路由已存在（model-selector pickSmartTierSelection）；Figma「自动/标准/深度」命名与语义不同（无自动档），记偏离。
- C14 安全两步验证/设备列表/授权、C18-C21 企业管理四 pane：无后端，保持诚实未接通态（已是）。

### 批 G11：会话内结构（WP03，8 面）✅ 已收口（2026-12-12，`840648bb`+本批）

- D32 进度面板：耗时/迭代/文件写入列表本已在；补回 `turnProcess.retries`（ADR-0378 wire 字段 renderer 此前丢弃）并在页脚渲染「重试 N」。
- E18 侧聊标记：「侧聊」页签在 read 且 items>0 时带真实计数。
- E21 验收卡：DeliveryAcceptanceCard 已接 `POST /.sage/acceptance/decide`（accepted/returned+原因+版本锁）；Figma 的 checklist/evidence 字段无对应投影，记偏离。
- 其余 WP03 弹层面（E06 事项管理/E15 澄清/E16 排队/E17 回复菜单/D35 编辑/D28 看板）波 1 已验证为已实现或超 Figma。

## 安装态验证记录（2026-11-12，DMG 0.1.1 installed-copy + CDP）

- 打包链：produce-inputs → assemble → sign-local → dmg 全绿；`packaging-sage/release/Sage-0.1.1-internal-arm64.dmg` seal 验证通过。
- 启动：installed-copy 以最小 env（`env -i HOME PATH SAGE_ROOT`，cwd=`Contents/MacOS`）拉起；shell env 污染会致静默退出/argv 拒绝，属启动环境约束非产品缺陷。
- 凭据：`DEEPSEEK_API_KEY` 经 `/.sage/credentials` 写路由注入；真实 LLM 回合端到端跑通（耗时 33s，含 TRANSPORT 重试 ×2 后成功）。
- 已核对表面：专家「我创建的 0」、自动化 规则/运行记录/模板、知识中心 知识库/知识图谱、进行中工作区分组（未关联工作区）、侧栏事项树、会话右栏 7 页签、进度页脚「已完成·耗时·步数·重试 N」、侧聊页签真实计数「侧聊 1」、模型排队重试（E16）、消息编辑（D35）、回复菜单（E17）、资料 tab 诚实空态、设置分组导航、三步 onboarding。
- F-015 受控断网（2026-11-12 已验）：断网/传输失败下回合呈「正在执行·N 步·重试 k」递增 → 「回合失败 · 重试 5」诚实终态，不伪造成功、不静默挂起。
- `/Applications/Sage.app` 已授权覆盖为 0.1.1（旧版备份 `/tmp/Sage-app-backup-*.app`），新装版本启动实证（1280×840 主窗）。
- 资料 tab 有附件态（2026-11-12 已验）：installed `/Applications/Sage.app` 0.1.1 + 全新数据根，原生 open panel 经 agent-desktop 无障碍驱动选中 77 B 测试文本（列表经 AX focus 后 `/` 开前往表、set-value 写路径并回读、选中项与目标名逐字相等才确认）。资料页签按 stage 渲染「候选 → 已存储 → 已发送」，每档均显示文件名与「77 B」；发送后会话记录 `user/message` 携带该附件，`attachmentId` = 源文件 sha256。回合因未配凭据以「缺少凭证」诚实失败，不影响附件渲染判定。驱动要点：panel 仅经 `--surface focused` 可读；`⌘⇧G` 被 Sage 绑到「编排」，会被主窗口吃掉。

## 2. 挂起清单（维持，不动工）

| 项 | 原因 |
| --- | --- |
| E14 授权三档（允许一次/拒绝/撤回/失效/Credits） | 后端仅 allowed-once/rejected |
| A13 收件外部消息摄取 | ~~无外部管道后端~~ amber 已交付渠道/消息本地层（ADR-0460~0473），待复核后移出 |
| A22 编排泳道画布 + 多专家运行时 | 无运行时记录 |
| A19 专家团队（若 G0-2=B） | 团队存储+@编排无后端 |
| A20 协作网络图谱态 | 无运行时协作数据 |
| 记忆设置 pane | 需记忆提炼后端 |
| C08 预置主题风格包 | 需主题包机制 |
| C14 安全大部分字段 | 需账户/设备后端 |
| C18-C21 企业管理数据 | 需企业后端 |
| WP05 工作区详情页 / WP14 成果库 | 需新读模型，建议单独立项 |

## 3. 验证欠账（与实施批并行）

- ~~资料 tab 有附件态真机验证（新建带附件任务）。~~ 2026-11-12 已验，见「安装态验证记录」。
- F06 Figma 节点确认（并入 G3）。
- 搜索真实查询验证（并入 G6）。
- F-015 受控断网验证——待授权窗口。

## 4. 建议执行顺序

1. **G0 裁决**（本轮回复即可）。
2. **G1 删除批** → **G2 文案批**（可同批提交，均低风险）。
3. **G3/G4/G5** 首页与列表投影批（需 matterList 字段核查）。
4. **G6-G11** 按域推进，每域一提交一 Note。
5. 挂起项待后端立项再动。
