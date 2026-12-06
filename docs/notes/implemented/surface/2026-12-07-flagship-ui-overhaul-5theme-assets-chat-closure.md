---
title: Sage 桌面端旗舰级 UI/UX 重塑与五主题资产/全栈闭环实施记录
doc_type: architecture
module: sage-shell
topic: flagship-ui-overhaul-5theme-assets-chat-closure
status: stable
created: 2026-12-07
updated: 2026-12-07
owner: self
source: human+ai
---

# Sage 桌面端旗舰级 UI/UX 重塑与五主题资产/全栈闭环实施记录

- 决策：[ADR-0632](../../../adr/ADR-0632.md)（accepted，D1–D4）。
- 关联：[ADR-0631](../../../adr/ADR-0631.md)（Figma 单一视觉基准）、[ADR-0630](../../../adr/ADR-0630.md)（Phase 2 与默认时尚主题）、[DESIGN.md](../../../../apps/sage-shell/DESIGN.md)。
- 状态：Stage 1–6 已全部实施、完成实机流式验收、独立子代理审查闭环与全量门禁验证。

## Problem

1. 默认时尚主题及五套主题矩阵缺乏差异化字体包与对应的 53 席位专家视觉画像；`DESIGN.md` 与实际 CSS 级联及字体实现存在偏差。
2. 通知中心、用量、模型配置、设置、知识库与扩展页面存在对齐松散、标签挤压截断与默认模型缺少持久化高亮的问题；后端预算指标、域台账与轨迹脱敏尚未完整直出。
3. 动态 Chat 会话视图缺少计划逐步确认、工具结果清单、代码块单边框收口及发送后状态提示收敛；低高度视口下左侧边栏可能与底部账户区相互侵占。
4. 离线轨迹导出器 `scrubTrajectoryText` 未清洗 `Bearer` 凭证头，且 `[data-font-style="serif"]` 在非 Manrope 主题下被覆盖。

## Decision

按 Stage 1–6 分步交付并形成代码与视觉双闭环：

1. **主题体系与字号/圆角守卫（Stage 1）**：修订 [theme-tokens.ts](../../../../apps/sage-shell/src/product/theme-tokens.ts) 5×2 WCAG AA 色板与基座对比度；补充孤儿类名门禁。
2. **多主题字体与 265 头像资产分包（Stage 2）**：扩展 [fonts.ts](../../../../apps/sage-shell/src/product/fonts.ts) 接入五主题字体规则并封存 7 个 WOFF2；通过 [expert-avatar.tsx](../../../../apps/sage-shell/src/product/app/desktop/ui/expert-avatar.tsx) 映射 5 套风格 × 53 位专家共 265 张 WebP。
3. **静态工作面 MECE 重构与全栈接线（Stage 3）**：重写通知、用量、模型、设置、工作区与知识/扩展排版；提取Browser安全版 [trajectory-export.ts](../../../../apps/sage-shell/src/product/models/trajectory-export.ts)；采用纯源序 CSS 级联替代 `@layer` 以保持 jsdom 测试兼容。
4. **Chat 主线与右栏收口（Stage 4）**：拆分 [session-plan-card.tsx](../../../../apps/sage-shell/src/product/app/desktop/session/session-plan-card.tsx) 与辅助逻辑，接线工具结果、计划步骤确认与预估面板、交付契约及右栏轨迹/轮次定位；新增 [styles-session-editorial.ts](../../../../apps/sage-shell/src/product/app/desktop/session/styles-session-editorial.ts)。
5. **实机流式巡检与独立审查闭环（Stage 5–6）**：隔离侧边栏主滚动区、统一未读通知左边框与动作按钮、修复窄屏页眉/扩展卡/菜单换行；修复子代理审计提出的全部 6 项 P1 问题（`Bearer` 脱敏、发送提示收敛、默认模型挂载高亮、代码块双边框、`serif` 优先级与诊断/右栏折叠图标），同步对齐 [DESIGN.md](../../../../apps/sage-shell/DESIGN.md)。

## Alternatives considered

- 直接将字体与头像内联至主包：拒绝，违反主束 3.6 MB 预算上限；改用独立主进程资产束。
- 在桌面端继续依赖 `@layer` 覆盖：拒绝，造成 jsdom 下样式契约回归；改用确定性源序注入。
- 屏蔽或跳过实机深浅色及 800/1024/1440px 多视口核验：拒绝，实机截屏直接捕获并推动修复了侧栏滚动越界、扩展标题截断、菜单折行与代码块双边框问题。

## Consequences

- `apps/sage-shell` 构建生成三大确定性资产包：`desktop-assets-avatars.js`（2,244,602 B 头像净荷）、`desktop-assets-fonts.js`（914,493 B 字体净荷）、`desktop-bundle.js`（2,208,508 B 主渲染束），均满足预算约束。
- 全部桌面端 `.ts`/`.tsx` 文件严格低于 800 行（最高为 `session.ts` 793 行），样式表严格遵守字阶（11/12/13/14/16/20/28 px）、圆角（6/10/14/999 px）与 4px 栅格约束。
- Stage 1–4 已分批本地提交（`74f8804f3`、`56834a4`、`69c29c8`、`aeb26da`），Stage 5–6 收口在本记录及 ADR-0632 归档并经全量门禁通过后一并本地提交，等待用户确认推送指令。

## Verification

- **类型检查与打包**：`pnpm --dir apps/sage-shell build`（包含 `tsc`）退出码 0；`node scripts/fonts/font-assets.mjs --check`（7 fonts sealed）退出码 0；`node scripts/experts/renderer-assets.mjs --check`（53 designs、53 legacy avatars、265 themed avatars）退出码 0。
- **定向契约单测**：14 个核心与 UI/P1 回归测试文件共 `351/351` 通过，覆盖脱敏导出、`DefaultModelSection`、`desktop-static-surface-scale`、`desktop-design-scale`、`desktop-orphan-classes`、`desktop-copy-voice`、`theme-tokens` 与 Stage 4 会话闭环。
- **实机 Electron + DeepSeek 流式验收**：隔离临时运行目录实跑两轮 DeepSeek 真实流式输出与主题切换，26/26 视口无横向溢出（`ok: true`），5 套主题字体与头像全部 `loaded: true`，控制台错误 `[]`，CSP 违规 `[]`，复采关键截图目视核对代码块、默认模型、诊断图标与响应式折叠均已闭环。
- **全量仓库门禁**：`node scripts/gate.mjs --scope sage --mode full` 与凭证/绝对路径卫生扫描均在最终提交前实跑验证通过。
