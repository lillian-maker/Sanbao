---
title: fresh-root 具名 code 与零写——实施记录（P0-5-T2a/T2b）
doc_type: architecture
module: security
topic: fresh-root-policy-absent
status: stable
created: 2026-10-16
updated: 2026-10-16
owner: self
source: human+ai
---

## Problem

ADR-0353 把 P0-5-T2 重定为 production 票并拆两半。落地时 T2b 遇到 ADR-0353 未预见的事实。

### T2a 的真实缺口：code 未从 kernel 传到 route

kernel 早已能产出 `policy-provider-unavailable`（`identity-policy.ts:641`）。缺口在传播。四入口承载能力不同：

| 入口 | 契约 | 改动前状态 |
|---|---|---|
| `session/send` | `SessionSendOutcome`（`contracts.ts:964-968`） | 已有 `code: string` |
| `matter/link` | `MatterLinkState & {code?: string}` | 已有 code 位 |
| `draft.create` | `DraftStatus`（`contracts.ts:1682-1687`） | **无 code 字段** |
| `context/select` | `ActiveMatterSelectionOutcome`（`contracts.ts:37-46`） | **code union 只有三值** |

### T2b：用户裁定的路径构造上不可满足

用户裁定「移到准入之后（彻底）」。核实后该路径不成立：

1. 完整准入的最后一步是 `persist`。
2. `persist` 在 `session-prompt-persistence.ts:125` 调 `startAttempt(..., revisionId: context.revisionRef, ...)`。
3. `startAttempt`（`business-matter.ts:1255`）先 `assertCurrentRevision`（`:1271`），再 `assertRevisionReady`（`:1272`）。
4. `prepareSessionPrompt` 的职责**就是**进入那个 working revision（`session-prompt-prepare.ts` 模块头：custody 给每个 matter 出生 policy-less `revision:1`）。

结论：把 prepare 移到准入之后 → 首次发送时 admission 的 persist 恒缺 current revision → 首个 send 恒 fail closed。

## Decision

ADR-0357 确立五项决定，此处只记要点：

- D1：新增 `admitSessionCorePrecheck`，跑完整准入前四步后即停；在写点之前调用。
- D2：这是对用户裁定的**偏离**，显式登记；偏离不等于放宽。
- D3：接受「成功路径前四步求值两次」。
- D4：零写断言必须配阳性对照。
- D5：不转发 session-family 的全部 kernel denial code。

## Implementation

### 新增：`admitSessionCorePrecheck`

`apps/sage-shell/src/appservice/protected-effect-admission.ts:429`。跑 caller → context → candidate → identity-policy 四步后返回 `{state:'allowed'}` 或具名失败。不进入 target / compatibility / registry / preflight / persist / dispatch。

`ProtectedEffectStepResult` 与 `CheckedStep` 各增可选 `code`；`failure()` 接受 `code?`；`checkStep` 转发 `result.code`——使每一步的具名成因能存活到 route（`:76`、`:216`）。

### 调用点：`sendSessionPrompt`

`apps/sage-shell/src/appservice/composition.ts:891` 的 precheck 位于 `:909` 的 `reconcileSessionAttempt` 与 `:919` 的 `prepareSessionPrompt` **之前**。非 allowed 即返回，与完整准入同形的具名拒绝。

代码注释（`:884-890`）记录了为什么必须在写点之前：那两个修复步骤读 Sage-owned matter store，而**读即建库**。

### 具名 code 的四条传播路径

1. `session-core-identity.ts:83-84`：`unavailable` → `policy-provider-unavailable`；`invalid` → `policy-snapshot-invalid`。
2. `projection-read-policy.ts:119`：policy 缺失时 `{state:'unavailable', code:'policy-provider-unavailable'}`。
3. `active-matter-selection.ts:93` + `:276-277`：授权事实的 union 增 `policy-provider-unavailable`，`selectActiveMatter` 映射之。
4. `matter-link-admission.ts:49` 的 `NamedRefusal`：`observe()` 可返回具名拒绝。

### 保持裸 `denied`

`session-core-identity.ts:96` 对确定性拒绝保持裸 `denied`。票面只点名 policy-provisioning 两类成因；转发全部 kernel denial code 会拓宽公开面（D5）。

### 通用码过滤

`composition.ts` 的 `refusalStatus()` 过滤 `protected-effect-` 前缀，避免内部通用码泄漏进 `DraftStatus`。此过滤器由 `draft-store.spec.ts:270` 的既有断言逼出。

## 证据

### 零写断言的仪器风险与对策

四条零写断言在 P-02 意义上是「缺省绿」形态：

- store 要求 storage root mode **0700**；裸 `mkdir(recursive)` 得到 0755 → store 打不开。
- store 要求 root **canonical realpath**；macOS 的 tmpdir 是 `/var` → `/private/var` symlink → 同样打不开。

两种情况下写入被吞，断言恒绿。对策是阳性对照（D4）。

### 阳性对照的双向验证

对照内容：直接调用已接线的 `h.reconcile`，要求 gained-entry 列表含 `data/business-matter/business-matter-v1.sqlite3`。

- **正向**：对照通过。证明该 harness 的 store 确实能打开并写盘。
- **负向**：把期望文件名改为 `DELIBERATELY-WRONG.sqlite3`，对照判红，实测报告 `expected [ Array(3) ] to include ...`。3 个条目即 reconcile 的真实写入。证明对照不是恒真。

负向验证后已还原。

### 读数

```
pnpm --dir apps/sage-shell test fresh-root-policy-absent
→ Test Files  1 passed (1)
   Tests  6 passed (6)
```

（2026-10-17：由 5 条增至 6 条。新增「裸 root 未激活上下文 → `protected-effect-unavailable`」
反面对照，见下方 Consequences 的二次更正。）

`pnpm --dir apps/sage-shell run typecheck`（`tsc --noEmit`）无输出，退出 0。

未运行：Electron 真机验收。本票只改 main/appservice 层与契约，未改 renderer。

## Key design correction

**对用户裁定的偏离**：用户裁定「移到准入之后（彻底）」。实际实现为「准入前置检查」。理由是原路径构造上不可满足（见 Problem 第 2 节）。目标一致——在任何一个会写盘的步骤之前先让 authority 说话——但手段不同。

偏离已登记在 ADR-0357 D2。用户若要求改回字面路径，需先解决可满足性问题（例如把首次 prepare 拆成 admission 内的一个步骤）。

## Alternatives considered

取舍的完整理由见 [ADR-0357](../../../adr/ADR-0357.md)，此处只记结论：

- 严格按裁定后移 prepare：否决（构造上不可满足，首个 send 恒 fail closed）。
- 放宽为零写验收只覆盖前三入口：否决（precheck 使该候选不再必要）。
- 转发全部 kernel denial code：否决（拓宽公开面）。
- 在 prepare/reconcile 内部各自加预检：否决（同一事实两个家）。

## Consequences

- 四入口在 fresh root 缺 policy 时返回 `policy-provider-unavailable`，数据根零新增文件。
  **（2026-10-16 实机更正）**：该句对 `context/select`、`matter/link`、`draft/create` 成立，对 **`session/send` 不字面成立**。
  裸 fresh root 上活动上下文永不激活，send 的 precheck 在 **context 步**先失败，而该端口不给具名码，
  落默认 `protected-effect-unavailable`。
  **（2026-10-17 二次更正）**：先前此处写作「该状态产品不可达」——过度声称。「上下文已激活 + 随后失去 policy」
  这个**状态**生产可达：上下文是内存件，policy 每请求现读，而 `invalidateActiveMatterContext` 的 5 个调用点
  无一由 policy 失效触发（frame 污染、三处 matter-link 变更、workspace 删除）。不可达的只是从裸 root
  从零激活那一步。详见 [ADR-0357](../../../adr/ADR-0357.md) 的 Consequences 段。
- 这不是缺陷——两个 code 是分层准入对**两种状态**的答案；
  `protected-session-effects.spec.ts:372-377` 已把它固定为「无 active context 时」的正确期望。
- `DraftStatus.code?` 与 `context/select` 的 code union 为本次新增的公开契约面。
- 成功路径上 send 的前四步被求值两次。代价已登记在代码注释与 ADR-0357 D3。
- `fresh-root-policy-absent.spec.ts` 撤除 `SAGE_POLICY_ABSENT_SPEC` env-gate，进默认 suite。
- ADR-0353 D2 的退出条件达成。
- spec 头部注释已重写：原注释仍称「本 spec 当前是故意红的」并描述已删除的 env-gate，属 comment rot，已修正。
