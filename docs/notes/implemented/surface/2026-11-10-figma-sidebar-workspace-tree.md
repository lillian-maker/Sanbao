---
title: Figma 侧栏工作区任务树 · matterList 投影分组渲染 + 全部/置顶分区与展开收起
doc_type: architecture
module: sage-shell
topic: figma-sidebar-workspace-tree
status: stable
created: 2026-11-10
updated: 2026-11-10
owner: self
source: human+ai
---

# Figma 侧栏工作区任务树

- 对应 ADR：[ADR-0456](../../../adr/ADR-0456.md)；前序 [ADR-0455](../../../adr/ADR-0455.md)。
- 台账依据：`.scratch/figma-sync/`（锁定版本 `2418744910092471861`）；第 1 批分析 `batch1-analysis.md` 组件清单第 1 项。

## Problem

1. Figma 侧栏（帧 03 及全屏公共区）的「工作区」段不是单条工作区行，而是任务树：置顶/全部两个分区、工作区头行（folder 图标 + 名称）、事项行（状态点 + 标题）、每组超 3 条时「展开显示 · 另 N 个」收起器、无工作区关联的事项归入「未关联工作区」。
2. 现有侧栏只在绑定工作区可读时渲染一行 `.workspace-row`；`DesktopMatterListItem` 已携带 `workspaceRef`/`workspaceTitle`/`partition`/`lifecycle`，全部任务页与进行中页消费同一 `matterList` 投影，侧栏却没有消费它——同一数据两个表现，且 Figma 任务名（德国市场进入等）全部缺失。
3. 「置顶」需要事项级 pinned 标记，`DesktopMatterListItem` 无此字段；「更新」pill 需要应用更新后端（备注帧 25 号：4 种状态 + 重启确认弹窗），代码库无 autoUpdater/更新源。这两项不能在无后端时伪造。

## Decision

1. 侧栏工作区段改读 `state.matterList.items`（与全部任务/进行中同一投影，一处事实一个家）：`sidebarMatterGroups()` 纯函数按 `workspaceRef` 分组，`null` 归入「未关联工作区」桶，`lifecycle !== 'active'` 的条目不渲染。
2. 每组默认渲染前 3 条事项行，超出部分由「展开显示 · 另 N 个 / 收起」切换（组件内 `expandedGroups` 状态，不落盘）。
3. 事项行点击走既有 `openMatterFromRoster` → `/.sage/context/select` 链路（与全部任务页同一入口）；`onOpenMatter` 仅在 `activeContext.contextGeneration` 可用时注入，不可点行 `disabled`。
4. `matterGroups === undefined`（matterList 未读）保留原单行 `.workspace-row` 回退，不造占位数据；读到但为空数组时同样回退。
5. 「全部」分区标签先行渲染；「置顶」分区因缺 pinned 字段暂不渲染，问题登记 `questions.md` Q-B5；「更新」pill 登记 Q-B6（需更新后端）；账号菜单「手机 App」登记 Q-B7。
6. ≤860px 窄轨（icon rail）隐藏任务树与分区标签，⌘\ 展开时恢复（`styles-lifecycle.ts` 媒体查询）。

## Alternatives considered

- **新建 SidebarMatterList 专用接口**：否决——`matterList` 投影已含全部所需字段，重复接口违反「同一数据项只对应一个实体字段」。
- **置顶用前端 localStorage**：否决——置顶是跨端用户数据，localStorage 伪持久化会在多设备/重装时丢失且无契约；待 Q-B5 答复后走正式字段。
- **更新 pill 先渲染假按钮**：否决——无更新源时按钮无行为，违反「不伪造数据/状态」；登记问题等后端域。
- **事项行直接 navigate 到会话**：否决——事项选择需要 CAS（contextGeneration），绕过 `openMatterFromRoster` 会复制选择逻辑并产生第二份事实。

## Consequences

- diff.csv：侧栏共享块约 613 行 texts 缺失中的任务树部分进入实现路径；「置顶」「更新」「另 N 个」中 N 取决于真实数据。
- 测试：`desktop-sidebar-tree.spec.tsx` 5 例（分组/桶、折叠展开、context/select 链路、未读回退）。
- 布局：树行高 30px（Figma 实测），文本列与工作区行文本对齐（matter `padding-left:19px` + 6px 状态点 + 8px 间距 = 33px 内容列，与 workspace 行 10+15+8 一致）。
- 后续：Q-B5/Q-B6/Q-B7 答复后补置顶分区、更新 pill（4 态 + 重启确认）、账号菜单手机 App 入口。
