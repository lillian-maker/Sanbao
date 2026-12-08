---
title: Sage 桌面端全景审计收口、Stitch 2.7 圆角对话框重设计与发版闭环规格（to-spec）
doc_type: architecture
module: sage-shell
topic: sage-full-closure-and-stitch-redesign
status: accepted
created: 2026-12-08
updated: 2026-12-08
owner: self
source: human+ai
---

# Sage 桌面端全景审计收口、Stitch 2.7 圆角对话框重设计与发版闭环规格

- 日期：2026-12-08
- 状态：accepted（落实于 [ADR-0642](../adr/ADR-0642.md)）
- 决策记录：[Note](../notes/implemented/surface/2026-12-08-sage-full-closure-and-stitch-dialog-redesign.md)
- 执行票据：[2026-12-08-sage-full-closure-and-stitch-redesign-tickets.md](../plans/2026-12-08-sage-full-closure-and-stitch-redesign-tickets.md)
- 并行权威基线：
  - 唯一桌面拓扑与左侧导航权威：Figma `dnmr3E1NLP19pX3X3ZSRxo` 与 [出货壳层契约](2026-11-09-figma-final-surface-contract.json)（[ADR-0631](../adr/ADR-0631.md)）。
  - 视觉令牌、圆角与交互工艺单点契约：[apps/sage-shell/DESIGN.md](../../apps/sage-shell/DESIGN.md)（v2.7）与 [Stitch 设计系统资产](../../assets/stitch-design-system/README.md)。
  - 前序已收口里程碑：[ADR-0634](../adr/ADR-0634.md)（Gate 0 运行时收口与 53 席懒挂载）、[ADR-0635](../adr/ADR-0635.md)–[ADR-0641](../adr/ADR-0641.md)（UI/UX Wave 1–4 与 Track 4A/4B）、[UI/UX 波次总计划](../plans/2026-12-07-sage-uiux-craft-waves-plan.md)。

---

## 1. 三源交叉审计对账矩阵（截至 `HEAD = d7c9a72bd`）

本规格整合三份基线一手事实，消除旧快照误判：

1. **基线 A（本会话已交付波次）**：`UX-W1`（`3f302dd8a`）→ `UX-W2`（`c915c4014`）→ `UX-W2.5`（`fc2bc8bc1`）→ `UX-W3`（`0fcd58887`）→ `UX-W4`（`700aa9992`）→ `Track 4A/4B`（`72b670cf5`）→ 实机 8 场景 CDP 像素巡检修复（`d7c9a72bd`）。
2. **基线 B（69 项全景 UX 审计）**：核查 69 项体验指标在 `d7c9a72bd` 上的真实残余尾项与实机暴露的视觉几何缺陷（特别是默认主题下对话框、输入框、气泡与浮层无圆角问题）。
3. **基线 C（发版全量审计报告 `6ab72f7f7`）**：逐项核对 `6ab72f7f7..d7c9a72bd` 期间由 [ADR-0634](../adr/ADR-0634.md)（`38be8cd5f`、`c91c3c350`）已闭合项与仍待收口项。

### 1.1 全量缺口逐项核销表

| 编号 / 来源 | 审计议题 | `d7c9a72bd` 实测状态 | 归属波次 / 票据 | 权威证据或本次动作 |
| --- | --- | :---: | --- | --- |
| **F-01**（发版审计） | `i18n.english-pack` 虚标 `wired`、`auth.oidc-cloud` 文案过期 | **已闭合** | `ADR-0634` D1 | `feature-gate.ts` 已回调 `deferred` 并校准说明 |
| **F-02**（发版审计） | Hybrid RAG `createEmbeddingClient` 运行时未接线 | **已闭合** | `ADR-0634` D1 | `SAGE_EMBEDDING_*` 已入 `env-registry.ts` 并接通入库与检索 |
| **F-03**（发版审计） | macOS `LaunchAgent` `wakeWhenClosed` 未接通 UI/启动唤醒 | **已闭合** | `ADR-0634` D1 | 已接通 `AutomationForm`、Store 与 `--automation-wake` |
| **F-04**（发版审计） | 飞书 `WSClient` 二进制 `pbbp2.Frame` Protobuf/Gzip 未解帧 | **已闭合** | `ADR-0634` D1 | 零依赖 `pbbp2.Frame` + 有界 Gzip + Ping/ACK 已实机验通 |
| **F-06**（发版审计） | 记忆提炼 `distillModel` 未透传 `session/select-model` | **已闭合** | `ADR-0634` D1 | 提炼首轮前已按配置调用 `session/select-model` |
| **W-02**（发版审计） | 53 席专家预设启动期全量挂载占 `~83 MB` 常驻内存 | **已闭合** | `ADR-0634` D4 | 折叠至 60 行按需单飞挂载，Host 常驻实降 `79.1 MB` |
| **W-03**（发版审计） | `TokenVault` 未落盘，重启丢失打包态 OIDC 会话 | **已闭合** | `ADR-0634` D3 | `DATA_FILES.authoritySessionVault` + `safeStorage` 已落地 |
| **W-04**（发版审计） | 缺少 `content-audit` / `kb-agent-qa-prod` 预设与 `-prod` 归一化 | **已闭合** | `ADR-0634` D2 | 三大业务 MCP 预设、`review_*` 读写分层与 28 席绑定已完备 |
| **W-05**（发版审计） | 编排页与收件分诊条缺少主题响应式 `ExpertPortrait` | **已闭合** | `ADR-0634` D2 | `orchestration-page.tsx` 与 `inbox-triage-and-funnel.tsx` 已接入 |
| **UX-Dialog**（实机视觉） | 默认 `fashion-editorial` 下模态弹窗、设置/MCP 弹窗、聊天输入区、用户气泡、审批坞、菜单与胶囊被压成 `3px` 近直角方框 | **待收口** | **SRG-W1 / SRG-01** | Stitch 2.7 重设计：提升 `--sage-radius` 至 `10px`，固化 `6/10/14/999px` 四层结构圆角与弹窗头/体/底解剖层级 |
| **UX-#46**（69 项审计） | 流式回复位于 `.sage-node-slot` 之外，落盘瞬间整棵 DOM 卸载重建丢失文字选区 | **待收口** | **SRG-W1 / SRG-02** | 流式气泡并入确定性 `t{N}:answer` `.sage-node-slot`，落盘原地调和 |
| **UX-#3/#14/#15**（69 项审计） | 按事项分桶草稿、`commandRecents` 与侧栏折叠态仅存 `window.name`，应用冷重启全丢 | **待收口** | **SRG-W1 / SRG-03** | `sage.settings.v1` 新增有界 `uiSession` 族（零新路由、零 `localStorage`），冷启动水合 + 防抖密封持久化 |
| **UX-#13/#67/#69**（69 项审计） | 无协作流程时新建自动化默认落入阻塞 `playbook` 模式；首页开工 7 段只读草案误写「确认前可编辑」 | **待收口** | **SRG-W1 / SRG-04** | 空流程新建自动切 `instruction` 模式；校准开工确认卡诚实说明文案 |
| **F-05**（发版审计） | `write-update-manifest.mjs` 无打包脚本产出 Squirrel `.zip` 并串联生成 `latest-mac.json` | **待收口** | **SRG-W2 / SRG-05** | 新增 `packaging-sage/release-update-feed.sh` 并在 `notarize.sh` 支持受控串联与单测锁死 |
| **W-06**（发版审计） | 跨境试点技能包（季度策略/属性分析/A-B 测试/利益冲突核查）仅在 `assets/experts/pilot-skills/`，未进入离线精选市场一键安装列表 | **待收口** | **SRG-W2 / SRG-06** | 将 4 项高价值跨境试点技能并入 `CURATED_MARKET_SKILLS` 供离线一键安装至 `<SAGE_ROOT>/skills/` |
| **W-01**（发版审计） | `0.2.4`（`fa82b7623`）后 50+ 提交尚未重打 `0.2.5` `Sage.app`/DMG 与多轮在环证据；`dsh-web-app`（`-43 MB`）待随下次矩阵重签移除 | **打包波次** | **SRG-W3 / SRG-07..08** | 代码收口后执行 `packaging-sage` `0.2.5` 装配签名验收与在环多轮取证；基座换代时同批裁剪 `dsh-web-app` |
| **W-07**（发版审计） | `BC-18`（`BR-03` 外部租户联调）、`BC-19`（Logto/Django/Email 云端）、`BC-22`（公网 Webhook/企微）、`assets/sage/manifest.json` 法务签认 | **外部前置** | **SRG-W4 / SRG-09..10** | Gate 1（内测）与 Gate 2（公开发布）分轨准入，外部凭据/域名/法务签认就绪后逐票核销 |

---

## 2. Stitch 2.7 视觉重设计规格：四层结构圆角与模态对话框体系（`SRG-01`）

### 2.1 根因剖析

1. **默认主题基础圆角过锐**：[theme-tokens.ts](../../apps/sage-shell/src/product/theme-tokens.ts) 中默认出货主题 `FASHION_EDITORIAL.radius` 设为 `'3px'`，在 Retina 屏幕上大尺寸容器（`440px–780px`）视觉等效于 `0px` 直角方框。
2. **弹窗与输入区被后序规则反向压平**：
   - [styles-overhaul.ts](../../apps/sage-shell/src/product/app/desktop/styles-overhaul.ts) 第 529 行 `.settings-modal { border-radius: var(--sage-radius) }` 覆盖了 `.sg-dialog` 的 `14px` 圆角，使模型配置、快捷键、知识库新建/删除、自动化新建/退出确认等全部弹窗退化为 `3px` 方框。
   - [styles.ts](../../apps/sage-shell/src/product/app/desktop/styles.ts) 第 549、563 行 `.mcp-form`（`role="dialog"`）与 `.mcp-discard` 直接绑定 `var(--sage-radius)`（`3px`）且缺少浮层阴影与头尾分隔线。
   - [styles-session.ts](../../apps/sage-shell/src/product/app/desktop/session/styles-session.ts) 第 195–204 行 `html[data-sage-style="fashion-editorial"]` 强制把主对话输入框 `.composer`、用户聊天气泡 `.sage-chat-user-bubble` / `.user-message > span`、审批坞 `.sage-action-dock`、侧聊抽屉 `.sage-side-chat-drawer`、账号菜单 `.sg-account-menu` 乃至胶囊芯片 `.composer-entry` / `.sage-suggestion-chip` / `.scroll-bottom-pill` / `.md-cite-chip` 全部压回 `3px`。

### 2.2 四层结构圆角不变量（跨全 5 套三元主题 + Legacy `dark`）

严格遵循 [DESIGN.md](../../apps/sage-shell/DESIGN.md) v2.7 与 `desktop-design-scale.spec.ts` 的 `6 / 10 / 14 / 999 px` 四档标尺：

1. **主题静息卡片圆角（`--sage-radius`）**：将 `FASHION_EDITORIAL.radius` 由 `'3px'` 升级为建筑感剪裁圆角 **`'10px'`**（与 `minimal-focus: 7px`、`comfortable-legible: 12px`、`sage: 14px`、`sharp-electric: 18px` 形成清晰而温润的五档几何梯度，且完全落在 `RADIUS_SCALE` 准入刻度上）。
2. **Tier 3 · 模态对话框、主输入舱与用户对话气泡（恒定 `14px`）**：
   - 覆盖范围：`.sg-dialog`、`.settings-modal`、`.knowledge-dialog`、`.automation-dialog`、`.search-dialog`、`.mcp-form`、`.mcp-discard`、`.sg-kickoff-card`、`.usage-card[role="dialog"]`、`.sage-side-chat-drawer`、`.sage-action-dock`、`.small-menu.account-menu`、`.sg-account-menu`、`.composer`、`.sage-chat-user-bubble`、`.user-message > span`。
   - 移除 `styles-session.ts` 中针对 `fashion-editorial` 将上述容器压扁为 `var(--sage-radius)` 的覆写，保留 `fashion-editorial` 的暖雪花石膏色板、石墨黑主按钮与朱砂红编辑标记（`.assistant-heading::before`）。
3. **Tier 2 · 浮动菜单、Popover 与结构化内嵌块（恒定 `10px`）**：
   - 覆盖范围：`.small-menu`（非账号大卡）、`.usage-menu`、`.composer-slash-menu`、`.model-selector-menu`、`.composer-advanced-popover`、`.ws-card-menu`、`.sg-popover`、`.sage-chat-card-l1`、`.sage-chat-card-l2`、`.sage-chat-turn-status`、`.md-code-block`、`.md-table-wrap`、`.reasoning-block`、`.send-button`。
4. **Tier 1 · 表单输入与按钮控件（恒定 `6px`）**：`input`、`select`、`textarea`、`.primary-button`、`.sg-button`、`.sg-button-secondary`、`.text-button`、`.icon-button`、`.sg-dialog-close`。
5. **Tier 4 · 语义胶囊与状态徽章（恒定 `999px`）**：`.composer-entry`、`.sage-suggestion-chip`、`.scroll-bottom-pill`、`.composer-steer-button`、`.md-cite-chip`、`.sage-tone-badge`、`.sg-facet-chip`、`.sg-switch`。

### 2.3 模态与确认对话框解剖规范（Dialog Anatomy）

所有模态与内联对话框统一具备三段式层次感：
- **外框与景深**：`border-radius: 14px`、`padding: 24px`（紧凑内嵌确认框保持 `20px–24px` 4px 栅格）、`border: 1px solid var(--sage-border)`、`box-shadow: var(--sage-shadow)`；背景板保持光学上提（`padding-bottom: 6vh`）与毛玻璃降级回退（`prefers-reduced-transparency` / `prefers-contrast` 自动切纯色实底）。
- **头部（Header）**：`.settings-modal-header`、`.knowledge-dialog-header`、`.mcp-form-header` 统一 `display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--sage-divider-hairline)`。
- **底部动作栏（Footer）**：`.sg-dialog-actions`、`.settings-modal-actions`、`.mcp-form-footer`、`.sg-kickoff-actions` 统一右对齐 `gap: 8px–12px` 并带 `padding-top: 12px; border-top: 1px solid var(--sage-divider-hairline)`，严格遵守单主按钮纪律。

### 2.4 Stitch V2 画布资产沉淀

- 通过 Stitch V2 MCP（`https://stitch.googleapis.com/mcp/v2`，项目 `projects/9802098687329149060` `Sage2.0`）同步根级 `DESIGN.md` v2.7，生成并下载桌面端重设计画屏 HTML/PNG 参考文件、W3C DTCG 令牌（`tokens.dtcg.json`）与 CSS 变量表（`tokens.css`）入库至 `assets/stitch-design-system/`，全流程零密钥落盘。

---

## 3. 状态连续性、交互诚实性与发版工程收口规格（`SRG-02` 至 `SRG-06`）

### 3.1 流式→落盘 DOM 对象恒常性（`SRG-02` / UX-#46）

- **现状缺陷**：[session-main-column.tsx](../../apps/sage-shell/src/product/app/desktop/session/session-main-column.tsx) 中 `hasLiveStream` 分支直接渲染裸 `<div className="assistant-message streaming-message sage-chat-answer">`，而落盘回合经 `renderConversationNodes` 包裹在 `<div key="t{turnIndex}:answer" className="sage-node-slot" data-node-kind="answer">` 内。当 `settling -> idle` 切换瞬间，React 销毁整棵流式子树并新建 `.sage-node-slot`，导致用户正在划选的文字选区丢失。
- **技术方案**：
  1. 计算当前流式回复对应的确定性槽位键 `liveAnswerNodeKey`：若 `visibleTurns` 末尾轮次尚无 `answer` 节点（首包或工具后生成中），取 `t${visibleTurns.length - 1}:answer`；若新一轮刚启动尚未进入 `turns` 投影，取 `t${visibleTurns.length}:answer`（与 `assembleConversation` 落盘后生成的 `node.key` 精确一致）。
  2. 将流式回复包裹在 `<div key={liveAnswerNodeKey} className="sage-node-slot" data-node-kind="answer">` 内，保持内部 `.assistant-message.sage-chat-answer` 元素类型与子结构一致，实现流式到落盘的原地 DOM 调和。

### 3.2 跨冷启动 UI 会话连续性（`SRG-03` / UX-#3, #14, #15）

- **架构约束**：严禁新增 `/.sage/*` 路由（保持已审计 `EXPECTED_ROUTES = 99`），严禁使用 `localStorage`（[ADR-0536](../adr/ADR-0536.md)），所有落盘文件必须在 `persistence/data-files.ts` 单写者账本内受控密封。
- **技术方案**：在既有 `sage.settings.v1`（`<SAGE_ROOT>/preferences/settings.v1`，`0600` 设备密钥密封，`POST /.sage/settings`）新增第七族 **`uiSession`**：
  - `draftsByMatter: Readonly<Record<string, string>>`：最多保留 `16` 个非空事项/首页草稿键，每键长度 `<= 128`，每条草稿文本上限 `8,192` 字符（总体积远低于 `settings.v1` `64 KB` 密封上限）。
  - `commandRecents: readonly string[]`：最近命令导航 ID 列表，最多 `8` 项，每项 `<= 64` 字符。
  - `sidebarCollapsed: boolean`：左侧栏收起态。
  - `expandedSidebarGroups: readonly string[]`：工作区树展开分组键，最多 `24` 项。
  - **兼容与回退**：旧版 `settings.v1` 无 `uiSession` 字段时 `readUiSessionSettingsValues(null)` 无损回退为空默认值，绝不触发 `settings-unreadable`；渲染端 `session-window-bag.ts` 启动时从 `/.sage/settings` 水合并对草稿/侧栏/最近命令变更执行 `600ms` 防抖异步写回，同时保留 `window.name` 同步热缓存以兼容同窗瞬时 `⌘R` 重载。

### 3.3 自动化表单默认模式与开工卡诚实文案（`SRG-04` / UX-#13, #67, #69）

1. **`AutomationForm` 空流程智能默认**：在 [automation-form.tsx](../../apps/sage-shell/src/product/app/desktop/automation/automation-form.tsx) 中，当 `editingDefinition === undefined` 且（`seedInstruction.trim() !== ''` 或 `playbooks !== undefined && playbooks.length === 0`）时，`seedContentMode` 默认设为 `'instruction'`（运行一段指令），消除新用户点击「新建自动化」即落入无协作流程阻塞态的摩擦。
2. **`KickoffPlanSections` 文案诚实对齐**：在 [desktop-home-content.tsx](../../apps/sage-shell/src/product/app/desktop/desktop-home-content.tsx) 中，将 7 段只读 AI 计划预览说明修正为 `以下为 AI 生成的 7 项执行计划草案供确认参考；交付物与责任方可在上方直接修改。`，做到所说即所得。

### 3.4 公证更新源 `.zip` 自动化与精选跨境技能入库（`SRG-05`、`SRG-06` / F-05, W-06）

1. **Squirrel.Mac 更新源串联脚本（`SRG-05`）**：新增 [packaging-sage/release-update-feed.sh](../../packaging-sage/release-update-feed.sh)，接收已公证钉票的 `Sage.app`、`Sage.app.notarization-receipt.json` 与 HTTPS 发布基址，使用 `ditto -c -k --keepParent` 产出 `packaging-sage/release/Sage-<version>-mac.zip` 并调用 [write-update-manifest.mjs](../../packaging-sage/scripts/write-update-manifest.mjs) 原子生成 `latest-mac.json`（含 `--plan` / `--execute` 双模与 fail-closed 校验证书/公证回执）。
2. **跨境试点技能进驻离线精选市场（`SRG-06`）**：在 [curated-skills.ts](../../apps/sage-shell/src/main/market/curated-skills.ts) 中收录 4 项核心试点技能（`ecommerce-quarterly-strategy` 跨境季度经营规划、`product-attribute-analyzer` 商品属性与卖点拆解、`ab-test-setup` 转化率 A/B 实验设计、`conflict-of-interest-check` 供应商与合规利益冲突核查），使卖家无需外网即可从「扩展 › 技能市场」一键物化至 `<SAGE_ROOT>/skills/` 并由 Host 热发现生效，同时保持签名 `runtimeDescriptorDigest` 零漂移。

---

## 4. 发版准入路线（Wave 3 打包取证与 Wave 4 外部解锁）

- **Gate 1（受控内测 `0.2.5` 放行线）**：`SRG-W1` + `SRG-W2` 合入且 `pnpm run gate:full` `63/63` 全绿后，执行 `SRG-W3`（重打 `0.2.5` `Sage.app` / 内测或公证 DMG + 归档 DeepSeek & 飞书 `BoBo` 在环多轮证据）。
- **Gate 2（公开发布 `1.0` 放行线）**：`SRG-W4` 四项外部前置（`BC-18` 三大业务 MCP 生产租户端到端签认、`BC-19` Logto/Django/账单云服务上线、`BC-22` 公网 HTTPS Webhook 出口/企微回调、`assets/sage/manifest.json` 商标法务终审）全部核销后，走 `notarize.sh` + `release-update-feed.sh` 正式放行。
