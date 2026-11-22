# Sage 桌面端 UI/UX 深度优化迭代计划

- 日期：2026-11-20
- 状态：计划冻结候选；架构全景证据见 `tmp/archify-architecture-sage-20261120/sage-architecture.html`（archify 3.2.0 渲染，validate/deliver/check/browser-check 全过，pin `ec350608`）
- 对象：`apps/sage-shell` 产品壳与 `packaging-sage` DMG 链；当前出货面 `Sage-0.1.16-internal-arm64.dmg`（本机自签内测，未公证）
- 约束：门禁为硬门槛（`pnpm run gate`）；`/.sage/*` 是 renderer 唯一数据合同；Sanbao 原型只读；非机械改动按 ADR-0015 留决策记录

## 1. 现状诊断（架构 → 产品问题）

### 1.1 架构事实（已核）

- 渲染层：React renderer（`src/product/app/desktop/`，约 160 个源文件），入口 `main.tsx → DesktopPage`，样式为手写 `styles.ts` + `theme-tokens.ts` 语义变量。
- 合同层：`/.sage/*` 81 条 route 权威矩阵（`src/appservice/route-authority-matrix.json`）；renderer 只消费 ViewState、提交 ActionIntent。
- 编排层：`src/appservice/` command pipeline；领域核 `src/domain/business-matter*`；持久化 `src/persistence/` event store + `src/main/*-store`。
- 宿主层：`src/host/` Capability Adapter（bridge-endpoints / handler / session-page / 各类 relay）；Harness Runtime = cordis host，npm `0.2.0-rc.2`。
- 打包层：`packaging-sage/` produce-inputs → assemble → sign-local → dmg → verify；DMG 窗口版式是卷名纯函数（ADR-0492）。
- 已有设计系统：`apps/sage-shell/DESIGN.md`（7 级字号 / 4 级圆角 / 语义色 / StatePanel / 话术三段式）；`desktop-copy-voice`、`desktop-design-scale` 门禁只减不增。
- 已有验收资产：`test/product-app/` 30+ 逐页 spec + 最新 CDP 功能页验收 harness（commit `ec350608`）。

### 1.2 产品问题（按用户目标反推）

| # | 问题 | 证据/推断 |
| --- | --- | --- |
| P1 | 会话面信息密度与可扫性未达标：消息流、工具活动、审批、产物、运行读数混排，"产品会说话"缺统一叙事 | `session-view.tsx` 729 行单文件、`session-*` 20+ 文件职责重叠；DESIGN.md 话术规则已有但执行面不均 |
| P2 | 交互组件（composer、expert picker、materials、plan-mode、parameter-field）状态与后端动作的对应关系不透明，禁用原因、进行中、失败重试缺统一表达 | composer-* 8 个入口组件 + `session-approvals` / `session-control-sections` 并存 |
| P3 | 页面族 MECE 缺口：静态页、子页、空/载/错/拒态没有逐页清单化验收，部分页面可能只有 fixture 级打通 | Sanbao 矩阵 237 行五维分离；UI 侧无等价"页面×状态"总账 |
| P4 | 前后端打通完整性未量化：UI 按钮/表单与 81 条 route 的覆盖对账缺失，死链、mock、未接线路径无法枚举 | 无 route↔UI 消费对账门禁（`sage-service-consumption` 只管 host 服务登记） |
| P5 | 首启/安装/登录面与主工作台语言不一致风险：first-run、onboarding、login、DMG 窗口分属三条链，话术与视觉未必同调 | 三者分处 renderer / packaging-sage 两个交付物 |
| P6 | 视觉层级：字号圆角已收敛，但间距、密度、层次手段（边框 vs 阴影）、动效说明性未成体系 | DESIGN.md 只定字号圆角颜色，没有 spacing/density/motion 章节 |

### 1.3 目标受众（沿用一致性合同，收敛为三档）

- 运营执行者：高频、要快——当前阻断、下一动作、产物。
- 责任人/审批者：要证据——revision、actionScope、风险、期限。
- 管理者：要进度——事项状态、失败原因、验收回执。
- 设计推论：默认密度给执行者，证据脉络给审批者，进度汇总给管理者；不做营销式 hero。

### 1.4 可用资源

- 代码资产：上述 renderer/appservice/host/domain/persistence 全链路已在仓内；53 席专家注册表、扩展市场、知识图谱、自动化、账单估算均有目录与 spec。
- 设计资产：`DESIGN.md`、`theme-tokens.ts`、Figma 参照（`assets/figma`）、Sanbao 原型 237 状态矩阵（只读证据）。
- 参考实现：assistant-ui（React 对话原语：Thread/Composer/Message parts、branch、edit、action bar、auto-scroll）、deepseek-ai/chat-demo（极简会话流、reasoning 折叠、markdown/代码块、深色模式）。
- 验证资产：vitest 逐页 spec、CDP 验收 harness、`pnpm run gate`、archify 图。

## 2. 目标与非目标

### 目标

1. MECE 覆盖：安装启动面、壳层导航、首页、会话面、事项面、能力面、知识协作面、运营面、设置面、状态面（空/载/错/拒/未接通）逐页达标。
2. 会话面重设计为一等公民：真实 streaming 输出、消息 parts（正文/推理/工具调用/产物引用）、审批与澄清内联、composer 状态完整。
3. 前后端打通可枚举：每个可见控件映射到 route/intent 或显式"即将支持"；无死链、无静默 mock。
4. 产品会说话：每屏状态文案回答"发生了什么/意味着什么/下一步点哪"；机器原因码只进 `data-reason`。

### 非目标

- 不改 `/.sage/*` 合同语义、不绕 Application Service、不动 harness 基座 pin。
- 不做营销页/官网；不追求像素级复刻 Sanbao；不为凑页数迁移 237 行矩阵外状态。
- 不把本机自签 DMG 表述为公开发布证据。

## 3. 迭代切片（按依赖与杠杆排序）

### W0 · 基线与总账（先行，约 1 个工作单元）

- 状态：**v1 完成（2026-11-20）** → [页面×状态总账](../specs/2026-11-20-sage-page-state-ledger.md)：19 页+3 前置面+会话工作台分母、91 route 对账（85 renderer 引用/8 待复核）、62 spec 覆盖映射；逐页 wired 细化随 W1–W7 回填。
- 用 CDP harness + dev 模式对全页面截图建档：`tmp/ui-audit-20261120/`（页面×视口×主题）。
- 建"页面×状态"总账：把 `test/product-app/*.spec.tsx` 覆盖、`Page` 联合、route-authority 81 条、Sanbao 237 行映射到一张 MECE 清单（落 `docs/specs/` 或计划附件）。
- 产出：每页标注 `wired / partial / fixture-only / dead`，作为 W1–W7 的分母。
- 验收：总账可机读；每个 `dead/partial` 有归属切片。

### W1 · 会话输出与交互组件（最高优先，用户点名）

- 状态：**阶段一完成（2026-11-20，ADR-0505）**：方向 A 居中 780px 会话列 + assistant 去卡片化、方向 C 顶栏六阶段导轨（`session-stage-rail.tsx`，投影推导）、composer `data-composer-state` 五态 + `sessionColumn` 窄化；证据面沿用 ArtifactRail 抽屉。新 spec 9 用例 + 会话族 262 用例全绿，typecheck/build 通过，预览实测 composer 状态迁移。
- **W8 已收口（2026-11-20，ADR-0513）**：投影层 `fold.turns` 有界 turn/part 流上 wire，`TurnStreamView` 按 turn 穿插 parts，审批按 callId、澄清按 runSeq+turn 锚内联流中，无锚者留 pending 条；`SessionReplyActions` 单实现，`session-view.tsx` 回落 800 行内。
- **W8-C 已收口（2026-11-20，ADR-0513 D5）**：`composerStatusLineOf` 六态诚实状态行 + `data-composer-status` + paused/blocked warning 描边。
- **未做（下阶段）**：真实后端全链路截图（需登录态，本环境不可达，标记待复核）。

范围：`session-view.tsx`、`session-message-items.tsx`、`session-process.tsx`、`session-rail-sections.tsx`、`session-artifact-rail.tsx`、`session-header-actions.tsx`、`session-control-sections.tsx`、`session-approvals.ts`、`session-transport.ts`、`session-controller.ts`、`desktop-composer.tsx` 及 `composer-*` 全家、`plan-mode.ts`、`session-compaction.ts`、`run-history-panel.ts`、`edit-drafts*`。

设计方向（综合 assistant-ui + deepseek chat-demo + 本仓证据优先语气）：

1. **消息流重构**：消息按 parts 渲染（assistant 正文 markdown / reasoning 折叠块 / tool-call 活动卡 / artifact 引用卡 / user 气泡）；streaming 增量合并，完成态给 action bar（复制 / 重试 / 分支 / 标记）；编辑重发走 composer 而非内联。
2. **活动叙事**：工具调用、审批请求、澄清问题、运行阶段统一为"活动条目"组件族：进行中 spinner + 已完成勾选 + 失败原因 + 重试入口；审批/澄清内联在流中对应位置，不再只在 rail。
3. **Composer 状态机**：idle / streaming / awaiting-approval / awaiting-clarification / failed / offline 六态视觉与文案；附件、expert、materials、context ring、plan-mode、bindings 收进可展开的"输入配方"区，默认收起保密度。
4. **右栏脉络**：证据→决定→动作→产物→回执脉络栏保留但收敛为可折叠抽屉（窄宽自动收），与消息流共享同一 projection，不造第二状态源。
5. **打通验证**：streaming 走真实 transport（核实 SSE/帧协议路径），断流/重连/取消/超时各有显式状态；每个按钮→route 对账进 W7 总账。

验收：会话页在真实后端下完成"提问→流式回答→工具活动→审批→产物→回执"全链路截图；`desktop-markdown`、composer、session 系列 spec 全绿；copy-voice/design-scale 不新增违规。

### W2 · 壳层、首页与导航

范围：`desktop-sidebar-shell.tsx`、`desktop-home-content.tsx`、`home-guide.ts`、`quick-start.ts`、`command-score.ts`、`search.ts`、`page.tsx` 路由。

- ~~导航按六域重排~~ **已裁决不重排（2026-11-20，用户确认）**：现「工作/资源」分组是 ADR-0491 D4 按做事流程的刻意设计且被 Figma 契约冻结；六域心智模型与「会话嵌套于事项」的事实冲突，重排属降级。导航保持现状，本切片做首页/命令面板/状态条。
- 首页改为"今日事项 + 阻断 + 下一动作"三段式，替代任何 hero/营销式布局；命令面板（command-score）补快捷键与最近项。
- 全局状态条：host 连接、模型路由、未读通知、同步状态常驻可见。

验收：首页三段式截图；导航顺序门禁绿；空库/有库两态。

### W3 · 事项闭环页面

范围：`new-matter.tsx`、`matter-partition-page.tsx`、`matter-admin-actions*`、`all-tasks-page.tsx`、`delivery-acceptance-card.tsx`、`domain-tickets-panel.tsx`、`matter-selection.ts`。

- 事项创建向导化（目标→证据→判据→责任角色四步，沿用 Sanbao `matter-create` 族 adapt 结论）。
- 事项详情=会话面复用：同一 ViewState 渲染，避免第二套详情页。
- 全部任务页做分组（进行中/待决定/待验收/失败可重试）+ 批量动作的确认流。

验收：创建→澄清→运行→产物→回执主链路真实走通（非 fixture）。

### W4 · 能力市场与专家

状态：**完成（2026-11-20，ADR-0509）**：FormField 统一表单字段契约（18 处迁移）、市场详情「获取」真实回执（onRecorded→知识库写结果）、MCP 卡徽标去重；专家卡不加能力徽标（无生命周期）；技能/连接器能力本体仍无安装治理链（后端缺口）。证据：form-field 2 + extensions W4 回执 2 + 相关 spec 203 用例、tsc 干净；DMG 实机走查待新机构建验收。

范围：`experts.tsx`、`expert-teams-page.tsx`、`new-expert-wizard-page.tsx`、`extensions-market.tsx`、`plugin-market.tsx`、`preset-skills*`、`mcp-form.tsx`、`model-selector.tsx`、`model-routes.ts`、`automation-form.tsx`、`automation-runs-panel.tsx`、`schedule-panel.tsx`。

- 市场/专家列表统一卡片语言：状态徽标（可用/需配置/不可用）、一键动作、详情抽屉。
- 表单族（MCP / 自动化 / 专家向导 / 模型路由）统一字段组件 `parameter-field` + 表达式校验 + 保存反馈三态。
- 每个"安装/启用"动作显示真实后端回执，不允许乐观假成功。

验收：市场→安装→配置→启用→会话内可用链路对至少 1 个真实能力走通。

### W5 · 知识、协作与运营面

状态：**完成（2026-11-20，ADR-0510）**：记忆台账两个不可逆删除（忘掉/丢弃）改 armed 两步确认；三态覆盖、设置五组导航、写→读回约定核实已由先前波次满足；device-local 列表不预建虚拟化。证据：memory-pane/evolution-loop spec 全绿、tsc 干净；逐页截图 visual-review 与 DMG 实机走查待新机构建验收。

范围：`knowledge-graph-view.tsx`、`collaboration-page.tsx`、`inbox-channels-section.tsx`、`notification-center-page.tsx`、`monitor-and-search-pages.tsx`、`observed-pages.tsx`、`orchestration-page.tsx`、`billing-estimate-section.tsx`、`diagnostics-export-section.tsx`、`route-metrics*`、`settings-*` 全家、`mobile-page.tsx`、`edit-drafts*`。

- 图谱/监控/编排等重页统一"总览→钻取"两级密度；长列表全部虚拟化或分页。
- 设置页分组：模型与凭证 / 外观与密度 / 数据与诊断 / 关于；危险操作二次确认。
- 每页补齐 StatePanel 三态（loading/empty/error+retry）。

验收：逐页截图过 visual-review；设置项与后端配置双向同步验证。

### W6 · 首启、登录与安装启动面

范围：`first-run-frame.tsx`、`onboarding-page.tsx`、`login-page.tsx`、`desktop-home-content` 首启分支、`packaging-sage/dmg-window`。

- 状态：**完成（2026-11-20，ADR-0507）**：三步重排为 欢迎(含主题)→接通模型(复用 InstanceCredentialCard)→业务与第一个任务；`first-run-copy.json` 文案同源 + `render-dmg-guide.mjs` 渲染 committed txt；登录拒达具名降级不报错误墙。证据：login-onboarding 13 + first-run-copy 2 + desktop-page 91 用例、dmg-window-layout-test PASS；真实 DMG 首启录屏与窗口截图待新机构建验收。
- 首启三步：欢迎→连接模型/凭证→第一个事项引导（可跳过但留入口）。
- 登录页只在需要时出现；离线/凭证缺失给可操作指引而非报错墙。
- DMG 窗口文案与应用内首启文案同源（同一 copy 常量源），版本号、内测声明准确。

验收：全新数据根首启录屏；DMG 窗口截图。

### W7 · 前后端打通总账与收口

状态：**完成（2026-11-20，ADR-0511）**：91 条 route 对账终判（5 常量消费/4 服务端权威 renderer 未消费具名登记/2 误报排除）、总账 16/23 行 wired+verified、反向对账由 sage-route-authority 门禁承载；零死链新增。遗留：4 条 route 记录 renderer 接入与 DMG 实机走查待后续排期/新机构建验收。

- route↔UI 对账：81 条 route 逐条标注消费页面与状态；反向每个可见控件标注 route/intent/disabled-reason。
- 死链清零或显式隐藏；fixture 标记（`projectionSource`）在 UI 上可辨。
- streaming/取消/重试/断线状态机全链路测试。
- 更新 `docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json` 进度与 `sage-product-progress-taxonomy` 台账。

验收：对账表入库；gate 全绿；`gate:strict` 无 skip。

## 4. 横切设计规范（所有切片共用）

1. **间距与密度**：新增 spacing/density token 章节进 `DESIGN.md`（候选：4px 基准、compact/comfortable 两档）；动效仅状态转移解释用途，`prefers-reduced-motion` 必须降级。
2. **层次手段唯一**：一个区块只用边框或阴影之一；卡片内不套卡片。
3. **话术**：每状态文案三段式；原因码只进 `data-reason`；禁用控件必给理由。
4. **组件复用**：消息 parts、活动条目、StatePanel、字段组件、确认流做成共享件，禁止页面级复制。
5. **门禁适配**：copy-voice/design-scale 只减不增——新文案先过 lint 再进页面；figma-surface-alignment 的导航定序/Page 联合/首页必备词改动须同步其事实源。
6. **留痕**：每个切片一篇 `docs/notes/{lifecycle}/{class}/` 决策记录 + ADR 登记（ADR-0015）；架构级选择（如消息 parts 模型、composer 状态机）单独 ADR。

## 5. 风险与取舍

| 风险 | 对策 |
| --- | --- |
| 会话面重构触碰 729 行主文件，回归面大 | 先 spec 兜底（desktop-markdown/session 系列），再按 parts 拆分；每步可独立回退 |
| 门禁冻结了部分视觉事实（字号/圆角/导航序） | 设计先行、门禁事实源同步更新；用户已明确"不要被门禁卡住"——门禁作为验收而非设计约束 |
| 237 行矩阵要求 UI 改动不伪升状态 | UI-only 改动不动矩阵行；功能接通时逐行更新五维证据 |
| assistant-ui 引入新依赖 vs 手写 renderer 现状 | 只取交互模式不引包（renderer 是自有 `/.sage/*` 合同，assistant-ui 运行时模型不兼容）；deepseek chat-demo 同理取样式与信息架构 |
| 前后端"完全打通"范围可能含后端缺口 | W0/W7 先把缺口枚举出来；后端新增能力单独排期，不在 UI 切片里隐式扩权 |

## 6. 建议执行顺序

W0（总账）→ W1（会话，用户最高优先）→ W2（壳与首页）→ W6（首启三件套，成本低收益快）→ W3（事项闭环）→ W4（能力面）→ W5（长尾页）→ W7（收口对账）。

每片完成标准：截图证据 + spec 绿 + gate 绿 + 决策记录入库。

## 7. 实机走查收口（2026-11-21 追加）

新机构建 `packaging-sage/release/Sage-0.1.16-internal-arm64.dmg`（源提交 `77f318bf`，W8 后代码）已完成签名与 DMG-06 验收（`accept-dmg.mjs` `passed:true`，首启+重启+知识库四阶段，证据 `packaging-sage/staging/acceptance/dmg06-w8/`）。

- **DMG-2 登录态全链路**：已登录 → composer 交办 → 开工确认卡（AI 计划草稿）→ 两回合真实运行（DeepSeek-V4.1-Flash）→ markdown 产物落盘（`~/Documents/Sage/未关联工作区/`）→ 交付验收版本锁定 `art-24dc9904`。W8 turn-stream/内联工具行/六态 composer/阶段导轨实机确认。
- **DMG-3 file-drop→poller→台账→UI**：渠道创建 → JSON 投递 → 30s 轮询入账 → 消息卡渲染 → 标已读回写 → 二次轮询 externalId 去重验证。
- **走查发现并修复**：收件两分区只在 mount 读 route，poller 写入后需切页重进——已按 [ADR-0514](../adr/ADR-0514.md) 挂 15s 兜底轮询（[Note](../notes/implemented/surface/2026-11-21-inbox-sections-poll-cadence.md)）。

遗留：~~inbox platform 适配器~~ → W9-A 已落地飞书适配器与凭据 resolve 缝（[ADR-0515](../adr/ADR-0515.md)），渠道 UI 已由 [ADR-0516](../adr/ADR-0516.md) 补齐（企微无诚实 poll API 保持具名不可用，真实租户联调为后续项）；actions 缝消费待命令 ports（ADR-0512 维持 consumer-deferred）；技能/连接器能力本体已由 [ADR-0517](../adr/ADR-0517.md) 裁定（连接器=MCP 行、技能=skill-filesystem 文件包、声明写降级回执、市场条目须带载荷）；W9-B-1 连接器安装链已落地（[Note](../notes/implemented/surface/2026-11-21-connector-market-install.md)），W9-B-2 技能安装链已落地（[Note](../notes/implemented/surface/2026-11-21-skill-install-materialization.md)：`<harnessHome>/skills/<id>/` 物化 + roster 按实体过滤），W9-B-3 目录载荷化已落地（[Note](../notes/implemented/surface/2026-11-21-market-catalog-install-payloads.md)：`market-catalog.ts` 类型化条目 + install payload，无载荷条目维持未接通）。W9-B 全部切片完成；「添加本机技能」文件夹导入已落地（[Note](../notes/implemented/surface/2026-11-21-local-skill-folder-import.md)：picker 读包 + files 载荷走 install-extension，缺 SKILL.md 具名拒绝）。

**dmg06-w9c 走查（2026-11-21 第二轮 DMG）**：本机技能 picker 两处真机独有缺陷修复（FileList 活引用快照 `9bf00176`、ref 未接线 `2c876308`）；`youtube-research` 实机安装→物化→权限→运行时 skill 工具调用 `probe-ok` 全链证实；市场 GitHub MCP「获取」暴露 packaged 死锁——local patch 写路径绕过代际事务致 descriptor 漂移、`matrix-pair-not-found` 永久拒发。已按 [ADR-0518](../adr/ADR-0518.md) 实现代际 remint（[Note](../notes/implemented/architecture/2026-11-21-generation-remint.md)）：clone+minter+reseal+activate、remint-context 封存 patch 摘要与 baseGeneration、启动 pairing 检测自愈、mcp 写路径串行化。packaged 实机复验已通过（dmg07-w10 安装副本）：保存→remint 代际激活→重启→发送过 matrix 门→删除→patch 文件删除→发送仍过门；验收中发现并修复 attestation 摘要格式（`sha256:` 前缀）与 reconcile 收养 remint 基座的 ping-pong（[Note](../notes/implemented/architecture/2026-11-22-generation-remint-reconcile.md)）。
