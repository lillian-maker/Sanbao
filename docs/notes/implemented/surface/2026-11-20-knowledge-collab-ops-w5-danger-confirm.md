---
title: 知识协作与运营面 W5——记忆台账不可逆写两步确认与三态覆盖核实
doc_type: other
module: sage-shell
topic: knowledge-collaboration-ops-w5
status: implemented
created: 2026-11-20
updated: 2026-11-20
owner: self
source: human+ai
---

# 知识、协作与运营面 W5（ADR-0510）

## Problem

优化计划 W5 要求知识/协作/运营面统一重页密度、设置页分组与危险操作二次确认、每页补齐 StatePanel 三态。逐页侦察后，三态覆盖与设置分组经先前波次已普遍成立；真实缺口是 `settings-memory-pane.tsx` 两个台账级不可逆删除（忘掉=item-remove、丢弃=proposal-discard）单击即写、无确认无撤销。

## Decision

按 [ADR-0510](../../../adr/ADR-0510.md) 执行：

- `armed` 状态键控两步确认：首次点击武装（按钮原位变「确认忘掉/确认丢弃」+「取消」，零写入），第二次点击才写台账；同时仅一个待确认。
- 确认范围只圈无恢复路径的写；模型路由删除（有撤销）、清除凭据（可重填）、退出登录（可重登）维持单击+具名回执。
- 三态覆盖、设置五组导航、写→读回约定核实已满足计划意图，不做组件级全量迁移或分组重排。
- device-local 台账列表不预建虚拟化/分页，规模证据出现后再决策。

## Alternatives considered

- **StatePanel 全量迁移**：被否——区块级 `page-note`/`workspace-note` 内联三态与整页 StatePanel 语义等价，逐页替换是无语义增益 churn。
- **设置页重排为计划建议的四组**：被否——现有五组（企业管理独立折叠）更贴合 15 个 pane 语义，重排打散已验收导航。
- **所有删除/清除操作一律两步确认**：被否——可恢复操作（路由删除有撤销、凭据可重填）改两步会稀释模式信号。
- **为长列表预建虚拟化**：被否——数据源是 device-local 台账，本机规模无分页语义。

## Consequences

- 记忆台账两个不可逆删除从单击裸奔变为显式两步确认；误触成本从「记忆消失」降为「多一次点击」。
- W5 其余要求由侦察判定已满足并记录在案；「已满足」是有 ADR 支撑的判断而非默认。
- 验证：`desktop-memory-pane.spec.tsx` 新增武装不写/确认写/取消不写 3 用例语义（原用例改两步）、`desktop-evolution-loop.spec.tsx` 丢弃两步确认，全绿；`tsc --noEmit` 干净。
- 遗留：逐页截图 visual-review 与 DMG 实机走查标记「待新机构建验收」；「设置项与后端配置双向同步」由各 pane write→reload 读回约定承载。

## 相关

- [ADR-0510](../../../adr/ADR-0510.md)
- [优化迭代计划](../../../plans/2026-11-20-sage-desktop-uiux-deep-optimization.md) W5
- [ADR-0015](../../../adr/ADR-0015.md)
