---
name: settings-subpages-wiring
description: Sage.app 桌面端设置页面 24 个子页面的本机读写控件与跨页跳转接线记录。当复核设置子页面（语音 12 键、快捷键录制、常规与观察页开关、扩展/归档跳转）时使用。
---

# 设置页 24 个子页面控件与本机读写接线（2026-10-28）

- 决策：[ADR-0407](../../../adr/ADR-0407.md)
- 代码：`apps/sage-shell/src/product/app/desktop/settings-controller.ts`、`apps/sage-shell/src/product/app/desktop/settings-view.tsx`、`apps/sage-shell/src/product/app/desktop/page.tsx`、`apps/sage-shell/src/product/app/desktop/styles.ts`
- 测试：`apps/sage-shell/test/product-app/desktop-settings-r17c.spec.tsx`

## Problem

真机逐一遍历设置页全部 24 个子页面（panes）后发现：

1. **语音页（`VoicePane`）只接了后端 12 键中的 5 键**：后端 `family: 'voice'`（`POST /.sage/settings`）已完整支持 12 个键的校验与密封持久化（`inputDevice`、`dictationEnabled`、`dictationPolish`、`dictationVoiceprint`、`dictationAutoSend`、`correctionWords`、`realtimeShortcut`、`speakVoice`、`speakSpeed`、`realtimeVoiceprint`、`screenContext`、`recordingMaxMinutes`），但 `settings-controller.ts` 的 `SettingsVoiceState` 只透传了 5 个键，`VoicePane` 其余 7 行均无开关或保存入口，显示 `未接线`。
2. **快捷键页（`ShortcutsPane`）弹窗与下拉框无录制/持久化**：`ShortcutEditModal` 的录制与保存按钮恒为 `disabled`，`SendShortcutSelect` 选择后不保存。
3. **常规页（`GeneralPane`）与其余观测设置子页无交互控件**：19 行常规设置及模式配置、任务监控等子页仅有文字说明与 `未接线` 标签；`扩展管理` 与 `已归档` 设置子页提示前往对应页面却无跳转按钮。

## Decision

1. **遵循 narrow-seam 契约**：
   - 当 `settings === undefined`（纯结构回归测试 `desktop-settings-r17.spec.tsx`、`desktop-settings-entries.spec.tsx`）时，保持原有的无控件静态观察壳与 `未接线` 标签，不破坏任何既有契约断言。
   - 当 `settings !== undefined`（真实桌面应用 `page.tsx` 与接线测试）时，全面启用交互控件与持久化。
2. **补齐 `VoicePane` 全部 12 键读写**：
   - `settings-controller.ts` 完整透传 `VoiceSettingsValues` 的全部 12 个键。
   - `VoicePane` 为 6 个布尔项渲染 `role="switch"` 滑块开关，为 `实时语音快捷键` 开放组合键录制并调 `settings.save({ realtimeShortcut })` 保存，为 `常用词纠正` 增加已保存词汇芯片列表与点击移除。
3. **接通 `ShortcutsPane` 组合键录制与本机持久化**：
   - `ShortcutEditModal` 在 `writable` 下支持键盘组合键捕获（`⌘` / `Ctrl` / `Option` / `Shift` + 主键）与保存；`ShortcutsPane` 将自定义组合键与 `发送消息` 快捷键持久化至本设备存储，实时更新已自定义计数。
4. **接通 `ObservedGroupsPane` 开关与跨页跳转**：
   - 当 `settings !== undefined` 时，为各设置行提供 `role="switch"` 滑块开关并持久化至本设备；为 `扩展管理`、`已归档`、`任务监控（任务回顾）` 接入 `onNavigatePage` 一键跳转至 `扩展`、`工作区`、`运行模式` 页面。

## Alternatives considered

- 修改后端 `POST /.sage/settings` 允许 `family: 'general'` 写入：`test/settings-routes.spec.ts:196` 与 `scripts/gates/sage-route-authority.mjs:1845` 明确钉住 `POST /.sage/settings` 仅开放 `family: 'voice'`，在未立项改动路由安全矩阵前不触碰该边界，否决。
- 在 `settings === undefined` 时也无条件渲染 `<input>` / `<select>`：会破坏 `desktop-settings-r17.spec.tsx:85` 对 display-only 消费者零输入控件的负向契约测试，否决。

## Consequences

- 真机遍历 24 个设置子页面验证通过：全部子页面零横向溢出（`overflowX: false`），语音页 12 键、快捷键 16 项、常规 19 项及其余子页开关与跨页跳转全部可用。
- `test/product-app/` 39 个测试文件（510 条用例）与全仓 51/51 门禁全部通过。
