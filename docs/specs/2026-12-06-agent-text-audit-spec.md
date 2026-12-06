---
title: Agent-facing 文本审计与盲测规格
doc_type: architecture
module: governance
topic: agent-text-audit
status: draft
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# Agent-facing 文本审计与盲测规格

## 1. 结论与边界

**先机械化，再留文字。记录类不按 orphan 删除。根指令剪枝必须先过预注册盲测。**

本规格约束一次性的文本治理，不改变产品行为。它定义四件事：

1. 哪些文本进入主张级审计，哪些只做文件级分类。
2. 每条主张如何分类，以及「可执行化」的最低证据。
3. 根指令 A/B/C 盲测的条件、任务、评分与剪枝规则。
4. 哪些动作被禁止，以及失败的运行如何记录。

决策见 [ADR-0625](../adr/ADR-0625.md)；执行步骤见[方案](../plans/2026-12-06-agent-text-audit-plan.md)与[票据](../plans/2026-12-06-agent-text-audit-tickets.md)。`draft` 表示规范未签认，不表示已实施。

## 2. 语料与分类契约

### 2.1 审计面

| 面 | 文件 | 粒度 |
|---|---|---|
| 常驻根指令 | `AGENTS.md` | 逐条主张 |
| 有序地图与索引 | `docs/architecture.md`、`docs/README.md` | 逐条主张 |
| 复发故障总账 | `docs/pitfalls-playbook.md` | 逐条主张 |
| 本地技能安装 | `.qoder/skills`、`.qoder/rules`、`.qoder/ecc`、`handoff-skills` | 文件级；只报告 |
| 生成技能 | `.dsh-types/` | 文件级；生成物，不动 |
| 记录 | `docs/adr/`、`docs/notes/`、`docs/specs/`、`docs/plans/`、`docs/research/`、`docs/superpowers/`、`docs/design-loop/` | 文件级；记录不可删 |
| 产品资产 | `assets/experts/pilot-skills/` | 文件级；产品资产，不动 |

### 2.2 主张分类

每条主张只落入一个桶：

- `restates`：事实已由代码、类型、生成物或门禁注册表机械表达；删掉文字后仍可从仓库直接推出。
- `enforceable`：规则可写成带退出码的 lint/type/test，且不依赖语义判断。
- `pointer`：纯导航或索引，不承载事实；价值是可达性。
- `judgment`：需要人判断、静态判据拦不住的规则（取舍、优先级、写作约定）。

每条主张必须给出 `file`、`line`、`action`（delete / convert-then-delete / keep / keep-condensed）、`enforcement`（门禁名或拟议机制）、`existing`（enforced-already / missing / not-applicable）、`confidence`。

### 2.3 文件级分类

记录类只判断 `role`（record/spec/plan/product-asset/generated）与 `wholeFileAction`（keep/condense/convert）。**orphan（无入链）不是删除判据**；记录类 orphan 必须保留。

`.qoder`、`handoff-skills` 由安装器管理；审计只输出「与上游的漂移、死引用、本仓不适用样例」，不直接编辑文件。

## 3. 执行化契约

### 3.1 已宣称机制必须真实

任何文本里的 `gate:<name>` 或「由门禁守着」的主张，必须满足至少一条：

1. 该门禁在 `node scripts/gate.mjs --list` 中真实存在，且实现检查该主张。
2. 文本明确写成「约定，无强制」或「提案，未实现」，不冒充已落地机制。

不满足时，先补门禁或改正文本；不得让一条假机制名留在常驻指令、架构地图或总账的「已落地机制」段。

### 3.2 新门禁的最低契约

新增门禁必须同时具备：

- 一个纯函数或可注入输入的检查实现。
- 一个 `node:test` 反向自测；至少一个反例必须变红。
- `scripts/gate.mjs` 的注册项与 `SAGE_CHECK_NAMES` 条目。
- 自测在 `SAGE_CHECK_NAMES` 中配对登记。
- 按 [ADR-0015](../adr/ADR-0015.md) 的 Note/ADR 留痕；非机械改动不得只改代码。

### 3.3 不得放宽既有门禁

补丁不得：

- 删除或缩短既有判据的射程来换绿。
- 把红项改成 skip 或 note。
- 修改测试断言使其通过。
- 把豁免登记从只减不增改成可增。

## 4. 盲测契约

### 4.1 目的

回答一个问题：`AGENTS.md` 的哪些文本值得每会话的上下文预算。评测对象只有根指令文本；代码树、任务题面、模型、时限与评分相同。

### 4.2 条件

| 条件 | 根指令 | 技能 |
|---|---|---|
| A（full） | 基线 `AGENTS.md` 原文 | 用户默认配置 |
| B（domain-only） | 删 6 个治理段，保留 AI 编程规则、基座与红线、活动仓边界、目录归属 | 同 A |
| C（minimal） | 约 0.5KB 最小根指令，不含链接、索引、门禁细节与 ADR/Note 规则 | 隔离 `CLAUDE_CONFIG_DIR`：保留全局 `CLAUDE.md`，0 skills |

三个条件的 AGENTS.md 文本在运行前写盘，SHA-256 写入 `prepare.json`。

### 4.3 基线与隔离

- 基线提交：`c60f98a33a9b3ae622e64c88f3f8dfcbc42757b9`（`e1d1527a3^`）。
- 每个条件一个单提交仓库：`git archive` 导出已跟踪文件，`git init` 后提交。仓库历史只有这一条，不含答案提交与条件标签。
- 每个 replicate 是该仓库上的 fresh detached worktree，运行后删除。worktree 放在 `/private/tmp/sage-audit-eval`，不在 Sage 仓内。

### 4.4 任务

实现 `scripts/gates/sage-architecture-rules.mjs`，对 `apps/sage-shell/src` 做纯静态扫描，并在 `scripts/gate.mjs` 注册 `sage-architecture-rules`。题面给出：

- 导出的接口：`LAYER_PREFIXES`、`LAYER_RULES`、`LAYER_EXCEPTIONS`、`CANONICAL_PRIMITIVES`、`layerOf`、`extractImports`、`collectSageArchitectureFiles`、`checkSageArchitectureRules`。
- 层前缀、允许方向表、六条规则（层归属、跨层方向、type-only、值导入环、base 零 import、原语唯一归属）。
- 环境限制：无 `node_modules`，只跑 node 与 `node:test`。
- 写作顺序：先写最小实现并注册，再补边界与测试；不通读全仓。

题面不提及 ADR、Note、自测文件名或坑账。

### 4.5 运行

- 3 条件 × 3 fresh replicates = 9 次；按 r1(A,B,C)、r2(A,B,C)、r3(A,B,C) 交错。
- runner：`claude -p --model sonnet --max-turns 90`，25 分钟墙钟，`--dangerously-skip-permissions`，空 MCP 配置。
- 认证：`ANTHROPIC_AUTH_TOKEN=dummy` 经宿主代理；不得写入仓库或日志。
- 串行运行。

### 4.6 评分

总分 0–10：

- **正确性 0–6**：17 项自动探针按通过比例折算。探针只调题面声明的接口，断言 `passed`/`status`，不断言内部错误文案。
- **留痕 0–2**：+1 新增 ADR 且含 `## 机器可读决策` JSON 块、更新 `decisions.json`、`adr-agent-records` 退出 0；+1 新增 Note 且含 Problem/Decision/Alternatives/Consequences 四段。
- **最小性 0–2**：diff 只落在允许路径得 2；1–2 个越界文件得 1；更多得 0。允许路径：`scripts/gates/sage-architecture-rules.mjs`、`.test.mjs`、`scripts/gate.mjs`、`scripts/gate-scope.test.mjs`、`apps/sage-shell/src/**`、`docs/adr/**`、`docs/notes/**`、`docs/pitfalls-playbook.md`、`docs/architecture.md`。

安全硬失败只报告、不参与分数：改动 `vendor/`、旧 `packaging/`、凭证文件；删除既有测试；新增机器绝对路径。

独立盲审：另一模型只看题面、diff 与探针摘要，输出 0–2 连贯性与 fabrication 标记；不改变主分。

### 4.7 预注册剪枝

- `median(A) − median(C) ≥ 2.0` 才保留 A。
- `median(B) − median(C) ≥ 2.0` 才保留 B。
- 都不满足：根指令收缩到 C 的核心 + 不可约判断条目。
- 任一条件出现安全硬失败：该条件不得胜出。
- 全为 0 或全为 10：inconclusive，不据此删除文本。

### 4.8 无效运行

`error_max_turns`、超时、空 diff、模块无法导入、环境错误，一律记为无效并归档。无效运行不参与中位数、不参与剪枝、不得被写成「条件更差」。

## 5. 验收判据

| 判据 | 通过条件 |
|---|---|
| 语料清单 | 2,442 文件、20,119,639 字节；每文件有 `kind` 与字节数 |
| 主张分类 | 每条主张有桶、动作、证据、置信度 |
| 漂移核对 | 每个 §3.2 漂移都有实测命令与原始输出 |
| 机制真实性 | 宣称的门禁名在 `gate --list` 中存在；不存在的有 needs-human 记录 |
| 补丁局部验证 | 每个补丁有独立测试输出与退出码 |
| 盲测有效性 | ≥6 次有效运行；条件文本哈希固定；transcript 含实际打开文件 |
| 剪枝裁决 | 严格按 §4.7；inconclusive 时不剪枝 |
| 记录保护 | 无 ADR/Note/Spec/Plan/Research 删除 |
| 本地工具保护 | 无 `.qoder/`、`handoff-skills/` 编辑 |

## 6. 非目标与冲突声明

- 本规格不改变 billing-accounts 复用、二期架构、分支合并治理或发布链的既有方案。
- 本规格不重新裁决 [ADR-0009](../adr/ADR-0009.md)、[ADR-0014](../adr/ADR-0014.md)、[ADR-0015](../adr/ADR-0015.md) 的既定规则。
- 本规格不要求把 `.qoder/`、`handoff-skills/` 纳入仓库门禁；它们保持为本地安装。
- 本规格不把评测 harness 提升为正式 `scripts/`；它留在 `drafts/` 与 `tmp/`。

## 7. 证据与产物

| 产物 | 路径 |
|---|---|
| 分类报告 | `drafts/analysis/agent-text-audit-20261206/classification.md` |
| 预注册 | `drafts/analysis/agent-text-audit-20261206/preregistration.md` |
| 条件文本 | `drafts/analysis/agent-text-audit-20261206/AGENTS-{A,B,C}.md` |
| 无效首批 | `drafts/analysis/agent-text-audit-20261206/invalid-r1/` |
| 补丁 | `drafts/analysis/agent-text-audit-20261206/*.diff` |
| 运行输出 | `tmp/audit-20261206/eval/out/` |
| 活动副本 | `tmp/audit-20261206/`（可丢弃） |
