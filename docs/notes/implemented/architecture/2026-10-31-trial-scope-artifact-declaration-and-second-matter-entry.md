---
title: 试用范围改由产物声明授予，以及第二个事项的创建入口
doc_type: architecture
module: sage-shell
topic: trial-scope-artifact-declaration
status: stable
created: 2026-10-31
updated: 2026-10-31
owner: self
source: human+ai
---

# 试用范围改由产物声明授予，以及第二个事项的创建入口

- 日期：2026-10-31
- 决策：[ADR-0429](../../../adr/ADR-0429.md)
- 相关：[ADR-0371](../../../adr/ADR-0371.md)、[ADR-0374](../../../adr/ADR-0374.md)

## Problem

在打包产物 `packaging-sage/staging/Sage.app` 上用干净环境启动（只有 `HOME`/`PATH`/`TMPDIR`/`SAGE_ROOT`，等价 Finder 双击），观测到：

1. `/.sage/state` 返回 `identity-refresh-unavailable`，`/.sage/bootstrap` 的 `auth.status` 是 `signed-out`。
2. 数据根下不生成 `trial-organization-policy.json`，也不生成 `trial-root.json`。
3. 知识库页显示「知识库服务未接通（knowledge-store-unavailable）」，站点/扩展同类的 not-wired 文案可达。

根因是 `resolveTrialScope` 的第一行判定：

```ts
if (input.env[TRIAL_MODE_ENV] !== '1') return { mode: 'off' }
```

环境变量缺失即 `off`，判定在读取产物声明之前返回。双击启动不提供任何 `SAGE_*` 变量，因此每一份出货件都以 `off` 启动：没有试用 policy，没有会话，所有受保护效果停在 `policy-provider-unavailable` 或 `identity-unavailable`。

这与该 seam 自己的 ADR 相反。ADR-0371 D1 原文：

> 「打包态必须由**产物标记作主判据**，环境变量只能**否决**、不能**授予**。」

实现把授予权放在了环境变量上。同一份 ADR 的判据表要求「打包 + 元数据 `product.trialBuild === true` → 生效」，不要求 `SAGE_TRIAL_BUILD`。

第二个独立缺陷在同一轮审计中确认：`page.tsx` 的「＋ 新建事项」按钮只在 `matterList.items.length === 0` 的分支渲染。用户一旦拥有任一件事项（含已归档），名册分支不再提供创建入口，`setNewMatterOpen(true)` 全仓只剩这一个调用点。后端 `createMatterCustody` 没有「只允许第一个事项」的判定——限制完全来自渲染分支。

## Decision

1. **`resolveTrialScope` 的授予判据改为产物声明。** 未打包构建保持「`SAGE_TRIAL_MODE=1` 即生效」（无产物可读，开发者就是操作员）。打包构建由 `product.trialBuild` 授予；环境变量只能否决——生产产物带有 `SAGE_TRIAL_MODE=1` 时返回 `refused`，不是 `off`，让矛盾显形而不是静默降级。
2. **删除 `production-build-with-trial-mode` 这个 reason。** 它在旧判定里表示「产物有 trial 标记但没设 `SAGE_TRIAL_BUILD`」。新判定下这个状态就是正常的试用启动，保留它会把正常启动报告成拒绝。
3. **`TRIAL_BUILD_ENV` 常量随之删除。** 它是旧判定的唯一消费者，判定改完后成为零使用孤儿。
4. **事项名册分支渲染创建入口。** 创建按钮从「空态专属」改为「名册区域的兄弟节点」，与列表并列；空态文案保持不变。列表本身仍只在有事项时渲染。

### D5 · 事项治理、计划生命周期、批量管理、草案续编、运行日志与 Trial 61 项门禁对账

- 在 `scripts/gates/sage-policy-grant-reconcile.mjs` 增加对 `trial-organization-policy.template.json` 61 条 grant（42 表内 + 19 读取）的集合对账，并将 `/.sage/matter-admin` 的 `rename` 从 `unsupportedOperations` 移除。
- 在 `DesktopPage` 打通行动项（create/update/start/complete）、项目归属（create/assign/unassign）、计划接受与步骤确认卡准备、批量事项归档/恢复、设备草案续编、文件引用生成修改稿、工作区排序与运行日志分页读取，并在 `desktop-live-check.mjs` 增加打包 `trialBuild` 自动登录与 `attempt-status` 终态无挂起断言。

### D6 · 主进程双核心文件行数预算释放与激活期残留 Attempt 自愈

- 将 `src/main/index.ts` 从 1996 行压降至 1666 行、`src/main/app-service.ts` 从 1989 行压降至 1894 行，并在 `selectActiveMatter` 成功分支调用 `sessionSendReconcile.reconcile` 实现选中事项时的残留 attempt 自动对账收口。

### D7 · 5 条 direct-provider-bypass 业务写路由转正受保护准入

- 将 `/.sage/action-items`、`/.sage/projects`、`/.sage/edit-drafts/update`、`/.sage/plans`、`/.sage/external-link` 从 `DIRECT_PROVIDER_BYPASS_PATHS` 转入 `PROTECTED_ADMISSION_PATHS`（`direct-provider-bypass` 8→3，总 bypass 14→9，合规受保护准入 22→27），同步对齐 `ACTION_AUTHORITY_TABLE`（55 条）、Provisioning Note（77 条）与 `trial-organization-policy.template.json`（73 条）。

### D8 · 行动项/项目/计划跨重启原子落盘、direct-provider-bypass 清零与发送快捷键消费

- 为 `action-items.ts`、`matter-projects.ts`、`plans.ts` 接入 `$SAGE_ROOT/matters/*.json` 原子落盘；将 `workspace/adopt`、`workspace/mutate`、`attachments/pick` 转入 `PROTECTED_ADMISSION_PATHS`（`direct-provider-bypass` 8→0，合规受保护准入路由达 30 条，授权表 57 条 / Note 79 条 / trial 模板 75 条）；在 Composer 消费设置页发送消息快捷键（`Enter` vs `⌘ Enter`）。

### D9 · 协作页状态流转、更正回执可视与 prepare 路由受保护准入收口

- 在 `collaboration-page.tsx` 接通项目、Issue、讨论状态流转（`project-move` / `issue-move` / `discussion-move`），在 `matter-governance.tsx` 展示需求更正回执；在 `ACTION_AUTHORITY_TABLE` 注册 `edit-drafts.prepare-writeback` 与 `actions.prepare`（59 条表内 + 2 条表外 + 19 条读取 = 80 条，trial 模板 77 条），使合规受保护准入路由达 32 条。

### D10 · 需求更正受保护派发与落盘、事项分组跨重启落盘及插件引用选择携带

- 在 `composition.ts` 的 `submitCorrection` 接入 `admitSessionCorePrecheck` 并在 `main/index.ts` 以 `trustedDefaultWorkspaceRoot` 派生工作区根路径；在 `governance.ts` 与 `matter-governance.tsx` 接通需求更正提交表单；将 `action-items.ts` 的 `corrections` 与 `matter-groups.ts` 的分组/轨迹一并纳入 `$SAGE_ROOT/matters/*.json` 原子落盘；在 `composer-context-extras.tsx` 与 `page.tsx` 接通插件引用选择芯片（`ComposerPluginChip`）。

### D11 · 问题反馈路由（POST /.sage/feedback）与常规设置开关端到端消费

- 在 `governance.ts` 新增 `submitDesktopFeedback` 与 `verifyDesktopFeedback`，打通 `session-view.tsx` 回复菜单「反馈此回复」/「核对反馈回执」与 `observed-pages.tsx` 知识中心「问题反馈」；在 `settings-view.tsx` 导出 `readGeneralToggle`，在 `DesktopSessionView` 与 `TurnProcessFooter` 实时消费「提示建议」、「折叠回复过程」与「默认展开工具调用」开关。

### D12 · 事项归档与消息编辑版本跨重启落盘、搜索命中跳转与 page.tsx 模块化拆解

- 为 `matter-admin.ts` 与 `session-edits.ts` 接入 `$SAGE_ROOT/matters/admin.json` 与 `$SAGE_ROOT/sessions/edits.json` 原子落盘；在 `session.ts` 与 `session-view.tsx` 回显已保存的消息编辑版本；将 `ExtensionsPage`、`MonitorPage`、`SearchPage` 抽离至 `monitor-and-search-pages.tsx`（`page.tsx` 压降 550 行至 2242 行）并接通搜索事项命中点击跳转。

### D13 · 产出物/修改稿/引用选择/反馈跨重启落盘、首页继续事项直达与 workspace-and-matter-pages.tsx 抽离

- 为 `artifacts.ts`、`edit-drafts.ts`、`input-selections.ts` 与 `feedback.ts` 接入跨重启原子落盘；在 `HomeContent` 增加「继续已有事项」一键恢复；在 `settings-view.tsx` 与 `session-view.tsx` 补齐常规开关跨刷新保持与完整消费；将 `WorkspacePage` / `MatterSection` / `DraftSection` 抽离至 `workspace-and-matter-pages.tsx`（`page.tsx` 压降至 1473 行）。

### D14 · 4 条会话/产物 local-preference 路由转正受保护准入与 session-rail-sections.tsx 抽离

- 注册 `session.selections.{select,clear}`、`artifact.{close,fullscreen}`、`artifact.window.{open,close}` 共 6 个 operation（授权表 65 条、Note 86 条、trial 模板 83 条），将 4 条 `local-preference` 路由升级为 `protected-effect-admission-unavailable-first`（合规受保护路由达 36 条）；将 `TerminalSection` / `SideChatsSection` / `SessionArchiveSection` 抽离至 `session-rail-sections.tsx`（`session-view.tsx` 压降至 1179 行）。

### D15 · 清零 partial 路由、转正 /.sage/feedback 受保护准入与打通从回复分支派生侧聊

- 注册 `preferences.save`、`feedback.submit`、`feedback.verify`（授权表 68 条、Note 89 条、trial 模板 86 条），将 `/.sage/preferences` 与 `/.sage/feedback` 转正为 `protected-effect-admission-unavailable-first`（全矩阵 `partial` 路由清零，合规受保护路由达 38 条，全矩阵 `compliant` 64/69）；在 `session-view.tsx` 将「从回复分支」接入 `createDesktopSideChat`，并在 `workspace-and-matter-pages.tsx` 新增「进入当前事项会话」快捷跳转。

### D16 · 工作区无闪烁刷新、文件引用落盘、回合收口加固与扩展/专家 Preset 地基

- 将 `WorkspacePage` 与 `MatterSection` 写操作后刷新改为 `refreshNow ?? retry`；为 `workspace-files.ts` 的 `createFileReferences` 接入 `$SAGE_ROOT/matters/file-references.json` 落盘；加固 `session-turn-close.ts` 对工具调用/chunk 回复与早期失败回合的收口；打通 `extensions.ts` 四分类读取与 `experts.tsx` 53 位专家 Preset 技能包展示。

### D17 · Composer 专家身份芯片与扩展四分类原子写盘

- 在 `composer-context-extras.tsx` 与 `page.tsx` 接通 `ComposerExpertChip` 及专家核心技能自动携带；在 `extensions.ts` 新增 `writeExtensionsCategoryLayer` 四分类原子写盘，并在 `mcp-form.tsx` 支持 `mcpServers` JSON 批量解析。

### D18 · 技能选择触发全链路贯通、修改稿回写/计划步骤执行接通与 UNSUPPORTED_PATHS 清零

- 在 `input-selections.ts` 与 `main/index.ts` 合并本地扩展技能与 53 位专家技能池；为 `createEditDrafts` 与 `createPlans` 注入 `executeWriteback` 与 `executeStep`；注册 `edit-drafts.writeback` 将 `UNSUPPORTED_PATHS` 清零（授权表 69 条、Note 90 条、trial 模板 87 条、全矩阵 `compliant` 65/69）；打通扩展市场获取、专家单技能芯片调用与自动化草稿带入会话。


- **D32（2026-11-02，Qoder llms.txt 二阶淘金升级：QoderWake 数字员工工作实录、多专家跨境接力与 Outcome 验收标准库 + Wave 14 代码零漂移对齐）**：基于 QoderWake 25 篇数字员工文档、Cloud Agents Outcome 9 篇验收文档与前三轮会话（D1～D31）深度复盘，升级 `docs/product/product-manual-sage-user-guide-and-closure-roadmap-stable.md` 第九部与第十部，并补齐 `composer-context-extras.tsx` 第 4 个核算输入框 `aria-label="核算头程运费CNY"` 与 `page.tsx` 的 `/compliance` 斜杠指令展开。


- **D33（2026-11-02，Wave 15 全量里程碑 DMG 重签打包、DMG-06 四阶段真机验收与内核退出态进程识别加固）**：完成包含 `D26～D32` 全部里程碑的 `packaging-sage/release/Sage-0.1.0-internal-arm64.dmg` 重签打包与 DMG-06 四阶段真机验收（`passed: true`），并在 `packaging-sage/scripts/accept-dmg.mjs` 中将 macOS 内核 `E`（`?Es`）退出态归入 `defunct`。


- **D34（2026-11-02，Wave 16～18 多专家跨境接力编排器、Outcome 5 类确定性交付验收表与一键提示词结构化优化闭环）**：落地 `CROSS_BORDER_RELAY_STORIES`（`/relay`）、`evaluateMatterOutcomeRubric`（`/outcome`）与 `optimizeCrossBorderPrompt`（`/optimize`）。


- **D35（2026-11-02，Wave 19 工作区规则文件自动探测与四层跨境红线注入闭环）**：落地 `filterWorkspaceRuleCandidates`、`buildWorkspaceRulesGuardrailBlock` 与 `/rules` 工作区规则探测注入闭环。


- **D36（2026-11-02，Qoder llms.txt 三阶分层分块淘金升级：五层十四块 56 项机制 L0 台账、前四轮会话方法论复盘与 Wave 20～24 体系化执行计划）**：完成十二部曲零返工用户手册升级（5 层 14 块 56 项机制台账 + 四轮会话复盘 + Wave 20～24 执行计划）。


- **D37（2026-11-02，打包门 A 真机验收与 Wave 21 Better Harness 五维自检、Spec-Driven 规格契约、工作实录 04～06 及 12 条斜杠命令注册表闭环）**：完成打包门 A（`efc4d565...`）与 Wave 21（`/harness`、`/spec`、`/relay 1~6`、`/help` 12 条斜杠命令注册表）。


- **D38（2026-11-02，Wave 22 知识库 Notebook 0600 磁盘持久化、Ultra Review 三视角跨境互审与 Dreams 记忆整合知识卡提炼闭环）**：落地 `appendKnowledgeEntry`、`evaluateUltraReviewTriad`（`/review`）与 `distillCrossBorderMemoryDream`（`/dream`）。


- **D39（2026-11-02，Wave 23 + Wave 24 收官：Goal 目标驱动收敛、Loop 错峰定时巡检、WakerFlow 七要素业务流编排与 Insights 六维效能审计看板闭环）**：落地 `/goal`、`/loop`、`/flow`、`/insights` 与 18 条统一斜杠命令注册表。


- **D40（2026-11-02，Wave 25～27 知识库笔记直连 0600 磁盘持久化、真实产物/计划步数联动 Outcome、修改稿合规红线预警与手册—代码双向对账守卫）**：清零 `sageKnowledgeNotes` 临时态，完成 Wave 25～27 全量收口。


- **D41（2026-11-02，Wave 28～30 斜杠命令实时补全浮层、回复引用追问/知识卡提炼、RepoWiki 卡片落盘与自动化错峰契约闭环）**：完成 Wave 28～30 全量交互收口。


- **D42（2026-11-02，Wave 31～33 根除 `sendWithSelections` 普通发送短路缺陷、计划步骤算子联动与工具结果表一键转持久资产闭环）**：移除 `main/index.ts` 普通发送短路，完成 Wave 31～33 根因收口。


- **D43（2026-11-02，Wave 34～36 终结 `session-turn-close.ts` 跨回合扫描误杀致 attempt 永久锁死 matter 的三次复发根因 & 清零 `observed-pages.tsx` 全部 `window.name`）**：修复 `hasMatchingTurn` 在 `turnOpen === true` 后的前序回合跳过逻辑，并清零 `observed-pages.tsx` 的 `window.name`。


- **D44（2026-11-02，Wave 37～40 萃取蒸馏 Magpie 核心能力：中转站多模型批量纳入、`magpie://import` 导入、跨中转站智能路由池、三档分流快切与出站密钥脱敏闭环）**：新增 `relay-hub-engine.ts` 并完成设置页、会话选择器与主进程脱敏重构。


- **D45（2026-11-03，Wave 41～43 会话故障一键恢复指令、Magpie 本地用量与缓存账本 `/usage` 及中转站 `magpie://import` 导出闭环）**：落地失败回合指令恢复、`estimateSessionUsageLedger`（`/usage`）与 `buildMagpieExportLink`。


- **D46（2026-11-03，Wave 44～46 第一屏国内外中转站 7 大预设直通栏、中转站单模型逐项设为默认与 `/model` 跨站路由矩阵 20 指令收口）**：完成第一屏 7 大预设直通、逐模型设默认与 `/model` 路由诊断矩阵。


- **D47（2026-11-03，Wave 47～50 发布前自我革命闭环：Truth Gate 负向控制、`commerce-session-bridge.ts` 高内聚解耦与工具表 `0600` 跨重启落盘、状态权威对齐与交互收口）**：完成 Wave 47～50 全量收口与第 25 条行为级守卫。


- **D48（2026-11-03，Wave 51～54 增量自我革命闭环：拔除自评作弊 fallback、唤醒知识库 `notebook.json` 卡片正文注入、斩断 `host/composition` 跨进程耦合与 `desktop-bundle.js` 瘦身 60%）**：完成 Wave 51～54 全量增量收口。


- **D49（2026-11-03，Wave 55～58 发布倒计时深度审计闭环：修复会话控制 6 操作修订策略死锁、黄金路径双表触发、缺参示例基准标注、53/53 专家技能包对齐与数据根 `0700` 启动自愈）**：完成 Wave 55～58 全量发布前闭环。


- **D50（2026-11-03，Wave 59～61 孤儿 `dispatchUnknown` Attempt 自愈、预检路由 `matterRef` 强绑定、桌面交互收口与 CI 门禁可复现加固）**：完成 Wave 59～61 全量收口。


- **D51（2026-11-03，Wave 62～64 打包输入印章防伪、全仓 32 处未使用声明清零并启用 `noUnusedLocals: true`、全部 JSON Store `.corrupt` 备份与跨境算子 Golden Eval 基准集闭环）**：完成 Wave 62～64 全量收口。


- **D52（2026-11-03，Wave 65～68 斩断前端运行期环依赖、Listing v1.1 修改稿前置合规净化闸门、技能/插件超限回滚与带 `input-build-stamp.json` 的最新 `Sage.app` 装配）**：完成 Wave 65～68 全量收口。

- **D53（2026-11-03，Wave 69～72 飞书收官播报、消除 main->desktop 逆向依赖、抽离 session-window-bag.ts、中转站误删一键撤销恢复与终版 DMG-06 四阶段真机终验）**：完成 Wave 69～72 全部 42 项发布前深度审计问题闭环。

- **D54（2026-11-03，Wave 73～76 证据诚实性负向控制、Listing v1.1 主进程写回硬闸门与返工归因账本、常规设置权威值 Hydrate 与 LiteLLM 风格中转站 429/5xx 熔断冷却选路）**：完成 Wave 73～76 全量收口（`paper-tiger-census` 36/36 passed）。

- **D55（2026-11-03，Wave 77～80 会话错误边沿驱动中转站熔断冷却、Listing v1.1 写回拒绝确认卡清理与四步引导、返工归因账本实况接入 `/insights` 及 `sage-manual-storage-claims` 门禁 40/40 整数收官）**：完成 Wave 77～80 全量收口（`paper-tiger-census` 40/40 passed）。

- **D56（2026-11-03，Wave 81～84 复合有效上下文 `resolveEffectiveContext + contextHash`、QMind 知识卡片 `sourceRef` 引用链溯源、WakerFlow `ownerExpertIds` 交接契约与 44/44 守卫收官）**：完成 Wave 81～84 全量收口（`paper-tiger-census` 44/44 passed）。

- **D57（2026-11-03，Wave 85～88 落地 `qoder-domain-stores.ts` 打通 Qoder 说明书 10 大独立 `$SAGE_ROOT` 领域账本、零内容操作审计 `audit-log.jsonl`、口径化度量 `metrics.json` 与 48/48 守卫收官）**：完成 Wave 85～88 全量收口（`paper-tiger-census` 48/48 passed）。

- **D58（2026-11-03，Wave 89～94 真机 Electron + 真实 Magpie 大模型路由 20 步全界面实操采证、原地根治 `BUG-LIVE-01 / BUG-LIVE-02`、双格式图文操作手册落盘、飞书 Bitable 缺陷与验收台账同步及 50/50 整数大满贯收官）**：完成 Wave 89～94 全量收口（`paper-tiger-census` 50/50 passed，详见 [全界面图文实战操作手册](../../../product/product-manual-sage-visual-operation-guide-stable.md)）。

- **D59（2026-11-03，Wave 95～100 Impeccable 五维 UI/UX 全面重构：清零全站 62 处彩色 Emoji、根治卡片容器宽度锁死与跨容器漂移 `BUG-UI-01`、建立 36px 统一工具栏/搜索框/Segmented 筛选槽基线 `BUG-UI-02`、生成 `arch-diagram` 架构全景图与 52/52 守卫收官）**：完成 Wave 95～100 全量收口（`paper-tiger-census` 52/52 passed，架构全景图 spec 见 [sage-ui-ux-overhaul-panorama.spec.json](../../../architecture/sage-ui-ux-overhaul-panorama.spec.json)）。

- **D60（2026-11-03，Wave 101～106 逐张真机截图肉眼审查、原地根治 `BUG-LIVE-03 ~ BUG-LIVE-14`、工具结果双列卡片网格与右侧边栏同屏对齐、全页面真实业务数据填充采证及 54/54 守卫收官）**：完成 Wave 101～106 全量收口（`paper-tiger-census` 54/54 passed）。

## Alternatives considered

- **保留环境变量要求，改为在 `assemble.sh` 里把 `SAGE_TRIAL_MODE`/`SAGE_TRIAL_BUILD` 写进 `Info.plist` 的 `LSEnvironment`。** 未采纳：`LSEnvironment` 只在 LaunchServices 启动时注入，直接执行二进制时不存在，验收脚本走的是直接执行，会得到与双击不同的行为；而且它绕开代码判定，把「谁能授予试用」分散到打包脚本里。授予判据留在代码里、数据来自签名产物，只有一处。
- **保留环境变量要求，改为在生产路径供给 `organization-policy.json`。** 未采纳作为本轮改动：仓库里没有任何生产写该文件的代码，新增供给流程需要 IdP 与策略来源的契约，属于公开上线门槛级别的独立立项，不是本轮可验证的最小改动。
- **放开 trial 模板缺失的 9 条 grant。** 首轮实施时补入后回退——`docs/notes/implemented/architecture/2026-10-18-trial-identity-and-policy-seam.md` 记录「用户在本会话显式选定『最小集』」并逐条列出未授予项，`test/trial-mode.spec.ts` 把它固化为断言，属 owner 决策。**随后 user 于 2026-10-31 明确授权「放开这 9 条」**，故本轮实施：模板 52→61 条，字段逐条对齐 `action-authority-table.ts`。`start-attempt` 仍不授予（`actionScope` 为 `shopify.orders.read`、`effectClass` 为 `external-read`，legacy 夹具动作）。
- **把 `start-attempt` 一并补进 trial 模板。** 未采纳：它的 `actionScope` 是 `shopify.orders.read`、`effectClass` 是 `external-read`，是 legacy 夹具动作，不属于试用闭环。

## Consequences

- 双击出货件即进入试用模式：`auth.signed-in`、`modelConfig.writable=true`、`knowledge`/`collaboration`/`matterLinks` 均为 `read`。实测证据见下。
- **生产边界比改动前更强。** 声明写在 `sage-build.json` 内，落在 codesign 覆盖范围内，是真正的产物属性；改动前环境变量在授予，任何人都能用两个变量把生产包变成试用实例。改动后编译产物实测：生产包 + 无 env → `off`；生产包 + env 强塞 → `refused`；元数据读不到 → `refused`；试用包 + 无 env → `active`。
- 风险与后续：`product.json` 的 `trialBuild` 现在是唯一的授予开关。出正式生产包时必须为 `false`。`packaging-sage/scripts/lib.mjs` 的注释已声明该标记是显式开关、不由 `distribution` 推导，因此本轮不新增「标记与 distribution 自洽」的门禁——那是未请求的改动；需要时单独立项。
- 依据本轮审计，`179/179 Host` 与「零阻塞」两个对外读数不成立：`hostIntegration` 真实为 verified 37 / N-A 142，37 份证据全部 `provesCurrentHead=false`。本轮不修改台账，只记录该事实。

## 验证

- `npx tsc --noEmit` → exit 0。
- `node scripts/test.mjs run test/trial-mode.spec.ts` → 59 passed。
- `node scripts/test.mjs run test/product-app/desktop-page.spec.tsx` → 72 passed（含新增的「有事项后仍能新建」回归）。
- `node scripts/test.mjs run`（全量）→ 284 files / 3088 passed / 1 skipped。
- `pnpm run gate`（scope=sage, mode=quick）→ 51/51 通过，exit 0。
- 打包产物验证：把新 `lib/main/trial-mode.js` 装入 `staging/Sage.app` 副本，零 `SAGE_*` 变量启动，日志出现 `trial mode active (trial-build)`，数据根生成 `trial-organization-policy.json` 与 `trial-root.json`，CDP 读到 `auth: signed-in / 本地操作员（试用）`，UI 顶部显示「已登录」。

## 未覆盖

- 真实模型回合未在本轮跑通：环境无 `DEEPSEEK_API_KEY`。发送按钮当前显示「发送尚未接通」，其前置是 active matter context 与默认 workspace link，与试用身份无关。
- 未重新出 DMG。`staging` 的 `sage-build.json` 仍记录旧 commit，本轮改动未提交，重新打包会留下 `worktreeClean:false` 的记录。
- 未逐条复核其余 227 行台账，只依据本轮审计的抽样与统计。

### D19 (2026-11-01 Wave 4)
- Generated 202 `SKILL_SOP_BRIEFS` and 5 `BUILTIN_SITE_TEMPLATES` in `expert-skill-bundles.ts` and wired skill SOP injection + template catalog in `main/index.ts`.
- Wired `writebackDesktopEditDraft` UI button in `edit-drafts-view.tsx` and `executeDesktopPlanStep` UI button in `monitor-and-search-pages.tsx`.
- Wired template selection in `SiteTemplatesPanel`, workspace file snippet insertion in `ContextMenu`, and `window.name` cross-navigation persistence for market extensions and local automations.

### D20 (2026-11-01 Wave 5)
- Registered `plan.execute-step` in `ACTION_AUTHORITY_TABLE` (70 in-table ops, 91 Note grants, 88 trial template grants) and cleared `unsupportedOperations` on `/.sage/plans` so `MIXED_POLICY` is empty.
- Unified `window.name` session state container (`readSessionWindowBag`/`writeSessionWindowBag`), expanded queue preview cap to 16 KiB, cached `draftId` in `new-matter.tsx`, and preserved existing entries in `writeExtensionsCategoryLayer`.
- Wired expert preset/plugin/custom-skill prompt injection, search hit matter selection, knowledge base directory creation + session carry-in, and SitesPage template cards.

### D21 (2026-11-01 Wave 6)
- Added `test/paper-tiger-census.spec.ts` using TypeScript AST to enforce four-stage closure invariants across all 20 desktop TSX files.
- Wired `sage-persist:` disk persistence for extensions, Repo Wiki summaries (`$SAGE_ROOT/knowledge/repowiki/`), and global rules/memory (`$SAGE_ROOT/settings/rules-memory.json`) in `main/index.ts`, preserved generated Repo Wiki entries in `composition.ts`, counted real files in `knowledge-store.ts`, and wired session search hit click + global shortcuts (`⌘K` / `⌘,`).

### D22 (2026-11-01 Wave 7)
- Removed `sage-persist:` overloading on `/.sage/feedback`, fixed inline `#` stripping and empty-id validation in `extensions.ts`, ordered `mkdirSync` before index write in `knowledge-store.ts`, and fixed the slice end anchor in `test/settings-leaves.spec.ts`.
- Wired `unlink` and `clear-default` in `postDesktopMatterLink` and `workspace-and-matter-pages.tsx`, added `unset` to `/.sage/credentials` in `route-authority-matrix.json`, removed dead read exports from `governance.ts`, wired tool-result external links + locked draft status + `projects.trail`, and expanded `test/paper-tiger-census.spec.ts`.

### D23 (2026-11-01 Wave 8)
- Fixed 4 compiled seam breaks: added `requestId` to `SessionEditVersionView` / `versionViewOf`, accepted `result.ok === true` in `session-controls.ts`, accepted `result.state === "batch"` in `matter-admin-actions.ts`, and matched expert `presetId` case-insensitively in `main/index.ts`.
- Unblocked multi-matter workspace linking and matter switching while a matter is active, keyed governance/edit-draft panels by `matterRef`, hydrated/cleared Composer chips from `inputSelections.selected`, let server attachment state override local optimistic rows, and added terminal `persist()` calls in `edit-drafts.ts` and `session-edits.ts`.

### D24 (2026-11-01 Wave 9)
- Fixed `postDesktopMatterLink` clear-default body (`workspaceRef === null` omitted), forwarded real `requestId` in `sideChats.sendToMain`, and tightened `session-transport`, `attachments`, `matter-selection`, and `artifacts` classifiers.
- Made `session-edits.status()` a pure read (no LRU eviction on read), backed up corrupt JSON in `loadPersistedArray`, added `inFlight` locks to `approvals`/`clarifications`, decoupled `submitCorrection`/`executeStep` from `sendWithSelections`, scoped `plans`/`actionItems` readout by active matter, and added the 6th real seam test in `test/paper-tiger-census.spec.ts`.

### D25 (2026-11-01 Wave 10)
- Fixed Gen-5 functional foundation breaks: `followLive` in `session-channel.ts` now reads `frame.frame.chunk` (`text-delta`) and resets `lastChunkIndex` on `start` frames; `attachments.ts` normalizes `sha256:` digest prefixes and aborts on commit failure while `host/attachment-uploads.ts` marks 0-byte uploads `ended: true`.
- Preserved `BridgeCallError` codes in `workspace-mutations.ts` and `workspace-adoption.ts`, allowed independent optional `offset`/`count` in `session/terminal-read`, advanced `artifactEdgeSeen` only on successful `observe`, carried `bytes` across `run-logs` for rotation detection, and added the 7th foundation seam test in `test/paper-tiger-census.spec.ts`.

### D26 (2026-11-01 Milestone 1 + Milestone 2)
- Added `overseas-commerce-engine.ts` with deterministic calculators (`computeCrossBorderMargin`, `computeVolumetricShipping`, `scanListingCompliance`, `generateTieredQuotationCsv`), `evaluateCommercePromptTools`, and `BUILTIN_MCP_TOOL_SCHEMAS`.
- Wired automatic deterministic calculation + `toolResults` table projection and MCP tool schema injection in `main/index.ts`, and added the commerce calculator toolbar and MCP tool badges in `composer-context-extras.tsx`, `mcp-form.tsx`, and `monitor-and-search-pages.tsx`.

### D27 (2026-11-01 Milestone 3)
- Added `deriveExpertDeliverableWorkflow` in `overseas-commerce-engine.ts` covering all 53 experts across 8 cross-border domain groups with 3-step executable plans and `.md`/`.csv` deliverable templates.
- Wired one-click plan creation (`createDesktopPlan`) and deliverable template prefill in `experts.tsx`, `composer-context-extras.tsx` (`ComposerExpertChip`), and `page.tsx`, and added the 9th test in `test/paper-tiger-census.spec.ts`.

### D28 (2026-11-02 Wave 11)
- Upgraded `evaluateCommercePromptTools` to require real numeric inputs or explicit compliance hits (53/53 expert default prompts produce 0 false-positive tables) and bound `commerceToolResultsByMatter` updates to `accepted`/`deferred` sends.
- Enforced active-matter ownership on `actionItemUpdate`/`Start`/`Complete` and `plans.lastStepRun`, auto-refreshed viewed side-chat messages on send, added session carry-in on `CollaborationPage`, added local extension removal in `ExtensionsPage`, and fixed credential notice honesty in `settings-models-pane.tsx`.

### D29 (2026-11-02 Wave 12)
- Rendered all selected skills and plugins from `inputSelections.selected` in `page.tsx`, parameterized the Composer commerce calculator buttons using `draftText` in `composer-context-extras.tsx`, added one-click CSV copy on tool-result tables in `session-view.tsx`, and parsed/rendered `plans.lastStepRun` in `session.ts` and `monitor-and-search-pages.tsx`.

### D30 (2026-11-02 Wave 13)
- Fixed pre-release UI layout & responsive adaptation in `styles.ts`: pinned `.home-page` to `height: 100%`, aligned `.home-composer` width under `.session-layout.preview-open`, bounded dialog/menu/template heights with `overflow-y: auto`, added container rules for `.tool-result-table-wrap`, `.run-log-panel`, `.archive-output`, and `:root[data-sage-density="compact"]`.
- Added Composer `textarea` auto-grow, system dark-mode `matchMedia` listener, narrow-viewport rail auto-collapse, smart bottom-scroll threshold, and reply-menu Escape/outside-click dismissal in `page.tsx` and `session-view.tsx`.

### D31 (2026-11-02 Sprint 1–3 Documentation-Driven Closure)
- Added mid-turn `追加到队列` button, `/margin`/`/shipping`/`/quote`/`/plan` slash-command expansion, `⌘N` shortcut, and `data-content-width`/`data-font-style` bindings in `page.tsx` + `styles.ts`.
- Added inline parameter inputs (`核算售价USD`, `核算采购价CNY`, `核算箱规CM`) in `composer-context-extras.tsx` and knowledge base note carry-in in `observed-pages.tsx`, guarded by the 12th test in `test/paper-tiger-census.spec.ts`.

- **Wave 107 ～ Wave 112（ADR-0429 D61）**：完成升级版 25 步 MECE 真机走查、PNG 像素非黑守卫（`probePngContent`）、`EffectiveContext` 用户气泡溯源芯片、设置中心第 25 页签「审计与账本」（10 大 Qoder 领域账本实时读回）与 `paper-tiger-census.spec.ts` 58/58 守卫收官。
- **Wave 113 ～ Wave 116（ADR-0429 D62）**：完成 6 大沉睡宝藏唤醒（`readoutDiagnostics`、`clearRelayCooldowns`、`domain/collaboration.ts` 5 函数）、4 处会话发送入口延迟 `commit(matterRef)` 统一收口、`readQoderDomainStoreCounts` `mtimeMs:size` 缓存、切除 `governance.ts` 死导出、25 张真机截图入库与 `paper-tiger-census.spec.ts` 62/62 守卫收官。
- **Wave 117 ～ Wave 120（ADR-0429 D63）**：完成「关于 Sage」真实诊断绑定、`/insights` 10 账本动态计数、`writeExtensionsCategoryLayer` 扩展落盘唤醒、`src/main/atomic-json-store.ts` 共享原子写下沉、第 52 项门禁 `sage-manual-storage-claims` 注册与 `paper-tiger-census.spec.ts` 66/66 守卫收官。
- **Wave 121 ～ Wave 124（ADR-0429 D64）**：完成 Markdown 代码块复制与宽表包裹、右侧栏产出物独立窗口一键联动、扩展市场插件/连接器分类过滤、`commerce-session-bridge.ts` 复用 `atomic-json-store.ts` 与 `paper-tiger-census.spec.ts` 70/70 守卫收官。
- **Wave 125 ～ Wave 128（ADR-0429 D65）**：完成二期架构治理（拆出 `overseas-commerce-catalogs.ts`、`desktop-context-menu.tsx`、`desktop-home-content.tsx`、`session-control-sections.tsx` 四大高内聚子模块，合计从三大主文件净削减 1,110+ 行）、`build-renderer.mjs` 旧壳增量缓存与 `LEGACY-01` 生产隔离守卫（`paper-tiger-census.spec.ts` 74/74 通过）。
- **Wave 129 ～ Wave 132（ADR-0429 D66）**：完成 `overseas-commerce-engine.ts`（757 行）、`workspace-and-matter-pages.tsx`（714 行）、`paper-tiger-census.spec.ts`（680 行）全部压降至 `< 800` 行巡检水位，拆出 `desktop-draft-section.tsx` 与 `desktop-sidebar-shell.tsx`，同步 `input-build-stamp.json` 并达成 `paper-tiger-census.spec.ts` 78/78 守卫收官。
- **Wave 133 ～ Wave 136（ADR-0429 D67）**：完成 `session-view.tsx`（720 行）、`settings-models-pane.tsx`（778 行）、`settings-view.tsx`（533 行）全部压降至 `< 800` 行巡检水位，拆出 `session-artifact-rail.tsx`、`settings-models-controls.tsx`、`settings-voice-and-shortcuts.tsx`，达成 `paper-tiger-census.spec.ts` 82/82 守卫收官。
- **Wave 137 ～ Wave 140（ADR-0429 D68）**：完成 `page.tsx`（566 行）、`client.ts`（719 行）、`styles.ts`（789 行）全部压降至 `< 800` 行，拆出 `desktop-composer.tsx`、`client-readout-parsers.ts`、`styles-overhaul.ts`，实现 `desktop/` 下零逻辑/样式文件超 800 行并达成 `paper-tiger-census.spec.ts` 86/86 守卫收官。
- **Wave 141 ～ Wave 144（ADR-0429 D69）**：完成 `expert-skill-bundles.ts` 拆分为 `skill-sop-catalog-a/b.ts`（实现 `desktop/` 下全部 46 个文件 100% 零例外 `< 800` 行）、`src/main/index.ts` 拆出 `main-collaboration-knowledge-wiring.ts` 压降至 1,683 行（`< 1,700` 行）、`reports/` 纳管入库与 `paper-tiger-census.spec.ts` 90/90 守卫收官。
- **Wave 145 ～ Wave 148（ADR-0429 D70）**：完成 `src/main/session-channel.ts` 拆出 `session-channel-fold.ts`（压降至 1,045 行）、`src/main/index.ts` 压降至 1,674 行、`test/paper-tiger-census.spec.ts` 拆出 `paper-tiger-waves-70-to-112.ts`（压降至 310 行）并达成 94/94 守卫收官。
