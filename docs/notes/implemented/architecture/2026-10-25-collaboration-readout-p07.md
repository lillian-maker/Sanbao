---
title: P07 读面——collaboration 接入 /.sage/state readout
doc_type: architecture
module: sage-shell
topic: collaboration-readout-p07
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human+ai
---

# P07 读面：collaboration 接入 readout

- 写路由：[P07 路由层](2026-10-25-collaboration-route-p07.md)
- 域与存储：[P07 样板](2026-10-25-collaboration-business-objects-p07.md)
- 先例：[ADR-0396](../../../adr/ADR-0396.md) D1（读面已由 `/.sage/state` 覆盖，不加第二条读路由）

## Problem

上一轮交付了 `POST /.sage/collaboration` 写路由，但没有读面。`/.sage/state` 的 readout 不含 collaboration，UI 拿不到真实列表，只能显示空态。

按 ADR-0396 D1，读面不新开路由——加进现有 `/.sage/state` 的 readout 即可。

## Decision

### D1 · 只加一个 readout 字段，不加路由

`ReadoutState` 增加 `collaboration: ReadoutCollaboration`。不新增 `GET /.sage/collaboration`。

理由：每加一条路由都会放大 route-authority 门禁必须钉住的射程（上一轮已从 67 涨到 68）。读面本来就在 `/.sage/state` 里，加字段不增加路由分母。

### D2 · 诚实空读 vs 不可用，在 readout 层再守一次

`ReadoutCollaboration` 是判别联合：

| 存储状态 | readout 形状 |
| --- | --- |
| 索引不存在 | `{ state: 'read', projects: [], issues: [] }` |
| 索引损坏 / schema 不符 / 符号链接 / 可读性失败 | `{ state: 'unavailable', reason: 'collaboration-store-unavailable' }` |

`unavailable` 分支**没有** `projects` 字段。这不是冗余——上一轮在存储层守过一次，这一层是让它以路由实际返回的形状可断言。

### D3 · 组装点两处，缺一即类型报错

| 位置 | 内容 |
| --- | --- |
| `main/index.ts` readout provider | `readCollaboration(paths.root)`，state 为 `read` 时展开 projects/issues |
| `composition.ts` fallbackReadout | 无 runner 时给 `unavailable` + 具名 reason |

`ReadoutState` 的字段是必填的，所以任何新增 readout 都会被两处编译器逼着补上——不会出现「某条装配路径静默少一个字段」。

## Verification

### 测试

`apps/sage-shell/test/collaboration-readout.spec.ts`，3 条：

| 用例 | 断言 |
| --- | --- |
| 缺索引经真实 store 读 | `state: 'read'` + 0 projects + 0 issues |
| 有数据时路由 body 携带 | `body.readout.collaboration` 为 `read`，1 project + 1 issue |
| 外 schema 时路由 body 携带具名不可用 | `state: 'unavailable'` + `reason: 'collaboration-store-unavailable'` + **`projects` 为 undefined** |

### 变异验证（这一轮抓到自己的测试写弱了）

第一版第三条测试用 `'{ not json'` 做损坏输入。变异「schema 不符时返回空集合」之后测试**仍然通过**——因为不可解析的 JSON 在 `JSON.parse` 就抛错，走的是 catch 分支，根本没碰 schema 判断。

改法：用**合法 JSON + 错误 schema**，让它精确落在被测分支上。再跑变异：

```
AssertionError: store returned read for a foreign schema
Tests  1 failed | 2 passed (3)
```

恢复后 17 passed（readout 3 + store 14）。

这条记录的重点不是「测试通过」，而是：**一条绿测试可能从未覆盖它声称覆盖的分支**。用不可解析输入测 schema 规则，就是这个错误。

### 全量与门禁

| 命令 | 结果 |
| --- | --- |
| `node scripts/test.mjs run` | 275 files passed；**2915 passed / 1 skipped / 2916** |
| `pnpm --dir apps/sage-shell typecheck` | exit 0 |
| `node scripts/gate.mjs --scope sage --mode quick` | **50/50**，objects 986/986 |

路由分母保持 68（本层不新增路由）。

## Consequences

- P07 具备完整读写链路：写入 → 存储 → readout → 路由 body。
- UI 仍未做。renderer 侧没有消费 `readout.collaboration` 的组件，所以真机上仍看不到列表。
- 矩阵未动，P07 仍 `unreviewed`。

## 未决

1. **UI 未做。** 需要在 renderer 侧新增真实的 list/detail/draft 三视图，消费 `readout.collaboration`，且不能照抄 Sanbao 的 `ITEMS` 常量。
2. **建叶未做。** 叶行进 vendor 源 catalog 涉及改 pin。
3. **`/.sage/state` 的 projection-read admission**：readout 走既有通道，新字段自动被覆盖，无需单独接线。但若将来 collaboration 需要独立授权（例如跨工作区共享项目），要重新评估是否该拆出独立读路由。
