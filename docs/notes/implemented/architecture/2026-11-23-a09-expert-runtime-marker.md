---
title: A09 专家「可运行/仅目录」运行时徽标
doc_type: architecture
module: sage-shell
topic: expert-runtime-marker
status: stable
created: 2026-11-23
updated: 2026-11-23
owner: self
source: human+ai
---

# A09 专家运行时徽标（D21 收口）

对应 [ADR-0537](../../../adr/ADR-0537.md)。

## Problem

A09 的运行时半段（D19 校验、D20 物化）已让 53 位专家以 `agt-*`/`mgt-*` preset 真实可跑，但产品 UI 回答不了「这位专家现在能不能跑」：

- `expert-registry.generated.ts` 硬编码 `designStatus:'design_only'`，是构建产物表达的设计态，不是 live 运行态。
- `/.sage/state` 的 `capability.agentPresets` 已投影 live roster，渲染端未消费。
- `experts.tsx` 与 chip 用 `roleKind === 'AGT'` 门控 presetId，与 composer 对所有 bundle 专家（含 MGT）注入 `[@preset:]` 的行为不一致——`mgt-001..003` 是真实已物化 preset。
- 自建专家（`USR-`）按设计永远无 runtime grant，必须与内置专家区分开。

## Decision

1. **`expertRoster` 派生只读槽**：`classifyDesktopState`（`client.ts`）从 `capability.agentPresets` 投影 `{ observed, presets: [{id, enabled}] }`；`broken` 行 → `enabled:false`。缺席或形状不符 → `{observed:false,presets:[]}`。
2. **单一分类器** `expertRuntimeState(expertId, roster)`（新文件 `expert-runtime-state.ts`）：
   - 有 bundle + roster 已观测 + preset 启用 → `runnable`（可运行）
   - preset 缺席或停用 → `preset-unavailable`（预设未启用）
   - 无 bundle（`USR-` 自建）→ `catalog-only`（仅目录）
   - roster 未观测 → `unverified`（未核验）
3. **三个渲染面共用**：`ExpertsPage` 卡片与资料页徽标、`ComposerExpertEntry` 选择菜单行、`ComposerExpertChip` 与 bindings 行；徽标带 `data-runtime-state`。
4. **presetId 对齐**：去掉 `roleKind === 'AGT'` 门控，`EXPERT_PRESET_BUNDLES` 全量 53 位（AGT+MGT）同权传递 presetId。

## Alternatives considered

- 渲染端直读 `runtimeEffective`：否决，`capability.agentPresets` 已是 Main 投影，一份事实一个家。
- 复用 `designStatus`：否决，生成物语义是设计登记态，生命周期与 live 观察不同源。
- 未观测回退「可运行」：否决，违反 honest-unavailable 契约。

## Consequences

- A09 模块方案 ④「UI 区分目录专家与可运行专家」落地，模块状态升为「已完成」。
- roster 未就绪时所有内置专家显示「未核验」，不假绿。
- `desktop-client.spec.ts` 两处 `toEqual` 补 `runtimeCapabilities` 预期（ADR-0536 遗留陈旧断言顺带修正）。
- 验证：typecheck、build（1,866,582 bytes）、hook-order 0 违规；新增 `expert-runtime-state.spec.tsx` 11 项全绿；`desktop-page.spec.tsx` AutomationPage 1 项失败为 HEAD 预存（stash 干净 HEAD 复现），与本变更无关。
