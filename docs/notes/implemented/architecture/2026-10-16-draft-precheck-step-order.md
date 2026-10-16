---
title: 草稿转换 precheck 步序重排——实施记录（修订 ADR-0351）
doc_type: architecture
module: security
topic: draft-precheck-step-order
status: stable
created: 2026-10-16
updated: 2026-10-16
owner: self
source: human+ai
---

## Problem

ADR-0351 的前置顺序段与 plan 的三处判据都声称：`precheckDraftConversion` 在「任何草稿读取、卡操作或托管人调用之前运行」。

实测该判据只对一半拒绝类别成立。

### 改动前的步序与读取点

`admitDraftConversionPrecheck` 的五步序（`draft-custody-admission.ts`）：

```
caller → context → candidate → identity-policy → frame
```

`candidate` 步（`matchDeviceDraftCandidate`）本身读设备草稿库：

1. `app-service.ts:1027`：`options.draftList?.()`
2. `index.ts`：接 `drafts.list(signedIn())`
3. `draft-store.ts:252-284`：`snapshot()` 对每条 id 做 `readFileSync` + `sealer.open`（**解密**）

### 逐类结果

| 拒绝类别 | 停在第几步 | 改前是否已读草案 |
|---|---|---|
| `caller`（登出、缺 caller） | 1 | 否 |
| `context`（缺 session、非 device-draft） | 2 | 否 |
| `identity-policy`（缺 grant、缺 authority） | 4 | **是** |
| `frame`（generation 漂移、非 ready） | 5 | **是** |

### 缺口为何无人发现

`draft-custody-production.spec.ts:472-477` 的注释主动把这次读取写成「admission itself 的一部分，不是本 precheck 必须前置的副作用」。即：用散文豁免了缺口，没有断言会抓到它。

## Decision

ADR-0361 确立五项决定：

- D1：identity-policy 与 frame 都前移到 candidate 之前。
- D2：只改 precheck；四个 custody 命令保持原序。
- D3：判据不变，实现改到判据上。
- D4：登记不变量松弛。
- D5：断言两侧都有。

## Implementation

### `apps/sage-shell/src/appservice/draft-custody-admission.ts`

**端口类型**：`resolveIdentityPolicy` 的 `candidate` 由必填改为可选。

```ts
readonly candidate?: MatchedCandidateFact
```

注明：precheck 路径不传（它在 candidate 之前）、custody 命令路径仍传。

**precheck 步序**：新序为

```
caller → context → identity-policy →（layered grants）→ frame → candidate
```

`layeredOperations` 循环（convert 的 `create-matter` 分层授权）随之移到 candidate 之前——两个 grant 都在读取草稿库之前结算。

### 为何前移无信息损失

两个端口都不消费 candidate：

- `createSessionCoreIdentityPort`（`session-core-identity.ts:74`）：`return async ({ intent }) => …` — 只读 `intent`。
- `deviceDraftFramePort`（`app-service.ts:1034`）：`async ({ context }) => …` — 只读 `context`。

### `apps/sage-shell/test/draft-custody-production.spec.ts`

1. 新增 `candidateListReads` 计数器，直接读 spy 自身：`draftList.mock.calls.length`（不另立变量，避免与 port 实际调用漂移）。
2. 新增 `expectCandidateListReads(h, times)`。
3. 拒绝用例的停止点表格加第三列，值全部为 **0**。
4. 原豁免注释退场，改为正面陈述判据。
5. 正例（完整授权、走到 custodian）加对照：`expect(h.counters.candidateListReads()).toBeGreaterThan(0)`。

## Key design correction

**为何正例必须有非零断言**：改后所有拒绝用例都期望 0。若只有 0 侧，`candidateListReads` 可能被接成常量而无人发现——这正是本仓 P-02 的「仪器假绿」形态。

正例走完整条 precheck 并到达 custodian，candidate 步必然执行。该断言证明计数器能移动。

**负向对照的边界**：曾尝试把序改回旧形态以证明拒绝用例会判红。该操作被自动权限审查拦截（判为「让草稿读取先于授权」）。**未绕过**——这是正确的拦截。

因此旧序下的判红证据不是本轮取得的。可核的替代证据是静态步序：`draft-custody-admission.ts:371`（identity）→ `:396`（frame）→ `:404`（candidate），逐行可查。

## 验证

```
pnpm --dir apps/sage-shell test draft-custody
→ Test Files  3 passed (3)
   Tests  65 passed (65)
```

```
pnpm --dir apps/sage-shell run typecheck   # tsc --noEmit
→ 无输出，退出 0
```

新序的静态证据（`draft-custody-admission.ts`）：

```
:371  const identityStep = await checkStep(ports.resolveIdentityPolicy, …)
:396  const frameStep = await checkStep(ports.resolveFrame, …)
:404  const candidateStep = await checkStep(ports.matchDeviceDraftCandidate, …)
```

未运行：Electron 真机验收。本票只改 appservice 层步序与测试。

## Alternatives considered

取舍的完整理由见 [ADR-0361](../../../adr/ADR-0361.md)，此处只记结论：

- 窄化判据：被权限审查拦截，用户亦未选（等于用措辞消除缺口）。
- 只前移 identity、frame 留原位：实测后 frame 类仍读草案，判据仍不成立。
- 四命令一并重排：超出判据射程，且动摇三族不变量更多。
- candidate 步改为不读草案：否决（会让它退化成纯格式校验，失去与库的一致性核对）。

## Consequences

- 「缺 grant / frame 不可用时在读草案之前拒绝」**现在成立**：全部拒绝用例的 candidate-list 读取数为 0。
- `resolveIdentityPolicy.candidate` 改为可选。
- **不变量松弛（已登记）**：draft-custody 家族内部两条路径不再同序——
  - `admitDraftCustodyEffect`：`caller → context → candidate → identity-policy → frame`
  - `admitDraftConversionPrecheck`：`caller → context → identity-policy → frame → candidate`
- 矩阵与门禁里 `before any draft read or custodian operation` 的措辞无需改动——现在与实现一致。
- 未做：未动 `admitDraftCustodyEffect`；未改 plan 判据措辞。
