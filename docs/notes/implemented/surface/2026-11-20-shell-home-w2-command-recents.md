---
title: 壳层与首页 W2——命令面板最近项、首页需要处理分区与运行状态条
doc_type: architecture
module: sage-shell
topic: shell-home-w2-command-recents-home-action-runtime-chip
status: stable
created: 2026-11-20
updated: 2026-11-20
owner: self
source: human+ai
---

# 壳层与首页 W2（ADR-0506）

- 日期：2026-11-20
- 状态：implemented
- 决策记录：[ADR-0506](../../../adr/ADR-0506.md)
- 关联：[优化迭代计划](../../../plans/2026-11-20-sage-desktop-uiux-deep-optimization.md) W2、[页面×状态总账](../../../specs/2026-11-20-sage-page-state-ledger.md)、[W1 会话页](2026-11-20-session-page-w1-redesign.md)

## Problem

W1 之后壳层与首页仍有三处可用性缺口：

1. **命令面板无记忆**：⌘K 搜索面板只按静态规则排序，高频页面（事项、会话）每次都要重新找；无快捷键提示，用户不知道 ⌘N/⌘G 等组合键存在。
2. **首页看不到待办**：首页只展示「进行中」事项；partition='action' 的事项（等待批准/输入/重试）数量已在 matter list 投影里，但首页没有入口。
3. **运行健康不可见**：`state.runtime.status`（ready/recovering/unavailable）只在设置诊断面呈现，壳层顶栏无信号，服务降级时用户无感知。

## Decision

1. **命令面板最近项（W2a）**：新增 `command-recents.ts`，经 `session-window-bag` 键 `sageCommandRecents` 持久化最近打开的页面 id，`MAX_RECENTS=8`、最新在前、打开即移至队首。`CommandCandidate` 增加可选 `hint` 字段，仅「新任务 ⌘N」「搜索 ⌘K」标注（这两个全局快捷键在 page.tsx keydown 中真实存在）。`SearchPage` 挂载时读取 recents 传给 `rankCommands` 的 `recent` 选项参与排序，`openPage` 时 `recordCommandPick` 落盘；有 hint 的命中渲染 `<kbd className="search-page-kbd">`。
2. **首页需要处理分区（W2b）**：`DesktopHomeContent` 新增 `needsAction` prop，渲染 `需要你处理 · N` 分区（warning 色头、top 3 行），DOM 序位于建议与「进行中」之间。数据来自 `state.matterList.counts.action` 与 partition='action' 的 items，点击复用 `openMatterFromHome`。分区投影抽到 `home-matter-sections.ts`，`page.tsx` 回落至 798 行（<800 census 上限）。
3. **运行状态条（W2c）**：`.shell-topline` 左端新增 `.shell-status` 徽章，`data-runtime` 驱动三态点色（ready/recovering/unavailable），文案取 `SHELL_RUNTIME_LABEL`，`title`/`aria-label` 带 `state.runtime.message`；点击 `setPage('设置')` 并定位诊断面。只读渲染层，不推导第二状态源。
4. **文案事实家收编**：新增 `matter-trigger-copy.ts` 统一 `MATTER_TRIGGER_LABEL`/`TRIGGER_LABEL`，`workspace-and-matter-pages.tsx` 与 `matter-partition-page.tsx` 改为 import（ADR-0009）。
5. **契约零破坏**：`Page` 联合 19 值、sidebar `navigation` 定序、既有 class/aria/data 不变；CSS 追加于 styles-shell.ts 末尾 W2 块，字号 ∈{11,12,13,14,16,20,28}px、圆角 ∈{6,10,14,999}px。

## Alternatives considered

- **recents 存 localStorage**：renderer 侧已有 session-window-bag 通道（per-window 会话态），复用它避免第二存储与跨窗口串扰；命令面板是窗口级 UI 记忆，不需要跨重启持久化。
- **首页 needsAction 直读 matter list items**：分区头部计数必须与 partition 页一致，直接复用 `partition='action'` 投影与 `counts.action`，不发明新事实。
- **运行状态条做轮询/订阅**：runtime 状态已随 DesktopRead 下发，徽章纯呈现即可；不新增轮询。

## Consequences

- 新增文件：`command-recents.ts`（26 行）、`home-matter-sections.ts`（47 行）、`matter-trigger-copy.ts`（20 行）、`test/command-recents.spec.ts`（21 用例）。
- 修改：`command-score.ts`（hint 字段）、`monitor-and-search-pages.tsx`（recents 接线 + kbd）、`desktop-home-content.tsx`（needsAction 分区）、`page.tsx`（状态徽章 + needsAction 接线 + openMatterFromHome 抽取）、`styles-shell.ts`（W2 CSS 块）、两个事项页改 import 文案家、两个 spec 文件补用例。
- 验证：`pnpm run gate`（quick）61/61 通过；`sage-shell-quality` 内 typecheck → build → test 全绿；desktop-page 90 用例、desktop-search、command-recents 21 用例、paper-tiger-census 94/94、desktop-design-scale 全绿。
- 遗留：「待登录态复核」——运行状态条与首页分区的真实数据走查需登录态凭证，本环境不可达；DOM 契约由 jsdom spec 覆盖。
- 后续：`page.tsx` 798/800 行逼近 census 上限，W3+ 壳层改动须先抽取模块。
