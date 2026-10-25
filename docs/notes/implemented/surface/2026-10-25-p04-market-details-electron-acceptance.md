---
name: p04-market-details-electron-and-visual-acceptance
description: QDR.P04 扩展市场搜索、精选、最新及详情视图 11 行（PPT 详情、Superpowers 折叠与展开、Context7 详情与连接器错误、技能市场精选/最新/搜索命中/搜索无匹配、深入研究详情、GitHub 连接器详情）真机 Electron 验收与待签字视觉证据记录。当审阅 P04 扩展市场这 11 行的真机 EA/VA 证据时使用。
---

# P04 扩展市场搜索、筛选与详情视图 11 行真机验收记录（2026-10-25）

## Problem

`QDR.P04.market.{plugins.ppt.detail,plugins.superpowers.detail,plugins.superpowers.expanded,plugins.context7.detail,connectors.context7.error,skills.featured,skills.latest,skills.search.match,skills.search.empty,skills.deep-research.detail,connectors.github.detail}` 共 11 行是全库最后一批 `ui: pending`（`needCode=true`）的 required 状态行，需在可达桌面渲染器 `apps/sage-shell/src/product/app/desktop/extensions-market.tsx` 中实现并接入 `GET /.sage/extensions` 控制器，补齐只 stub `fetch` 的全链测试（[ADR-0383](../../../adr/ADR-0383.md)）、按 [ADR-0379](../../../adr/ADR-0379.md) D2 核定 `hostIntegration: not-applicable`，并完成真实默认 `BrowserWindow` 下的 `electronAcceptance` 读数与供 owner 签字的 `visualAcceptance` 证据包。

## Decision

1. 在 `apps/sage-shell/src/product/app/desktop/extensions-market.tsx` 中实现 11 个观测状态：当 `GET /.sage/extensions` 返回 `state = "read"`（`storeVerified === true`）时，在保留 `market-provider-unavailable` 状态说明的同时渲染观测目录快照卡片与 6 个详情视图（`PPT`、`Superpowers` 折叠/展开、`Context7`、`context7` 读取失败重试、`深入研究`、`GitHub`）以及技能市场的 `精选` 类别、`最新` 排序、`深入研究` 搜索命中与专用无匹配查询状态；当 `GET /.sage/extensions` 拒绝时，不渲染快照卡片（阴性对照成立）。
2. 在 `apps/sage-shell/test/product-app/desktop-extensions.spec.tsx` 中补齐只 stub `fetch` 的正阴性对照测试（`2887 passed`）。
3. 使用 `apps/sage-shell/scripts/capture-p04-market-details-visual.mjs` 连接本机 `Sage Dev`（CDP `9222` / 主进程 inspector `9229`，数据根 `<HOME>/Library/Application Support/Sage Dev`），以真实鼠标坐标点击（`Input.dispatchMouseEvent`）逐行验证 11 个状态的触发、内容、返回恢复、320px 窄宽无横向溢出以及真实进程退出重启恢复。
4. 机器读数写入 [2026-10-25-p04-market-details-acceptance-result.json](evidence/2026-10-25-p04-market-details-acceptance-result.json)（`14/14 assertions passed`，`rows=11/11`，`restart=true`），截图写入 `assets/sage-reference/screenshots/2026-10-25-p04-market-details/`。
5. 按 [ADR-0379](../../../adr/ADR-0379.md) D3，本文件将 `electronAcceptance` 升为 `verified`，并将 `visualAcceptance` 标记为 `pending-user-review` 等待 owner 审阅签字。

## Alternatives considered

1. **伪造在线市场安装成功回执**：被拒绝。所有详情页操作按钮均明确标注扩展安装治理链未建立，仅展示观测结构摘要，不执行真实安装或调用外部市场服务。
2. **AI 自行将 `visualAcceptance` 标为 `verified`**：被拒绝。[ADR-0379](../../../adr/ADR-0379.md) D3 规定视觉验收必须由 owner 逐行签字。

## Consequences

### 逐行真机验收读数（11/11 通过）

| 行 ID | 触发路径 | 真机观察结果 | 退出与恢复 | 截图文件 | `electronAcceptance` | `visualAcceptance` |
| --- | --- | --- | --- | --- | --- | --- |
| `QDR.P04.market.plugins.ppt.detail` | `插件市场 → 查看 PPT 详情` | 展示 `PPT` 详情（`v0.1.1 · @SanBao 示例`、`office` 技能与连接器、套件说明） | 点击面包屑 `插件` 返回插件市场 | `sage-p04-market-plugins-ppt-detail.png` | `verified` | `pending-user-review` |
| `QDR.P04.market.plugins.superpowers.detail` | `插件市场 → 查看 Superpowers 详情` | 展示 `Superpowers` 详情（`v6.3.0 · @Jesse Vincent`），默认折叠展示前 6 项技能与 `展开全部` 按钮 | 点击 `展开全部` 或返回插件市场 | `sage-p04-market-plugins-superpowers-detail.png` | `verified` | `pending-user-review` |
| `QDR.P04.market.plugins.superpowers.expanded` | `Superpowers 详情 → 展开全部` | 展开全部 14 项技能，按钮变为 `收起` | 点击 `收起` 恢复 6 项并返回插件市场 | `sage-p04-market-plugins-superpowers-expanded.png` | `verified` | `pending-user-review` |
| `QDR.P04.market.plugins.context7.detail` | `插件市场 → 查看 Context7 详情` | 展示 `Context7` 详情（`v1.0.0 · @Upstash`、`context7-mcp` 技能、`docs` 命令、`context7` 连接器入口） | 点击 `context7` 连接器或返回插件市场 | `sage-p04-market-plugins-context7-detail.png` | `verified` | `pending-user-review` |
| `QDR.P04.market.connectors.context7.error` | `Context7 详情 → 点击“context7 连接器”` | 展示 `暂时无法读取详情` 失败视图与 `重试` 按钮，点击后显示 `第 1 次重试：市场服务未接通（market-provider-unavailable）。` | 点击面包屑 `Context7` 返回详情页 | `sage-p04-market-connectors-context7-error.png` | `verified` | `pending-user-review` |
| `QDR.P04.market.skills.featured` | `技能市场 → 点击“精选”类别` | `精选` 按钮 `aria-pressed="true"`，展示 `创建计划`、`代码分析` 等精选技能快照 | 点击 `全部` 恢复默认列表 | `sage-p04-market-skills-featured.png` | `verified` | `pending-user-review` |
| `QDR.P04.market.skills.latest` | `技能市场 → 点击“最新”排序` | `最新` 按钮 `aria-pressed="true"`，展示 `夸克｜图片转 Excel` 等最新技能快照 | 点击 `热门` 恢复默认排序 | `sage-p04-market-skills-latest.png` | `verified` | `pending-user-review` |
| `QDR.P04.market.skills.search.match` | `技能市场搜索输入“深入研究”` | 快照列表收敛为 `深入研究` 1 项 | 修改或清空搜索 | `sage-p04-market-skills-search-match.png` | `verified` | `pending-user-review` |
| `QDR.P04.market.skills.search.empty` | `技能市场搜索输入 sanbao-fixture-no-match-20260921` | 显示 `没有匹配的扩展` 与 `清空搜索` 按钮 | 点击 `清空搜索` 恢复技能快照 | `sage-p04-market-skills-search-empty.png` | `verified` | `pending-user-review` |
| `QDR.P04.market.skills.deep-research.detail` | `技能市场 → 查看 深入研究 详情` | 展示 `深入研究` 技能详情（`v1.0.0 · @Jose-Luis-Nunez`、`Decision Tree` 与 `Report Template` 代码块） | 点击面包屑 `技能` 返回技能市场 | `sage-p04-market-skills-deep-research-detail.png` | `verified` | `pending-user-review` |
| `QDR.P04.market.connectors.github.detail` | `连接器市场 → 查看 GitHub 详情` | 展示 `GitHub` 连接器详情（`v1.0.1 · @GitHub`、`MCP 服务 1`、`https://api.githubcopilot.com/mcp/`） | 点击面包屑 `连接器` 返回连接器市场 | `sage-p04-market-connectors-github-detail.png` | `verified` | `pending-user-review` |

### 窄宽与重启读数

1. **320px 窄宽检查**：在 `320×700` 视口下，`innerWidth = 320`，`scrollWidth = 320`（无横向溢出），截图 `sage-p04-market-details-320.png`。
2. **真实进程重启检查**：通过主进程 `app.quit()` 退出原进程并通过 `nodeCommand()` 重新拉起 `dev-debug.mjs --no-build --no-materialize`，重启后 `/.sage/extensions` 恢复 `state = "read"`，截图 `sage-p04-market-details-after-restart.png`。
3. **范围说明**：本批读数采自 `Sage Dev` 开发数据根（`<HOME>/Library/Application Support/Sage Dev`），不代表公开发布版 DMG 验收。
