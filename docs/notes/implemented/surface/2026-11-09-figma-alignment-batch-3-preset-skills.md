---
title: Figma 对齐批 3：扩展 → 技能以 251 个预置技能按 8 业务组展示，连接器显示内置 MCP 并标未配置
doc_type: note
module: sage-shell
topic: figma-alignment-batch-3
status: implemented
created: 2026-11-09
updated: 2026-11-09
owner: self
source: human+ai
---

# Figma 对齐批 3：扩展 → 技能以预置技能按业务组展示

- 日期：2026-11-09
- 决策依据：[ADR-0448](../../../adr/ADR-0448.md) D6 / D7 / D9
- 前序：[批 2a Note](2026-11-09-figma-alignment-batch-2a-quick-start.md)
- 方案：[MECE 排查对比方案](../../../plans/2026-11-09-figma-final-mece-audit-plan.md) 第 5 节「批 3」
- 基线：`099a7ce1`

## Problem

扩展 → 技能页只读 `<data-root>/extensions/skills.json`，全新数据根上为空；四个 tab 计数全是「—」。真实技能资产（50 位 AGT 的岗位技能包、251 个去重技能、202 条 SOP）在 `EXPERT_PRESET_BUNDLES` 里，页面不读。Figma 帧 43/45 要求技能卡带「用于 N 位专家」。

## Decision

| 文件 | 改动 |
| --- | --- |
| `preset-skills.ts`（新） | `presetSkillCatalog()`：由 `EXPERT_PRESET_BUNDLES` × `EXPERT_REGISTRY`（仅 AGT 且有 group）× `SKILL_SOP_BRIEFS` 派生目录。一级分类 = 8 个业务组；「用于 N 位专家」实时计数；标题取 SOP brief 的中文标题，没有就显示 id（不编造）；MGT 不参与（Q7-A） |
| `preset-skills-view.tsx`（新） | 技能 tab 的「预置技能」区：分组、每组计数、卡片「用于 N 位专家 · 有 SOP」、点开只渲染仓内有的字段（标题 / id / 摘要 / 使用的专家）。帧 45 的前置条件 / 需要的资料 / 产出 / 验收条件无数据源，不渲染不占位 |
| `monitor-and-search-pages.tsx` | 技能 tab 计数 = 预置总数 + 本机安装；连接器 tab 显示 4 个 `BUILTIN_MCP_TOOL_SCHEMAS` 固定「未配置」，计数 4；插件 / 智能体保持「—」并各写一句原因（无安装链 / 无运行时契约）；「已安装项」在技能 / 连接器 tab 改称「本机安装项」 |
| `desktop-extensions.spec.tsx` | 「—」断言改为真实计数（技能 = 目录总数、连接器 = 4），新增分组数 8 与「用于 N 位专家」断言 |

一条事实一个家：目录只从 bundles + registry + SOP briefs 三个已生成文件派生，不新建技能 JSON。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 主进程扫描 7 个 capabilities 包 manifest | 否决 | 包未装配进 Sage profile；渲染层已有生成好的 bundles |
| 把预置技能写进 `<data-root>/extensions/skills.json` 当「已安装」 | 否决 | 把声明当安装（ADR-0448 D7 红线） |
| 场景 / paper2skills 作为一级分类 | 否决 | 覆盖率 41%；业务组 100% |

## Consequences

- 技能 tab 从空页变为 251 项 8 组；用户点名的「53 个数字员工的 skill 分类展示」落地。
- 未做（记入批 4）：删除 `extensions-market.tsx` 的 Qoder 0.4.4 观测样本；`MAX_SKILLS=100` 对 composer 技能清单的静默截断；技能二级分类（场景）；「用于 N 位专家」口径未纳入 role-assignments 的 19 条 `source=assigned`。
- 市场页仍显示观测样本——它与本批的「预置技能」是两个面，本批只改已安装侧。

## 验证

- `pnpm run typecheck`：0 error。
- `desktop-extensions.spec.tsx`：15 passed；`extensions-routes.spec.ts`：10 passed。
- `pnpm run gate`（quick）首跑 57/59：① `sage-shell-quality` 内 `paper-tiger-waves-01-to-68.ts` 的渲染包体积预算红——`SKILL_SOP_BRIEFS`（202 条，源码约 118 KB）此前被 esbuild 当死代码剔除，本批技能页开始渲染它，实测 2,305,924 B > 2,200,000 B。处置：预算改 2,400,000 B，注释写明只为这一个变活的常量，不留余量；后续把 SOP 正文移出渲染包、只留标题与摘要。② `sage-gate-scope-selftest` 单独跑 38 pass，为高负载下的一次性失败。
- 复跑 `pnpm run gate`：**59/59 通过**（objects 1135/1135）。
