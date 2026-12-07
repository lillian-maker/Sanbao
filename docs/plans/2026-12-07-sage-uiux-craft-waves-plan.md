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
| **UX-W4** | AI 信任证据分层、高风险审批二次防护、Composer 自主性/规划/派生、多行编辑、计划微调、MCP 卖家化与二级分面/侧栏解耦 | **done** | [ADR-0639](../adr/ADR-0639.md) | `design:lint` + `gate:full` 63/63 + 信任/分面/FSM 单测 |
| **Track 4（下一批可选决策）** | **D3 672 处裸 `px` 全面令牌化 / `90%` 紧凑档、D4 `DARK_MODE_STYLE` WCAG AA 独立 ADR，以及外部阻塞票（`BC-18`/`BC-19`/`BC-22`）** | **optional / next decision** | 按需立项（`ADR-0640`） | 各自独立 ADR、色差单测与门禁 |

---

## 主干波次（UX-W1 至 UX-W4）已全部闭环

核心 69 项 UI/UX 体验审计中的所有可本地闭环项已完成 5 轮交付（`UX-W1` → `UX-W2` → `UX-W2.5` → `UX-W3` → `UX-W4`）。

### 下一批可选深耕议题（Track 4 · 按需立项 `ADR-0640`）

1. **Track 4A · D3 样式表剩余裸 `px` 全面切换至 `--sage-fs-*` 令牌 + `compact (90%)` 档位**
   - 范围：`apps/sage-shell/src/product/app/desktop/styles*.ts` 与 `apps/sage-shell/src/product/theme-tokens.ts`。
   - 交付：清零剩余组件级裸 `font-size: Npx` 声明，使 `large`/`x-large` 覆盖全部次级控件与弹窗细节；如业务需要同步开放 `compact` 紧凑字号档。
2. **Track 4B · D4 `DARK_MODE_STYLE`（历史兼容暗色别名）WCAG AA 独立调优**
   - 范围：`apps/sage-shell/src/product/theme-paints.ts` 与 `apps/sage-shell/test/theme-tokens.spec.ts`。
   - 交付：独立 ADR 评审并提升历史 `dark` 别名中仍低于 `4.5:1` 的 muted/border 对比度（当前 5 套活动主题已全部达标）。
3. **Track 4C · 外部阻塞票（`BC-18` / `BC-19` / `BC-22`）**
   - 状态：需先补齐外部业务凭据、渠道 Webhook 出口或真实付费供应商接入契约，待外部前提就绪后再立项。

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
