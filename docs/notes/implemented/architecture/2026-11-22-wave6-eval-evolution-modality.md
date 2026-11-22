---
title: Wave 6 在环评测与 Pass^k、四载体最小 Diff 验签进化及模态感知模型路由记录
doc_type: architecture
module: sage-shell
topic: wave6-eval-evolution-modality
status: stable
created: 2026-11-22
updated: 2026-11-22
owner: self
source: human+ai
---

# Wave 6 在环评测与 Pass^k、四载体最小 Diff 验签进化及模态感知模型路由

- 日期：2026-11-22
- 对应 ADR：[ADR-0524](../../../adr/ADR-0524.md)
- 关联规格与票据：[架构规格](../../../specs/2026-11-22-agent-architecture-uiux-baseline-upgrade-spec.md)、[执行票据 A24/A25/A27](../../../plans/2026-11-22-agent-architecture-uiux-execution-tickets.md)

## Problem

在完成前五波次产品壳、工具扩展、知识检索与多专家编排闭环后，AI Agent 的「度量—进化—选路」三项高阶内核仍存在收官缺口：

1. **评测跑器脱离真实 Harness 上下文与算子，缺少 `judge.rubric` 与 `Pass^k` 一致性指标（A24）**：`scripts/eval/run.mjs` 仅支持静态文件回放与裸模型直连，未经过 `resolveEffectiveContext` 与跨境确定性算子；任务中的 `judge.rubric` 未执行；单次采样无法刻画多轮稳定性 `Pass^k`、P95 时延与预估美元成本，且报告无防篡改摘要。
2. **持续进化仅采集 Playbook 报错、仅能写纯文本记忆且无防篡改尺子守卫（A25）**：会话报错、工具授权被拒、点踩与用户重编辑未纳入聚类；提案无法区分四类目标载体（记忆、工作区规则、`SKILL.md`、模型路由）与最小统一 Diff；缺少阻止提案触碰 `scripts/eval/` 或 `scripts/gates/` 的只读防作弊守卫。
3. **模型选路不感知图像模态，且缺少脱敏轨迹 JSONL 蒸馏导出（A27）**：用户携带图片发送消息时，若首选模型为纯文本模型不会自动提权回退链中的视觉模型，也不会对纯文本链给出预警；缺少剔除失败轮次并擦除本机路径、密钥、邮箱与手机号的蒸馏样本导出器。

## Decision

1. **A24 `--runner harness` 在环评测、`judge.rubric`、`Pass^k` 与报告签名**：`scripts/eval/run.mjs` 新增 `--runner harness` 与 `--trials <k>`，在隔离目录中真实调用 `resolveEffectiveContext` 与跨境确定性算子；实现 `evaluateJudgeRubric` 加权评分与最低分门禁、计算 `Pass^k`、平均/P95 时延与美元成本估算，并为每份 `sage.eval.v1` 报告生成 `sha256` `reportDigest`。
2. **A25 多源摩擦聚类、四载体最小 Diff 提案与只读尺子验签门禁**：`evolution-clusters.ts` 新增 `clusterMultiSourceEvolutionSignals` 归并五类摩擦信号并推荐对应进化载体（`memory | workspace-rule | skill-md | model-routing`）；新增 `evolution-verifier.ts` 强制拦截任何触碰 `scripts/eval/`、`scripts/gates/`、`test/`、`exemptions.json` 的提案（`verifier-immutable-target`），并对回归报告执行 SHA-256 摘要复算与零回退校验。
3. **A27 模态感知模型选路与脱敏轨迹 JSONL 导出**：`model-routing.ts` 新增 `resolveModalityAwareRoute`，当检测到图像附件时自动将选路链中首个多模态模型提至首位，全链均无视觉能力时返回明确预警；新增 `trajectory-export.ts` 仅筛选已完成/已验收高质量会话，脱敏机器路径、API 密钥、邮箱与手机号后输出 `sage.trajectory.distill.v1` JSONL。

## Alternatives considered

- **允许进化提案自动修改评测任务或放宽门禁阈值以达成「自愈」**：否决。违反 `any2skill` 第 08 章「只读裁判铁律」（Goodhart 定律防线）；评测器与门禁目录必须硬编码为不可变禁区。
- **图像附件存在但无视觉模型时直接阻断禁止发送文本**：否决。部分场景用户仅需处理伴随文本或调用 OCR 工具，返回明确 `visionWarning` 提示比硬阻断更符合渐进降级体验。

## Consequences

- 正面：二期全部业务与 Agent 内核票据（Wave 1–6：`S01`–`S05`、`A18`–`A27`、`F01`–`F08`）全部落盘闭环，评测、进化与模型路由具备可复验防作弊契约。
- 边界：当前运行基座严格保持在 `0.2.1-rc.5`（遵守 `ADR-0006` 观察窗红线，仅剩观察窗满后的 Wave 7 `B01`–`B03` 独立基座升级波次）。
