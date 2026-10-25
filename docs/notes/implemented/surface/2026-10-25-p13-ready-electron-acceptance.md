---
name: p13-ready-electron-and-visual-acceptance
description: QDR.P13.create.ready（工作区已选示例目录）真机 Electron 验收与待签字视觉证据记录。当审阅 P13 工作区已选目录状态的真机 EA/VA 证据时使用。
---

# P13 工作区已选示例目录真机验收记录（2026-10-25）

## Problem

`QDR.P13.create.ready` 已完成 `ui: verified`、`applicationService: verified`（`GET /.sage/state`）与 `hostIntegration: not-applicable`（[ADR-0379](../../../adr/ADR-0379.md) D2），仍缺少真实默认 `BrowserWindow` 下的 `electronAcceptance` 读数与供 owner 签字的 `visualAcceptance` 证据包。

## Decision

1. 在 `apps/sage-shell/src/product/app/desktop/page.tsx` 的 `WorkspacePage` 源文件夹区域增加 `使用已接入目录` 按钮，当 `state.workspaces` 已读取到工作区（如 `Sage`）时可直接选用该目录展示 `.workspace-create-dir-row`（目录标题、`主要` 标签与路径）。
2. 使用 `apps/sage-shell/scripts/capture-p13-ready-visual.mjs` 连接本机 `Sage Dev`（CDP `9222` / 主进程 inspector `9229`，数据根 `<HOME>/Library/Application Support/Sage Dev`），完成 `4/4 assertions passed`、`rows=1/1`、`restart=true` 与 `320px` 窄宽无横向溢出（`scrollWidth = 320`）。
3. 机器读数写入 [2026-10-25-p13-ready-acceptance-result.json](evidence/2026-10-25-p13-ready-acceptance-result.json)，截图写入 `assets/sage-reference/screenshots/2026-10-25-p13-ready/`。
4. 按 [ADR-0379](../../../adr/ADR-0379.md) D3，本文件将 `electronAcceptance` 升为 `verified`，并将 `visualAcceptance` 标记为 `pending-user-review` 等待 owner 审阅签字。

## Alternatives considered

1. **在自动化脚本中阻塞等待 macOS 原生文件对话框**：被拒绝。通过消费已接入工作区列表提供 `使用已接入目录` 入口，既保持真实数据根投影，又可在非阻塞 UI 中直接核验已选目录形态。
2. **AI 自行将 `visualAcceptance` 标为 `verified`**：被拒绝。[ADR-0379](../../../adr/ADR-0379.md) D3 规定视觉验收必须由 owner 逐行签字。

## Consequences

### 真机验收读数（1/1 通过）

| 行 ID | 触发路径 | 真机观察结果 | 截图文件 | `electronAcceptance` | `visualAcceptance` |
| --- | --- | --- | --- | --- | --- |
| `QDR.P13.create.ready` | `工作区新建表单 → 点击“使用已接入目录”` | 源文件夹行展示 `Sage`、`主要` 标签、工作区路径以及状态说明 `已选用工作区 Sage；名称、图标和颜色尚未保存。` | `sage-p13-create-ready.png` | `verified` | `pending-user-review` |

### 窄宽与重启读数

1. **320px 窄宽检查**：在 `320×700` 视口下，`innerWidth = 320`，`scrollWidth = 320`（无横向溢出），截图 `sage-p13-create-ready-320.png`。
2. **真实进程重启检查**：通过主进程 `app.quit()` 退出原进程并通过 `nodeCommand()` 重新拉起 `dev-debug.mjs --no-build --no-materialize`，重启后 `/.sage/state` 恢复 `workspaces.state = "read"`，截图 `sage-p13-create-ready-after-restart.png`。
3. **范围说明**：本批读数采自 `Sage Dev` 开发数据根（`<HOME>/Library/Application Support/Sage Dev`），不代表公开发布版 DMG 验收。
