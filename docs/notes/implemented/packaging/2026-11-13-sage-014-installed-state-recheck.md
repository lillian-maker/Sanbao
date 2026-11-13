# Sage 0.1.4 安装态真机复验（C1/S1/S2/A1/A2 批次面）

日期：2026-11-13。对象：`/Applications/Sage.app`（自 DMG 安装，0.1.3 → 0.1.4 原子替换）。
数据根：`/private/tmp/sage-audit-root-20261110`（既有 trial root，含 4 个 matter/会话）。
驱动方式：`SAGE_ROOT=<audit-root> /Applications/Sage.app/Contents/MacOS/Sage --remote-debugging-port=19514` + CDP `Runtime.evaluate`（脚本 `.scratch/installed-014/cdp.py`）。
宿主进程：`sage-0-1-4-build-1-arm64` profile generation（进程参数实证）。

## 结论

C1/S1/S2/A1/A2 全部批次面在安装态实机复验通过。标为重要端到端写读回环实测通过。

## 逐项证据

### C1 composer 单卡片

- `.composer` 卡子节点序：`composer-toolbar` → `composer-bindings`（绑定行是卡内末行，卡底=外框底）。
- 绑定行文本：`主责：Sage 助手（自动） · 模型：DeepSeek-V41-Flash`——真实路由名，无「默认模型」占位。
- `data-composer-action="send"`、`aria-label="发送任务"`、空草稿 disabled。
- placeholder：`描述你想完成的任务…`。

### S1 右栏标签

- 标签条：`进度`（selected）/ `成果 0` / `资料 0`——Figma 三标签+真实计数。
- 成果面板：`成果 观察文件变化 尚无观察到产出物`（诚实空态）。
- 资料面板：`本会话暂无附件。`（诚实空态）。

### S2 侧栏交互

- 工作区行：`aria-expanded` false→true 展开/收起；单击=导航+展开（≤3 条组仅导航）。
- 工作区「…」菜单：`编辑工作区` / `移除工作区`；组内出现置顶/未读事实后菜单如实扩展为 `取消置顶 / 编辑工作区 / 全部标为已读 / 移除工作区`。
- 任务右键菜单五项全真：`重命名 / 置顶任务 / 标为未读 / 移动到工作区 / 归档任务`；置顶后该项翻为 `取消置顶`，未读后翻为 `标为已读`。
- 置顶：点击后「置顶」分区平铺于分区之上，任务行带 `未关联工作区` tag + 时间 + 悬停归档钮。
- 未读：`data-unread="true"` 落行（CSS inset 品牌色竖条），菜单态同步。
- 未关联工作区桶不渲染「…」入口（实测仅 1 个菜单钮=真实工作区行）。

### A1 会话过程装配

- 回合级 ProcessGroup：`第 1 回合 · 32 项 · 命令×1 · 检索×31 · 耗时 5m3s · 27 步`。
- 类分组块：`命令 · 1`、`检索 · 31`（`data-process-class`）。
- 尾栏：`已完成 · 成果 0 · 资料 0 · 耗时 5m3s · 27 步`（投影 read 才供数）。
- 进度 tab 轨迹：`.process-trajectory` + `data-process-turn="1"`——同节点集双 View。

### A2 投影族

- 标为重要（assistant 回复）：⋯ 菜单 → `标为重要` → `.message-flag-badge`「重要」上徽标 + `已标为重要。` 状态 + 菜单翻 `取消标为重要`；再点取消 → 徽标消失 + `已取消重要标记。`。
- 持久化：`sessions/message-flags.json` 实写 `{matter:c41b6ed6…: ["a:1"]}`（回合号键，与设计一致）。
- 来源块：`.process-sources` 未渲染——核实会话 session.v4.jsonl 中 tool/result 事件 content 仅 `{type:'text'}`，无 `type:'link'` 声明，属诚实缺席而非渲染缺陷。
- 用户消息行：两个会话 transcript 投影均无 user 条目（仅 assistant-message + turn-process），用户行 flag 控件无从挂载——投影层事实，非 UI 缺陷。

## 边界（诚实记录）

- composer queue/stop/resume 三态 morph 未实测——需要一个真实执行中回合；send 态已验，同一 `data-composer-action` 机制。
- kickoff 四段规划卡：旧会话无此投影，无法在安装态复验；新会话路径已在单测覆盖。
- 真实数据根 `~/Library/Application Support/Sage` 被 trial 0.1.4 正确拒绝（`foreign-policy-present`）：根内 `organization-policy.json` 为 `policy:local` 正式策略，内测版按 ADR-0371 设计不复用。**这是设计行为，但意味着内测 DMG 无法直接跑用户既有数据根**——用户日常使用需 `SAGE_ROOT` 指向独立目录或迁移策略文件。
- 验收期间杀掉的旧进程均为 0.1.3 残留（含 audit-root 实例与真实根实例），已用 0.1.4 干净重启。

## 复验产物

- `.scratch/installed-014/cdp.py`（CDP 驱动）、`probe*.js`（各面探针）。
- DMG-06 证据：`docs/notes/implemented/packaging/evidence/6ed791d9…-a52bf763…/`（已晋升入库）。
