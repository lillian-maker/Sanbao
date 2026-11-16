---
title: S6 编排视图与知识图谱升级——步骤专家绑定、双环无重叠布局与实体写入
doc_type: architecture
module: sage-shell
topic: shell-uiux-overhaul-s6
status: stable
created: 2026-11-17
updated: 2026-11-17
owner: self
source: human+ai
---

# S6 编排视图与知识图谱升级（ADR-0491 D21）

- 日期：2026-11-17
- 状态：已实现
- 决策记录：[ADR-0491](../../../adr/ADR-0491.md) D21
- 计划：[Sage 产品壳与桌面端 UI/UX 深度改良](../../../plans/2026-11-15-sage-shell-uiux-overhaul-plan.md)

## Problem

Dimension 4 与 Dimension 5 深度审计发现了编排视图与知识图谱的四处短板：

1. **编排视图（`OrchestrationPage`）保存步骤硬编码 `expertRef: null`**：后端 `PlaybookStep` 已支持 `expertRef: string | null`，但前端只按换行切分文本并硬编码 `expertRef: null`，无法为每个步骤指定负责的专家。
2. **已保存的 Playbook 只渲染为一行名字字符串，无法查看步骤与专家映射**：`OrchestrationPage` 底部仅输出 `已有 N 个 Playbook：A、B`，不展示每本 Playbook 的具体步骤序列与绑定的专家。
3. **知识图谱（`KnowledgeGraphView`）53 个专家节点挤在单圆环上严重重叠**：53 个专家节点（直径 26px）全部排在半径 `200×185` 的单一椭圆上，节点中心间距仅 `22px`，圆圈与文字互相遮挡，且画布不支持缩放。
4. **知识图谱后端写接口（`POST /.sage/knowledge/graph`）在前端闲置**：`graph-store.ts` 已完整实现 `entity-create` 等写动作，但前端未暴露任何新增业务实体入口。

## Decision

1. **打通 Playbook 步骤专家绑定与结构化列表展示**（`orchestration-page.tsx`）：输入步骤后动态渲染「步骤专家绑定」行，支持通过下拉选择器或行首 `@专家别名` 语法为每一步指定 `expertRef`（对接 `EXPERT_REGISTRY`）；底部新增「已保存 Playbook 列表」展示每本 Playbook 的完整步骤链与负责专家徽标。
2. **知识图谱双环无重叠布局与无损缩放**（`knowledge-graph-view.tsx`）：当专家节点数 `> 18` 时自动分为内外双同心椭圆环（内环 `115×105`、外环 `215×195`）排布，彻底消除 53 个节点重叠；工具栏新增缩小（`−`）、重置（`100%`）、放大（`＋`）控制，动态计算 SVG `viewBox`。
3. **接入知识图谱业务实体创建路由**（`graph-directory.ts`, `knowledge-graph-view.tsx`）：新增 `postKnowledgeGraph` 调用 `POST /.sage/knowledge/graph`；工具栏新增「+ 新增实体」按钮与行内表单（选择市场/竞品/法规/产品/渠道/任务类型、输入名称与核心事实），保存后自动刷新图谱投影。

## Alternatives considered

- **在 S6 直接引入 `@xyflow/react` 第三方包**：暂缓。按 [ADR-0493](../../../adr/ADR-0493.md) 阶段门，多专家并行执行运行时（P2–P3）完备前不引入约 3MB 的 `@xyflow/react` 依赖；通过双环几何布局、SVG `viewBox` 缩放与结构化步骤编辑器即可零依赖解决当前全部交互痛点。

## Consequences

- 用户可在编排页为每个 Playbook 步骤绑定具体专家并查看完整步骤流。
- 知识图谱支持缩放浏览、53+ 专家节点清晰无重叠，且支持直接在界面上新增业务实体与事实。
- 全部 57 个 `product-app` 测试文件（678 项测试）全绿通过。
