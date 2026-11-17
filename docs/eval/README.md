---
title: Sage Agent 评测基座使用说明
doc_type: workflow
module: sage-shell
topic: eval-harness
status: draft
created: 2026-11-17
updated: 2026-11-17
owner: self
source: human+ai
---

# Sage Agent 评测基座

- 任务清单：`docs/eval/tasks.v1.json`（20 个真实经营任务，机器断言为主）
- 运行器：`scripts/eval/run.mjs`
- 判定：`contains` / `notContains` / `regex` / `minChars` / `maxChars`。`judge.rubric` 只记录判据，本 runner 不调用 LLM 评判。

## 两种 runner

1. **replay（默认，CI 安全）**：对已捕获的运行目录逐任务判定。
   目录布局：`<runDir>/<taskId>/reply.txt`，可选 `meta.json`：`{ "tokens": { "uncachedInputTokens": 1, "outputTokens": 2 }, "latencyMs": 1234 }`。
2. **model**：按 `--route` 指定的 OpenAI 兼容路由跑任务（当前只评提示词与模型；harness 在环留待 A03b）。
   路由文件示例见 `route.example.json`；API key 只从环境变量读取（`apiKeyEnv` 指定变量名），不落仓库。

## 命令

```bash
pnpm run eval -- --runner replay --run /path/to/captured-run
pnpm run eval -- --runner model --route docs/eval/route.example.json --capture-dir tmp/outputs/eval-run
pnpm run eval -- --runner replay --run <dir> --baseline docs/eval/baseline.v1.json --fail-on-regression
```

- 结果 JSON：`--out <file>`（缺省 `tmp/outputs/eval-latest.json`）。
- `--report-only`：任何结果都退出 0（`gate:full` 的非阻塞报告用它）。
- 基线格式：`{ "schema": "sage.eval.baseline.v1", "tasks": { "<id>": true } }`；回归 = 基线通过、本次失败。

## 诚实边界

- 当前 `model` runner 不经过 Sage 的会话与工具链，不能代表「模型 × Harness」组合；harness 在环（真机回合 + 产物断言）是下一步。
- 20 个任务的断言是必需条件，不是充分条件；LLM judge 尚未启用。
