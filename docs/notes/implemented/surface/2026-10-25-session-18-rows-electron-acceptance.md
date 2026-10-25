---
name: session-18-rows-electron-and-visual-acceptance
description: 最后 18 条会话、产物、差异、澄清、锚点与任务回顾行的真机 Electron 验收与待用户审阅视觉证据包记录。当审阅这 18 行的真机 EA/VA 证据时使用。
---

# 会话、产物、差异、澄清与回顾 18 行真机验收记录（2026-10-25）

## Problem

在完成 130/148 行的 `integrated` 收敛后，剩余 18 条会话、产物、差异、澄清、锚点与任务回顾行需要完成真实默认 `BrowserWindow` 下的 `electronAcceptance` 验证，并产出供 owner 逐行审阅签字的 `visualAcceptance` 证据包（[ADR-0379](../../../adr/ADR-0379.md) D3）。

## Decision

1. 使用 `apps/sage-shell/scripts/capture-session-18-rows-visual.mjs` 连接本机 `Sage Dev`（CDP `9222` / 主进程 inspector `9229`，隔离工作区 `<TRIAL_WORKSPACE>`），在真实 `deepseek-official / deepseek-flash` 模型回合下依次执行并采集：
   - **回合 A（写入、修改、流式、完成、操作、差异、产物、预览、锚点）**：发送指令让模型先调用 `write` 创建 `demo.html`（标题《纸飞机清单》与三项列表），再调用 `edit` 将 `<li>浇花</li>` 修改为 `<li>给绿植浇水</li>`，最后输出三步总结；调用 `POST /.sage/artifacts/observe` 经 `workspaceFiles/changes` + `workspaceFiles/stat` 确认生成右侧 `demo.html` (`html`, `206 B`, `ready`) 产物卡；展开 `执行过程（2）` 与 `查看本次修改` 验证红绿 diff hunk；展开 `更多回复操作` 验证回复操作菜单与 3 个后续建议 chip；点击顶栏 `━` 验证 `#message-anchor-preview` 消息锚点预览浮层。
   - **回合 B（运行中、澄清等待、自定义答案、中断、恢复续作）**：发送指令触发模型调用 `ask_user` 工具，验证会话页渲染 `.clarifications-section`（`需要你的选择（1）`、`篇幅`、`请选择方案篇幅`、`精简版` / `完整版` 选项）；点击 `+ 自定义答案` 在 `textarea.clarification-custom` 输入 `自定义：三段式精简清单并附 HTML 预览` 并验证提交按钮激活；调用 `POST /.sage/session/stop` 中断回合，验证状态切换为 `已暂停` 且未答澄清卡转为 `请选择方案篇幅 · 待继续`；调用 `POST /.sage/session/resume` 恢复会话并发送续作请求，验证新回合完成编号 1–3 回复且澄清历史归档。
   - **任务监控回顾（P16）**：点击底部/顶栏 `运行模式` 切换至 `MonitorPage`（`任务监控`），验证 `.review-card`（`本轮回顾`、更新时间、`已完成 · 耗时 · 步数`、产出 `demo.html`、来源与 `更多操作`）真实渲染。
   - **320px 窄宽检查**：在 `320×700` 视口下，`innerWidth = 320`，`scrollWidth = 320`（无横向溢出）。
2. 机器读数写入 [2026-10-25-session-18-rows-acceptance-result.json](evidence/2026-10-25-session-18-rows-acceptance-result.json)（`8/8 assertions passed`，`passed: true`），截图写入 `assets/sage-reference/screenshots/2026-10-25-session-18-rows/`。
3. 按 [ADR-0379](../../../adr/ADR-0379.md) D3，将 18 行的 `electronAcceptance` 升为 `verified`，`visualAcceptance` 置为 `implementing`（附 `pending-user-review` 证据包，不自签 `verified`）。

## Alternatives considered

1. **使用静态 fixture 或 mock 数据截屏代替真实模型回合**：被拒绝。矩阵政策与 [ADR-0399](../../../adr/ADR-0399.md) 明确禁止 fixture 充当验证证据。
2. **AI 自行将 18 行的 `visualAcceptance` 标为 `verified`**：被拒绝。[ADR-0379](../../../adr/ADR-0379.md) D3 规定 `visualAcceptance` 必须由 owner 审阅签字。

## Consequences

### 真机验收读数（18/18 通过）

| 行 ID | 真机观察结果 | 截图文件 | `hostIntegration` | `electronAcceptance` | `visualAcceptance` |
| --- | --- | --- | --- | --- | --- |
| `QDR.S01.session.running` | 真实回合执行期间 `executing === true`，顶栏与输入区显示运行态与停止入口 | `sage-s01-running-s02-clarification-waiting.png` | `verified` | `verified` | `pending-user-review` |
| `QDR.S01.session.streaming` | 真实回合经 `GET /.sage/session/stream` 流式推送 Markdown 标题与列表 | `sage-m01-reply-completed.png` | `verified` | `verified` | `pending-user-review` |
| `QDR.S02.clarification.waiting` | `ask_user` 触发 `.clarifications-section` 待处理澄清卡（`精简版` / `完整版` + `自定义答案`） | `sage-s01-running-s02-clarification-waiting.png` | `verified` | `verified` | `pending-user-review` |
| `QDR.S02.clarification.custom` | 展开 `textarea.clarification-custom` 填入自定义答案并激活 `发送答案` 按钮 | `sage-s02-clarification-custom.png` | `verified` | `verified` | `pending-user-review` |
| `QDR.S02.clarification.submitted` | 澄清轮次归档并恢复主对话输入与后续回合执行 | `sage-s08-reply-continued.png` | `verified` | `verified` | `pending-user-review` |
| `QDR.M01.reply.completed` | 渲染三步 Markdown 总结正文与 `已完成 · 耗时 4s · 3 步` 过程摘要 | `sage-m01-reply-completed.png` | `verified` | `verified` | `pending-user-review` |
| `QDR.M01.reply.actions` | 渲染 `复制回复`、`评价回复`、`从回复分支`、`更多回复操作` 菜单与 3 个后续建议 chip | `sage-m01-reply-actions.png` | `verified` | `verified` | `pending-user-review` |
| `QDR.P16.review.summary` | `任务监控` 页渲染 `.review-card`（`本轮回顾`、更新时间、耗时/步数、产出 `demo.html`、更多操作） | `sage-p16-review-summary.png` | `not-applicable` | `verified` | `pending-user-review` |
| `QDR.M02.file.writing` | 真实回合 `write`/`edit` 工具调用被 `session-channel` 折叠进 `turnProcess.fileWrites` | `sage-m02-a01-diff-expanded.png` | `verified` | `verified` | `pending-user-review` |
| `QDR.A02.output.html` | 右侧产出栏渲染经 `workspaceFiles/stat` 核验的 `demo.html` (`html`, `206 B`) 卡片与更多操作 | `sage-m01-reply-completed.png` | `verified` | `verified` | `pending-user-review` |
| `QDR.A01.changes.created` | `TurnProcessFooter` 渲染 `本轮文件修改摘要：1 个文件 · +2/-2` 与 `审阅` 按钮 | `sage-m01-reply-completed.png` | `verified` | `verified` | `pending-user-review` |
| `QDR.P14.preview.html` | 右侧产出栏展示 `demo.html` 卡片及 `打开` / `面板打开` / `独立窗口` 预览入口 | `sage-m01-reply-completed.png` | `verified` | `verified` | `pending-user-review` |
| `QDR.A01.diff.created` | 展开 `查看本次修改` 渲染新增/覆盖 HTML 完整绿色 `+` hunk | `sage-m02-a01-diff-expanded.png` | `verified` | `verified` | `pending-user-review` |
| `QDR.M02.edit.expanded` | 展开 `执行过程（2）` 展示 `写入 demo.html · 完成` 与 `编辑 demo.html · 完成` 列表项 | `sage-m02-a01-diff-expanded.png` | `verified` | `verified` | `pending-user-review` |
| `QDR.A01.diff.modified` | 展开 `编辑 demo.html` 的 `查看本次修改` 渲染红绿替换行（`- <li>浇花</li>` / `+ <li>给绿植浇水</li>`） | `sage-m02-a01-diff-expanded.png` | `verified` | `verified` | `pending-user-review` |
| `QDR.S08.reply.interrupted` | `POST /.sage/session/stop` 后会话状态显示 `已暂停`，未决澄清转入 `待继续` | `sage-s08-reply-interrupted.png` | `verified` | `verified` | `pending-user-review` |
| `QDR.S08.reply.continued` | `POST /.sage/session/resume` 恢复后发送新提示词并产出编号 `1. 2. 3.` 三段回复 | `sage-s08-reply-continued.png` | `verified` | `verified` | `pending-user-review` |
| `QDR.P01.anchor.preview` | 点击顶栏 `━` 展开 `#message-anchor-preview` 浮层展示用户提示词、助手摘要与 `定位到此轮消息` | `sage-p01-anchor-preview.png` | `verified` | `verified` | `pending-user-review` |
