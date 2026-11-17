---
title: A03——Agent 评测基座：任务集、规则判定与基线回归
doc_type: architecture
module: sage-shell
topic: eval-harness
status: stable
created: 2026-11-17
updated: 2026-11-17
owner: self
source: human+ai
---

# A03：Agent 评测基座：任务集、规则判定与基线回归（ADR-0493 D14）

- 日期：2026-11-17
- 状态：implemented（首版；harness 在环为后续）
- 决策记录：[ADR-0493](../../../adr/ADR-0493.md)
- 票据：[Agent 模块缺口票据](../../../plans/2026-11-17-agent-module-gap-tickets.md) A03

## Problem

仓库只有契约与 UI 探针（273 个 spec），没有任何输出评测：无任务集、无评分器、无 baseline，无法回答「同一条提示词改动前后是否变差」。run-monitor 也只有读数，不能参与质量回归。

## Decision

1. **任务集**：新增 `docs/eval/tasks.v1.json`，20 个真实经营任务（市场评估、Listing、PPC、补货、退货、合规、供应商、客服、VOC 等）。每个任务带 `checks`（`contains` / `notContains` / `regex` / `minChars` / `maxChars`）与 `judge.rubric`（只记录，不执行）。
2. **运行器**：新增 `scripts/eval/run.mjs`，两种 runner：
   - `replay`：对已捕获目录 `<run>/<taskId>/reply.txt`（可选 `meta.json`）逐任务判定，CI 安全、无网络、无密钥。
   - `model`：按 `docs/eval/route.example.json` 的 OpenAI 兼容路由逐任务调用；密钥只从 `apiKeyEnv` 环境变量读，不落仓库；支持 `--capture-dir` 落成 replay 可用的运行目录。
3. **判定与报告**：规则优先，每个失败带自身 check；输出 `sage.eval.v1` JSON（每任务 passed/failures/tokens/latencyMs/replyChars + summary）。`--baseline` 对比 `sage.eval.baseline.v1`，只报回归与改善；`--fail-on-regression` 才以 1 退出（默认报告不阻塞）。
4. **门禁接入（非阻塞）**：`gate:full` 先跑 `--report-only --run docs/eval/runs/latest`，再跑原 full gate。无捕获运行时输出一行 skip，不伪造分数，也不改门禁内核。
5. **单测**：`scripts/eval/run.test.mjs` 覆盖规则判定、缺失回复、基线回归与 `--report-only`、缺密钥拒绝。

## Alternatives considered

- **直接把评测做成阻塞门禁**：否决。首版没有稳定任务集与已捕获基线，阻塞只会制造假红。
- **引入第三方 eval 框架**：否决。当前判据是文本与结构断言，标准库足够；框架会在没有 judge 的情况下增加抽象。
- **只做 model runner**：否决。CI 不能依赖外网与密钥；replay 才是可复现的那一半。

## Consequences

- 一条命令即可得到每任务通过率、tokens 与失败原因；同一任务集在两次运行间可出分差。
- **诚实边界**：`model` runner 不经过 Sage 会话与工具链，不能代表「模型 × Harness」组合；harness 在环（真机回合 + 产物断言）与 LLM judge 是 A03 的后续增量。
- 20 个任务的断言是必要条件不是充分条件；`judge.rubric` 尚未执行。
- `docs/eval/runs/` 只存捕获输出，不存密钥或完整会话。
