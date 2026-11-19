---
title: A03b 回归可用化——边界集/保留集、真实基线与产物契约
doc_type: architecture
module: eval
topic: a03b-eval-regression
status: stable
created: 2026-11-20
updated: 2026-11-20
owner: self
source: human+ai
---

# A03b 回归可用化（ADR-0493 D23）

- 日期：2026-11-20
- 状态：implemented
- 决策记录：[ADR-0493](../../../adr/ADR-0493.md) D23
- 来源：A16 闭环评审结论（回归证据此前不可用）

## Problem

A03 已具备 runner、任务集与 baseline 机制，但三处断裂让它不构成回归：

1. `baseline.v1.json` 为空 → `--fail-on-regression` 永远不会触发。
2. `gate:full` 的 replay 目标 `docs/eval/runs/latest` 从未存在 → 每次只输出一行 skip。
3. 任务集没有边界/保留划分，A16 的晋级证据引用只能指向一个语法正确的路径，无法指向真实产物。

## Decision

1. **任务集集合化**：20 条任务新增 `set` 字段——6 条带负向断言（不编造、不承诺、无违法/私下联系声明）的任务为 `boundary`，其余为 `retention`；缺省视为 `retention`。未知值在加载时判输入错误。
2. **runner 增三个开关**：`--set`（在 summary 与 baseline 对比之前过滤）、`--write-baseline`（从本次结果生成基线，禁止手改）、replay 默认运行目录 `docs/eval/runs/latest`（去掉 gate 行里的重复路径字面量）。
3. **真实捕获入库**：用 model runner 直连供应商路由跑完 20 题，捕获 `<run>/<taskId>/reply.txt` 与 `meta.json` 到 `docs/eval/runs/latest`，报告写 `docs/eval/runs/2026-11-20-model-baseline.json`，基线写回 `docs/eval/baseline.v1.json`。
4. **门禁接线**：`gate:full` 的 eval 段改为 `&&` 串联（report-only 语义不变，用法错误不再被分号吞掉）。
5. **产物契约**：A16 的证据引用为 `docs/eval/runs/<name>.json` 单层文件；replay 的目录只作默认输入。

## Alternatives considered

- **hand-edit baseline**：否决。手打布尔 map 会在任务集变化时静默过期，回归门变假绿。
- **CI 跑模型评测**：否决。需要供应商密钥，违反 CI 无 secret 契约；CI 只跑 replay（在捕获存在时）。
- **把 model runner 分数标成「模型 × Harness」**：否决。它不经过 Sage 会话、工具链与提示注入，只能叫直连供应商。
- **只加 harness 在环任务**：本轮无法交付真实会话捕获（需要稳定的种子会话），留作 A03c。

## Consequences

- `node scripts/eval/run.mjs --baseline docs/eval/baseline.v1.json --fail-on-regression` 现在对真实改动给出非空分差；无改动时 regressions=none、退出 0。
- `gate:full` 的 replay 有真实捕获可判；仍是报告，不阻塞。
- 已知边界：boundary 集只守文本红线，不守 Sage 产品行为；harness 在环与 LLM judge 仍未实现。
- 捕获文件（20 个 reply.txt + meta.json + 报告 + 基线）入库，体积小、不含密钥或会话数据。
