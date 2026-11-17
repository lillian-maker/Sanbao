---
title: A04——反馈与遥测单出口：本机保存策略与回执披露
doc_type: architecture
module: sage-shell
topic: feedback-telemetry-policy
status: stable
created: 2026-11-17
updated: 2026-11-17
owner: self
source: human+ai
---

# A04：反馈与遥测单出口：本机保存策略与回执披露（ADR-0493 D15）

- 日期：2026-11-17
- 状态：implemented（采用 B 方案：保持遥测关闭并显式披露）
- 决策记录：[ADR-0493](../../../adr/ADR-0493.md)
- 票据：[Agent 模块缺口票据](../../../plans/2026-11-17-agent-module-gap-tickets.md) A04

## Problem

`feedback.submit` 只写本机文件（`feedback.ts`），而 host 侧 session telemetry 以 `FEEDBACK_ONLY` 挂载、Sage 从未发出 `feedback/record`。回执只写「已提交/结果未知」，用户无法判断内容是否离开本机；票据要求二选一并写清，验收要求回执能显示 `policy=disabled` 或已释放。

## Decision

采用 **B：明确保持遥测关闭，并在回执中披露策略**。

1. `FeedbackTelemetryPolicy = 'local-only'`；`accepted` / `unknown` 回执新增可选 `policy` 字段，新回执一律写 `local-only`。旧回执无该字段，**不得**被读成已外发（类型注释写明）。
2. UI 在四类反馈提交结果中写明「仅保存在本机，遥测未启用」（知识中心问题反馈、回复评价、回复反馈、结果未知）。
3. 不改 host 的 `FEEDBACK_ONLY` 挂载：它在 `seed/node_modules` 的发布包内，属于上游 patch；Sage 侧确认无生产者即可，删除会被下次安装还原。以此事实写入本文档，避免下一位读者误以为挂载等于已启用。
4. 单测把回执的 `policy` 钉为 `local-only`，并保留既有「载荷只含用户文本 + 结构化诊断」的键集合断言。

## Alternatives considered

- **A：让 `feedback.submit` 同时调用 host feedback 端点**：否决。当前没有已批准的远端 sink，也没有用户同意条款；打开会新增一条数据外流路径，超出本票授权范围。
- **删除 host 侧 `FEEDBACK_ONLY` 挂载**：否决。挂载位于发布包 node_modules，改动不可持续且会漂移上游；诚实的做法是声明 Sage 没有生产者。
- **只在文档里写策略、不改回执**：否决。验收要求回执可读，文档不能让用户看到自己的反馈去了哪里。

## Consequences

- 用户提交反馈后能直接看到「仅保存在本机，遥测未启用」；回执可被 `verify` 原样读回。
- 遥测链保持关闭；若未来要开启，需新 ADR 明确 sink、同意与数据范围，再改 `policy`。
- 旧回执（A04 之前）没有 `policy`，UI 不据此断言任何外发事实。
