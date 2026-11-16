---
title: S4 设置中心与首启画像贯通——记忆创建、快捷键分发、勿扰时段与诊断摘要复制
doc_type: architecture
module: sage-shell
topic: shell-uiux-overhaul-s4
status: stable
created: 2026-11-17
updated: 2026-11-17
owner: self
source: human+ai
---

# S4 设置中心与首启画像贯通（ADR-0491 D19）

- 日期：2026-11-17
- 状态：已实现
- 决策记录：[ADR-0491](../../../adr/ADR-0491.md) D19
- 计划：[Sage 产品壳与桌面端 UI/UX 深度改良](../../../plans/2026-11-15-sage-shell-uiux-overhaul-plan.md)

## Problem

Dimension 1 与 Dimension 6 审计发现了五处设置中心与引导画像的断链：

1. **首次引导 Step 2 经营画像（市场/渠道/品类）零消费**：用户在 S002 选择并保存到 `settings.v1` `onboarding` 族的 `markets / channels / categories` 在首页建议卡和设置「个人资料」页中完全不可见、不参与上下文构建。
2. **「设置 › 记忆」面板无新建入口（前端自锁）**：后端 `memory-store.ts` 已完整实现 `item-create`，但前端 `settings-memory-pane.tsx` 只渲染了 `item-update`（修改）与 `item-remove`（忘掉），全新实例上 3 个分组恒为空且无法手动添加第一条记忆。
3. **「设置 › 快捷键」仅保存不生效**：「发送消息」快捷键与录制的应用快捷键写入 `/.sage/settings` 后，未同步写入 `session-window-bag`（导致 Composer 读取的 `readPreferredSendShortcut()` 不生效），且 `page.tsx` 的全局按键监听器 `onGlobalKey` 完全不读取 `shortcuts.bindings`。
4. **「设置 › 通知」勿扰时段重复显示两遍时间**：当 `values !== null` 时，同时渲染裸文本 `{values.dndStart} – {values.dndEnd}` 与两个 `<input type="time">`，视觉上出现 `22:00 – 08:00 22:00 – 08:00`。
5. **「设置 › 帮助与诊断」导出诊断包无法复制**：点击「导出诊断包」仅在页面渲染 4 行 `<li>`，缺少将脱敏诊断结论复制到剪贴板的操作入口。

## Decision

1. **打通引导 Step 2 经营画像消费链**（`home-guide.ts`, `desktop-home-content.tsx`, `settings-view.tsx`, `page.tsx`）：`useHomeGuideFacts` 暴露已读取的 `onboardingProfile`（`markets / channels / categories`）；首页点击「试试这些」建议卡时若存在非空经营画像，自动前置注入 `（经营范围：…）`；「设置 › 个人资料」新增「业务范围」卡片展示已保存的经营画像。
2. **补齐记忆面板新建记忆表单**（`settings-memory-pane.tsx`）：在「关于我 / 近期项目 / 经验教训」每个分组头部增加「+ 添加记忆」按钮与行内输入框，调用 `POST /.sage/memory` `{ action: 'item-create', category, content }` 并刷新列表。
3. **打通快捷键运行时分发与发送键同步**（`settings-shortcuts.tsx`, `page.tsx`）：`ShortcutsPane` 在读取与保存 `shortcuts.bindings` 时同步调用 `writeLocalJsonMap('shortcuts', ...)` 使 Composer 发送键实时生效；`page.tsx` 的 `onGlobalKey` 匹配 `settingsController.snapshot()` 中用户录制的组合键，触发设置、新任务、搜索及左右侧栏切换。
4. **修复勿扰时段重复显示与补齐诊断摘要复制**（`settings-notifications-pane.tsx`, `diagnostics-export-section.tsx`）：`values !== null` 时只渲染两个时间选择器；诊断包读取成功后提供「复制诊断摘要」按钮，将不含 `detail` 机器路径的脱敏 JSON 复制到剪贴板。

## Alternatives considered

- **在复制诊断摘要中包含 `check.detail` 字段**：否决。`desktop-monitor-diagnostics.spec.tsx` 与安全边界规定 `detail` 可能含本机路径，显式剥除 `detail` 只复制 `{ generatedAt, appVersion, platform, checks: [{ checkId, label, state }] }` 既满足排障沟通又严守隐私红线。

## Consequences

- 首次引导选择的业务范围在首页建议与个人资料页形成完整闭环。
- 记忆面板具备完整的增删改查能力；自定义快捷键与发送键在运行时真实生效。
- 全部 57 个 `product-app` 测试文件（675 项测试）与静态门禁全绿通过。
