# 侧栏工作区交互 · 首批（S2-2/S2-4/S2-5 部分）

- 日期：2026-11-13
- 状态：implemented（部分 S2 项；其余项见「未做与缺口」）
- 关联计划：`docs/plans/2026-11-12-figma-session-gap-implementation-plan.md` §5 S2
- Figma 依据：备注帧 24/25（工作区行交互）、帧 03（侧栏工作区树）

## Problem

Figma 24/25 规定的侧栏工作区交互此前整体缺失：工作区行只有「点击跳工作区页」，
没有展开/收起语义，没有「…」菜单，没有重命名/移除入口。`workspace/mutate`
路由（rename/delete/reorder/meta）早已存在但侧栏未接线。

## Decision

1. **单击语义（S2-4 前半）**：工作区名单击 = `navigate('工作区')` + 切换
   `expandedGroups`。展开态复用既有「展开显示 · 另 n 个」的显隐开关——
   收起=前 `TREE_GROUP_VISIBLE`(3) 条，展开=全部。对 ≤3 条的组点击仅导航，
   无可见变化（无折叠可切）。`aria-expanded` 如实反映该开关。
   解释说明：Figma「展开/收起任务列表」按现有三行折叠模型落地为
   「展开超过三行的折叠」，而非隐藏整列任务——后者会破坏 S2-8「默认三任务」。
2. **「…」菜单（S2-2 部分）**：真实工作区行尾渲染 `…` 钮（`aria-haspopup="menu"`），
   菜单只含有真实写路径的两项：`编辑工作区`、`移除工作区`。
   `未关联工作区` 桶（`__unassigned__`）与未提供 `onWorkspaceMutate` 时不渲染。
   Figma 菜单中的 取消置顶/全部标为已读/归档已完成任务 因无对应投影/写路径而省略。
3. **编辑/移除对话框（S2-5 部分）**：复用 `sg-dialog` 模式。
   - 重命名：名称输入（≤200 字，空或未改禁用保存）→ `workspace/mutate {kind:'rename'}`。
   - 移除：确认文案明示「不删除本机文件；任务归入未关联工作区」
     → `workspace/mutate {kind:'delete'}`（注册删除语义，契约 US-064）。
   - 结果三态如实呈现：settled 关框；refused 显 code；unknown 显
     「结果未知——请重新读取确认，勿重复提交」。
   - Figma 对话框的 资料来源/知识库/成员与权限 字段无后端，未渲染。
4. **接线**：`DesktopPage` 把 `mutateDesktopWorkspace` 包一层
   `onWorkspaceMutate`——settled 后 `refreshNow()` 重读投影；
   refused/unknown 不刷新（列表保持原样，由用户重读确认）。

## Alternatives considered

- **双击展开**（早期实现）：与 Figma「单击=打开+展开/收起」不符，已改为单击。
- **任务行整体隐藏式折叠**：破坏默认三任务展示与现有「展开显示」心智，弃用。
- **菜单补齐 Figma 五项**：置顶/已读/归档无 matter 投影与写 API，
  渲染不可执行项违反诚实原则，省略并记 deviation。

## Consequences

- 侧栏工作区管理首次具备真实写路径；重命名/移除立即反映到
  `workspaces`/`matterList` 投影（refreshNow）。
- 菜单与对话框仅在 `matterGroups` 已读且 `onWorkspaceMutate` 提供时出现；
  matter 列表未读时维持单条绑定工作区行回退，不虚构入口。
- page.tsx 增至 791 行（硬上限 800 内）；sidebar-shell 473 行。

## 未做与缺口（S2 其余项）

- S2-1 悬停详情卡：需 ownership/知识库/资料索引投影，当前无源 → 未做。
- S2-2 菜单其余三项、S2-3 笔形新建任务+⌘⇧N：需 matter flag / composer
  工作区绑定管线 → 后续批次。
- S2-4 右键菜单（打开工作区/在此新建任务）：onContextMenu 未接，
  「在此新建任务」依赖 S2-3 → 后续批次。
- S2-6/S2-7 任务悬停/双击重命名/右键菜单：无 matter 写 API（rename/unread/
  pin/archive/copy-link）→ deviation 候选，需 contracts 立项。
- S2-8 置顶分区：matter pin flag 数据缺口，维持注释挂起。
- S2-9 更新按钮：无更新链 → 诚实不显示（符合 Figma「无更新不显示」）。
- S2-10 账号菜单：现有 AccountEntry 已覆盖设置/关于；手机 QR 未上线不显示。
