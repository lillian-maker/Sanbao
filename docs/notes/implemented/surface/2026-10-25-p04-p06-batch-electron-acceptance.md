---
name: p04-p06-batch-electron-and-visual-acceptance
description: QDR.P04 扩展管理已安装 5 行与 QDR.P06 设置页 12 行（常规入口、模式配置、任务监控、快捷键与语音快捷键弹窗）真机 Electron 验收与待签字视觉证据记录。当审阅 P04 已安装扩展与 P06 设置页这 17 行的真机 EA/VA 证据时使用。
---

# P04 扩展管理已安装 5 行与 P06 设置页 12 行真机验收记录（2026-10-25）

## Problem

`QDR.P04.installed.{skills.empty,connectors.empty,agents.empty,plugins.add.open,skills.add.open}`（5 行）与 `QDR.P06.settings.{general.entry,mode.entry,mode.default,task-monitor.entry,task-monitor.default,shortcuts.entry,shortcuts.default,shortcuts.search.voice,shortcuts.search.empty,shortcuts.send-menu.open,shortcuts.edit.settings,voice.shortcut.edit}`（12 行）已完成 UI 实现，且分别通过 `GET /.sage/extensions` 与 `GET /.sage/settings`（均为 `route-authority-matrix.json` 中的 `compliant` 路由）驱动状态读数，但尚未补齐只 stub `fetch` 的全链测试、按 [ADR-0379](../../../adr/ADR-0379.md) D2 的 `hostIntegration: not-applicable` 核定，以及真实默认 `BrowserWindow` 下的 `electronAcceptance` 读数与供 owner 签字的 `visualAcceptance` 证据包。

## Decision

1. 在 `apps/sage-shell/src/product/app/desktop/settings-view.tsx` 中将 `settings` 控制器传入 `模式配置`、`任务监控` 与 `快捷键` 子页，使其顶栏说明文案由 `GET /.sage/settings` 权威响应驱动（`本机设置已读取` vs `本机设置读取不可用`）。
2. 在 `apps/sage-shell/test/product-app/desktop-extensions.spec.tsx` 与 `apps/sage-shell/test/product-app/settings-controller-general.spec.tsx` 中补齐只 stub `fetch` 的正阴性对照测试，满足 [ADR-0383](../../../adr/ADR-0383.md) 五条判据。
3. 使用 `apps/sage-shell/scripts/capture-p04-p06-batch-visual.mjs` 连接本机 `Sage Dev`（CDP `9222` / 主进程 inspector `9229`，数据根 `<HOME>/Library/Application Support/Sage Dev`），以真实鼠标坐标点击（`Input.dispatchMouseEvent`）和真实键盘事件逐行验证 17 个状态的触发、选项集、退出恢复、320px 窄宽无横向溢出以及真实进程退出重启恢复。
4. 机器读数写入 [2026-10-25-p04-p06-batch-acceptance-result.json](evidence/2026-10-25-p04-p06-batch-acceptance-result.json)（`17/17 assertions passed`，`rows=17/17`，`restart=true`），截图写入 `assets/sage-reference/screenshots/2026-10-25-p04-p06-batch/`。
5. 按 [ADR-0379](../../../adr/ADR-0379.md) D3，本文件将 `electronAcceptance` 升为 `verified`，并将 `visualAcceptance` 标记为 `pending-user-review` 等待 owner 审阅签字。

## Alternatives considered

1. **仅用注入式 controller 测试声明 `applicationService: verified`**：被拒绝。违反 [ADR-0383](../../../adr/ADR-0383.md) D2.6。
2. **AI 自行将 `visualAcceptance` 标为 `verified`**：被拒绝。[ADR-0379](../../../adr/ADR-0379.md) D3 规定视觉验收必须由 owner 逐行签字。

## Consequences

### 逐行真机验收读数（17/17 通过）

| 行 ID | 触发路径 | 真机观察结果 | 退出与恢复 | 截图文件 | `electronAcceptance` | `visualAcceptance` |
| --- | --- | --- | --- | --- | --- | --- |
| `QDR.P04.installed.plugins.add.open` | `扩展管理 → 插件 → 添加插件` | 展开 `插件添加菜单`（`通过 Qoder 创建`、`上传 Plugin`） | 再次点击收起菜单 | `sage-p04-installed-plugins-add-open.png` | `verified` | `pending-user-review` |
| `QDR.P04.installed.skills.empty` | `扩展管理 → 技能` | 技能标签选中，计数为 `—`，数据区显示 `这一类扩展还没有本地存储（extensions-home-absent）——本版本未接通，不是读取失败` | 切换其他页签 | `sage-p04-installed-skills-empty.png` | `verified` | `pending-user-review` |
| `QDR.P04.installed.skills.add.open` | `扩展管理 → 技能 → 添加技能` | 展开 `技能添加菜单`（`通过 Qoder 创建`、`上传 Skill`） | 再次点击收起菜单 | `sage-p04-installed-skills-add-open.png` | `verified` | `pending-user-review` |
| `QDR.P04.installed.connectors.empty` | `扩展管理 → 连接器` | 连接器标签选中，计数为 `—`，保留 `添加 MCP` 入口，数据区显示 `extensions-home-absent` 说明 | 切换其他页签 | `sage-p04-installed-connectors-empty.png` | `verified` | `pending-user-review` |
| `QDR.P04.installed.agents.empty` | `扩展管理 → 智能体` | 智能体标签选中，计数为 `—`，无任何添加入口，数据区显示 `extensions-home-absent` 说明 | 切换其他页签 | `sage-p04-installed-agents-empty.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.general.entry` | `设置导航 → 常规` | 导航项 `aria-current="page"`，顶栏说明显示 `本机设置已读取`，展示 4 组 19 行 | 点击其他导航项 | `sage-p06-settings-general-entry.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.mode.entry` | `设置导航 → 模式配置` | 导航项 `aria-current="page"`，进入模式配置子页 | 点击其他导航项 | `sage-p06-settings-mode-default.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.mode.default` | `设置导航 → 模式配置默认页` | 顶栏说明显示 `本机设置已读取`，展示 `编程` 与 `通用` 2 组共 12 行 | 点击其他导航项 | `sage-p06-settings-mode-default.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.task-monitor.entry` | `设置导航 → 任务监控` | 导航项 `aria-current="page"`，进入任务监控子页 | 点击其他导航项 | `sage-p06-settings-task-monitor-default.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.task-monitor.default` | `设置导航 → 任务监控默认页` | 顶栏说明显示 `本机设置已读取`，展示 5 组 14 行且 `设置任务回顾` 按钮为 `disabled` | 点击其他导航项 | `sage-p06-settings-task-monitor-default.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.shortcuts.entry` | `设置导航 → 快捷键` | 导航项 `aria-current="page"`，进入快捷键子页 | 点击其他导航项 | `sage-p06-settings-shortcuts-default.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.shortcuts.default` | `设置导航 → 快捷键默认页` | 顶栏说明显示 `本机设置已读取`，展示 5 组 16 条观测命令 | 进行搜索或打开子控件 | `sage-p06-settings-shortcuts-default.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.shortcuts.search.voice` | `快捷键搜索输入“语音”` | 列表过滤为 `语音` 分组 4 条命令 | 修改或清空搜索 | `sage-p06-settings-shortcuts-search-voice.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.shortcuts.search.empty` | `快捷键搜索输入 sanbao-fixture-no-match-20260921` | 显示无匹配提示与 `清空搜索` 按钮，命令列表为 0 行 | 点击 `清空搜索` 恢复 16 条命令 | `sage-p06-settings-shortcuts-search-empty.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.shortcuts.send-menu.open` | `快捷键 → 打开发送消息组合框` | 展开 `Enter`（选中）与 `⌘ Enter` 两项菜单 | `Escape` 关闭并恢复 `Enter` | `sage-p06-settings-shortcuts-send-menu-open.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.shortcuts.edit.settings` | `快捷键 → 点击“修改 设置 快捷键”` | 打开 `修改“设置”快捷键` 弹窗，`按下新快捷键` 与 `保存快捷键` 均为 `disabled` | 点击 `取消` 关闭弹窗 | `sage-p06-settings-shortcuts-edit-settings.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.voice.shortcut.edit` | `语音设置 → 点击“修改 实时语音快捷键 快捷键”` | 打开 `修改“实时语音快捷键”快捷键` 弹窗，`按下新快捷键` 与 `保存快捷键` 均为 `disabled` | 点击 `取消` 关闭弹窗 | `sage-p06-settings-voice-shortcut-edit.png` | `verified` | `pending-user-review` |

### 窄宽与重启读数

1. **320px 窄宽检查**：在 `320×700` 视口下，`innerWidth = 320`，`scrollWidth = 320`（无横向溢出），截图 `sage-p06-settings-shortcuts-320.png`。
2. **真实进程重启检查**：通过主进程 `app.quit()` 退出原进程并通过 `nodeCommand()` 重新拉起 `dev-debug.mjs --no-build --no-materialize`，重启后 `/.sage/extensions` 与 `/.sage/settings` 均恢复 `state = "read"`，截图 `sage-p04-p06-batch-after-restart.png`。
3. **范围说明**：本批读数采自 `Sage Dev` 开发数据根（`<HOME>/Library/Application Support/Sage Dev`），不代表公开发布版 DMG 验收。
