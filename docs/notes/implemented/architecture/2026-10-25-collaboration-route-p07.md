---
title: P07 路由层——协作写路由接入 local-system admission，路由分母 67 → 68
doc_type: architecture
module: sage-shell
topic: collaboration-route-p07
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human+ai
---

# P07 路由层：协作写路由

- 域与存储：[P07 样板——Collaboration 真实业务对象](2026-10-25-collaboration-business-objects-p07.md)
- 先例：[ADR-0396](../../../adr/ADR-0396.md)（知识库写入只加一条路由）
- 相关：[ADR-0174](../../../adr/ADR-0174.md)、[ADR-0179](../../../adr/ADR-0179.md)

## Problem

上一轮交付了 P07 的域模型与存储，但没有任何路由能读写它。本轮的缺口是「从域对象到可调用接口」。

按 ADR-0396 的先例，这类设备本地写只加一条路由、不加读路由（读已由 `/.sage/state` 覆盖）。

## Decision

### D1 · 一条路由，四个 `kind`

`POST /.sage/collaboration`，`kind` 区分 `project-create` / `project-move` / `issue-create` / `issue-move`。

不加四条路由的理由：四个动作共享一个 store 与一个 admission 家族；每条额外路由都会放大 route-authority 门禁必须钉住的射程。parser 用**精确键集**校验每个 `kind`，所以一个 body 无法夹带属于别的 `kind` 的字段。

### D2 · 加进 local-system 家族，不是 protected-effect

门禁默认把未登记路径当 protected-effect。我第一版照默认填了 protected-effect，被 `sage-route-authority` 判红。

判据来源是 ADR-0396 D5：知识库是设备本地数据、不绑 matter/session，与 settings 同类，走 local-system。项目/Issue 同理——归在同一豁免类，`identity-route-gate` 也给它豁免（不触发网络身份刷新）。

正确做法是**显式登记为新 local-system 路由**，不是改分类去迎合默认。

### D3 · 域拒绝与准入失败必须可区分

这是本族与 knowledge 的唯一结构差异，也是最容易做错的一处。

`admitLocalSystemWrite` 把任何 `unavailable` 折成同一个码。如果域拒绝（如 `invalid-transition`）也走这条路，调用方无法区分「状态迁移非法」与「存储挂了」。

做法：runner 的 `write` 端口返回 store 的两种形状之一（receipt 或 refusal），validator 接受两者，路由层再按形状选 body。域拒绝以 HTTP 200 + `{code, stage:'intent', retryable:false}` 返回——传输层 200 不是成功声明，body 承载裁决。

### D4 · 门禁契约同步五处

新增路由必须同时更新：

| 位置 | 改动 |
| --- | --- |
| `route-skeleton.ts` | 路径常量 + dispatch 分支 + parser |
| `route-authority-matrix.json` | 一条 POST 记录；`denominator.expected` 67 → 68 |
| `sage-route-authority.mjs` | `EXPECTED_ROUTES` 68、`local-system` 计数 6 → 7、路径集与 route facts、`collaborationAdmissionViolations()` |
| `sage-route-authority.test.mjs` | 分母与 reason 文案 |
| `identity-route-gate.ts` + 其 spec | 身份豁免 |
| `appservice-composition.spec.ts` | provider 键清单 |

`collaborationAdmissionViolations()` 是新增的 source 契约：钉住 kernel 类型、路线专属 unavailable 码、outcome validator、两个 serviceJson 出口、frame 检查，以及「拒绝必须与准入失败可区分」这一条。

## Verification

| 命令 | 结果 |
| --- | --- |
| `node scripts/test.mjs run test/collaboration-store.spec.ts` | 14 passed |
| `node scripts/test.mjs run test/collaboration-route.spec.ts` | 10 passed |
| `node scripts/test.mjs run test/route-authority-matrix.spec.ts` | 9 passed |
| `node scripts/test.mjs run test/identity-route-gate.spec.ts` | 4 passed |
| `node scripts/test.mjs run test/appservice-composition.spec.ts` | 20 passed |
| `node --test scripts/gates/sage-route-authority.test.mjs` | 66/66 pass |
| `pnpm --dir apps/sage-shell typecheck` | exit 0 |
| `node scripts/gate.mjs --scope sage --mode quick` | **50/50**，objects 986/986 |

路由分母 67 → 68，method 记录 68 → 69。

## Consequences

- P07 现在有了可调用的写入口。它仍**不是** `integrated`：没有 UI、没有 VA 签字、矩阵未动。
- 路由分类计数：`local-system` 6 → 7，`protected-effect` 40 不变。
- 四个 `kind` 共用一条路由，后续 P08/P09/O12 可在同一路由上扩 `kind`，不需要新路径。

## 未决

1. **读面未独立。** 项目/Issue 列表目前只能经 `/.sage/state` 读，而 `/.sage/state` 的 readout 还没接 collaboration store。下一步要把 `readCollaboration` 接进 readout provider，否则 UI 无法显示真实列表。
2. **UI 未做。** Sage 侧需要真实的 list/detail/draft 三视图，不能照抄 Sanbao 的 `ITEMS` 常量。
3. **建叶未做。** 叶行进 vendor 源 catalog 涉及改 pin，仍是独立决定。
4. **拒绝路径的 HTTP 语义**：本轮沿用 knowledge 的「200 + body 裁决」。若将来要严格 REST 语义（409/422），需要同步改两个家族并更新判据——不在本轮范围。
