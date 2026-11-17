---
title: A02——会话运行指标与遥测出口
doc_type: architecture
module: sage-shell
topic: run-telemetry
status: stable
created: 2026-11-17
updated: 2026-11-17
owner: self
source: human+ai
---

# A02：会话运行指标与遥测出口（ADR-0493 D13）

- 日期：2026-11-17
- 状态：implemented
- 决策记录：[ADR-0493](../../../adr/ADR-0493.md)
- 票据：[Agent 模块缺口票据](../../../plans/2026-11-17-agent-module-gap-tickets.md) A02

## Problem

run-monitor 的预算轴与上下文轴全部写死 `unknown`（`run-monitor.ts`），而 host 已挂载 `@deepseek-ai/dsh-token-meter`（`dsh-base/cordis.patch.yml:348`），它注册了三个 session 投影：`tokenUsage`（uncached input / output / cache read / cache write）、`contextPressure`、`contextBreakdown`（system / tools / messages）。Sage 只解析了 `contextPressure` 一个，另外两个从未进入 fold；也没有每轮运行记录，无法做质量或成本回归。

## Decision

1. **读投影，不自造数字**：`session-channel-fold.ts` 新增 `tokenUsageOf` / `contextBreakdownOf`，只接受嵌套 `{asOfSeq, values}` 块；缺失或畸形一律 `null`，不以零代替。`SessionChannelStatus` 新增可选 `tokenUsage` / `contextBreakdown`。
2. **每轮一行遥测**：新增 `run-telemetry.ts`，在 `$SAGE_ROOT/telemetry/runs.jsonl` 追加 `sage.run-telemetry.v1` 记录（目录 0700、文件 0600），按 `turnEndEdge` 去重，`factsFor` 返回 run-monitor 需要的 facts。文件超过 8 MiB 时改名旁置并新开（代码内以 `shortcut:` 标注升级条件）。
3. **run-monitor 三态保持**：`shapeRunMonitor` 新增可选 facts。有 token 记录时 `budget.consumed = read`；有 context 记录时 `context = read`（breakdown + 当前 pressure，`compaction` 仍为 `unknown`，属 A07）。`reserved` / `billed` / `device` / `background` 继续 `unknown`。
4. **展示与既有接口**：侧栏「用量」弹层只在 facts 存在时显示「本轮 tokens：输入/输出/缓存读」与「上下文构成：系统/工具/消息」。不新增 `/.sage/*` 路由：run-monitor 本来就随 `/.sage/state` 按 matter 下发，复制一条指标路由会形成第二个事实家（与票据 A02 第 ④ 步的偏离，理由记录在此）。
5. **接线**：`main/index.ts` 在 run-monitor 读取时调用 `telemetry.factsFor`；未新增行数（合并 import 与常量声明），保持 `main/index.ts` 的 1678 行上限。

## Alternatives considered

- **新开 `/.sage/telemetry` 路由**：否决。见 Decision 4；如未来需要跨 matter 汇总，再按「新增路由触点清单」单独加。
- **每轮在 turn 关闭回调里写 telemetry**：否决。关闭回调只携带 edge/kind，拿不到投影；在 run-monitor 读时按 edge 去重写，所用事实与用户看到的是同一次投影。
- **缺读数写 0**：否决。0% 会让人误以为没有成本。

## Consequences

- 真实回合后，run-monitor 与侧栏弹层显示 token 与上下文构成；没有投影时两轴继续 `unknown` 并带原因。
- telemetry 只记事实（tokens/context/edge/kind），不记录 prompt 或回复正文，避免形成第二份会话内容。
- 文件轮转是单文件旁置；跨文件检索不在本票。
- A03 评测基座、A17 路由指标可直接消费 `runs.jsonl`。
