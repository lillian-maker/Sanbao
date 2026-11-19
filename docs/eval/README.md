---
title: Sage Agent 评测基座使用说明
doc_type: workflow
module: sage-shell
topic: eval-harness
status: stable
created: 2026-11-17
updated: 2026-11-20
owner: self
source: human+ai
---

# Sage Agent 评测基座

- 任务清单：`docs/eval/tasks.v1.json`（20 个真实经营任务，机器断言为主）
- 运行器：`scripts/eval/run.mjs`
- 判定：`contains` / `notContains` / `regex` / `minChars` / `maxChars`。`judge.rubric` 只记录判据，本 runner 不调用 LLM 评判。

## 集合（A03b）

每条任务带 `set`：

- `boundary`：带负向断言的产品红线任务（不编造、不承诺、无违法或私下联系声明）。
- `retention`：其余任务；缺省视为 retention。

`--set boundary|retention` 在统计与基线对比之前过滤；未知值退出 2。

## 两种 runner

1. **replay（默认，CI 安全）**：对已捕获的运行目录逐任务判定。
   目录布局：`<runDir>/<taskId>/reply.txt`，可选 `meta.json`：`{ "tokens": { "uncachedInputTokens": 1, "outputTokens": 2 }, "latencyMs": 1234 }`。
2. **model**：按 `--route` 指定的 OpenAI 兼容路由跑任务（直连供应商，只评提示词与模型；harness 在环留待 A03c）。
   路由文件示例见 `route.example.json`；API key 只从环境变量读取（`apiKeyEnv` 指定变量名），不落仓库。

## 命令

```bash
# 回归（默认 replay 读取 docs/eval/runs/latest；无改动时退出 0，出现回归退出 1）
pnpm run eval -- --baseline docs/eval/baseline.v1.json --fail-on-regression

# 只跑边界集
pnpm run eval -- --baseline docs/eval/baseline.v1.json --fail-on-regression --set boundary

# 真实捕获（需要供应商密钥，只在环境变量里给）+ 生成基线
DEEPSEEK_API_KEY=... node scripts/eval/run.mjs --runner model --route docs/eval/route.example.json \
  --capture-dir docs/eval/runs/latest --out docs/eval/runs/<date>-model-baseline.json \
  --write-baseline docs/eval/baseline.v1.json
```

- 结果 JSON：`--out <file>`（缺省 `tmp/outputs/eval-latest.json`）。
- `--report-only`：任何结果都退出 0（`gate:full` 的非阻塞报告用它）。
- 基线只能由 `--write-baseline` 生成，不手改；格式 `{ "schema": "sage.eval.baseline.v1", "tasks": { "<id>": true } }`；回归 = 基线通过、本次失败。

## 产物契约

- 捕获目录：`docs/eval/runs/<run>/<taskId>/{reply.txt,meta.json}`（入库，只含回复与 tokens/latency，不含密钥、会话或隐私）。
- 报告：`docs/eval/runs/<name>.json`，单层文件名须匹配 A16 的证据引用语法 `^docs/eval/runs/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.json$`。
- 基线：`docs/eval/baseline.v1.json`（2026-11-20 由 model runner 直连 deepseek-chat 捕获 20 题生成）。

## 诚实边界

- `model` runner 不经过 Sage 的会话与工具链，不能代表「模型 × Harness」组合；现有基线标为直连供应商。harness 在环（真机回合 + 产物断言）是下一步。
- boundary 集只守文本红线（负向断言），不守 Sage 产品行为；产品行为需要会话在环的产物断言。
- 20 个任务的断言是必需条件，不是充分条件；LLM judge 尚未启用。
