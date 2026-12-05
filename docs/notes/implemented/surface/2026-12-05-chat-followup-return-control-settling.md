---
title: 回底控件独立承载与 settling 实窗交接验证
doc_type: architecture
module: sage-shell
topic: chat-followup-evidence
status: stable
created: 2026-12-05
updated: 2026-12-05
owner: self
source: human+ai
---

# 回底控件与 settling 实窗补证

- 决策：[ADR-0615](../../../adr/ADR-0615.md)。
- 规范：[§3.2.4](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#324-gui-06-b-回底控件与-gui-07-s-交接证据2026-12-05)。
- 票据：[GUI-06-B / GUI-07-S](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-06-b--回底控件遮挡复现与修复)。
- 当前状态：GUI-06-B最小修复、GUI-07-S受控实窗补证、定向测试与标准gate通过。本片已收口；其他主题、头像与原稿目标未完成。
- 基线：`b2561211789af9466484b25f1a08f379a310f44f`；既有未提交修改保留；MCP／审批由并行同事维护。

## Problem

回底按钮位于滚动容器内部。最终样式使用 sticky、bottom与z-index；上滚时按钮覆盖仍在可见区域中的正文。有效改前100%样本在1440、1101、800宽度分别与2、1、2个正文元素相交。早期缩放样本未证明视口同步，不作为改前缩放证据。

既有Chat实窗mock只发送SSE文本而不结束流。组件与缓冲测试不能证明实际EOF到耐久结果的实窗交接。

## Decision

1. 将现有回底按钮移到主列内、滚动区外的独立行。保留出现条件、原回底算法、标签与动作。移除sticky定位，不增加全局浮层或计时器。
2. 用编译后的产品SSE客户端和缓冲链，受控发送三段文本并结束SSE。延迟耐久投影，记录真实settling、最终正式答案和逐帧样本。
3. 本片没有发现settling产品缺陷，不修改状态机。专项证据与标准gate分别判定。

## Alternatives considered

- 提高z-index或缩小浮钮：仍覆盖正文，拒绝。
- 修改滚动算法或新增自动滚动：不是本片根因，拒绝。
- 直接传settling属性：绕过待验证链路，拒绝。
- 让fixture缺字段时产品放宽校验：破坏边界，拒绝；修正fixture。

## Consequences

- 控件显示时独立行占用少量阅读高度。按钮不再覆盖正文或输入舱。
- 原回底操作后按钮卸载。未新增焦点恢复策略；不宣称完整键盘辅助技术验收。
- 单一预览工作面按原规则隐藏整个主列。此次普通会话矩阵不含原生预览；既有预览组件测试单列。
- 不改左导航、对端page.tsx、审批、侧聊API、主题、头像或settling生产逻辑。不新增IPC。

## Verification

### Red / Green

- 新断言要求回底按钮不属于`.conversation`。旧实现为`true`，期望`false`；1项失败、6项通过。
- 修复后包根运行：`node scripts/test.mjs run test/product-app/cux-phase-b-main-column.spec.tsx test/product-app/desktop-session-scroll-ownership.spec.tsx test/product-app/preview-workface.spec.tsx`；3文件17项通过。
- 包根运行：`node scripts/test.mjs run test/product-app/session-stream-buffer.spec.tsx test/product-app/session-assembly.spec.ts`；2文件23项通过。包括缓冲超时、切事项、断流及组件清理；不等于真实宿主验收。
- 仓根运行：`node --test apps/sage-shell/test/support/chat-followup-probe.test.mjs`；4项通过。负例拒绝错误缩放、零面积、可见相交、输入相交、错误命中、裁切、空帧和双答案。
- 包根`pnpm run typecheck`与`pnpm run build`退出0。renderer file为3,274,590 B，低于3,600,000 B。bundle sha256：`7c1e7528fe80e5f19ee5b274d6211d97610bce5d6668de238139ddc307e8fa6d`。

### GUI-06-B 受控实窗

最终[汇总](../../../../tmp/outputs/chat-followup-20261205-183557/gui06b-final-report.json)包含10个独立Electron窗口样本：运行/完成、右栏开闭、1440/1101/800宽度及1280/1920真实200%缩放。每行确认实际视口×zoom等于内容宽度、正文可用、独立行不与可见正文或输入相交、按钮完整可见、hit-test命中、Enter触发回底并隐藏按钮。console与failedLoad均0。

- [1440运行态，Enter前截图](../../../../tmp/outputs/chat-followup-20261205-183557/green-v9-0-window/before-enter-1440-zoom1-running-long-true.png)。
- [1280真实200%缩放，Enter前截图](../../../../tmp/outputs/chat-followup-20261205-183557/green-v9-5-window/before-enter-1280-zoom2-running-long-false.png)。
- [改前采样](../../../../tmp/outputs/chat-followup-20261205-183557/baseline-window/report.json)。

### GUI-07-S 受控实窗

最终[报告](../../../../tmp/outputs/chat-followup-20261205-183557/settling-v8-window/report.json)包含5个场景。实际编译产品经SSE EOF进入settling，不直接设置phase。

1. 延迟耐久投影650ms：完整尾帧保留；正式投影到达后临时流消失、正式答案唯一。51个逐帧样本保持恰好一份答案。
2. 旧completed基线：旧轮次结束标记不清除新流；交接49个逐帧样本保持恰好一份答案。
3. 耐久未到：现有4秒兜底实测4034.5ms，清除缓冲并发起核对读取。该兜底不是耐久成功。
4. 切事项：旧流不残留在新事项。
5. streamBroken：临时流清除，展示现有中断降级。

- [settling延迟期间截图](../../../../tmp/outputs/chat-followup-20261205-183557/settling-v8-window/delayed-durable-settling.png)。
- [耐久结果截图](../../../../tmp/outputs/chat-followup-20261205-183557/settling-v8-window/delayed-durable.png)。
- console与failedLoad均0。逐帧采样只证明实际取得的帧，没有覆盖所有调度时序。

### 仪器失败与修正

- 首次相交断言未裁剪到滚动容器可见带，将已被overflow裁掉的正文误计为遮挡。修正几何投影，仍拒绝可见相交。
- 首次耐久fixture缺`source`与`attachments`，产品拒绝该投影。补齐真实消息契约后通过，不修改产品解析器。
- 部分多场景截图回合中主进程zoom为2、renderer视口仍为未缩放尺寸。此类样本拒绝计入。最终每个窗口配置使用独立实例，全部通过真实视口核对。没有确定这项漂移的完整平台根因。
- 早期截图在Enter后采集，不能证明按钮显示。最终截图均在激活前采集。

### 标准 gate

仓根`pnpm run gate`通过：66/66、退出码0；quick模式共1408对象，checked=1408、skipped=0、failed=0。`sage-shell-quality`已重新通过。[原始输出](../../../../tmp/outputs/chat-followup-20261205-183557/standard-gate.log)与[退出码](../../../../tmp/outputs/chat-followup-20261205-183557/standard-gate-exit.json)保留。

本轮未覆盖full/strict的`sage-release-worktree-clean`与`sage-idle-render`。门禁不能替代真实宿主、安装或全量视觉验收。

PREVIEW-01-F历史65/66失败保留。本轮标准gate已解除该收口阻塞；MCP／审批修改归属由用户确认为并行同事，本片未接管或修正其代码。通过不能证明之前各失败的根因已由本片修复。

门禁后只更新验收文档。5个本片源码/测试文件与门禁前哈希相同；对端page.tsx、session-view、session-controller、session-stream-buffer和exemptions文件与本批基线相同。未重新运行整套gate，文档另行校验。

## Scope and not run

- 未提交、推送、打包或创建worktree。未运行gate:full。
- 未验证真实Host/SQLite/LLM网关、安装包、全量主题、头像画质与闭包。
- 回底普通矩阵没有原生预览输入命中、fallback审批实窗或完整Tab路径验收。不得外推为全产品可访问性通过。
- Kander正式提交复核要求提交基点；本轮禁止提交，故未运行该正式流程。完成窄范围只读增量复核，不将其冒充正式Kander复核。
