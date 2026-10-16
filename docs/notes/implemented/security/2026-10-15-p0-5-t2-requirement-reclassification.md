---
title: P0-5-T2 重定级为 production 票（取证记录）
doc_type: architecture
module: sage-shell
topic: p0-5-t2-requirement-reclassification
status: stable
created: 2026-10-15
updated: 2026-10-15
owner: self
source: human+ai
---

# P0-5-T2 重定级为 production 票（取证记录）

决策记录：[ADR-0353](../../../adr/ADR-0353.md)

## Problem

`docs/plans/2026-10-15-sage-p0-closure-execution-plan.md:142` 把 P0-5-T2 定为 Phase 1 的 **offline** 任务，验收为「四入口（`context/select`、`matter/link`、`draft.create`、`session/send`）具名拒绝 + 零写」。上一份 kickoff 据此声称该票「可离线直接做」。

本次取证推翻该前提。方法：新建 `apps/sage-shell/test/fresh-root-policy-absent.spec.ts`，在 canonical fresh root（不写 `organization-policy.json`）上经 `handleSageServiceRequest` 真实驱动四入口，并对数据根做递归磁盘快照。

### 读数

`tmp/outputs/p0-5-t2-20261015/red-run-current-20261015.log`：`pnpm --dir apps/sage-shell test test/fresh-root-policy-absent.spec.ts` → 4 failed / 4，exit 1。

| 入口 | 实测返回 | 票据要求 |
|---|---|---|
| `context/select` | `active-context-unavailable` | `policy-provider-unavailable` |
| `matter/link` | `matter-link-unavailable` | `policy-provider-unavailable` |
| `draft.create` | `null`（无 `code` 字段） | `policy-provider-unavailable` |
| `session/send` | `protected-effect-unavailable` | `policy-provider-unavailable` |

四个红因各不相同。

### 冲突 A · 具名 code 在公开契约里不存在

`grep -rn "policy-provider-unavailable" apps/sage-shell/src/appservice/` → exit 1（零命中）。该串作为 **union 成员与生产分支**只存在于 kernel：

- `apps/sage-shell/src/security/identity-policy.ts:18`（union 成员）
- `apps/sage-shell/src/security/identity-policy.ts:146`（文案）
- `apps/sage-shell/src/security/identity-policy.ts:641`（唯一生产分支 `return denied('policy-provider-unavailable')`）

另有两处**注释**提到该串（非契约、非分支）：`apps/sage-shell/src/main/organization-policy.ts:4`、`:256`。

route 层把缺 policy 压成各自的通用 code：

- `apps/sage-shell/src/main/session-core-identity.ts:85` — 缺 policy 时 `assembleSessionCoreAuthorizationRequest` 得 `organizationRef: null`，落到 `{state: 'unavailable'}`（无 code）。
- `apps/sage-shell/src/main/projection-read-policy.ts:99` — `evaluateGrant` 的 `load.kind === 'unavailable'` 返回 `undefined`（unanswerable）。
- `apps/sage-shell/src/main/index.ts:1211` — read-access-unavailable 压成 `active-context-unavailable`。
- `apps/sage-shell/src/appservice/composition.ts:688` — draft.create 的 admission 非 dispatched 时返回 `{state: 'unavailable', drafts: []}`。

`draft.create` 的公开 `DraftStatus`（`apps/sage-shell/src/appservice/contracts.ts:1682-1685`）**没有 `code` 字段**：

```
export interface DraftStatus {
  readonly state: 'unlocked' | 'locked' | 'unavailable'
  readonly drafts: readonly DraftView[]
}
```

`context/select` 的公开 code union（`apps/sage-shell/src/appservice/contracts.ts:41`）只有三值：

```
readonly code: 'active-context-unavailable' | 'active-context-denied' | 'active-context-stale'
```

### 冲突 B · 「零写」在 session/send 上不成立

canonical fresh root 上的磁盘快照（`tmp/outputs/p0-5-t2-20261015/p0-5-t2-canonical-root-probe-20261015.jsonl`）：

```
session/send   gainedEntries: ["data",
                              "data/business-matter",
                              "data/business-matter/business-matter-v1.sqlite3"]
其余三入口      gainedEntries: []
```

写入链：

1. `apps/sage-shell/src/appservice/composition.ts:872` — `sendSessionPrompt` 在 admission **之前**调用 `options.reconcileSessionAttempt`。
2. `apps/sage-shell/src/main/session-send-reconcile.ts:46` — `readMatter`。
3. 另一条准入前路径：`apps/sage-shell/src/appservice/composition.ts:884` → `prepareSessionPrompt`。
4. `apps/sage-shell/src/main/session-prompt-prepare.ts:95` — `decideRunRevision` 调 `attempts.readMatter(matterRef)`。
5. `apps/sage-shell/src/main/session-prompt-attempt-store.ts:91` — `opened()` 惰性调用 `openBusinessMatterEventStore`。
6. `apps/sage-shell/src/persistence/business-matter-event-store.ts:1310` — `prepareBusinessMatterStorage` 建 `data/business-matter/business-matter-v1.sqlite3`。

即：缺 policy 的 fresh root 上发一条消息会先落盘建库，再被拒绝。

### 冲突 C · 两个仪器假绿陷阱（P-02 形态）

初次取数与真值不符，根因在仪器：

1. `mkdir(root, {recursive: true})` 得 mode 0755；store 的 `inspectStorageRoot` 要求 0700（`apps/sage-shell/src/persistence/business-matter-event-store.ts`）。store 打不开 → `readMatter` 返回 `undefined` → 「零写」断言恒绿。
2. macOS `tmpdir()` 是 `/var` → `/private/var` symlink；store 要求 realpath 自等。同样恒绿。

实测确认：`openBusinessMatterEventStore` 在 0755 root 上抛 `BusinessMatterEventStoreError: The storage root must have mode 0700.`（`tmp/outputs/p0-5-t2-20261015/p0-5-t2-canonical-root-probe-20261015.jsonl` 的 `rawDirectOpen`）。

两个条件都必须满足才得到真值：`ensureSageDirectoriesSync(paths)`（`apps/sage-shell/src/profile/paths.ts:260`（定义）/ `:270`（建目录），mode 0700）+ `realpathSync`。

## 冲突 D · 零写断言的基线构造性不可满足

首版 spec 把零写判据写成 `expect(snapshotEntries(h.paths.root)).toEqual([])`。setup 走 production 的 `ensureSageDirectoriesSync`（`apps/sage-shell/src/profile/paths.ts:260`，经 `ownedDirectories`（`:187`）建 11 个目录），root 下已有 `drafts` / `electron` / `harness`。**该断言构造性不可能通过。**

实测确认（第一手）：

```
ensureSageDirectoriesSync 后 root entries = [ 'drafts', 'electron', 'harness' ]
```

更弱的一层：首版四条零写断言**一条都没跑到**——四条测试全部先停在 code 断言上：

```
SAGE_POLICY_ABSENT_SPEC=1 pnpm --dir apps/sage-shell test test/fresh-root-policy-absent.spec.ts
EXIT=1，4 failed
四条全部停在 AssertionError: expected '<各入口码>' to be 'policy-provider-unavailable'
零写断言零执行。
```

修正后（差集判据 + 零写断言前置）：

- `context/select`、`matter/link`、`draft/create` 三条零写差集为空。
- `session/send` 报 `expected [ Array(3) ] to deeply equal []`，3 条 = `data`、`data/business-matter`、`business-matter-v1.sqlite3`。这是 T2b 的第一个有效证据。

**自我更正**：本会话中途曾把 0755 root 上的探针读数（store 打不开 → `readMatter` 返回 `undefined` → 断言恒绿）误记为「零写半边已成立（4/4）」。那是 P-02 假绿。**修仪器的同时必须修基线**，否则 code 修好后零写断言仍红。


## 本次自证的方法论缺陷（层归因不充分）

首版 spec 直接驱动四入口并断言具名 code。**但它没有证明四条红都发生在 policy 层。** 独立层探针（`tmp/debug/p0-5-t2-layer-probe-20261015.jsonl`，两种装配 × context 激活/未激活 × 四入口 = 16 组）给出：

| 入口 | 未接线（A） | 接线且缺 policy（B） | 真实拒绝层 |
|---|---|---|---|
| `context/select` | `active-context-unavailable` | `active-context-unavailable` | **到达 read policy**（`authorizeMatterRead` → `loadOrganizationPolicy` → `unavailable` → `read-access-unavailable` → 被压成 generic code） |
| `matter/link` | `matter-link-unavailable` | `matter-link-unavailable` | **未到达 policy** —— A 走 `composition.ts:1573-1574` fallback，B 走 `matter-link-admission.ts:71/107` 内部 `unavailable()`；**同码不同因**，spec 无法区分 |
| `draft/create` | `null`（无 code） | `null`（无 code） | **未到达 policy** —— `activeContextPort`（`app-service.ts:913`）在 policy 步骤前即返回 `unavailable` |
| `session/send` | `protected-effect-unavailable` | `protected-effect-unavailable` | **未到达 policy** —— `prepare` 的 `readMatter` 返回 `undefined`（无 matter），在 admission 前即拒绝（`session-prompt-prepare.ts:95-96`） |

**结论**：四入口中只有 `context/select` 实测到达了 policy 层。其余三条的红都是上游拒绝，不能作为「缺 policy 时行为错误」的直接证据。

这与本会话批评 `app-service-wiring.spec.ts` 时指出的缺陷是**同一形态**：用「未接线 / 上游短路」冒充「真实缺口」。差别只在层不同。

**对已完成结论的影响**：
- **不受影响**：`draft.create` 契约无 code（静态读码即成立）；`session/send` 准入前建库（层探针复现，`gained` 三条路径稳定）；「具名 code 未传播到 route 层」（静态读码 + `context/select` 实测）。
- **需限定**：不能说「四入口缺 policy 时都返回了错误的通用 code」——只能说「四入口都**未**返回具名 code，其中 `context/select` 的通用 code 实测源于 policy 层的不可用」。

## Decision

### D1 · 重定级为 production 票

从「offline 测试票」改为「production 契约票」，拆两票：

- **P0-5-T2a · 四入口具名拒绝（契约层）**：把 kernel 的 `policy-provider-unavailable` 传到 route 层。逐个入口的**现有**承载能力不同：`session/send`（`SessionSendOutcome`，`contracts.ts:961-965`）已有 `{state:'refused', code: string}`；`matter/link`（`composition.ts:292`）的 `admitMatterLink` 已允许 `MatterLinkState & {code?: string}`；`draft.create`（`DraftStatus`，`contracts.ts:1682-1685`）无 code 字段，需改契约；`context/select`（`contracts.ts:41`）的 code union 只有三值，需扩。**真实缺口是「具名 code 没有从 kernel 传播到 route 层」，不是四个入口全缺契约位。**
- **P0-5-T2b · send 路径准入前写盘（顺序层）**：消除 `session/send` 在 policy 准入前建 sqlite 库。

T2b 有两条候选路径，需执行时二选一：

1. 把 `prepareSessionPrompt` / `reconcileSessionAttempt` 移到 admission 之后。影响 ADR-0290（首用 prepare）与 ADR-0293（reconcile 自愈），必须附迁移与回退方案。
2. 为「零写」验收显式限定前三入口，并把 session/send 的写入登记为已知代价。

### D2 · 交付 spec 以具名 env-gate 落地

`apps/sage-shell/test/fresh-root-policy-absent.spec.ts` 是故意红的。它匹配 `apps/sage-shell/vitest.config.ts:6` 的 `include: ['test/**/*.spec.ts', ...]`，经 `scripts/gate.mjs:393` 的 `sage-shell-quality` 进入全量 test，使全仓 `pnpm run gate` 长期红。

按本仓既有先例（`apps/sage-shell/test/runtime-inventory-consumption.spec.ts:187` 的 `SAGE_REAL_GENERATION`）做显式 gate：

- 默认 skip（4 skipped，exit 0）。
- `SAGE_POLICY_ABSENT_SPEC=1` 时真跑，取真 Red（4/4）。
- ~~退出条件：T2a 与 T2b 落地后删 gate、转绿、进默认 suite。~~ **2026-10-16 已达成**（[ADR-0357](../../../adr/ADR-0357.md)）：gate 已撤除，spec 进默认 suite，5 例（4 + 1 阳性对照）默认全绿。

### D3 · 簿记与重定级同批落盘

不在裁定前把未核实的票面状态钉进文档。

## Alternatives considered

- **只补 spec，不改 production**：否决。四入口的具名 code 在公开契约里不存在；补 spec 只能得到恒红，或（用裸字符串断言）恒绿的假绿——后者正是本仓 P-02 的复发形态。
- **放弃 `policy-provider-unavailable`，复用现有 code**：否决。具名 code 让 renderer 区分「policy 缺失」与「身份缺失」；压成 `active-context-unavailable` 会把 P-07（一条事实多个家）从文档层搬进运行时层。
- **让红 spec 留在默认 suite 作提醒**：否决。会让全仓 gate 长期红，淹没真实门禁信号。红读数冻在 `tmp/outputs/` 已足够留痕。

## Consequences

- P0-5-T2 从「本会话可闭合」变为「Phase 1 未完成的 production 工作」。
- Phase 1 原退出判据「每 lane focused 全绿」在 T2a/T2b 未落地时无法成立，必须重评。
- 一个 env-gated 的红 spec 留在 `test/` 下。不读 docstring 可能误判为死代码。已知代价。
- 仪器陷阱（root mode 0700 + canonical root）成为后续 fresh-root 类测试的前置知识。
- 未做：未改 production 契约；未动 ADR-0290 / ADR-0293 的顺序；未落 T2a/T2b 实现。
