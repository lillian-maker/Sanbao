---
title: 桌面审计：专家卡正文可点开资料、搜索失败文案去内部码、启动失败框改可快照消息框
doc_type: architecture
module: sage-shell
topic: desktop-audit-card-click-search-copy-startup-dialog
status: stable
created: 2026-11-11
updated: 2026-11-11
owner: self
source: human+ai
---

# Note · 桌面审计第四批修复（专家卡点击 / F-022 / 工作区移除文案 / F-001 启动框 / 控件尺寸复核）

对应决策：[ADR-0457](../../../adr/ADR-0457.md)。

## Problem

1. **专家卡无法点开**（用户报告，真机确认）：`experts.tsx` 只有头像按钮可进资料页，卡片正文（标题/使命/风格）与 Figma 帧 27→28 的「卡片进详情」预期不符；AX 树中卡片区域无任何可点元素。
2. **F-022（P3）**：搜索页会话段失败文案「会话搜索失败（bridge-provider-failed）」与「搜索不可用（search-result-unrecognised）」把内部码直出，属 F-003 族残留。
3. **工作区移除**：确认条与成功文案没有说明「可重新接入」，用户无法判断移除是否可逆。
4. **F-001 残留**：`dialog.showErrorBox` 是无按钮裸 NSAlert，agent-desktop `snapshot` 对其超时；审计台账要求改 app-ready `showMessageBox` + 「打开数据目录」动作。
5. **控件尺寸 54 格**：visual 台账按收紧口径重算后实为 11 行不通过，全部位于带 chip 的「择源」输入卡与 1 张回合失败卡，尺寸 (19–20px)。F-020 已把 chip 按钮最小命中区提到 24px，本批真机复测确认是否已覆盖。
6. **内容区右键**：F-005 剩余「消息/事项行/专家卡的内容相关菜单」。主进程 `context-menu` 事件不携带 DOM 语义，做内容级菜单需要新增 renderer→main IPC 面；本批先交付专家卡可点修复，右键菜单作为独立决策项记录。

## Decision

1. `experts.tsx`：卡片 `<li>` 加 `onClick`，目标在 `button/a/input/select/textarea/[role=button]/[role=link]` 内则放行——卡片正文进资料页，「对话」与头像各走原动作。键盘/AX 路径仍由头像按钮承担（同一动作），不新增第二套语义。卡片加 `cursor:pointer`。
2. `monitor-and-search-pages.tsx`：三处失败文案改用户可读句，内部码移入 `data-reason`（诊断通道，与 F-003/F-014 同一处置）。
3. `workspace-and-matter-pages.tsx`：移除成功文案补「需要时可在本页重新接入同一目录」——诚实表达 registration 可逆，不虚构撤销能力（后端无 revoke 路由）。
4. `startup-failure.ts`：`showErrorBox` → `showMessageBox`（真实模态、命名按钮、AX 可快照），按钮「打开数据目录 / 退出」；`index.ts` 以模块级 `bootPaths` 提供 `revealDataRoot`（`shell.showItemInFolder(paths.root)`）。顺序契约不变：log → ready → box → exit(1)，全程 best-effort 不抛。
5. 控件尺寸：不改码，真机复测为准（见 Consequences）。

## Alternatives considered

- **整卡 `<button>` 包裹**：卡内已有「对话」按钮，嵌套交互元素非法；且使命/风格为块级内容，改 span 重写样式风险大于收益。li+守卫是最小改动。
- **右键菜单走主进程原生 Menu**：`context-menu` params 无元素语义，需要新 IPC 通道与双向回调，成本与「克制」原则不符；renderer 内页菜单又非「原生」。本批记录为待决项。
- **工作区真撤销**：后端 `workspace.adopt`/`delete` 无 revoke 语义；编造撤销按钮是造假能力，否决。

## Consequences

- 专家卡点击区域扩大；`对话` 不被吞（单测钉住）。53 张卡全部生效。
- 搜索失败可见文案不再含 `-` 连接的机器码；诊断仍可从 `data-reason` 读取。
- 启动失败框可被 agent-desktop snapshot/点击；「打开数据目录」在 Finder 定位数据根，缓解 F-001「有文案无出路」。
- 内容区右键菜单（F-005 剩余）为独立待决项：主进程 `context-menu` 不带 DOM 语义，需新 IPC 面或渲染层内页菜单，见 ADR-0457。

## 复验读数（dmg 本批，sha256 见 packaging-sage/release）

| 项 | 读数 |
| --- | --- |
| F-023 专家卡正文点击 | headed 坐标点击天時卡使命文本 → 详情页（headings：首席执行官 CEO / 负责事项 / 岗位 Preset… / 工作方式）+ 面包屑「员工资料」✓；`与 X 对话` 不被吞，进新任务表面 ✓（`verify-p7.json`，shots/p7-card-click-detail.png、p7-chat-btn-result.png） |
| F-001 启动框 AX | 非法 `SAGE_ROOT` 启动 → `alert` surface 快照成功：dialog「警告」+ 错误摘要 + 按钮「退出」「打开数据目录」；点「打开数据目录」→ Finder 前置窗口显示数据根父目录 → 对话框关闭 → 进程退出 ✓（shots/f001-dialog.png） |
| F-022 搜索失败文案 | 安装包 `desktop-bundle.js` 解码核对：`会话搜索失败`/`暂不可用` 在包、`data-reason` 保留；审计根未触发真实会话搜索失败，live 渲染未验（单测钉住映射） |
| 工作区移除文案 | bundle 含「已移除工作区…可在本页重新接入同一目录」；审计根无登记工作区（未关联工作区），成功文案未真机触发；确认条流程沿用 F-009 复验 |
| 控件尺寸复测 | 6 页 259 个按钮实测，<20px 共 20 个：18 个原生窗口按钮（Close/Full Screen/Minimize 16×16）+ 2 个隐藏态「重新读取状态」（0×1 / 0×18）；产品控件 0 违规 → 「54 格」按收紧口径清零 |
| 遗留 | F-015 离线反馈按用户指示留待明天断网窗口验证；内容区右键菜单待 ADR-0457 记录的独立决策 |
