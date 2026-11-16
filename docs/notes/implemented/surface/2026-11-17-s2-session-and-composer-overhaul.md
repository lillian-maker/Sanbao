---
title: S2 动态会话层与 Composer 重构——气泡净化、一键重发、档案分页与附件自动上传
doc_type: architecture
module: sage-shell
topic: shell-uiux-overhaul-s2
status: stable
created: 2026-11-17
updated: 2026-11-17
owner: self
source: human+ai
---

# S2 动态会话层与 Composer 重构（ADR-0491 D17）

- 日期：2026-11-17
- 状态：已实现
- 决策记录：[ADR-0491](../../../adr/ADR-0491.md) D17
- 计划：[Sage 产品壳与桌面端 UI/UX 深度改良](../../../plans/2026-11-15-sage-shell-uiux-overhaul-plan.md)

## Problem

在真机多回合动态会话巡检与 Dimension 2 深度审计中发现以下交互断裂：

1. **思考过程摘要粘连与用户消息气泡注入头泄漏**：`ReasoningDisclosure` 的标签 `思考过程` 与首行思考摘要紧贴无分隔（真机渲染为 `思考过程user is asking...`）；`UserMessageItem` 仅当 `【EffectiveContext...】` 位于字符串最开头时才执行剥离，当 Composer 前置注入 `[@preset:agt-...]` 或用户翻看历史编辑版本（`viewingVersion.text`）时，系统注入头直接暴露在用户消息气泡中。
2. **用户消息编辑需分步手动保存再重发，且回合失败缺少一键重发**：编辑消息后需要先点「保存版本」再点「重发此版本」；`.turn-failure-note` 仅提供「恢复失败指令至输入框」，无一键重新发送入口。
3. **会话尾部过程耗时重复渲染、成果计数滞后、离开底部无滚底胶囊**：当最后一条回复已内联显示 `ProcessTurnDetails`（含 `耗时 Xs · N 步`）且无文件写入时，下方的 `TurnProcessFooter` 再次重复打印相同的耗时与步数；当回合写入新文件而 `artifacts` 尚未重新观察时，状态栏仍显示 `成果 0`；向上滚动浏览长对话时缺少「回到底部」悬浮入口。
4. **右栏「档案」分页死状态 Bug**：`SessionArchiveSection` 将 `readRuns` 与 `moreRuns` 的分页合并结果写入本地 `runState`，但 JSX 始终渲染初始 prop `runs`，导致翻页状态在组件内失效。
5. **Composer 附件漏上传与工作区文件引用超 4096B 截断陷阱**：通过系统文件框选择附件（`pickFiles`）后停留在 `candidate` 阶段，用户若直接点发送会漏发附件；工作区文件「读取内容」按 1200 字符插入中文文本后，UTF-8 字节数叠加草稿超过 `submitDesktopSession` 的 4096 字节上限，触发 `request-too-large` 拒绝。

## Decision

1. **思考摘要分隔与全版本注入头剥离**（`session-message-items.tsx`）：在 `ReasoningDisclosure` 的 `.reasoning-summary` 前加入 ` · ` 分隔符；抽出 `stripInjectedUserContext`，先剥离前置 `[@preset:...]` / `[/skill:...]` / `[/plugin:...]` 再剥离 `【EffectiveContext...】` 与 SOP 注入行，并对原文与所有 `viewingVersion.text` 统一生效。
2. **一键「保存并重发」与失败回合「重新发送」**（`session-message-items.tsx`, `session-view.tsx`, `page.tsx`）：在用户消息编辑面板新增「保存并重发」按钮（串联 `saveDesktopSessionEdit` 与 `resendDesktopSessionEdit`）；在 `.turn-failure-note` 新增「重新发送」按钮（`aria-label="重新发送失败回合"`），自动填入剥离注入头后的上一条用户指令并触发 `actOnSession('send')`。
3. **过程去重、成果计数对齐与悬浮「回到底部」胶囊**（`session-view.tsx`, `styles-shell.ts`）：当 `inlineProcessGroup` 已在回复内联展示且无 `fileWrites` 时，`TurnProcessFooter` 不重复渲染耗时与步数；`effectiveArtifactCount` 取 `artifacts.cards.length` 与本轮已完成写入文件数的较大值；当滚动距离底部 `> 80px` 且非锚定态时，显示 `.scroll-bottom-pill`（「↓ 回到底部」）。
4. **修复 `SessionArchiveSection` 渲染状态源**（`session-rail-sections.tsx`）：JSX 改为渲染 `runState`，并在 `runs` prop 变化时同步 `setRunState(runs)`。
5. **Composer 发送前自动上传候选附件 + 文件引用 UTF-8 字节预算裁剪**（`desktop-composer.tsx`）：`submit()` 检测到存在 `stage === 'candidate'` 的附件时，先顺序调用 `uploadDesktopAttachment` 转为 `stored` 再发送消息；`onInsertFileText` 按 `<= 3200` UTF-8 字节预算动态裁剪插入片段，确保发送请求体不越过 4096 字节上限。

## Alternatives considered

- **直接把全局 `MAX_SAGE_ACTION_BYTES` 改为 64KB**：暂缓。`test/desktop-session.spec.ts:222`、`test/appservice-route-skeleton.spec.ts:47` 与 `test/session-edits.spec.ts:238` 显式钉死了 4KB 传输拒绝边界；在 Composer 插入端按 UTF-8 字节预算裁剪既能根治文件引用发送失败，又保持传输层安全契约不变。
- **在 `pickFiles` 选完瞬间直接上传所有文件**：否决。`desktop-attachments.spec.tsx:129` 钉住了选完文件先展示 `candidate`（`待上传`）芯片、支持在上传前取消的契约；保留手动「上传」按钮并在用户点「发送任务」时自动补传未上传的 `candidate` 附件，两全其美。

## Consequences

- 用户消息气泡在任何专家/技能挂载及历史编辑版本下均不再泄漏内部标签。
- 编辑消息与失败回合均支持一键重发；长会话向上滚动后可一键回到底部。
- 会话与 Composer 全套 9 个 spec 文件（147 项测试）与全部 57 个 `product-app` 测试文件（672 项测试）全绿通过。
