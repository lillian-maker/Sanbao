---
title: 会话页 B2——本轮可做的范围与 assistant-ui 评估
doc_type: other
module: sage-shell
topic: session-page-b2-scope
status: implemented
created: 2026-11-15
updated: 2026-11-15
owner: self
source: human+ai
---

# 会话页 B2：范围与 assistant-ui 评估

- ADR：[ADR-0491](../../../adr/ADR-0491.md) D3。
- 计划：[Sage 产品壳与桌面端 UI/UX 深度改良](../../../plans/2026-11-15-sage-shell-uiux-overhaul-plan.md) 的批次 B2。

## Problem

B2 要重构会话页。它的文件（`session-view.tsx`、`session-*.tsx`、`desktop-composer.tsx`、`page.tsx`）在 2026-11-15 仍带有其他任务的未提交改动。
在这些文件上重构会把两组改动混进同一批差异，之后无法按任务拆分提交。
同时需要回答一个已获授权的问题：是否引入 `@assistant-ui/react`。

## Decision

1. **本轮只做样式层的两处修正**，全部落在 `styles-shell.ts`，不改任何带并发改动的文件：
   - 右栏页签在任意数量下保持单行。原规则固定两列，第 3、4 个页签会折到第二行。
   - 回合失败时只显示失败卡。原先失败卡下方还有一行「当前会话尚无可读消息」。
2. **不引入 `@assistant-ui/react`**。依据是三个实测事实：
   - 渲染包预算余量约 16 KB（预算 5,400,000 字节）。该包解压体积约 3.0 MB，即使摇树后也远超余量。
   - npm 上的最新版 0.15.36 发布于 2026-11-12，距今 3 天，不满足「依赖至少发布 7 天」的规则。
   - 它的运行时层要求会话状态由它持有或经适配器镜像。Sage 的会话状态是 Application Service 的投影，渲染层不得成为第二权威。
3. **借用它的交互模式**，在 B2 主体中用现有组件实现：工具调用折叠进所属回复、空线程给建议、滚动到底按钮、分支切换。

## Alternatives considered

- **现在就重构会话页**：否决。原因见 Problem。
- **引入 assistant-ui 并提高包体预算**：否决。预算是出货体积的约束，不为一个可替代的库放宽。
- **只引入它的无样式原语子包**：未评估。等 B2 主体开工时再测体积。

## Consequences

- B2 主体仍未做：消息为主体的版式、工具结果折叠、会话头部收敛、会话页 5 处原因码插值。
- 开工条件：并发改动提交，或得到「可以在这些文件上叠加改动」的明确指示。
- 未验证：右栏 4 个页签时的真机宽度（隔离实例没有产生参与者页签）。
