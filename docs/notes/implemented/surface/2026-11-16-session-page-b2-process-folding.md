---
title: 会话页 B2 主体——过程折叠进回复、右栏默认收起
doc_type: other
module: sage-shell
topic: session-page-b2-process-folding
status: implemented
created: 2026-11-16
updated: 2026-11-16
owner: self
source: human+ai
---

# 会话页 B2 主体：过程折叠进回复、右栏默认收起

- ADR：[ADR-0491](../../../adr/ADR-0491.md) D8。
- 计划：[Sage 产品壳与桌面端 UI/UX 深度改良](../../../plans/2026-11-15-sage-shell-uiux-overhaul-plan.md) 的批次 B2。
- 前置评估：[B2 范围与 assistant-ui 评估](2026-11-15-session-page-b2-scope.md)（不引入 `@assistant-ui/react` 的三个实测事实在那里）。

## Problem

会话页是用户停留最久的界面。改良前它有三个结构问题：

1. **过程与回复分离**。工具结果按到达顺序平铺在会话尾部，用户要在「我说了什么 → 它做了什么 → 它答了什么」三段之间自己拼回合。
2. **右栏默认占位**。进度 / 成果 / 资料三个页签常开，会话栏被永久压窄；多数会话没有成果或资料可看。
3. **原始词汇上屏**。工具行直接显示 `bash`、`web_search` 等工具名，摘要是「其他×3」这类计数。

## Decision

1. **已落定的最后一回合，过程折叠进产生它的回复**。`groupResultsByTurn` 按事件日志盖出的 `turn`（可空，缺失时不推断）把工具结果分组；`turnProcess.turn` 与最后一条 assistant 消息对上时，该组渲染为回复内的紧凑 `<details>`（`process-turn-inline`），不再显示回合号。更早回合的回复不在屏上，其过程组留在会话尾部。
2. **执行中不折叠**。`execution === 'executing'` 时没有回复可挂，所有组留在尾部且 `open` 跟随 live 展开；回合结束后折叠为一行摘要。
3. **过程按动作归类成人话**。`ProcessToolClass` 五类（shell / search / question / file / other），`TOOL_NAME_CLASS` 认已知工具；组内按固定类序排列、组内保留时间序。摘要写「处理了 N 项 · 运行命令×2 · 检索网页×1」，耗时与步数来自 `turnProcess` 的真实投影（`processTurnStatsOf`），没有投影就不显示。
4. **右栏默认收起**。`railClosed` 初始为 `true`，与视口宽度无关。页签仍是进度 / 成果 / 资料一行（沿用 B2 范围记录的单行修正）。
5. **右栏只在有事实时提醒**。收起状态下，只有「成果或资料槽位被真实读出且非空」或「产物预览正在打开 / 已就绪」时，侧面板按钮才带注意力圆点（`data-attention`）；预览激活时右栏自动展开，因为用户刚要求看它。
6. **同一份投影两处渲染**。尾部用 `ProcessResults`（折叠披露），右栏进度页签用 `ProcessTrajectory`（同一 `groupResultsByTurn` 结果平铺）。两边消费同一 `toolResults` / `turnProcess`，不产生第二份事实。
7. **会话头部保持 title + state + 有效入口**。编排入口是 Figma 帧 21 合同且仅在宿主接好导航时渲染；侧面板开关是收起态下打开右栏的唯一入口，必须常驻。「更多」菜单不引入——当前只有两个真实动作，没有可收纳的第三个。

## Alternatives considered

- **引入 `@assistant-ui/react` / `ExternalStoreRuntime`**：否决，三个实测事实见范围记录（包体余量、依赖年龄、第二权威冲突）。本批全部用现有组件实现其交互模式。
- **所有回合的过程都折进各自回复**：否决。更早回合的回复可能已滚出视口或不在当前 transcript 投影里，折进去会让过程事实依赖消息位置；只有「最后一个 assistant 行必然属于 `turnProcess.turn`」这一条投影事实是可靠的。
- **右栏记住用户上次的开合状态（localStorage）**：否决。开合是会话内的临时视图状态，持久化会让「为什么这次右栏是开的是关的」变成不可解释的状态；每次进入会话都回到收起+事实提醒，更诚实。
- **过程组默认全部展开**：否决。长会话的工具输出会淹没回复文本；折叠摘要保留「做了什么、花了多久」的信息，细节一键可达。

## Consequences

- `session-view.tsx` 694 行，仍低于 §D69 的 800 行上限；`session-process.tsx` 承载全部分组与渲染纯函数。
- 右栏从「默认占位」变为「按需出现」：没有成果 / 资料 / 预览的会话，用户看到的是更宽的会话栏和一个带圆点提示的侧面板按钮。
- 测试钉点同步更新：所有检查右栏内容的用例先经侧面板开关打开（`openRail` 辅助）；棘轮表中 `session-view.tsx` 的原因码上限行删除（实测归零）。
- 未验证：真实流式回合中折叠 → 展开 → 再折叠的动画观感；右栏圆点在深色模式下的对比度。
