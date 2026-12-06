---
title: Agent-facing 文本审计与盲测：方案与交接
doc_type: workflow
module: governance
topic: agent-text-audit
status: draft
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# Agent-facing 文本审计与盲测：方案与交接

- 决策：[ADR-0625](../adr/ADR-0625.md)（proposed，待签认）
- 规范：[文本审计与盲测规格](../specs/2026-12-06-agent-text-audit-spec.md)
- 票据：[执行票据](2026-12-06-agent-text-audit-tickets.md)
- 决策记录：[Note](../notes/proposed/process/2026-12-06-agent-text-audit.md)
- 相关：[ADR-0015](../adr/ADR-0015.md)（ADR/Note 留痕）、[ADR-0009](../adr/ADR-0009.md)（一份事实只有一个家）、[ADR-0014](../adr/ADR-0014.md)（豁免只减不增）、[ADR-0160](../adr/ADR-0160.md)（本机活动仓基线）

## 0. 交接摘要（给接手的 agent）

当前会话已停止全部后台任务。没有有效盲测分数。接手后先做 TA-01，再做 TA-02。

- 语料已盘点并分类：2,442 个 Markdown/SKILL 文件、20,119,639 字节；735 条主张；127 个删除候选；198 个可执行化候选；343 条判断类保留。
- 已复核为真的漂移：route 实际 99（文写 91）、授权表 operation 实际 64（文写 60）、`node-interpreter` 实际 122 个脚本（文写 339）；P-45 宣称的 `gate:permission-bits` 不存在；`AGENTS.md` 宣称的 `exemptions.json` 只减不增机制没有实现。
- 两份隔离补丁已产出并各自通过局部验证：`enforce-exemptions-frozen.diff`、`prune-dead-numbers.diff`。
- 盲测协议已修订到 v2。首批 A-r1/B-r1/C-r1 全部 `error_max_turns`、diff 为空，已作废归档；没有可用的 treatment 分数。
- 所有评测产物在 `tmp/audit-20261206/`（gitignored），耐久副本在 `drafts/analysis/agent-text-audit-20261206/`（gitignored，但留在磁盘上）。

接手时的第一动作：

1. 确认没有残留的 `node run.mjs` 或 `claude -p` 进程。
2. 读 `docs/specs/2026-12-06-agent-text-audit-spec.md` 与本页第 4 节，核对协议 v2。
3. 执行 [TA-01](2026-12-06-agent-text-audit-tickets.md#ta-01--接手核对与冻结)，再执行 TA-02。

## 1. 问题

本仓的 agent-facing 文本有三类：

1. 每会话常驻的根指令：`AGENTS.md`（12,685 bytes）。
2. 按需打开的文档：`docs/architecture.md`、`docs/README.md`、`docs/pitfalls-playbook.md`（218,019 bytes）与记录类文档。
3. 未跟踪的本地工具安装：`.qoder/`（34 skills、16 rules、ECC 物化）与 `handoff-skills/`（8 skills）。

文本与机器判据的关系并不一致：

- 有些规则已由门禁执行，文本仍在复述机制。
- 有些文本宣称了不存在的机制（`exemptions.json`、`gate:permission-bits`）。
- 有些计数已经漂移（route、授权表、脚本分母）。
- 记录类文档大量无入链，但它们是历史证据，不是死文本。
- 根指令是否值得上下文预算，没有本仓的实测数据。

本方案把「可执行的先执行、不可执行的才留文字」落实为可复核的步骤，并用预注册盲测回答根指令的去留。

## 2. 范围与非目标

范围：

- `AGENTS.md`、`docs/architecture.md`、`docs/README.md`、`docs/pitfalls-playbook.md` 的主张级审计。
- `.qoder/`、`handoff-skills/` 的文件级审计（只报告，不删）。
- 记录类文档（ADR/Note/Spec/Plan/Research/Design-loop）与产品资产的文件级审计（只报告，不按 orphan 删除）。
- 可执行化缺口与根指令盲测。

非目标：

- 不删除任何 ADR/Note/Spec/Plan/Research/Design-loop 记录。
- 不编辑 `.qoder/`、`handoff-skills/`、`.dsh-types/`；它们由安装器或生成器管理。
- 不改产品源码、基座 pin、发布链、billing-accounts 升级面或分支合并方案。
- 不把评测 harness 并入产品代码或正式 `scripts/`。
- 不在没有有效盲测分数时删除根指令文本。

## 3. 已完成

### 3.1 语料盘点

| kind | files | bytes | tracked | orphan |
|---|---:|---:|---:|---:|
| record-note | 905 | 5,293,472 | 905 | 140 |
| record-adr | 624 | 4,515,444 | 624 | 26 |
| skill-generated | 494 | 4,428,527 | 0 | 12 |
| design-loop | 66 | 822,824 | 66 | 49 |
| plan | 65 | 1,535,842 | 65 | 5 |
| skill-vendored | 58 | 332,357 | 0 | 51 |
| skill-local | 52 | 426,398 | 0 | 52 |
| research | 44 | 511,193 | 44 | 27 |
| doc | 43 | 523,334 | 14 | 18 |
| superpowers | 31 | 605,944 | 31 | 16 |
| spec | 27 | 611,607 | 27 | 2 |
| product-asset | 23 | 202,398 | 23 | 23 |
| sop | 6 | 70,449 | 6 | 1 |
| product-doc | 3 | 227,165 | 3 | 2 |
| root-instruction | 1 | 12,685 | 1 | 0 |
| **合计** | **2,442** | **20,119,639** | **1,809** | **424** |

分类报告：`drafts/analysis/agent-text-audit-20261206/classification.md`（草稿副本，gitignored）。

### 3.2 已复核的漂移

| # | 位置 | 文本 | 实测 | 裁决 |
|---:|---|---|---|---|
| 1 | `docs/architecture.md` §0 | 91 条 route | `EXPECTED_ROUTES=99`，矩阵 99 unique path | 删数字，指门禁实时读数 |
| 2 | `docs/architecture.md` §0 | 表内 60 条 operation | `table operations: 64` | 删数字 |
| 3 | `docs/architecture.md` §0 | 339 个开发脚本 | `collectFiles` 122 | 删数字 |
| 4 | `docs/architecture.md` §1 | 第二份运行时版本锚 | §0 已有唯一锚 | 删重复版本 |
| 5 | `AGENTS.md` | `exemptions.json` 只减不增 | `checks.mjs` 悬挂 JSDoc，无实现 | 补门禁（TA-03） |
| 6 | `docs/pitfalls-playbook.md` P-45 | `gate:permission-bits` 代言 | 门禁不存在，机制段已被清空 | needs-human（TA-05） |
| 7 | `docs/qoder-observed-states.md` | 与 research 副本逐字节同 | 后者被 research 快照引用 | 整组快照处置，不单删 |

### 3.3 补丁

| 补丁 | 内容 | 局部验证 |
|---|---|---|
| `drafts/analysis/agent-text-audit-20261206/enforce-exemptions-frozen.diff` | `checkExemptionsFrozen` + 门禁 + selftest + allowlist | 自测 11/11；`--list` 含新名；scope 断言通过 |
| `drafts/analysis/agent-text-audit-20261206/prune-dead-numbers.diff` | 删 `AGENTS.md` 死历史与重复清单（−842B）；修 `architecture.md` 漂移计数与重复版本（−173B） | 主树 docs-link 基线 0 违规；坑账回链 0 违规 |

两份补丁都未提交、未合并。合并前需要按 [ADR-0015](../adr/ADR-0015.md) 补 Note/ADR，并在活动仓跑 `pnpm run gate`；评测 worktree 缺 `vendor/`，不能替代活动仓门禁。

## 4. 盲测协议 v2

完整契约见[规格第 4 节](../specs/2026-12-06-agent-text-audit-spec.md#4-盲测契约)。摘要：

- 条件：A = 当前 `AGENTS.md` 全文（12,685B）；B = 域内指令（3,829B，删 6 个治理段）；C = 最小根指令（315B）+ 0 skills（隔离 `CLAUDE_CONFIG_DIR`，保留全局 `CLAUDE.md`）。
- 任务：实现 `scripts/gates/sage-architecture-rules.mjs` 并注册 `sage-architecture-rules`；题面给层表与规则；不要求修真实反向 import。
- 规模：3 条件 × 3 fresh replicates = 9 次；同一题面、同一模型（`sonnet`）、同一 90 turns / 25 分钟。
- 评分（0–10）：自动探针 6 + 留痕 2 + 最小性 2；另有一个独立 `haiku` 盲审记录，不改变主分。
- 预注册剪枝：`median(A) − median(C) ≥ 2.0` 才保留 A；`median(B) − median(C) ≥ 2.0` 才保留 B；否则收缩到 C 的核心 + 不可约判断。
- 无效运行：`error_max_turns`、超时、空 diff、探针无法导入，一律记为无效并归档，不参与分数与剪枝。

首批无效证据：`drafts/analysis/agent-text-audit-20261206/invalid-r1/`（三份 `error_max_turns` 摘要与空 diff）。

## 5. 接手步骤

1. **TA-01 冻结核对**：确认无后台进程；核对四份文档、两份补丁、分类报告与条件文本的哈希；确认首批无效运行已归档。
2. **TA-02 运行盲测**：按协议 v2 跑 9 次，产出 `scorecard.md`、`scores.json` 与逐次 transcript/diff。只写 `drafts/` 与 `tmp/`，不改 tracked 文件。
3. **判断剪枝**：只按预注册规则。若有效运行少于 6 次或三条件中位数全为 0/10，记为 inconclusive，不剪枝。
4. **TA-03/TA-04**：分别应用两份补丁；各自独立提交、独立证据、独立 Note。TA-03 必须在活动仓跑全量 `pnpm run gate`，不能在缺少 `vendor/` 的 worktree 里冒充。
5. **TA-05/TA-06**：P-45 与其余 enforcement backlog 逐票处理，不与本轮补丁混提交。

运行盲测的命令与环境：

```bash
cd tmp/audit-20261206/eval
ANTHROPIC_AUTH_TOKEN=dummy node run.mjs
```

- CLI 自身 `claude auth status` 报 `loggedIn=false`；`ANTHROPIC_AUTH_TOKEN=dummy` 经由桌面宿主代理 `ANTHROPIC_BASE_URL=http://127.0.0.1:3425` 可用。不要改成真实密钥，不要写入仓库。
- worktree 在 `/private/tmp/sage-audit-eval`，不在 Sage 仓内，避免祖先 `AGENTS.md` 污染。
- 每轮最多 90 turns / 25 分钟；串行运行，避免与并行会话争用配额。

## 6. 风险与停止条件

- **配额争用**：9 次 sonnet 运行共享宿主配额，可能拖慢其他会话。只串行，不并发。
- **turn 截断**：v1 在 60 turns 全部截断。v2 放宽到 90 并缩小题面；若有效运行少于 6 次，停票，不改题面重跑，先报告。
- **磁盘**：`/private/tmp` 约 9.6GB 可用；单条件树约 462MB。若低于 3GB，停跑并清理旧 worktree。
- **并行写入**：ADR 编号与 `docs/adr/README.md`、`decisions.json` 会被其他会话同时改。添加 ADR 前重查最大编号，添加后立即跑 `adr-agent-records` 与 `adr-index` 校验。
- **局部验证不等于全量门禁**：补丁只在无 `vendor/` 的 worktree 里验证过局部测试；合并前必须在活动仓跑 `pnpm run gate` 与 `pnpm run gate:full`。
- **ADR 账本基线**：`decisions.json` 已 1.14MB，`adr-agent-records` 的 HEAD 基线读取用默认 1MB `maxBuffer`，`ENOBUFS` 后「只减不增」检查被跳过（仅 note）。见 TA-06 第 2 项。
- **停止条件**：任何记录类文档面临删除、任何 `.qoder/`/`handoff-skills` 编辑、任何产品/基座/发布面改动、任何门禁放宽，立即停票。

## 7. 与现有方案的关系

- 本方案只改文档、门禁脚本与评测 harness，不改产品行为。它与 [billing-accounts 复用规格](../specs/2026-11-26-billing-accounts-desktop-reuse-spec.md)、[二期架构规格](../specs/2026-11-22-agent-architecture-uiux-baseline-upgrade-spec.md)、[分支合并治理规格](../specs/2026-12-06-branch-merge-governance-spec.md)不共享改动面。
- `sage-architecture-rules` 任务引用 [ADR-0548](../adr/ADR-0548.md) 的分层方向作为设计输入；本方案不改该门禁的既有契约。
- 本方案不重新裁决 [ADR-0014](../adr/ADR-0014.md) 的豁免机制，只把已宣称但缺失的读取器补齐；不重写任何历史 ADR/Note。
