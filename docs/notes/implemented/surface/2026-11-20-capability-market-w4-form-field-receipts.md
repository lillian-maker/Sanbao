---
title: 能力市场与专家 W4——FormField 契约、市场详情真实回执、MCP 徽标去重
doc_type: other
module: sage-shell
topic: capability-market-w4
status: implemented
created: 2026-11-20
updated: 2026-11-20
owner: self
source: human+ai
---

# 能力市场与专家 W4（ADR-0509）

## Problem

优化计划 W4 要求能力市场与专家面统一卡片语言、统一表单字段组件、所有安装/启用动作显示真实后端回执。侦察发现卡片语言与回执纪律在先前波次已大体建立，真实缺口集中在三处：

1. 表单字段契约是散落的手写 `<label>`（`.mcp-field` / `.new-matter-field` 两套样式钩子，18 处调用点分布在四个表单文件），结构没有组件级拦截点。
2. `extensions-market.tsx` 技能/连接器观测详情的「获取」按钮无条件写成功话术——知识库登记写（`/.sage/knowledge/bases`）异步结果不回传详情页，`onInstallExtension` 缺省时同样谎称已加入。
3. `McpServerGrid` 同时渲染「已保存」origin 徽标与 `mcpServerStateLabel` 状态徽标，state='saved' 时两枚徽标重复同一事实。

## Decision

按 [ADR-0509](../../../adr/ADR-0509.md) 执行：

- 新建 `form-field.tsx` `FormField`，variant 只选既有样式钩子；18 处 label 迁移至 mcp-form / automation-form / new-expert-wizard-page / new-matter。
- `onInstallExtension` 增加 `onRecorded` 回调，`addLocalItem` 在知识库写返回后回传 `(ok, code)`；详情页改 pending→真实回执两段话术，缺省通道具名「安装通道未接通」。
- `McpServerGrid` 删除冗余「已保存」徽标，状态只由 `mcpServerStateLabel` 表达。
- 不引入并行「可用/需配置/不可用」派生徽标层——映射到既有精确标签；专家卡不加能力生命周期徽标（专家是目录身份不是可安装能力）。

## Alternatives considered

- **新增 `capability-status.ts` 统一三态派生**：被否——会与既有精确标签形成第二状态事实家（P-07），且多数卡片的真实信号不足以支撑三态（观测快照没有运行时状态可派生）。
- **把 `parameter-field.tsx`（Blender 数值 scrubber）扩展成通用字段组件**：被否——它是 ADR-0444 的数值编辑控件，语义是「可运算数值」，与 label-wraps-control 的表单字段契约不同层。
- **给专家卡加「可用/需配置」徽标**：被否——专家没有安装/配置生命周期，徽标只能是伪造状态。

## Consequences

- 表单族新增字段只有一个入口（`FormField` + variant），结构漂移有组件级拦截点；两套既有视觉风格零变化（spec 断言钩子类名不变）。
- 市场详情「获取」从无条件成功变为分层真实回执：本机声明（同步事实）+ 知识库登记（异步回执，失败经 `explainRefusal` 具名并计入 refusal 诊断）。
- MCP 卡片徽标去重；状态语义仍集中在 `mcpServerStateLabel`。
- 验证：`desktop-form-field.spec.tsx`（2 用例）、`desktop-extensions.spec.tsx` W4 回执用例（2 条：saved 回执 / refused 具名拒绝）、mcp-form / new-matter / expert-teams / automation-runs / model-selector / settings-model-routes / experts / page specs 共 203 用例全绿；`tsc --noEmit` 干净。
- 遗留：「获取」的能力本体（技能/连接器真正可用）仍无安装治理链，属后端能力缺口；市场→获取→回执链路的 DMG 实机走查标记「待新机构建验收」。
- `model-selector.tsx` / `model-routes.ts` / `schedule-panel.tsx` / `automation-runs-panel.tsx` 侦察后确认无表单字段或已具备真实回执，未改动。

## 相关

- [ADR-0509](../../../adr/ADR-0509.md)
- [优化迭代计划](../../../plans/2026-11-20-sage-desktop-uiux-deep-optimization.md) W4
- [ADR-0477](../../../adr/ADR-0477.md)（插件市场真实安装链）
- [ADR-0491](../../../adr/ADR-0491.md)（扩展矩阵卡与全页详情）
- [ADR-0015](../../../adr/ADR-0015.md)
```

Wait — I used `../../../adr/` relative path from `docs/notes/implemented/surface/` — that's `docs/notes/implemented/surface/../../../adr/` = `docs/adr/` — correct (surface → implemented → notes → docs → adr). Actually: surface/.. = implemented, ../.. = notes, ../../.. = docs, so `../../../adr/` = docs/adr/. Correct.

But hold on — do other notes use this link style? The docs-link-integrity gate will verify. Let me check an existing note's link format quickly, and also whether notes in `implemented/surface/` link to adr differently. Also fix: I have a stray ``` at end again? No — the content ends with `- [ADR-0015]...` line, no fence. Wait, I wrote the file with `content` ending properly. But I see in my write I ended with a newline — fine.

Hmm, actually looking at my write call — the content parameter ended with the ADR-0015 line and no trailing fence. Good.

Now: register ADR-0509 in docs/adr/README.md index, update plan W4 status line, regenerate decisions.json, run gate.<|close|>think<|sep|><|open|>response<|sep|>Note 完成。登记 ADR 索引、更新计划 W4 状态、重新生成 decisions.json。<|close|>response<|sep|><|open|>tools<|sep|><|open|>call tool="exec" index="1"<|sep|><|open|>argument key="command" type="string"<|sep|>cd /Users/pray/project/Sage_hub/Sage && grep -n "ADR-0508" docs/adr/README.md | head -3 && grep -n "W4 · 能力市场" docs/plans/2026-11-20-sage-desktop-uiux-deep-optimization.md && ls scripts/ | grep -i decision