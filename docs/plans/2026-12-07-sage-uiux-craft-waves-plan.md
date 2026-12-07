---
title: Sage 桌面端 UI/UX 极致化打磨波次总计划（UX-W1 至 UX-W4）
doc_type: workflow
module: sage-shell
topic: sage-uiux-craft-waves-plan
status: stable
created: 2026-12-07
updated: 2026-12-07
owner: self
source: human+ai
---

# Sage 桌面端 UI/UX 极致化打磨波次总计划

- 日期：2026-12-07
- 规范基线：[apps/sage-shell/DESIGN.md](../../apps/sage-shell/DESIGN.md)（Stitch `@google/design.md@0.4.0`）与 [ADR-0631](../adr/ADR-0631.md)（Figma `dnmr3E1NLP19pX3X3ZSRxo` 拓扑权威）
- 编号约定：使用 `UX-W*` 避免与 `BR-01..78`、`BC-01..22`、`MCP-PROD-01..10` 冲突。

## 波次总览与下一批指针

| 波次 | 主题 | 状态 | 对应 ADR / 提交 | 关键验证门禁 |
| --- | --- | :---: | --- | --- |
| **UX-W1** | Stitch `DESIGN.md` 单源契约、`oklab`/a11y/排版工艺底座、审批坞/滚动/错误边界/搜索/焦点 P0 清零 | **done** | [ADR-0635](../adr/ADR-0635.md) (`3f302dd8a`) | `gate:full` 63/63 + Electron 实拍 |
| **UX-W2** | 7 级 `--sage-fs-*` Dynamic Type（`accessibility` 族 + 冷启动直出）、200% 缩放页头与 `.shell-topline` 隔离 | **done** | [ADR-0636](../adr/ADR-0636.md) (`c915c4014`) | `gate:full` 63/63 + Electron `x-large`/200% 实拍 |
| **UX-W2.5** | D5 原生 `linear()` 弹簧与 `@starting-style`、触控热区/44px/窄窗 `scroll-snap`、渐进渲染、`design:lint` 与 `approval-inflight` 统一 | **done** | [ADR-0637](../adr/ADR-0637.md) | `design:lint` + `gate:full` 63/63 + Electron 实拍 |
| **UX-W3（下一批）** | **响应提速、离线只读韧性、窗口与草稿持久化、可逆开关乐观态与容器 FSM** | **next** | 待立项（`ADR-0638`） | `gate:full` 63/63 + 离线/重载/并发单测 |
| **UX-W4** | AI 信任证据分层、可调节自主性与跨境工作流精修 | **queued** | 待立项（`ADR-0639`） | `gate:full` 63/63 + 交互与文案单测 |
| **Track 4** | D3 672 处裸 `px` 清零 / `90%` 紧凑档、D4 `DARK_MODE_STYLE` AA 独立 ADR，以及外部阻塞票（`BC-18`/`BC-19`/`BC-22`） | **optional / blocked** | 按需触发 | 各自独立 ADR 与门禁 |

---

## 下一批详细执行方案：UX-W3（响应速度 · 离线优先 · 持久化 · 容器 FSM）

### 目标与子任务拆分

1. **UX-W3-1 · 窗口几何与本地 UI/草稿受控持久化（`#3`, `#4`, `#14`, `#23`）**
   - 范围：`apps/sage-shell/src/main/shell/window.ts`、`apps/sage-shell/src/main/settings/settings.ts`、`apps/sage-shell/src/appservice/contracts.ts`、`apps/sage-shell/src/product/app/desktop/session/session-controller.ts`、`apps/sage-shell/src/product/app/desktop/composer/command-recents.ts`。
   - 交付：主进程在 `<SAGE_ROOT>/preferences/window-state.v1` 持久化窗口宽高与位置并在恢复时按 `screen.getDisplayMatching` 钳位至可见工作区；扩展本地受控草稿/侧栏/右栏/最近命令持久化，消除冷重启丢失；严禁引入 `localStorage`。
2. **UX-W3-2 · 发送链路提速、挂起回显与竞态/幂等加固（`#6`, `#11`, `#25`, `#26`, `#29`）**
   - 范围：`apps/sage-shell/src/product/app/desktop/session/session-controller.ts`、`apps/sage-shell/src/product/app/desktop/session/session-main-column.tsx`、`apps/sage-shell/src/product/app/desktop/client/client.ts`、`apps/sage-shell/src/main/matter/active-matter-selection.ts`。
   - 交付：移除发送前冗余 `readState()` 往返并透传端到端 `clientRequestId`；发送瞬间在会话尾展示带「发送中（待服务确认）」标记的挂起气泡；`client.ts` 增加单调 `readSeq` + `AbortController` 防晚到响应覆盖；并行化 `active-matter-selection.ts` 无依赖端口。
3. **UX-W3-3 · 离线优先只读保留与 Settling Bridge 防闪空（`#24`, `#27`）**
   - 范围：`apps/sage-shell/src/product/app/desktop/client/client.ts`、`apps/sage-shell/src/product/app/desktop/session/session-controller.ts`、`apps/sage-shell/src/product/app/desktop/session/session-stream-buffer.ts`、`apps/sage-shell/src/product/app/desktop/page.tsx`。
   - 交付：新增 `useNetworkStatus()`（监听 `online`/`offline` 与 `navigator.onLine`），顶栏展示离线只读状态并在重连时自动刷新；断连/轮询失败保留最近可读快照进入 `stale-offline` 只读态（禁用写操作但不卸载当前已读会话）；Settling Bridge 超 4s 转 `settling-stale` 保持内容可见并显示同步提示。
4. **UX-W3-4 · 可逆本地开关乐观更新与容器 FSM 收敛（`#28`, `#31`）**
   - 范围：`apps/sage-shell/src/product/app/desktop/settings/settings-notifications-pane.tsx`、`apps/sage-shell/src/product/app/desktop/session/session-message-flag.tsx`、`apps/sage-shell/src/product/app/desktop/page.tsx`、`apps/sage-shell/src/product/app/desktop/desktop-sidebar-shell.tsx`。
   - 交付：对通知矩阵、消息标记等低风险可逆本地开关增加 `data-pending="true"` 局部乐观更新与失败回滚；将 `desktop-sidebar-shell.tsx` 互斥弹层状态收敛为单一 `sidebarOverlay` 联合状态机，收敛 `page.tsx` 门控状态避免多浮层并存。

### UX-W3 验收标准
- 保持 `EXPECTED_ROUTES = 99`、`desktop/` 每文件 `< 800` 行、`main/index.ts < 1680` 行、零 `localStorage`。
- 新增单元/组件回归测试覆盖窗口边界钳位、断网 `stale-offline` 保留、`readSeq` 晚到响应丢弃、发送挂起泡与乐观回滚。
- 实跑 `pnpm run design:lint`、`pnpm --dir apps/sage-shell test` 与 `pnpm run gate:full`（`63/63`、`sage-idle-render` `productFrames <= 2`）。

---

## 后续排队方案：UX-W4（AI 信任校准与跨境工作流精修）

1. **信任证据分层与高风险防误触（`#69`）**：`CiteStrip` 接入工具实测 `verifiedUrls` 区分「已核验来源」与「模型外链」；高风险审批增加按钮视觉隔离与确认保护。
2. **Composer 一级入口与可调节自主性（`#10`, `#13`, `#18`, `#67`, `#68`）**：一级工具栏露出当前模型切换、显式 `Plan` 开关与专家权限档位；已锁定专家/工作区提供「带摘要一键派生」；消息编辑改多行 `<textarea>`；计划步骤行内编辑；MCP 高级参数折叠入 `<details>`。
3. **分面导航与术语收口（`#16`, `#19`, `#20`, `#8`）**：`AllTasksPage` / 知识中心 / 资产库补齐二次分面与统一清空；外围页协议术语（`PKCE S256` / `RFC 8707` / `STDIO`）卖家化说明；拆分侧栏工作区折叠箭头与名称跳转。
