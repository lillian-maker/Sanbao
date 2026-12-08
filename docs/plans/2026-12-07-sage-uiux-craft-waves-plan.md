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
| **UX-W3** | 窗口几何与重载持久化、单调 `readSeq` 竞态守卫、发送挂起回显、离线只读快照、`settling-stale`、乐观开关与侧栏/页面 FSM | **done** | [ADR-0638](../adr/ADR-0638.md) (`0fcd58887`) | `design:lint` + `gate:full` 63/63 + 离线/重载/并发单测 |
| **UX-W4** | AI 信任证据分层、高风险审批二次防护、Composer 自主性/规划/派生、多行编辑、计划微调、MCP 卖家化与二级分面/侧栏解耦 | **done** | [ADR-0639](../adr/ADR-0639.md) (`700aa9992`) | `design:lint` + `gate:full` 63/63 + 信任/分面/FSM 单测 |
| **Track 4A (D3)** | 12 份桌面样式表 669 处裸 `px` 字号全量令牌化、30 处紧行高放宽、`compact (90%)` 动态字号档与零裸 `px` 棘轮守卫 | **done** | [ADR-0640](../adr/ADR-0640.md) | `design:lint` + `gate:full` 63/63 + 零裸 px 棘轮 |
| **Track 4B (D4)** | 历史兼容 `DARK_MODE_STYLE` 对比度调优至 WCAG AA (`>= 4.5:1`) 与 1.4.11 (`>= 3.0:1`) | **done** | [ADR-0641](../adr/ADR-0641.md) (`72b670cf5`) | `gate:full` 63/63 + `theme-a2` 全 5 表面色差单测 |
| **SRG-W1 & W2** | Stitch 2.7 四层圆角与模态对话框重设计、流式 DOM 恒常性、`uiSession` 跨冷启持久化、更新源脚本与跨境精选技能 | **done** | [ADR-0642](../adr/ADR-0642.md) · [执行票据](2026-12-08-sage-full-closure-and-stitch-redesign-tickets.md) | `design:lint` + `gate:full` 63/63 + Electron 实拍 |
| **SRG-W3 & W4** | `0.2.5` 打包与多轮在环取证（`SRG-07..08`）及外部租户/云服务/法务解锁（`SRG-09..10`） | **pending / blocked** | 见 [全景收口规格](../specs/2026-12-08-sage-full-closure-and-stitch-redesign-spec.md) | `packaging-sage` + 外部契约签认 |

---

## 本地可闭环波次（UX-W1 至 Track 4B）已全部完成

核心 69 项 UI/UX 体验审计中的所有可本地闭环项已完成交付（`UX-W1` → `UX-W2` → `UX-W2.5` → `UX-W3` → `UX-W4` → `Track 4A` → `Track 4B`）。

### 剩余外部阻塞与可选运行态抽检

1. **Track 4C · 外部阻塞票（`BC-18` / `BC-19` / `BC-22`）**
   - 状态：需先补齐外部业务凭据、渠道 Webhook 出口或真实付费供应商接入契约，待外部前提就绪后再立项。
2. **可选运行态视觉抽检**
   - 范围：在真实 Electron 窗口下抽检 Wave 3 / Wave 4 / Track 4A（`compact` 与 `x-large`）与 Track 4B（`style=dark`）的实机渲染截图。

---

## 已完成里程碑：Track 4A & Track 4B（ADR-0640 / ADR-0641）

1. **`Track 4A`（[ADR-0640](../adr/ADR-0640.md)）**：12 份桌面样式表全部 669 处裸 `font-size: Npx`（排除 `.expert-avatar-initial`）迁移至 `var(--sage-fs-*)` 并放宽 30 处大字号紧行高；新增 `compact (~90%)` 动态字号档并打通 `contracts.ts`、`/.sage/settings`、冷启动 HTML 注入与设置页控件；`desktop-design-scale.spec.ts` 固化零裸 `px` 棘轮。
2. **`Track 4B`（[ADR-0641](../adr/ADR-0641.md)）**：历史兼容 `DARK_MODE_STYLE` 保留冷石板深色表面与主按钮底色，对齐 `SAGE_APPROVED_PAINTS.sage.dark` 并提升 `faint`/`brand`/`focus`/`action-hover`/`border` 至 WCAG AA（`>= 4.5:1`）与 1.4.11（`>= 3.0:1`），由 `theme-a2.spec.ts` 全 5 表面色差单测守住。

---

## 已完成里程碑：UX-W4（ADR-0639）

1. **`UX-W4-1`**：`markdown.tsx` 与 `SessionMainColumn` 接入工具实测 `verifiedUrls` 分级（「已核验」vs「模型外链」）；`SessionActionDock` 对 `riskLevel === 'high'` 启用视觉隔离与两段式确认防误触。
2. **`UX-W4-2`**：`desktop-composer.tsx` 露出显式「规划」开关；`ComposerBindingsRow` 接入 `resolveExpertToolPolicy` 权限档位徽章；锁定专家芯片支持「带摘要新建」派生；`UserMessageItem` 支持多行 `<textarea>` 自适应与一键切换；`SessionPlanCard` 支持行内步骤微调；`McpFormV2` 折叠高级连接参数并卖家化 `STDIO`/`PKCE S256`/`RFC 8707` 文案。
3. **`UX-W4-3`**：`AllTasksPage`、`KnowledgePage`、`DeliverablesAssetLibrarySection` 补齐二级分面筛选与一键清空；`desktop-sidebar-shell.tsx` 工作区行增加独立折叠箭头解耦列表展开与页面跳转。

---

## 已完成里程碑：UX-W3（ADR-0638）

1. **`UX-W3-1`**：主进程 `<SAGE_ROOT>/preferences/window-state.v1`（`0600` 原子写 + 多显示器 `workArea` 钳位）与 `session-window-bag` 重载草稿/侧栏/右栏恢复。
2. **`UX-W3-2`**：`client/read-guard.ts` 单调 `readSeq` + `AbortController` 竞态与 ETag 缓存保护；`x-sage-client-request-id` 头透传与 `.pending-send-echo` 即时挂起回显；保留发送前 `readState()` 与 `active-matter-selection` 的 fail-closed 安全契约。
3. **`UX-W3-3`**：`useNetworkStatus()` 离线感知与自动重连同步；后台断连 `stale-offline` 只读快照保留；Settling Bridge 4s 超时转 `settling-stale` 保持正文可见并支持手动重同步。
4. **`UX-W3-4`**：`NotificationsPane` 与 `useSessionMessageFlags` `data-pending="true"` 乐观态与失败回滚；`Sidebar` 单一互斥 `SidebarOverlay` 联合状态机与 `deriveDesktopShellGate`。
