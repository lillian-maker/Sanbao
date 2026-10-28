---
name: desktop-ux-layout-coherence
description: Sage.app 启动桌面 12 个页面的真机 UX 交互与布局审计及修复记录。当复核桌面外壳、侧栏浮层、搜索页对齐、会话页次级抽屉卡片化或工作区/扩展页样式时使用。
---

# Sage.app 启动桌面逐页 UX 交互与布局修复（2026-10-28）

- 决策：[ADR-0406](../../../adr/ADR-0406.md)
- 代码：`apps/sage-shell/src/product/app/desktop/page.tsx`、`apps/sage-shell/src/product/app/desktop/styles.ts`
- 测试：`apps/sage-shell/test/product-app/desktop-page.spec.tsx`（含切换导航自动关闭用量弹窗回归）

## Problem

真机遍历 Sage.app 全部 12 个桌面页面并采集截图后，定位到 6 处造成「页面 UX 交互与布局混乱」的结构性根因：

1. **顶部试用横幅遮挡页面顶栏**：`#sage-trial-banner` 以 `position: fixed; top: 0` 注入 `body`（高约 34px），而 `.sage-desktop.product-window` 无顶部内边距補償，导致首页右上角 `终端` / `下载移动端` 按钮及工作区页顶部的 `ReadStatus` 状态卡被横幅截断上半截。
2. **侧栏「用量」与「账号与设置」浮层残留遮挡**：`UsageEntry` 未随页面路由 `page` 变化自动收起，且外点监听仅绑定 `pointerdown` 未绑定 `click`。点开一次「用量」后切换任何页面，白色浮层始终钉在侧栏下半部，遮挡 `知识中心` / `协作` / `站点` / `自动化` / `扩展` 五个导航项。
3. **搜索页垂直下沉（上半屏 65% 空白）**：`SearchPage` 同时挂载了 `welcome-content search-page`，继承了 `.welcome-content` 的 `margin: auto auto clamp(27px, 12vh, 120px)`，在 flex 容器 `.home-page` 中被推到屏幕下半截。
4. **主会话页（`DesktopSessionView`）次级模块无样式裸排 + 右栏「路径」拆字换行**：
   - `.side-chats-section`、`.session-archive-section`、`.archive-group`、`.archive-head`、`.conversation > .control-note` 在 `styles.ts` 中无卡片容器规则，直接以无边距裸文本贴在 `.conversation` 左边缘堆叠。
   - 右栏 `.rail-env-row` 缺少 `word-break: break-all`，遇到长 Unix 路径时把前缀拆成 `路\n径：/private/...`；`.artifact-rail-header` 未设 flex 两端对齐，`产出物` 与 `观察文件变化` 连在一起。
5. **工作区页操作按钮全宽拉伸、事项与草案区域无卡片边界**：`.workspace-entry > .text-button` 在 grid 中占满整行宽度；`.matter-section`、`.draft-section`、`.edit-drafts-section` 无卡片容器样式。
6. **扩展管理空状态连字 & 观测页面顶栏缺少分隔**：`.extensions-empty` 未设 flex 列布局，导致 `<strong>暂无已安装扩展</strong>` 与 `<small>从市场安装…</small>` 粘在同一行；`知识中心` / `协作` / `站点` 顶栏二级 Tab 与下方 `<h1>` 之间缺少视觉分隔。

## Decision

1. **顶部横幅自适应避让**：在 `styles.ts` 中使用 `body:has(#sage-trial-banner) .sage-desktop.product-window { padding-top: 34px; }` 与 `.home-page > .desktop-read:first-child { margin-top: 18px; }`，仅在横幅存在时避让，不改 `TRIAL_BANNER_SCRIPT` 字面量。
2. **侧栏浮层生命周期收口**：`UsageEntry` 接收 `page` prop 并在 `[page]` 变化时自动关闭；`UsageEntry` 与 `AccountEntry` 外点监听同时覆盖 `pointerdown` 与 `click`，关闭时同步重置子菜单状态。
3. **二级页面标准顶部对齐**：`.welcome-content.search-page` 覆写 `margin: 0 auto 27px; padding: 26px 0`，与其余二级页面保持同一顶部基线。
4. **会话页次级模块与工作区模块统一归入白卡系统**：为 `.side-chats-section`、`.session-archive-section`、`.terminal-section`、`.tool-results-section`、`.control-list`、`.conversation > .control-note` 以及工作区 `.matter-section` / `.draft-section` / `.edit-drafts-section` 补齐基于 `--sage-*` token 的卡片边框、圆角、内边距与行级胶囊按钮样式；修复 `.rail-env-row` 的 `word-break: break-all` 与 `.extensions-empty` 的 flex 列布局。

## Alternatives considered

- 直接删除会话页底部的侧聊/终端/档案 DOM 节点：会破坏现有 `desktop-session*.spec.tsx` 对各区域可访问性与诚实状态的契约断言，否决。
- 修改 `trial-mode.ts` 的 `TRIAL_BANNER_SCRIPT` 改用 static 定位：`trial-mode.spec.ts` 严格钉住注入脚本字面量与 `position:fixed`，改脚本会破坏安全契约测试，否决。

## Consequences

- 真机复测确认：顶栏不再被横幅裁切、切换导航自动收起用量浮层、搜索页回到顶部对齐、会话页次级区与工作区页全部以对齐白卡呈现、右栏长路径不再拆断标签、扩展页空状态分行居中。
- 全部样式仅使用 `--sage-*` 语义 token，零裸色值；`test/product-app/` 39 个测试文件（509 条用例）与全仓 51/51 门禁全部通过。
