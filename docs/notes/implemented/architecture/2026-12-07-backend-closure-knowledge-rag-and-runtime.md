---
title: 全页面后端闭环、知识中心 Hybrid RAG v4 与底座兼容实施记录
doc_type: architecture
module: sage-shell
topic: backend-closure-knowledge-rag-and-runtime
status: stable
created: 2026-12-07
updated: 2026-12-07
owner: self
source: human+ai
---

# 全页面后端闭环、知识中心 Hybrid RAG v4 与底座兼容实施记录

- 决策：[ADR-0633](../../../adr/ADR-0633.md)（accepted，D1–D4）。
- 规格：[后端闭环与知识中心 RAG 规格](../../../specs/2026-12-07-backend-closure-knowledge-rag-and-runtime-spec.md)。
- 票据：[后端闭环与知识中心 RAG 票据](../../../plans/2026-12-07-backend-closure-knowledge-rag-tickets.md)。
- 状态：Phase 0 建档完成后依次推进 Wave A（`BC-01`–`BC-06`）与 Wave B（`BC-07`–`BC-10`），随后归档验证证据并交接 Wave C 实施计划。

## Problem

在 UI/UX 全面改版后，逐页后端审查暴露 6 项运行时断层（收件转草稿 400、工作区子目录死代码、Webhook URL 错误、知识召回 MCP 漏打包且被电商/记忆开关耦合、预会话选库竞态及盲截最后 5 条、Kickoff 未清理），同时知识中心缺少多格式解析、向量 Hybrid RAG 与统一全局正文检索，另有 3 处 ADR 索引/正文状态残留过期描述。

## Decision

按 [ADR-0633](../../../adr/ADR-0633.md) 落地规格、22 张可执行票据（`BC-01`–`BC-22`）及四波次实施：先完成 Phase 0 文档建档与 ADR 状态漂移校准，随后直接实施并测试验收 Wave A 与 Wave B，并在每波次提交中回写票据进度与真实实测结果。

## Alternatives considered

- 仅修改前端报错掩盖后端契约错配：拒绝，会导致收件转草稿、子目录浏览与 Webhook 持续失灵。
- 引入原生 `sqlite-vec` 或 Python 边车解析器：拒绝，破坏纯 arm64 打包签名与 `ADR-0629` 内存预算。

## Consequences

- 仓内建立从审计缺口到 `spec -> tickets -> ADR -> implementation` 的可追踪闭环台账。
- `ADR-0140`、`ADR-0625` 与 `ADR-0630` 的已知状态漂移同步清零。

## Verification

- **Phase 0**：完成规格、票据、ADR-0633、决策 Note 与 3 处 ADR 漂移修正，并实跑 `node scripts/gates/adr-agent-records.mjs --write`（633 篇 ADR 同步校验）与文档链接检查。
- **Wave A & Wave B**：将在代码实施与单测/构建/快速门禁实跑结束后追加逐项真实命令结果。
