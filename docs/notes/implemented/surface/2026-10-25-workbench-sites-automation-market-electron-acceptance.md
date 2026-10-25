---
name: workbench-sites-automation-market-electron-and-visual-acceptance
description: 工作台入口（O01 上下文菜单、P14 终端/侧面板、P01 首页工作区）、P13 新建工作区、P02 搜索无结果、OBS01 用量浮层、P03 自动化 2 行、OBS03 站点 4 行及 P04 扩展市场默认页 3 行共 16 行真机 Electron 验收与待签字视觉证据记录。当审阅上述 16 行的真机 EA/VA 证据时使用。
---

# 工作台、站点、自动化、搜索、用量、工作区与扩展市场 16 行真机验收记录（2026-10-25）

## Problem

`QDR.P13.create.empty`、`QDR.P01.home.workspace`、`QDR.O01.context.menu.open`、`QDR.P14.terminal.entry`、`QDR.P14.sidepanel.entry`、`QDR.P02.search.empty`、`QDR.OBS01.usage.open`、`QDR.P03.list.empty`、`QDR.P03.create.empty`、`QDR.OBS03.sites.entry`、`QDR.OBS03.sites.empty`、`QDR.OBS03.sites.shared.empty`、`QDR.OBS03.sites.loading`、`QDR.P04.market.plugins.default`、`QDR.P04.market.skills.default`、`QDR.P04.market.connectors.default` 共 16 行需要补齐 `applicationService: verified`（[ADR-0383](../../../adr/ADR-0383.md)）、`hostIntegration: not-applicable`（[ADR-0379](../../../adr/ADR-0379.md) D2）以及真实默认 `BrowserWindow` 下的 `electronAcceptance` 读数与供 owner 签字的 `visualAcceptance` 证据包。

## Decision

1. 在 `apps/sage-shell/src/product/app/desktop/observed-pages.tsx`、`extensions-market.tsx` 与 `page.tsx` 中将 `GET /.sage/state` 与 `GET /.sage/extensions` 投影接入 `SitesPage`（含从 `共享给我的` 切回 `我的站点` 时的异步加载态 `QDR.OBS03.sites.loading`）、`AutomationPage`、`UsageEntry`、`终端` 入口按钮与 `ExtensionsMarketView`。
2. 在 `apps/sage-shell/scripts/dev-debug.mjs` 中为 `devRoot` 自动设置 `0o700` 权限，并在 `apps/sage-shell/src/product/app/desktop/new-matter.tsx` 中修复 `draftIdOf` 读取最新草稿（`value.drafts.at(-1)`），确保开发实例中的事项创建、工作区关联与上下文选择全链路跑通。
3. 在 `apps/sage-shell/test/product-app/desktop-knowledge-sites.spec.tsx` 与 `desktop-extensions.spec.tsx` 中补齐只 stub `fetch` 的正阴性对照测试。
4. 使用 `apps/sage-shell/scripts/capture-workbench-sites-automation-market-visual.mjs` 连接本机 `Sage Dev`（CDP `9222` / 主进程 inspector `9229`，数据根 `<HOME>/Library/Application Support/Sage Dev`），以真实鼠标坐标点击（`Input.dispatchMouseEvent`）逐行验证 16 个状态的触发、内容、320px 窄宽无横向溢出以及真实进程退出重启恢复。
5. 机器读数写入 [2026-10-25-workbench-sites-automation-market-acceptance-result.json](evidence/2026-10-25-workbench-sites-automation-market-acceptance-result.json)（`18/18 assertions passed`，`rows=16/16`，`restart=true`），截图写入 `assets/sage-reference/screenshots/2026-10-25-workbench-sites-automation-market/`。
6. 按 [ADR-0379](../../../adr/ADR-0379.md) D3，本文件将 `electronAcceptance` 升为 `verified`，并将 `visualAcceptance` 标记为 `pending-user-review` 等待 owner 审阅签字。

## Alternatives considered

1. **在未绑定事项/工作区的状态下跳过 `QDR.P01.home.workspace` 与 `QDR.P14.sidepanel.entry`**：被拒绝。修复 `devRoot` `0700` 权限与 `draftIdOf` 后，可在真实实例中直接创建事项、绑定工作区 `Sage` 并激活会话。
2. **AI 自行将 `visualAcceptance` 标为 `verified`**：被拒绝。[ADR-0379](../../../adr/ADR-0379.md) D3 规定视觉验收必须由 owner 逐行签字。

## Consequences

### 逐行真机验收读数（16/16 通过）

| 行 ID | 触发路径 | 真机观察结果 | 截图文件 | `electronAcceptance` | `visualAcceptance` |
| --- | --- | --- | --- | --- | --- |
| `QDR.P13.create.empty` | `侧栏 → 工作区` | 展示 `接入已有目录` 表单，`未选择文件夹`，3 项图标（`方格`/`闪电`/`星标`）与 3 项颜色（`绿`/`蓝`/`橙`） | `sage-p13-create-empty.png` | `verified` | `pending-user-review` |
| `QDR.P01.home.workspace` | `绑定工作区并激活事项后进入新任务` | 侧栏与输入区工作区标签均显示已绑定工作区 `Sage` | `sage-p01-home-workspace.png` | `verified` | `pending-user-review` |
| `QDR.O01.context.menu.open` | `点击输入区“添加上下文”` | 展开 `上下文类型` 根菜单（`目标`、`计划`、`站点`、`工作区文件`、`插件`、`技能` 共 6 项），再次点击关闭 | `sage-o01-context-menu-open.png` | `verified` | `pending-user-review` |
| `QDR.P14.terminal.entry` | `点击工作台顶栏“终端”按钮` | 按钮携带 `data-terminal-state` 投影状态，点击后显示工作台独立终端面板与会话内只读终端边界说明 | `sage-p14-terminal-entry.png` | `verified` | `pending-user-review` |
| `QDR.P14.sidepanel.entry` | `点击会话顶栏“侧面板”按钮` | 切换右侧产出物栏开闭状态（`data-rail="closed"` ↔ `data-rail="open"`） | `sage-p14-sidepanel-entry.png` | `verified` | `pending-user-review` |
| `QDR.P02.search.empty` | `搜索页输入无匹配查询并点击“执行搜索”` | 调用 `POST /.sage/search`，0 命中并显示明确状态说明 | `sage-p02-search-empty.png` | `verified` | `pending-user-review` |
| `QDR.OBS01.usage.open` | `点击侧栏左下角“用量”` | 打开 `用量` 对话框，展示 `套餐额度`、`资源包`、`data-usage-monitor="read"` 与操作按钮 | `sage-obs01-usage-open.png` | `verified` | `pending-user-review` |
| `QDR.P03.list.empty` | `侧栏 → 自动化` | 展示 `自动化`/`模板`/`执行记录` 三页签、保持设备唤醒横幅与 `data-automation-workspaces="1"` | `sage-p03-list-empty.png` | `verified` | `pending-user-review` |
| `QDR.P03.create.empty` | `自动化 → 新建自动化` | 打开 `新建自动化` 弹窗，工作区输入框占位显示 `可选工作区：Sage`，默认 `创建` 按钮为 `disabled` | `sage-p03-create-empty.png` | `verified` | `pending-user-review` |
| `QDR.OBS03.sites.entry` | `侧栏 → 站点` | 进入站点页面，标题为 `站点` | `sage-obs03-sites-empty.png` | `verified` | `pending-user-review` |
| `QDR.OBS03.sites.empty` | `站点默认“我的站点”页签` | `我的站点` 页签选中，展示工具栏与 `sites-store-unavailable` 状态说明 | `sage-obs03-sites-empty.png` | `verified` | `pending-user-review` |
| `QDR.OBS03.sites.shared.empty` | `站点 → 共享给我的` | `共享给我的` 页签选中，展示 `sites-store-unavailable` 状态说明 | `sage-obs03-sites-shared-empty.png` | `verified` | `pending-user-review` |
| `QDR.OBS03.sites.loading` | `从“共享给我的”切回“我的站点”` | 触发异步状态重读，`data-sites-loading="true"` 并展示 `.sites-loading`（`正在加载我的站点…`），完成后恢复 | `sage-obs03-sites-loading.png` | `verified` | `pending-user-review` |
| `QDR.P04.market.plugins.default` | `扩展管理 → 市场（插件）` | 展示 `发现 Plugins`、分类与排序工具栏、`data-installed-plugins-count="0"` | `sage-p04-market-plugins-default.png` | `verified` | `pending-user-review` |
| `QDR.P04.market.skills.default` | `扩展市场 → 技能` | 展示 `发现 Skills`、分类与排序工具栏、`data-installed-plugins-count="0"` | `sage-p04-market-skills-default.png` | `verified` | `pending-user-review` |
| `QDR.P04.market.connectors.default` | `扩展市场 → 连接器` | 展示 `发现 Connectors`、分类与排序工具栏、`data-installed-plugins-count="0"` | `sage-p04-market-connectors-default.png` | `verified` | `pending-user-review` |

### 窄宽与重启读数

1. **320px 窄宽检查**：在 `320×700` 视口下，`innerWidth = 320`，`scrollWidth = 320`（无横向溢出），截图 `sage-p04-market-320.png`。
2. **真实进程重启检查**：通过主进程 `app.quit()` 退出原进程并通过 `nodeCommand()` 重新拉起 `dev-debug.mjs --no-build --no-materialize`，重启后 `/.sage/state`（`workspaces.state = "read"`，事项持久化保留）与 `/.sage/extensions`（`state = "read"`）均恢复正常，截图 `sage-wsam-after-restart.png`。
3. **范围说明**：本批读数采自 `Sage Dev` 开发数据根（`<HOME>/Library/Application Support/Sage Dev`），不代表公开发布版 DMG 验收。
