---
title: runtime inventory readiness——按名回答三种状态（实施记录）
doc_type: architecture
module: security
topic: runtime-inventory-readiness
status: stable
created: 2026-10-19
updated: 2026-10-19
owner: self
source: human+ai
---

## Problem

打包版首运链 send 返回 `refused` / `protected-effect-unavailable`，HTTP body 无 stage。

`index.ts` 用 fire-and-forget 启动唯一一次 runtime inventory 读，结果写进可变变量。读未结算时
变量是 `undefined`，compatibility 端口据此返回 `unavailable`，与「读完了但不可用」同码。三种
事实被压成一个信号：仍在运行 / 跑完不可用 / 跑到但观测失效。

三条独立读数确定了量级：

- warm root `inventory-probe`：**8799 ms**，`kind=available`
- 01:09 打包探针全程 24 s，`launch-stdout.log` 里 `runtime inventory` 行 **0 条**
- renderer 请求预算 `SAGE_REQUEST_TIMEOUT_MS = 5_000`

在请求内 await 一个 8.8 s 量级的读取，5 秒内必然超时。所以修法不是「等」。

## Decision

见 [ADR-0375](../../../adr/ADR-0375.md)。实现落点：

- **新增** `apps/sage-shell/src/main/runtime-inventory-readiness.ts`
  - 单飞：构造时调用一次 `read()`，不 await
  - `.then` 与 `.catch` 都结算；rejection 落 `settled + unavailable/assembly-invalid`
  - `snapshot()` 同步读
  - `onSettled` 包 try/catch（日志不是门）
- `index.ts`：删掉可变 `runtimeInventoryResult`；三处读点全部改读 snapshot
  （`:581` inputSelections、`:1544` readout、`:1334` observation 端口）；原 settlement 日志搬进
  `onSettled`
- `app-service.ts`：新增 internal 选项 `runtimeInventoryReadiness`，加入 compatibility 挂载条件
- `session-prompt-compatibility.ts`：`runtimeObservation()` 签名不变；新增 `runtimeReadiness`；
  判定顺序为 D2 的四行表
- `protected-effect-admission.ts`：compatibility 分支转发 `compatibilityStep.code`

## 三个 code 的边界

| code | 事实 | 排查方向 |
|---|---|---|
| `runtime-inventory-pending` | 扫描仍在运行 | 等待；不是故障 |
| `runtime-inventory-unavailable` | 扫描跑完但结果不可用 | 看 `result.code`（`pmap-incomplete` 等） |
| `runtime-inventory-observation-stale` | 扫描成功，观测已失效 | Host epoch 漂移或观测老化（ADR-0294） |

三者都是 `unavailable` + `retryable`，没有一条返回 `not-needed` 或 `allowed`。

## 读点的 pending 行为

- **`readout.plugins`**（UI 可见投影）：`pending` 时输出 `state:'unavailable'` +
  `code:'inventory-not-read'`，`components: []`，observation 字段照常填 Host 侧事实。
  理由：`classifyPlugins` 收到 `undefined` 就是这个答案，而 `pending` 在语义上确实是「还没读到」。
  **不新增状态**——UI 侧不需要区分「还没读」与「读不到」，两者对用户都是「暂无插件清单」，
  且新增状态要牵连 renderer 与全部 consumer。
- **`inputSelections.plugins`**：同上，返回
  `{ state: 'unavailable', code: 'inventory-not-read' }`，与改动前未结算时的行为完全一致，
  fail-closed 保持。
- **`runtimeObservation()` 端口**：`pending` 时返回 `undefined`。这是原有行为，保持不变；
  compatibility 步在读它之前已经先查 readiness，所以 `undefined` 在 pending 时不会被误读成
  stale。

## Red → Green

Red 用例先行（`test/session-prompt-compatibility.spec.ts`），形状是 `allowed` 而不是拒绝——
证明端口完全不知道 pending 存在：

```
AssertionError: expected { state: 'allowed', value: { …(3) } } to deeply equal { state: 'unavailable', …(1) }
RED_EXIT=1
```

Green 后新增四条用例：

1. pending → `runtime-inventory-pending`
2. settled unavailable（`pmap-incomplete`）→ `runtime-inventory-unavailable`；并断言即便
   observation 存在也不被采信
3. settled available + observation undefined → `runtime-inventory-observation-stale`
4. admission 层：带 code 的 unavailable 逐字穿到结果，`stage: 'compatibility'`

## 回归与写集扩展

把 `runtimeInventoryReadiness` 加进挂载条件后，两条既有 spec 变红（send 从 `accepted` 变
`refused`，因为构造时没传新选项，compatibility 步骤整个不挂载）：

- `test/session-prompt-dispatch.spec.ts`
- `test/session-prompt-selection-ensure.spec.ts`

修法是各补一行 readiness 端口。sage-ec 复核批准这属于相关 spec 范围；备选方案（readiness 设为
可选、缺省按 settled-available）会让生产装配失去强约束，已否决。

## 验收读数

| 命令 | 退出码 |
|---|---|
| `node scripts/test.mjs run test/session-prompt-compatibility.spec.ts` | 0（10 passed） |
| `node scripts/test.mjs run test/protected-effect-admission.spec.ts` | 0（47 passed） |
| `node scripts/test.mjs run test/session-prompt-dispatch.spec.ts` | 0 |
| `node scripts/test.mjs run test/session-prompt-selection-ensure.spec.ts` | 0 |
| `npx tsc --noEmit -p tsconfig.json` | 0（**src typecheck**；`tsconfig.json:18` 的 include 只有 `src/**`，不覆盖 `test/`） |

## 后果与后续

- 首运 send **仍然拒绝**，但原因变正确。真正让首运 send 成功需要另外两件：驱动侧等 readiness
  结算（第 2 件），或先测清 8.8 s 的耗时构成再决定是否优化（第 3 件）。
- `artifactSetDigest` / `ownedProfileDigest` 不受影响；新增的
  `lib/main/runtime-inventory-readiness.js` 进入 app runtime closure，**app-runtime 必须重产**。
  `runtimeDescriptorDigest` 取 `artifactSetDigest`，descriptor 不变，矩阵 exact-pair 不受影响。
- 以上 digest 结论是代码路径推理，**未经实测**；重产时才会变成事实。
