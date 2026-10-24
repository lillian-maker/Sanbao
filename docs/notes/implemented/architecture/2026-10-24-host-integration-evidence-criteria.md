---
title: hostIntegration 的取证判据——机器判据齐了，人工判据从来没写（ADR-0399）
doc_type: architecture
module: appservice
topic: host-integration-evidence-criteria
status: stable
created: 2026-10-24
updated: 2026-10-24
owner: self
source: human+ai
---

# hostIntegration 的取证判据（ADR-0399）

- 对应决策：[ADR-0399](../../../adr/ADR-0399.md)（accepted，2026-10-24 owner 裁定）
- 关联：[ADR-0379](../../../adr/ADR-0379.md) D2（只裁了前件为假）、[ADR-0383](../../../adr/ADR-0383.md)（五条判据作用于 applicationService）、[ADR-0283](../../../adr/ADR-0283.md)（N/A 门槛）、[ADR-0363](../../../adr/ADR-0363.md)（跨副本转移撤回）
- 状态：判据已裁定。本 Note 与 ADR 同批，**不包含矩阵改动，不产生任何 verified 行**。

## Problem

`hostIntegration` 是 `verified = 0 / 206`。我按「这是技术障碍还是记账中断」去查，
结论是记账中断。

### 三条读数（第一手）

```
# 1. 全历史 87 个矩阵版本，hostIntegration 只出现过两种值
docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json 全部历史提交
  → pending / not-applicable，verified / implementing / blocked 各 0 次

# 2. 该维的 evidenceRefs 总量
ui                    320
applicationService     68
electronAcceptance     51
visualAcceptance       26
hostIntegration         0     ←

# 3. 机器侧工具链齐备
apps/sage-shell/test/support/packaged-first-run-evidence.mjs
  → 开篇："A completed first-run turn is the one fact the hostIntegration
     dimension can bind to"
scripts/gates/sage-sanbao-state-matrix.mjs
  → EVIDENCE_VERDICT_SCHEMAS 已注册 sage.host-turn-evidence.v2 → 'passed'
```

三条合起来说明：工具在建、门禁在守、行没人记。

### 判据缺在哪

ADR-0383 的五条判据讲的是「路由 + 展示数据 + 可达渲染器」，全部作用于
`applicationService`。ADR-0379 D2 裁的是条件句**前件为假**时记 N/A。
**前件为真时什么算 verified，没有一篇 ADR 说过。**

唯一的候选是 builder 注释里的 `six A2-T5 criteria`，而 A2-T5 住在
`docs/plans/2026-10-15-sage-p0-closure-execution-plan.md:222`——执行计划不是决策记录。
按 ADR-0383 D4「判据本身要改，改 ADR」，这里缺一条 ADR。

### 仓库里那份读数

`docs/notes/implemented/packaging/evidence/2026-10-23-packaged-first-run-host-turn.json`
`passed: true`，被 **0 行**引用。它的内容：

| 字段 | 值 |
| --- | --- |
| `send.state` | `accepted`（mode: queue） |
| `host.rpcIdEqualsReceiptRequestId` | `true` |
| `attempt.status` | `succeeded` |
| `durableRun` | `runSeq 4` → `endReason completed` → `endSeq 18` |
| `providerModel` | `deepseek-official / deepseek-flash` |
| `durableAssistant.textLength` | **3** |
| `scope.provesCurrentHead` | **false**（`worktreeClean: false`） |

最匹配的行是 `QDR.M01.reply.completed`（「计划正文与正常完成」，T06，required）。
但 `textLength` 是 3——它证明回合跑完了，**不证明这行的「三步计划正文」**。

## Decision

见 ADR-0399。这里只记两条判断。

### 「一份读数能关几行」的答案是一行

`POST /.sage/session/send` 的读数只能支撑发送语义的行。用它去支撑 `/session/stream`
的流式行、`/session/stop` 的停止行、`/artifacts/*` 的产物行，等于让一次观察替四件事
背书。这与 ADR-0397 D3「控件必须改变被观察的东西」、ADR-0398 D3「一条证据只支撑一行」
是同一族纪律，只是这次的被顶替对象从「两行 UI」变成「四个不同的 host 路径」。

### `provesCurrentHead: false` 不设成门槛

把 dirty worktree 的读数作废，不会产生任何新证据，只会让一份真实读数变成不能用的东西。
诚实标注已经足够。这一点与 ADR-0363 撤回「跨副本构造等价」后的立场一致：**绑定说的是
不许把证据转移到别的 artifact，不是不许 artifact 本身是 dirty。**

## Alternatives considered

**把 A2-T5 继续留在执行计划里。** 拒绝。执行计划会被替换、被归档。判据住在那儿会随它消失。

**直接引用现有读数关闭 `QDR.M01.reply.completed`。** 拒绝。`textLength` 为 3，
不证明「三步计划正文」。这正是 D2 禁止的内容顶替。

**把 hostIntegration 整体记 N/A。** 拒绝。185 行的前件为真，按 ADR-0379 D2 的门槛
逐行都不合格。

**放宽成「任意 tracked 的 passed JSON」。** 拒绝。那是门禁注册
`EVIDENCE_VERDICT_SCHEMAS` 之前的状态，即总账里的「知道没有变成拦住」。

## 并行的机械修正（不经裁定）

本节与 ADR-0399 无关，是同一轮核出来的一处门禁漏洞，按机械修正单独处理。

### 漏洞

`scripts/gates/sage-sanbao-state-matrix.mjs` 的 `dimensionSatisfiesCompletion()`
要求 N/A 维带 tracked `notApplicableDecisionRef` 与非空 `notApplicableRationale`，
但**只在 `delivery.integrationStatus === 'integrated'` 时被调用**（`:329`）。

后果：非 integrated 的行，任何维度记 `not-applicable` 都可以两项全空，门禁不响。

### 实测

`hostIntegration` 的 21 条 N/A **全部齐备**（decisionRef 与 rationale 都在维度级）。
全矩阵 35 条维度级 N/A 里，只有 9 条两项全空——它们分布在 3 个整行 `not-applicable` 的
状态（`QDR.OBS04.appearance.theme/text-size/ui-scale.open`）的 ui / applicationService /
electronAcceptance 三维上。这 9 条是**行级决定的派生结果**，行级已带
`notApplicableDecisionRef: docs/adr/ADR-0283.md` 与非空 rationale，不该被要求再填一遍。

所以漏洞是真的（非 integrated 行可以两项全空），但**当前被利用的只有这 9 条派生项**。
修法必须带上整行 N/A 的豁免，否则会把派生项误判成缺陷。

### 修法

把这层校验从「integrated 时才算」提升为「凡是 `status === 'not-applicable'` 的维度都校验」，
**整行 `applicability === 'not-applicable'` 的行豁免**（其维度级 N/A 派生自行级决定，
行级已带 ref 与 rationale）。新增三个 issue code：`dimension-n-a-without-decision`、
`dimension-n-a-with-untracked-decision`、`dimension-n-a-without-rationale`。

配五条自测，起点取真实矩阵里一条**非 integrated** 的行（因为这批行的绝大多数都在那个状态）：

1. 非 integrated 行给一个没有 decisionRef 的 N/A 维 → 判红。
2. 同一行给 ref 但不给 rationale → 判红。
3. 给一个未 tracked 的 ref → 以具名 code 判红。
4. 整行 N/A 的派生项 → 必须**不**判红（豁免本身也被守住）。
5. 出厂矩阵 → 必须干净。

变异验证：把条件改成 `if (false)` → 3 条红；去掉整行豁免 → 4 条红。

**为什么不是把它们改成 pending**：这些行是否真的不该调 Host，是 owner 按 ADR-0379 D2
逐行裁定的事（那里明写「必须逐行成立，不得按组批量免检」）。门禁的职责是要求**有人填过**，
不是替人判断填得对不对——后者会腐烂，前者不会。

## Consequences

### 正面

- `hostIntegration` 从「结构上恒为 0 且原因不明」变为有判据、可执行。
- 那份零引用的真实读数有了明确的引用路径与边界。
- 「机器判据齐、人工判据缺」这一类空白有了修复范式：判据进 ADR，不进执行计划。

### 代价

- D2 要求定义性内容另有证据，首批可关的行会比想象少。这是诚实的代价——那些行的
  `applicationService` 本来也是 blocked。
- D5 要求阴性对照，每行要额外一条拒绝路径的读数。

### 未覆盖（登记，不是完成）

1. 本 ADR 是 `proposed`，裁定前不产生任何 `verified`，矩阵一行未动。
2. 185 行 pending 里哪些真的需要 host 证据、哪些该记 N/A，本 ADR 不判。
3. 机械修正只让门禁开始要求这两项，不替 owner 决定任何一条 N/A 的依据是否成立。
