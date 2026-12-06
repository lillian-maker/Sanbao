---
title: Agent-facing 文本审计执行票据
doc_type: workflow
module: governance
topic: agent-text-audit
status: draft
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# Agent-facing 文本审计执行票据

- 决策：[ADR-0625](../adr/ADR-0625.md)；规范：[审计与盲测规格](../specs/2026-12-06-agent-text-audit-spec.md)；方案与交接：[方案](2026-12-06-agent-text-audit-plan.md)。
- 当前状态：TA-01/TA-02 未执行；首批盲测无效；两份补丁未合并；P-45 待裁决。
- 本文件只授权票据范围内的工作。每票一个结果；不把多票合并成一个提交。

## 0. 每票通用合同

1. **状态**：`pending` 未实施；`blocked` 缺具名前置；`decision-blocked` 需用户裁决；`awaiting-signoff` 已复核未签认。`draft` 是文档状态，不是实施状态。
2. **允许文件**：每票只改「允许」列出的路径。新增文件先在票内登记。不得用目录通配符扩大授权。
3. **证据**：Red 先跑，Green 后跑。证据含命令、退出码、分母、跳过项。未跑就写「未运行」。
4. **门禁**：不得删除判据、缩短射程、把红改 skip、修改断言换绿、放宽豁免。新增门禁必须有反向自测与 allowlist。
5. **留痕**：非机械改动按 [ADR-0015](../adr/ADR-0015.md) 附 Note；新增 ADR 必须有 `## 机器可读决策` 块，并重新生成 `docs/adr/decisions.json`。
6. **只减不增**：豁免、基线、自测配对不得增加。
7. **单 writer**：`AGENTS.md`、`docs/architecture.md`、`scripts/gate.mjs`、`docs/adr/README.md`、`docs/adr/decisions.json` 是共享锁点。同一时刻只允许一个票修改。
8. **停止**：发现需要改记录类文档、改 `.qoder/`/`handoff-skills/`、改产品/基座/发布面、或放宽门禁时，停票并报告。
9. **回退**：代码/文档票还原本票 diff；不清理用户数据；不删历史。

## TA-01 · 接手核对与冻结

- **仓／状态／依赖**：Sage；pending；无。
- **允许**：只读；只在 `drafts/analysis/agent-text-audit-20261206/` 写核对记录。
- **任务**：
  1. 确认无 `node run.mjs`、`claude -p`、`git worktree` 残留进程。
  2. 核对四份文档（方案、规格、票据、ADR）存在且链接可达。
  3. 核对条件文本哈希与 `prepare.json` 一致：A `4d484184…`、B `c8c1b8af…`、C `33477ee2…`。
  4. 核对两份补丁与分类报告存在；确认 `invalid-r1/` 含三份 `error_max_turns` 摘要与空 diff。
  5. 记录当前 ADR 最大编号与 `docs/adr/README.md` 索引状态。
- **Red → Green**：缺任一产物、哈希不符、后台进程仍在、ADR 编号已冲突，均判红；全部一致后绿。
- **停止／回退**：发现共享工作树被本任务之外的改动污染时停；不清理、不 reset、不归属。

## TA-02 · 运行盲测协议 v2

- **仓／状态／依赖**：Sage；pending；TA-01。
- **允许**：`drafts/analysis/agent-text-audit-20261206/**`、`tmp/audit-20261206/**`。不改任何 tracked 文件。
- **任务**：
  1. 按[规格 §4](../specs/2026-12-06-agent-text-audit-spec.md#4-盲测契约)运行 9 次：A/B/C × 3 replicates，串行。
  2. 每次保存 transcript（stream-json）、diff、探针结果、退出码；无效运行单独归档。
  3. 生成 `scorecard.md` 与 `scores.json`：逐次分数、条件中位数、探针明细、judge 记录、打开审计（实际打开的 docs 文件）。
  4. 严格按预注册规则给剪枝裁决；有效运行少于 6 次或全为 0/10 时写 inconclusive，不剪枝。
- **Red → Green**：任何分数来自无效运行、任何条件少于 3 次、任何 tracked 文件被改，均判红；9 次记录齐全且裁决符合预注册后绿。
- **停止／回退**：有效运行 <6、认证失败、磁盘 <3GB、检测到并发写入时停。停票只删 worktree，不删证据。
- **运行命令**：

```bash
cd tmp/audit-20261206/eval
ANTHROPIC_AUTH_TOKEN=dummy node run.mjs
```

## TA-03 · 应用 exemptions-frozen 门禁补丁

- **仓／状态／依赖**：Sage；pending；TA-01；需用户批准合并。
- **允许**：`scripts/gates/checks.mjs`、`scripts/gates/exemptions-frozen.test.mjs`、`scripts/gate.mjs`、`scripts/gate-scope.test.mjs`；新增 ADR（执行时取下一空号）、对应 Note、`docs/adr/README.md`、`docs/adr/decisions.json`（生成）。
- **任务**：
  1. 以 `drafts/analysis/agent-text-audit-20261206/enforce-exemptions-frozen.diff` 为输入，在活动仓应用并复核。
  2. 补 ADR/Note；ADR 必须含机器可读决策块并重新生成账本。
  3. 运行新自测、`gate --list`、scope 断言与全量 `pnpm run gate`。
- **Red → Green**：新登记、期限延后、到期、缺字段、重复 package 任一反例不变红，判红；自测 11/11、`--list` 含 `exemptions-frozen` 与 `-selftest`、scope 断言通过、活动仓 `pnpm run gate` 退出 0 后绿。
- **停止／回退**：全量门禁因无关存量判红时，先记录再停；不降低判据。ADR 编号冲突时停，取新号重来。
- **注意**：评测 worktree 缺 `vendor/`，不能用局部测试冒充活动仓门禁。

## TA-04 · 应用死数字剪枝补丁

- **仓／状态／依赖**：Sage；pending；TA-01；需用户批准合并。
- **允许**：`AGENTS.md`、`docs/architecture.md`。
- **任务**：应用 `prune-dead-numbers.diff`：删 `AGENTS.md` 的 `legacy scope` 复述、坑账根因清单与 role-presets 死历史；修正 `architecture.md` 的 91/60/339 计数与重复版本锚。
- **Red → Green**：删除任一仍被引用的链接、破坏坑账回链、或引入新死链，判红；`docs-link-integrity` 0 违规、`pitfalls-playbook` 0 违规、活动仓 `pnpm run gate` 退出 0 后绿。
- **停止／回退**：AGENTS.md 被并行会话修改时停，先在最新 tip 重做；不覆盖他人改动。

## TA-05 · P-45 诚实化裁决

- **仓／状态／依赖**：Sage；decision-blocked；需用户裁决。
- **允许**：裁决后另开票；本票不改文件。
- **问题**：P-45「下一版默认动作」宣称 `gate:permission-bits` 代言，但该门禁不存在；「已落地机制」段的机制名已被清空，只靠同段 `script:scripts/gate.mjs` 勉强过门禁。
- **选项**：
  1. 实现最小 `permission-bits` 门禁：射程 = 本轮改动面；判 `000/020/040/060` 与读位齐备但 `R_OK` 被拒；有可判文件才判，空射程 skip 不是 pass；配反向自测。
  2. 不实现门禁：把 P-45 标为「约定，无强制」，并调整坑账 schema，使无机制的条目不被 `pitfalls-playbook` 判绿。
- **停止／回退**：未裁决前不动 P-45、不改 `decisions.json` 的历史决策文本。

## TA-06 · Enforcement backlog（逐项开票）

- **仓／状态／依赖**：Sage；pending；每项独立开票，不捆绑。
- **建议优先级**：

| 优先级 | 缺口 | 现状证据 | 拟议机制 |
|---:|---|---|---|
| 1 | Note 格式 | 904 篇中 356 篇无 frontmatter、130 篇缺四段之一 | `note-format` 门禁 + 只减不增基线 |
| 2 | ADR 账本基线读取 | `decisions.json` 1.14MB；`readBaselineLedger` 用默认 1MB `maxBuffer`，`ENOBUFS` 后只减不增检查被跳过（仅 note） | 提高 `maxBuffer` 或流式读取；加一条大账本反例 |
| 3 | 全仓 `gate:` token | P-45 假名、`decisions.json` D2 假名漏检 | 区分「引用」与「宣称」的扫描；引用面用行内代码/围栏 |
| 4 | `ci-workflow` 未注册 | 仅被 selftest 调用，`--list` 无该项 | 注册门禁并校验真实 workflow |
| 5 | 机器绝对路径射程 | `sage-base-path-hygiene` 只扫固定入口 | 扩到 scripts/tests 与新增文件 |
| 6 | 凭证扫描 | 红线只有散文 | 低误报的 secret 形状扫描 + 豁免基线 |
| 7 | 官方 UI 哈希锚 | 红线只有散文 | 精确 CSS-module 哈希 lint，先在已验收样本上静默 |

- **Red → Green**：每个新门禁必须有反例变红；不得用全仓正则制造恒红或恒绿。
- **停止／回退**：任何一项需要改记录类文档或第三方权利素材时停。

## 依赖图

```text
TA-01 ─┬─ TA-02（只写 drafts/tmp）
       ├─ TA-03（scripts + ADR/Note）
       ├─ TA-04（AGENTS/architecture）
       └─ TA-05 ──（裁决后另开票）
                └─ TA-06（逐项独立开票）
```

TA-03 与 TA-04 可并行准备，但共享文件锁点要求串行提交。TA-02 不写 tracked 文件，可与任一票并行。
