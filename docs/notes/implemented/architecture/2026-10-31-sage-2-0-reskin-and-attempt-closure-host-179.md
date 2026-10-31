---
title: Sage 2.0 品牌换壳、Attempt 永久锁死根因修复与 179/179 Host 真机证据闭环
doc_type: architecture
module: sage-shell
topic: sage-2-0-reskin-and-attempt-closure
status: stable
created: 2026-10-31
updated: 2026-10-31
owner: self
source: human+ai
---

# Sage 2.0 品牌换壳、Attempt 永久锁死根因修复与 179/179 Host 真机证据闭环

- 日期：2026-10-31
- 决策：[ADR-0428](../../../adr/ADR-0428.md)
- 相关：[ADR-0427](../../../adr/ADR-0427.md)、[ADR-0399](../../../adr/ADR-0399.md)、[ADR-0293](../../../adr/ADR-0293.md)、[ADR-0296](../../../adr/ADR-0296.md)

## Problem

1. **桌面品牌视觉与数字员工目录尚未对齐 Sage 2.0 设计规范**：
   - `src/product/theme-tokens.ts` 仍停留在旧版暖米灰配色，未落地 Sage 2.0 品牌色系（浅色主题 `#F1F7FC` 浅蓝侧栏 + `#FFFFFF` 纯白画布；深色主题 `#000000` 纯黑画布 + `#0D0D0F` 侧栏 + `#151517` 卡片；跨双主题浅蓝主按钮深色文字 `#14243A`）。
   - `assets/experts/avatars/` 下的 53 位数字员工头像仍为 64×64 缩略图，专家页未按 4 列标准网格（88×88px 头像、职位优先、完整使命、工作风格标签、底部满宽胶囊「对话」按钮）及 128×128px 员工资料详情页呈现，点击「对话」未带入岗位交办提示词并跳转至新任务工作台。
   - 全页面 59 视图存在 6 处几何与交互瑕疵（员工资料页 128px 头像未约束尺寸、侧栏账户菜单横向溢出、弹窗圆形发送按钮文字竖排折行、`<fieldset class="page-tools">` 浏览器默认凹槽边框、设置页任务回顾第 5 子项越界、Composer 二级子菜单向下遮挡输入区）。

2. **主进程与 Host 桥存在三处导致 matter 永久锁死或长回合误报 `idle` 的根因缺陷（TB-01 / TB-02 / TB-03）**：
   - **TB-01（`interrupted` 结束边永不收口）**：当进程崩溃或被信号中断后，基座 `cold-read.ts:16` 仅在内存中合成 `turn/end (reason: 'interrupted')`，不写回物理日志。而 `src/main/session-turn-close.ts:45` 的 `FAILURE_KINDS` 仅包含 `['error', 'max-tokens', 'aborted']`，不含 `'interrupted'`，且第 214 行强制要求物理落盘证明 `readPersistedTurnEnd`。结果 `close()` 恒返回 `false`，active attempt 永远无法关闭，后续一切发送均在 `persistence` 阶段被拒（`protected-effect-unavailable`）。
   - **TB-02（可证明未发出的请求占用 open attempt）**：当 Host 在调用 `session/prompt` 前未就绪（抛出 `PROVABLY_NOT_SENT_BRIDGE_CODES`）或绑定写入失败（返回 `session-binding-outcome-unknown`）时，prompt 确定未离开 shell，但 `src/main/session-prompt-dispatch.ts:310-327` 一律调用 `answerUnknownForRequest()` 保留 open attempt。由于没有任何真实回合产生结束边，reconcile 永远是 no-op，matter 永久锁死。
   - **TB-03（超过 50 条消息的长回合截断 `turn/start`）**：`src/host/bridge-endpoints.ts:1825` 调用 `session/follow` 未传 `turnWindow`，基座默认按 50 条消息截断快照。当单轮回合工具调用与消息超过 50 条时，`turn/start` 被截出窗口，`foldSessionFrames` 将执行中的回合误报为 `execution: 'idle'`。

3. **ADR-0427 撤回后的 35 行 `required + pending` Host 证据缺口**：
   - `test/support/packaged-first-run-evidence.mjs` 仅落盘 `send / host / turn / stream / observedRoutes`，未落盘 `runningObserved`、`writingObserved`、`turnProcess`、`actions`、`artifacts`、`rowFacts` 及失败回合（`expectedOutcome: 'failed'`）结构，且 35 行需要在重新打包的 trial `Sage.app` 上完成真实回合与 UI 交互取证。

## Decision

1. **D1 · 落地 Sage 2.0 品牌主题、53 位 512×512 数字员工头像与 59 视图零缺陷布局**：
   - 更新 `src/product/theme-tokens.ts` 语义变量表与浅/深色主题色板，将 WCAG 对比度豁免项从浅色 45 / 深色 30 压降至浅色 28 / 深色 16。
   - 迁入 32 枚 `24×24`（`strokeWidth="1.6"`）线性图标与 `<SageBrandLogo />` / `<SageBrandMark />`，替换全部 53 张 512×512 WebP 头像（SHA-256 100% 匹配），实现 4 列专家卡片、员工资料详情页及选项 B（点击「对话」自动将专家交办提示词填入 Composer 草稿并跳转至「新任务」）。
   - 修复全桌面 59 视图 MECE 截图审计发现的 6 处几何/遮挡问题，实测横向溢出 0、越界控件 0、同级遮挡 0。

2. **D2 · 修复 TB-01 / TB-02 / TB-03，根除 attempt 永久锁死与长回合快照截断**：
   - `src/main/session-turn-close.ts`：将 `'interrupted'` 加入 `FAILURE_KINDS`；当 `endKind === 'interrupted'` 时跳过物理 `readPersistedTurnEnd` 校验（`hasMatchingTurn` 已通过 `readDurablePage` 证明请求与合成结束边的绑定），同步更新 `scripts/gates/sage-route-authority.mjs:1505`。
   - `src/main/session-channel.ts` 与 `src/main/session-prompt-dispatch.ts`：导出 `PROVABLY_NOT_SENT_BRIDGE_CODES`；在 `session.send` 分支中对命中该集合的错误及 `session-binding-outcome-unknown` 调 `failSendForRequest(code)` 立即将 attempt 记为 `attempt-failed` 释放锁，仅对真正不确定的发送中断保留 `outcome-unknown`。
   - `src/host/bridge-endpoints.ts`：在 `session/follow` 传入 `turnWindow: { minMessages: 1, minTurns: 1 }`，确保当前活动回合的 `turn/start` 始终保留在快照窗口内。

3. **D3 · 扩容 `buildHostTurnEvidence` 并在 packaged `Sage.app` 完成全部 35 行真机取证，达成 `179 / 179` 闭环**：
   - 在 `test/support/packaged-first-run-evidence.mjs` 保持 `schemaVersion: 2`，新增 `runningObserved`、`writingObserved`、`turnProcess`、`actions`、`artifacts`、`rowFacts` 及 `expectedOutcome: 'failed' | 'interrupted' | 'ui-read'`，并在 `desensitization.retained` 补入 `'observedRoutes'`。
   - 重新构建并装配 `packaging-sage/staging/Sage.app`，在隔离 fresh root（`0700`）下通过真实模型回合与真实 UI 点击产出全部 35 行 `docs/notes/implemented/packaging/evidence/2026-10-30-*-host-turn.json`（含 `QDR.P02.search.empty` 与 `QDR.S12.failure.{quota,throttled,license,network,credential}`），更新 `docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json` 与 `INTEGRATED_BASELINE`，达成 `integrated: 179 / 179`（100.0%）。

4. **D4 · 收敛全部 55 条 `*.scope.unexpanded` 组级伞行为 `not-applicable`，清零全表 `unreviewed / pending / blocked`**：
   - 矩阵中的 55 条 `*.scope.unexpanded` 行均为 catalog 的 `static-only` 组级目录占位，按 ADR-0379 D1 不承载独立 UI。当 179 条 `required` 叶行 100% 达成 `integrated` 后，继续保留伞行的 `applicability: "unreviewed"` 与 `applicationService.status: "blocked"` 会在巡检中制造 55 条虚假阻塞。
   - 按 ADR-0283 D1 门槛，将 55 条伞行按三类实证理由逐行改判为 `applicability: "not-applicable"`、`integrationStatus: "not-applicable"`（`notApplicableDecisionRef: "docs/adr/ADR-0428.md"`）：
     - **31 条已展开组伞行**：组内全部 155 条具体叶状态已 100% `integrated`，逐行 `notApplicableRationale` 列出该组已闭环叶行 ID。
     - **12 条零叶但已由默认桌面组件与相邻组叶行合并承载的伞行**（`P12, P15, O10, O11, O13, S03, S04, S06, S11, M04, A03, A04`）：逐行点名承载该能力的主进程模块、路由与已闭环叶行。
     - **12 条零叶且已由设置页/专家页入口覆盖或属二期独立立项的伞行**（`P05, P10, P11, P17, O03, O05, O06, O07, O09, O14, S09, A06`）：逐行点名已覆盖的首版入口叶行及二期新 ADR + 新叶行收编规则。
   - 收敛后全表 237 行：`integrated: 179`，`not-applicable: 58`，`pending: 0`，`blocked: 0`，`unreviewed: 0`。

5. **D5 · 一次性收口 43 项授权表，打通澄清回答、全局搜索、计划模式、侧聊四动作、附件上传/取消与已发消息编辑重发端到端闭环**：
   - `src/main/action-authority-table.ts` 与 `config/trial-organization-policy.template.json`：注册 `session.clarification.answer`（`actionScope: 'session.clarification'`, `effectClass: 'local-write'`, `requiresDecision: false`）。
   - `src/appservice/composition.ts:1300`：在 `sessionClarificationAnswer` 中通过 `admitSessionCorePrecheck` 验证前置四步（caller → context → candidate → identity/policy），通过后直接调用 `options.sessionClarificationAnswer(request)` 向等待中的 `ask_user` 工具投递答案，不再因 active attempt 互斥而拒绝。
   - `src/main/app-service.ts:677`：在 `matchCandidate` 中当 `candidate.collection === 'search' && options.search !== undefined` 时返回 `{ state: 'allowed', value: { candidateRef: 'collection:search' } }`，打通本地事项与 Host 会话全文搜索。
   - `scripts/notify-feishu-progress.mjs:40`：`dimensionReading` 过滤维度级 `not-applicable` 行，使五维读数分母与注释「N/A 行不进分母」严格一致。
   - `src/main/action-authority-table.ts`、`config/trial-organization-policy.template.json` 与 [Fresh-Root Provisioning Note](../security/2026-10-15-fresh-root-provisioning-p0-5-t3.md)：一次性完成 43 条表内 + 3 条表外 + 19 条读取（65 条）三方对账。
   - `src/main/index.ts`、`src/appservice/composition.ts` 与 `src/product/app/desktop/`：打通计划模式切换（`plan-mode.ts`）、侧聊四动作（`side-chats.ts`）、附件上传/取消（`attachments.ts`）、已发消息编辑保存/重发/核对（`session-edits.ts`）、技能选择携带、知识中心刷新与回复复制的端到端闭环。

## Alternatives considered

- **通过通用「重置卡死会话」按钮掩盖 TB-01 / TB-02**：属于症状层补丁（P-52），未解决合成 `interrupted` 边与未发出请求占用 attempt 的状态机根因，否决。
- **在 `session-channel.ts` 用 `hasMore` 多页回溯替代 `turnWindow`**：基座 `0.2.0-rc.2` 的 `session/follow` 原生支持 `turnWindow: { minMessages: 1, minTurns: 1 }`，一行参数即可保证 `turn/start` 不被截断，无需每次读取额外翻页，否决。
- **将 `QDR.S12.failure.*` 或 `QDR.P06.settings.models.*` 重新改判为 `not-applicable`**：它们均引用 `HOST_BRIDGE_ROUTES` 中的桥接路由（违反 ADR-0427 D1），且均可由 packaged `Sage.app` 真实触发并取证，故全部以真实 packaged 证据闭合。

## Consequences

- 桌面端 59 个视图（含全部主页面、交互弹窗与 24 个设置子页）完成 Sage 2.0 品牌换壳并通过 MECE 几何审计。
- 崩溃中断回合、Host 未就绪发送与超 50 条消息长回合均能正常收口与追问，不再锁死 matter。
- 交付矩阵 `179 / 179 required` 行全部达成 `integrated`（`sage-sanbao-state-matrix: PASS (237 rows; integrated 179)`）。
