---
title: Sage 桌面端 UI/UX 极致化打磨波次总计划（UX-W1 至 UX-W4）
doc_type: workflow
module: sage-shell
topic: sage-uiux-craft-waves-plan
status: stable
created: 2026-12-07
updated: 2026-12-08
owner: self
source: human+ai
---

# Sage 桌面端 UI/UX 极致化打磨波次总计划

- 日期：2026-12-08
- 规范基线：[apps/sage-shell/DESIGN.md](../../apps/sage-shell/DESIGN.md)（Stitch `@google/design.md@0.4.0`）与 [ADR-0631](../adr/ADR-0631.md)（Figma `dnmr3E1NLP19pX3X3ZSRxo` 拓扑权威）
- 编号约定：使用 `UX-W*` 避免与 `BR-01..78`、`BC-01..22`、`MCP-PROD-01..10` 冲突。

## 波次总览与下一批指针

| 波次 | 主题 | 状态 | 对应 ADR / 提交 | 关键验证门禁 |
| --- | --- | :---: | --- | --- |
| **UX-W1** | Stitch `DESIGN.md` 单源契约、`oklab`/a11y/排版工艺底座、审批坞/滚动/错误边界/搜索/焦点 P0 清零 | **done** | [ADR-0635](../adr/ADR-0635.md) (`3f302dd8a`) | `gate:full` 63/63 + Electron 实拍 |
| **UX-W2** | 7 级 `--sage-fs-*` Dynamic Type（`accessibility` 族 + 冷启动直出）、200% 缩放页头与 `.shell-topline` 隔离 | **done** | [ADR-0636](../adr/ADR-0636.md) (`c915c4014`) | `gate:full` 63/63 + Electron `x-large`/200% 实拍 |
| **UX-W2.5** | D5 原生 `linear()` 弹簧与 `@starting-style`、触控热区/44px/窄窗 `scroll-snap`、渐进渲染、`design:lint` 与 `approval-inflight` 统一 | **done** | [ADR-0637](../adr/ADR-0637.md) (`fc2bc8bc1`) | `design:lint` + `gate:full` 63/63 + Electron 实拍 |
| **UX-W3** | 窗口几何与重载持久化、单调 `readSeq` 竞态守卫、发送挂起回显、离线只读快照、`settling-stale`、乐观开关与侧栏/页面 FSM | **done** | [ADR-0638](../adr/ADR-0638.md) | `design:lint` + `gate:full` 63/63 + 离线/重载/并发单测 |
| **UX-W4（下一批）** | **AI 信任证据分层、可调节自主性与跨境工作流精修** | **next** | 待立项（`ADR-0639`） | `design:lint` + `gate:full` 63/63 + 交互与文案单测 |
| **Track 4** | D3 672 处裸 `px` 清零 / `90%` 紧凑档、D4 `DARK_MODE_STYLE` AA 独立 ADR，以及外部阻塞票（`BC-18`/`BC-19`/`BC-22`） | **optional / blocked** | 按需触发 | 各自独立 ADR 与门禁 |

---

## 下一批详细执行方案：UX-W4（AI 信任校准 · 可调节自主性 · 跨境工作流精修）

### 目标与子任务拆分

1. **UX-W4-1 · 信任证据分层与高风险防误触（`#69`）**
   - 范围：`apps/sage-shell/src/product/app/markdown.tsx`、`apps/sage-shell/src/product/app/desktop/session/session-main-column.tsx`、`apps/sage-shell/src/product/app/desktop/session/session-action-dock.tsx`。
   - 交付：`CiteStrip` 接入当轮工具实测 URL 集合，明确区分「已核验来源」与「模型外链」徽章；高风险审批在动作区增加视觉隔离间距与防误触二次确认保护（保留 `inFlightRef` 同步防双击）。
2. **UX-W4-2 · Composer 一级入口与可调节自主性（`#10`, `#13`, `#18`, `#67`, `#68`）**
   - 范围：`apps/sage-shell/src/product/app/desktop/composer/desktop-composer.tsx`、`apps/sage-shell/src/product/app/desktop/session/session-message-items.tsx`、`apps/sage-shell/src/product/app/desktop/session/session-plan-card.tsx`、`apps/sage-shell/src/product/app/desktop/extensions/extensions-mcp-pane.tsx`。
   - 交付：一级输入栏显式露出当前模型切换、`Plan` 协作开关与专家权限档位提示；已锁定专家/工作区旁提供「带摘要一键派生新任务」入口；消息编辑输入由单行 `<input>` 升级为自适应多行 `<textarea>`；计划卡片支持行内步骤微调；MCP 高级连接参数折叠入 `<details>` 降低首屏噪音。
3. **UX-W4-3 · 分面导航补齐、侧栏目标解耦与术语卖家化收口（`#8`, `#16`, `#19`, `#20`）**
   - 范围：`apps/sage-shell/src/product/app/desktop/workspace/workspace-and-matter-pages.tsx`、`apps/sage-shell/src/product/app/desktop/knowledge/`、`apps/sage-shell/src/product/app/desktop/desktop-sidebar-shell.tsx`、`apps/sage-shell/src/product/app/desktop/extensions/`。
   - 交付：全部任务 / 知识中心 / 资产列表补齐二级分面筛选芯片与一键清空；将侧栏工作区行的折叠展开箭头与打开工作区页拆分为两个独立点击目标，避免误跳转；将外围设置/扩展页暴露的底层协议术语（`PKCE S256`、`RFC 8707`、`STDIO` 等）收敛到折叠技术详情或替换为卖家可读说明（零内部术语泄漏）。

### UX-W4 验收标准
- 保持 `EXPECTED_ROUTES = 99`、`desktop/` 每文件 `< 800` 行、`main/index.ts < 1680` 行、零 `localStorage`、不改左侧主导航拓扑。
- 新增单测覆盖引用核验分级、高风险审批防误触、多行消息编辑、分面筛选清空与侧栏展开/跳转解耦。
- 实跑 `pnpm run design:lint`、`pnpm --dir apps/sage-shell test` 与 `pnpm run gate:full`（`63/63`、`sage-idle-render` `productFrames <= 2`）。

---

## 已完成里程碑：UX-W3（ADR-0638）

1. **`UX-W3-1`**：主进程 `<SAGE_ROOT>/preferences/window-state.v1`（`0600` 原子写 + 多显示器 `workArea` 钳位）与 `session-window-bag` 重载草稿/侧栏/右栏恢复。
2. **`UX-W3-2`**：`client/read-guard.ts` 单调 `readSeq` + `AbortController` 竞态与 ETag 缓存保护；`x-sage-client-request-id` 头透传与 `.pending-send-echo` 即时挂起回显；保留发送前 `readState()` 与 `active-matter-selection` 的 fail-closed 安全契约。
3. **`UX-W3-3`**：`useNetworkStatus()` 离线感知与自动重连同步；后台断连 `stale-offline` 只读快照保留；Settling Bridge 4s 超时转 `settling-stale` 保持正文可见并支持手动重同步。
4. **`UX-W3-4`**：`NotificationsPane` 与 `useSessionMessageFlags` `data-pending="true"` 乐观态与失败回滚；`Sidebar` 单一互斥 `SidebarOverlay` 联合状态机与 `deriveDesktopShellGate`。
