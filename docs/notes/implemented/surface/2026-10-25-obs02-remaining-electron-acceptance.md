---
name: obs02-remaining-electron-and-visual-acceptance
description: QDR.OBS02 知识中心与 Repo Wiki 剩余 10 行真机 Electron 验收与待签字视觉证据记录。当审阅 OBS02 知识中心工作区筛选、创建知识库工作区范围与 Repo Wiki 7 行的真机 EA/VA 证据时使用。
---

# OBS02 知识中心与 Repo Wiki 剩余 10 行真机验收记录（2026-10-25）

## Problem

`QDR.OBS02.knowledge.workspace-filter.open`、`QDR.OBS02.knowledge.create.workspace`、`QDR.OBS02.knowledge.create.ready`、`QDR.OBS02.repo-wiki.default`、`QDR.OBS02.repo-wiki.generated.empty`、`QDR.OBS02.repo-wiki.list`、`QDR.OBS02.repo-wiki.search.empty`、`QDR.OBS02.repo-wiki.setup`、`QDR.OBS02.repo-wiki.knowledge-cards`、`QDR.OBS02.repo-wiki.knowledge-cards.wide` 共 10 行已完成 `ui: verified`、`applicationService: verified` 与 `hostIntegration: not-applicable`（[ADR-0379](../../../adr/ADR-0379.md)、[ADR-0383](../../../adr/ADR-0383.md)），仍缺少真实默认 `BrowserWindow` 下的 `electronAcceptance` 读数与供 owner 签字的 `visualAcceptance` 证据包。

## Decision

1. 使用 `apps/sage-shell/scripts/capture-obs02-remaining-visual.mjs` 连接本机 `Sage Dev`（CDP `9222` / 主进程 inspector `9229`，数据根 `<HOME>/Library/Application Support/Sage Dev`），在已加载真实工作区 `Sage` 的会话下，以真实鼠标坐标点击（`Input.dispatchMouseEvent`）和真实输入事件逐行验证 10 个状态的触发、选项集、退出恢复、320px 窄宽无横向溢出以及真实进程退出重启恢复。
2. 机器读数写入 [2026-10-25-obs02-remaining-acceptance-result.json](evidence/2026-10-25-obs02-remaining-acceptance-result.json)（`13/13 assertions passed`，`rows=10/10`，`restart=true`），截图写入 `assets/sage-reference/screenshots/2026-10-25-obs02-remaining/`。
3. 按 [ADR-0379](../../../adr/ADR-0379.md) D3，本文件将 `electronAcceptance` 升为 `verified`，并将 `visualAcceptance` 标记为 `pending-user-review` 等待 owner 审阅签字。

## Alternatives considered

1. **在未绑定工作区的空实例中跳过这 10 行**：被拒绝。`Sage Dev` 已接纳工作区 `Sage`，`/.sage/state` 真实返回 `workspaces.entries` 与 `readout.knowledge.repoWiki.projects`，可在不注入任何 fixture 的前提下直接走完 10 行真实交互。
2. **AI 自行将 `visualAcceptance` 标为 `verified`**：被拒绝。[ADR-0379](../../../adr/ADR-0379.md) D3 规定视觉验收必须由 owner 逐行签字。

## Consequences

### 逐行真机验收读数（10/10 通过）

| 行 ID | 触发路径 | 真机观察结果 | 退出与恢复 | 截图文件 | `electronAcceptance` | `visualAcceptance` |
| --- | --- | --- | --- | --- | --- | --- |
| `QDR.OBS02.knowledge.workspace-filter.open` | `知识库 → 全部工作区` | 展开 `工作区筛选` 菜单（含 `全部工作区` 与 `Sage`），选择 `Sage` 后按钮文案更新为 `Sage` | 重新选择 `全部工作区` 恢复默认 | `sage-obs02-knowledge-workspace-filter-open.png` | `verified` | `pending-user-review` |
| `QDR.OBS02.knowledge.create.workspace` | `创建知识库弹窗 → 工作区 → 选择工作区` | 展开 `工作区列表` 菜单（含 `Sage` 复选菜单项），未勾选且名称为空时 `创建` 按钮保持 `disabled` | 进入下一状态勾选工作区 | `sage-obs02-knowledge-create-workspace.png` | `verified` | `pending-user-review` |
| `QDR.OBS02.knowledge.create.ready` | `勾选工作区 Sage 并输入“示例知识库”` | 渲染已选工作区胶囊 `Sage`，名称输入为 `示例知识库`，`创建` 按钮变为可用（`disabled = false`） | 点击 `取消` 关闭弹窗且不创建条目 | `sage-obs02-knowledge-create-ready.png` | `verified` | `pending-user-review` |
| `QDR.OBS02.repo-wiki.default` | `知识中心 → Repo Wiki` | 默认 `全部` 筛选与 `卡片` 视图（`data-layout="卡片"`），展示项目 `Sage`（状态 `未生成`）与右侧 `生成 Repo Wiki` 配置栏 | 切筛选与视图 | `sage-obs02-repo-wiki-default.png` | `verified` | `pending-user-review` |
| `QDR.OBS02.repo-wiki.generated.empty` | `Repo Wiki → 已生成` | 左侧目录显示专属空态短语 `没有已生成的项目`，项目列表隐藏 | 点击 `全部` 恢复项目卡片 | `sage-obs02-repo-wiki-generated-empty.png` | `verified` | `pending-user-review` |
| `QDR.OBS02.repo-wiki.list` | `Repo Wiki 全部筛选 → 列表视图` | 项目列表切换为 `data-layout="列表"` 单行布局（项目名、状态、`去生成` 同行） | 保持列表或点击顶栏 `Repo Wiki` 恢复卡片 | `sage-obs02-repo-wiki-list.png` | `verified` | `pending-user-review` |
| `QDR.OBS02.repo-wiki.search.empty` | `搜索框输入 sanbao-fixture-no-match-20260921` | 左侧目录显示 `没有匹配的 Repo Wiki 项目。尝试调整搜索词或生成状态。`，搜索词保留在输入框中 | 清空搜索框恢复项目行 | `sage-obs02-repo-wiki-search-empty.png` | `verified` | `pending-user-review` |
| `QDR.OBS02.repo-wiki.setup` | `点击项目行 Sage` | 右侧配置栏标题变为 `生成 Repo Wiki · Sage`，左侧目录显示该项目未生成提示 `还没有生成 Wiki 页面` | 点击左侧 `知识卡片` 或顶栏 `Repo Wiki` | `sage-obs02-repo-wiki-setup.png` | `verified` | `pending-user-review` |
| `QDR.OBS02.repo-wiki.knowledge-cards` | `在项目配置页点击左侧“知识卡片”` | 右侧配置栏标题变为 `生成知识卡片 · Sage`，说明文字为 `知识卡片导出到 .qoder/repowiki/knowledge。`（不含共同生成句），左侧禁用搜索框占位变为 `搜索知识卡片` | 点击 `宽阅读视图` | `sage-obs02-repo-wiki-knowledge-cards.png` | `verified` | `pending-user-review` |
| `QDR.OBS02.repo-wiki.knowledge-cards.wide` | `在知识卡片配置视图点击“宽阅读视图”` | 布局切换为 `data-wide="true"`，右侧配置栏收起，顶栏出现 `打开侧边栏` 按钮 | 点击 `打开侧边栏` 恢复配置栏，再点顶栏 `Repo Wiki` 恢复默认 `全部/卡片` 页 | `sage-obs02-repo-wiki-knowledge-cards-wide.png` | `verified` | `pending-user-review` |

### 窄宽与重启读数

1. **320px 窄宽检查**：在 `320×700` 视口下，`innerWidth = 320`，`scrollWidth = 320`（无横向溢出），截图 `sage-obs02-repo-wiki-320.png`。
2. **真实进程重启检查**：通过主进程 `app.quit()` 退出原进程并通过 `nodeCommand()` 重新拉起 `dev-debug.mjs --no-build --no-materialize`，重启后 `/.sage/state` 恢复 `workspaces.state = "read"` 且 `repoWiki.projects` 仍包含 `Sage`，截图 `sage-obs02-remaining-after-restart.png`。
3. **范围说明**：本批读数采自 `Sage Dev` 开发数据根（`<HOME>/Library/Application Support/Sage Dev`），不代表公开发布版 DMG 验收。
