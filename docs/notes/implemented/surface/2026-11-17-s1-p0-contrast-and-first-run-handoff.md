---
title: S1 P0 阻断修复——命名风格对比度、首启模型自动激活与冷启动重发
doc_type: architecture
module: sage-shell
topic: shell-uiux-overhaul-s1
status: stable
created: 2026-11-17
updated: 2026-11-17
owner: self
source: human+ai
---

# S1 P0 阻断修复：命名风格对比度、首启模型自动激活与冷启动重发（ADR-0491 D16）

- 日期：2026-11-17
- 状态：已实现
- 决策记录：[ADR-0491](../../../adr/ADR-0491.md) D16
- 计划：[Sage 产品壳与桌面端 UI/UX 深度改良](../../../plans/2026-11-15-sage-shell-uiux-overhaul-plan.md)

## Problem

对已安装 `Sage.app`（`0.1.8`）执行全页面与真实 DeepSeek 动态会话巡检时，定位到五处 P0 级可用性与视觉阻断缺陷：

1. **4 套命名视觉风格主按钮与用户气泡白底白字**：`theme-tokens.ts` 的 `sharp-electric`、`fashion-editorial`、`comfortable-legible`、`minimal-focus` 将 `--sage-action` 覆盖为浅色芯片底（`#edeaff` / `#f0e9e0` / `#e8f2f3` / `#ededed`），却未覆盖 `--sage-action-text`，使其回退到基础主题的 `#ffffff`，对比度仅 `1.16:1 ~ 1.21:1`（远低于 WCAG AA `4.5:1`）。
2. **扩展目录文件未创建时误报「本版本未接通」**：`main/extensions.ts` 的 `readOptionalCategoryLayer` 在 `$SAGE_ROOT/extensions/{skills,connectors,agents}.json` 尚未创建（`ENOENT`）时返回 `extensions-home-absent`（`unavailable`），导致连接器与技能页底部在用户未添加自定义项时常驻渲染错误提示，而写入同文件的代码已在同模块就位。
3. **首页内联保存 API Key 后未自动激活默认模型 + 冷启动 `runtime-inventory-pending` 吞首回合**：`home-guide.ts` 保存 `DEEPSEEK_API_KEY` 后不检查 `catalog.default` 是否为空；且冷启动初期主进程 `runtimeInventoryReadiness` 尚未就绪时，用户在开工确认卡点「开始执行」触发的自动发送被 `runtime-inventory-pending` 拒绝，进入会话页即报错「本次操作未受理」。
4. **从会话点「新任务」回首页后点击「进行中」任务静默失效**：`page.tsx` 的 `inProgress.onOpen` 与 `onResumeMatter` 硬编码要求 `activeContext?.state === 'inactive'`，当 `composing === true`（已有活动事项但切回首页）时点击任何进行中任务直接早退。
5. **左下角「关于 Sage」弹窗与设置「关于 Sage」面板版本事实分裂，且试用横幅向读屏暴露内部工程自白**：`desktop-sidebar-shell.tsx` 把 `harnessVersion` 当应用版本、把 `manifest:sha256` 当发布日期；`TRIAL_BANNER_SCRIPT` 虽 `display:none` 但挂着 `role="status" aria-live="polite"`。

## Decision

1. **命名风格对比度修复與门禁加固**（`theme-tokens.ts`, `theme-tokens.spec.ts`）：在 `SHARP_ELECTRIC`、`FASHION_EDITORIAL`、`COMFORTABLE_LEGIBLE`、`MINIMAL_FOCUS` 四套 overlay 中显式声明深色 `'action-text'`（`#26244a`、`#1f1c19`、`#192a28`、`#111111`），并在 `theme-tokens.spec.ts` 中对全部 `SAGE_STYLE_NAMES × ['light', 'dark']` 强制校验 `contrast(resolved['action-text'], resolved.action) >= 4.5`。
2. **扩展用户层缺省即空列表**（`main/extensions.ts`, `extensions-routes.spec.ts`）：`readOptionalCategoryLayer` 在文件不存在时返回 `{ state: 'read', items: [] }`，与 `readPluginsLayer` 对齐；文件损坏、非 UTF-8 或结构非法仍 fail closed。
3. **首启凭据保存自动设默认 + 冷启动自动等待重发**（`home-guide.ts`, `session-controller.ts`）：首页内联保存 `DEEPSEEK_API_KEY` 成功后，若 `catalogDefaultProvider === null` 且 `deepseek-official` 目录存在首个模型，自动调用 `modelRoutes.setDefault` 并刷新目录标签；`actOnSession('send')` 遇到 `runtime-inventory-pending` 时在上下文未变的前提下有界等待重试（最多 6 次 × 1.5s）。
4. **解除首页进行中任务与恢复芯片的 `inactive` 死锁**（`page.tsx`）：移除 `inProgress.onOpen` 与 `onResumeMatter` 上的 `active?.state !== 'inactive'` 限制，选中成功后同步 `setComposeNew(false)` 回到会话视图。
5. **统一「关于 Sage」弹窗事实源并静默隐藏试用横幅**（`desktop-sidebar-shell.tsx`, `trial-mode.ts`）：弹窗优先展示 `diagnostics.appVersion`、`build` 与 `dataRoot`；`#sage-trial-banner` 改为 `aria-hidden="true"`。

## Alternatives considered

- **把 4 套命名风格的 `action` 改回深色品牌色**：否决。`style-matrix.spec.ts` 与 Figma 帧 84–95 的设计意图就是浅色芯片主按钮配深色文字，补齐 `action-text` 既保留设计原貌又满足 WCAG AA（对比度达 `11.3:1 ~ 15.8:1`）。
- **在开工确认卡阶段阻塞等待 `runtimeInventoryReadiness`**：否决。确认卡本身只是本地草稿转换与工作区绑定，不需要阻塞 UI；在 `actOnSession('send')` 处针对 `runtime-inventory-pending` 做有界重试能同时保护开工自动发送与常规冷启动手动发送。

## Consequences

- 6 套视觉风格在浅色与深色基底下的 `action-text on action` 对比度全部 ≥ 4.5:1，由 `theme-tokens.spec.ts` 守住。
- 全新数据根下打开「扩展 › 连接器 / 技能 / 智能体」不再出现 `extensions-home-absent` 假报错。
- 首页填入 API Key 保存后自动激活默认模型，点「开始执行」进入会话后首回合平滑发出。
