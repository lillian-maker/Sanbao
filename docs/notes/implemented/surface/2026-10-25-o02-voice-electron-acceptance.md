---
name: o02-voice-electron-and-visual-acceptance
description: QDR.O02 输入区上下文菜单 5 行与 QDR.P06 语音下拉菜单 4 行真机 Electron 验收与待签字视觉证据记录。当审阅 O02 上下文菜单与 P06 语音下拉菜单的真机 EA/VA 证据时使用。
---

# O02 输入区上下文菜单与 P06 语音下拉菜单真机验收记录（2026-10-25）

## Problem

`QDR.O02.goal.mode.active`、`QDR.O02.plan.mode.active`、`QDR.O02.sites.templates.open`、`QDR.O02.skills.menu.open`、`QDR.O02.plugins.menu.open` 以及 `QDR.P06.settings.voice.{tone,speed,duration,input-device}.open` 共 9 行已完成 `ui: verified`、`applicationService: verified` 与 `hostIntegration: not-applicable`（[ADR-0379](../../../adr/ADR-0379.md)、[ADR-0383](../../../adr/ADR-0383.md)），仍缺少真实默认 `BrowserWindow` 下的 `electronAcceptance` 读数与供 owner 签字的 `visualAcceptance` 证据包。

## Decision

1. 使用 `apps/sage-shell/scripts/capture-o02-voice-shortcuts-visual.mjs` 连接本机 `Sage Dev`（CDP `9222` / 主进程 inspector `9229`，数据根 `<HOME>/Library/Application Support/Sage Dev`），以真实鼠标坐标点击（`Input.dispatchMouseEvent`）和真实键盘事件（`Input.dispatchKeyEvent`）逐行验证 9 个状态的触发、选项集、退出恢复、320px 窄宽无横向溢出以及真实进程退出重启恢复。
2. 机器读数写入 [2026-10-25-o02-voice-acceptance-result.json](evidence/2026-10-25-o02-voice-acceptance-result.json)（`12/12 assertions passed`，`rows=9/9`，`restart=true`），截图写入 `assets/sage-reference/screenshots/2026-10-25-o02-voice/`。
3. 按 [ADR-0379](../../../adr/ADR-0379.md) D3，本文件将 `electronAcceptance` 升为 `verified`，并将 `visualAcceptance` 标记为 `pending-user-review` 等待 owner 审阅签字。

## Alternatives considered

1. **仅用 jsdom 测试代替真机窗口读数**：被拒绝。jsdom 不运行真实 Chromium 布局、窄宽回流或 Electron 进程重启恢复。
2. **AI 自行将 `visualAcceptance` 标为 `verified`**：被拒绝。[ADR-0379](../../../adr/ADR-0379.md) D3 规定视觉验收必须由 owner 逐行签字。

## Consequences

### 逐行真机验收读数（9/9 通过）

| 行 ID | 触发路径 | 真机观察结果 | 退出与恢复 | 截图文件 | `electronAcceptance` | `visualAcceptance` |
| --- | --- | --- | --- | --- | --- | --- |
| `QDR.O02.goal.mode.active` | `添加上下文 → 目标` | 渲染 `目标模式已开启` 胶囊（`目标×`），焦点回到 `任务输入` | 点击 `关闭目标模式` 移除胶囊 | `sage-o02-goal-mode-active.png` | `verified` | `pending-user-review` |
| `QDR.O02.plan.mode.active` | `添加上下文 → 计划` | 渲染 `计划模式已开启` 胶囊（`计划×`），与目标模式互斥 | 点击 `关闭计划模式` 移除胶囊 | `sage-o02-plan-mode-active.png` | `verified` | `pending-user-review` |
| `QDR.O02.sites.templates.open` | `添加上下文 → 站点` | 展开 `站点起步模板` 面板（6 分类标签、落地页 10 模板卡）与 `站点` 胶囊 | 点击 `收起模板` 后 `站点` 胶囊保留，点击 `移除站点` 完整清除 | `sage-o02-sites-templates-open.png` | `verified` | `pending-user-review` |
| `QDR.O02.skills.menu.open` | `添加上下文 → 技能` | 展开 `技能选择` 子菜单（含 `搜索技能` 输入框、状态说明与管理入口） | `Escape` 关闭菜单 | `sage-o02-skills-menu-open.png` | `verified` | `pending-user-review` |
| `QDR.O02.plugins.menu.open` | `添加上下文 → 插件` | 展开 `插件选择` 子菜单（含 `搜索插件` 输入框、状态说明与管理入口） | `Escape` 关闭菜单 | `sage-o02-plugins-menu-open.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.voice.tone.open` | `设置 → 语音 → 播报音色` | 展开 7 项音色（`Amy`、`Siqi Liu （刘思齐）`、`Evan`、`Anna Su`、`Anna`、`Lily`、`Lufeng`），`Amy` 默认选中 | `Escape` 关闭并恢复 `Amy` | `sage-p06-voice-tone-open.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.voice.speed.open` | `设置 → 语音 → 播报速度` | 展开 3 项语速（`慢速`、`正常`、`快速`），`正常` 默认选中 | `Escape` 关闭并恢复 `正常` | `sage-p06-voice-speed-open.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.voice.duration.open` | `设置 → 语音 → 录音纪要最长时长` | 向上展开 3 项时长（`5 分钟`、`7 分钟`、`10 分钟`），`5 分钟` 默认选中 | `Escape` 关闭并恢复 `5 分钟` | `sage-p06-voice-duration-open.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.voice.input-device.open` | `设置 → 语音 → 输入设备` | 展开 3 项设备（`自动` 及两项内置麦克风快照），`自动` 默认选中 | `Escape` 关闭并恢复 `自动` | `sage-p06-voice-input-device-open.png` | `verified` | `pending-user-review` |

### 窄宽与重启读数

1. **320px 窄宽检查**：在 `320×700` 视口下，`innerWidth = 320`，`scrollWidth = 320`（无横向溢出），截图 `sage-p06-voice-320.png`。
2. **真实进程重启检查**：通过主进程 `app.quit()` 退出原进程并通过 `nodeCommand()` 重新拉起 `dev-debug.mjs --no-build --no-materialize`，重启后 `/.sage/bootstrap` 恢复 `auth.status = "signed-in"`，`/.sage/settings` 恢复 `state = "read"`，截图 `sage-o02-voice-after-restart.png`。
3. **范围说明**：本批读数采自 `Sage Dev` 开发数据根（`<HOME>/Library/Application Support/Sage Dev`），不代表公开发布版 DMG 验收。
