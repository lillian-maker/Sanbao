---
title: 遥测错误码——失败码落账与按路由聚合
doc_type: architecture
module: sage-shell
topic: run-telemetry-error-code
status: stable
created: 2026-11-20
updated: 2026-11-20
owner: self
source: human+ai
---

# 遥测错误码（ADR-0504）

- 日期：2026-11-20
- 状态：implemented
- 决策记录：[ADR-0504](../../../adr/ADR-0504.md)
- 来源：上一批推荐（遥测只记「失败」，不记「为什么失败」）

## Problem

`telemetry/runs.jsonl` 的 `RunTelemetryRecord` 有 `endKind`，没有错误码。失败轮次的结构化原因（`LlmFailure.code`）在 `SessionChannelStatus.reply.error` 中已存在，轮次结束时就地可得，但从未写入账本。按路由聚合（A17）只能报失败总数，不能区分「限额」「过载」等反复出现的失败；A16 聚类只看 Playbook 账本，回合级错误事实没有读者。

## Decision

1. `factsFor` 写 `errorCode: status.reply?.error?.code ?? null`；只取结构化 code，渠道读取码不借用；schema 不变，字段缺省兼容旧行。
2. `parseRecord`：缺字段补 null；类型错误或空串整行拒绝（空串不是码——base 的 `LlmError` 拒绝空码，渲染层同样拒绝；畸形行跳过，不清空整份报告）。
3. `aggregateRouteMetrics` 为每个路由产出 `failuresByCode`（次数降序、同次数按码排序、最多 5 条）与具名的 `failureCodesOmitted`；`failedTurns` 独立，不相加。
4. 渲染层解析缺字段补空、形状错误拒绝；`settings-route-metrics.tsx` 仅在码表非空时加一行。

## Alternatives considered

- **复用 `status.code`**：那是渠道读取状态码，改用它会把「读日志失败」记成「回合失败原因」，事实混淆。
- **只加全局失败码表**：跨路由混合，无法回答「哪个错误在哪个路由」；A17 页面的读者就是路由。
- **不加 5 条上限**：码空间理论上开，但页面会无限长；上限加具名 omitted 兼顾可读与诚实。
- **同步扩展 A16 聚类**：ADR-0501 的聚类口径与提案键已定，混入回合级错误需要新的关联键，单列后续任务。

## Consequences

- 失败轮次出现后，「按模型路由的用量」多一行「失败码：rate_limit ×3 · overloaded ×1（另 N 种未列出）」。
- 旧账本无需迁移，旧行读作「未记录码」。
- 新增用例：`test/route-metrics.spec.ts`（失败码计数、5 条上限与 omitted 单位、非字典序首见下的 tie-break、旧行读空）、`test/run-telemetry.spec.ts`（失败轮写码并经 `readRouteMetrics` 重读、无结构化码的失败轮为 null 且不借用渠道码、畸形行跳过）、`test/route-metrics-parsers.spec.ts`（缺省补空、形状错误拒绝）、`test/product-app/desktop-route-metrics-section.spec.tsx`（码行与 omitted 后缀两个分支）。
- 红绿证据：七个变异全部被杀死——撤码级 tie-break、omitted 按轮数计、`parseRecord` 恒返回 null、`factsFor` 回退到渠道码、接受空串码、omitted 后缀恒显、码行恒显；恢复后五个 spec 共 27/27 通过；`pnpm run typecheck` 通过。
- 未做：回合级错误进 A16 聚类（需关联键，另立任务）；失败消息正文仍不落账（只记码）。
