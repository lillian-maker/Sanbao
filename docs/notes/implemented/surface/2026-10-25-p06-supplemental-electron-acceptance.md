---
name: p06-supplemental-electron-and-visual-acceptance
description: QDR.P06 设置补充项 17 行（桌面宠物、记忆、数据导入、扩展管理、钩子、电脑操控、移动端入口与半成品页、Git、Worktrees、工作区索引、连接、安全、已归档、实验功能、网络、QQQ 游乐场）真机 Electron 验收与待签字视觉证据记录。当审阅 P06 设置补充 17 行的真机 EA/VA 证据时使用。
---

# P06 设置补充项 17 行真机验收记录（2026-10-25）

## Problem

`QDR.P06.settings.{pet.entry,memory.entry,import.entry,extensions.entry,hooks.entry,computer-control.entry,mobile.entry,mobile.partial,git.entry,worktrees.entry,workspace-index.entry,connections.entry,security.entry,archived-tasks.entry,experiments.entry,network.entry,playground.entry}` 共 17 行已在设置导航与补充子页实现，并通过 `GET /.sage/settings`（`route-authority-matrix.json` 中的 `compliant` 路由）驱动状态读数，但尚未补齐只 stub `fetch` 的全链测试、按 [ADR-0379](../../../adr/ADR-0379.md) D2 的 `hostIntegration: not-applicable` 核定，以及真实默认 `BrowserWindow` 下的 `electronAcceptance` 读数与供 owner 签字的 `visualAcceptance` 证据包。

## Decision

1. 在 `apps/sage-shell/src/product/app/desktop/mobile-page.tsx` 与 `settings-view.tsx` 中将 `settings` 控制器传入 `移动端` 子页与全部 15 个补充子页，使其说明文案由 `GET /.sage/settings` 权威响应驱动（`本机设置已读取` vs `本机设置读取不可用`）。
2. 在 `apps/sage-shell/test/product-app/settings-controller-general.spec.tsx` 中补齐只 stub `fetch` 的正阴性对照测试，满足 [ADR-0383](../../../adr/ADR-0383.md) 五条判据。
3. 使用 `apps/sage-shell/scripts/capture-p06-supplemental-visual.mjs` 连接本机 `Sage Dev`（CDP `9222` / 主进程 inspector `9229`，数据根 `<HOME>/Library/Application Support/Sage Dev`），以真实鼠标坐标点击（`Input.dispatchMouseEvent`）逐行验证 17 个状态的触发、子页结构、320px 窄宽无横向溢出以及真实进程退出重启恢复。
4. 机器读数写入 [2026-10-25-p06-supplemental-acceptance-result.json](evidence/2026-10-25-p06-supplemental-acceptance-result.json)（`19/19 assertions passed`，`rows=17/17`，`restart=true`），截图写入 `assets/sage-reference/screenshots/2026-10-25-p06-supplemental/`。
5. 按 [ADR-0379](../../../adr/ADR-0379.md) D3，本文件将 `electronAcceptance` 升为 `verified`，并将 `visualAcceptance` 标记为 `pending-user-review` 等待 owner 审阅签字。

## Alternatives considered

1. **仅用静态数组导航声明 `applicationService: verified`**：被拒绝。通过 `settings` 控制器驱动子页状态文案并在测试中提供 `read` vs `unavailable` 阴性对照，满足 [ADR-0383](../../../adr/ADR-0383.md) 五条判据。
2. **AI 自行将 `visualAcceptance` 标为 `verified`**：被拒绝。[ADR-0379](../../../adr/ADR-0379.md) D3 规定视觉验收必须由 owner 逐行签字。

## Consequences

### 逐行真机验收读数（17/17 通过）

| 行 ID | 触发路径 | 真机观察结果 | 截图文件 | `electronAcceptance` | `visualAcceptance` |
| --- | --- | --- | --- | --- | --- |
| `QDR.P06.settings.pet.entry` | `设置导航 → 桌面宠物` | 导航项 `aria-current="page"`，顶栏说明显示 `本机设置已读取`，展示观测分组与行 | `sage-p06-settings-pet-entry.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.memory.entry` | `设置导航 → 记忆` | 导航项 `aria-current="page"`，顶栏说明显示 `本机设置已读取`，展示观测分组与行 | `sage-p06-settings-memory-entry.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.import.entry` | `设置导航 → 数据导入` | 导航项 `aria-current="page"`，顶栏说明显示 `本机设置已读取`，展示观测分组与行 | `sage-p06-settings-import-entry.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.extensions.entry` | `设置导航 → 扩展管理` | 导航项 `aria-current="page"`，顶栏说明显示 `本机设置已读取`，展示观测分组与行 | `sage-p06-settings-extensions-entry.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.hooks.entry` | `设置导航 → 钩子` | 导航项 `aria-current="page"`，顶栏说明显示 `本机设置已读取`，展示观测分组与行 | `sage-p06-settings-hooks-entry.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.computer-control.entry` | `设置导航 → 电脑操控` | 导航项 `aria-current="page"`，顶栏说明显示 `本机设置已读取`，展示观测分组与行 | `sage-p06-settings-computer-control-entry.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.mobile.entry` | `设置导航 → 移动端` | 导航项 `aria-current="page"`，进入移动端设置子页 | `sage-p06-settings-mobile-partial.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.mobile.partial` | `设置导航 → 移动端页面` | 展示 `下载移动端` 卡片、`启用远程控制 · 尚未接通` 卡片（含 `本机设置已读取` 与 2 个禁用 `switch`） | `sage-p06-settings-mobile-partial.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.git.entry` | `设置导航 → Git` | 导航项 `aria-current="page"`，顶栏说明显示 `本机设置已读取`，展示观测分组与行 | `sage-p06-settings-git-entry.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.worktrees.entry` | `设置导航 → Worktrees` | 导航项 `aria-current="page"`，顶栏说明显示 `本机设置已读取`，展示观测分组与行 | `sage-p06-settings-worktrees-entry.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.workspace-index.entry` | `设置导航 → 工作区索引` | 导航项 `aria-current="page"`，顶栏说明显示 `本机设置已读取`，展示观测分组与行 | `sage-p06-settings-workspace-index-entry.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.connections.entry` | `设置导航 → 连接` | 导航项 `aria-current="page"`，顶栏说明显示 `本机设置已读取`，展示观测分组与行 | `sage-p06-settings-connections-entry.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.security.entry` | `设置导航 → 安全` | 导航项 `aria-current="page"`，顶栏说明显示 `本机设置已读取`，展示三层安全扫描行 | `sage-p06-settings-security-entry.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.archived-tasks.entry` | `设置导航 → 已归档` | 导航项 `aria-current="page"`，顶栏说明显示 `本机设置已读取`，展示观测分组与行 | `sage-p06-settings-archived-tasks-entry.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.experiments.entry` | `设置导航 → 实验功能` | 导航项 `aria-current="page"`，顶栏说明显示 `本机设置已读取`，展示观测分组与行 | `sage-p06-settings-experiments-entry.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.network.entry` | `设置导航 → 网络` | 导航项 `aria-current="page"`，顶栏说明显示 `本机设置已读取`，展示观测分组与行 | `sage-p06-settings-network-entry.png` | `verified` | `pending-user-review` |
| `QDR.P06.settings.playground.entry` | `设置导航 → QQQ 游乐场` | 导航项 `aria-current="page"`，顶栏说明显示 `本机设置已读取`，展示观测分组与行 | `sage-p06-settings-playground-entry.png` | `verified` | `pending-user-review` |

### 窄宽与重启读数

1. **320px 窄宽检查**：在 `320×700` 视口下，`innerWidth = 320`，`scrollWidth = 320`（无横向溢出），截图 `sage-p06-settings-mobile-320.png`。
2. **真实进程重启检查**：通过主进程 `app.quit()` 退出原进程并通过 `nodeCommand()` 重新拉起 `dev-debug.mjs --no-build --no-materialize`，重启后 `/.sage/settings` 恢复 `state = "read"`，截图 `sage-p06-supplemental-after-restart.png`。
3. **范围说明**：本批读数采自 `Sage Dev` 开发数据根（`<HOME>/Library/Application Support/Sage Dev`），不代表公开发布版 DMG 验收。
