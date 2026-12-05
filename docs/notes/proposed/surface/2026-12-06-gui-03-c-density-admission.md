---
title: GUI-03-C 默认密度准入与兼容设计
doc_type: note
lifecycle: proposed
class: surface
status: proposed
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# GUI-03-C 默认密度准入与兼容设计

- 日期：2026-12-06
- 状态：提案已获签认。实施与验收见 [实施记录](../../implemented/surface/2026-12-06-gui-03-c-density-follow.md)。
- 对应决策：[ADR-0619](../../../adr/ADR-0619.md)（accepted）
- 规范：[§3.2.8](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#328-gui-03-c-默认密度与旧偏好兼容2026-12-06)
- 票据：[GUI-03-C](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-03-c--默认密度与旧偏好兼容)
- 基线：`b2561211789af9466484b25f1a08f379a310f44f` 上的未提交工作树。本文只读核对，不改生产文件。

## Problem

`density` 当前是单一请求值。类型为 `comfortable | compact`。默认值是 `comfortable`。

该值直接进入 root `data-sage-density`，并驱动五个 `--sage-density-*` 几何 token。`bootstrap` 的封闭 `display.density` 也只接受这两个值。

ADR-0258 第 3 条明确写着“不新增 effective density”。当时的理由是：没有独立于请求值的密度来源。

GUI-03-C 引入了新的来源：风格。请求值必须能表达“跟随风格”。有效值必须仍为两档，否则现有 CSS 与 token 轴失效。

旧记录只有具体值。旧默认也是 `comfortable`。存储中没有“用户是否显式选择过”的标记。因此旧 `comfortable` 不能被自动迁移为 `follow`。该动作会静默重写可能的显式选择。

逐风格映射没有节点或设计证据。草案明确禁止猜测“易读一定 comfortable”或“极简一定 compact”。

## Decision

推荐以下四项，等待用户签认：

1. 请求密度增加 `follow`。有效密度仍为 `comfortable | compact`。解析使用唯一表 `STYLE_DEFAULT_DENSITY`。
2. 初始表六个键全部为 `comfortable`。这是唯一有出货证据的值。`compact` 映射留给后续有证据的签认。
3. 旧 v2 记录的具体值一律视为显式覆盖。缺失记录默认 `follow`。存储壳保持 v2，只增加枚举值。
4. root 与 bootstrap 只投有效值。请求值只经 device-preferences GET 的 `requested` 暴露。不新增 DTO 字段或 IPC。

## Alternatives considered

- 独立 `densityMode` 字段：需要迁移与缺失字段处理。拒绝。
- 旧 `comfortable` 迁移为 `follow`：静默重写显式选择。拒绝。
- 语义猜测映射：无证据。拒绝。
- 存储版本升到 v3：旧版本会锁死设置页。拒绝。
- renderer 直接投 `follow`：CSS 无规则。拒绝。

## Consequences

- 跟随机制可实施。初始视觉与今天一致。
- 未来映射变化只改一张表与 fixture。
- 降级旧版时丢失跟随标记并回到 `comfortable`。其他八项保留。
- 未验证范围：真实宿主、安装、全量可访问性、字体与头像。

## 待签认

1. 请求值新增 `follow`，有效值保持两档。
2. 初始映射表全部 `comfortable`。
3. 旧 v2 显式值不迁移，缺失记录默认 `follow`。
4. 存储壳保持 v2；root/bootstrap 只投有效值，不新增 DTO 字段。

## 证据

- 请求类型与默认值：`apps/sage-shell/src/appservice/contracts.ts` 的 `DisplayPreferenceValues` 与 `DEFAULT_DISPLAY_PREFERENCE_VALUES`。
- 读盘与逐字段回退：`apps/sage-shell/src/main/settings/preferences.ts`。
- 严格校验：`apps/sage-shell/src/main/app-service.ts` 的 `isDevicePreferencesState`。
- bootstrap：`apps/sage-shell/src/main/app-service.ts` 的 `createLocalSystemBootstrapRunner`；解析器 `apps/sage-shell/src/product/app/desktop/client/client-bootstrap.ts`。
- root 投影：`apps/sage-shell/src/product/app/desktop/settings/device-preferences.ts`。
- 设置 UI：`apps/sage-shell/src/product/app/desktop/settings/settings-view.tsx`。
- 两档 token：`apps/sage-shell/src/product/theme-tokens.ts` 的 `SAGE_DENSITY_TOKENS`。
- 旧约束：`docs/adr/ADR-0258.md` 第 3 条。
- 历史草案：`drafts/analysis/theme-expert-compact-20261204/theme-expert-compact-spec-draft-20261204.md` 的 S2。该目录在本机忽略区，不能当作干净克隆输入。
