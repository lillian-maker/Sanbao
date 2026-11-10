---
title: 桌面审计 P2-1 · 中文应用菜单（设置 ⌘, / 新任务 ⌘N / 进入全屏 ⌃⌘F / 帮助与诊断 ⌘⇧/）
doc_type: architecture
module: sage-shell
topic: desktop-audit-app-menu
status: stable
created: 2026-11-10
updated: 2026-11-10
owner: self
source: human+ai
---

# 桌面审计 P2-1 · 中文应用菜单

- 对应 ADR：[ADR-0451](../../../adr/ADR-0451.md)；前序 [ADR-0450](../../../adr/ADR-0450.md)（审计 P1）。
- 审计 plan.md 第 1 项（用户 2026-11-10 同意按顺序排期）。

## Problem

主进程从未调用 `Menu.setApplicationMenu`，macOS 显示 Electron 默认英文菜单（About Sage / Hide Sage / Quit Sage …），没有「帮助」菜单，`⌃⌘F` 没有可发现入口（审计 F-006：菜单栏快照 156 项、全屏按键无效）。中文产品挂一套英文菜单，违反 macOS 习惯。

另：P1 修复 F-002 的 `composeNew` 在真实回合探针中暴露一个回归——意图未绑定到「新任务」页，切到工作区页后输入舱仍走快速开工链，静默生成设备草案且不显示开工确认卡。

## Decision

1. 新增 `main/app-menu.ts`：纯数据模板 `sageMenuTemplate()` + `installSageApplicationMenu()`。六个中文顶层菜单：Sage / 文件 / 编辑 / 显示 / 窗口 / 帮助。显示 > 进入全屏 用 `role: 'togglefullscreen'`；不含开发者工具。
2. 需要进入渲染层页面的三项（设置… ⌘,、新任务 ⌘N、Sage 帮助与诊断 ⌘⇧/）**不新增 IPC 面**：菜单点击向焦点窗口回放渲染层已处理的全局快捷键（`webContents.sendInputEvent`），渲染层 `page.tsx onGlobalKey` 新增 ⌘⇧/ → 设置「帮助与诊断」面板。
3. 菜单安装放在 `window.ts#createSageWindow`（窗口 chrome 归窗口模块；`main/index.ts` 行预算 <1680 不变）。
4. F-002 跟进：`composing = composeNew && page === '新任务'`，只有任务面才按「开新任务」解释；其余页面输入舱保持原行为。⌘N 与侧栏「新任务」一致（置真）。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 新增 preload IPC 通道让菜单直接导航 | 否 | 扩大特权桥面（`SAGE_WINDOW_WEB_PREFERENCES` 沙箱 + 单一 MessagePort），为三个菜单项不值得 |
| 菜单项只挂 accelerator 不挂 click，靠渲染层监听 | 否 | 菜单拥有 accelerator 后渲染层收不到按键 |
| 保留 Electron 默认菜单只加帮助 | 否 | 英文标签与中文产品不一致是本项要解的问题 |

## Consequences

- 单测 `test/app-menu.spec.ts`：顶层六项中文、显示含 togglefullscreen、设置 ⌘,、无 toggleDevTools、帮助指向帮助与诊断。
- 真机复验（重新打包安装的 dmg）：见下方「复验读数」。
- 回放快捷键依赖渲染层既有处理；若日后改快捷键，菜单项需同步（两处都在 `page.tsx onGlobalKey` 与 `app-menu.ts`，单测钉菜单侧）。

## 复验读数（dmg sha256 685795ba…，安装后 verify-p2.json）

- 菜单栏：顶层 Apple / Sage / 文件 / 编辑 / 显示 / 窗口 / 帮助；含「进入全屏」「Sage 帮助与诊断」「设置…」「新任务」「退出 Sage」；无 Toggle Developer Tools、无 About Sage 英文项。
- ⌃⌘F：窗口 1280×840 → 1680×1050（全屏）→ 再按恢复 1280×840。F-006 的全屏部分关闭。
- 帮助菜单项（第一轮 dmg 685795ba…）：点击成功但未进入「帮助与诊断」。根因：回放 `/`+shift 时渲染层先命中 `⌘/`（快捷键面板）分支。改为帮助分支排在 `⌘/` 之前并同时接受 `?`/`/`，菜单回放改发 `?`。**第二轮 dmg 4593a583… 复验：点击后进入设置「帮助与诊断」（heading「帮助与诊断」「诊断包」，snapshot s3l7quicmsuf0h）。**
- 回归探针：工作区页输入舱在无选中事项时发送 → 走快速开工 `draft/create`，生成「设备草案」但开工确认卡只在首页渲染，用户看不到任何反馈（批 2a 既有行为，与 `composeNew` 无关；登记 F-016）。改为快速开工只在任务面（`taskSurface`）触发。**第二轮 dmg 复验：工作区页发送草案数 3→3，输入舱给出具名拒绝（文案自相矛盾，登记 F-017）。**
- 真实回合（用户提供的 DeepSeek Key，经安装包 UI 写入「已配置（来源：本机凭据文件）」）：发送后 5–10 s 出现「停止生成」（处理中态证据，snapshot p2-turn-0/1），状态行「已进入收件箱，执行进度以会话记录为准」。第二轮 dmg 上走主流程：首页输入 → 开工确认卡 → 开始执行 → t=5s 出现工具步骤与「停止生成」→ t=10s 回复正文「工作区里没有可用的评论数据，所以下面是基于跨境电商普遍情况的…」→ 步骤条「已完成 · 耗时 12s · 2 步」+ 3 个后续建议 chip（shots/rt-final.png）。这是首次在安装包上完成真实 AI 回合。附带发现：工具原始 `ls` 输出直出正文（F-019）；「进行中 → 打开事项」无响应（F-018，待确认）。Key 未出现在任何快照、日志或台账文件中（secure 字段，已 grep 核对）。
