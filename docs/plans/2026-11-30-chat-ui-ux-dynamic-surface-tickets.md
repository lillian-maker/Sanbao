---
title: Sage Chat-UI / UX 与动态执行面全维度优化执行票据（Phase A / B / C）
doc_type: workflow
module: sage-shell
topic: chat-ui-ux-dynamic-surface-tickets
status: stable
created: 2026-11-30
updated: 2026-12-06
owner: self
source: human+ai
---

# Sage Chat-UI / UX 与动态执行面全维度优化执行票据

- 日期：2026-11-30
- 状态：stable（票据定义于 2026-11-30 签认；历史切片与 2026-12-05 增量按各票单独记录，不代表全局目标均已完成）。
- 决策：[ADR-0585](../adr/ADR-0585.md)（整合承接 [ADR-0546](../adr/ADR-0546.md) 与 [G-Design 拍板材料](../design-loop/2026-11-28-g-design-session-merge/README.md)）
- 规范面：[全维度规格](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md)（下文简称「规格 §x」）
- 方案面：[全维度优化方案](2026-11-30-chat-ui-ux-dynamic-surface-plan.md)
- 路径缩写：`S/` = `apps/sage-shell/src/product/app/desktop/session/`；`P/` = `apps/sage-shell/src/product/app/desktop/`；`M/` = `apps/sage-shell/src/main/`；`AS/` = `apps/sage-shell/src/appservice/`；`T/` = `apps/sage-shell/test/`。

---

## GUI-04 · 组件家族与页头切片

- **状态**：GUI-04-A、B1、B2 已签认并实施收口（2026-12-06）。GUI-04-C 审计完成；F02、F04 与 F07 全部修复。侧栏 S1 与 S2 已实施。分母、家族边界与首片范围由 [ADR-0621](../adr/ADR-0621.md) 记录；侧栏由 [ADR-0622](../adr/ADR-0622.md) 与 [ADR-0623](../adr/ADR-0623.md) 记录。实施与验收见[GUI-04-A 记录](../notes/implemented/surface/2026-12-06-gui-04-a-page-header.md)、[GUI-04-B1 记录](../notes/implemented/surface/2026-12-06-gui-04-b1-settings-dialogs.md)、[GUI-04-B2 记录](../notes/implemented/surface/2026-12-06-gui-04-b2-knowledge-automation-dialogs.md)、[GUI-04-C1 记录](../notes/implemented/surface/2026-12-06-gui-04-c1-local-token-limits.md)、[GUI-04-C2 记录](../notes/implemented/surface/2026-12-06-gui-04-c2-tablist-keyboard.md)、[GUI-04-C3 记录](../notes/implemented/surface/2026-12-06-gui-04-c3-form-attributes.md)、[GUI-04-C4 记录](../notes/implemented/surface/2026-12-06-gui-04-c4-never-read-states.md)、[侧栏 S1 记录](../notes/implemented/surface/2026-12-06-gui-04-s1-sidebar-dialog-contract.md)与[侧栏 S2 记录](../notes/implemented/surface/2026-12-06-gui-04-s2-sidebar-menus.md)；[C 审计](../notes/proposed/surface/2026-12-06-gui-04-c-audit.md)、[侧栏 S1 评估](../notes/proposed/surface/2026-12-06-gui-04-sidebar-dialogs-scope.md)与[侧栏 S2 评估](../notes/proposed/surface/2026-12-06-gui-04-s2-sidebar-menus-scope.md)保留审计与评估原文。
- **规范 / ADR**：[§3.2.10](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#3210-gui-04-组件家族与页头切片2026-12-06) / [ADR-0621](../adr/ADR-0621.md)。
- **范围**：首片 GUI-04-A 只做 F01。迁移专家团队、专家协作网络、编排视图、新建专家到共享 `PageHeader`。F08 归 GUI-04-B。F02/F04/F07 归 GUI-04-C。
- **触点**：`P/experts/expert-teams-page.tsx`、`P/experts/orchestration-page.tsx`、`P/experts/new-expert-wizard-page.tsx`；共享 `P/ui/page-header.tsx` 只读；现有 `T/product-app/desktop-expert-teams.spec.tsx`、`desktop-orchestration-breakpoints.spec.tsx`、`e2e06-08-09-10-ui.spec.tsx` 与 `e2e12-ui.spec.tsx`。不改 CSS、导航、`page.tsx`、形状、Chat 或设置 pane。
- **执行**：备份 → Red（4 页缺 `.sg-page-header`）→ 最小迁移 → 定向测试 → `pnpm run typecheck` → `pnpm run build` → 4 页面相关实窗 → 停止写入跑标准 `pnpm run gate`。
- **验收**：4 个顶层页面挂载 `.sg-page-header`。标题、副标题、返回动作与 `aria-label` 保持。内容宽度、导航、形状与业务回调不变。定向测试、构建与标准 gate 通过。实窗无横向溢出，返回动作可命中。
- **停止 / 回退**：需要改 `page.tsx`、导航、宽度、形状、Chat、设置 pane 或业务回调时停止。回退只恢复本片页头组件与测试；保留前序切片。

## GUI-03-B · 字体与形状准入

- **状态**：已签认；证据准备完成；用户决定先不引入字体。本片准入与证据收口。生产替换与作用域扩展未批准。Space Grotesk 与 Geist 通过 400/500/600 与真实加载；Atkinson Hyperlegible 仅 400；Atkinson Hyperlegible Next 通过但需家族签认。品牌/展示位几乎无拉丁文本。字体身份、作用域、六项证据门、预算规则与形状边界由 [ADR-0620](../adr/ADR-0620.md) 记录。[准入记录](../notes/proposed/surface/2026-12-06-gui-03-b-font-shape-admission.md#证据准备结果2026-12-06)维护证据与推荐。
- **规范 / ADR**：[§3.2.9](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#329-gui-03-b-字体与形状准入2026-12-06) / [ADR-0620](../adr/ADR-0620.md)。
- **触点**：`src/product/fonts.ts`、`scripts/fonts/font-assets.mjs`、`assets/fonts/`、`T/desktop-entry.spec.ts`；形状审计只读 `P/styles*.ts`、`theme-tokens.ts`、`T/product-app/desktop-design-scale.spec.ts` 与 `T/theme-tokens.spec.ts`。未签认前不改生产字体、形状、导航、页面、IPC、MCP、基座与门禁豁免。
- **执行**：签认 → 证据准备（上游 OFL 发布、许可、字重、子集、离线 sealed 资产、实测字节、真实加载）→ 逐字体门 → 独立生产替换签认。形状只在有直接组件节点时另立切片。共享文件与构建保持串行。
- **验收**：字体身份表与作用域明确；六项证据与预算实测齐全；形状 §3.3 语义表保持；矩阵几何未进入组件；未新增字体文件、未批量改圆角、未提高预算。
- **停止 / 回退**：缺许可、字重、中文回退、子集、离线加载或字节证据时停止。需要把矩阵几何当组件规格、批量替换字面圆角或提高预算时停止。回退只恢复本片证据与记录；保留当前交付字体与全部形状现值。

## GUI-03-C · 默认密度与旧偏好兼容

- **状态**：已签认并实施收口（2026-12-06）。请求态模型与初始映射表由 [ADR-0619](../adr/ADR-0619.md) 记录。实施与验收见[唯一记录](../notes/implemented/surface/2026-12-06-gui-03-c-density-follow.md)；[准入记录](../notes/proposed/surface/2026-12-06-gui-03-c-density-admission.md)保留提案。
- **规范 / ADR**：[§3.2.8](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#328-gui-03-c-默认密度与旧偏好兼容2026-12-06) / [ADR-0619](../adr/ADR-0619.md)。
- **触点**：`AS/contracts.ts` 的请求类型、默认值与严格校验；`M/settings/preferences.ts` 的读写与回退；`M/app-service.ts` 的 bootstrap 有效密度与偏好 DTO 校验；`P/settings/device-preferences.ts` 的请求解析与 root 有效值投影；`P/settings/settings-view.tsx` 的第三选项与预览。测试沿用 `T/preferences.spec.ts`、`T/density-follow.spec.ts`、`T/device-preferences-routes.spec.ts`、`T/desktop-device-preferences.spec.ts`、`T/bootstrap-routes.spec.ts`、`T/product-app/desktop-settings-view.spec.tsx`、`T/product-app/desktop-page.spec.tsx` 与 `T/theme-tokens.spec.ts`。不改 `theme-tokens.ts` 的密度 token 值、页面、导航、IPC、MCP、基座与门禁豁免。
- **执行**：备份 → Red（模型、旧记录、root、bootstrap、UI）→ 最小实现 → 定向测试 → `pnpm run typecheck` → `pnpm run build` → 设置实窗与真实 200% 缩放 → 停止写入后跑标准 `pnpm run gate`。
- **必验 fixture**：无记录；旧 v2 `comfortable`；旧 v2 `compact`；旧版本不可读记录；仅改 `style`；保存其他偏好；显式覆盖后切换 `style`；恢复跟随；非法 `density`；存储拒绝；降级回退（`follow`→`comfortable`，其他八项保留）。
- **验收**：请求值与有效值分开。root 与 bootstrap 只出现两值。`follow` 不出现在 `data-sage-density` 或 bootstrap。旧显式选择不被 `style` 切换覆盖。导航几何与两档 token 含义不变。标准 gate 退出码为 0。
- **停止 / 回退**：需要猜测映射、迁移旧记录、变更存储版本、新增 IPC/DTO 字段或重写导航时停止。回退只恢复本片枚举、resolver、投影、UI 与测试。保留用户记录和前序切片。

## GUI-03-A2 · 获准颜色的限定用途接线

- **状态**：角色用途与缺失状态规则已获用户签认；限定颜色接线、专项回归与标准gate通过，本片工程验收已收口。唯一验收记录见[Note](../notes/implemented/surface/2026-12-05-theme-a2-scoped-paints.md)。30项延期颜色、字体、密度与头像不在完成范围，不代表完整风格完成。
- **规范 / ADR**：[§3.2.7](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#327-gui-03-a2-获准颜色的限定用途接线2026-12-05) / [ADR-0618](../adr/ADR-0618.md)。
- **触点**：`src/product/theme-paints.ts`、`theme-tokens.ts`、`P/styles.ts`、`P/styles-shell.ts`、`P/styles-ui.ts`、`P/styles-overhaul.ts`、设置/首启示意；主题fixture与既有测试。
- **执行**：来源/兼容Red→14来源角色限定接线→最终级联与缺状态旧配对→CSS媒体/旧dark矩阵→真实设置/首启与200%缩放→Chat/侧聊外围→构建与标准gate。
- **保留**：30项未确认消费者不接线；未批准旧角色、偏好、字体、形状、密度、头像、导航结构、page.tsx、MCP和IPC保持。预算不变。
- **验收**：独立来源与140项值一致；未批准35角色快照按变更范围精确核对；搜索状态与首页真实层级不被通用样式覆盖；标准gate通过前不关闭票据。
- **停止**：对比度新失败、角色范围不清或受保护文件漂移时先定位，不补色、不放宽断言、不扩大allowlist。
- **回退**：仅恢复本片token、消费者与测试；保留前序成果、用户偏好和原始来源。回退不删除stash或其他会话文件。

## GUI-03-A2-PRE · 主题与资源准入分析

- **状态**：A2-PRE逐项分析与文档校验已完成。该历史分析保留未批准快照；后续A2批准与接线由上方独立票承接。字体、密度、头像质量及投递仍独立准入。本片证据与结果见[唯一记录](../notes/implemented/surface/2026-12-05-ui-next-admission.md)。
- **规范 / ADR**：[§3.2.6](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#326-gui-03-a2-pre-准入分析2026-12-05) / [ADR-0617](../adr/ADR-0617.md)。
- **执行方式**：沿用本任务直接执行选项；单writer，不建看板或worktree。一个独立分析切片；等待外部设计与画质的实施子片分开排队。
- **触点**：现有plan/spec/tickets与四份全局草案，正式Note/ADR/索引及生成账本；准入JSON位于既有drafts目录。临时分析和校验脚本只进tmp。
- **输入**：原始主题提取JSON、现行token与消费者、正式实施记录、头像manifest/编码记录及预算产物。源码只读，不把相邻克隆作为生产依赖。
- **执行**：冻结工作树/输入/index → 正式边界落盘 → 来源集合逐项登记 → token反向缺口 → 候选/语义冲突/真实链分列 → 草案状态纠偏 → 数据/链接/保护哈希校验。
- **验收**：170来源角色、35反向角色集合精确；全部候选未批准；原始输入、产品/测试/资产、index与HEAD不变；元信息、链接与锚点通过。字面消费匹配不称运行覆盖。
- **停止**：需要选新值、字体、密度、画质或投递模式时列为待决；不自动跨入A2/B/C/TEC产品实施。对端或受保护文件漂移阻塞，不扩大allowlist。
- **回退**：仅恢复本片记录与分析产物；保留前序工作树、stash、备份和全部用户偏好。
- **后继**：A2用途/状态裁决→A2批准子集接线→C/B按准入就绪度串行→GUI-04及完整GUI-06/07；TEC-04编码→05投递→06闭包独立推进。125原稿和真实宿主/安装分别保持阻塞边界。

## GUI-03-A1 · 当前主题解析与预览同源

- **状态**：用户已授权实施并签认对应风格预览；核心实现、定向测试、构建、受控实窗与标准gate通过，本片工程验收已收口。完整计数与未验范围见[实施记录](../notes/implemented/surface/2026-12-05-theme-a1-single-source.md)。不代表新Figma角色、字体、密度或头像已完成。
- **规范 / ADR**：[§3.2.5](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#325-gui-03-a1-当前主题同源2026-12-05) / [ADR-0616](../adr/ADR-0616.md)。
- **触点**：`src/product/theme-tokens.ts`、`P/settings/settings-view.tsx`、`P/settings/onboarding-page.tsx`；既有主题与设置/首启测试。必要示意样式只局部作用，不改正式主题变量。
- **执行**：当前CSS全角色矩阵 → resolver与预览Red → 同源化 → 5×2/旧dark/system/unknown回归 → 保存取消拒绝与首启回归 → 构建实窗与标准gate。
- **保留**：实际根主题、字体、形状、密度、头像、侧栏结构、IPC、偏好格式与保存时机；MCP三项交接修复与对端page.tsx不动。
- **停止**：需要新色值、对比度视觉修复、默认密度或新资源时转A2/B/C/TEC，不扩大A1；对比度断言失败必须保留真实失败证据。
- **回退**：只恢复本片resolver、预览及测试；不清用户记录，不撤销已完成Chat/预览/侧聊成果。
- **后续**：A2逐角色来源与用途准入；字体/形状/密度独立签认；头像锁源编码后画质签认，再验共同预算与安装闭包。125原稿缺源继续阻塞。

## GUI-06-B · 回底控件遮挡复现与修复

- **状态**：最小修复、定向测试、受控实窗及标准gate通过，本片已收口。[实施记录](../notes/implemented/surface/2026-12-05-chat-followup-return-control-settling.md)维护完整计数与限制。
- **前置 / 规范**：[§3.2.4](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#324-gui-06-b-回底控件与-gui-07-s-交接证据2026-12-05) / [ADR-0615](../adr/ADR-0615.md)。PREVIEW-01-F专项与后续标准gate已通过。
- **触点**：`S/session-main-column.tsx`、`P/styles-shell.ts`；必要的局部样式与回归测试。禁止改对端page.tsx、左导航、MCP／审批、资源与状态机。
- **执行**：改前实窗相交/命中 → 红测试 → 现有按钮最小承载调整 → 定向测试 → 长内容与真实缩放实窗 → 构建及标准gate。
- **验收**：浮钮不覆盖正文或操作；按钮出现/消失、回底锚定、Tab与Enter有效；右栏、预览与输入舱保持原契约。几何非零和截图成功不足以证明可操作。
- **停止 / 回退**：需要改变滚动算法、预览模式、审批或布局主权时停下；只恢复本片文件与记录。保留前序切片和并行工作树。不提交、推送、打包。

## GUI-07-S · settling实窗交接补证

- **状态**：实际SSE客户端到耐久投影的5个受控实窗场景及标准gate通过，本片补证已收口。未发现产品缺陷，状态机源码未改；完整证据见[实施记录](../notes/implemented/surface/2026-12-05-chat-followup-return-control-settling.md)。
- **触点**：既有SSE、缓冲、耐久投影测试与实窗仪器；不新增生产状态源或IPC。
- **验收**：经实际SSE终止进入settling；耐久投影延迟期间保留文本；耐久到达后正式答案唯一、临时流节点消失。记录时间序列、真实状态源、console与失败加载。
- **边界**：受控内容源不等于真实模型或安装包；组件/缓冲测试不等于实窗。断流、切事项、卸载覆盖范围分别报告。
- **停止 / 回退**：发现真实交接缺陷先记Red与最小触点；不得借补证重构状态机。仪器无有效状态命中必须失败。

## GUI-06-A · 侧聊生命周期与非模态覆层

- **状态**：核心已实施并通过原定向验收；预览共存阻塞已由[PREVIEW-01-F专项与后续标准gate](../notes/implemented/surface/2026-12-05-preview-workface-geometry.md#标准-gate)解除。本票工程验收收口；真实宿主、全量主题和安装范围仍未做。旧14组合矩阵保留历史失败，不回写。
- **准入**：用户批准本次推荐顺序并开始执行；继续本会话直接实施，不提交、不推送、不打包。
- **唯一规范 / ADR**：[规格 §3.2.2](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#322-gui-06-a-侧聊生命周期与覆层增量2026-12-05) / [ADR-0612](../adr/ADR-0612.md)。
- **实现触点**：`S/side-chat-local-state.ts`、`session-view.tsx`、`session-rail-sections.tsx`、`session-side-chat-drawer.tsx`、`session-artifact-rail.tsx`、`session-main-column.tsx`、`session-reply-actions.tsx`、`styles-session.ts`；只在现有会话 owner 与侧聊组件内接线。
- **验收触点**：`T/product-app/side-chat-lifecycle.spec.tsx`、`desktop-side-chats.spec.tsx`、`session-rail-and-sidechat.spec.tsx`、`cux-phase-b-main-column.spec.tsx`、`desktop-session-view.spec.tsx`、`desktop-session-scroll-ownership.spec.tsx`；`T/support/side-chat-window-probe.mjs` 与 `scripts/capture-cux11-visual.mjs`。
- **Red/Green 与命令输出**：[实施 Note](../notes/implemented/surface/2026-12-05-side-chat-lifecycle-overlay.md)。开关须实际卸载/重挂；迟到回执、新编辑、IME 与重复打开均有回归，不以 DOM 存在代替实窗可用面积。
- **停止条件**：需要后端协议、持久化、授权、新模态系统、主题值、导航结构或主列/右栏几何变更时转独立票。既有预览缺陷不在本片顺手修复。
- **回退**：仅恢复本片状态 owner、入口、覆层、测试及记录；不删除业务数据、取消已发请求或覆盖 SUI-11、GUI-05-A/B、对端 `page.tsx`。
- **未做**：真实宿主侧聊执行、完整新主题、安装验收、gate:full、提交、推送、打包；GUI-06-B/GUI-07-S 与资源/原稿支线不算本片完成项。

### DEF-GUI06-PREVIEW-01 · 预览共存的既有布局阻塞

- **状态**：已修复并通过正向原生专项；后续标准gate通过，工程阻塞已解除，此缺陷票收口。历史失败不回写；当前通过范围见[PREVIEW-01-F实施记录](../notes/implemented/surface/2026-12-05-preview-workface-geometry.md#标准-gate)。
- **历史证据**：1101px、预览开启时，修复前主列宽33px、高0px，侧聊内容高0px。关闭侧聊不能修复主列。[有效改前对照](../../tmp/outputs/gui06a-diagnostic-before-verified2/diagnostic.json)与[当时工作树对照](../../tmp/outputs/gui06a-diagnostic-current-verified2/diagnostic.json)。早期未替换成功的baseline不作为证据。
- **原因与修复**：renderer占位与原生DIP边界分别计算，缩放和剩余宽度不同步。PREVIEW-01-F改为唯一renderer slot与原生换算，控制区移至原生面外；具体实现由[§3.2.3](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#323-preview-01-f-共同几何与返回契约2026-12-05)维护。不得用单删占位或DOM z-index替代共同几何。
- **修复承接**：[PREVIEW-01-F](#preview-01-f--原生预览共同几何修复) 单独处理共同几何与外置控制，不改变已验 GUI-06-A 核心。
- **验收**：1100/1101、1024/1440/1920、预览开闭、右栏开闭、真实200%缩放；正文与侧聊可用面积、输入/审批操作命中、焦点恢复、既有预览窗口/全屏与上下文不变。先补失败断言，再修。

## PREVIEW-01-F · 原生预览共同几何修复

- **状态**：模式与修复、原生专项、外围回归及后续标准gate均通过，工程验收已收口。当前结果与历史失败分列在[实施Note](../notes/implemented/surface/2026-12-05-preview-workface-geometry.md#标准-gate)；不代表真实宿主或安装包验收。
- **准入**：用户签认宽窗并排、净宽不足时单一预览工作面与原生面外的控制区；冲突恢复后按原任务分支继续。不提交、不推送、不打包。
- **规范 / ADR**：[§3.2.3](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#323-preview-01-f-共同几何与返回契约2026-12-05) / [ADR-0614](../adr/ADR-0614.md)。
- **触点**：`M/shell/preview-window.ts`、`S/session-view.tsx`、`S/session-artifact-rail.tsx`、`S/styles-session.ts`；不改服务路由或 IPC。
- **回归**：`T/artifact-window.spec.ts`、`T/preview-container-layout.spec.ts`、`T/product-app/preview-workface.spec.tsx` 与既有预览/会话/侧聊测试；生产 store、原生容器与窗口级命中专项。
- **完整证据**：[实施 Note](../notes/implemented/surface/2026-12-05-preview-workface-geometry.md)。不复制时点计数；原生结果与标准 gate 各自独立。
- **停止条件**：任何原生遮挡、状态丢失、控制区不可达、额外授权或受保护文件变更均阻塞。不得保留旧预期失败分支求绿。
- **回退**：仅回退本片共同几何、控制区、恢复与测试。保留前序切片、并行 `page.tsx`、stash 与冲突备份；不取消已发业务请求。

## GUI-05-A/B · 当前主题下 Chat 呈现契约修正

- **状态**：已实施；定向测试、构建、最终隔离矩阵、探针负例、专家窗口、静态外围回归及标准 gate 均通过；未提交或发布。完整计数与证据限制见实施记录。
- **准入**：用户批准推荐顺序并开始执行；A 独立修正文案与类型标签；B 先保存最终样式改前读数，再按现行规格修正。无需等待全量 Figma 色板。
- **方案 / to-spec / ADR**：[方案增量](2026-11-30-chat-ui-ux-dynamic-surface-plan.md) / [规格 §3.2.1](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#321-gui-05-ab-呈现增量2026-12-05) / [ADR-0611](../adr/ADR-0611.md)。
- **产品触点**：`S/session-copy.ts`、`S/session-action-dock.tsx`、`S/session-control-sections.tsx`、`S/session-artifact-rail.tsx`、`S/styles-session.ts`。
- **验收触点**：`T/product-app/session-action-dock.spec.tsx`、`desktop-session.spec.tsx`、`session-rail-and-sidechat.spec.tsx`、`styles-session.spec.ts`；`T/support/chat-presentation-probe.mjs` 与其 Node 自测；`scripts/capture-cux11-visual.mjs`。
- **保留行为**：按钮集合/禁用条件/回调参数、`allowed-once/rejected`、未知结果、Dock 显示条件、原始成果类型业务分支、装配状态、settling 和计时器不变。左侧导航结构、专家切片、字体/密度偏好和头像不变；不触碰并行 `page.tsx`。
- **Red**：旧业务句/原始类型 3 项失败；L1/L2/轮次条改前采样与新增样式断言失败。
- **Green / 完整结果**：[实施记录](../notes/implemented/surface/2026-12-05-chat-presentation-contract.md)。分层矩阵不称全轴笛卡尔积；settling 仅有组件/缓冲测试，不称本轮实窗交接已验。
- **命令**：包根 `node scripts/test.mjs run <定向 spec>`；仓根 `node --test apps/sage-shell/test/support/chat-presentation-probe.test.mjs`；包根 `pnpm run build`、隔离输出/profile 的现行 Chat 与静态 capture、Electron 配置下的 `test/desktop-experts-window.spec.ts`；仓根 `pnpm run gate`。
- **停止条件**：需要改变授权、状态源、侧聊协议、主题值或资源投递时退出本片并转独立票，不以呈现任务顺手改造。
- **回退**：只回退本片会话呈现、探针、测试和文档；保留 SUI-11 及并行会话文件。
- **未做**：提交、推送、打包、真实模型/审批续跑、完整新主题、字体/密度裁决、五套头像/q72、125 帧原稿、侧聊覆层。

## 0. 执行总纲与并行协调边界

### 0.1 与既有票据的承接关系

| 既有票据源 | 本执行包承接方式 | 状态说明 |
| --- | --- | --- |
| `X-C01`–`X-C06`、`X-C14`（Phase-1 立即段） | 已合入基线（[session-copy.ts](../../apps/sage-shell/src/product/app/desktop/session/session-copy.ts)、[session-assembly.ts](../../apps/sage-shell/src/product/app/desktop/session/session-assembly.ts)、[session-card-registry.tsx](../../apps/sage-shell/src/product/app/desktop/session/session-card-registry.tsx)、[session-title-edit.tsx](../../apps/sage-shell/src/product/app/desktop/session/session-title-edit.tsx)） | 保留成果，在 Phase A 增量扩展，不推倒重写 |
| `M1 (C07 + BR-08)`、`C08`–`C11` | 整合升版为 **Phase A（`CUX-01`–`CUX-07`）前置预制** + **Phase B（`CUX-08`–`CUX-11`）合并切换** | `CUX-08` 等价且完整覆盖原 `M1` 与 `BR-08` 45 帧 |
| `C12`–`C18`（main 段） | 整合升版为 **Phase C（`CUX-12`–`CUX-17`）**（原 `C14` 标题编辑前端已落地，合并复核） | 等 `main` / `L2` 路由授权矩阵并行收口后启动 |

### 0.2 串行锁点与并行零冲突红线

- **L1（宿主 IPC 桥）**：`src/protocol.ts` + `src/host/bridge-endpoints.ts`。仅 `CUX-15` 若通知深链需要桥端点才可能触碰；绝不改 `vendor/dsh-desktop.pin`。
- **L2（路由与授权矩阵）**：`AS/route-authority-matrix.json` + `M/authority/action-authority-table.ts` + `AS/route-skeleton.ts`。仅 Phase C（`CUX-13`–`CUX-16`）串行触碰；Phase A/B 严禁改动。
- **L3（行数与名册门禁）**：`P/styles.ts`（793/800）、`S/session-view.tsx`（790/800）、`P/composer/desktop-composer.tsx`（762/800）、`P/page.tsx`（795/800）、`M/index.ts`（1616/1680）。一律遵守「先建子模块 / 先删后增」，新文件只进已登记模块目录（`session/`、`composer/`、`ui/`、`main/`）。
- **L4（包体预算）**：原上限 `5,430,000` 字节（[ADR-0547](../adr/ADR-0547.md)）已在 `CUX-01`–`04` 实测 `5,433,197` 字节时依规由 [ADR-0591](../adr/ADR-0591.md) 上调至 `5,460,000` 字节；Phase B 删除 4 处旧过程块后继续核验。
- **L5（并行避让）**：Phase A 禁止触碰 `P/page.tsx`、`S/session-view.tsx`、`M/` 与 `AS/`，从而与正在进行的 `BR-54–78`（数据根守卫）、`AW-06b`（写者台账）、`NA-00–11`（Native Agent 缺口）保持**文件级零交集**。

### 0.3 依赖图（DAG）

```text
Phase A（立即开工 · 零并行冲突）：
  CUX-01 (styles-session + 主题/尺度集成) ──┬──> CUX-04 (核心脊柱与成果/并行/状态卡预制)
                                           ├──> CUX-05 (Action Dock 决策舱：审批/估算9态/澄清/额度)
                                           ├──> CUX-06 (交付验收8态/Playbook4态/审核5态/建议/空态)
                                           └──> CUX-07 (右栏6-Tab收敛与侧聊覆层抽屉预制)
  CUX-02 (流式无缝交接 Settling Bridge + rAF 帧合并) [独立]
  CUX-03 (MarkdownText 语言头/排版 + 全会话线性图标清零 + 扩展禁词) [依赖 CUX-01]

                    ┌── 等待 BR-03 数据根守卫解锁 ──┐
Phase B（主列合并波）：
  (CUX-02..07 + BR-03 + BR-07) ──> CUX-08 (M1 主列切换 + 删旧4重复块 + Action Dock 接线)
                                       ├──> CUX-09 (成果首次自动预览 + 右栏6-Tab与侧聊覆层接线)
                                       └──> CUX-10 (12轮视口折叠 + 滚顶分页 + 空态模板卡激活)
  (CUX-08 + CUX-09 + CUX-10) ──> CUX-11 (包体核验/预算裁决 + 45帧×6风格×深浅×空闲60s 总验收)

                    ┌── 等待 main / L2 矩阵并行收口 ──┐
Phase C（实时与跨会话波 · L2 串行合入）：
  CUX-08 ──> CUX-12 (B1: SSE tool/attention 提示帧，250ms 节流重读)
  CUX-08 ──> CUX-13 (B2: main 审批摘要投影，L2 串行)
  CUX-08 ──> CUX-14 (B4: 模型生成后续建议，L2 串行)
  (CUX-08 + CUX-12) ──> CUX-15 (B5: 跨任务「等你处理」侧栏入口 + 通知深链 + A12捎带，L2 串行)
  CUX-03 ──> CUX-16 (B6: 首轮 send 带 agentPreset，L2 串行；含 C14 标题持久化对齐复核)
  CUX-08 ──> CUX-17 (B7: 运行中「插话」steer 主副钮)
```

### 0.4 每票通用验收口径

1. 定向 `cd apps/sage-shell && node scripts/test.mjs run <spec>` 全绿（必须覆盖本票正反例）。
2. `pnpm --dir apps/sage-shell typecheck && pnpm --dir apps/sage-shell build` 退出码 `0`。
3. `pnpm run gate` 退出码 `0`（Phase B 终验另加 `pnpm run gate:full` 含 `sage-idle-render`）。
4. 涉及视觉的票据须附隔离组件或隔离实例在亮/暗模式与 `prefers-reduced-motion` 下的截图；未运行项如实写「未运行」及原因。

---

## 1. Phase A · 独立预制波（可立即开工，零冲突）

### CUX-01 · 会话独立样式表 `styles-session.ts` 与三级视觉层次底座（已完成 `done` · 2026-12-01）

- **交付证据**：新建 `S/styles-session.ts`（73 行，L0/L1/L2 三级卡片、Action Dock、Side-Chat 抽屉、Markdown 代码语言头/表格、深色 WCAG AA 安全色盘、`[data-executing="true"]` 动画含 `prefers-reduced-motion`；Phase A 暂不入 `P/styles.ts`，留待 `CUX-08` 随删旧块合入），接入 `T/theme-tokens.spec.ts` 与 `T/product-app/desktop-design-scale.spec.ts`，新建 `T/product-app/styles-session.spec.ts` 全绿（3/3 文件、14/14 用例）。
- **依赖**：无。
- **对应**：规格 §3.1–3.3；[ADR-0575](../adr/ADR-0575.md) 4px 栅格与焦环规范。
- **允许文件**：`S/styles-session.ts`（新）、`P/styles.ts`（净增 ≤ 2 行，须同时迁出或精简等量既有 `.session-*` 旧注释/死声明保 `< 800`）、`T/theme-tokens.spec.ts`、`T/product-app/desktop-design-scale.spec.ts`、`T/product-app/styles-session.spec.ts`（新）。
- **实施方案**：
  1. 新建 `S/styles-session.ts`，声明 Editorial Task Canvas 三级层次类：`.sage-chat-user-bubble`（`--sage-bubble` + `--sage-ink`）、`.sage-chat-turn-status`、`.sage-chat-card-l1`、`.sage-chat-card-l2[data-tone="warning|danger|brand|success"]`（`3px` 左色条 + `color-mix(in srgb, ... 10%, var(--sage-surface))`）、`.sage-action-dock`、`.sage-side-chat-drawer`、`.sage-streaming-cursor`（仅 `[data-executing="true"]` 激活）。
  2. 将 `styles-session.ts` 接入 `styles.ts` 汇总串末尾，并同步加入 `theme-tokens.spec.ts` 与 `desktop-design-scale.spec.ts` 扫描白名单。
  3. 校验全部间距为 `4px` 倍数、字号在 `11/12/13/14/16/20/28`、圆角在 `6/10/14/999`、零字面色值、深色模式正文仅用 `--sage-ink`/`--sage-muted`。
- **Red → Green**：插入字面 hex、非 4px 间距或越阶字号时，两项尺度/token 单测必红；清零后全部通过且 `styles.ts < 800` 行。
- **锁点**：L3（`styles.ts` 现 793 行）。
- **停止条件**：`styles.ts` 行数触及 798 而未先迁出旧规则。

### CUX-02 · 流式无缝交接（Settling Bridge）与 rAF 帧合并引擎（已完成 `done` · 2026-12-01）

- **交付证据**：新建 `S/session-stream-buffer.ts`（`StreamRenderPhase`、纯 rAF 帧合并、`enterSettling(): boolean` 与 4,000ms 兜底清理、`dispose` 零残留）；更新 `S/session-controller.ts` 在流结束有缓冲内容时进 `'settling'` 并触发后台刷新、基于基线指纹防第二轮误清；对齐 `T/product-app/desktop-session.spec.tsx:256-379`，新建 `T/product-app/session-stream-buffer.spec.tsx` 全绿（3/3 文件、54/54 用例）。
- **依赖**：无。
- **对应**：规格 §4.1、§8.1（C1、C2、C10）。
- **允许文件**：`S/session-controller.ts`、`S/session-stream-buffer.ts`（新，纯状态机或轻量 hook）、`T/product-app/session-stream-buffer.spec.tsx`（新）。
- **实施方案**：
  1. 新建 `S/session-stream-buffer.ts`：管理 `StreamRenderPhase`（`idle | thinking | streaming | settling | durable`）、rAF 帧合并队列（仅在流接收期间按需调度一帧 `requestAnimationFrame`，结束/卸载立即 `cancelAnimationFrame`）与 `4,000ms` 兜底超时保护。
  2. 修改 `session-controller.ts`：SSE 结束时不再直接 `setStreamingText(null)`，改进入 `'settling'` 并立即调用 `refresh('background')`；收到新 `turns`/`messages` 结算状态、切换 `matterRef`、登出或 `streamBroken` 时无缝退出 `'settling'`。
- **Red → Green**：复现旧行为（SSE 结束即变 `null` 出现 1 帧空内容）为 Red；接入缓冲后，流结束至下一次 poll 返回前文本连续可见、耐久到达后按 C2 精确替换、4s 无响应自动清理、空闲态 rAF 注册数为 0 为 Green。
- **锁点**：无。
- **停止条件**：发现空转递归 rAF 风险。

### CUX-03 · `MarkdownText` 流式稳定性、全会话线性图标清零与扩展禁词（已完成 `done` · 2026-12-01）

- **交付证据**：`P/ui/icons.tsx` 新增 `fork` 1.5px 路径；`markdown.tsx` 代码头显示 `.md-code-lang`、引用胶囊带线性文件图标；`S/session-copy.ts` 新增审批三行模板/`formatModelQueueRetry`/`formatReceiptTime`；清理 `session-reply-actions.tsx`、`session-message-items.tsx`、`session-control-sections.tsx`（592/700 行）字符图标与工程词，原文留于 `[data-tech-detail="true"]`；扩展 `session-copy-voice-gate.spec.tsx` 与新建 `markdown-stream.spec.tsx` 全绿。
- **依赖**：CUX-01。
- **对应**：规格 §3.4、§4.2、§7、扩展 `X-C01` / `X-C02`。
- **允许文件**：`apps/sage-shell/src/product/app/markdown.tsx`、`P/ui/icons.tsx`（仅在缺 `fork` 图标时增 1 个 1.5px 路径）、`S/session-copy.ts`、`S/session-reply-actions.tsx`、`S/session-message-items.tsx`、`S/session-control-sections.tsx`、`T/product-app/session-copy-voice-gate.spec.tsx`、`T/product-app/markdown-stream.spec.tsx`（新）。
- **实施方案**：
  1. `markdown.tsx`：`CodeBlockPre` 从 `language-*` 提取语言显示在头部栏左侧；调整 `.reply-body code` 内边距为 `0 4px` 修正中文行高；`.md-table-wrap` 加 `tabular-nums` 与圆角容器；`CiteStrip` 改用线性图标。
  2. 清除 `session-reply-actions.tsx`（`⑂`/`⋯`）、`session-message-items.tsx`（`▾`/`▸`/`‹`/`›`、`有效上下文指纹`默认外露、`unsent` 英文直出）、`session-control-sections.tsx`（`ModelQueueCard` 的 `provider`/`failureCode` 直出、工具表直接拼接 `/dream` 与提示文案、`ClarificationPendingCard` 改用 `.primary-button`）的视觉与工程词问题，保留原始字段于 `[data-tech-detail]`。
  3. 扩展 `session-copy.ts` 增加审批三行摘要模板、`modelQueue` 卖家语、`receipt` 含时分格式化；扩展 `session-copy-voice-gate.spec.tsx` 增补 `requestId`、`unsent`、`toolCallId`、`有效上下文指纹`、`候选产物` 等禁词断言。
- **Red → Green**：未清零组件跑新禁词测试必红；修复后全部清零通过。
- **锁点**：L3（`session-control-sections.tsx` 现 580 行，控制增量不超 700）。
- **停止条件**：误删 `[data-tech-detail]` 中排障所需的原始数据。

### CUX-04 · 叙事脊柱装配层 v2、注册表 v2 与核心卡预制（状态条 / 成果 / 并行 / 失败 / 回执）（已完成 `done` · 2026-12-01）

- **交付证据**：`S/session-assembly.ts` 与 `S/session-card-registry.tsx` 支持全 13 类 `ConversationNode` 与 `renderConversationNodes`；新建 `S/session-artifact-card.tsx`（`absent` 禁开、>3 张折叠）；升级 `SessionTurnStatus`（线性图标 + executing 呼吸点 + step-0 思考 + `[data-tech-detail]`）、`SessionParallelSubRunsCard`（隐藏机器 `toolCallId`/`sessionId`）、`SessionFailureCard`、`SessionReceiptLine`（`HH:mm` + 可选撤回）；`session-assembly.spec.ts`（18/18）与 `session-card-registry.spec.tsx`（9/9）全绿，另立 [ADR-0591](../adr/ADR-0591.md) 调整渲染包上限至 5,460,000 字节。
- **依赖**：CUX-01、CUX-03。
- **对应**：规格 §5、§6（#2, #3, #5, #6, #10, #11）。
- **允许文件**：`S/session-assembly.ts`、`S/session-card-registry.tsx`、`S/session-turn-status.tsx`、`S/session-artifact-card.tsx`（新）、`S/session-parallel-subruns.tsx`、`S/session-failure-card.tsx`、`S/session-receipt-line.tsx`、`T/product-app/session-assembly.spec.ts`、`T/product-app/session-card-registry.spec.tsx`。
- **实施方案**：
  1. 扩充 `session-assembly.ts` 与 `session-card-registry.tsx` 支持 `artifact`、`parallel-subruns`、`delivery-acceptance`、`review-report`、`model-queue`、`command-result`、`suggestions`、`history-gap` 全 13 类节点，所有 `key` 保持幂等稳定；预留 `mgtAdvisor?: boolean` 与 `localTokenWarning?: string | null` 字段。
  2. 升级 `SessionTurnStatus`：线性状态图标（running 呼吸点 + 本地每秒计时、done 对勾、waiting 琥珀跳转、failed 红叉）、思考过程作第 0 折叠项、步骤列表带业务动词 + basename/域名 + `[data-tech-detail]` 展开。
  3. 新建 `SessionArtifactCard`（类型图标 + 标题 + 类型名词 + 状态 + `预览`/`打开` + >3 张自动折叠）；改造 `SessionParallelSubRunsCard` 隐藏原始 `toolCallId`/`sessionId`（改显示岗位别名），改造 `SessionFailureCard` 与 `SessionReceiptLine` 对齐 Level 2/0 视觉。
- **Red → Green**：未知 `kind` 不吐 JSON；`callId` 只在状态条出现 1 次；`absent` 成果不显示「打开」；C1–C4/C9–C10 全分支单测 100% 通过。
- **锁点**：无（不动 `session-view.tsx`）。
- **停止条件**：发现对未接线路由的硬依赖。

### CUX-05 · `SessionActionDock` 决策舱预制（审批 + `#scope` + 估算 9 态 + 澄清 + 额度提示）（已完成 `done` · 2026-12-01）

- **依赖**：CUX-01、CUX-03。
- **对应**：规格 §6（#9）；原型帧 `672:2`、`2736:*`、`2777:*`、`3311:4118`、`761:2`、`2687:*`；原 `C08`。
- **允许文件**：`S/session-action-dock.tsx`（新）、`S/session-estimate-panel.tsx`（新，承载 9 态估算子视图）、`T/product-app/session-action-dock.spec.tsx`（新）。
- **交付证据**：新建 `S/session-estimate-panel.tsx`（9 态+`rejected-direct` 诚实态不以 0 充数、`761:2` 本月额度用完引导卡）与 `S/session-action-dock.tsx`（`quota -> approval -> clarification -> lapsed` 优先级、`第 i / n 项`、`formatApprovalSummary` 三行摘要、`#scope` 展开与 `[data-tech-detail]`、`Escape` 拦截、失效卡「这项请求已失效」+`知道了`、无 handler 不渲染死按钮），`T/product-app/session-action-dock.spec.tsx`（5/5）全绿。
- **实施方案**：
  1. 编写 `SessionActionDock` 独立组件：支持审批优先于澄清排队、`第 i / n 项` 指示器、三行说明（将要做什么 / 会影响什么 / 有效范围）、主按钮 `允许这一次`、次按钮 `不允许`、撤回按钮、`更多选项 ▾`（展开 `#scope` 作用域选择器）、技术详情折叠（含原始 `toolName`、token 估算原文、参数摘要）。
  2. 编写 `SessionEstimatePanel` 支持 `2736:*` / `2777:*` / `3311:*` 估算 9 态（待估算、核对中、估算完成、已批准、已拒绝待/已估算、估算暂不可用、修改范围、直接拒绝）与 `761:2` 本月额度用完引导卡，全部遵循诚实态（读不到不填 0）。
  3. 集成澄清卡模式（单/多选字母徽标 + 自定义文本 + `.primary-button` 提交）与失效卡（「这项请求已失效」+ `知道了`）。
- **Red → Green**：9 态估算、审批/澄清/失效、禁止 `Esc` 关闭、无 handler 不渲染死按钮全部单测通过。
- **锁点**：无（暂不挂载进 `desktop-composer.tsx`）。
- **停止条件**：把估算额度与本机 token 上限混为同一数据模型。

### CUX-06 · 交付验收 8 态 / Playbook 4 态 / 审核 5 态 / 建议 / 空态组件升级预制（已完成 `done` · 2026-12-01）

- **依赖**：CUX-01、CUX-04。
- **对应**：规格 §6（#7, #8, #12, #15）；原型帧 `714:2`、`2038:2`、`2089:*`、`2239:*`、`687:2`、`2039:2`、`679:2`、`2294:*`、`2297:14`。
- **允许文件**：`S/delivery-acceptance-card.tsx`、`S/review-reports-section.tsx`、`S/session-suggestions.tsx`（新）、`S/session-empty-state.tsx`（新）、`T/product-app/session-business-cards.spec.tsx`（新）。
- **交付证据**：升级 `S/delivery-acceptance-card.tsx`（Level 2、`待您验收的成果`、`.primary-button`、`DeliverableContractCheck` 缺必填标「不完整」并仅阻断通过，保持 Playbook 4 态与无契约 4 按钮兼容）、升级 `S/review-reports-section.tsx`（Level 2 + `eye` 图标 + `artifactId` 迁入 `[data-tech-detail]`）、新建 `S/session-suggestions.tsx`（≤3 条 ≤24 字胶囊、非空草稿保护、禁用/未完成/空列表静默）与 `S/session-empty-state.tsx`（去占位旧文案、无数据时不伪造模板），`T/product-app/session-business-cards.spec.tsx`（4/4）及既有回归全绿。
- **实施方案**：
  1. 升级 `DeliveryAcceptanceCard` 对齐 Level 2 卡片规范、卖家语（「待您验收的成果」）、预留可选 `deliverableContract?: { items: readonly { label: string; satisfied: boolean; required: boolean }[] }` 展示槽（缺必填时禁止验收通过并标「不完整」）；保持存为 Playbook 4 态闭环。
  2. 升级 `ReviewReportsSection` 对齐 Level 2 视觉，移除 `artifactId` 外露，保持「应用全部改写 → 正在生成 → 已生成 → 核对对比 + 逐条撤销」5 态。
  3. 新建 `SessionSuggestions`（2–3 条 ≤ 24 字胶囊）与 `SessionEmptyState`（问候语 + 专家关联 3–6 张场景模板卡，无数据时隐藏模板区）。
- **Red → Green**：覆盖验收 8 态、Playbook 4 态、审核 5 态、契约缺必填阻断验收、空态无工程词全绿。
- **锁点**：无。
- **停止条件**：验收动作产生任何自动 effect（必须纯用户点击触发）。

### CUX-07 · 右栏 6-Tab 收敛、成果自动预览 Hook 与侧聊覆层抽屉预制（已完成 `done` · 2026-12-01）

- **依赖**：CUX-01、CUX-04。
- **对应**：规格 §6（#14）；原型帧 `683:2`、`653:2`；原 `C09` / `C10`。
- **允许文件**：`S/use-artifact-autopen.ts`（新）、`S/session-rail-tech-detail.tsx`（新）、`S/session-side-chat-drawer.tsx`（新）、`S/session-artifact-rail.tsx`、`T/product-app/session-rail-and-sidechat.spec.tsx`（新）。
- **交付证据**：新建 `S/use-artifact-autopen.ts`（按 `matterRef` 内存记录首次 `ready` 自动打开与手动关闭防复弹）、`S/session-rail-tech-detail.tsx`（`[data-tech-detail]` 默认折叠收纳工程项且无字符图标）、`S/session-side-chat-drawer.tsx`（`[data-panel="side-chat"]` 覆层复用 `SideChatsSection`）并扩展 `S/session-artifact-rail.tsx`（同步 `turnStatusSummary`、不占 `ARTIFACT_RAIL_TAB_LIMIT = 6`），`T/product-app/session-rail-and-sidechat.spec.tsx`（3/3）及 `desktop-p2-gaps` / `desktop-side-chats` 全绿。
- **实施方案**：
  1. 新建 `use-artifact-autopen.ts`：按 `matterRef` 在内存中记录「本会话已自动预览」与「用户已手动关闭」，确保首次出现 `ready` 成果自动触发打开右栏一次，关闭后不再自动弹出。
  2. 拆分 `session-rail-tech-detail.tsx`：收纳终端、后台任务、运行档案与协作流程（默认折叠「技术详情 ▸」）。
  3. 新建 `session-side-chat-drawer.tsx`：作为 `ArtifactRail` 内部覆层抽屉（`?panel=side-chat` 语义），不占 `ARTIFACT_RAIL_TAB_LIMIT = 6` 名额，复用 `SideChatsSection` 的创建/发送/查看/显式「带回主会话」能力；改造 `ArtifactRail` 移除 Tab 中的侧聊项并将进度头部升级为同步显示 `turn-status` 跨轮摘要。
- **Red → Green**：Tab 最多 6 个；侧聊打开覆层不顶掉既有 Tab；首次 `ready` 触发一次 `onAutoOpen`，手动关闭后重复刷态不触发。
- **锁点**：无（`session-view.tsx` 仍可透传旧 props 至 Phase B 切换）。
- **停止条件**：触碰 `session-rail-sections.tsx` 使既有测试破坏。

---

## 2. Phase B · 主列切换与 45 帧合并波（[ADR-0599](../adr/ADR-0599.md) 完成 `CUX-08`–`10`；[ADR-0600](../adr/ADR-0600.md) 完成 `CUX-11` 34 帧实窗总验）

> **推进状态**：`CUX-08`–`10`（代码与单测/探针）已于 2026-12-02 按 [ADR-0599](../adr/ADR-0599.md) 完成并推送（`6277c0c60`）；`CUX-11` 已按 [ADR-0600](../adr/ADR-0600.md) 在隔离 Electron 窗口完成 34 个可达 audit-04 帧 + 2 项 `CUX-10` 场景与 16 项风格/视口矩阵验收并修复 6 项真实 UI/CSS 视觉缺陷；余下 `11` 帧（`2273:2` 待 `CUX-14`、`2736:*`/`2777:*`/`3311:4118` 10 态估算待后端）、`Sanbao#1` 真机审批续跑与 `surface-map.json`（`BR-03`）保持诚实待验。

### CUX-08 · 主列一次性切换 `session-main-column.tsx` 与 Action Dock / 输入舱合流（`M1` · 已完成 `done` · 2026-12-02）

- **依赖**：`CUX-02`–`CUX-07`、`BR-03`（`surface-map.json` 仍锁定不动）、`BR-07`。
- **对应**：规格 §5、§6、§8.1；原 `M1 (C07 + BR-08)` + `C08`。
- **允许文件**：`S/session-main-column.tsx`（新）、`S/session-composer-slot.tsx`（新）、`S/session-view.tsx`（实测 `632` 行 `< 800`）、`S/session-action-dock.tsx`、`S/session-assembly.ts`、`S/session-card-registry.tsx`、`S/session-failure-card.tsx`、`S/session-turn-status.tsx`、`S/styles-session.ts`（`83` 行）、`P/styles.ts`（`747` 行）、`P/composer/desktop-composer.tsx`（实测 `797 < 800` 行，注：原票据写 `< 780`，已严守仓内 800 行门禁，待后续拆子模块前禁增量加行）、`P/page.tsx`（实测 `783 < 800` 行）、`T/product-app/cux-phase-b-main-column.spec.tsx`（新）等单测。
- **交付证据**：完成 [ADR-0599](../adr/ADR-0599.md) D1；`DesktopSessionView` 主列切至 `SessionMainColumn` 并移除 `SessionStageRail` / 顶部 `.session-pending` / `SessionTurnStream` / `LiveProcessRow` / `TurnProcessFooter` / `ProcessResults` / `ProcessTurnDetails` / `ProcessTrajectory`；新增 `SessionComposerSlot` 在待审批/澄清时替换 `<Composer>` 并保留恢复草稿/选区/焦点；全量 Vitest `420/420`（`4302` passed，`1` skipped）、`test:electron` `11/11`（`47` passed，`1` skipped）与 `pnpm run gate:full` `67/67`（`sage-idle-render` `productFrames=0`）全绿。诚实边界：`Sanbao#1` 未合入，Action Dock 审批交互单测全绿，真机端到端审批续跑待 `Sanbao#1` 修复后补验。
- **实施方案**：
  1. 新建 `S/session-main-column.tsx`：仅接收 `ConversationNode[]` 与动作端口，统一调用 `renderNode` 渲染主列 13 类节点 + 流式/Settling 缓冲块 + 回底胶囊（用 `<Icon name="down" />`）。
  2. 切换 `session-view.tsx` 主列至 `SessionMainColumn`，**删除**顶栏 `SessionStageRail`、顶部旧 `.session-pending` 滚动条、主列 `StreamToolRow`、`LiveProcessRow`、`ProcessResults`、`TurnProcessFooter` 4 处重复过程输出，清理 `session-view.tsx` 至 `< 700` 行。
  3. 将 `SessionActionDock` 接入输入舱位置（衔接 `BR-07` 输入舱）：有 pending 审批/澄清时卸载输入控件但由上层保留草稿与光标，处理后恢复并落入回执行；同时移除流内 `ApprovalPendingCard` / `ClarificationPendingCard` 重复挂载。
- **Red → Green**：`S1`（默认节点 ≤ 5 类核心 + 条件业务卡）、`S2`（8 态禁词 0 命中）、`S3`（`callId` 唯一 1 处）、`S4`（零闪烁与 `settling` 接力）、`S5`（Action Dock 替换输入、草稿恢复）、`BR-08` Red（`failed→waiting`、`skipped→done`、10s 轮询代替 SSE 均须判红）。
- **锁点**：L3（`session-view.tsx`、`desktop-composer.tsx`、`page.tsx`）。
- **停止条件**：`BR-03` 未解锁；`Sanbao#1` 未立补验记录；`page.tsx` 超 795 行。

### CUX-09 · 成果自动预览、右栏 6-Tab 与侧聊覆层正式接线（已完成 `done` · 2026-12-02）

- **依赖**：CUX-08。
- **对应**：规格 §6（#5, #14）；原 `C09` / `C10`。
- **允许文件**：`S/session-view.tsx`、`S/session-artifact-rail.tsx`、`S/session-header-actions.tsx`、`S/session-reply-actions.tsx`、`S/session-rail-tech-detail.tsx`、`P/page.tsx`（快捷键 `⌘⇧G` 路由到进度技术详情编排）。
- **交付证据**：完成 [ADR-0599](../adr/ADR-0599.md) D2；在 `session-view.tsx` 挂载 `useArtifactAutopen`（仅 `onArtifactOpen` 存在时注册回调，首次 `ready` 自动展开预览且手动关闭后锁定不再复弹）；打通回复「更多 → 侧聊」与右栏顶入口打开 `SessionSideChatDrawer` 覆层（不占 6-Tab 名额，「带回主会话」须显式发送）；删除顶栏独立「协作流程」按钮并在 `page.tsx` 通过 `openRailOrchestrationTick` 将活动会话内 `⌘⇧G` 导向右栏技术详情折叠；`cux-phase-b-main-column.spec.tsx`、`desktop-p2-gaps.spec.tsx`、`desktop-side-chats.spec.tsx` 与全量 Vitest/探针/门禁全绿。
- **实施方案**：
  1. 在 `session-view.tsx` 挂载 `useArtifactAutopen`，首次 `ready` 成果打开右栏并选中预览，手动关闭后置标记不再自动开。
  2. 在 `SessionReplyActions`「更多 → 侧聊」接线打开 `SessionSideChatDrawer` 覆层；移除顶栏独立「协作流程」按钮；将 `ArtifactRail` 进度轨迹切换为直接消费 `nodes` 中 `turn-status` 数据。
- **Red → Green**：`S6`（首次自动开，手动关后不重开）、`S7`（6 Tab 上限 + 侧聊覆层不影响 Tab 数）。
- **锁点**：L3。
- **停止条件**：侧聊带回主会话绕过用户显式发送（违背 C6）。

### CUX-10 · 长会话 12 轮视口折叠、滚顶自动分页与空态模板卡激活（已完成 `done` · 2026-12-02）

- **依赖**：CUX-08。
- **对应**：规格 §6（#15）；原 `C11`。
- **允许文件**：`S/session-history-banner.tsx`、`S/session-scroll.ts`、`S/session-main-column.tsx`、`S/session-view.tsx`、`T/product-app/desktop-session-scroll-policy.spec.ts`、`T/product-app/cux-phase-b-main-column.spec.tsx`。
- **交付证据**：完成 [ADR-0599](../adr/ADR-0599.md) D2；主列首屏默认折叠 `> 12` 轮历史为 `.sage-collapsed-turn` 并支持点击原位展开；监听 `.conversation` `scrollTop < 40` 自动分页加载更早历史（带防重入锁、`scrollHeight` 补偿防跳动及游标失效单次无游标兜底）；无消息空态挂载 `SessionEmptyState` 仅读取真实 `EXPERT_REGISTRY` + `EXPERT_PRESET_BUNDLES` 核心技能；`desktop-session-scroll-policy.spec.ts`、`cux-phase-b-main-column.spec.tsx` 与全量单测全绿。
- **实施方案**：
  1. 首屏完整渲染最近 12 轮 `turns`；更早轮次默认渲染折叠态（状态摘要 + 首段预览），点击原位展开。
  2. 监听 `.conversation` 滚顶阈值（`< 40px`）自动调用既有 `readDesktopRuns` / `readDesktopRunDetail`（防重入锁 + `scrollHeight` 补偿防跳动 + 游标失效无游标重读兜底）。
  3. 无消息空态启用 `SessionEmptyState`，从当前主责专家核心技能目录读取 3–6 条场景模板（读不到不渲染），点击填入输入框不自动发送。
- **Red → Green**：30 轮长会话滚顶无跳动、游标失效自动恢复、空态无旧提示语。
- **锁点**：L3。
- **停止条件**：分页加载导致用户正在阅读位置跳回底部或顶部。

### CUX-11 · 包体预算核验、全量 45 帧 × 6 风格 × 空闲渲染终验（`partial / visual-verified-awaiting-br03-sanbao1` · 2026-12-02）

- **依赖**：CUX-08、CUX-09、CUX-10。
- **对应**：规格 §2（S8–S12）、§8.2、§8.3、§9。
- **允许文件**：`apps/sage-shell/scripts/build-renderer.mjs`、`apps/sage-shell/scripts/capture-cux11-visual.mjs`（新）、`docs/specs/2026-11-26-billing-accounts-desktop-surface-map.json`（待 `BR-03` 解锁）、`docs/notes/implemented/surface/2026-12-02-cux11-session-visual-signoff.md`（新）。
- **交付证据（[ADR-0600](../adr/ADR-0600.md)）**：
  1. **S8 字形与 Frame `761:2` 额度 Dock 接线**：清理 [composer-context-extras.tsx](../../apps/sage-shell/src/product/app/desktop/composer/composer-context-extras.tsx) 4 处与 [composer-knowledge-chips.tsx](../../apps/sage-shell/src/product/app/desktop/composer/composer-knowledge-chips.tsx) 1 处删除按钮字面 `×`；将 `usage` 接入 [session-composer-slot.tsx](../../apps/sage-shell/src/product/app/desktop/session/session-composer-slot.tsx) 与 [page.tsx](../../apps/sage-shell/src/product/app/desktop/page.tsx)（`783` 行）并在 [cux-phase-b-main-column.spec.tsx](../../apps/sage-shell/test/product-app/cux-phase-b-main-column.spec.tsx) 增加测试与字面符号禁止回流静态扫描。
  2. **隔离 Electron 实窗视觉验收与 6 项 UI/CSS 缺陷修复**：[capture-cux11-visual.mjs](../../apps/sage-shell/scripts/capture-cux11-visual.mjs) 实证 `36` 场景（`34` 个可达 audit-04 帧 + `CUX-10-fold` + `CUX-10-empty`）、`12` 张截图（`nonBlackRatio=1`）及 `16` 项多维矩阵检查（6 风格 × 亮暗 × 4 视口 + `prefers-reduced-motion`），`consoleErrorCount=0`、`failedLoadCount=0`；在 [session-message-items.tsx](../../apps/sage-shell/src/product/app/desktop/session/session-message-items.tsx) 与 [styles-session.ts](../../apps/sage-shell/src/product/app/desktop/session/styles-session.ts)（`99 <= 240` 行）根治窄屏/桌面输入舱对齐、用户操作横排、右栏 6-Tab 换行省略、Frame `761:2` 单框化、`<details>` 原生箭头去重及 `SideChatDrawer` 窄栏排版；`desktop-bundle.js` 实测 `5,542,380` 字节（`bundle 2,011,466` + `avatars 697,545` + `fonts 2,756,836`）。
  3. **诚实延迟项（保持 `partial` 边界）**：`2273:2`（待 `CUX-14`）、`2736:*`/`2777:*`/`3311:4118` 10 态用量估算帧（待后端估算服务）、`Sanbao#1` 真机审批续跑与 [surface-map.json](../specs/2026-11-26-billing-accounts-desktop-surface-map.json)（`BR-03` 锁定未改）保持待后续解封后补验。
- **实施方案**：
  1. 实跑 `pnpm --dir apps/sage-shell run build` 记录分项字节（包体预算门禁已按 [ADR-0599](../adr/ADR-0599.md) D3 暂缓，头像/字体瘦身延后至 Wave 2E/2F 全部票据完成后执行）。
  2. 在隔离 Electron 实例对可达 audit-04 帧（涵盖 6 套视觉风格、亮暗双模式、`800×900` / `880×600` / `1024×900` / `1440×900`、`prefers-reduced-motion`）截图核验并验证 `sage-idle-render` `productFrames <= 2`。
  3. 对不可到达帧与 `Sanbao#1` 如实登记未就绪状态与待补验清单。
- **Red → Green**：全单测 + `pnpm run gate:full` 退出码 `0`（`sage-idle-render` 通过），45 帧除已登记 `Sanbao#1` 条款外零阻塞缺口。
- **锁点**：L4。
- **停止条件**：用 mock 绿冒充真机审批闭环，或未达 60s 空闲帧标准。

---

## 3. Phase C · 实时感知与跨会话收口波（待 `main` / `L2` 矩阵收口）

> 所有 `main` 侧新增路由与投影编排一律写入新建的 `M/main-session-ux-wiring.ts`，`M/index.ts` 只允许追加 ≤ 2 行挂载调用。触碰 `L2` 的票据严格按 `CUX-13 → CUX-14 → CUX-15 → CUX-16` 串行合入。

### CUX-12 · SSE 轻量工具/审批提示帧（B1 · 已完成 `done` · 2026-12-02）

- **依赖**：CUX-08。
- **对应**：规格 §4.3；原 `C12`。
- **允许文件**：`M/main-session-ux-wiring.ts`（新）、`M/session/session-channel.ts`（只增回调发射）、`M/index.ts`（≤ 2 行）、`S/session-transport.ts`、`S/session-controller.ts`、对应单测。
- **交付证据（[ADR-0601](../adr/ADR-0601.md) D1）**：主进程 SSE 抽至 [session-ux-wiring.ts](../../apps/sage-shell/src/main/session/session-ux-wiring.ts)（`main/index.ts` `1,625` 行）；纯事件 hint 推导抽至 [session-channel-fold.ts](../../apps/sage-shell/src/main/session/session-channel-fold.ts)（`session-channel.ts` `1,038 < 1,060` 行），`followLive` 发射 `tool`/`attention` hint 帧；[session-transport.ts](../../apps/sage-shell/src/product/app/desktop/session/session-transport.ts) 静默忽略未知帧；[session-controller.ts](../../apps/sage-shell/src/product/app/desktop/session/session-controller.ts) `250ms` 节流 `refresh('background')`、销毁清定时器并坚守轮询 `C2` 权威；[cux-phase-c-stream-approval-suggestions.spec.ts](../../apps/sage-shell/test/cux-phase-c-stream-approval-suggestions.spec.ts) 与 [cux-phase-c-suggestions-ui.spec.tsx](../../apps/sage-shell/test/product-app/cux-phase-c-suggestions-ui.spec.tsx) 全绿。
- **实施方案**：`followLive` 收到 tool/approval/clarification 事件时推 `{event:'tool'|'attention', ...}`；客户端 250ms 节流触发 `refreshNow()`；断开 SSE 时退回 2s 轮询。
- **Red → Green**：工具状态更新延迟 `< 500ms`；提示帧与轮询冲突时以轮询为准（C2）；旧客户端忽略未知帧。
- **锁点**：L3。

### CUX-13 · 后端审批摘要投影（B2 · 已完成 `done` · 2026-12-02）

- **依赖**：CUX-08。
- **对应**：规格 §6（#9）；原 `C13`。
- **允许文件**：`M/session/approvals.ts`、`M/main-session-ux-wiring.ts`、`AS/contracts.ts`、`P/client/client-readout-parsers.ts`（先拆后加，现 791 行）、`S/session-action-dock.tsx`、L2 两表（若改投影字段权限）及单测。
- **交付证据（[ADR-0601](../adr/ADR-0601.md) D2）**：新建 [approval-summary.ts](../../apps/sage-shell/src/main/session/approval-summary.ts) 提取剥离 query 的 basename / hostname 与受控作用域（`<= 120` 字、剥离绝对路径/shell 链/凭据），经 [approvals.ts](../../apps/sage-shell/src/main/session/approvals.ts)（不透传 `rawArgs`）与 [session-approvals.ts](../../apps/sage-shell/src/product/app/desktop/session/session-approvals.ts) 接入 [session-action-dock.tsx](../../apps/sage-shell/src/product/app/desktop/session/session-action-dock.tsx) 优先渲染；[approvals.spec.ts](../../apps/sage-shell/test/approvals.spec.ts)、[cux-phase-c-stream-approval-suggestions.spec.ts](../../apps/sage-shell/test/cux-phase-c-stream-approval-suggestions.spec.ts) 与 [cux-phase-c-suggestions-ui.spec.tsx](../../apps/sage-shell/test/product-app/cux-phase-c-suggestions-ui.spec.tsx) 全绿。
- **实施方案**：main 从工具参数推导 `summary: { action, target, scope }`（`target` 仅 basename 或域名，`<= 120` 字，不得含绝对路径、命令原文或凭据）；`SessionActionDock` 优先消费后端摘要，`null` 时退回本地推导。
- **Red → Green**：注入含 token/绝对路径的工具参数断言绝不外露。
- **锁点**：L2（串行第 1 位）、L3。

### CUX-14 · 模型生成后续建议（B4 · 已完成 `done` · 2026-12-02）

- **依赖**：CUX-08（并在 L2 排在 CUX-13 之后）。
- **对应**：规格 §6（#12）；原 `C15`。
- **允许文件**：`M/main-session-ux-wiring.ts`、`AS/route-skeleton.ts`、`AS/contracts.ts`、L2 两表、`S/session-suggestions.tsx`、`P/settings/` 文案、对应单测。
- **交付证据（[ADR-0601](../adr/ADR-0601.md) D3）**：新建 [session-suggestions.ts](../../apps/sage-shell/src/main/session/session-suggestions.ts) 与 [use-session-suggestions.ts](../../apps/sage-shell/src/product/app/desktop/session/use-session-suggestions.ts)，登记 `'session.suggestions.generate'` 至 `PROJECTION_READ_OPERATIONS`（21 项）、`route-authority-matrix.json`（97 路径 / 109 记录 / 17 只读）、`trial-organization-policy.template.json`（85 条）及 provisioning 样本文档（88 条）；补回 [settings-controller.ts](../../apps/sage-shell/src/product/app/desktop/settings/settings-controller.ts) `saveGeneral` 与 [settings-view.tsx](../../apps/sage-shell/src/product/app/desktop/settings/settings-view.tsx)「额外使用少量模型额度」说明；真机大模型连通与原型帧 `2273:2` 截图留待后续视觉补验。
- **实施方案**：新增 `POST /.sage/session/suggestions`（仅 `complete` 回合且 `promptSuggestions !== false` 时每回合最多请求 1 次，10s 超时，内存缓存）；生成 2–3 条 ≤ 24 字业务建议，经禁词过滤后交付前端；设置页补明「额外使用少量模型额度」。
- **Red → Green**：偏好关闭零请求；`incomplete` 回合零请求；建议文本过禁词门禁；用量记入本机统计。
- **锁点**：L2（串行第 2 位）、L3。

### CUX-15 · 侧栏「等你处理」聚合、系统通知直达与 A12 捎带（B5 · 已完成 `done` · 2026-12-02）

- **依赖**：CUX-08、CUX-12（并在 L2 排在 CUX-14 之后）。
- **对应**：规格 §6（#15）；原 `C16`。
- **允许文件**：`M/main-session-ux-wiring.ts`、`M/notification/`、`AS/route-skeleton.ts`、L2 两表、`P/desktop-sidebar-shell.tsx`（先拆，现 767 行）、`P/sidebar-attention.tsx`（新）、`P/page.tsx`、必要时 `protocol.ts` + `host/bridge-endpoints.ts`。
- **交付证据（[ADR-0602](../adr/ADR-0602.md) D1）**：新增 [session-attention.ts](../../apps/sage-shell/src/main/session/session-attention.ts) 与 `GET /.sage/attention`（`route-authority-matrix.json` `98` 路径 / `110` 记录 / `45` `local-system`），修复 [local-system-runners.ts](../../apps/sage-shell/src/main/local-system-runners.ts) `isAttentionSummaryView` 字典序校验缺陷；扩展 [notification-delivery.ts](../../apps/sage-shell/src/main/notification/notification-delivery.ts)、[notification-runtime.ts](../../apps/sage-shell/src/main/notification/notification-runtime.ts) 与 [session-ux-wiring.ts](../../apps/sage-shell/src/main/session/session-ux-wiring.ts)（`dispatchAttentionDeepLink`）；新建 [sidebar-attention.tsx](../../apps/sage-shell/src/product/app/desktop/ui/sidebar-attention.tsx) 与 [use-attention-deeplink.ts](../../apps/sage-shell/src/product/app/desktop/session/use-attention-deeplink.ts) 接入侧栏「等你处理 n」、任务行 `待确认`/`待回答`/`没有完成` 徽标与 Action Dock 聚焦，并通过 [cux-phase-c-attention-preset-steer.spec.ts](../../apps/sage-shell/test/cux-phase-c-attention-preset-steer.spec.ts) 与 [cux-phase-c-attention-steer-ui.spec.tsx](../../apps/sage-shell/test/product-app/cux-phase-c-attention-steer-ui.spec.tsx) 验证跨任务聚合排序、通知深链及 A12 未接通 MCP 零工具泄漏与「即将推出」诚实文案。
- **实施方案**：
  1. 新增 `GET /.sage/attention` 跨 matter 汇总 pending 审批、澄清、失败。
  2. 侧栏顶部新增 `等你处理 n` 固定入口（`n=0` 隐藏）与任务行语义徽标（待确认 / 待回答 / 没有完成），按「审批 → 澄清 → 失败」排序。
  3. OS 通知点击携带 `matterRef + requestId` 深链，直达对应任务并滚动聚焦 Action Dock。
  4. **A12 捎带验收**：未接通连接器不进入提示词，未落地入口隐藏或明确标「即将推出」。
- **Red → Green**：跨任务计数组合准确，处理后 ≤ 1 轮询周期更新，通知深链直达可截图验证。
- **锁点**：L1（可能）、L2（串行第 3 位）、L3。

### CUX-16 · 首轮选专家服务端持久化与标题重命名路由对齐复核（B6 + C14 复核 · 已完成 `done` · 2026-12-02）

- **依赖**：CUX-03（并在 L2 排在 CUX-15 之后）。
- **对应**：规格 §6（#1, #13）、§8.1（C11）；原 `C17` + `C14` 复核。
- **允许文件**：`M/session/session-prompt-*.ts`、`M/main-session-ux-wiring.ts`、`AS/contracts.ts`、`AS/route-skeleton.ts`、L2 两表、`P/composer/composer-expert-picker.tsx`、`S/session-transport.ts`。
- **交付证据（[ADR-0602](../adr/ADR-0602.md) D2）**：`POST /.sage/session/send` 放行可选 `agentPreset`（正则与 `<= 4096B` 限制），[session-channel.ts](../../apps/sage-shell/src/main/session/session-channel.ts) `ensureSessionTracked`（`1,035 < 1,060` 行）仅在首轮创建持久化 `activePresetId` 并忽略二轮切换/剥离遗留前缀；前端经 [session-transport.ts](../../apps/sage-shell/src/product/app/desktop/session/session-transport.ts)、[use-quick-start.ts](../../apps/sage-shell/src/product/app/desktop/composer/use-quick-start.ts) 直接 JSON 传参且已建会话在 [composer-expert-picker.tsx](../../apps/sage-shell/src/product/app/desktop/composer/composer-expert-picker.tsx) / [composer-bindings-row.tsx](../../apps/sage-shell/src/product/app/desktop/composer/composer-bindings-row.tsx) / [composer-context-extras.tsx](../../apps/sage-shell/src/product/app/desktop/composer/composer-context-extras.tsx) 锁为只读（「专家在任务开始时确定」）；[session-ux-wiring.ts](../../apps/sage-shell/src/main/session/session-ux-wiring.ts) 完成 `sessionTitle` <-> `matterAdminRename` 双端标题同步并补齐双侧单测。
- **实施方案**：
  1. `/.sage/session/send` 支持可选 `agentPreset`，仅在 `ensureSession` 首次创建时写入绑定（不依赖前端拼接 `[@preset:xxx]` 前缀，后端保留兼容）；创建后后续轮次忽略变更，输入框「专家」入口锁为只读并提示「专家在任务开始时确定」（C11）。
  2. 复核 `X-C14` 已接线的 `POST /.sage/session/title` 在新主列顶栏与侧栏任务树的双端同步一致性，补齐缺失边界单测。
- **Red → Green**：请求体 ≤ 4096 字节；第二轮切换 `agentPreset` 被服务端忽略且返回原值；标题修改侧栏/顶栏实时同步。
- **锁点**：L2（串行第 4 位）、L3。

### CUX-17 · 运行中「插话」模式切换（B7 · 已完成 `done` · 2026-12-02）

- **依赖**：CUX-08。
- **对应**：规格 §6（#13）；原 `C18`。
- **允许文件**：`P/composer/desktop-composer.tsx`、`P/composer/composer-state.ts`、`S/session-transport.ts`、对应单测。
- **交付证据（[ADR-0602](../adr/ADR-0602.md) D3）**：抽离 [composer-chip-strip.tsx](../../apps/sage-shell/src/product/app/desktop/composer/composer-chip-strip.tsx) 将 [desktop-composer.tsx](../../apps/sage-shell/src/product/app/desktop/composer/desktop-composer.tsx) 降至 `755 < 800` 行；运行且未暂停且草稿非空时并行渲染「插话」（`data-composer-action="steer"`）与「追加到队列」，经 `midTurnFollowup` 走 `mode: 'steer'`，暂停态与空闲态隐藏「插话」，队列 `position: 'steering'` 行渲染 `插队` 徽标与不可编辑锁，前后端单测全绿。
- **实施方案**：任务运行且输入非空时，发送区主按钮为「加入队列」，副按钮出现「插话」（发送 `mode: 'steer'`）；排队条显示 `插队` 徽标与锁定提示；暂停态隐藏「插话」。
- **Red → Green**：`steer` 被 accepted 后下一轮模型上下文包含该输入；暂停态不渲染插话按钮。
- **锁点**：L3。

---

## 附：规格与 45 帧映射索引

| 规格章节 | 对应票据 |
| --- | --- |
| §3 视觉层次、4px 栅格、线性图标 | CUX-01、CUX-03 |
| §4 流式无缝交接、rAF 节流、MarkdownText、B1 | CUX-02、CUX-03、CUX-12 |
| §5 统一节点模型与注册表 v2 | CUX-04、CUX-08 |
| §6 #1–#6 顶栏/气泡/状态条/答案/成果/并行 | CUX-03、CUX-04、CUX-08、CUX-09 |
| §6 #7–#8 验收 8 态 / Playbook 4 态 / 审核 5 态 | CUX-06、CUX-08 |
| §6 #9–#11 Action Dock / 估算 9 态 / 回执 / 失败 | CUX-05、CUX-08、CUX-13 |
| §6 #12–#15 建议 / 输入舱 / 右栏 6-Tab / 侧聊 / 空态与长会话 | CUX-06、CUX-07、CUX-09、CUX-10、CUX-14–17 |
| §7–§9 禁词门禁 / C1–C12 / 45 帧总验 | CUX-03、CUX-08、CUX-11 |
