---
title: Agent-facing 文本审计与盲测决策记录
doc_type: workflow
module: governance
topic: agent-text-audit
status: review
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# Agent-facing 文本审计与盲测决策记录

- 决策：[ADR-0625](../../../adr/ADR-0625.md)（proposed，待签认）。
- 规范：[文本审计与盲测规格](../../../specs/2026-12-06-agent-text-audit-spec.md)。
- 票据：[执行票据](../../../plans/2026-12-06-agent-text-audit-tickets.md)。
- 方案：[方案与交接](../../../plans/2026-12-06-agent-text-audit-plan.md)。

## Problem

本仓的 agent-facing 文本混有已落地机制、已漂移计数、已宣称但不存在的机制，以及大量历史记录。2026-12-06 的只读盘点给出 2,442 个 Markdown/SKILL 文件、20,119,639 字节；其中 424 个无入链，但大部分是 ADR、Note、research 与 design-loop 快照。

四个具体读数决定了本决策：

- `AGENTS.md` 宣称 `scripts/gates/exemptions.json` 只减不增、到期即拒绝。`checks.mjs` 只有一段没有实现的 JSDoc，文件是 `[]`，没有消费者。
- P-45 宣称 `gate:permission-bits` 代言，`node scripts/gate.mjs --list` 没有该名称；P-45 的「已落地机制」段也已被清空。
- `docs/architecture.md` 的 route、授权表与脚本计数分别漂移为 91→99、60→64、339→122。
- 首次 A/B/C 盲测三次全部 `error_max_turns`、空 diff；没有可用的根指令价值读数。

不处置的后果：假机制继续被引用，漂移数字继续复制，历史记录会因 orphan 被误删，根指令继续无证据地占用上下文。

## Decision

采用 [ADR-0625](../../../adr/ADR-0625.md) 的六条决策：

- 文本主张四分类；`restates` 删除、`enforceable` 先机械化再删散文。
- 宣称的 `gate:<name>` 必须真实存在；否则补门禁或改成「约定/提案」。
- ADR/Note/Spec/Plan/Research/Design-loop 与产品资产不按 orphan 删除；`.qoder/`、`handoff-skills/`、`.dsh-types/` 由安装器或生成器管理。
- `AGENTS.md` 剪枝必须先过预注册 A/B/C 盲测；`median` 差至少 2.0 才保留较大文本集。
- 无效运行不进入分数；截断运行不得写成「条件更差」。
- 新门禁逐项开票，必须带纯函数、反向自测、allowlist 配对与 Note/ADR 留痕。

执行边界见[票据](../../../plans/2026-12-06-agent-text-audit-tickets.md)：TA-02 运行盲测，TA-03/TA-04 分别应用 exemptions 门禁与死数字剪枝补丁，TA-05 裁决 P-45，TA-06 逐项处理余下 enforcement backlog。

## Alternatives considered

- **按 orphan 直接清理无入链文件**：拒绝。历史证据不可重建；与 ADR-0015/0122 的留痕规则冲突。
- **先删 `AGENTS.md` 长文再验证**：拒绝。没有本仓读数，等于把假设当结论。
- **保留散文里的假机制名，只加说明**：拒绝。P-03 的形态，会让读的人以为已被拦住。
- **把 `.qoder/`、`handoff-skills/` 纳入仓库门禁并删除漂移副本**：拒绝。它们未被跟踪，由安装器物化；编辑会被覆盖。
- **用首批 60-turn 运行作为剪枝证据**：拒绝。三次运行均在 `error_max_turns` 截断，零写操作、空 diff。
- **一次提交重构所有门禁**：拒绝。验证面不可控；按票据逐项开票。

## Consequences

- 新增 ADR-0625、规格、票据、方案与本 Note；两份隔离补丁尚未合并。
- `AGENTS.md` 的 `exemptions` 规则将由 `exemptions-frozen` 门禁补齐；P-45 进入 needs-human。
- 记录类、产品资产与本地工具安装获得「不删」边界；orphan 只作观察。
- 盲测完成前，`AGENTS.md` 文本删除没有本决策授权。
- ADR-0625 为 proposed；签认前不产生执行授权。

### 交接状态（2026-12-06）

- 当前会话已停止全部后台任务。首批 A-r1/B-r1/C-r1 无效，证据在 `drafts/analysis/agent-text-audit-20261206/invalid-r1/`。
- 协议 v2 已写入预注册：90 turns / 25 分钟；题面删除「修真实反向 import」要求；条件文本哈希固定。
- 接手顺序：TA-01 → TA-02；TA-03/TA-04 需用户批准合并；TA-05 需用户裁决。
- 运行环境：`ANTHROPIC_AUTH_TOKEN=dummy` 经宿主代理；CLI 自身报 `loggedIn=false`，不要改用真实密钥。
