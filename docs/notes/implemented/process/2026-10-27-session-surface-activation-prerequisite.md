---
name: session-surface-activation-prerequisite
description: 会话面为何在本地数据根不可用的根因记录，涵盖 matter-null、inactive、激活链与 fixture 上限。当需要真机验证会话相关组（S 系列、O12、O14）时使用。
---

# 会话面为什么没接线

- 触发：O14 与 S12 的真机验证都停在同一处，需要查清是缺陷还是设计
- 相关：[O14 退出守卫](../architecture/2026-10-26-quit-guard-o14.md)、[S12 观察](2026-10-26-b-tier-observation-s12.md)

## 结论先说

**是设计，不是缺陷。** 而且有三层原因叠在一起，每层都有自己的 ADR。

| 层 | 事实 | 依据 |
| --- | --- | --- |
| 1 | `readout` 只有 5 个键，`sessionChannel` 从不在其中 | `ReadoutState` 的结构定义 |
| 2 | `sessionChannel` 是 `SageServiceState` 的**顶层**字段（与 `readout` 平级） | `contracts.ts:2140` |
| 3 | 上下文 `inactive` 时，matter 作用域的 provider 一律不跑 | ADR-0324 D2「不携 matter 事实」 |

## 完整链条（逐层实测）

### 第一步：读面没有会话槽，是对的

```ts
export interface ReadoutState {
  readonly visibility: ReadoutVisibility
  readonly plugins: ReadoutPlugins
  readonly knowledge: ReadoutKnowledge
  readonly collaboration: ReadoutCollaboration
  readonly diagnostics: ReadoutDiagnostics
}
```

我之前读 `readout.sessionChannel` 得出「没有会话面」，是**读错了位置**。会话槽在 `SageServiceState.sessionChannel`。

### 第二步：matter 默认为 null

```ts
matter: options.fixtureProjection?.() ?? null,
```

`composition.ts:735`。ADR-0184 的 production-null：真实 matter 槽只有 fixture 模式才填。

实测（不带 fixture）：`matter: null`，`activeContext: { state: 'inactive' }`。

### 第三步：inactive 时 matter 作用域一律不跑

```ts
const runMatterScoped = activeContext.state !== 'inactive'
const scopedOr = <T>(read, fallback) => runMatterScoped && read !== undefined ? read() : fallback
```

`sessionChannel` 走 `scopedOr(...)`，所以 inactive 时拿到 unavailable。这是 ADR-0324 D1/D2 的明确取舍：v5 冷启动死锁的修法是「设备聚合读不带 matter 事实」。

### 第四步：带 fixture 也打不开

实测 `SAGE_FIXTURE_PROJECTION=1`：

- 顶层键从 5 个变成 36 个，`sessionChannel` 出现了
- 但 `matter` 是 fixture（`projectionSource: "fixture"`），`activeContext` 仍是 `inactive`
- `sessionChannel.state` 仍是 `unavailable`

于是尝试激活：

```
POST /.sage/context/select  { matterId, expectedContextGeneration }
→ 200 {"state":"refused","code":"active-context-unavailable","retryable":true}
```

### 第五步：为什么激活被拒

`selectActiveMatter` 的端口链第一步是 `ensureRunnableRevision`，它作用在**真实**的 matter store 上：

```ts
const ensured = ensureRead.ok ? parseSafely(parseEnsure, ensureRead.value) : undefined
if (ensured === undefined || ensured.state === 'refused') return refused('revision-ensure-refused')
```

fixture matter 不在那个 store 里，ensure 必然 refused。而 `revision-ensure-refused` 不匹配三种具名映射（stale / denied / policy-provider-unavailable），落到兜底：

```ts
return { state: 'refused', code: 'active-context-unavailable', retryable: true }
```

**所以 `active-context-unavailable` 是兜底值，真实原因是 `revision-ensure-refused`。**

## 这意味什么

1. **不是接线遗漏。** `/.sage/context/select` 路由存在、`selectActiveMatter` 已接线、端口链完整。
2. **fixture 不能当作会话面的验收环境。** 它能填 matter 槽，但填不进 store，激活链第一步就断。
3. **真机验证会话相关组，前提是有一个真实 matter。** 当前数据根没有，因为创建 matter 需要真实 dispatch，而 dispatch 需要模型配置。

## 对 B 档的影响

| 组 | 是否依赖会话面 | 能否真机验证 |
| --- | --- | --- |
| S12 失败可解释 | 是（失败来自回合） | 否，除非有真实 matter |
| O12 执行记录 | 是（Issue 执行记录） | 需确认 |
| S06 执行步骤 | 是（回合步骤） | 否 |
| O04 批量操作 | **是**（见下） | **否** |

**更正（2026-10-27，实测推翻了初版判断）**：初版这里写「O04 不依赖 matter 作用域，可能是唯一能真机验证的」。错的。

matter-groups 的四个写命令都走 `admitMatterGovernanceProtectedEffect`，`kind: 'active-session'`：

```ts
const admission = await admitMatterGovernanceProtectedEffect(
  options, 'matter.groups.create', { kind: 'active-session' }, { name: request.name },
)
```

没有已激活上下文，建组就直接 `protected-effect-unavailable`。实测：

```
POST /.sage/matter-groups {action:create,name:"交付跟进"}
→ {"status":200,"state":"refused","code":"protected-effect-unavailable"}
```

而且读侧也空：`matterGroups.state = read` 但 0 组、`matterList.state = read` 但 0 项，所以分组抽屉根本不渲染，成员候选也是空。

**结论：B 档四条全部依赖同一个前置。** O04 并不例外。

## 如果要打通会话面

三条路，成本递增：

1. **造一个真实 matter**：需要模型配置 + 一次成功 dispatch。等于把发送链跑通。
2. **让 fixture 也能过激活链**：给 `ensureRunnableRevision` 加 fixture 旁路。风险是又造一个「看得见但假的」验收环境——正是 ADR-0324 要消除的东西。
3. **接受会话相关组没有真机证据**：把它们标成 `pending-live-evidence`，等发送链就绪再补。

我倾向 3 加 1：先把不依赖会话面的组（O04）做完，其余登记为等发送链。

## 一条附带发现

`active-context-unavailable` 这个兜底 code 吞掉了至少四种真实原因（`revision-ensure-refused` / `current-revision-unavailable` / `default-workspace-unavailable` / `workspace-fold-unavailable`）。

ADR-0324 的 P0-5-T2a 已经修了其中一类（`policy-provider-unavailable` 现在能透传），其余仍在折叠。排查时看到 `active-context-unavailable` 不能直接判断原因。
