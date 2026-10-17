---
title: Sage P0 遗留缺陷票（五条，2026-10-15 / 2026-10-17 取证登记）
doc_type: workflow
module: sage-shell
topic: p0-residual-defect-tickets
status: draft
created: 2026-10-16
updated: 2026-10-16
owner: self
source: human+ai
---

# Sage P0 遗留缺陷票（五条）

- 来源：RD-1..RD-4 来自 2026-10-15 的 P0 Phase 1 续作取证；RD-5 来自 2026-10-17 的 dmg-08 真机回合。都在取证中被第一手核实，但**都不在该会话的裁定射程内**，当时只登记未修（`tmp/outputs/tmp-p0-baseline-20261015/PHASE1-PROGRESS.md` 的「未收口的相邻缺陷」）。
- 用户裁定（2026-10-16）：**单开票**。
- 票面状态由本文件承载；执行进度以各票的验证命令输出为准，不以本文文字为准（[ADR-0009](../adr/ADR-0009.md)）。

## 票面公共约定

- 测试一律经 `pnpm --dir apps/sage-shell test`（pinned Electron 43.3.0）。
- 不修改 `vendor/`、`vendor/dsh-desktop.pin`、`.env`、凭据或 `/Applications/Sage.app`。
- 非机械改动必须附一篇 Note + 一篇 ADR（[ADR-0015](../adr/ADR-0015.md)）。
- 一条事实只有一个家：同一结论只写一处，其余位置留链接。

---

## RD-1 · ADR-0352 的 grant 计数与自身分项不符

**Owner**：policy / route writer。**依赖**：无。**Allowed files**：`docs/adr/ADR-0352.md`、`docs/adr/README.md`、`docs/notes/implemented/security/2026-10-15-fresh-root-provisioning-p0-5-t3.md`、`docs/adr/decisions.json`（重生成）。

**状态（2026-10-16）**：**已落地**。ADR-0352 正文、机器可读块、README 索引、decisions.json 四者已改为「39 条 = 29 表内 + 10 表外惰性」，D2 标题改为「样例是授权表的超集」。以下 Red 保留为**历史读数**。

**Red**（2026-10-15 第一手核实）：

- `docs/adr/ADR-0352.md:35` 写「当前共 40 条 operation，分为 13 个家族」，但同文件 `:36-48` 的 13 个家族分项相加 = **39**（1+10+8+6+1+4+2+1+2+1+1+1+1）。
- `apps/sage-shell/src/main/action-authority-table.ts` 顶层键 = **29**（`grep -cE "^  '[^']+': Object\.freeze\(\{"`）。
- P0-5-T3 Note 的 JSON `grants` 块 = **39** 条，其中 10 条是表外 operation（`attachment.cancel`、`attachment.upload`、`session.clarification.answer`、`session.clarification.withdraw`、`session.correction`、`session.resume`、`session.stop`、`session.plan-mode.enter`、`actions.prepare`、`generic-action`）。
- 因此 ADR-0352 D2 的「与 `ACTION_AUTHORITY_TABLE` 四维**全等**」表述需要重新校准：样例是表的**超集**，不是等集。
- 同一「40」还派生到 `docs/adr/README.md:359`（索引行）、`docs/adr/decisions.json`（机器可读 D2/D4）、P0-5-T3 Note `:22` 与 `:35`。

**Green**：ADR-0352 的计数与其自身分项、`ACTION_AUTHORITY_TABLE` 实测键数、Note 的 grant 条数四者一致；「全等」改为准确的集合关系表述（超集 + 表外条目点名）；索引与账本随 ADR 正文重生成。

**验收**：给出 `python3` 解析 `ACTION_AUTHORITY_TABLE` 键数与 Note `grants` 数组长度的命令输出；`pnpm run gate` 的 `adr-index` / `adr-note-links` / `adr-agent-records` 三项绿。

**停止条件**：靠改数字让四者表面一致，而不先确定「哪些 operation 是实例级权威的一部分」这一语义问题。

---

## RD-2 · B1-T4 的「固定版 lib」证据链缺一环

**Owner**：draft custody writer。**依赖**：无。**Allowed files**：`apps/sage-shell/test/draft-custody-dispatch.spec.ts`、`tmp/outputs/` 新证据目录。

**Red**（2026-10-15 第一手核实）：

- B1-T4 票面要求「对**固定版 lib** 产出 no-stale-mutation 证据（记录 src+lib hash）」。
- `apps/sage-shell/test/draft-custody-dispatch.spec.ts:5` 的 import 指向 `../src/main/draft-custody-dispatch.js`，**不是** `lib/`。
- 三个 SHA-256 重算一致（`src 08176b47…`、`lib cd28125…`、`d.ts f65f369…`，见 spec `:161-163`），但**一致只证明字节相同，不证明探针跑过 lib**。
- 旧竞态产物 `tmp/outputs/tmp-draft-custody-races-20261014-P92o0L/race-evidence.json` 绑定的 lib 摘要是 `5c71444b…`，与当前 `cd281256…` 不同。该产物是历史对照，不是当前 lib 的证据。

**Green**：存在一个**实际 import `lib/`** 的探针运行，其输出记录当次 lib 的 SHA-256，并与 `lib/main/draft-custody-dispatch.js` 的实时重算一致；或明确裁定「本票以 src 为被测对象」，并把票面与 ADR 的表述同步改为 src（删去「固定版 lib」这一前提）。

**验收**：给出探针命令与其输出；输出的 hash 与 `shasum -a 256 apps/sage-shell/lib/main/draft-custody-dispatch.js` 逐字一致。

**停止条件**：以「摘要一致」充当「跑过 lib」。

---

## RD-3 · A2-T1 的 API 面表述过窄

**Owner**：会话主链 writer。**依赖**：无。**Allowed files**：`tmp/outputs/tmp-p0-baseline-20261015/PHASE1-PROGRESS.md`、`docs/plans/2026-10-14-sage-ai-session-and-rea-p0-plan.md`、A2 相关 Note。

**Red**（2026-10-15 第一手核实）：

- PHASE1-PROGRESS.md 与相关文档写「pinned runtime 实证：`readFrom` 不存在（0.2.0-rc.2 只有 open/read）」。
- 第一手读 `packaging-sage/staging/installed-copy/Sage.app/Contents/Resources/sage-profile-template/profile/node_modules/@deepseek-ai/dsh-session-persistence/lib/types/`：service 面含 `create` / `open` / `flush` / `stat` / `list`；`read` / `flush` / `close` 属 `SessionHandle`（`handle.d.ts:75` / `:99` / `:105`）。
- 故「只有 open/read」若指完整 service API 则失真。

**Green**：表述改为「**本次可用的读路径**是 `open` → `handle.read`（→ `handle.close`）」，不声称整个 service API 只有两个方法；A2-T1 的核心结论（`readFrom` 不存在）保持不变。

**验收**：给出 `lib/types/index.d.ts` 与 `handle.d.ts` 的方法清单输出。

**停止条件**：把「某条路径可用」写成「API 面只有这些」。

---

## RD-4 · gate 的负载读数只在超时路径给出（P-11 声明与实现不一致）

**Owner**：门禁 writer。**依赖**：无。**Allowed files**：`scripts/lib/run-script.mjs`、`scripts/gate.mjs`、`scripts/lib/run-script.test.mjs`。

**Red**（2026-10-15 第一手核实）：

`docs/pitfalls-playbook.md:333-335` 的 P-11「已落地机制」声称 `scripts/lib/run-script.mjs` 会在负载敏感判据报红时打出 load 均值、核数与占 CPU 最高的进程，使「环境假红」与「代码真红」在输出上不再同形。实测实现射程：

| 环节 | 位置 | 行为 |
|---|---|---|
| `readMachineLoad()` 唯一调用点 | `scripts/lib/run-script.mjs:112` | **仅在超时分支内**（`error.killed === true \|\| error.code === 'ETIMEDOUT'`） |
| 非超时失败路径 | `scripts/lib/run-script.mjs:114-125` | note 只有三种：maxBuffer / 被信号终止 / `undefined`。**不含负载读数** |
| `describeTestRunFailure` | `scripts/lib/run-script.mjs:150-165` | `code === 124` 时才附 `machineReadingOr(result)`；服务的是 `runNodeTestFile(s)` 的 `node --test` 路径（`gate.mjs:2770`、`:3017`） |
| `runSageShellQuality()` | `scripts/gate.mjs:3033-3045` | 每步失败走 `commandFailure()`（`:3025-3030`），只取 stdout/stderr 末 8 行 + 退出码。**不经过 `describeTestRunFailure`** |

后果：`sage-shell-quality`（Electron window probe 的宿主）在 vitest 以退出码 1 退出时，gate 报告里没有 load、没有 CPU 前几进程。

**本轮实证**：2026-10-15 共观察到 6 次该路径判红，报告末尾都只有 stack trace；负载回落后均通过。归因只能靠手工 `uptime` + 隔离单跑——那是**纪律守**，不是 P-11 声明的**机制守**。

**Green**：二者取一 ——
1. **补实现**：非超时失败路径也附机器读数（至少 `sage-shell-quality` 这一步）。注意读数应只在该步失败时取，避免给每次绿跑增加成本。
2. **修声明**：若判断「非超时失败不需要读数」，则把 P-11 的机制描述限定为「超时路径」，并同步 `pitfalls-playbook` 的恒真桩突变自测。

**验收**：给出一次**故意造红**的 `sage-shell-quality` 运行输出，其中含 load 与前几 CPU 进程（路径 1）；或 P-11 条目已限定射程且 `gate:pitfalls-playbook` 绿（路径 2）。

**停止条件**：改文档措辞而不改实现，也不改 P-11 的机制声明——那会让「声明与实现不一致」变成「两份都在说谎」。

---

## 依赖与排序

五条**互不依赖**，可并行。建议顺序：**RD-4 → RD-1 → RD-2 → RD-3 → RD-5**（RD-5 与 C1 会话历史 UI 强相关，应在其前落地）。

- RD-4 优先：它影响**所有**后续判红的可读性；负载敏感是本机（16GB）的既有环境特征。
- RD-1 次之：它是纯文档一致性问题，改动面清楚。
- RD-2 需要先裁「被测对象是 src 还是 lib」这一语义决定。
- RD-3 最小，可随时插入。

---

## RD-5 · `session/page` 的 `throughSeq: -1` 使分页恒空，且掩盖 `beforeSeq` 反向 bug

**Owner**：session / history reader writer。**依赖**：无（但与 C1 会话历史 UI 强相关）。**Allowed files**：`apps/sage-shell/src/main/session-history.ts`、`session-anchors.ts`、`session-edits.ts`、`approvals.ts`、`clarifications.ts`、`model-queue.ts`、`apps/sage-shell/src/host/bridge-endpoints.ts`、对应 spec。

**状态（2026-10-17）**：**未修**。修复预研在 `drafts/analysis/analysis-task-a-and-c1-patches-draft-20261017.json`（sage-3f）。**出货包 dmg-08 含此缺陷**（[ADR-0363](../adr/ADR-0363.md) D4）。

### Red（第一手核实：源码 + 活体 + 结构性推导）

**根因 1：`throughSeq: -1` 使 `end = 0`，分页恒空。**

vendored 实现（`@deepseek-ai/dsh-api-session-controller/lib/index.js:1652-1653`）：

```js
function paginate(events, beforeSeq, maxMessages, throughSeq, turnWindow) {
  const end = SessionLogOffset(Math.min(throughSeq + 1, beforeSeq ?? throughSeq + 1));
  …
  return { events: events.slice(cut, end), hasMore: cut > 0 };
}
```

`throughSeq = -1` → `end = Math.min(0, …) = 0` → `slice(cut, 0)` 恒空。

**七处活跃调用点**（`grep -rn "throughSeq: -1" apps/sage-shell/src/`）：

| # | 位置 | 用途 |
|---|---|---|
| 1 | `main/session-history.ts:233` | history `list` |
| 2 | `main/session-history.ts:267` | history `detail`（另带 `beforeSeq`） |
| 3 | `main/session-anchors.ts:76` | anchors `list` + `locate`（共用 `readPage`） |
| 4 | `main/session-edits.ts:243` | 编辑记录 |
| 5 | `main/approvals.ts:163` | 审批记录 |
| 6 | `main/clarifications.ts:266` | 澄清记录 |
| 7 | `main/model-queue.ts:140` | 模型队列 |

**根因 2：`beforeSeq` 是排他上界，与本地 `seq >= runSeq` 过滤互斥（被 `-1` 掩盖）。**

`paginate` 的 `beforeSeq` 语义是「只返回 `seq < beforeSeq` 的记录」。而调用方随后在本地按
`seq >= input.runSeq` 过滤——见 `session-history.ts:293`
（`if (seq >= input.runSeq) inWindow.push(record)`），`session-anchors.ts` 的 `locate`
（`:111-118`，`readPage(sessionId, input.runSeq)` 后 `runs.find(entry => entry.runSeq === input.runSeq)`）
同模式。两个条件互斥：

```
throughSeq=-1, beforeSeq=24 → end=0  → 返回 seq<0  → 本地要 seq>=24 → 必然空
throughSeq=28, beforeSeq=24 → end=24 → 返回 seq<24 → 本地要 seq>=24 → 必然空
```

**含义：只把 `throughSeq` 改成真实值，`detail` 与 `locate` 仍然恒空。**

**活体确认（dmg-08，2026-10-17）**：同一时刻 `GET /.sage/state` 报
`lastTurnEndEdge = "28:completed"`、`sessionChannel.reply.text` 长 2、attempt `succeeded`，
而 `POST /.sage/session/history {"action":"list"}` 返
`{state:'read', runs:[], hasMore:false, nextBeforeSeq:null}`。run 明明存在。

### 约束：`-1` 在 pinned 语义里是合法值，不得改 vendor

vendor Note `2026-08-18-session-history-and-event-transport.md:176` 明文：

> Every request must carry an explicit `throughSeq`; this value comes from the corresponding
> `session.follow` generation's opening cursor and fixes the read at the same log cut.
> A tail page without `beforeSeq` must end exactly at `throughSeq`, **where `-1` denotes an empty log**.
> `beforeSeq` only selects an older page before that cut and cannot replace the synchronization cursor.

即：**`throughSeq: -1` 是「空日志」的合法表示，不是 vendor 的 bug。**
Sage 侧无条件传 `-1` 才是错——它把一个同步游标常量成了「空」。

**因此修复必须落在 Sage bridge 与调用方**：
`host/bridge-endpoints.ts` 把 `throughSeq` 改为可选，省略时用
`ctx.get('sessionQuery').observeSession(sessionId, { projectionMode: 'none' }).cursor`
解析（`finally` 中 `dispose`），不触发 `follow` 的 cold promote。
**不得修改 pinned vendor。**

### 六处测试把 `-1` 锁死

改调用方会让这些断言红——它们锁的是错误行为：

| 文件 | 行 | 锁定的 payload |
|---|---|---|
| `test/session-history.spec.ts` | 89 | `{ sessionId, throughSeq: -1, maxMessages: 400 }` |
| `test/session-history.spec.ts` | 116 | `{ …, throughSeq: -1, maxMessages: 400, beforeSeq: 20 }` |
| `test/session-history.spec.ts` | 157 | `{ …, throughSeq: -1, beforeSeq: 10, maxMessages: 400 }` |
| `test/session-anchors.spec.ts` | 88 | `{ sessionId, throughSeq: -1, maxMessages: 400 }` |
| `test/session-anchors.spec.ts` | 122 | `{ …, throughSeq: -1, maxMessages: 400, beforeSeq: 10 }` |
| `test/model-queue.spec.ts` | 101 | `{ sessionId, throughSeq: -1, maxMessages: 200 }` |

**Green**：这六处断言改为锁「解析出的真实 cursor」而非字面 `-1`；`detail` 与 `locate`
在真实 session 上返回非空；`list` 返回实际 runs。

**验收**：
- 在真实 root 上 `POST /.sage/session/history {action:'list'}` 返回 `runs.length > 0`（当前恒 0）。
- `detail` 返回目标 run 的内容而非 `history-run-not-in-page`。
- 六处 spec 更新后 `pnpm --dir apps/sage-shell test` 全绿。
- **positive control**：先证明仪器能看见非空页（例如对一条已知有内容的 session 断言 `runs.length > 0` 失败 → 修后通过），否则「改绿」可能只是断言放宽。

**停止条件**：
- 用 `throughSeq: 0` 或 `Number.MAX_SAFE_INTEGER` 之类的常量替换 `-1` —— 那只是换一个错常量，
  没有解析真实 cursor。
- 修改 `vendor/` 或 `vendor/dsh-desktop.pin` 来让 paginate 容忍 `-1`。
- 只改断言文本使其通过，而不改调用方。
- 只修 `throughSeq` 而不改 `detail`/`locate` 的分页方向。

## 与 P0 主线的关系

五条都**不是** P0 的阻塞项（P0 阻塞项是 [P0-5-T2a/T2b](2026-10-15-sage-p0-closure-execution-plan.md) 与 [P7-O2/O3/O4](../adr/ADR-0354.md)）。它们的共同性质是「**已声明的机制/事实与实测不符**」——按 `pitfalls-playbook` 的分类，这类不做就会成为下一个人踩的坑。

## References

- [P0 收口执行计划](2026-10-15-sage-p0-closure-execution-plan.md)
- [P0 tickets](2026-10-14-sage-ai-session-and-rea-p0-tickets.md)
- [复发故障总账](../pitfalls-playbook.md)
- [ADR-0353](../adr/ADR-0353.md)、[ADR-0354](../adr/ADR-0354.md)
- 取证原始读数：`tmp/outputs/tmp-p0-baseline-20261015/PHASE1-PROGRESS.md` 的「未收口的相邻缺陷」
