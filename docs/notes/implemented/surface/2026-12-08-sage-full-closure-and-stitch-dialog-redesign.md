---
title: Sage 桌面端全景审计收口、Stitch 2.7 圆角对话框重设计与发版闭环实施记录
doc_type: note
module: sage-shell
topic: sage-full-closure-and-stitch-dialog-redesign
status: implemented
created: 2026-12-08
updated: 2026-12-08
owner: self
source: human+ai
---

# Sage 桌面端全景审计收口与 Stitch 2.7 圆角重设计（ADR-0642）实施记录

- 对应 ADR：[ADR-0642](../../../adr/ADR-0642.md)
- 解决方案规格：[2026-12-08-sage-full-closure-and-stitch-redesign-spec.md](../../../specs/2026-12-08-sage-full-closure-and-stitch-redesign-spec.md)
- 执行票据：[2026-12-08-sage-full-closure-and-stitch-redesign-tickets.md](../../../plans/2026-12-08-sage-full-closure-and-stitch-redesign-tickets.md)

## Problem

在完成 `ADR-0634`（Gate 0 运行时收口与 53 席懒挂载）与 `ADR-0635`–`ADR-0641`（UI/UX Wave 1–4 及 Track 4A/4B）后，将本会话交付成果、69 项全景 UX 审计与发版差距报告（`6ab72f7f7`）在 `HEAD = d7c9a72bd` 上做三方交叉核销，定位出最后一批可在仓内立即闭环的产品质量缺口：

1. **对话框与核心交互容器无圆角**：默认主题 `fashion-editorial` 将 `--sage-radius` 设为 `3px`，且 `styles-overhaul.ts`（`.settings-modal`）、`styles.ts`（`.mcp-form` / `.mcp-discard`）与 `styles-session.ts`（`html[data-sage-style="fashion-editorial"]` 覆写块）将模态对话框、主输入框 `.composer`、用户聊天气泡、审批坞 `.sage-action-dock`、侧聊抽屉、账号菜单乃至胶囊芯片全部压回 `3px`，视觉呈生硬方框且弹窗缺少统一的头/底分隔线解剖结构。
2. **69 项 UX 审计残余尾项**：流式回复 DOM 位于 `.sage-node-slot` 外导致落盘瞬间整棵卸载重建（`#46`）；按事项草稿、`commandRecents` 与侧栏展开态仅存 `window.name` 导致应用冷重启丢失（`#3/#14/#15`）；无协作流程时新建自动化默认落入阻塞 `playbook` 模式（`#13`）；首页开工 7 段只读草案误标「确认前可编辑」（`#67/#69`）。
3. **发版工程与精选技能尾项**：`write-update-manifest.mjs` 缺少从已公证 `Sage.app` 打包 Squirrel `.zip` 并产出 `latest-mac.json` 的串联发布脚本（`F-05`）；4 项核心跨境试点技能未进入离线精选市场 `CURATED_MARKET_SKILLS`（`W-06`）。

## Decision

1. **Stitch 2.7 四层结构圆角与模态对话框重设计（`SRG-01`）**：升级 `apps/sage-shell/DESIGN.md` 至 v2.7 并同步至 Stitch V2 画布（`projects/9802098687329149060`），导出最新 DTCG/CSS 令牌与桌面参考画屏至 `assets/stitch-design-system/`；将 `FASHION_EDITORIAL.radius` 提升为 `10px`，确立跨全 5 套主题恒定的四层结构圆角（控件 `6px` / 浮动菜单与内嵌块 `10px` / 模态对话框、主输入框、用户气泡与审批坞 `14px` / 语义胶囊 `999px`），并统一模态框 `24px` 内边距与头/底细线分隔层级。
2. **流式→落盘 DOM 对象恒常性与跨冷启 `uiSession` 持久化（`SRG-02`、`SRG-03`）**：在 `session-main-column.tsx` 将流式回复装入确定性 `t{N}:answer` `.sage-node-slot` 实现原地 DOM 调和；在 `sage.settings.v1` 新增有界 `uiSession` 第七族（`draftsByMatter`、`commandRecents`、`sidebarCollapsed`、`expandedSidebarGroups`），复用既有 `/.sage/settings` 密封原子写与冷启动水合，保持零新增路由（`EXPECTED_ROUTES = 99`）与零 `localStorage`。
3. **自动化表单默认模式、开工卡诚实文案、公证更新源脚本与精选跨境技能入库（`SRG-04`–`SRG-06`）**：空流程新建自动化默认切 `instruction` 模式；校准首页开工确认卡草案说明；新增 `packaging-sage/release-update-feed.sh` 串联公证 `.zip` 与 `latest-mac.json` 生成；将 `ecommerce-quarterly-strategy`、`product-attribute-analyzer`、`ab-test-setup`、`conflict-of-interest-check` 并入 `CURATED_MARKET_SKILLS`。

## Alternatives considered

- **仅在 `fashion-editorial` 局部打补丁保留 `radius: '3px'`**：拒绝。`3px` 会让所有消费 `var(--sage-radius)` 的静态卡片、空状态与设置分组在默认主题下继续呈现近直角方框；升级至 `10px` 并固化 `6/10/14/999px` 四层结构分工，既保留编辑风克制几何，又让对话框与卡片具备温润触感。
- **新建独立 HTTP 路由或使用 `localStorage` 存储草稿与最近命令**：拒绝。新增路由会改动已审计锁定的 `EXPECTED_ROUTES = 99`，`localStorage` 违反 `ADR-0536`；复用既有 `0600` 设备密钥密封的 `sage.settings.v1` 最简单且向后兼容旧数据根。
- **直接把试点技能写进 `seed/` 或移除 `dsh-web-app`**：拒绝。修改签名层字节会使已封存兼容矩阵 `runtimeDescriptorDigest` 失效；经 `CURATED_MARKET_SKILLS` 离线一键物化至 `<SAGE_ROOT>/skills/` 可零漂移立即生效。

## Consequences

- 默认主题与全 5 套主题下的模态对话框、确认框、MCP 弹窗、聊天输入舱、用户气泡、审批坞、菜单与胶囊获得统一且富有层次的圆角与框体工艺，Stitch 2.7 设计系统资产完整沉淀入库。
- 69 项 UX 审计与发版审计中全部仓内可闭环代码缺口一次性清零，后续仅剩 `SRG-W3`（`0.2.5` 打包取证）与 `SRG-W4`（外部云服务/租户凭据/法务签认）。
