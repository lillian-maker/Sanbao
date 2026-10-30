---
title: hostIntegration 证据修复——撤回 36 行、加两条机器判据、修掉伪造 artifact 声明
doc_type: architecture
module: delivery-matrix
topic: host-integration-evidence
status: stable
created: 2026-10-30
updated: 2026-10-30
owner: self
source: human+ai
---

# hostIntegration 证据修复（2026-10-30）

## Problem

一次只读调查发现交付矩阵在 hostIntegration 这一维同时存在两类「门禁绿、事实红」：

1. **20 条 required 行的 N/A 与代码冲突。** ADR-0379 D2 规定：只有 routeRefs 全部是 identity-exempt 的 main-owned 本地投影，才可记 `not-applicable`。这 20 行的 routeRefs 引用了 main 侧会调 `callBridge` 的路由，rationale 却写「交付路径不触发任何 Host/capability 调用」。门禁只校验 decisionRef 是 tracked 文件、rationale 非空，从不校验 route 语义。

   逐条源码依据：

   | 行 | route | 源码 |
   | --- | --- | --- |
   | `QDR.P02.search.empty` | `/.sage/search` | `search.ts:113` `callBridge('session/search')` |
   | `QDR.O12.runs.list` / `.detail` | `/.sage/session/history` | `session-history.ts:257` `callBridge('session/page')` |
   | `QDR.O02.files.menu.open` | `/.sage/workspace/files/candidates` | `workspace-files.ts:70` `callBridge('workspaceFiles/list')` |
   | `QDR.P06.settings.models.*`（11 条） | `/.sage/model-config`、`/.sage/credentials` | `model-config.ts:199` `settings/describe`、`:207` `credentials/describe`、`:217` `modelConfig/models`；`instance-credential.ts:79/84/89` |
   | `QDR.S12.failure.*`（5 条） | `/.sage/session/send` | `session-channel.ts:821/886` |

2. **16 条 verified 的证据不绑定它声称的 artifact。** 证据 JSON 的 `artifact.app` 写 `packaged Sage.app (trial build)`，`sourceCommit` 等于仓内 `git rev-parse HEAD`（`c2cb6be7`）。但采集批次 `2026-10-25-session-18-rows-acceptance-result.json` 记录的实际挂载进程是 `main.userData = <HOME>/Library/Application Support/Sage Dev/electron/user-data`、`devRoot = Sage Dev` —— unpackaged 开发实例。ADR-0364 判定该副本不得作为出货证据。同时它们的 `routeRefs` 是 `GET /.sage/state`，证据却只记录 `stream.route = GET /.sage/session/stream`，违反 ADR-0399 D3。

## Decision

### 1. 撤回 36 行

- 20 行 `not-applicable` → `pending`，重算 `integrationStatus: pending`。
- 16 行 `verified` → `pending`，证据失效。
- 保留 `QDR.S01.session.streaming`：其证据来自 packaged probe，读 `Contents/Resources/sage-build.json`（`commit=379a3721`，`head=3d354787`，两者不同，说明不是照抄 HEAD）。
- `integrated` 179 → 143。`INTEGRATED_BASELINE` 同步缩减，每条原注释保留，数组头写明撤回依据。

### 2. 加两条机器判据

- **D1** `host-n-a-over-bridge-route`：N/A 行引用 `HOST_BRIDGE_ROUTES` 中任一路由即红。
- **D2** `host-verified-evidence-observes-no-row-route`：verified 行的证据必须观测到本行 routeRefs 之一。
- 两条都有阳性对照自测（还原违规形态必红）与负向自测（当前矩阵必绿）。

### 3. 修掉根因

`capture-session-18-rows-visual.mjs` 不再写死 `appPath: '/Applications/Sage.app'` 与 `trialBuild: true`，改为读挂载进程的 `app.isPackaged`、`process.execPath`、`process.resourcesPath` 与 `sage-build.json`；非 packaged 直接拒绝产出证据。

## Alternatives considered

1. **只加门禁，存量 36 行不追溯。** 否决：读数继续 179/179，坏账永久留在账面，判据从第一天就带 36 个例外。
2. **先补证据再改判。** 否决：方向对但周期长；且 16 条必须在 packaged artifact 上重取，补文档无效。
3. **用 provider 名或 `runtimeLevel` 自动推导过桥集合。** 实测否决：provider 名匹配漏 `session/send`（经 `...sessionWiring` 展开注入）、误报 `collaboration`（本地 store）；`runtimeLevel` 文本漏 `credentials`/`search`/`artifacts/open`。两者都会在门禁里制造假阳性和假阴性。
4. **16 条判 `blocked`。** 否决：它们是「暂无证据」不是「被阻塞」，`pending` 更准确。

## Consequences

- `hostIntegration` 由 `verified 17 / N/A 162` 变为 `verified 1 / N/A 145 / pending 91`。
- 飞书投影的「Host 接入 17/179」变为「1/179」。分母含义不变。读数下降是修正。
- 门禁新增 6 条自测断言（34 项）。矩阵门禁 PASS（143 integrated）。
- 遗留：145 条 N/A 仍只由「未命中过桥清单」保证，未逐条跑真实路径。清单是判据的全部强度。
- 遗留：16 条需在 packaged artifact 上重取。
- 遗留：`HOST_BRIDGE_ROUTES` 新增路由不会自动进清单，需要 stale 守卫，本批未实现。

## Verification

本次改动只读证明与门禁证明，**未做真机重取**：

- `node scripts/gates/sage-sanbao-state-matrix.mjs` → `PASS (237 rows; integrated 143)`，exit 0。
- `node --test scripts/gates/sage-sanbao-state-matrix.test.mjs` → 34/34 pass（先 33/34 红，修掉合成夹具后转绿）。
- 阳性对照 A：把 `QDR.P02.search.empty` 还原为 N/A 引用 `POST /.sage/search`，门禁报 `host-n-a-over-bridge-route`。
- 阳性对照 B：把 `QDR.M01.reply.completed` 还原为 verified + 只引 state 路由，门禁报 `host-verified-evidence-observes-no-row-route`。
- 未运行：`pnpm run gate`（全量门禁）、任何 packaged 重打包与重取。

## 追加：一次真实 packaged 回合后的逐行恢复（2026-10-30 晚）

### Problem

上节把 36 行判为 pending。要恢复任何一行，需要一份**绑定它自己那个 artifact** 的读数和一次**真实回合**。
本节记录第一次真机重取的结果，以及为什么只恢复了 1 行。

### Decision

在 packaged Sage.app（组装自 `89ee0afe`，`trialBuild=true`，`/private/tmp/sage-final` 干净根）上
驱动了一个真实 DeepSeek 回合（prompt：write `demo.html` → edit 它 → 三步 Markdown 总结）。
`demo.html` 真实写入 328 字节。

**只恢复 `QDR.M01.reply.completed`。** 依据逐条对上 ADR-0399 D1：

| D1 条件 | 实测值 |
| --- | --- |
| 同一受控执行连接 | `host.rpcIdEqualsReceiptRequestId=true`（`req-sage.940a5be5…`） |
| 回合真的结束 | `turn.attempt.status=succeeded` 且 `durableRun.endReason=completed`（`endSeq=48`） |
| 不绕过 main | `send.state=accepted`、`mode=queue` |

证据文件：`docs/notes/implemented/packaging/evidence/2026-10-30-m01-reply-completed-host-turn.json`。
D5 阴性对照由 tracked tests 承担（`session-channel.spec.ts` 断言同一路径在 provider 不可用时
返回 `protected-effect-unavailable`、旧 error 不越过后续 clean turn、已含完成回合的快照不重订阅）。

**其余 35 行留在 pending**，按缺失原因分三类：

- **同回合面缺机器可读读数（6 行）**：`S01.session.running`、`M02.file.writing`、`M02.edit.expanded`、
  `A01.diff.modified`、`M01.reply.actions`、`A02.output.html`。状态在这些回合里确实发生过，
  但 v2 证据结构不含 `turnProcess` / `actions` / `artifacts` 字段，`runningObserved` 与
  `writingObserved` 虽被采集却未随证据落盘。补字段即可，不需要新回合。
- **状态语义需要另一个回合（12 行）**：`A01.changes.created`（本回合是 +14/-14 覆盖，不是 +N/-0 新建）、
  `A01.diff.created`、`S02.clarification.*`（需 `ask_user`）、`S08.reply.interrupted/continued`（需 stop+resume，
  driver 在 s08 处以 `turn-not-completed` 退出）、`S12.failure.*`（需真实失败回合，
  v2 builder 结构上只收 completed 回合）。
- **需要额外 UI 交互（17 行）**：`P01.anchor.preview`、`P14.preview.html`、`O12.runs.*`、`P02.search.empty`、
  `O02.files.menu.open`、`P06.settings.models.*`（11 行）。对应路由未观测，或唯一观测来自仪器自身 fetch
  （`session/history` 由 capture 脚本发出，不是 UI）。

### Alternatives considered

1. **按 route 交集批量恢复 23 行。** 否决：`GET /.sage/state` 在整轮被打了 29 次，几乎所有行都"命中"。
   交集只证明路由存在，不证明该状态发生 —— 这正是本 Note 上一节批评过的错。
2. **14 份同回合副本各挂一行。** 否决：它们是同一个 `requestId`、同一个 `endSeq=48`、同一个
   `durableAssistant`，只是脚本把一份读数复制成 14 个文件名。复用等于一个回合替多行背书（ADR-0399 D3、P-07）。
3. **把截图当证据。** 否决：`countsAsVerification` 只认真实 tracked 产物，截图不是。

### Consequences

- `hostIntegration`：`verified 1 / N/A 145 / pending 91` → `verified 2 / N/A 145 / pending 90`；
  `integrated` 143 → 144。
- 只入库 `2026-10-30-m01-reply-completed-host-turn.json` 一份。其余 13 份同源副本**不入库、不引用**。
- **读这条 verified 的正确方式**：该回合的 host 链路通过。不是「回复内容与全部 18 行 UI 状态均已取证」。
- artifact 边界：`sourceCommit=89ee0afe` ≠ 当前 HEAD `e00775a6`，`worktreeClean=false`，
  `provesCurrentHead=false`（ADR-0399 D4 允许，但必须写明）。

### 本次实测中修掉的两处采集缺陷

1. **CDP 超时写死 30 秒**（`capture-session-18-rows-visual.mjs:58`）。真实回合远超 30 秒，
   每次长回合都被判成 `CDP timeout`，看起来像仪器坏了。改为按调用可配，驱动回合用 600 秒。
2. **只观测 `session/stream` 一条路由**。改为记录全部 `/.sage/*`（`observedRoutes` 字段），
   否则任何 routeRefs 不是 stream 的行都无法被这份读数支撑。
3. **证据文件名日期写死 `2026-10-25`**。今天采的证据会覆盖并冒充旧批次。改为取 `capturedAt` 的日期。

### 一个已归档缺陷被本次操作触发（需要单独立项）

多次 SIGKILL 打断在途回合，留下未收口的 attempt，导致该 matter 的每一次 send 都被拒
（`protected-effect-unavailable`，探针 `stage: persistence`）。sqlite 事件流停在 `attempt-started`。

该缺陷已有记录：`docs/notes/implemented/process/2026-10-28-stuck-attempt-locks-matter.md`（2026-10-27 与
2026-10-28 各复发一次）。本次是第三次。**当前打包版存在一条会让 matter 永久卡死、无自愈路径的缺陷。**
本 Note 不修复它，只记录它仍在。
