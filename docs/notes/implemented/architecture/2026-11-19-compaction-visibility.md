---
title: A07 压缩可见性——composer 绑定行的最近一次压缩读数
doc_type: architecture
module: sage-shell
topic: compaction-visibility
status: stable
created: 2026-11-19
updated: 2026-11-19
owner: self
source: human+ai
---

# A07 压缩可见性（ADR-0497）

- 日期：2026-11-19
- 状态：implemented
- 决策记录：[ADR-0497](../../../adr/ADR-0497.md)
- 来源：A07 票据（`docs/plans/agent-modules.json`），用户指令「做 A07」

## Problem

压缩在 Sage 界面上此前完全不可见：上下文压力环只显示占用；`compaction/*` 日志事件在 fold 里落到默认分支被丢弃；runMonitor 的 `compaction` 是字面量 `'unknown'`。用户无法回答「上次压缩是什么时候、用的哪个模型、释放了多少、失败没有」。

同时确认三个事实边界：

1. 阈值由 `compaction-basic` 的组合期配置决定（0.8 / 65536 / 0.16），有效阈值不落盘，桥面不可读。
2. `shadowedTokenCount` 是固定估算器的启发值，不是 provider 账单。
3. `/compact` 入口已经存在：composer 的 `/` 面板 → `session/send` → `commands/execute` → `command-compact`；不需要新端点。

## Decision

1. **折叠已有事件**：session-channel fold 读取 `compaction/start|summary|end|prune`，只保留最近一次已完成事务。不新增路由、state 槽或桥端点。
2. **口径**：释放量为估算；摘要请求的 provider usage 单独保留；阈值不显示（不可持久读取）。
3. **手动/自动**：事务开在 turn 之外或带 `sourceCommandId` 记为手动，与上游客户端同判据。
4. **失败与窗口**：`end.error` 显示为「上次压缩失败」；无 summary 无 prune 的完成事务记 `none`；窗口无事件为 null，不表示从未压缩。
5. **承载**：`SessionChannelStatus.contextUsage.compaction`；composer 绑定行渲染一行读数（时间 · 手动/自动 · 摘要/仅裁剪 · 释放估算 · 摘要模型）。composer 已接收同一 prop，`page.tsx` 零增行。
6. **`/compact` 不重复建入口**；发送回执不当压缩结果，结果以日志事件为准。
7. **runMonitor 字段保持 `unknown`**：它由遥测 facts 门控，手动压缩不刷新，语义不同。
8. **阈值/摘要路由写入不在本轮**：宿主无 settings namespace，写缝需单独设计。

## Alternatives considered

- **挂到 runMonitor 的 context 槽**：契约里 `compaction: 'unknown'` 是字面量，且该槽由回合遥测 facts 门控——回合间的手动 `/compact` 不会刷新，会漏；改动还要动三处既有精确断言。
- **新增 `/.sage/state` 槽或路由**：A11 已裁定不新增路由；折叠数据本来就在 follow records 里。
- **新建 compact 端点**：`commands/execute` 已覆盖，再加一层是重复入口。
- **显示阈值**：不可持久读取，只能靠组合期配置，显示即第二事实家。
- **改 53 处 preset 配置提供「设置」**：那是生成物，不是设置面。

## Consequences

- 用户看到：上次压缩时间、自动/手动、摘要/仅裁剪、释放估算、摘要模型；失败带原因。
- 看不到：阈值、更早回合的压缩、两次轮询之间的瞬时压缩（窗口有界）。
- `/compact` 在会话首次 live 前不出现在 `/` 面板，可手输生效。
- 新增 2 条折叠测试与 1 条 composer 读数测试；行数：session.ts 798、desktop-composer 797、page.tsx 799 未动，全部在 800 上限内。
